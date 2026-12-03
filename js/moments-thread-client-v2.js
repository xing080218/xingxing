"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMomentsThreadClient = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_TIMEOUT_MS = 140000;
  const MAX_HISTORY_MESSAGES = 8;
  const MAX_THREAD_REPLIES = 20;
  const MAX_MEMORY_CONTEXT_LENGTH = 4000;
  const MAX_REPLY_LENGTH = 600;

  function normalizeConfig(value) {
    const source = value && typeof value === "object" ? value : {};
    return {
      apiProvider:
        String(source.apiProvider || source.api_provider || "openai")
          .trim()
          .toLowerCase() || "openai",
      apiUrl: String(source.apiUrl || "").trim(),
      apiKey: String(source.apiKey || "").trim(),
      modelName: String(source.modelName || "").trim(),
    };
  }

  function cleanText(value, limit = Number.POSITIVE_INFINITY) {
    return Array.from(
      String(value || "")
        .replace(/\r\n?/gu, "\n")
        .replace(/\u0000/gu, "")
        .trim(),
    )
      .slice(0, limit)
      .join("");
  }

  function isCharacterAuthorThread(moment, interaction) {
    return Boolean(
      moment?.authorType === "character" &&
        cleanText(moment.authorId, 200) &&
        cleanText(moment.authorId, 200) ===
          cleanText(interaction?.characterId, 200),
    );
  }

  function messageText(message) {
    if (!message || typeof message !== "object") return "";
    if (
      message.role === "assistant" &&
      typeof message.speech === "string" &&
      message.speech.trim()
    ) {
      return cleanText(message.speech);
    }
    return cleanText(message.content);
  }

  function buildRecentContext(messages) {
    return (Array.isArray(messages) ? messages : [])
      .filter(
        (message) =>
          message &&
          (message.role === "user" || message.role === "assistant") &&
          messageText(message) &&
          !message.retracted &&
          !message.failed &&
          !message.pendingReply &&
          !message.error,
      )
      .slice(-MAX_HISTORY_MESSAGES)
      .map((message) => ({
        role: message.role,
        content: messageText(message),
      }));
  }

  function threadReplies(interaction) {
    return (Array.isArray(interaction?.replies)
      ? interaction.replies
      : []
    )
      .filter(
        (reply) =>
          reply &&
          (reply.author === "user" || reply.author === "character") &&
          cleanText(reply.content) &&
          reply.status !== "pending" &&
          reply.status !== "failed",
      )
      .slice(-MAX_THREAD_REPLIES);
  }

  function buildThreadPrompt({
    character,
    moment,
    interaction,
    userReply,
  }) {
    const characterName = cleanText(character?.name, 120);
    const momentContent = cleanText(moment?.content, 2000);
    const originalComment = cleanText(interaction?.comment, 600);
    const latestReply = cleanText(userReply?.content, MAX_REPLY_LENGTH);
    const characterMomentThread = isCharacterAuthorThread(
      moment,
      interaction,
    );
    const imageCount = Array.isArray(moment?.imageIds)
      ? new Set(
          moment.imageIds.filter(
            (id) => typeof id === "string" && id.trim(),
          ),
        ).size
      : 0;

    if (!characterName || !latestReply) return "";
    if (!characterMomentThread && !originalComment) return "";

    const thread = threadReplies(interaction)
      .map((reply) => {
        const name = reply.author === "user" ? "我" : characterName;
        return `${name}：${cleanText(reply.content, MAX_REPLY_LENGTH)}`;
      })
      .join("\n");
    const photoContext = imageCount
      ? `朋友圈包含 ${imageCount} 张照片；照片不会以文字或二进制形式提供给模型，请不要猜测照片画面。`
      : "";

    if (characterMomentThread) {
      return [
        `你正在扮演“${characterName}”，这是你发布的一条朋友圈。`,
        "用户“我”在你发布的朋友圈下留言，请你作为动态作者，在评论区自然回复。",
        "请结合角色人设、世界书、本人设定和最近聊天，只回应我最新一条留言，并延续当前回复线程。",
        "只输出一条纯文本回复：不要输出 XML、JSON、Markdown、角色名、引号包裹、解释、前后缀或格式说明。",
        "不要替我说话，也不要重复整段动态。",
        "朋友圈正文：",
        momentContent || "（这条动态没有文字，只包含照片。）",
        photoContext,
        thread ? `当前朋友圈回复线程：\n${thread}` : "",
        `我最新留言：${latestReply}`,
      ]
        .filter(Boolean)
        .join("\n");
    }

    return [
      `你正在扮演“${characterName}”，和用户“我”在朋友圈评论区继续对话。`,
      "请结合角色人设、世界书、本人设定和最近聊天，生成一条自然、简短的回复。",
      "只回应我最新一条评论，并保持当前评论线程的语境。",
      "只输出一条纯文本回复：不要输出 XML、JSON、Markdown、角色名、引号包裹、解释、前后缀或格式说明。",
      "不要替我说话，也不要重复整段动态。",
      "朋友圈正文：",
      momentContent || "（这条动态没有文字，只包含照片。）",
      photoContext,
      `你在评论区的原评论：${originalComment}`,
      thread ? `当前评论区线程：\n${thread}` : "",
      `我最新回复：${latestReply}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  function buildRequestBody({
    character,
    config,
    moment,
    interaction,
    userReply,
    messages = [],
    worldBook = null,
    userProfile = null,
    memoryContext = "",
  }) {
    if (!character?.id || !character?.name) {
      throw new Error("朋友圈线程请求缺少角色资料。");
    }

    const persona = cleanText(character.persona);
    if (!persona) {
      throw new Error("角色人设为空，无法生成朋友圈评论回复。");
    }

    const normalizedConfig = normalizeConfig(config);
    if (
      !normalizedConfig.apiUrl ||
      !normalizedConfig.apiKey ||
      !normalizedConfig.modelName
    ) {
      throw new Error("朋友圈线程请求缺少 API 地址、API Key 或模型名。");
    }

    const prompt = buildThreadPrompt({
      character,
      moment,
      interaction,
      userReply,
    });
    if (!prompt) {
      throw new Error("朋友圈线程请求缺少动态、角色评论或用户最新回复。");
    }

    const history = buildRecentContext(messages);
    const requestMessages = [
      ...history,
      {
        role: "user",
        content: prompt,
      },
    ];
    if (requestMessages.length > 21) {
      throw new Error("朋友圈线程请求的上下文条数超过接口限制。");
    }

    const body = {
      apiProvider: normalizedConfig.apiProvider,
      apiUrl: normalizedConfig.apiUrl,
      apiKey: normalizedConfig.apiKey,
      modelName: normalizedConfig.modelName,
      roleId: String(character.id).trim(),
      characterName: String(character.name).trim(),
      persona,
      messages: requestMessages,
    };
    if (worldBook?.name && worldBook?.content) {
      body.worldBook = {
        name: cleanText(worldBook.name, 200),
        content: cleanText(worldBook.content),
      };
    }
    if (userProfile?.name && userProfile?.persona) {
      body.userProfile = {
        name: cleanText(userProfile.name, 120),
        persona: cleanText(userProfile.persona),
      };
    }
    const safeMemoryContext = cleanText(
      memoryContext,
      MAX_MEMORY_CONTEXT_LENGTH,
    );
    if (safeMemoryContext) {
      body.memoryContext = safeMemoryContext;
    }
    return body;
  }

  function valueFromObject(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return "";
    }
    return value.content || value.comment || value.reply || value.text || "";
  }

  function extractJsonValue(value) {
    const raw = String(value || "").trim();
    if (!raw.startsWith("{")) return "";
    try {
      return valueFromObject(JSON.parse(raw));
    } catch {
      const start = raw.indexOf("{");
      const end = raw.lastIndexOf("}");
      if (start < 0 || end <= start) return "";
      try {
        return valueFromObject(JSON.parse(raw.slice(start, end + 1)));
      } catch {
        return "";
      }
    }
  }

  function stripMarkup(text) {
    return String(text || "")
      .replace(/```(?:json|text)?\s*([\s\S]*?)```/giu, "$1")
      .replace(
        /<(?:emotion|thought)\b[^>]*>[\s\S]*?<\/(?:emotion|thought)>/giu,
        "",
      )
      .replace(/<\/?[A-Za-z][^>]*>/gu, "")
      .replace(/<[^>]*$/gu, "")
      .replace(/&lt;/giu, "<")
      .replace(/&gt;/giu, ">")
      .replace(/&quot;/giu, '"')
      .replace(/&#39;|&apos;/giu, "'")
      .replace(/&amp;/giu, "&");
  }

  function normalizePlainReply(value) {
    const original = valueFromObject(value) || value;
    let text = String(original || "");
    const speech = /<speech\b[^>]*>([\s\S]*?)<\/speech>/iu.exec(text);
    if (speech) {
      text = speech[1];
    } else {
      const jsonValue = extractJsonValue(text);
      if (jsonValue) text = jsonValue;
    }
    text = stripMarkup(text)
      .replace(/^(?:评论|回复|角色回复)\s*[:：]\s*/u, "")
      .replace(/[ \t]+/gu, " ")
      .replace(/\n{2,}/gu, "\n")
      .trim();
    const quotePairs = [
      ['"', '"'],
      ["'", "'"],
      ["“", "”"],
      ["‘", "’"],
    ];
    for (const [opening, closing] of quotePairs) {
      if (
        text.startsWith(opening) &&
        text.endsWith(closing) &&
        text.length > opening.length + closing.length
      ) {
        text = text.slice(opening.length, -closing.length).trim();
        break;
      }
    }
    return Array.from(text).slice(0, MAX_REPLY_LENGTH).join("");
  }

  function createApiError(response, payload) {
    const error = new Error(
      payload?.error?.message ||
        payload?.message ||
        `模型服务返回 HTTP ${response.status}。`,
    );
    error.name = "MomentsThreadApiError";
    error.apiError = payload?.error || null;
    error.status = Number(response.status) || 0;
    return error;
  }

  async function generateReply(options = {}) {
    const requestBody = buildRequestBody(options);
    const enrichedRequestBody =
      (await root.PocketLabCharacterEmotionContext?.enrichRequest?.(
        requestBody,
        options.character?.id,
        options.messages,
      )) || requestBody;
    const timeoutMs = Math.max(
      5000,
      Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS,
    );
    const controller = new AbortController();
    const timeout = root.setTimeout(() => controller.abort(), timeoutMs);

    try {
      let response;
      try {
        response = await root.fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(enrichedRequestBody),
          signal: controller.signal,
          credentials: "same-origin",
        });
      } catch (error) {
        if (error?.name === "AbortError") {
          error.name = "MomentsThreadTimeout";
          error.apiError = {
            title: "角色回复等待超时",
            message: `模型在 ${Math.round(timeoutMs / 1000)} 秒内没有返回完整结果。`,
            nextStep: "检查网络和服务商状态后，点击线程里的“重试”。",
            status: 0,
          };
        }
        throw error;
      }

      const payload = await response.json().catch(() => null);
      if (!payload) {
        const error = new Error(
          `本地聊天服务返回了无法识别的结果（HTTP ${response.status}）。`,
        );
        error.name = "MomentsThreadApiError";
        error.status = Number(response.status) || 0;
        error.apiError = {
          title: "模型服务返回格式异常",
          message: error.message,
          nextStep: "刷新页面后重试；如果仍然出现，请检查网站服务是否正常运行。",
        };
        throw error;
      }
      if (!response.ok || payload.ok === false) {
        throw createApiError(response, payload);
      }

      const content = normalizePlainReply(
        payload.reply ?? payload.content ?? "",
      );
      if (!content) {
        const error = new Error("模型没有返回可用的纯文本回复。");
        error.name = "MomentsThreadFormatError";
        error.status = Number(payload.status) || 0;
        error.apiError = {
          title: "角色没有返回可用回复",
          message: "服务商完成了请求，但回复为空或只有格式标签。",
          nextStep: "点击“重试”；如果连续出现，请换用能稳定输出纯文本的对话模型。",
        };
        throw error;
      }
      return {
        content,
        status: Number(payload.status) || 0,
      };
    } finally {
      root.clearTimeout(timeout);
    }
  }

  return Object.freeze({
    DEFAULT_TIMEOUT_MS,
    MAX_HISTORY_MESSAGES,
    MAX_THREAD_REPLIES,
    MAX_REPLY_LENGTH,
    normalizeConfig,
    isCharacterAuthorThread,
    buildRecentContext,
    buildThreadPrompt,
    buildRequestBody,
    normalizePlainReply,
    generateReply,
  });
});
