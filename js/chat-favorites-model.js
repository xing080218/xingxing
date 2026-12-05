"use strict";

((root, factory) => {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabChatFavoritesModel = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const STORAGE_VERSION = 1;
  const MAX_ID_LENGTH = 200;
  const MAX_NAME_LENGTH = 160;
  const MAX_CONTENT_LENGTH = 50000;
  const VALID_SENDERS = Object.freeze(["user", "assistant"]);
  const VALID_CHAT_MODES = Object.freeze(["online", "offline"]);

  function cleanText(value, maxLength = Infinity) {
    const text = String(value ?? "").trim();
    return Array.from(text).slice(0, maxLength).join("");
  }

  function normalizeSender(value) {
    const sender = cleanText(value).toLowerCase();
    return VALID_SENDERS.includes(sender) ? sender : "";
  }

  function normalizeChatMode(value) {
    const chatMode = cleanText(value).toLowerCase();
    return VALID_CHAT_MODES.includes(chatMode) ? chatMode : "online";
  }

  function normalizeBubbleIndex(value, sender, chatMode) {
    if (sender !== "assistant" || chatMode !== "online") return null;
    const index = Number(value);
    return Number.isInteger(index) && index >= 0 ? index : null;
  }

  function normalizeTimestamp(value, fallback = 0) {
    const timestamp = Number(value);
    return Number.isFinite(timestamp) && timestamp > 0
      ? Math.trunc(timestamp)
      : fallback;
  }

  function dedupeKey(record) {
    const characterId = cleanText(record?.characterId, MAX_ID_LENGTH);
    const messageId = cleanText(record?.messageId, MAX_ID_LENGTH);
    if (!characterId || !messageId) return "";
    const bubbleIndex =
      Number.isInteger(record?.bubbleIndex) && record.bubbleIndex >= 0
        ? String(record.bubbleIndex)
        : "whole";
    return `${characterId}\u0000${messageId}\u0000${bubbleIndex}`;
  }

  function normalizeRecord(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    const id = cleanText(value.id, MAX_ID_LENGTH);
    const characterId = cleanText(value.characterId, MAX_ID_LENGTH);
    const messageId = cleanText(value.messageId, MAX_ID_LENGTH);
    const sender = normalizeSender(value.sender);
    const content = cleanText(value.content, MAX_CONTENT_LENGTH);
    if (!id || !characterId || !messageId || !sender || !content) {
      return null;
    }

    const chatMode = normalizeChatMode(value.chatMode);
    const createdAt = normalizeTimestamp(value.createdAt);
    const messageCreatedAt = normalizeTimestamp(
      value.messageCreatedAt,
      createdAt,
    );
    return {
      id,
      characterId,
      characterName:
        cleanText(value.characterName, MAX_NAME_LENGTH) || "未命名角色",
      messageId,
      bubbleIndex: normalizeBubbleIndex(
        value.bubbleIndex,
        sender,
        chatMode,
      ),
      sender,
      chatMode,
      content,
      messageCreatedAt,
      createdAt,
    };
  }

  function sortRecords(records) {
    return records.slice().sort((left, right) => {
      const createdDifference = right.createdAt - left.createdAt;
      if (createdDifference) return createdDifference;
      return left.id.localeCompare(right.id);
    });
  }

  function normalizeData(value) {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const rawRecords = Array.isArray(source.records) ? source.records : [];
    const seenKeys = new Set();
    const seenIds = new Set();
    const records = [];

    rawRecords.forEach((item) => {
      const record = normalizeRecord(item);
      if (!record) return;
      const key = dedupeKey(record);
      if (!key || seenKeys.has(key) || seenIds.has(record.id)) return;
      seenKeys.add(key);
      seenIds.add(record.id);
      records.push(record);
    });

    return {
      version: STORAGE_VERSION,
      records: sortRecords(records),
    };
  }

  function addRecord(value, input) {
    const data = normalizeData(value);
    const record = normalizeRecord(input);
    if (!record) {
      throw new Error("收藏记录缺少角色、消息、发送方或内容。");
    }

    const key = dedupeKey(record);
    const existing = data.records.find(
      (item) => dedupeKey(item) === key || item.id === record.id,
    );
    if (existing) {
      return {
        data,
        record: existing,
        added: false,
        duplicate: true,
      };
    }

    return {
      data: {
        version: STORAGE_VERSION,
        records: sortRecords([record, ...data.records]),
      },
      record,
      added: true,
      duplicate: false,
    };
  }

  function removeRecord(value, recordId) {
    const data = normalizeData(value);
    const id = cleanText(recordId, MAX_ID_LENGTH);
    const records = data.records.filter((record) => record.id !== id);
    return {
      data: {
        version: STORAGE_VERSION,
        records,
      },
      removed: records.length !== data.records.length,
    };
  }

  function groupByCharacter(value, resolveCharacterName = null) {
    const data = normalizeData(value);
    const groups = new Map();

    data.records.forEach((record) => {
      if (!groups.has(record.characterId)) {
        groups.set(record.characterId, {
          characterId: record.characterId,
          characterName: record.characterName,
          records: [],
          latestAt: 0,
        });
      }
      const group = groups.get(record.characterId);
      group.records.push(record);
      group.latestAt = Math.max(group.latestAt, record.createdAt);
    });

    return Array.from(groups.values())
      .map((group) => {
        let resolvedName = "";
        if (typeof resolveCharacterName === "function") {
          try {
            resolvedName = cleanText(
              resolveCharacterName(group.characterId, group.characterName),
              MAX_NAME_LENGTH,
            );
          } catch {
            resolvedName = "";
          }
        }
        return {
          ...group,
          characterName:
            resolvedName || group.characterName || "未命名角色",
        };
      })
      .sort((left, right) => {
        const latestDifference = right.latestAt - left.latestAt;
        if (latestDifference) return latestDifference;
        return left.characterName.localeCompare(right.characterName);
      });
  }

  return Object.freeze({
    STORAGE_VERSION,
    MAX_ID_LENGTH,
    MAX_NAME_LENGTH,
    MAX_CONTENT_LENGTH,
    VALID_SENDERS,
    VALID_CHAT_MODES,
    cleanText,
    normalizeSender,
    normalizeChatMode,
    normalizeRecord,
    normalizeData,
    sortRecords,
    dedupeKey,
    addRecord,
    removeRecord,
    groupByCharacter,
  });
});
