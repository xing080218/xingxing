"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMemoryApi = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_TIMEOUT_MS = 60000;
  const MEMORY_ENDPOINT = "/api/memory";
  const CHAT_MODES = Object.freeze(["online", "offline"]);
  const DEFAULT_CHAT_MODE = "online";

  function createMemoryApiError(message, options = {}) {
    const error = new Error(message);
    error.name = "MemoryApiError";
    error.status = Number(options.status) || 0;
    error.apiError = {
      title: options.title || "记忆生成失败",
      message,
      nextStep:
        options.nextStep ||
        "检查 API 配置、网络和模型服务状态后点击重试。",
    };
    return error;
  }

  function normalizeConfig(value) {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const config = {
      apiProvider:
        String(source.apiProvider || source.api_provider || "openai")
          .trim()
          .toLowerCase() || "openai",
      apiUrl: String(source.apiUrl || "").trim(),
      apiKey: String(source.apiKey || "").trim(),
      modelName: String(source.modelName || "").trim(),
    };
    if (!config.apiUrl || !config.apiKey || !config.modelName) {
      throw createMemoryApiError(
        "缺少 API 地址、API Key 或模型名，无法生成记忆总结。",
        {
          title: "API 配置不完整",
          nextStep: "请先在设置页完成 API 配置并通过连接测试。",
        },
      );
    }
    return config;
  }

  function normalizeRoleId(value) {
    const roleId = typeof value === "string" ? value.trim() : "";
    if (!roleId || roleId.length > 200) {
      throw createMemoryApiError("记忆请求缺少有效的角色编号。", {
        title: "角色编号无效",
        nextStep: "返回角色列表重新选择角色后再试。",
      });
    }
    return roleId;
  }

  function normalizeChatMode(value, fallback = DEFAULT_CHAT_MODE) {
    const raw =
      value === undefined || value === null ? "" : String(value).trim();
    if (!raw) return fallback;
    if (!CHAT_MODES.includes(raw)) {
      throw createMemoryApiError("聊天模式无效。", {
        title: "记忆所属聊天模式无效",
        nextStep: "返回当前角色的线上或线下记忆页后重新操作。",
      });
    }
    return raw;
  }

  function normalizeType(value) {
    const type = String(value || "short").trim();
    if (type !== "short" && type !== "long") {
      throw createMemoryApiError("记忆类型无效。", {
        title: "记忆类型无效",
        nextStep: "选择短期记忆或长期记忆后重新提交。",
      });
    }
    return type;
  }

  function normalizeMessages(value) {
    const allowedRoles = new Set(["system", "user", "assistant"]);
    const messages = (Array.isArray(value) ? value : [])
      .map((message) => {
        const source =
          message &&
          typeof message === "object" &&
          !Array.isArray(message)
            ? message
            : {};
        const role = allowedRoles.has(source.role) ? source.role : "";
        const content =
          typeof source.content === "string" ? source.content.trim() : "";
        return role && content ? { role, content } : null;
      })
      .filter(Boolean);
    if (!messages.length) {
      throw createMemoryApiError("没有可用于生成记忆总结的有效聊天记录。", {
        title: "缺少聊天记录",
        nextStep: "继续聊天后再生成记忆，或手动添加记忆。",
      });
    }
    return messages;
  }

  function normalizeExistingMemories(value) {
    return (Array.isArray(value) ? value : [])
      .map((memory) => {
        const source =
          memory &&
          typeof memory === "object" &&
          !Array.isArray(memory)
            ? memory
            : {};
        const summary =
          typeof source.summary === "string" ? source.summary.trim() : "";
        if (!summary) return null;
        return {
          type: source.type === "long" ? "long" : "short",
          title: String(source.title || "").trim().slice(0, 120),
          summary: summary.slice(0, 12000),
        };
      })
      .filter(Boolean);
  }

  function buildRequestBody(options = {}) {
    return {
      ...normalizeConfig(options.config),
      roleId: normalizeRoleId(options.roleId),
      chatMode: normalizeChatMode(options.chatMode),
      type: normalizeType(options.type),
      messages: normalizeMessages(options.messages),
      existingMemories: normalizeExistingMemories(
        options.existingMemories,
      ),
    };
  }

  function readPayloadMessage(payload) {
    return String(
      payload?.error?.message ||
        payload?.message ||
        payload?.details ||
        "",
    ).trim();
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
    const setTimeoutImpl =
      options.setTimeoutImpl || root.setTimeout;
    const clearTimeoutImpl =
      options.clearTimeoutImpl || root.clearTimeout;
    const endpoint = String(options.endpoint || MEMORY_ENDPOINT);

    async function requestSummary(requestOptions = {}) {
      if (!fetchImpl) {
        throw createMemoryApiError("当前浏览器无法发送记忆请求。", {
          title: "浏览器不支持网络请求",
          nextStep: "请更新浏览器或改用最新版 Chrome、Edge、Safari。",
        });
      }

      const body = buildRequestBody(requestOptions);
      const timeoutMs = Math.max(
        5000,
        Number(requestOptions.timeoutMs) || DEFAULT_TIMEOUT_MS,
      );
      const controller = new AbortControllerImpl();
      const timeout = setTimeoutImpl(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          credentials: "same-origin",
          signal: controller.signal,
        });
        let payload = null;
        let parseFailed = false;
        try {
          payload = await response.json();
        } catch {
          parseFailed = true;
        }

        if (!response.ok) {
          const message =
            readPayloadMessage(payload) ||
            `记忆接口返回 HTTP ${response.status}。`;
          throw createMemoryApiError(message, {
            status: response.status,
            title:
              payload?.error?.title ||
              `记忆请求失败（HTTP ${response.status}）`,
            nextStep:
              payload?.error?.nextStep ||
              "检查 API 配置和模型服务状态后点击重试。",
          });
        }
        if (parseFailed || !payload) {
          throw createMemoryApiError(
            "记忆接口返回了无法识别的数据，没有保存这次结果。",
            {
              status: response.status,
              title: "记忆接口返回格式异常",
              nextStep:
                "刷新页面后重试；如果仍然出现，请检查本地服务是否已更新。",
            },
          );
        }
        if (payload.ok === false) {
          throw createMemoryApiError(
            readPayloadMessage(payload) || "模型服务没有完成记忆总结。",
            {
              status: response.status,
              title: payload.error?.title || "记忆总结失败",
              nextStep:
                payload.error?.nextStep ||
                "检查 API 配置和模型服务状态后点击重试。",
            },
          );
        }

        const result =
          payload.data &&
          typeof payload.data === "object" &&
          !Array.isArray(payload.data)
            ? payload.data
            : payload;
        const summary =
          typeof result.summary === "string"
            ? result.summary.trim()
            : "";
        if (!summary) {
          throw createMemoryApiError(
            "模型返回了空摘要，本次记忆仍会保留为待重试。",
            {
              status: response.status,
              title: "记忆摘要为空",
              nextStep:
                "点击重试；如果连续出现，请换用支持稳定文本输出的模型。",
            },
          );
        }
        const title =
          typeof result.title === "string"
            ? result.title.trim().slice(0, 120)
            : "";
        return {
          title: title || summary.slice(0, 80),
          summary: summary.slice(0, 12000),
          status: Number(response.status) || 200,
        };
      } catch (error) {
        if (error?.name === "MemoryApiError") throw error;
        if (error?.name === "AbortError") {
          throw createMemoryApiError(
            `记忆接口在 ${Math.round(timeoutMs / 1000)} 秒内没有响应。`,
            {
              status: 0,
              title: "记忆生成超时",
              nextStep: "检查网络和模型负载后点击重试。",
            },
          );
        }
        throw createMemoryApiError(
          error?.message || "无法连接记忆接口。",
          {
            status: 0,
            title: "无法连接记忆接口",
            nextStep:
              "确认页面服务正在运行、网络可用，然后点击重试。",
          },
        );
      } finally {
        clearTimeoutImpl(timeout);
      }
    }

    return Object.freeze({
      buildRequestBody,
      requestSummary,
    });
  }

  const defaultClient = createClient();

  return Object.freeze({
    DEFAULT_TIMEOUT_MS,
    MEMORY_ENDPOINT,
    CHAT_MODES,
    DEFAULT_CHAT_MODE,
    createMemoryApiError,
    normalizeConfig,
    normalizeChatMode,
    normalizeMessages,
    normalizeExistingMemories,
    buildRequestBody,
    createClient,
    requestSummary: (...args) => defaultClient.requestSummary(...args),
  });
});
