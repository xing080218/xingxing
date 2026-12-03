"use strict";

const { URL } = require("url");
const {
  buildProviderHeaders,
  getProviderLabel,
  normalizeApiProvider,
} = require("./provider-protocol");
const { requestWithRecovery } = require("./provider-node-transport");
const {
  connectionError,
  protectMessage,
} = require("./vercel-provider");

const MODEL_LIST_TIMEOUT_MS = 20000;
const MAX_MODELS = 1000;
const MAX_MODEL_ID_LENGTH = 300;

function normalizeUrlPath(url) {
  return url.pathname
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/g, "");
}

function endpointPathLabel(url) {
  return `${url.pathname || "/"}${url.search || ""}`;
}

function appendPath(url, suffix) {
  const pathname = normalizeUrlPath(url);
  url.pathname = `${pathname}${suffix}`.replace(/\/{2,}/g, "/");
}

function replaceEndpointSuffix(pathname, suffixPattern, replacement) {
  return pathname.replace(suffixPattern, replacement);
}

function resolveOpenAiModelsEndpoint(url, apiProvider) {
  let pathname = normalizeUrlPath(url);

  if (!pathname) {
    pathname =
      apiProvider === "gemini-oai"
        ? "/v1beta/openai/models"
        : "/v1/models";
  } else if (/\/models$/i.test(pathname)) {
    // Keep explicit model-list endpoints unchanged.
  } else if (/\/chat\/completions$/i.test(pathname)) {
    pathname = replaceEndpointSuffix(
      pathname,
      /\/chat\/completions$/i,
      "/models",
    );
  } else if (/\/responses$/i.test(pathname)) {
    pathname = replaceEndpointSuffix(pathname, /\/responses$/i, "/models");
  } else if (/\/completions$/i.test(pathname)) {
    pathname = replaceEndpointSuffix(pathname, /\/completions$/i, "/models");
  } else if (/\/v1beta\/openai$/i.test(pathname)) {
    appendPath(url, "/models");
    pathname = url.pathname;
  } else {
    appendPath(url, "/models");
    pathname = url.pathname;
  }

  url.pathname = pathname.replace(/\/{2,}/g, "/");
}

function resolveGeminiModelsEndpoint(url) {
  let pathname = normalizeUrlPath(url);

  if (!pathname) {
    pathname = "/v1beta/models";
  } else if (/\/models$/i.test(pathname)) {
    // Keep explicit model-list endpoints unchanged.
  } else if (
    /\/models\/[^/]+:(?:generateContent|streamGenerateContent)$/i.test(
      pathname,
    )
  ) {
    pathname = pathname.replace(
      /\/models\/[^/]+:(?:generateContent|streamGenerateContent)$/i,
      "/models",
    );
  } else {
    pathname = `${pathname}/models`;
  }

  url.pathname = pathname.replace(/\/{2,}/g, "/");
}

function resolveClaudeModelsEndpoint(url) {
  let pathname = normalizeUrlPath(url);

  if (!pathname) {
    pathname = "/v1/models";
  } else if (/\/models$/i.test(pathname)) {
    // Keep explicit model-list endpoints unchanged.
  } else if (/\/messages$/i.test(pathname)) {
    pathname = pathname.replace(/\/messages$/i, "/models");
  } else if (/\/v1$/i.test(pathname)) {
    pathname = `${pathname}/models`;
  } else {
    pathname = `${pathname}/v1/models`;
  }

  url.pathname = pathname.replace(/\/{2,}/g, "/");
}

function resolveModelListEndpoint({ apiUrl, apiProvider }) {
  const provider = normalizeApiProvider(apiProvider);
  const rawUrl = String(apiUrl || "").trim();
  if (!rawUrl) {
    const error = new Error("接口地址不能为空。");
    error.code = "invalid_url";
    throw error;
  }

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    const error = new Error("接口地址必须以 http:// 或 https:// 开头。");
    error.code = "invalid_url";
    throw error;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    const error = new Error("只支持 http:// 或 https:// 接口地址。");
    error.code = "invalid_url";
    throw error;
  }
  if (url.username || url.password) {
    const error = new Error("接口地址不能包含用户名或密码。");
    error.code = "invalid_url";
    throw error;
  }

  url.search = "";
  url.hash = "";
  if (provider === "gemini") {
    resolveGeminiModelsEndpoint(url);
  } else if (provider === "claude") {
    resolveClaudeModelsEndpoint(url);
  } else {
    resolveOpenAiModelsEndpoint(url, provider);
  }

  return {
    endpoint: url.toString(),
    endpointPath: endpointPathLabel(url),
    apiProvider: provider,
    providerLabel: getProviderLabel(provider),
  };
}

function removeHeader(headers, nameToRemove) {
  const wanted = nameToRemove.toLowerCase();
  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === wanted) {
      delete headers[name];
    }
  }
}

function buildModelListHeaders({ apiProvider, apiKey }) {
  const headers = buildProviderHeaders({
    apiProvider,
    apiKey,
    stream: false,
  });
  removeHeader(headers, "Content-Type");
  removeHeader(headers, "Content-Length");
  headers.Accept = "application/json";
  headers["User-Agent"] = "YingXingYu/1.0 model-list";
  return headers;
}

function modelIdFromEntry(entry) {
  if (typeof entry === "string") return entry.trim();
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "";

  const value = entry.id || entry.name || entry.model;
  if (typeof value !== "string") return "";
  return value.replace(/^models\//i, "").trim();
}

function extractModelIds(payload) {
  if (!payload || typeof payload !== "object") return [];
  const source = Array.isArray(payload.data)
    ? payload.data
    : Array.isArray(payload.models)
      ? payload.models
      : [];
  const unique = new Set();

  for (const entry of source) {
    const modelId = modelIdFromEntry(entry);
    if (
      !modelId ||
      modelId.length > MAX_MODEL_ID_LENGTH ||
      /[\u0000-\u001f\u007f]/.test(modelId)
    ) {
      continue;
    }
    unique.add(modelId);
  }

  return Array.from(unique)
    .sort((left, right) => left.localeCompare(right, "en"))
    .slice(0, MAX_MODELS);
}

function providerErrorMessage(body, apiKey) {
  if (body === undefined || body === null || body === "") return "";
  const raw = Buffer.isBuffer(body) ? body.toString("utf8") : String(body);
  try {
    const parsed = JSON.parse(raw);
    const error = parsed && parsed.error;
    if (typeof error === "string") {
      return protectMessage(error, apiKey, 520);
    }
    if (error && typeof error === "object") {
      return protectMessage(
        error.message || error.status || JSON.stringify(error),
        apiKey,
        520,
      );
    }
    if (parsed && parsed.message) {
      return protectMessage(parsed.message, apiKey, 520);
    }
  } catch {
    return protectMessage(raw, apiKey, 520);
  }
  return protectMessage(raw, apiKey, 520);
}

function providerListHttpError(status, body, apiKey) {
  const detail = providerErrorMessage(body, apiKey);
  const providerText = detail || "服务商没有返回更具体的错误信息。";

  if (status === 401 || status === 403) {
    return connectionError({
      title: "API Key 无效或没有模型列表权限",
      message: `服务商拒绝了模型列表请求：${providerText}`,
      nextStep:
        "回到 API 设置确认 Key 与当前服务商匹配，并检查项目权限；也可以保留模型名手动输入。",
      status,
      code: `http_${status}`,
    });
  }
  if (status === 404) {
    return connectionError({
      title: "该接口地址不支持模型列表",
      message: `在当前地址没有找到模型列表接口：${providerText}`,
      nextStep:
        "核对服务商文档中的 Base URL 或 /models 地址；中转站若不支持模型列表，请继续手动填写模型名。",
      status,
      code: "http_404",
    });
  }
  if (status === 429) {
    return connectionError({
      title: "模型列表请求被限流",
      message: `服务商暂时限制了模型列表请求：${providerText}`,
      nextStep:
        "等待一分钟后重试，并检查账户额度或限流设置；当前模型名输入不会被覆盖。",
      status,
      code: "http_429",
      retryable: true,
    });
  }
  if (status >= 500) {
    return connectionError({
      title: "服务商暂时无法返回模型列表",
      message: `服务商发生暂时性错误：${providerText}`,
      nextStep:
        "稍后再点一次“获取模型列表”，并查看服务商状态页；这不影响继续手动填写模型名。",
      status,
      code: `http_${status}`,
      retryable: true,
    });
  }

  return connectionError({
    title: "服务商拒绝获取模型列表",
    message: providerText,
    nextStep:
      "检查接口地址、Provider 和 API Key 是否来自同一家服务商；也可以继续手动填写模型名。",
    status,
    code: `http_${status}`,
  });
}

function transportListError(result, endpointPath, apiKey) {
  const raw = (result && result.transportError) || {};
  const code = String(raw.code || "network");
  const status = code === "timeout" ? 504 : 502;
  const safeMessage = protectMessage(
    raw.message || "没有完成与模型服务商的网络请求。",
    apiKey,
    520,
  );
  const safeNextStep = protectMessage(
    raw.nextStep || "检查后端网络、防火墙、VPN 或代理后重试。",
    apiKey,
    520,
  );

  return connectionError({
    title:
      code === "timeout"
        ? "获取模型列表超时"
        : code === "certificate"
          ? "模型列表接口证书验证失败"
          : code === "dns"
            ? "找不到模型列表服务器"
            : "无法连接模型列表接口",
    message: `${safeMessage}（请求路径：${endpointPath}）`,
    nextStep: safeNextStep,
    status,
    code,
    retryable: Boolean(raw.retryable),
  });
}

function endpointError(error) {
  return {
    status: 400,
    payload: {
      ok: false,
      error: connectionError({
        title: "接口地址格式不正确",
        message: protectMessage(error.message || "接口地址格式不正确。"),
        nextStep:
          "从服务商文档重新复制以 http:// 或 https:// 开头的接口地址，再获取模型列表。",
        status: 400,
        code: "invalid_url",
      }),
    },
  };
}

async function fetchModelList({
  apiUrl,
  apiKey,
  apiProvider,
}, dependencies = {}) {
  const key = String(apiKey || "").trim();
  if (!key) {
    return {
      status: 400,
      payload: {
        ok: false,
        error: connectionError({
          title: "请先填写 API Key",
          message: "获取模型列表需要当前服务商的 API Key。",
          nextStep: "填写 API Key 后再点“获取模型列表”，或继续手动填写模型名。",
          status: 400,
          code: "missing_api_key",
        }),
      },
    };
  }

  let resolved;
  try {
    resolved = resolveModelListEndpoint({ apiUrl, apiProvider });
  } catch (error) {
    return endpointError(error);
  }

  const requestFn = dependencies.requestWithRecovery || requestWithRecovery;
  let result;
  try {
    result = await requestFn({
      url: resolved.endpoint,
      method: "GET",
      headers: buildModelListHeaders({
        apiProvider: resolved.apiProvider,
        apiKey: key,
      }),
      timeoutMs: MODEL_LIST_TIMEOUT_MS,
      secrets: [key],
    });
  } catch {
    result = {
      ok: false,
      transportError: {
        code: "network",
        message: "模型列表请求组件没有完成请求。",
      },
    };
  }

  if (!result || !result.ok) {
    const error = transportListError(
      result,
      resolved.endpointPath,
      key,
    );
    return {
      status: error.status || 502,
      payload: { ok: false, error },
    };
  }

  if (result.statusCode < 200 || result.statusCode >= 300) {
    return {
      status: result.statusCode,
      payload: {
        ok: false,
        error: providerListHttpError(result.statusCode, result.body, key),
      },
    };
  }

  let payload;
  try {
    payload = JSON.parse(result.body);
  } catch {
    return {
      status: 502,
      payload: {
        ok: false,
        error: connectionError({
          title: "模型列表返回了网页或无效内容",
          message: protectMessage(
            `服务商返回的内容不是 JSON，可能请求到了官网或错误页面（请求路径：${resolved.endpointPath}）。`,
            key,
          ),
          nextStep:
            "确认接口地址是 API Base URL，而不是服务商官网；也可以继续手动填写模型名。",
          status: 502,
          code: "invalid_model_list_json",
        }),
      },
    };
  }

  const models = extractModelIds(payload);
  if (models.length === 0) {
    return {
      status: 502,
      payload: {
        ok: false,
        error: connectionError({
          title: "没有读取到可用模型",
          message: protectMessage(
            `模型列表响应中没有 data[].id 或 models[].name（请求路径：${resolved.endpointPath}）。`,
            key,
          ),
          nextStep:
            "查看服务商文档确认模型列表格式；中转站若不兼容，请继续手动填写模型名。",
          status: 502,
          code: "empty_model_list",
        }),
      },
    };
  }

  return {
    status: 200,
    payload: {
      ok: true,
      models,
      count: models.length,
      apiProvider: resolved.apiProvider,
      provider: resolved.providerLabel,
      endpointPath: resolved.endpointPath,
      status: 200,
    },
  };
}

module.exports = {
  MODEL_LIST_TIMEOUT_MS,
  buildModelListHeaders,
  extractModelIds,
  fetchModelList,
  resolveModelListEndpoint,
};
