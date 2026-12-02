"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMemoryStore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_LIMITS = Object.freeze({
    title: 120,
    summary: 12000,
  });

  function createMemoryId() {
    if (
      root.crypto &&
      typeof root.crypto.randomUUID === "function"
    ) {
      return `memory-${root.crypto.randomUUID()}`;
    }
    return `memory-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function createMemoryStore(options = {}) {
    const resolveStorage = () =>
      options.storage || root.PocketLabStorage || null;
    const resolveModel = () =>
      options.model || root.PocketLabMemoryModel || null;
    const now = () =>
      typeof options.now === "function"
        ? Number(options.now())
        : Date.now();
    const generateId =
      typeof options.generateId === "function"
        ? options.generateId
        : createMemoryId;

    function requireStorage() {
      const storage = resolveStorage();
      if (!storage) {
        throw new Error("记忆存储尚未加载，请刷新页面后重试。");
      }
      return storage;
    }

    function requireModel() {
      const model = resolveModel();
      if (!model) {
        throw new Error("记忆数据模块尚未加载，请刷新页面后重试。");
      }
      return model;
    }

    function normalizeRoleId(value) {
      const model = requireModel();
      const roleId = model.normalizeStableId(value);
      if (!roleId) {
        throw new Error("记忆必须绑定一个有效角色。");
      }
      return roleId;
    }

    function normalizeChatMode(value, fallback = "online") {
      const model = requireModel();
      const normalizedFallback =
        model.normalizeMemoryChatMode(fallback) || "online";
      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        return normalizedFallback;
      }
      const chatMode = model.normalizeMemoryChatMode(value);
      if (!chatMode) {
        throw new Error("记忆必须属于线上聊天或线下聊天。");
      }
      return chatMode;
    }

    function normalizeType(value, fallback = "short") {
      const model = requireModel();
      const type = String(value || fallback).trim();
      if (!model.MEMORY_TYPES.includes(type)) {
        throw new Error("记忆类型只能是短期记忆或长期记忆。");
      }
      return type;
    }

    function normalizeText(value, maximumLength) {
      return String(value || "").trim().slice(0, maximumLength);
    }

    function normalizeResult(value) {
      const source =
        value && typeof value === "object" && !Array.isArray(value)
          ? value
          : {};
      const summary = normalizeText(source.summary, DEFAULT_LIMITS.summary);
      if (!summary) {
        throw new Error("记忆总结不能为空。");
      }
      const title =
        normalizeText(source.title, DEFAULT_LIMITS.title) ||
        summary.slice(0, 80);
      return { title, summary };
    }

    function buildRecord(source = {}) {
      const model = requireModel();
      const roleId = normalizeRoleId(source.roleId);
      const chatMode = normalizeChatMode(source.chatMode);
      const status = source.status === "pending" ? "pending" : "sent";
      const summary = normalizeText(source.summary, DEFAULT_LIMITS.summary);
      const titleValue = normalizeText(
        source.title,
        DEFAULT_LIMITS.title,
      );
      const createTime = Number(source.createTime);
      return model.validateMemoryRecord(
        {
          ...source,
          id:
            model.normalizeStableId(source.id) ||
            model.normalizeStableId(generateId()) ||
            createMemoryId(),
          roleId,
          chatMode,
          type: normalizeType(source.type),
          title:
            titleValue ||
            summary.slice(0, 80) ||
            (status === "pending" ? "等待生成记忆" : "未命名记忆"),
          summary,
          createTime:
            Number.isFinite(createTime) && createTime >= 0
              ? createTime
              : now(),
          status,
          lastError:
            source.lastError && typeof source.lastError === "object"
              ? source.lastError
              : null,
        },
        roleId,
      );
    }

    async function listByRole(roleId, chatMode = "online") {
      const normalizedRoleId = normalizeRoleId(roleId);
      const normalizedChatMode = normalizeChatMode(chatMode);
      const records = await requireStorage().getMemories(
        normalizedRoleId,
        normalizedChatMode,
      );
      return records
        .filter(
          (record) =>
            record.roleId === normalizedRoleId &&
            record.chatMode === normalizedChatMode,
        )
        .sort((left, right) => {
          const timeDifference =
            Number(right.createTime) - Number(left.createTime);
          return timeDifference || String(left.id).localeCompare(String(right.id));
        });
    }

    async function getForRole(roleId, memoryId, chatMode = "online") {
      const normalizedRoleId = normalizeRoleId(roleId);
      const normalizedChatMode = normalizeChatMode(chatMode);
      const model = requireModel();
      const id = model.normalizeStableId(memoryId);
      if (!id) return null;
      const record = await requireStorage().getMemory(id);
      if (!record || record.roleId !== normalizedRoleId) return null;
      return model.getMemoryChatMode(record) === normalizedChatMode
        ? record
        : null;
    }

    async function createMemory(source = {}) {
      const record = buildRecord({
        ...source,
        id: source.id || createMemoryId(),
        status: source.status === "pending" ? "pending" : "sent",
        createTime: source.createTime ?? now(),
      });
      return requireStorage().saveMemory(record);
    }

    async function createPending(source = {}) {
      return createMemory({
        ...source,
        status: "pending",
        summary: source.summary || "",
      });
    }

    async function updateMemory(
      roleId,
      memoryId,
      changes = {},
      chatMode = "online",
    ) {
      const normalizedChatMode = normalizeChatMode(chatMode);
      const existing = await getForRole(
        roleId,
        memoryId,
        normalizedChatMode,
      );
      if (!existing) {
        throw new Error("找不到该角色在对应聊天模式下的记忆，可能已被删除。");
      }
      if (
        changes.chatMode !== undefined &&
        normalizeChatMode(changes.chatMode) !== existing.chatMode
      ) {
        throw new Error("记忆不能在线上聊天和线下聊天之间移动。");
      }
      const nextSummary =
        changes.summary === undefined
          ? existing.summary
          : normalizeText(changes.summary, DEFAULT_LIMITS.summary);
      const nextTitle =
        changes.title === undefined
          ? existing.title
          : normalizeText(changes.title, DEFAULT_LIMITS.title);
      const nextStatus =
        changes.status === undefined ? existing.status : changes.status;
      const model = requireModel();
      const record = model.validateMemoryRecord(
        {
          ...existing,
          ...changes,
          id: existing.id,
          roleId: existing.roleId,
          chatMode: existing.chatMode,
          type:
            changes.type === undefined
              ? existing.type
              : normalizeType(changes.type),
          title:
            nextTitle ||
            nextSummary.slice(0, 80) ||
            (nextStatus === "pending" ? "等待生成记忆" : "未命名记忆"),
          summary: nextSummary,
          createTime: existing.createTime,
          status: nextStatus,
        },
        existing.roleId,
      );
      return requireStorage().saveMemory(record);
    }

    async function completePending(
      roleId,
      memoryId,
      result,
      chatMode = "online",
    ) {
      const normalizedResult = normalizeResult(result);
      return updateMemory(
        roleId,
        memoryId,
        {
          ...normalizedResult,
          status: "sent",
          lastError: null,
        },
        chatMode,
      );
    }

    async function markPendingFailed(
      roleId,
      memoryId,
      error,
      chatMode = "online",
    ) {
      const source =
        error && typeof error === "object" ? error : { message: String(error) };
      const apiError =
        source.apiError && typeof source.apiError === "object"
          ? source.apiError
          : {};
      return updateMemory(
        roleId,
        memoryId,
        {
          status: "pending",
          lastError: {
            title: normalizeText(
              apiError.title || source.title || "记忆生成失败",
              DEFAULT_LIMITS.title,
            ),
            message: normalizeText(
              apiError.message || source.message || "暂时无法生成记忆。",
              DEFAULT_LIMITS.summary,
            ),
            nextStep: normalizeText(
              apiError.nextStep ||
                source.nextStep ||
                "检查 API 配置和网络后点击重试。",
              DEFAULT_LIMITS.summary,
            ),
            status: Number(source.status) || 0,
            time: now(),
          },
        },
        chatMode,
      );
    }

    async function deleteMemory(roleId, memoryId, chatMode = "online") {
      const existing = await getForRole(roleId, memoryId, chatMode);
      if (!existing) return false;
      return requireStorage().deleteMemory(existing.id);
    }

    return Object.freeze({
      listByRole,
      getForRole,
      createMemory,
      createPending,
      updateMemory,
      completePending,
      markPendingFailed,
      deleteMemory,
    });
  }

  const defaultStore = createMemoryStore();
  const api = {
    DEFAULT_LIMITS,
    createMemoryId,
    createMemoryStore,
    listByRole: (...args) => defaultStore.listByRole(...args),
    getForRole: (...args) => defaultStore.getForRole(...args),
    createMemory: (...args) => defaultStore.createMemory(...args),
    createPending: (...args) => defaultStore.createPending(...args),
    updateMemory: (...args) => defaultStore.updateMemory(...args),
    completePending: (...args) => defaultStore.completePending(...args),
    markPendingFailed: (...args) =>
      defaultStore.markPendingFailed(...args),
    deleteMemory: (...args) => defaultStore.deleteMemory(...args),
  };

  return Object.freeze(api);
});
