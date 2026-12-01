"use strict";

((root, factory) => {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabChatHistorySearchModel = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const DEFAULT_LIMIT = 100;
  const DEFAULT_SNIPPET_LENGTH = 150;

  function cleanText(value) {
    return String(value == null ? "" : value)
      .replace(/[\u200B-\u200D\uFEFF]/gu, "")
      .trim();
  }

  function compactText(value) {
    return cleanText(value).replace(/\s+/gu, " ");
  }

  function normalizeChatMode(value) {
    return String(value || "").trim().toLowerCase() === "offline"
      ? "offline"
      : "online";
  }

  function getMessageText(message) {
    if (
      !message ||
      message.retracted === true ||
      (message.role !== "user" && message.role !== "assistant")
    ) {
      return "";
    }

    const content = cleanText(message.content);
    const speech = cleanText(message.speech);
    const chatMode = normalizeChatMode(message.chatMode);

    if (chatMode === "offline") return content || speech;
    return speech || content;
  }

  function buildSnippet(text, query, maxLength = DEFAULT_SNIPPET_LENGTH) {
    const source = compactText(text);
    const keyword = compactText(query);
    if (!source || !keyword) return source;

    const safeMaxLength = Math.max(20, Number(maxLength) || DEFAULT_SNIPPET_LENGTH);
    const characters = Array.from(source);
    if (characters.length <= safeMaxLength) return source;

    const matchIndex = source.toLowerCase().indexOf(keyword.toLowerCase());
    if (matchIndex < 0) {
      return `${characters.slice(0, safeMaxLength - 1).join("")}…`;
    }

    const matchCharacterIndex = Array.from(source.slice(0, matchIndex)).length;
    const before = Math.floor((safeMaxLength - keyword.length) / 2);
    const start = Math.max(0, matchCharacterIndex - Math.max(10, before));
    const end = Math.min(characters.length, start + safeMaxLength);
    const adjustedStart = Math.max(0, end - safeMaxLength);
    const snippet = characters.slice(adjustedStart, end).join("");

    return `${adjustedStart > 0 ? "…" : ""}${snippet}${
      end < characters.length ? "…" : ""
    }`;
  }

  function normalizeLimit(value) {
    const limit = Number(value);
    if (!Number.isFinite(limit)) return DEFAULT_LIMIT;
    return Math.min(500, Math.max(1, Math.floor(limit)));
  }

  function searchMessages(messages, rawQuery, options = {}) {
    const source = Array.isArray(messages) ? messages : [];
    const query = compactText(rawQuery);
    const roleId = cleanText(options.roleId);
    const limit = normalizeLimit(options.limit);

    if (!query) {
      return {
        query: "",
        items: [],
        total: 0,
        scanned: source.length,
      };
    }

    const normalizedQuery = query.toLowerCase();
    const matches = [];

    source.forEach((message, sourceIndex) => {
      if (roleId && cleanText(message?.characterId) !== roleId) return;

      const text = getMessageText(message);
      if (!text || !text.toLowerCase().includes(normalizedQuery)) return;

      matches.push({
        id: cleanText(message.id),
        role: message.role,
        chatMode: normalizeChatMode(message.chatMode),
        createdAt: Number(message.createdAt) || 0,
        text,
        snippet: buildSnippet(
          text,
          query,
          options.snippetLength || DEFAULT_SNIPPET_LENGTH,
        ),
        sourceIndex,
      });
    });

    matches.sort(
      (left, right) =>
        right.createdAt - left.createdAt ||
        right.sourceIndex - left.sourceIndex,
    );

    return {
      query,
      items: matches.slice(0, limit),
      total: matches.length,
      scanned: source.length,
    };
  }

  return Object.freeze({
    DEFAULT_LIMIT,
    DEFAULT_SNIPPET_LENGTH,
    buildSnippet,
    compactText,
    getMessageText,
    normalizeChatMode,
    searchMessages,
  });
});
