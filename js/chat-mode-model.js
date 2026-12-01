"use strict";

(() => {
  const ONLINE_CHAT_MODE = "online";
  const OFFLINE_CHAT_MODE = "offline";
  const VALID_CHAT_MODES = Object.freeze([
    ONLINE_CHAT_MODE,
    OFFLINE_CHAT_MODE,
  ]);

  function normalizeChatMode(value) {
    return String(value || "").trim().toLowerCase() === OFFLINE_CHAT_MODE
      ? OFFLINE_CHAT_MODE
      : ONLINE_CHAT_MODE;
  }

  function isOfflineChatMode(value) {
    return normalizeChatMode(value) === OFFLINE_CHAT_MODE;
  }

  function getHistoryPrefix(value) {
    return isOfflineChatMode(value) ? "[线下聊天]" : "[线上聊天]";
  }

  function normalizeOfflineText(value) {
    let text = String(value || "")
      .replace(/\r\n?/g, "\n")
      .replace(/^```[^\n]*\n?/gm, "")
      .replace(/```$/gm, "")
      .replace(/<\/?[\s\S]*?>/g, "")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "");

    text = text
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/g, ""))
      .join("\n")
      .replace(/\n[ \t]*\n[ \t]*\n+/g, "\n\n")
      .trim();

    return text;
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderOfflineNarrativeHtml(value) {
    const escaped = escapeHtml(normalizeOfflineText(value));
    return escaped
      .replace(/“([^”]*?)”/g, '<span class="offline-dialogue">“$1”</span>')
      .replace(/「([^」]*?)」/g, '<span class="offline-dialogue">「$1」</span>')
      .replace(/\n/g, "<br />");
  }

  function getMessageChatMode(message) {
    return normalizeChatMode(message && message.chatMode);
  }

  function filterMessagesByChatMode(messages, value) {
    const mode = normalizeChatMode(value);
    return (Array.isArray(messages) ? messages : []).filter(
      (message) => getMessageChatMode(message) === mode,
    );
  }

  const api = Object.freeze({
    ONLINE_CHAT_MODE,
    OFFLINE_CHAT_MODE,
    VALID_CHAT_MODES,
    escapeHtml,
    filterMessagesByChatMode,
    getHistoryPrefix,
    getMessageChatMode,
    isOfflineChatMode,
    normalizeChatMode,
    normalizeOfflineText,
    renderOfflineNarrativeHtml,
  });

  if (typeof window !== "undefined") {
    window.PocketLabChatMode = api;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})();
