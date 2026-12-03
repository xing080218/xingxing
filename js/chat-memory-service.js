"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabChatMemory = api;
    root.PocketLabChatMemoryService = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_MEMORY_THRESHOLDS = Object.freeze({
    short: 20,
    long: 20,
  });
  const MEMORY_THRESHOLD_BOUNDS = Object.freeze({
    min: 1,
    max: 1000,
  });
  const SHORT_MESSAGE_THRESHOLD = DEFAULT_MEMORY_THRESHOLDS.short;
  const LONG_MEMORY_THRESHOLD = DEFAULT_MEMORY_THRESHOLDS.long;
  const CHAT_MODES = Object.freeze(["online", "offline"]);
  const DEFAULT_CHAT_MODE = "online";
  const DEFAULT_CONTEXT_LENGTH = 8000;
  const MAX_SOURCE_MESSAGE_LENGTH = 4000;
  const MAX_SOURCE_MEMORY_LENGTH = 12000;
  const MAX_SOURCE_TOTAL_LENGTH = 36000;
  const MAX_EXISTING_MEMORY_TOTAL_LENGTH = 18000;

  function normalizeStableId(value) {
    if (typeof value !== "string") return "";
    const id = value.trim();
    return id && id.length <= 200 ? id : "";
  }

  function normalizeRoleId(value) {
    return normalizeStableId(value);
  }

  function normalizeChatMode(value, fallback = DEFAULT_CHAT_MODE) {
    const mode = typeof value === "string" ? value.trim() : "";
    if (!mode) return fallback;
    return CHAT_MODES.includes(mode) ? mode : "";
  }

  function requireChatMode(value, fallback = DEFAULT_CHAT_MODE) {
    const mode = normalizeChatMode(value, fallback);
    if (!mode) {
      throw new Error("聊天模式只能是线上聊天或线下聊天。");
    }
    return mode;
  }

  function modeJobKey(roleId, chatMode) {
    return `${roleId}::${chatMode}`;
  }

  function normalizeThreshold(value, fallback) {
    const raw = String(value ?? "").trim();
    if (!/^\d+$/.test(raw)) return fallback;
    const number = Number(raw);
    return Number.isInteger(number) &&
      number >= MEMORY_THRESHOLD_BOUNDS.min &&
      number <= MEMORY_THRESHOLD_BOUNDS.max
      ? number
      : fallback;
  }

  function normalizeMemoryThresholds(value) {
    const source =
      value && typeof value === "object" && !Array.isArray(value)
        ? value
        : {};
    return {
      short: normalizeThreshold(
        source.short,
        DEFAULT_MEMORY_THRESHOLDS.short,
      ),
      long: normalizeThreshold(
        source.long,
        DEFAULT_MEMORY_THRESHOLDS.long,
      ),
    };
  }

  function normalizeConfig(value) {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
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

  function hasConfig(config) {
    return Boolean(config.apiUrl && config.apiKey && config.modelName);
  }

  function uniqueIds(values) {
    const seen = new Set();
    return (Array.isArray(values) ? values : [])
      .map(normalizeStableId)
      .filter((id) => {
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
  }

  function filterValidMessages(
    messages,
    roleId = "",
    chatMode = DEFAULT_CHAT_MODE,
  ) {
    const normalizedRoleId = normalizeRoleId(roleId);
    const normalizedChatMode = requireChatMode(chatMode);
    const seen = new Set();
    return (Array.isArray(messages) ? messages : [])
      .map((message) => {
        if (
          !message ||
          typeof message !== "object" ||
          Array.isArray(message) ||
          message.retracted === true
        ) {
          return null;
        }
        if (
          message.role !== "user" &&
          message.role !== "assistant"
        ) {
          return null;
        }
        const messageChatMode = normalizeChatMode(message.chatMode);
        if (
          !messageChatMode ||
          messageChatMode !== normalizedChatMode
        ) {
          return null;
        }
        if (
          normalizedRoleId &&
          message.characterId &&
          message.characterId !== normalizedRoleId
        ) {
          return null;
        }
        const id = normalizeStableId(message.id);
        const content =
          typeof message.content === "string"
            ? message.content.trim()
            : "";
        if (!id || !content || seen.has(id)) return null;
        seen.add(id);
        return {
          ...message,
          id,
          content,
          role: message.role,
          chatMode: normalizedChatMode,
        };
      })
      .filter(Boolean);
  }

  function compactSourceMessages(messages) {
    let remaining = MAX_SOURCE_TOTAL_LENGTH;
    const compacted = [];
    (Array.isArray(messages) ? messages : []).forEach((message) => {
      if (!message || remaining <= 0) return;
      const content = String(message.content || "").trim();
      if (!content) return;
      const allowed = Math.min(
        MAX_SOURCE_MESSAGE_LENGTH,
        remaining,
        content.length,
      );
      if (!allowed) return;
      const clipped =
        allowed < content.length
          ? `${content.slice(0, Math.max(1, allowed - 1))}…`
          : content;
      compacted.push({
        role: message.role === "assistant" ? "assistant" : "user",
        content: clipped,
      });
      remaining -= clipped.length;
    });
    return compacted;
  }

  function compactSourceMemories(memories) {
    let remaining = MAX_SOURCE_TOTAL_LENGTH;
    const compacted = [];
    (Array.isArray(memories) ? memories : []).forEach((memory) => {
      if (!memory || remaining <= 0) return;
      const content = String(memory.summary || "").trim();
      if (!content) return;
      const allowed = Math.min(
        MAX_SOURCE_MEMORY_LENGTH,
        remaining,
        content.length,
      );
      if (!allowed) return;
      const summary =
        allowed < content.length
          ? `${content.slice(0, Math.max(1, allowed - 1))}…`
          : content;
      compacted.push({
        id: normalizeStableId(memory.id),
        title: String(memory.title || "").trim().slice(0, 120),
        summary,
      });
      remaining -= summary.length;
    });
    return compacted;
  }

  function buildMemoryContext(records, maxLength = DEFAULT_CONTEXT_LENGTH) {
    const limit = Math.max(
      0,
      Math.min(
        20000,
        Number(maxLength) || DEFAULT_CONTEXT_LENGTH,
      ),
    );
    if (!limit) return "";

    const normal = (Array.isArray(records) ? records : [])
      .filter(
        (record) =>
          record &&
          record.status === "sent" &&
          typeof record.summary === "string" &&
          record.summary.trim(),
      )
      .sort((left, right) => {
        const typeDifference =
          (left.type === "long" ? 0 : 1) -
          (right.type === "long" ? 0 : 1);
        return (
          typeDifference ||
          Number(right.createTime || 0) - Number(left.createTime || 0)
        );
      });
    if (!normal.length) return "";

    const lines = normal.map((record) => {
      const label = record.type === "long" ? "长期" : "短期";
      const title = String(record.title || "").trim();
      return `${label}记忆${title ? `《${title}》` : ""}：${record.summary.trim()}`;
    });
    let context = lines.join("\n");
    if (context.length > limit) {
      context = `${context.slice(0, Math.max(0, limit - 1))}…`;
    }
    return context;
  }

  function hasSentMemory(records) {
    return (Array.isArray(records) ? records : []).some(
      (record) =>
        record &&
        record.status === "sent" &&
        typeof record.summary === "string" &&
        record.summary.trim(),
    );
  }

  function buildModeMemoryContext(
    chatMode,
    records,
    maxLength = DEFAULT_CONTEXT_LENGTH,
  ) {
    const normalizedChatMode = requireChatMode(chatMode);
    const limit = Math.max(
      0,
      Math.min(
        20000,
        Number(maxLength) || DEFAULT_CONTEXT_LENGTH,
      ),
    );
    if (!limit || !hasSentMemory(records)) return "";
    const label =
      normalizedChatMode === "offline"
        ? "线下聊天记忆"
        : "线上聊天记忆";
    const header = `${label}：\n`;
    if (limit <= header.length) return header.slice(0, limit);
    const body = buildMemoryContext(
      records,
      Math.max(0, limit - header.length),
    );
    return body ? `${header}${body}` : "";
  }

  function buildCombinedMemoryContext(
    recordsByMode,
    maxLength = DEFAULT_CONTEXT_LENGTH,
  ) {
    const limit = Math.max(
      0,
      Math.min(
        20000,
        Number(maxLength) || DEFAULT_CONTEXT_LENGTH,
      ),
    );
    if (!limit) return "";
    const sections = CHAT_MODES.map((chatMode) => ({
      chatMode,
      records:
        recordsByMode &&
        typeof recordsByMode === "object" &&
        !Array.isArray(recordsByMode)
          ? recordsByMode[chatMode]
          : [],
    })).filter((section) => hasSentMemory(section.records));

    let context = "";
    let remaining = limit;
    sections.forEach((section, index) => {
      const separator = context ? "\n\n" : "";
      const remainingSections = sections.length - index;
      const available = Math.max(0, remaining - separator.length);
      if (!available || !remainingSections) return;
      const sectionBudget = Math.max(
        1,
        Math.floor(available / remainingSections),
      );
      const next = buildModeMemoryContext(
        section.chatMode,
        section.records,
        sectionBudget,
      );
      if (!next) return;
      const appended = `${separator}${next}`;
      context += appended.slice(0, remaining);
      remaining = Math.max(0, remaining - appended.length);
    });
    return context;
  }

  function createChatMemoryService(options = {}) {
    const now =
      typeof options.now === "function" ? options.now : () => Date.now();
    const queues = new Map();
    const activeJobs = new Map();
    const resolveStorage = () =>
      options.storage || root.PocketLabStorage || null;
    const resolveStore = () =>
      options.memoryStore || root.PocketLabMemoryStore || null;
    const resolveApi = () =>
      options.memoryApi || root.PocketLabMemoryApi || null;

    function resolveThresholds(chatMode = DEFAULT_CHAT_MODE) {
      try {
        if (typeof options.getThresholds === "function") {
          return normalizeMemoryThresholds(
            options.getThresholds(chatMode),
          );
        }
        if (options.thresholds) {
          return normalizeMemoryThresholds(options.thresholds);
        }
        if (
          root.PocketLabSettings &&
          typeof root.PocketLabSettings.readMemoryThresholds === "function"
        ) {
          return normalizeMemoryThresholds(
            root.PocketLabSettings.readMemoryThresholds(chatMode),
          );
        }
      } catch {
        // Fall back to the documented defaults if local settings are unreadable.
      }
      return { ...DEFAULT_MEMORY_THRESHOLDS };
    }

    function requireStorage() {
      const storage = resolveStorage();
      if (!storage) {
        throw new Error("记忆存储尚未加载。");
      }
      return storage;
    }

    function requireStore() {
      const store = resolveStore();
      if (!store) {
        throw new Error("记忆数据模块尚未加载。");
      }
      return store;
    }

    function requireApi() {
      const api = resolveApi();
      if (!api || typeof api.requestSummary !== "function") {
        throw new Error("记忆接口尚未加载。");
      }
      return api;
    }

    function queueMode(roleId, chatMode, work) {
      const normalizedChatMode = requireChatMode(chatMode);
      const key = modeJobKey(roleId, normalizedChatMode);
      const previous = queues.get(key) || Promise.resolve();
      const current = previous.then(work, work);
      queues.set(key, current.catch(() => undefined));
      return current;
    }

    function getRecords(roleId, chatMode) {
      return requireStore().listByRole(
        roleId,
        requireChatMode(chatMode),
      );
    }

    function countByType(records) {
      return {
        short: records.filter((record) => record.type === "short").length,
        long: records.filter((record) => record.type === "long").length,
      };
    }

    function sourceIdsForRecord(record, field) {
      return uniqueIds(record && record[field]);
    }

    function buildExistingMemories(records) {
      let remaining = MAX_EXISTING_MEMORY_TOTAL_LENGTH;
      return (Array.isArray(records) ? records : [])
        .filter((record) => record.status === "sent" && record.summary)
        .sort(
          (left, right) =>
            Number(right.createTime || 0) -
            Number(left.createTime || 0),
        )
        .map((record) => {
          if (remaining <= 0) return null;
          const summary = String(record.summary).trim().slice(
            0,
            Math.min(MAX_SOURCE_MEMORY_LENGTH, remaining),
          );
          if (!summary) return null;
          remaining -= summary.length;
          return {
            type: record.type,
            title: record.title,
            summary,
          };
        })
        .filter(Boolean);
    }

    function findAnyPending(records, type) {
      return records.some(
        (record) => record.type === type && record.status === "pending",
      );
    }

    async function saveCounter(counter) {
      return requireStorage().saveMemoryCounter(counter);
    }

    async function reconcileCounter(roleId, chatMode) {
      const normalizedChatMode = requireChatMode(chatMode);
      const [counter, records] = await Promise.all([
        requireStorage().getMemoryCounter(roleId, normalizedChatMode),
        getRecords(roleId, normalizedChatMode),
      ]);
      const counts = countByType(records);
      counter.shortMemoryCount = counts.short;
      counter.longMemoryCount = counts.long;

      const validIds = new Set(uniqueIds(counter.validMessageIds));
      const shortCovered = new Set();
      const longCovered = new Set();
      records.forEach((record) => {
        if (record.status !== "sent") return;
        if (record.type === "short") {
          sourceIdsForRecord(record, "sourceMessageIds").forEach((id) =>
            shortCovered.add(id),
          );
        } else {
          sourceIdsForRecord(record, "sourceMemoryIds").forEach((id) =>
            longCovered.add(id),
          );
        }
      });

      counter.shortCoveredMessageIds = Array.from(shortCovered).filter(
        (id) => validIds.has(id),
      );
      counter.longCoveredMemoryIds = Array.from(longCovered).filter((id) =>
        records.some(
          (record) =>
            record.id === id &&
            record.type === "short" &&
            record.status === "sent",
        ),
      );
      counter.updatedAt = now();
      await saveCounter(counter);
      return counter;
    }

    function rememberJob(roleId, chatMode, promise) {
      const entry = { roleId, chatMode, promise };
      activeJobs.set(promise, entry);
      promise.then(
        () => activeJobs.delete(promise),
        () => activeJobs.delete(promise),
      );
      return promise;
    }

    function enqueueBackground(roleId, chatMode, work) {
      const job = queueMode(roleId, chatMode, work);
      rememberJob(roleId, chatMode, job);
      void job.catch(() => undefined);
      return job;
    }

    async function markPendingFailed(roleId, chatMode, record, error) {
      try {
        const current = await requireStore().getForRole(
          roleId,
          record.id,
          chatMode,
        );
        if (!current || current.status !== "pending") return;
        await requireStore().markPendingFailed(
          roleId,
          record.id,
          error,
          chatMode,
        );
      } catch {
        // A missing record means the user deleted it while the request ran.
      }
    }

    async function finalizePendingInternal({
      roleId,
      chatMode,
      memoryId,
      result,
      config,
    }) {
      const normalizedChatMode = requireChatMode(chatMode);
      const store = requireStore();
      const record = await store.getForRole(
        roleId,
        memoryId,
        normalizedChatMode,
      );
      if (!record || record.status === "sent") return record;

      const saved = await store.completePending(
        roleId,
        memoryId,
        result,
        normalizedChatMode,
      );
      const counter = await requireStorage().getMemoryCounter(
        roleId,
        normalizedChatMode,
      );
      const records = await getRecords(roleId, normalizedChatMode);
      if (record.type === "short") {
        const covered = new Set(
          uniqueIds(counter.shortCoveredMessageIds),
        );
        sourceIdsForRecord(record, "sourceMessageIds").forEach((id) =>
          covered.add(id),
        );
        const validIds = new Set(uniqueIds(counter.validMessageIds));
        counter.shortCoveredMessageIds = Array.from(covered).filter((id) =>
          validIds.has(id),
        );
      } else {
        const covered = new Set(counter.longCoveredMemoryIds);
        sourceIdsForRecord(record, "sourceMemoryIds").forEach((id) =>
          covered.add(id),
        );
        counter.longCoveredMemoryIds = Array.from(covered);
      }
      const counts = countByType(records);
      counter.shortMemoryCount = counts.short;
      counter.longMemoryCount = counts.long;
      counter.updatedAt = now();
      await saveCounter(counter);

      if (hasConfig(normalizeConfig(config))) {
        enqueueBackground(roleId, normalizedChatMode, () =>
          sweepRoleInternal(roleId, config, {
            chatMode: normalizedChatMode,
          }),
        );
      }
      return saved;
    }

    async function sourceMessagesForIds(roleId, chatMode, ids) {
      const normalizedChatMode = requireChatMode(chatMode);
      const wanted = uniqueIds(ids);
      if (!wanted.length) return [];
      const stored = filterValidMessages(
        await requireStorage().getMessages(roleId),
        roleId,
        normalizedChatMode,
      );
      const map = new Map(stored.map((message) => [message.id, message]));
      const source = wanted.map((id) => map.get(id)).filter(Boolean);
      return source.length === wanted.length
        ? compactSourceMessages(source)
        : [];
    }

    async function sourceMemoriesForIds(roleId, chatMode, ids) {
      const normalizedChatMode = requireChatMode(chatMode);
      const wanted = uniqueIds(ids);
      if (!wanted.length) return [];
      const records = await getRecords(roleId, normalizedChatMode);
      const map = new Map(
        records
          .filter(
            (record) =>
              record.type === "short" &&
              record.status === "sent" &&
              wanted.includes(record.id),
          )
          .map((record) => [record.id, record]),
      );
      const source = wanted.map((id) => map.get(id)).filter(Boolean);
      return source.length === wanted.length
        ? compactSourceMemories(source)
        : [];
    }

    async function loadPendingSources(roleId, chatMode, record) {
      const normalizedChatMode = requireChatMode(chatMode);
      if (record.type === "short") {
        const sourceIds = sourceIdsForRecord(record, "sourceMessageIds");
        const messages = sourceIds.length
          ? await sourceMessagesForIds(
              roleId,
              normalizedChatMode,
              sourceIds,
            )
          : compactSourceMessages(record.sourceMessages);
        if (!messages.length) {
          throw new Error(
            "原始聊天记录已被删除或撤回，不能再使用旧快照生成记忆。",
          );
        }
        return { messages, sourceIds, sourceMemories: [] };
      }

      const sourceIds = sourceIdsForRecord(record, "sourceMemoryIds");
      const sourceMemories = sourceIds.length
        ? await sourceMemoriesForIds(
            roleId,
            normalizedChatMode,
            sourceIds,
          )
        : compactSourceMemories(record.sourceMemories);
      if (!sourceMemories.length) {
        throw new Error(
          "来源短期记忆已被删除或修改，不能再使用旧快照生成长期记忆。",
        );
      }
      const sourceText = sourceMemories
        .map((memory, index) => {
          const title = String(memory.title || "").trim();
          return `[${index + 1}]${title ? `《${title}》` : ""}${memory.summary || ""}`;
        })
        .join("\n");
      return {
        messages: [{ role: "user", content: sourceText }],
        sourceIds,
        sourceMemories,
      };
    }

    async function requestPendingSummary(
      roleId,
      chatMode,
      record,
      config,
    ) {
      const normalizedChatMode = requireChatMode(chatMode);
      const current = await requireStore().getForRole(
        roleId,
        record.id,
        normalizedChatMode,
      );
      if (!current || current.status === "sent") return current;

      const sources = await loadPendingSources(
        roleId,
        normalizedChatMode,
        current,
      );

      const result = await requireApi().requestSummary({
        config: normalizeConfig(config),
        roleId,
        chatMode: normalizedChatMode,
        type: current.type,
        messages: sources.messages,
        existingMemories: buildExistingMemories(
          await getRecords(roleId, normalizedChatMode),
        ),
      });

      // Storage can be changed outside this service while the provider is
      // responding. Re-read the source before accepting the summary.
      await loadPendingSources(
        roleId,
        normalizedChatMode,
        await requireStore().getForRole(
          roleId,
          current.id,
          normalizedChatMode,
        ),
      );
      return finalizePendingInternal({
        roleId,
        chatMode: normalizedChatMode,
        memoryId: current.id,
        result,
        config,
      });
    }

    function startPendingJob(roleId, chatMode, record, config) {
      if (!hasConfig(normalizeConfig(config))) {
        return Promise.resolve(record);
      }
      const normalizedChatMode = requireChatMode(chatMode);
      return enqueueBackground(roleId, normalizedChatMode, async () => {
        try {
          const current = await requireStore().getForRole(
            roleId,
            record.id,
            normalizedChatMode,
          );
          if (!current || current.status !== "pending") return current;
          return await requestPendingSummary(
            roleId,
            normalizedChatMode,
            current,
            config,
          );
        } catch (error) {
          await markPendingFailed(
            roleId,
            normalizedChatMode,
            record,
            error,
          );
          return record;
        }
      });
    }

    async function sweepRoleInternal(roleId, config, options = {}) {
      const normalizedRoleId = normalizeRoleId(roleId);
      if (!normalizedRoleId) return null;
      const normalizedChatMode = requireChatMode(options.chatMode);
      const thresholds = resolveThresholds(normalizedChatMode);
      const [counter, records] = await Promise.all([
        requireStorage().getMemoryCounter(
          normalizedRoleId,
          normalizedChatMode,
        ),
        getRecords(normalizedRoleId, normalizedChatMode),
      ]);

      if (hasConfig(normalizeConfig(config))) {
        let pendingShort = findAnyPending(records, "short");
        if (!pendingShort) {
          const uncovered = uniqueIds(counter.validMessageIds).filter(
            (id) => !counter.shortCoveredMessageIds.includes(id),
          );
          if (uncovered.length >= thresholds.short) {
            const sourceIds = uncovered.slice(0, thresholds.short);
            const sourceMessages = await sourceMessagesForIds(
              normalizedRoleId,
              normalizedChatMode,
              sourceIds,
            );
            if (sourceMessages.length) {
              pendingShort = await requireStore().createPending({
                roleId: normalizedRoleId,
                chatMode: normalizedChatMode,
                type: "short",
                title: "自动短期记忆",
                summary: "",
                sourceMessageIds: sourceIds,
                sourceMessages,
              });
              counter.shortMemoryCount += 1;
              await saveCounter(counter);
              startPendingJob(
                normalizedRoleId,
                normalizedChatMode,
                pendingShort,
                config,
              );
            }
          }
        }

        const longCovered = new Set(counter.longCoveredMemoryIds);
        const sentShorts = records
          .filter(
            (record) =>
              record.type === "short" &&
              record.status === "sent" &&
              record.summary &&
              !longCovered.has(record.id),
          )
          .sort(
            (left, right) =>
              Number(left.createTime || 0) - Number(right.createTime || 0),
          );
        if (
          !findAnyPending(records, "long") &&
          sentShorts.length >= thresholds.long
        ) {
          const sourceShorts = sentShorts.slice(0, thresholds.long);
          const sourceMemoryIds = sourceShorts.map((record) => record.id);
          const pendingLong = await requireStore().createPending({
            roleId: normalizedRoleId,
            chatMode: normalizedChatMode,
            type: "long",
            title: "自动长期记忆",
            summary: "",
            sourceMemoryIds,
            sourceMemories: sourceShorts.map((record) => ({
              id: record.id,
              title: record.title,
              summary: record.summary,
            })),
          });
          counter.longMemoryCount += 1;
          await saveCounter(counter);
          startPendingJob(
            normalizedRoleId,
            normalizedChatMode,
            pendingLong,
            config,
          );
        }
      }

      const latestRecords = await getRecords(
        normalizedRoleId,
        normalizedChatMode,
      );
      const counts = countByType(latestRecords);
      counter.shortMemoryCount = counts.short;
      counter.longMemoryCount = counts.long;
      counter.updatedAt = now();
      await saveCounter(counter);
      return {
        roleId: normalizedRoleId,
        chatMode: normalizedChatMode,
        records: latestRecords,
        counter,
      };
    }

    function normalizeSweepOptions(options) {
      if (typeof options === "string") {
        return { chatMode: requireChatMode(options) };
      }
      if (Array.isArray(options)) {
        return { chatMode: DEFAULT_CHAT_MODE };
      }
      return {
        chatMode: requireChatMode(options && options.chatMode),
      };
    }

    function sweepRole(roleId, config, options = {}) {
      const normalizedRoleId = normalizeRoleId(roleId);
      if (!normalizedRoleId) return Promise.resolve(null);
      const normalizedOptions = normalizeSweepOptions(options);
      return queueMode(
        normalizedRoleId,
        normalizedOptions.chatMode,
        () =>
          sweepRoleInternal(
            normalizedRoleId,
            config,
            normalizedOptions,
          ),
      );
    }

    async function syncMessages({
      roleId,
      chatMode = DEFAULT_CHAT_MODE,
      messages,
      config,
      replaceMissing = false,
      removedMessageIds = [],
    }) {
      const normalizedRoleId = normalizeRoleId(roleId);
      if (!normalizedRoleId) {
        return { ok: false, reason: "invalid_role" };
      }
      const normalizedChatMode = normalizeChatMode(chatMode);
      if (!normalizedChatMode) {
        return { ok: false, reason: "invalid_chat_mode" };
      }
      const validMessages = filterValidMessages(
        messages,
        normalizedRoleId,
        normalizedChatMode,
      );
      const removedIds = new Set(uniqueIds(removedMessageIds));
      return queueMode(normalizedRoleId, normalizedChatMode, async () => {
        const storage = requireStorage();
        const [counter, records] = await Promise.all([
          storage.getMemoryCounter(
            normalizedRoleId,
            normalizedChatMode,
          ),
          getRecords(normalizedRoleId, normalizedChatMode),
        ]);
        const incomingIds = validMessages.map((message) => message.id);
        const nextIds = (
          replaceMissing
            ? uniqueIds(incomingIds)
            : uniqueIds([...counter.validMessageIds, ...incomingIds])
        ).filter((id) => !removedIds.has(id));
        const validIdSet = new Set(nextIds);
        counter.validMessageIds = nextIds;
        counter.validMessageCount = nextIds.length;
        counter.shortCoveredMessageIds = uniqueIds(
          counter.shortCoveredMessageIds,
        ).filter((id) => validIdSet.has(id));
        counter.shortMemoryCount = countByType(records).short;
        counter.longMemoryCount = countByType(records).long;
        counter.updatedAt = now();
        await saveCounter(counter);

        const swept = await sweepRoleInternal(
          normalizedRoleId,
          config,
          { chatMode: normalizedChatMode },
        );
        return {
          ok: true,
          roleId: normalizedRoleId,
          chatMode: normalizedChatMode,
          validMessageIds: nextIds,
          removedMessageIds: Array.from(removedIds),
          records: swept ? swept.records : records,
        };
      });
    }

    function removeMessages({
      roleId,
      chatMode = DEFAULT_CHAT_MODE,
      messageIds,
      config,
    } = {}) {
      return syncMessages({
        roleId,
        chatMode,
        messages: [],
        removedMessageIds: messageIds,
        config,
      });
    }

    async function finalizePending(args = {}) {
      const roleId = normalizeRoleId(args.roleId);
      const chatMode = normalizeChatMode(args.chatMode);
      if (!roleId || !chatMode || !normalizeStableId(args.memoryId)) {
        return null;
      }
      return queueMode(roleId, chatMode, () =>
        finalizePendingInternal({
          roleId,
          chatMode,
          memoryId: normalizeStableId(args.memoryId),
          result: args.result,
          config: args.config,
        }),
      );
    }

    async function retryPending(args = {}) {
      const roleId = normalizeRoleId(args.roleId);
      const chatMode = normalizeChatMode(args.chatMode);
      const memoryId = normalizeStableId(args.memoryId);
      if (!roleId || !memoryId) {
        throw new Error("缺少可重试的角色或记忆编号。");
      }
      if (!chatMode) {
        throw new Error("这条记忆缺少有效的线上或线下聊天模式。");
      }
      return queueMode(roleId, chatMode, async () => {
        const record = await requireStore().getForRole(
          roleId,
          memoryId,
          chatMode,
        );
        if (!record) {
          throw new Error("找不到这条待生成记忆，可能已被删除。");
        }
        if (record.status === "sent") return record;
        try {
          return await requestPendingSummary(
            roleId,
            chatMode,
            record,
            args.config,
          );
        } catch (error) {
          try {
            await markPendingFailed(roleId, chatMode, record, error);
          } catch {
            // Keep the original generation error for the retry UI.
          }
          throw error;
        }
      });
    }

    async function reconcileRole(roleId, optionsForReconcile = {}) {
      const normalizedRoleId = normalizeRoleId(roleId);
      if (!normalizedRoleId) return null;
      const source =
        typeof optionsForReconcile === "string"
          ? { chatMode: optionsForReconcile }
          : optionsForReconcile &&
              typeof optionsForReconcile === "object" &&
              !Array.isArray(optionsForReconcile)
            ? optionsForReconcile
            : {};
      const normalizedChatMode = requireChatMode(
        source.chatMode,
      );
      return queueMode(normalizedRoleId, normalizedChatMode, async () => {
        const counter = await reconcileCounter(
          normalizedRoleId,
          normalizedChatMode,
        );
        return {
          roleId: normalizedRoleId,
          chatMode: normalizedChatMode,
          counter,
        };
      });
    }

    async function getContext(roleId, contextOptions = {}) {
      const normalizedRoleId = normalizeRoleId(roleId);
      if (!normalizedRoleId) return "";
      try {
        const source =
          contextOptions &&
          typeof contextOptions === "object" &&
          !Array.isArray(contextOptions)
            ? contextOptions
            : {};
        const recordsByMode = {};
        await Promise.all(
          CHAT_MODES.map(async (chatMode) => {
            recordsByMode[chatMode] = await getRecords(
              normalizedRoleId,
              chatMode,
            );
          }),
        );
        return buildCombinedMemoryContext(
          recordsByMode,
          source.maxLength || DEFAULT_CONTEXT_LENGTH,
        );
      } catch {
        return "";
      }
    }

    async function waitForIdle(roleId = "") {
      const normalizedRoleId = normalizeRoleId(roleId);
      const queuedForRole = () => {
        const promises = normalizedRoleId
          ? CHAT_MODES.map((chatMode) =>
              queues.get(modeJobKey(normalizedRoleId, chatMode)),
            ).filter(Boolean)
          : Array.from(queues.values());
        return promises.length ? Promise.all(promises) : null;
      };
      for (;;) {
        const queued = queuedForRole();
        if (queued) await queued.catch(() => undefined);
        const jobs = Array.from(activeJobs.values())
          .filter(
            (entry) =>
              !normalizedRoleId || entry.roleId === normalizedRoleId,
          )
          .map((entry) => entry.promise);
        if (!jobs.length) {
          const next = queuedForRole();
          if (next) await next.catch(() => undefined);
          const hasActiveJobs = normalizedRoleId
            ? Array.from(activeJobs.values()).some(
                (entry) => entry.roleId === normalizedRoleId,
              )
            : activeJobs.size > 0;
          if (hasActiveJobs) {
            continue;
          }
          return;
        }
        await Promise.all(jobs.map((job) => job.catch(() => undefined)));
      }
    }

    return Object.freeze({
      registerMessages: syncMessages,
      syncMessages,
      removeMessages,
      finalizePending,
      retryPending,
      reconcileRole,
      getContext,
      waitForIdle,
      sweepRole,
    });
  }

  const defaultService = createChatMemoryService();
  const api = {
    SHORT_MESSAGE_THRESHOLD,
    LONG_MEMORY_THRESHOLD,
    DEFAULT_MEMORY_THRESHOLDS,
    MEMORY_THRESHOLD_BOUNDS,
    CHAT_MODES,
    DEFAULT_CHAT_MODE,
    DEFAULT_CONTEXT_LENGTH,
    normalizeStableId,
    normalizeChatMode,
    requireChatMode,
    modeJobKey,
    normalizeConfig,
    normalizeMemoryThresholds,
    filterValidMessages,
    compactSourceMessages,
    compactSourceMemories,
    buildMemoryContext,
    buildModeMemoryContext,
    buildCombinedMemoryContext,
    createChatMemoryService,
    registerMessages: (...args) => defaultService.registerMessages(...args),
    syncMessages: (...args) => defaultService.syncMessages(...args),
    removeMessages: (...args) => defaultService.removeMessages(...args),
    finalizePending: (...args) => defaultService.finalizePending(...args),
    retryPending: (...args) => defaultService.retryPending(...args),
    reconcileRole: (...args) => defaultService.reconcileRole(...args),
    getContext: (...args) => defaultService.getContext(...args),
    waitForIdle: (...args) => defaultService.waitForIdle(...args),
    sweepRole: (...args) => defaultService.sweepRole(...args),
  };

  return Object.freeze(api);
});
