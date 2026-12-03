"use strict";

const {
  buildProviderHeaders,
  buildProviderRequestBody: buildProtocolRequestBody,
  extractProviderError,
  extractProviderStreamText,
  extractProviderText,
  getProviderLabel,
  normalizeApiProvider,
  providerStreamEventMarksCompletion,
  resolveProviderEndpoint,
} = require("./provider-protocol");

class ProviderError extends Error {
  constructor(status, title, message, nextStep, code) {
    super(message);
    this.name = "ProviderError";
    this.status = Number(status) || 0;
    this.title = title || "模型服务连接失败";
    this.nextStep = nextStep || "检查接口地址、API Key 和模型名后重试。";
    this.code = code || "PROVIDER_ERROR";
  }
}

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== "");
}

function providerFromConfig(config = {}) {
  return normalizeApiProvider(
    firstValue(config.apiProvider, config.api_provider, "openai"),
  );
}

function buildEndpoint(config, stream = false) {
  const apiUrl = firstValue(config.endpoint, config.baseUrl);
  if (!apiUrl) {
    throw new ProviderError(
      400,
      "缺少接口地址",
      "没有收到模型服务商的接口地址。",
      "打开设置，填写服务商文档中的接口地址后重试。",
      "MISSING_BASE_URL",
    );
  }
  return resolveProviderEndpoint({
    apiUrl,
    apiProvider: providerFromConfig(config),
    modelName: config.model,
    stream: Boolean(stream),
  }).endpoint;
}

function endpointProtocol(endpoint, requested) {
  if (requested === "responses" || /\/responses(?:\?|$)/i.test(endpoint)) return "responses";
  if (/:(?:generateContent|streamGenerateContent)(?:\?|$)/i.test(endpoint)) {
    return "gemini";
  }
  if (/\/messages(?:\?|$)/i.test(endpoint)) return "claude";
  return "chat";
}

function normalizeMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .map((message) => {
      if (!message || typeof message !== "object") return null;
      const role = ["system", "assistant", "user"].includes(message.role) ? message.role : "user";
      let content = message.content;
      if (Array.isArray(content)) {
        content = content
          .map((part) => {
            if (typeof part === "string") return part;
            return part && typeof part.text === "string" ? part.text : "";
          })
          .join("");
      }
      return typeof content === "string" && content ? { role, content } : null;
    })
    .filter(Boolean);
}

function buildRequestBody(config, messages, protocol) {
  return buildProtocolRequestBody({
    apiProvider: providerFromConfig(config),
    protocol,
    modelName: config.model,
    messages: normalizeMessages(messages),
    stream: true,
    maxTokens: firstValue(config.maxTokens, config.max_tokens),
    maxOutputTokens: firstValue(
      config.maxOutputTokens,
      config.max_output_tokens,
    ),
    temperature: config.temperature,
  });
}

function redactText(value, secret) {
  let text = typeof value === "string" ? value : "";
  if (secret) text = text.split(String(secret)).join("[已隐藏]");
  return text.trim().slice(0, 1600);
}

async function readResponseDetail(response) {
  try {
    const text = await response.text();
    try {
      const data = JSON.parse(text);
      const error = data && data.error;
      return (
        (error && typeof error === "object" ? error.message || JSON.stringify(error) : error) ||
        data?.message ||
        text
      );
    } catch {
      return text;
    }
  } catch {
    return "";
  }
}

function statusError(status, detail, config) {
  const safeDetail = redactText(String(detail || ""), config.apiKey);
  if (status === 401 || status === 403) {
    return new ProviderError(
      status,
      "API Key 或权限不正确",
      safeDetail || "模型服务商拒绝了这次请求。",
      "重新填写 API Key，并确认它拥有当前模型的调用权限。",
      "AUTH_FAILED",
    );
  }
  if (status === 404) {
    return new ProviderError(
      status,
      "接口地址或模型不存在",
      safeDetail || "服务商没有找到当前接口或模型。",
      "检查接口地址末尾路径和模型名是否与服务商文档一致。",
      "NOT_FOUND",
    );
  }
  if (status === 429) {
    return new ProviderError(
      status,
      "请求超过服务商限制",
      safeDetail || "请求过于频繁或额度不足。",
      "稍后重试，或检查账户额度、并发限制和模型权限。",
      "RATE_LIMITED",
    );
  }
  if (status === 451) {
    return new ProviderError(
      status,
      "服务商拒绝了请求",
      safeDetail || "服务商因内容或区域策略拒绝了请求。",
      "查看服务商后台的请求详情，并确认账号和网络区域符合要求。",
      "PROVIDER_REJECTED",
    );
  }
  return new ProviderError(
    status,
    status >= 500 ? "模型服务暂时不可用" : "模型服务拒绝了请求",
    safeDetail || `模型服务返回 HTTP ${status}。`,
    status >= 500
      ? "稍后重试，并查看服务商状态页。"
      : "检查接口地址、模型名、参数和服务商文档。",
    `HTTP_${status}`,
  );
}

function networkError(error, config) {
  if (error && (error.name === "AbortError" || error.code === "ABORT_ERR")) {
    return timeoutError();
  }

  const raw = error && (error.message || error.cause?.message);
  const message = redactText(raw, config.apiKey) || "无法连接模型服务商。";
  return new ProviderError(
    0,
    "无法连接接口地址",
    message,
    "检查接口地址、网络、代理和防火墙；确认手机或电脑能访问服务商域名后重试。",
    error && error.code === "ENOTFOUND" ? "DNS_FAILED" : "NETWORK_FAILED",
  );
}

function timeoutError() {
  return new ProviderError(
    0,
    "流式请求超时",
    "模型服务在限定时间内没有返回完整回复。",
    "稍后重试，或换用响应更快的模型和网络。",
    "TIMEOUT",
  );
}

async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
  const controller = new AbortController();
  const timeout = Number(timeoutMs) > 0 ? Number(timeoutMs) : 55000;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeout);

  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return {
      response,
      timedOut: () => timedOut,
      cleanup: () => {
        clearTimeout(timer);
        if (externalSignal && typeof externalSignal.removeEventListener === "function") {
          externalSignal.removeEventListener("abort", onAbort);
        }
      },
    };
  } catch (error) {
    if (timedOut) {
      clearTimeout(timer);
      throw timeoutError();
    }
    clearTimeout(timer);
    if (externalSignal && typeof externalSignal.removeEventListener === "function") {
      externalSignal.removeEventListener("abort", onAbort);
    }
    throw error;
  }
}

function extractJsonText(data, apiProvider = "openai") {
  return extractProviderText(data, apiProvider);
}

function extractEventText(data, apiProvider = "openai") {
  return extractProviderStreamText(data, apiProvider);
}

function eventMarksCompletion(data, apiProvider = "openai") {
  return providerStreamEventMarksCompletion(data, apiProvider);
}

function parseSseFrame(frame) {
  const dataLines = [];
  const lines = String(frame).split(/\r?\n/);
  for (const line of lines) {
    if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (!dataLines.length) {
    const raw = String(frame).trim();
    if (
      !raw ||
      raw.startsWith(":") ||
      raw.startsWith("event:") ||
      raw.startsWith("id:") ||
      raw.startsWith("retry:")
    ) {
      return null;
    }
    return { raw };
  }
  const raw = dataLines.join("\n").trim();
  if (!raw) return null;
  if (raw === "[DONE]") return { done: true };
  try {
    return { data: JSON.parse(raw) };
  } catch {
    return { raw };
  }
}

async function* readSse(body) {
  if (!body || typeof body.getReader !== "function") {
    throw new ProviderError(
      0,
      "流式响应不可读取",
      "模型服务没有提供可读取的流式响应。",
      "检查接口地址是否指向支持流式输出的聊天接口。",
      "STREAM_UNAVAILABLE",
    );
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const flushFrames = function* (final) {
    buffer = buffer.replace(/\r\n/g, "\n");
    let index = buffer.indexOf("\n\n");
    while (index !== -1) {
      const frame = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const parsed = parseSseFrame(frame);
      if (parsed) yield parsed;
      index = buffer.indexOf("\n\n");
    }

    if (final) {
      const parsed = parseSseFrame(buffer);
      if (parsed) yield parsed;
      buffer = "";
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (const frame of flushFrames(false)) {
        yield frame;
      }
    }
    buffer += decoder.decode();
    for (const frame of flushFrames(true)) {
      yield frame;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // The stream may already be closed.
    }
    try {
      reader.releaseLock();
    } catch {
      // The runtime may already have released the reader.
    }
  }
}

async function streamProvider({ config, messages, signal, onDelta }) {
  const apiUrl = firstValue(config.endpoint, config.baseUrl);
  if (!apiUrl) {
    throw new ProviderError(
      400,
      "缺少接口地址",
      "没有收到模型服务商的接口地址。",
      "打开设置，填写服务商文档中的接口地址后重试。",
      "MISSING_BASE_URL",
    );
  }

  let resolved;
  try {
    resolved = resolveProviderEndpoint({
      apiUrl,
      apiProvider: providerFromConfig(config),
      modelName: config.model,
      stream: true,
    });
  } catch (error) {
    throw new ProviderError(
      400,
      "接口地址格式不正确",
      error?.message || "接口地址格式不正确。",
      "检查地址是否以 http:// 或 https:// 开头，再从服务商文档复制一次。",
      "INVALID_BASE_URL",
    );
  }

  const endpoint = resolved.endpoint;
  const protocol = resolved.protocol;
  const apiProvider = resolved.apiProvider;
  const body = buildRequestBody(config, messages, protocol);
  const headers = buildProviderHeaders({
    apiProvider,
    apiKey: config.apiKey,
    stream: true,
    extraHeaders: config.headers,
  });

  let requestHandle;
  try {
    requestHandle = await fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      },
      config.timeoutMs,
      signal,
    );
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw networkError(error, config);
  }

  const response = requestHandle.response;
  try {
  if (!response.ok) {
    const detail = await readResponseDetail(response);
    throw statusError(response.status, detail, config);
  }

  const contentType = String(response.headers.get("content-type") || "").toLowerCase();
  let text = "";

  const emit = (delta) => {
    if (!delta) return;
    text += delta;
    if (typeof onDelta === "function") onDelta(delta);
  };

  if (contentType.includes("text/event-stream")) {
    let completed = false;
    try {
      for await (const frame of readSse(response.body)) {
        if (frame.done) {
          completed = true;
          break;
        }
        if (frame.raw) {
          emit(frame.raw);
          continue;
        }
        if (frame.data?.error) {
          const detail =
            extractProviderError(frame.data) || JSON.stringify(frame.data.error);
          throw new ProviderError(
            0,
            "模型服务返回错误",
            redactText(detail, config.apiKey),
            "检查模型参数和服务商状态后重试。",
            "PROVIDER_STREAM_ERROR",
          );
        }
        if (eventMarksCompletion(frame.data, apiProvider)) completed = true;
        emit(extractEventText(frame.data, apiProvider));
      }
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (requestHandle.timedOut()) throw timeoutError();
      throw new ProviderError(
        0,
        "流式回复被中断",
        redactText(error?.message, config.apiKey) || "模型连接在回复完成前中断。",
        "检查网络后重试；如果反复发生，请换用稳定的网络或服务商。",
        "STREAM_INTERRUPTED",
      );
    }

    if (!completed) {
      throw new ProviderError(
        0,
        "流式回复不完整",
        "模型连接已经结束，但没有收到完整的结束标记。",
        "重新发送本次消息；如果持续出现，请检查服务商是否支持标准流式输出。",
        "STREAM_INCOMPLETE",
      );
    }
  } else if (contentType.includes("application/json")) {
    const data = await response.json();
    const fullText = extractJsonText(data, apiProvider);
    if (!fullText && data?.error) {
      const detail = extractProviderError(data) || JSON.stringify(data.error);
      throw new ProviderError(
        0,
        "模型服务返回错误",
        redactText(detail, config.apiKey),
        "检查模型参数和服务商状态后重试。",
        "PROVIDER_JSON_ERROR",
      );
    }
    emit(fullText);
  } else {
    emit(await response.text());
  }

  if (!text) {
    throw new ProviderError(
      0,
      "模型没有返回内容",
      "模型服务完成了请求，但没有返回可显示的文本。",
      "检查模型的输出限制、思考预算，或换用其他模型后重试。",
      "EMPTY_RESPONSE",
    );
  }

  return {
    text,
    endpoint,
    protocol,
    apiProvider,
    provider: getProviderLabel(apiProvider),
  };
  } finally {
    requestHandle.cleanup();
  }
}

module.exports = {
  ProviderError,
  buildEndpoint,
  buildRequestBody,
  eventMarksCompletion,
  extractEventText,
  extractJsonText,
  parseSseFrame,
  streamProvider,
};
