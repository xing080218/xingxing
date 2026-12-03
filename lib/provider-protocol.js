"use strict";

const { URL } = require("url");

const PROVIDER_OPENAI = "openai";
const PROVIDER_GEMINI_OAI = "gemini-oai";
const PROVIDER_GEMINI = "gemini";
const PROVIDER_CLAUDE = "claude";

const PROVIDER_ALIASES = new Map([
  ["openai", PROVIDER_OPENAI],
  ["open-ai", PROVIDER_OPENAI],
  ["openai-compatible", PROVIDER_OPENAI],
  ["gemini-oai", PROVIDER_GEMINI_OAI],
  ["gemini_openai", PROVIDER_GEMINI_OAI],
  ["gemini-openai", PROVIDER_GEMINI_OAI],
  ["gemini-api", PROVIDER_GEMINI],
  ["gemini_native", PROVIDER_GEMINI],
  ["gemini-native", PROVIDER_GEMINI],
  ["gemini", PROVIDER_GEMINI],
  ["google-gemini", PROVIDER_GEMINI],
  ["claude", PROVIDER_CLAUDE],
  ["claude-api", PROVIDER_CLAUDE],
  ["anthropic", PROVIDER_CLAUDE],
  ["anthropic-api", PROVIDER_CLAUDE],
]);

const PROVIDER_LABELS = {
  [PROVIDER_OPENAI]: "OpenAI",
  [PROVIDER_GEMINI_OAI]: "Gemini OAI (OpenAI-compatible)",
  [PROVIDER_GEMINI]: "Gemini API (native)",
  [PROVIDER_CLAUDE]: "Claude API (Anthropic native)",
};

function normalizeApiProvider(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  return PROVIDER_ALIASES.get(normalized) || PROVIDER_OPENAI;
}

function getProviderLabel(value) {
  return PROVIDER_LABELS[normalizeApiProvider(value)];
}

function getProviderProtocolLabel(protocol) {
  if (protocol === "responses") return "OpenAI Responses";
  if (protocol === "gemini") return "Gemini generateContent";
  if (protocol === "claude") return "Anthropic Messages";
  return "OpenAI Chat Completions";
}

function parseApiUrl(apiUrl) {
  const trimmed = String(apiUrl || "").trim();
  if (!trimmed) {
    throw new Error("API URL is required.");
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("API URL must start with http:// or https://.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http:// and https:// API URLs are supported.");
  }
  if (url.username || url.password) {
    throw new Error("API URL must not contain a username or password.");
  }
  return url;
}

function normalizePathname(url) {
  return url.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/g, "");
}

function endpointLabel(url) {
  return `${url.pathname || "/"}${url.search || ""}`;
}

function appendPath(url, suffix) {
  const pathname = normalizePathname(url);
  url.pathname = `${pathname}${suffix}`.replace(/\/{2,}/g, "/");
}

function resolveOpenAiEndpoint(url, apiProvider) {
  let pathname = normalizePathname(url);
  let protocol = "chat";

  if (!pathname) {
    pathname =
      apiProvider === PROVIDER_GEMINI_OAI
        ? "/v1beta/openai/chat/completions"
        : "/v1/chat/completions";
  } else if (/\/chat\/completions$/i.test(pathname)) {
    protocol = "chat";
  } else if (
    apiProvider === PROVIDER_OPENAI &&
    /\/responses$/i.test(pathname)
  ) {
    protocol = "responses";
  } else if (
    apiProvider === PROVIDER_GEMINI_OAI &&
    /\/v1beta\/openai$/i.test(pathname)
  ) {
    pathname = `${pathname}/chat/completions`;
  } else if (
    /\/v1$/i.test(pathname) ||
    /\/api\/v1$/i.test(pathname) ||
    /\/compatible-mode\/v1$/i.test(pathname)
  ) {
    pathname = `${pathname}/chat/completions`;
  } else if (/\/chat$/i.test(pathname)) {
    pathname = `${pathname}/completions`;
  } else if (apiProvider === PROVIDER_GEMINI_OAI) {
    pathname = `${pathname}/chat/completions`;
  }

  url.pathname = pathname.replace(/\/{2,}/g, "/");
  url.hash = "";
  return {
    endpoint: url.toString(),
    endpointPath: endpointLabel(url),
    protocol,
  };
}

function resolveGeminiEndpoint(url, modelName, stream) {
  let pathname = normalizePathname(url);
  const action = stream ? "streamGenerateContent" : "generateContent";
  const model = encodeURIComponent(String(modelName || "").trim());
  const isCompleteEndpoint =
    /\/models\/[^/]+:(?:generateContent|streamGenerateContent)$/i.test(
      pathname,
    );

  if (!isCompleteEndpoint) {
    if (!pathname) {
      pathname = `/v1beta/models/${model}:${action}`;
    } else if (/\/models$/i.test(pathname)) {
      pathname = `${pathname}/${model}:${action}`;
    } else if (/\/(?:v1|v1beta|v1alpha\d*)$/i.test(pathname)) {
      pathname = `${pathname}/models/${model}:${action}`;
    } else {
      pathname = `${pathname}/models/${model}:${action}`;
    }
  }

  url.pathname = pathname.replace(/\/{2,}/g, "/");
  url.hash = "";
  if (stream) {
    url.searchParams.set("alt", "sse");
  }
  return {
    endpoint: url.toString(),
    endpointPath: endpointLabel(url),
    protocol: "gemini",
  };
}

function resolveClaudeEndpoint(url) {
  let pathname = normalizePathname(url);
  if (!pathname) {
    pathname = "/v1/messages";
  } else if (/\/v1$/i.test(pathname)) {
    pathname = `${pathname}/messages`;
  } else if (!/\/messages$/i.test(pathname)) {
    pathname = `${pathname}/v1/messages`;
  }

  url.pathname = pathname.replace(/\/{2,}/g, "/");
  url.hash = "";
  return {
    endpoint: url.toString(),
    endpointPath: endpointLabel(url),
    protocol: "claude",
  };
}

function resolveProviderEndpoint({
  apiUrl,
  apiProvider,
  modelName,
  stream = false,
}) {
  const provider = normalizeApiProvider(apiProvider);
  const url = parseApiUrl(apiUrl);

  let resolved;
  if (provider === PROVIDER_GEMINI) {
    resolved = resolveGeminiEndpoint(url, modelName, stream);
  } else if (provider === PROVIDER_CLAUDE) {
    resolved = resolveClaudeEndpoint(url);
  } else {
    resolved = resolveOpenAiEndpoint(url, provider);
  }

  return {
    ...resolved,
    apiProvider: provider,
    providerLabel: getProviderLabel(provider),
  };
}

function normalizeHeaderEntries(headers) {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) {
    return {};
  }

  const normalized = {};
  for (const [name, value] of Object.entries(headers)) {
    if (typeof value === "string" && value.trim()) {
      normalized[name] = value.trim();
    }
  }
  return normalized;
}

function removeReservedAuthHeaders(headers) {
  const safe = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (
      lower === "authorization" ||
      lower === "x-api-key" ||
      lower === "x-goog-api-key" ||
      lower === "anthropic-version"
    ) {
      continue;
    }
    safe[name] = value;
  }
  return safe;
}

function buildProviderHeaders({
  apiProvider,
  apiKey,
  stream = false,
  extraHeaders = {},
}) {
  const provider = normalizeApiProvider(apiProvider);
  const key = String(apiKey || "").trim();
  if (!key) {
    throw new Error("API key is required.");
  }

  const headers = {
    ...removeReservedAuthHeaders(normalizeHeaderEntries(extraHeaders)),
    Accept: stream ? "text/event-stream" : "application/json",
    "Content-Type": "application/json; charset=utf-8",
  };

  if (provider === PROVIDER_GEMINI) {
    headers["x-goog-api-key"] = key;
  } else if (provider === PROVIDER_CLAUDE) {
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
  } else {
    headers.Authorization = `Bearer ${key}`;
  }

  return headers;
}

function normalizeMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .map((message) => {
      if (!message || typeof message !== "object") return null;
      const role = ["system", "assistant", "user"].includes(message.role)
        ? message.role
        : "user";
      let content = message.content;

      if (Array.isArray(content)) {
        content = content
          .map((part) => {
            if (typeof part === "string") return part;
            return part && typeof part.text === "string" ? part.text : "";
          })
          .join("");
      }

      return typeof content === "string" && content.trim()
        ? { role, content }
        : null;
    })
    .filter(Boolean);
}

function splitSystemMessages(messages) {
  const normalized = normalizeMessages(messages);
  return {
    system: normalized
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n"),
    conversation: normalized.filter((message) => message.role !== "system"),
  };
}

function numberValue(...values) {
  for (const value of values) {
    if (value === undefined || value === null || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

function buildOpenAiBody({
  protocol,
  modelName,
  messages,
  stream,
  maxTokens,
  maxOutputTokens,
  temperature,
}) {
  const normalized = normalizeMessages(messages);
  const model = String(modelName || "").trim();

  if (protocol === "responses") {
    const body = {
      model,
      input: normalized.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      stream: Boolean(stream),
    };
    const outputLimit = numberValue(maxOutputTokens, maxTokens);
    if (outputLimit !== null && outputLimit > 0) {
      body.max_output_tokens = outputLimit;
    }
    if (temperature !== undefined && temperature !== null && temperature !== "") {
      const value = Number(temperature);
      if (Number.isFinite(value)) body.temperature = value;
    }
    return body;
  }

  const body = {
    model,
    messages: normalized,
    stream: Boolean(stream),
  };
  const outputLimit = numberValue(maxTokens, maxOutputTokens);
  if (outputLimit !== null && outputLimit > 0) {
    body.max_tokens = outputLimit;
  }
  if (temperature !== undefined && temperature !== null && temperature !== "") {
    const value = Number(temperature);
    if (Number.isFinite(value)) body.temperature = value;
  }
  return body;
}

function buildGeminiBody({
  messages,
  maxOutputTokens,
  maxTokens,
  temperature,
}) {
  const { system, conversation } = splitSystemMessages(messages);
  const body = {
    contents: conversation.map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    })),
  };

  if (system) {
    body.systemInstruction = {
      parts: [{ text: system }],
    };
  }

  const generationConfig = {};
  const outputLimit = numberValue(maxOutputTokens, maxTokens);
  if (outputLimit !== null && outputLimit > 0) {
    generationConfig.maxOutputTokens = outputLimit;
  }
  if (temperature !== undefined && temperature !== null && temperature !== "") {
    const value = Number(temperature);
    if (Number.isFinite(value)) generationConfig.temperature = value;
  }
  if (Object.keys(generationConfig).length) {
    body.generationConfig = generationConfig;
  }
  return body;
}

function buildClaudeBody({
  modelName,
  messages,
  stream,
  maxTokens,
  maxOutputTokens,
  temperature,
}) {
  const { system, conversation } = splitSystemMessages(messages);
  const outputLimit = numberValue(maxTokens, maxOutputTokens);
  const body = {
    model: String(modelName || "").trim(),
    max_tokens: outputLimit !== null && outputLimit > 0 ? outputLimit : 4096,
    messages: conversation.map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content,
    })),
    stream: Boolean(stream),
  };
  if (system) body.system = system;
  if (temperature !== undefined && temperature !== null && temperature !== "") {
    const value = Number(temperature);
    if (Number.isFinite(value)) body.temperature = value;
  }
  return body;
}

function buildProviderRequestBody({
  apiProvider,
  protocol,
  modelName,
  messages,
  stream = false,
  maxTokens,
  maxOutputTokens,
  temperature,
}) {
  const provider = normalizeApiProvider(apiProvider);
  const effectiveProtocol =
    protocol || (provider === PROVIDER_GEMINI ? "gemini" : provider === PROVIDER_CLAUDE ? "claude" : "chat");

  if (effectiveProtocol === "gemini") {
    return buildGeminiBody({
      messages,
      maxOutputTokens,
      maxTokens,
      temperature,
    });
  }
  if (effectiveProtocol === "claude") {
    return buildClaudeBody({
      modelName,
      messages,
      stream,
      maxTokens,
      maxOutputTokens,
      temperature,
    });
  }
  return buildOpenAiBody({
    protocol: effectiveProtocol,
    modelName,
    messages,
    stream,
    maxTokens,
    maxOutputTokens,
    temperature,
  });
}

function contentToText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (!part || typeof part !== "object" || part.thought === true) {
          return "";
        }
        return typeof part.text === "string" ? part.text : "";
      })
      .join("");
  }
  if (content && typeof content === "object") {
    return typeof content.text === "string" ? content.text : "";
  }
  return "";
}

function extractOpenAiText(payload) {
  if (!payload || typeof payload !== "object") return "";
  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  const firstChoice = choices[0];
  const content =
    contentToText(firstChoice?.message?.content) ||
    contentToText(firstChoice?.delta?.content) ||
    contentToText(firstChoice?.text);
  if (content) return content.trim();

  const outputText = contentToText(payload.output_text);
  if (outputText) return outputText.trim();

  const output = Array.isArray(payload.output) ? payload.output : [];
  const parts = [];
  for (const item of output) {
    if (!item || typeof item !== "object" || item.type === "reasoning") {
      continue;
    }
    const text = contentToText(item.text) || contentToText(item.content);
    if (text) parts.push(text);
  }
  return parts.join("\n").trim();
}

function extractGeminiText(payload, trim = true) {
  if (!payload || typeof payload !== "object") return "";
  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  const parts = [];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const contentParts = candidate.content?.parts;
    if (Array.isArray(contentParts)) {
      for (const part of contentParts) {
        if (!part || typeof part !== "object" || part.thought === true) {
          continue;
        }
        if (typeof part.text === "string" && part.text) {
          parts.push(part.text);
        }
      }
    }
  }
  const text = parts.join("");
  return trim ? text.trim() : text;
}

function extractClaudeText(payload) {
  if (!payload || typeof payload !== "object") return "";
  const content = Array.isArray(payload.content) ? payload.content : [];
  const parts = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    if (
      block.type === "thinking" ||
      block.type === "redacted_thinking" ||
      block.type === "tool_use"
    ) {
      continue;
    }
    if (
      (block.type === "text" || !block.type) &&
      typeof block.text === "string" &&
      block.text
    ) {
      parts.push(block.text);
    }
  }
  if (!parts.length && typeof payload.completion === "string") {
    parts.push(payload.completion);
  }
  return parts.join("").trim();
}

function extractProviderText(payload, apiProviderOrProtocol) {
  const value = String(apiProviderOrProtocol || "").trim().toLowerCase();
  if (value === "gemini") return extractGeminiText(payload);
  if (value === "claude" || value === "anthropic") {
    return extractClaudeText(payload);
  }
  if (value === PROVIDER_GEMINI) return extractGeminiText(payload);
  if (value === PROVIDER_CLAUDE) return extractClaudeText(payload);

  const openAiText = extractOpenAiText(payload);
  if (openAiText) return openAiText;
  const geminiText = extractGeminiText(payload);
  if (geminiText) return geminiText;
  return extractClaudeText(payload);
}

function extractProviderStreamText(data, apiProvider) {
  const provider = normalizeApiProvider(apiProvider);
  if (provider === PROVIDER_GEMINI) {
    return extractGeminiText(data, false);
  }
  if (provider === PROVIDER_CLAUDE) {
    if (!data || typeof data !== "object") return "";
    if (data.type === "content_block_delta") {
      if (data.delta?.type === "thinking_delta") return "";
      return contentToText(data.delta?.text) || contentToText(data.delta);
    }
    if (data.type === "content_block_start") {
      return data.content_block?.type === "text"
        ? contentToText(data.content_block.text)
        : "";
    }
    return extractClaudeText(data);
  }

  if (!data || typeof data !== "object") return "";
  if (data.type === "response.output_text.delta") {
    return contentToText(data.delta);
  }
  if (data.type === "response.output_text.done") return "";
  return (
    contentToText(data.choices?.[0]?.delta?.content) ||
    contentToText(data.choices?.[0]?.message?.content) ||
    contentToText(data.choices?.[0]?.text)
  );
}

function providerStreamEventMarksCompletion(data, apiProvider) {
  if (!data || typeof data !== "object") return false;
  const provider = normalizeApiProvider(apiProvider);

  if (provider === PROVIDER_GEMINI) {
    return Boolean(
      data.candidates?.some?.((candidate) => candidate?.finishReason),
    );
  }
  if (provider === PROVIDER_CLAUDE) {
    return (
      data.type === "message_stop" ||
      Boolean(data.delta?.stop_reason) ||
      Boolean(data.stop_reason)
    );
  }
  return (
    data.type === "response.completed" ||
    Boolean(data.choices?.some?.((choice) => choice?.finish_reason))
  );
}

function extractProviderError(payload) {
  if (!payload || typeof payload !== "object") return "";
  const error = payload.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    return String(error.message || error.status || JSON.stringify(error));
  }
  return String(
    payload.message ||
      payload.promptFeedback?.blockReasonMessage ||
      payload.promptFeedback?.blockReason ||
      "",
  );
}

module.exports = {
  PROVIDER_CLAUDE,
  PROVIDER_GEMINI,
  PROVIDER_GEMINI_OAI,
  PROVIDER_OPENAI,
  buildProviderHeaders,
  buildProviderRequestBody,
  extractProviderError,
  extractProviderStreamText,
  extractProviderText,
  getProviderLabel,
  getProviderProtocolLabel,
  normalizeApiProvider,
  normalizeMessages,
  providerStreamEventMarksCompletion,
  resolveProviderEndpoint,
};
