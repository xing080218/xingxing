"use strict";

const assert = require("node:assert/strict");
const {
  createChatMemoryService,
  DEFAULT_CONTEXT_LENGTH,
  normalizeMemoryThresholds,
} = require("../js/chat-memory-service");

const config = Object.freeze({
  apiUrl: "https://placeholder.example.test/v1",
  apiKey: "placeholder-memory-key",
  modelName: "placeholder-memory-model",
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createTestStorage() {
  const messages = new Map();
  const counters = new Map();

  function keyFor(roleId, chatMode = "online") {
    return `${roleId}::${chatMode}`;
  }

  function emptyCounter(roleId, chatMode = "online") {
    return {
      roleId,
      chatMode,
      validMessageIds: [],
      validMessageCount: 0,
      shortCoveredMessageIds: [],
      shortMemoryCount: 0,
      longCoveredMemoryIds: [],
      longMemoryCount: 0,
      updatedAt: 0,
    };
  }

  return {
    seedMessages(roleId, records) {
      records.forEach((message) => {
        messages.set(message.id, {
          ...message,
          characterId: message.characterId || roleId,
        });
      });
    },
    deleteMessage(messageId) {
      messages.delete(messageId);
    },
    getMessages(roleId) {
      return Array.from(messages.values())
        .filter((message) => message.characterId === roleId)
        .map(clone)
        .sort((left, right) => Number(left.createdAt) - Number(right.createdAt));
    },
    async getMemoryCounter(roleId, chatMode = "online") {
      const chatModeValue = chatMode || "online";
      const key = keyFor(roleId, chatModeValue);
      return clone(
        counters.get(key) || emptyCounter(roleId, chatModeValue),
      );
    },
    async saveMemoryCounter(counter) {
      const chatMode = counter.chatMode || "online";
      const record = { ...counter, chatMode };
      counters.set(keyFor(counter.roleId, chatMode), clone(record));
      return clone(record);
    },
    async deleteMemoryCounter(roleId, chatMode = "online") {
      counters.delete(keyFor(roleId, chatMode));
    },
  };
}

function createTestStore(storage) {
  const records = new Map();
  let nextId = 1;

  function save(record) {
    const copy = clone({
      ...record,
      chatMode: record.chatMode || "online",
    });
    records.set(copy.id, copy);
    return clone(copy);
  }

  return {
    async listByRole(roleId, chatMode = "online") {
      return Array.from(records.values())
        .filter(
          (record) =>
            record.roleId === roleId &&
            (record.chatMode || "online") === chatMode,
        )
        .map(clone)
        .sort(
          (left, right) =>
            Number(right.createTime) - Number(left.createTime),
        );
    },
    async getForRole(roleId, memoryId, chatMode = "online") {
      const record = records.get(memoryId);
      return record &&
        record.roleId === roleId &&
        (record.chatMode || "online") === chatMode
        ? clone(record)
        : null;
    },
    async createPending(source) {
      const id = source.id || `memory-${nextId++}`;
      return save({
        ...source,
        id,
        status: "pending",
        summary: source.summary || "",
        title: source.title || "自动记忆",
        createTime: source.createTime ?? nextId,
      });
    },
    async createMemory(source) {
      const id = source.id || `memory-${nextId++}`;
      return save({
        ...source,
        id,
        status: source.status || "sent",
        createTime: source.createTime ?? nextId,
      });
    },
    async completePending(
      roleId,
      memoryId,
      result,
      chatMode = "online",
    ) {
      const record = await this.getForRole(roleId, memoryId, chatMode);
      if (!record) throw new Error("missing pending record");
      return save({
        ...record,
        ...result,
        status: "sent",
        lastError: null,
      });
    },
    async markPendingFailed(
      roleId,
      memoryId,
      error,
      chatMode = "online",
    ) {
      const record = await this.getForRole(roleId, memoryId, chatMode);
      if (!record) return null;
      return save({
        ...record,
        status: "pending",
        lastError: {
          title: error?.apiError?.title || error?.title || "生成失败",
          message:
            error?.apiError?.message ||
            error?.message ||
            "无法生成记忆。",
          nextStep:
            error?.apiError?.nextStep ||
            error?.nextStep ||
            "检查配置后重试。",
        },
      });
    },
    async updateMemory(roleId, memoryId, changes, chatMode = "online") {
      const record = await this.getForRole(roleId, memoryId, chatMode);
      if (!record) throw new Error("missing memory record");
      return save({ ...record, ...changes });
    },
    async deleteMemory(roleId, memoryId, chatMode = "online") {
      const record = await this.getForRole(roleId, memoryId, chatMode);
      if (!record) return false;
      records.delete(memoryId);
      return true;
    },
    async deleteByRole(roleId) {
      for (const [id, record] of records) {
        if (record.roleId === roleId) records.delete(id);
      }
    },
  };
}

function createMessage(roleId, index, overrides = {}) {
  return {
    id: `message-${roleId}-${index}`,
    characterId: roleId,
    role: index % 2 === 0 ? "user" : "assistant",
    content: `第 ${index} 条有效聊天内容。`,
    createdAt: index,
    ...overrides,
  };
}

function createTestService(storage, store, api, options = {}) {
  return createChatMemoryService({
    storage,
    memoryStore: store,
    memoryApi: api,
    now: () => 1000,
    ...options,
  });
}

async function runBasicAndFilteringTests() {
  const roleId = "role-basic";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const calls = [];
  const api = {
    async requestSummary(request) {
      calls.push(request);
      return { title: "短期总结", summary: "角色记住了一次测试对话。" };
    },
  };
  const messages = Array.from({ length: 20 }, (_, index) =>
    createMessage(roleId, index),
  );
  storage.seedMessages(roleId, messages);
  messages.push(
    createMessage(roleId, 0),
    createMessage(roleId, 20, { content: " " }),
    createMessage(roleId, 21, { role: "system" }),
    createMessage(roleId, 22, { retracted: true }),
  );

  const service = createTestService(storage, store, api);
  const result = await service.syncMessages({
    roleId,
    messages,
    config,
    replaceMissing: true,
  });
  assert.equal(result.ok, true);
  await service.waitForIdle(roleId);

  const records = await store.listByRole(roleId);
  const shortRecords = records.filter((record) => record.type === "short");
  assert.equal(shortRecords.length, 1);
  assert.equal(shortRecords[0].status, "sent");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, "short");

  const counter = await storage.getMemoryCounter(roleId);
  assert.equal(counter.validMessageCount, 20);
  assert.equal(counter.shortCoveredMessageIds.length, 20);

  await service.syncMessages({
    roleId,
    messages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);
  assert.equal(
    (await store.listByRole(roleId)).filter(
      (record) => record.type === "short",
    ).length,
    1,
  );
  assert.equal(calls.length, 1);

  await service.removeMessages({
    roleId,
    messageIds: [messages[0].id],
    config,
  });
  await service.waitForIdle(roleId);
  const afterRemoval = await storage.getMemoryCounter(roleId);
  assert.equal(afterRemoval.validMessageCount, 19);
  assert.equal(afterRemoval.shortCoveredMessageIds.length, 19);
}

async function runRoleIsolationTest() {
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const calls = [];
  const api = {
    async requestSummary(request) {
      calls.push(request);
      return { title: "A 的记忆", summary: "只属于角色 A。" };
    },
  };
  const service = createTestService(storage, store, api);
  const roleA = "role-isolation-a";
  const roleB = "role-isolation-b";
  const messagesA = Array.from({ length: 20 }, (_, index) =>
    createMessage(roleA, index),
  );
  const messagesB = [createMessage(roleB, 0)];
  storage.seedMessages(roleA, messagesA);
  storage.seedMessages(roleB, messagesB);

  await service.syncMessages({
    roleId: roleA,
    messages: messagesA,
    config,
    replaceMissing: true,
  });
  await service.syncMessages({
    roleId: roleB,
    messages: messagesB,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle();

  assert.equal((await store.listByRole(roleA)).length, 1);
  assert.equal((await store.listByRole(roleB)).length, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].roleId, roleA);
  assert.equal((await storage.getMemoryCounter(roleB)).validMessageCount, 1);
}

async function runChatModeIsolationTest() {
  const roleId = "role-mode-isolation";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const calls = [];
  const api = {
    async requestSummary(request) {
      calls.push(request);
      return {
        title: `${request.chatMode} 总结`,
        summary:
          request.chatMode === "offline"
            ? "只属于线下聊天的记忆。"
            : "只属于线上聊天的记忆。",
      };
    },
  };
  const service = createTestService(storage, store, api, {
    thresholds: { short: 2, long: 2 },
  });
  const onlineMessages = [
    createMessage(roleId, 1, { chatMode: "online" }),
    createMessage(roleId, 2, { chatMode: "online" }),
  ];
  const offlineMessages = [
    createMessage(roleId, 101, { chatMode: "offline" }),
    createMessage(roleId, 102, { chatMode: "offline" }),
    createMessage(roleId, 103, { chatMode: "offline" }),
  ];
  storage.seedMessages(roleId, onlineMessages);
  storage.seedMessages(roleId, offlineMessages);

  await service.syncMessages({
    roleId,
    chatMode: "online",
    messages: onlineMessages,
    config,
    replaceMissing: true,
  });
  await service.syncMessages({
    roleId,
    chatMode: "offline",
    messages: offlineMessages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);

  const onlineRecords = await store.listByRole(roleId, "online");
  const offlineRecords = await store.listByRole(roleId, "offline");
  assert.equal(onlineRecords.length, 1);
  assert.equal(offlineRecords.length, 1);
  assert.equal(onlineRecords[0].chatMode, "online");
  assert.equal(offlineRecords[0].chatMode, "offline");
  assert.equal(onlineRecords[0].sourceMessageIds.length, 2);
  assert.equal(offlineRecords[0].sourceMessageIds.length, 2);
  assert.deepEqual(
    calls.map((request) => request.chatMode).sort(),
    ["offline", "online"],
  );

  const onlineCounter = await storage.getMemoryCounter(roleId, "online");
  const offlineCounter = await storage.getMemoryCounter(roleId, "offline");
  assert.equal(onlineCounter.validMessageCount, 2);
  assert.equal(offlineCounter.validMessageCount, 3);
  assert.equal(onlineCounter.shortCoveredMessageIds.length, 2);
  assert.equal(offlineCounter.shortCoveredMessageIds.length, 2);

  await service.removeMessages({
    roleId,
    chatMode: "offline",
    messageIds: [offlineMessages[0].id],
    config,
  });
  await service.waitForIdle(roleId);
  assert.equal(
    (await storage.getMemoryCounter(roleId, "online")).validMessageCount,
    2,
  );
  assert.equal(
    (await storage.getMemoryCounter(roleId, "offline")).validMessageCount,
    2,
  );

  const context = await service.getContext(roleId, { maxLength: 1000 });
  assert.ok(context.indexOf("线上聊天记忆") >= 0);
  assert.ok(context.indexOf("线下聊天记忆") > context.indexOf("线上聊天记忆"));
  assert.match(context, /只属于线上聊天的记忆/);
  assert.match(context, /只属于线下聊天的记忆/);

  assert.deepEqual(
    await service.syncMessages({
      roleId,
      chatMode: "invalid",
      messages: [],
      config,
    }),
    { ok: false, reason: "invalid_chat_mode" },
  );
}

async function runFailedSummaryAndRetryTest() {
  const roleId = "role-retry";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const messages = Array.from({ length: 20 }, (_, index) =>
    createMessage(roleId, index),
  );
  storage.seedMessages(roleId, messages);
  let shouldFail = true;
  const calls = [];
  const api = {
    async requestSummary(request) {
      calls.push(request);
      if (shouldFail) {
        const error = new Error("placeholder provider failure");
        error.apiError = {
          title: "测试服务不可用",
          message: "这是占位测试失败。",
          nextStep: "稍后重试。",
        };
        throw error;
      }
      return { title: "重试成功", summary: "失败后重新生成成功。" };
    },
  };
  const service = createTestService(storage, store, api);

  await service.syncMessages({
    roleId,
    messages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);
  const pending = (await store.listByRole(roleId))[0];
  assert.equal(pending.status, "pending");
  assert.equal(pending.lastError.title, "测试服务不可用");
  assert.equal(calls.length, 1);

  shouldFail = false;
  const retried = await service.retryPending({
    roleId,
    memoryId: pending.id,
    config,
  });
  assert.equal(retried.status, "sent");
  await service.waitForIdle(roleId);
  assert.equal((await store.listByRole(roleId))[0].status, "sent");
  assert.equal(calls.length, 2);
}

async function runLongMemoryTest() {
  const roleId = "role-long";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  for (let index = 0; index < 20; index += 1) {
    await store.createMemory({
      id: `short-${index}`,
      roleId,
      type: "short",
      title: `短期 ${index}`,
      summary: `第 ${index} 条短期记忆。`,
      status: "sent",
      createTime: index,
    });
  }
  const calls = [];
  const api = {
    async requestSummary(request) {
      calls.push(request);
      return { title: "长期总结", summary: "长期记忆已经生成。" };
    },
  };
  const service = createTestService(storage, store, api);

  await service.sweepRole(roleId, config);
  await service.waitForIdle(roleId);
  const records = await store.listByRole(roleId);
  const longRecords = records.filter((record) => record.type === "long");
  assert.equal(longRecords.length, 1);
  assert.equal(longRecords[0].status, "sent");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, "long");
}

async function runCustomThresholdTests() {
  const shortRoleId = "role-custom-short";
  const shortStorage = createTestStorage();
  const shortStore = createTestStore(shortStorage);
  const shortCalls = [];
  const shortApi = {
    async requestSummary(request) {
      shortCalls.push(request);
      return { title: "自定义短期", summary: "达到自定义条数后生成。" };
    },
  };
  let thresholds = { short: 5, long: 3 };
  const shortService = createTestService(
    shortStorage,
    shortStore,
    shortApi,
    { getThresholds: () => thresholds },
  );
  const messages = Array.from({ length: 4 }, (_, index) =>
    createMessage(shortRoleId, index),
  );
  shortStorage.seedMessages(shortRoleId, messages);

  await shortService.syncMessages({
    roleId: shortRoleId,
    messages,
    config,
    replaceMissing: true,
  });
  await shortService.waitForIdle(shortRoleId);
  assert.equal((await shortStore.listByRole(shortRoleId)).length, 0);

  thresholds = { short: 4, long: 3 };
  await shortService.sweepRole(shortRoleId, config);
  await shortService.waitForIdle(shortRoleId);
  const customShorts = (
    await shortStore.listByRole(shortRoleId)
  ).filter((record) => record.type === "short");
  assert.equal(customShorts.length, 1);
  assert.equal(customShorts[0].sourceMessageIds.length, 4);
  assert.equal(shortCalls.length, 1);

  const longRoleId = "role-custom-long";
  const longStorage = createTestStorage();
  const longStore = createTestStore(longStorage);
  for (let index = 0; index < 2; index += 1) {
    await longStore.createMemory({
      id: `custom-short-${index}`,
      roleId: longRoleId,
      type: "short",
      title: `短期 ${index}`,
      summary: `第 ${index} 条短期记忆。`,
      status: "sent",
      createTime: index,
    });
  }
  const longCalls = [];
  const longService = createTestService(
    longStorage,
    longStore,
    {
      async requestSummary(request) {
        longCalls.push(request);
        return { title: "自定义长期", summary: "达到自定义短期条数。" };
      },
    },
    { thresholds: { short: 20, long: 3 } },
  );

  await longService.sweepRole(longRoleId, config);
  await longService.waitForIdle(longRoleId);
  assert.equal(
    (await longStore.listByRole(longRoleId)).filter(
      (record) => record.type === "long",
    ).length,
    0,
  );

  await longStore.createMemory({
    id: "custom-short-2",
    roleId: longRoleId,
    type: "short",
    title: "短期 2",
    summary: "第 2 条短期记忆。",
    status: "sent",
    createTime: 2,
  });
  await longService.sweepRole(longRoleId, config);
  await longService.waitForIdle(longRoleId);
  const longRecords = (
    await longStore.listByRole(longRoleId)
  ).filter((record) => record.type === "long");
  assert.equal(longRecords.length, 1);
  assert.equal(longRecords[0].sourceMemoryIds.length, 3);
  assert.equal(longCalls.length, 1);

  assert.deepEqual(normalizeMemoryThresholds({ short: 0, long: 1001 }), {
    short: 20,
    long: 20,
  });
  assert.deepEqual(normalizeMemoryThresholds({ short: "7", long: "4" }), {
    short: 7,
    long: 4,
  });
}

async function runModeSpecificThresholdTests() {
  const roleId = "role-mode-thresholds";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const calls = [];
  const thresholdReads = [];
  const thresholdsByMode = {
    online: { short: 4, long: 2 },
    offline: { short: 8, long: 3 },
  };
  const service = createTestService(
    storage,
    store,
    {
      async requestSummary(request) {
        calls.push(request);
        return {
          title: `${request.chatMode}-${request.type}`,
          summary: `Summary for ${request.chatMode} ${request.type}.`,
        };
      },
    },
    {
      getThresholds(chatMode) {
        thresholdReads.push(chatMode);
        return thresholdsByMode[chatMode];
      },
    },
  );

  const onlineMessages = Array.from({ length: 4 }, (_, index) =>
    createMessage(roleId, index + 1, { chatMode: "online" }),
  );
  const firstOfflineMessages = Array.from({ length: 4 }, (_, index) =>
    createMessage(roleId, index + 101, { chatMode: "offline" }),
  );
  storage.seedMessages(roleId, onlineMessages);
  storage.seedMessages(roleId, firstOfflineMessages);

  await service.syncMessages({
    roleId,
    chatMode: "online",
    messages: onlineMessages,
    config,
    replaceMissing: true,
  });
  await service.syncMessages({
    roleId,
    chatMode: "offline",
    messages: firstOfflineMessages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);

  assert.equal(
    (await store.listByRole(roleId, "online")).filter(
      (record) => record.type === "short",
    ).length,
    1,
    "online messages should trigger short memory at the online threshold",
  );
  assert.equal(
    (await store.listByRole(roleId, "offline")).filter(
      (record) => record.type === "short",
    ).length,
    0,
    "offline messages should not use the online threshold",
  );

  const allOfflineMessages = Array.from({ length: 8 }, (_, index) =>
    createMessage(roleId, index + 101, { chatMode: "offline" }),
  );
  storage.seedMessages(roleId, allOfflineMessages);
  await service.syncMessages({
    roleId,
    chatMode: "offline",
    messages: allOfflineMessages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);
  assert.equal(
    (await store.listByRole(roleId, "offline")).filter(
      (record) => record.type === "short",
    ).length,
    1,
    "offline messages should trigger at the offline threshold",
  );

  const longRoleId = "role-mode-long-thresholds";
  const longStorage = createTestStorage();
  const longStore = createTestStore(longStorage);
  const longCalls = [];
  const longService = createTestService(
    longStorage,
    longStore,
    {
      async requestSummary(request) {
        longCalls.push(request);
        return {
          title: `${request.chatMode}-long`,
          summary: `Long summary for ${request.chatMode}.`,
        };
      },
    },
    { getThresholds: (chatMode) => thresholdsByMode[chatMode] },
  );

  for (const chatMode of ["online", "offline"]) {
    for (let index = 0; index < 2; index += 1) {
      await longStore.createMemory({
        id: `${chatMode}-short-${index}`,
        roleId: longRoleId,
        chatMode,
        type: "short",
        title: `${chatMode} short ${index}`,
        summary: `${chatMode} short memory ${index}.`,
        status: "sent",
        createTime: index,
      });
    }
  }

  await longService.sweepRole(longRoleId, config, {
    chatMode: "online",
  });
  await longService.sweepRole(longRoleId, config, {
    chatMode: "offline",
  });
  await longService.waitForIdle(longRoleId);
  assert.equal(
    (await longStore.listByRole(longRoleId, "online")).filter(
      (record) => record.type === "long",
    ).length,
    1,
    "online short memories should use the online long threshold",
  );
  assert.equal(
    (await longStore.listByRole(longRoleId, "offline")).filter(
      (record) => record.type === "long",
    ).length,
    0,
    "offline short memories should not use the online long threshold",
  );

  await longStore.createMemory({
    id: "offline-short-2",
    roleId: longRoleId,
    chatMode: "offline",
    type: "short",
    title: "offline short 2",
    summary: "offline short memory 2.",
    status: "sent",
    createTime: 2,
  });
  await longService.sweepRole(longRoleId, config, {
    chatMode: "offline",
  });
  await longService.waitForIdle(longRoleId);
  assert.equal(
    (await longStore.listByRole(longRoleId, "offline")).filter(
      (record) => record.type === "long",
    ).length,
    1,
    "offline short memories should trigger at the offline long threshold",
  );
  assert.ok(
    thresholdReads.includes("online") && thresholdReads.includes("offline"),
    "threshold resolver should receive each active chat mode",
  );
  assert.deepEqual(
    calls.map((request) => request.chatMode).sort(),
    ["offline", "online"],
    "summary requests should retain their source chat mode",
  );
  assert.ok(
    longCalls.some((request) => request.chatMode === "offline"),
    "offline long summary should retain its source chat mode",
  );
}

async function runConcurrentSweepTest() {
  const roleId = "role-concurrent";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const messages = Array.from({ length: 20 }, (_, index) =>
    createMessage(roleId, index),
  );
  storage.seedMessages(roleId, messages);
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const api = {
    async requestSummary() {
      calls += 1;
      await gate;
      return { title: "并发总结", summary: "并发请求只执行一次。" };
    },
  };
  const service = createTestService(storage, store, api);

  const first = service.syncMessages({
    roleId,
    messages,
    config,
    replaceMissing: true,
  });
  const second = service.sweepRole(roleId, config);
  await Promise.all([first, second]);
  await new Promise((resolve) => setTimeout(resolve, 5));
  release();
  await service.waitForIdle(roleId);

  const shortRecords = (await store.listByRole(roleId)).filter(
    (record) => record.type === "short",
  );
  assert.equal(shortRecords.length, 1);
  assert.equal(shortRecords[0].status, "sent");
  assert.equal(calls, 1);
}

async function runDeletedPendingRegenerationTest() {
  const roleId = "role-recreate";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const messages = Array.from({ length: 20 }, (_, index) =>
    createMessage(roleId, index),
  );
  storage.seedMessages(roleId, messages);
  let shouldFail = true;
  let calls = 0;
  const api = {
    async requestSummary() {
      calls += 1;
      if (shouldFail) throw new Error("first attempt failed");
      return { title: "重新生成", summary: "删除待生成记录后可以重新生成。" };
    },
  };
  const service = createTestService(storage, store, api);

  await service.syncMessages({
    roleId,
    messages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);
  const pending = (await store.listByRole(roleId))[0];
  assert.equal(pending.status, "pending");
  await store.deleteMemory(roleId, pending.id);

  shouldFail = false;
  await service.sweepRole(roleId, config);
  await service.waitForIdle(roleId);
  const records = await store.listByRole(roleId);
  assert.equal(records.length, 1);
  assert.equal(records[0].status, "sent");
  assert.equal(calls, 2);
}

async function runStaleSourceTests() {
  const roleId = "role-stale";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  const messages = Array.from({ length: 20 }, (_, index) =>
    createMessage(roleId, index),
  );
  storage.seedMessages(roleId, messages);
  let calls = 0;
  let shouldFail = true;
  const api = {
    async requestSummary() {
      calls += 1;
      if (shouldFail) throw new Error("first provider failure");
      return { title: "不应使用旧快照", summary: "不应保存。" };
    },
  };
  const service = createTestService(storage, store, api);

  await service.syncMessages({
    roleId,
    messages,
    config,
    replaceMissing: true,
  });
  await service.waitForIdle(roleId);
  const pending = (await store.listByRole(roleId))[0];
  assert.equal(pending.status, "pending");
  storage.deleteMessage(messages[0].id);
  shouldFail = false;
  await assert.rejects(
    service.retryPending({
      roleId,
      memoryId: pending.id,
      config,
    }),
    /原始聊天记录/,
  );
  assert.equal(calls, 1);
  const failed = (await store.listByRole(roleId))[0];
  assert.equal(failed.status, "pending");
  assert.match(failed.lastError.message, /原始聊天记录/);
}

async function runStaleLongSourceTest() {
  const roleId = "role-stale-long";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  for (let index = 0; index < 20; index += 1) {
    await store.createMemory({
      id: `short-${index}`,
      roleId,
      type: "short",
      title: `短期 ${index}`,
      summary: `第 ${index} 条短期记忆。`,
      status: "sent",
      createTime: index,
    });
  }
  let shouldFail = true;
  let calls = 0;
  const api = {
    async requestSummary() {
      calls += 1;
      if (shouldFail) throw new Error("long provider failure");
      return { title: "长期", summary: "不应保存。" };
    },
  };
  const service = createTestService(storage, store, api);

  await service.sweepRole(roleId, config);
  await service.waitForIdle(roleId);
  const pending = (await store.listByRole(roleId)).find(
    (record) => record.type === "long",
  );
  assert.equal(pending.status, "pending");
  await store.deleteMemory(roleId, "short-0");
  shouldFail = false;
  await assert.rejects(
    service.retryPending({
      roleId,
      memoryId: pending.id,
      config,
    }),
    /来源短期记忆/,
  );
  assert.equal(calls, 1);
}

async function runContextTest() {
  const roleId = "role-context";
  const storage = createTestStorage();
  const store = createTestStore(storage);
  await store.createMemory({
    id: "context-short",
    roleId,
    type: "short",
    title: "短",
    summary: "短期上下文",
    status: "sent",
    createTime: 1,
  });
  await store.createMemory({
    id: "context-long",
    roleId,
    type: "long",
    title: "长",
    summary: "长期上下文",
    status: "sent",
    createTime: 2,
  });
  await store.createMemory({
    id: "context-pending",
    roleId,
    type: "short",
    title: "待生成",
    summary: "不应进入上下文",
    status: "pending",
    createTime: 3,
  });
  const service = createTestService(storage, store, {
    async requestSummary() {
      throw new Error("not called");
    },
  });
  const context = await service.getContext(roleId, { maxLength: 24 });
  assert.ok(context.length <= 24);
  assert.match(context, /长期记忆/);
  assert.doesNotMatch(context, /不应进入上下文/);
  assert.equal(
    (await service.getContext(roleId, { maxLength: DEFAULT_CONTEXT_LENGTH }))
      .includes("长期上下文"),
    true,
  );
}

async function run() {
  await runBasicAndFilteringTests();
  await runRoleIsolationTest();
  await runChatModeIsolationTest();
  await runFailedSummaryAndRetryTest();
  await runLongMemoryTest();
  await runCustomThresholdTests();
  await runModeSpecificThresholdTests();
  await runConcurrentSweepTest();
  await runDeletedPendingRegenerationTest();
  await runStaleSourceTests();
  await runStaleLongSourceTest();
  await runContextTest();
  console.log("Chat memory service tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
