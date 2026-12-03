"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabModelListClient = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_ENDPOINT = "/api/models";
  const DEFAULT_TIMEOUT_MS = 25000;
  const MAX_MODELS = 1000;
  const MAX_MODEL_ID_LENGTH = 300;
  const PROVIDERS = Object.freeze([
    "openai",
    "gemini-oai",
    "gemini",
    "claude",
  ]);

  function protectText(value, apiKey = "", maxLength = 520) {
    let text = String(value || "");
    const key = String(apiKey || "").trim();
    if (key) text = text.split(key).join("[已隐藏]");
    text = text.replace(/(?:\bBearer\s+)[^\s,;]+/gi, "Bearer [已隐藏]");
    text = text.replace(/\bsk-[A-Za-z0-9._-]{6,}\b/g, "[已隐藏]");
    return text.trim().slice(0, maxLength);
  }

  function createModelListError(message, options = {}) {
    const safeMessage = protectText(
      message || "没有完成模型列表请求。",
      options.apiKey,
    );
    const error = new Error(safeMessage);
    error.name = "ModelListClientError";
    error.status = Number(options.status) || 0;
    error.code = String(options.code || "model_list_failed");
    error.title = protectText(
      options.title || "获取模型列表失败",
      options.apiKey,
      120,
    );
    error.nextStep = protectText(
      options.nextStep ||
        "检查接口地址和 API Key 后重试，或继续保持手动输入模型名。",
      options.apiKey,
    );
    error.apiError = {
      title: error.title,
      message: safeMessage,
      nextStep: error.nextStep,
      status: error.status,
      code: error.code,
    };
    return error;
  }

  function normalizeProvider(value) {
    const provider = String(value || "").trim().toLowerCase();
    return PROVIDERS.includes(provider) ? provider : "openai";
  }

  function normalizeConfig(source) {
    const value =
      source && typeof source === "object" && !Array.isArray(source)
        ? source
        : {};
    const apiUrl = String(value.apiUrl || "").trim();
    const apiKey = String(value.apiKey || "").trim();
    const apiProvider = normalizeProvider(
      value.apiProvider || value.api_provider,
    );

    if (!apiUrl) {
      throw createModelListError("请先填写接口地址，再获取模型列表。", {
        title: "缺少接口地址",
        nextStep:
          "从服务商文档复制以 http:// 或 https:// 开头的 API Base URL，然后重新获取。",
        code: "missing_api_url",
        apiKey,
      });
    }

    let parsedUrl;
    try {
      parsedUrl = new root.URL(apiUrl);
    } catch {
      throw createModelListError(
        "接口地址格式不正确，必须以 http:// 或 https:// 开头。",
        {
          title: "接口地址格式不正确",
          nextStep:
            "重新复制服务商文档中的完整 API 地址，再获取模型列表。",
          code: "invalid_api_url",
          apiKey,
        },
      );
    }
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw createModelListError("只支持 http:// 或 https:// 接口地址。", {
        title: "接口地址格式不正确",
        nextStep:
          "改为服务商文档提供的 HTTP 或 HTTPS 地址后重新获取。",
        code: "invalid_api_url",
        apiKey,
      });
    }

    if (!apiKey) {
      throw createModelListError("请先填写 API Key，再获取模型列表。", {
        title: "缺少 API Key",
        nextStep:
          "填写当前服务商的 API Key 后再获取，或继续保持手动输入模型名。",
        code: "missing_api_key",
      });
    }

    return {
      apiProvider,
      apiUrl,
      apiKey,
    };
  }

  function normalizeModels(payload, apiKey = "") {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw createModelListError("模型列表接口返回的内容不是有效对象。", {
        title: "模型列表格式异常",
        nextStep:
          "刷新页面后重试；如果仍然失败，请检查测试站是否已更新，或保持手动输入。",
        code: "invalid_model_list_payload",
        apiKey,
      });
    }
    if (payload.ok !== true) {
      const payloadError =
        payload.error &&
        typeof payload.error === "object" &&
        !Array.isArray(payload.error)
          ? payload.error
          : {};
      throw createModelListError(
        payloadError.message ||
          payload.message ||
          "服务商没有完成模型列表请求。",
        {
          title: payloadError.title || "获取模型列表失败",
          nextStep:
            payloadError.nextStep ||
            "检查接口地址和 API Key 后重试，或保持手动输入。",
          status: payloadError.status || payload.status,
          code: payloadError.code || "model_list_rejected",
          apiKey,
        },
      );
    }
    if (!Array.isArray(payload.models)) {
      throw createModelListError("模型列表响应缺少 models 数组。", {
        title: "模型列表格式异常",
        nextStep:
          "确认当前部署已包含最新模型列表功能，或保持手动输入模型名。",
        code: "invalid_models",
        apiKey,
      });
    }
    if (
      !Number.isInteger(payload.count) ||
      payload.count < 1 ||
      payload.count > MAX_MODELS ||
      payload.count !== payload.models.length
    ) {
      throw createModelListError(
        "模型列表数量与返回内容不一致，本次结果没有采用。",
        {
          title: "模型列表数量异常",
          nextStep:
            "刷新页面后重试；如果仍然出现，请继续手动填写模型名。",
          code: "invalid_model_count",
          apiKey,
        },
      );
    }

    const seen = new Set();
    const models = [];
    for (const item of payload.models) {
      if (typeof item !== "string") {
        throw createModelListError("模型列表包含非文本项目。", {
          title: "模型列表格式异常",
          nextStep:
            "继续手动填写模型名，并把此问题反馈给项目维护者。",
          code: "invalid_model_entry",
          apiKey,
        });
      }
      const modelId = item.trim();
      if (
        !modelId ||
        modelId.length > MAX_MODEL_ID_LENGTH ||
        /[\u0000-\u001f\u007f]/.test(modelId) ||
        seen.has(modelId)
      ) {
        throw createModelListError("模型列表包含无效或重复的模型名。", {
          title: "模型列表格式异常",
          nextStep:
            "继续手动填写模型名，并稍后重试获取列表。",
          code: "invalid_model_entry",
          apiKey,
        });
      }
      seen.add(modelId);
      models.push(modelId);
    }

    return {
      ok: true,
      models,
      count: models.length,
      apiProvider: normalizeProvider(payload.apiProvider),
      provider: protectText(payload.provider, apiKey, 120),
      endpointPath: protectText(payload.endpointPath, apiKey, 300),
      status: Number(payload.status) || 200,
    };
  }

  function createClient(options = {}) {
    const fetchImpl =
      typeof options.fetchImpl === "function"
        ? options.fetchImpl
        : typeof root.fetch === "function"
          ? root.fetch.bind(root)
          : null;
    const AbortControllerImpl =
      options.AbortControllerImpl || root.AbortController;
    const setTimeoutImpl = options.setTimeoutImpl || root.setTimeout;
    const clearTimeoutImpl = options.clearTimeoutImpl || root.clearTimeout;
    const endpoint = String(options.endpoint || DEFAULT_ENDPOINT);

    async function requestModels(requestOptions = {}) {
      const config = normalizeConfig(requestOptions);
      if (!fetchImpl) {
        throw createModelListError("当前浏览器无法发送模型列表请求。", {
          title: "浏览器不支持网络请求",
          nextStep:
            "请更新浏览器，或改用最新版 Chrome、Edge 或 Safari。",
          code: "fetch_unavailable",
          apiKey: config.apiKey,
        });
      }
      if (
        typeof AbortControllerImpl !== "function" ||
        typeof setTimeoutImpl !== "function" ||
        typeof clearTimeoutImpl !== "function"
      ) {
        throw createModelListError("当前浏览器无法安全地控制请求超时。", {
          title: "浏览器组件不可用",
          nextStep:
            "请更新浏览器，或改用最新版 Chrome、Edge 或 Safari。",
          code: "abort_controller_unavailable",
          apiKey: config.apiKey,
        });
      }

      const timeoutMs = Math.max(
        1000,
        Number(requestOptions.timeoutMs) || DEFAULT_TIMEOUT_MS,
      );
      const controller = new AbortControllerImpl();
      const externalSignal = requestOptions.signal;
      let timedOut = false;
      let externallyAborted = false;

      const abortFromExternalSignal = () => {
        externallyAborted = true;
        controller.abort();
      };
      if (externalSignal) {
        if (externalSignal.aborted) {
          abortFromExternalSignal();
        } else if (typeof externalSignal.addEventListener === "function") {
          externalSignal.addEventListener("abort", abortFromExternalSignal, {
            once: true,
          });
        }
      }

      const timeout = setTimeoutImpl(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(config),
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        let payload = null;
        let parseFailed = false;
        try {
          payload = await response.json();
        } catch {
          parseFailed = true;
        }

        if (!response.ok || payload?.ok === false) {
          const payloadError =
            payload?.error &&
            typeof payload.error === "object" &&
            !Array.isArray(payload.error)
              ? payload.error
              : {};
          throw createModelListError(
            payloadError.message ||
              payload?.message ||
              `模型列表接口返回 HTTP ${response.status}。`,
            {
              title:
                payloadError.title ||
                `获取模型列表失败（HTTP ${response.status}）`,
              nextStep:
                payloadError.nextStep ||
                "检查接口地址和 API Key 后重试，或保持手动输入。",
              status: response.status,
              code:
                payloadError.code ||
                `http_${Number(response.status) || "unknown"}`,
              apiKey: config.apiKey,
            },
          );
        }
        if (parseFailed || !payload) {
          throw createModelListError(
            "模型列表接口返回了无法识别的内容，本次结果没有采用。",
            {
              title: "模型列表返回格式异常",
              nextStep:
                "刷新页面后重试；如果仍然失败，请检查测试站部署，或保持手动输入。",
              status: response.status,
              code: "invalid_model_list_json",
              apiKey: config.apiKey,
            },
          );
        }

        return normalizeModels(payload, config.apiKey);
      } catch (error) {
        if (error && error.name === "ModelListClientError") {
          throw error;
        }
        if (timedOut) {
          throw createModelListError(
            `模型列表请求超过 ${Math.round(timeoutMs / 1000)} 秒。`,
            {
              title: "获取模型列表超时",
              nextStep:
                "检查电脑或云服务器的网络、防火墙、VPN 和代理后重试；也可以继续手动填写模型名。",
              status: 504,
              code: "timeout",
              apiKey: config.apiKey,
            },
          );
        }
        if (externallyAborted || controller.signal.aborted) {
          throw createModelListError("模型列表请求已取消。", {
            title: "模型列表请求已取消",
            nextStep: "配置修改后重新点击“获取模型列表”。",
            code: "aborted",
            apiKey: config.apiKey,
          });
        }
        throw createModelListError(
          error?.message || "浏览器没有完成模型列表请求。",
          {
            title: "无法连接本机模型列表服务",
            nextStep:
              "先刷新页面重试；如果页面能打开但这里仍失败，请检查测试网址的后端函数部署，或保持手动输入。",
            status: 0,
            code: "network",
            apiKey: config.apiKey,
          },
        );
      } finally {
        clearTimeoutImpl(timeout);
        if (
          externalSignal &&
          typeof externalSignal.removeEventListener === "function"
        ) {
          externalSignal.removeEventListener(
            "abort",
            abortFromExternalSignal,
          );
        }
      }
    }

    return Object.freeze({
      endpoint,
      requestModels,
    });
  }

  const defaultClient = createClient();

  return Object.freeze({
    DEFAULT_ENDPOINT,
    DEFAULT_TIMEOUT_MS,
    MAX_MODELS,
    MAX_MODEL_ID_LENGTH,
    PROVIDERS,
    createClient,
    createModelListError,
    normalizeConfig,
    normalizeModels,
    protectText,
    requestModels: defaultClient.requestModels,
  });
});
