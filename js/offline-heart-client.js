"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabOfflineHeartClient = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_TIMEOUT_MS = 60000;
  const OFFLINE_HEART_ENDPOINT = "/api/offline-heart";
  const MAX_MESSAGES = 40;
  const MAX_MESSAGE_LENGTH = 12000;
  const MAX_NARRATIVE_LENGTH = 20000;
  const MAX_MEMORY_CONTEXT_LENGTH = 12000;
  const MAX_EMOTION_LENGTH = 24;
  const MAX_THOUGHT_LENGTH = 2000;

  function createOfflineHeartApiError(message, options = {}) {
    const error = new Error(message);
    error.name = "OfflineHeartApiError";
    error.status = Number(options.status) || 0;
    error.apiError = {
      title: options.title || "线下心声生成失败",
      message,
      nextStep:
        options.nextStep ||
        "检查 API 配置、网络和模型服务状态后重试生成线下心声。",
    };
    return error;
  }

  function redactSecrets(value, secret) {
    let text = String(value || "");
    const sensitive = String(secret || "").trim();
    if (sensitive) {
      text = text.split(sensitive).join("[已隐藏]");
    }
    return text
      .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [已隐藏]")
      .replace(/\bsk-[A-Za-z0-9_-]{6,}\b/g, "sk-[已隐藏]");
  }

  function decodeEntities(value) {
    return String(value || "")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&amp;/gi, "&");
  }

  function cleanText(value, limit) {
    const numericLimit = Number(limit);
    const maxLength =
      Number.isFinite(numericLimit) && numericLimit > 0
        ? Math.floor(numericLimit)
        : Infinity;
    return decodeEntities(value)
      .replace(/<<<OFFLINE_HEART_DATA_(?:START|END)>>>/gi, "")
      .replace(/<\/?[A-Za-z][^>]*>/g, "")
      .replace(/<[^>]*$/g, "")
      .replace(/\u0000/g, "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .slice(0, maxLength);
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
      throw createOfflineHeartApiError(
        "缺少 API 地址、API Key 或模型名，无法生成线下心声。",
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
      throw createOfflineHeartApiError("心声请求缺少有效的角色编号。", {
        title: "角色编号无效",
        nextStep: "返回角色列表重新选择角色后再试。",
      });
    }
    return roleId;
  }

  function normalizeMessageId(value) {
    const messageId = typeof value === "string" ? value.trim() : "";
    if (!messageId || messageId.length > 200) {
      throw createOfflineHeartApiError("心声请求缺少对应的线下消息编号。", {
        title: "消息编号无效",
        nextStep: "重新生成这条线下回复后再试。",
      });
    }
    return messageId;
  }

  function normalizeMessages(value) {
    const messages = (Array.isArray(value) ? value : [])
      .map((message) => {
        if (!message || typeof message !== "object" || Array.isArray(message)) {
          return null;
        }
        if (message.retracted === true || message.failed === true) return null;
        const role =
          message.role === "assistant" || message.role === "user"
            ? message.role
            : "";
        const content =
          typeof message.content === "string" ? message.content.trim() : "";
        return role && content
          ? {
              role,
              content: content.slice(0, MAX_MESSAGE_LENGTH),
            }
          : null;
      })
      .filter(Boolean)
      .slice(-MAX_MESSAGES);
    if (!messages.length) {
      throw createOfflineHeartApiError(
        "没有可用于理解上下文的线下聊天记录。",
        {
          title: "缺少线下聊天记录",
          nextStep: "等线下回复保存完成后重新生成心声。",
        },
      );
    }
    return messages;
  }

  function normalizeNarrative(value) {
    const narrative =
      typeof value === "string"
        ? value.trim().slice(0, MAX_NARRATIVE_LENGTH)
        : "";
    if (!narrative) {
      throw createOfflineHeartApiError("这次线下剧情没有可生成心声的正文。", {
        title: "线下剧情为空",
        nextStep: "等线下剧情完整显示后再重新生成心声。",
      });
    }
    return narrative;
  }

  function normalizeUserProfile(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const name = String(value.name || "").trim().slice(0, 24);
    const persona = cleanText(value.persona);
    return name && persona ? { name, persona } : null;
  }

  function normalizeWorldBook(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const name = String(value.name || "").trim().slice(0, 80);
    const content = cleanText(value.content);
    return name && content ? { name, content } : null;
  }

  function normalizeLatestHeartThought(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const emotion = cleanText(value.emotion, MAX_EMOTION_LENGTH).replace(
      /\s+/g,
      " ",
    );
    const thought = cleanText(value.thought, MAX_THOUGHT_LENGTH);
    return emotion || thought ? { emotion, thought } : null;
  }

  function buildRequestBody(options = {}) {
    const body = {
      ...normalizeConfig(options.config),
      roleId: normalizeRoleId(options.roleId),
      messageId: normalizeMessageId(options.messageId),
      characterName: String(options.characterName || "").trim().slice(0, 24),
      persona: cleanText(options.persona),
      messages: normalizeMessages(options.messages),
      narrative: normalizeNarrative(options.narrative),
    };
    const userProfile = normalizeUserProfile(options.userProfile);
    if (userProfile) body.userProfile = userProfile;
    const worldBook = normalizeWorldBook(options.worldBook);
    if (worldBook) body.worldBook = worldBook;
    const memoryContext = String(options.memoryContext || "")
      .trim()
      .slice(0, MAX_MEMORY_CONTEXT_LENGTH);
    if (memoryContext) body.memoryContext = memoryContext;
    const latestHeartThought = normalizeLatestHeartThought(
      options.latestHeartThought,
    );
    if (latestHeartThought) body.latestHeartThought = latestHeartThought;
    return body;
  }

  function normalizeHeartThought(value) {
    const source =
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      value.data &&
      typeof value.data === "object" &&
      !Array.isArray(value.data)
        ? value.data
        : value;
    const emotion = cleanText(source?.emotion, MAX_EMOTION_LENGTH).replace(
      /\s+/g,
      " ",
    );
    const thought = cleanText(source?.thought, MAX_THOUGHT_LENGTH);
    if (!emotion) {
      throw createOfflineHeartApiError(
        "模型返回的线下心声没有非空的情绪标签。",
        {
          title: "线下情绪为空",
          nextStep: "重新生成线下心声；如果连续出现，请换用能稳定输出 JSON 的模型。",
        },
      );
    }
    if (!thought) {
      throw createOfflineHeartApiError(
        "模型返回的线下心声没有非空的内心想法。",
        {
          title: "线下心声内容为空",
          nextStep: "重新生成线下心声；如果连续出现，请换用能稳定输出 JSON 的模型。",
        },
      );
    }
    return { emotion, thought };
  }

  function isOfflineMessage(message) {
    return (
      String(message?.chatMode || "")
        .trim()
        .toLowerCase() === "offline"
    );
  }

  function applyHeartThoughtToMessages(messages, value, expected = {}) {
    if (!Array.isArray(messages)) {
      return { changed: false, updatedMessage: null, reason: "invalid_messages" };
    }

    let data;
    try {
      data = normalizeHeartThought(value);
    } catch {
      return { changed: false, updatedMessage: null, reason: "invalid_heart" };
    }

    const messageId = String(expected.messageId || "").trim();
    const roleId = String(expected.roleId || "").trim();
    if (!messageId || !roleId) {
      return {
        changed: false,
        updatedMessage: null,
        reason: "missing_expectation",
      };
    }

    const message = messages.find((item) => item?.id === messageId);
    if (!message || message.role !== "assistant") {
      return { changed: false, updatedMessage: null, reason: "not_found" };
    }
    if (message.characterId !== roleId) {
      return { changed: false, updatedMessage: null, reason: "role_mismatch" };
    }
    if (!isOfflineMessage(message)) {
      return { changed: false, updatedMessage: null, reason: "not_offline" };
    }
    if (
      message.retracted === true ||
      message.failed === true ||
      message.retractedMode
    ) {
      return { changed: false, updatedMessage: null, reason: "not_current" };
    }

    message.emotion = data.emotion;
    message.thought = data.thought;
    return { changed: true, updatedMessage: message, data, reason: "" };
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
    const setTimeoutImpl = options.setTimeoutImpl || root.setTimeout;
    const clearTimeoutImpl = options.clearTimeoutImpl || root.clearTimeout;
    const endpoint = String(options.endpoint || OFFLINE_HEART_ENDPOINT);

    async function requestHeartThought(requestOptions = {}) {
      if (!fetchImpl) {
        throw createOfflineHeartApiError(
          "当前浏览器无法发送线下心声请求。",
          {
            title: "浏览器不支持网络请求",
            nextStep: "请更新浏览器或改用最新版 Chrome、Edge、Safari。",
          },
        );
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
            redactSecrets(
              readPayloadMessage(payload) ||
                `线下心声接口返回 HTTP ${response.status}。`,
              body.apiKey,
            );
          throw createOfflineHeartApiError(message, {
            status: response.status,
            title:
              redactSecrets(
                payload?.error?.title ||
                  `线下心声请求失败（HTTP ${response.status}）`,
                body.apiKey,
              ),
            nextStep:
              redactSecrets(
                payload?.error?.nextStep ||
                  "检查 API 配置和模型服务状态后重试生成线下心声。",
                body.apiKey,
              ),
          });
        }
        if (parseFailed || !payload) {
          throw createOfflineHeartApiError(
            "线下心声接口返回了无法识别的数据，没有保存这次结果。",
            {
              status: response.status,
              title: "线下心声接口返回格式异常",
              nextStep:
                "刷新页面后重试；如果仍然出现，请检查测试站是否已部署最新版本。",
            },
          );
        }
        if (payload.ok === false) {
          throw createOfflineHeartApiError(
            redactSecrets(
              readPayloadMessage(payload) ||
                "模型服务没有完成线下心声生成。",
              body.apiKey,
            ),
            {
              status: response.status,
              title: redactSecrets(
                payload.error?.title || "线下心声生成失败",
                body.apiKey,
              ),
              nextStep:
                redactSecrets(
                  payload.error?.nextStep ||
                    "检查 API 配置和模型服务状态后重试生成线下心声。",
                  body.apiKey,
                ),
            },
          );
        }

        return normalizeHeartThought(payload.data || payload);
      } catch (error) {
        if (error?.name === "OfflineHeartApiError") throw error;
        if (error?.name === "AbortError") {
          throw createOfflineHeartApiError(
            `线下心声接口在 ${Math.round(timeoutMs / 1000)} 秒内没有响应。`,
            {
              status: 0,
              title: "线下心声生成超时",
              nextStep: "检查网络和模型负载后重试生成线下心声。",
            },
          );
        }
        throw createOfflineHeartApiError(
          redactSecrets(
            error?.message || "无法连接线下心声接口。",
            body.apiKey,
          ),
          {
            status: 0,
            title: "无法连接线下心声接口",
            nextStep:
              "确认页面服务正在运行、网络可用，然后重试生成线下心声。",
          },
        );
      } finally {
        clearTimeoutImpl(timeout);
      }
    }

    return Object.freeze({
      buildRequestBody,
      requestHeartThought,
    });
  }

  const defaultClient = createClient();

  return Object.freeze({
    DEFAULT_TIMEOUT_MS,
    OFFLINE_HEART_ENDPOINT,
    applyHeartThoughtToMessages,
    buildRequestBody,
    cleanText,
    createClient,
    createOfflineHeartApiError,
    normalizeHeartThought,
    normalizeMessages,
    redactSecrets,
    requestHeartThought: (...args) =>
      defaultClient.requestHeartThought(...args),
  });
});
