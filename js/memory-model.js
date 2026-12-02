"use strict";

((root, factory) => {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMemoryModel = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const PRIMARY_ROLE_ID = "primary-character";
  const CHAT_MODES = Object.freeze(["online", "offline"]);
  const MEMORY_TYPES = Object.freeze(["short", "long"]);
  const MEMORY_STATUSES = Object.freeze(["sent", "pending"]);

  function normalizeStableId(value) {
    if (typeof value !== "string") return "";
    const normalized = value.trim();
    return normalized && normalized.length <= 200 ? normalized : "";
  }

  function hasOwn(value, key) {
    return Boolean(
      value &&
        typeof value === "object" &&
        Object.prototype.hasOwnProperty.call(value, key),
    );
  }

  function getMemoryRoleId(value, fallbackRoleId = "") {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};

    if (hasOwn(source, "roleId")) {
      return normalizeStableId(source.roleId);
    }
    if (hasOwn(source, "characterId")) {
      return normalizeStableId(source.characterId);
    }
    return normalizeStableId(fallbackRoleId);
  }

  function uniqueStableIds(value) {
    if (!Array.isArray(value)) return [];
    const ids = [];
    const seen = new Set();
    value.forEach((entry) => {
      const id = normalizeStableId(entry);
      if (!id || seen.has(id)) return;
      seen.add(id);
      ids.push(id);
    });
    return ids;
  }

  function normalizeNonNegativeInteger(value, fallback = 0) {
    const count = Number(value);
    if (!Number.isFinite(count) || count < 0) return fallback;
    return Math.floor(count);
  }

  function normalizeMemoryChatMode(value) {
    const mode = typeof value === "string" ? value.trim() : "";
    return CHAT_MODES.includes(mode) ? mode : "";
  }

  function getMemoryChatMode(value, fallback = "online") {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return (
      normalizeMemoryChatMode(source.chatMode) ||
      normalizeMemoryChatMode(fallback) ||
      "online"
    );
  }

  function memoryCounterId(roleId, chatMode = "online") {
    const normalizedRoleId = normalizeStableId(roleId);
    const normalizedMode = normalizeMemoryChatMode(chatMode) || "online";
    return normalizedRoleId
      ? `${normalizedRoleId}::${normalizedMode}`
      : "";
  }

  function normalizeMemoryRecord(value, fallbackRoleId = PRIMARY_ROLE_ID) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    const source = value;
    const id = normalizeStableId(source.id);
    const roleId = getMemoryRoleId(source, fallbackRoleId);
    if (!id || !roleId) return null;

    const summaryValue =
      typeof source.summary === "string"
        ? source.summary
        : typeof source.content === "string"
          ? source.content
          : "";
    const summary = summaryValue.trim();
    const titleValue =
      typeof source.title === "string" ? source.title.trim() : "";
    const status = MEMORY_STATUSES.includes(source.status)
      ? source.status
      : "sent";
    const type = MEMORY_TYPES.includes(source.type) ? source.type : "short";
    const chatMode = getMemoryChatMode(source);
    const fallbackTitle = status === "pending" ? "待生成记忆" : "未命名记忆";
    const title = (titleValue || summary.slice(0, 80) || fallbackTitle).slice(
      0,
      120,
    );
    const createTime = Number(
      source.createTime ?? source.createdAt ?? source.timestamp,
    );
    const normalized = {
      ...source,
      id,
      roleId,
      chatMode,
      type,
      title,
      summary,
      createTime:
        Number.isFinite(createTime) && createTime >= 0
          ? createTime
          : Date.now(),
      status,
    };
    delete normalized.characterId;
    delete normalized.content;
    delete normalized.createdAt;
    delete normalized.timestamp;
    return normalized;
  }

  function validateMemoryRecord(value, fallbackRoleId = PRIMARY_ROLE_ID) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("记忆记录格式不正确。");
    }
    const id = normalizeStableId(value.id);
    if (!id) {
      throw new Error("记忆记录缺少稳定编号。");
    }
    if (!getMemoryRoleId(value, fallbackRoleId)) {
      throw new Error(`记忆 ${id} 的角色编号无效。`);
    }
    if (value.type !== undefined && !MEMORY_TYPES.includes(value.type)) {
      throw new Error(`记忆 ${id} 的类型无效。`);
    }
    if (value.status !== undefined && !MEMORY_STATUSES.includes(value.status)) {
      throw new Error(`记忆 ${id} 的状态无效。`);
    }
    if (
      value.chatMode !== undefined &&
      value.chatMode !== "" &&
      !CHAT_MODES.includes(value.chatMode)
    ) {
      throw new Error(`记忆 ${id} 的聊天模式无效。`);
    }

    const normalized = normalizeMemoryRecord(value, fallbackRoleId);
    if (!normalized) {
      throw new Error(`记忆 ${id} 的编号或角色无效。`);
    }
    if (normalized.status === "sent" && !normalized.summary) {
      throw new Error(`记忆 ${id} 的总结内容为空。`);
    }
    return normalized;
  }

  function normalizeMemoryCounter(value, fallbackRoleId = "") {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const roleId = getMemoryRoleId(source, fallbackRoleId);
    if (!roleId) return null;

    const validMessageIds = uniqueStableIds(source.validMessageIds);
    const validMessageIdSet = new Set(validMessageIds);
    const shortCoveredMessageIds = uniqueStableIds(
      source.shortCoveredMessageIds,
    ).filter((id) => validMessageIdSet.has(id));
    const longCoveredMemoryIds = uniqueStableIds(source.longCoveredMemoryIds);
    const updatedAt = Number(source.updatedAt);
    const chatMode = getMemoryChatMode(source);

    return {
      ...source,
      id: memoryCounterId(roleId, chatMode),
      roleId,
      chatMode,
      validMessageIds,
      validMessageCount: validMessageIds.length,
      shortCoveredMessageIds,
      shortMemoryCount: normalizeNonNegativeInteger(source.shortMemoryCount),
      longCoveredMemoryIds,
      longMemoryCount: normalizeNonNegativeInteger(source.longMemoryCount),
      updatedAt:
        Number.isFinite(updatedAt) && updatedAt >= 0
          ? updatedAt
          : Date.now(),
    };
  }

  function emptyMemoryCounter(roleId, chatMode = "online") {
    const normalizedRoleId = normalizeStableId(roleId);
    const normalizedMode = normalizeMemoryChatMode(chatMode) || "online";
    return {
      id: memoryCounterId(normalizedRoleId, normalizedMode),
      roleId: normalizedRoleId,
      chatMode: normalizedMode,
      validMessageIds: [],
      validMessageCount: 0,
      shortCoveredMessageIds: [],
      shortMemoryCount: 0,
      longCoveredMemoryIds: [],
      longMemoryCount: 0,
      updatedAt: Date.now(),
    };
  }

  return {
    PRIMARY_ROLE_ID,
    CHAT_MODES,
    MEMORY_TYPES,
    MEMORY_STATUSES,
    normalizeStableId,
    getMemoryRoleId,
    uniqueStableIds,
    normalizeNonNegativeInteger,
    normalizeMemoryChatMode,
    getMemoryChatMode,
    memoryCounterId,
    normalizeMemoryRecord,
    validateMemoryRecord,
    normalizeMemoryCounter,
    emptyMemoryCounter,
  };
});
