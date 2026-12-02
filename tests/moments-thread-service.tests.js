"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const model = require("../js/moments-model-v6.js");

const root = path.resolve(__dirname, "..");
const serviceSource = fs.readFileSync(
  path.join(root, "js/moments-thread-service.js"),
  "utf8",
);

const MOMENT_ID = "thread-moment";
const CHARACTER_ID = "thread-character";
const OTHER_CHARACTER_ID = "thread-character-other";
const USER_REPLY_ID = "thread-user-reply";
const CHARACTER_REPLY_ID = "thread-character-reply";

function loadService() {
  const context = {};
  context.window = context;
  vm.runInNewContext(serviceSource, context, {
    filename: path.join(root, "js/moments-thread-service.js"),
  });
  return context.PocketLabMomentsThreadService;
}

function createBaseData() {
  return model.normalizeMomentData({
    moments: [
      {
        id: MOMENT_ID,
        content: "测试动态",
        imageIds: ["photo-one"],
        createdAt: 100,
        updatedAt: 100,
        interactions: [
          {
            characterId: CHARACTER_ID,
            characterName: "林星",
            liked: true,
            comment: "这是一条角色评论",
            status: model.INTERACTION_STATUS.SENT,
            createdAt: 110,
            updatedAt: 110,
          },
          {
            characterId: OTHER_CHARACTER_ID,
            characterName: "另一位角色",
            liked: true,
            comment: "这是另一位角色的评论",
            status: model.INTERACTION_STATUS.SENT,
            createdAt: 120,
            updatedAt: 120,
          },
        ],
      },
    ],
  });
}

function createPendingData() {
  return model.appendUserReply(
    createBaseData(),
    MOMENT_ID,
    CHARACTER_ID,
    "请回答我。",
    {
      id: USER_REPLY_ID,
      characterReplyId: CHARACTER_REPLY_ID,
      now: 200,
    },
  ).data;
}

function findCharacterReply(data, characterId = CHARACTER_ID) {
  return model
    .findThread(data, MOMENT_ID, characterId)
    .interaction.replies.find(
      (reply) =>
        reply.author === model.REPLY_AUTHOR.CHARACTER &&
        reply.id === CHARACTER_REPLY_ID,
    );
}

function createFakeStore(initialData) {
  let data = structuredClone(initialData);
  const updates = [];
  return {
    get data() {
      return data;
    },
    updates,
    async load() {
      return structuredClone(data);
    },
    async updateCharacterReply(
      momentId,
      characterId,
      userReplyId,
      changes,
    ) {
      updates.push({
        momentId,
        characterId,
        userReplyId,
        changes: structuredClone(changes),
      });
      data = model.updateCharacterReply(
        data,
        momentId,
        characterId,
        userReplyId,
        changes,
      );
      const thread = model.findThread(data, momentId, characterId);
      return {
        data,
        reply: thread.interaction.replies.find(
          (reply) =>
            reply.author === model.REPLY_AUTHOR.CHARACTER &&
            reply.replyToId === userReplyId,
        ),
      };
    },
    async recoverInterruptedReplies() {
      const recovered = model.recoverInterruptedReplies(data, 300);
      data = recovered.data;
      return recovered;
    },
    async waitForIdle() {},
  };
}

function createFakeStorage() {
  return {
    async getCharacter(characterId) {
      if (characterId === OTHER_CHARACTER_ID) {
        return {
          id: OTHER_CHARACTER_ID,
          name: "另一位角色",
          persona: "另一位角色的人设",
          worldBookId: "",
        };
      }
      return {
        id: CHARACTER_ID,
        name: "林星",
        persona: "角色人设",
        worldBookId: "world-one",
        selfProfileId: "profile-one",
      };
    },
    async getWorldBook(worldBookId) {
      return worldBookId === "world-one"
        ? {
            id: "world-one",
            name: "测试世界书",
            content: "世界书内容",
          }
        : null;
    },
    async getMessages(characterId) {
      return characterId === CHARACTER_ID
        ? [
            { role: "user", content: "最近聊天记录" },
            { role: "assistant", content: "我会记得。" },
          ]
        : [];
    },
  };
}

function createFakeClient(behavior, calls = []) {
  return {
    DEFAULT_TIMEOUT_MS: 5000,
    async generateReply(options) {
      calls.push(options);
      if (typeof behavior === "function") {
        return behavior(options);
      }
      return { content: "收到，我会回复你。", status: 200 };
    },
  };
}

function createService({
  store,
  client,
  onFailure = () => {},
  normalizeError = (error) => error,
} = {}) {
  return loadService().create({
    model,
    store,
    client,
    storage: createFakeStorage(),
    getApiSettings: () => ({
      apiUrl: "https://placeholder.example/v1",
      apiKey: "placeholder-api-key",
      modelName: "placeholder-model",
    }),
    getProfileById: () => ({
      id: "profile-one",
      name: "我",
      persona: "我的资料",
    }),
    getActiveProfile: () => null,
    getMemoryContext: () => "记忆：我们以前聊过散步。",
    normalizeError,
    onFailure,
  });
}

function replacementReplyId(data) {
  return findCharacterReply(data).id;
}

async function testSuccessAndContextIsolation() {
  const store = createFakeStore(createPendingData());
  const calls = [];
  const client = createFakeClient(
    () => ({ content: "我看到了你的回复。", status: 200 }),
    calls,
  );
  const service = createService({ store, client });

  const result = await service.generateReply(
    MOMENT_ID,
    CHARACTER_ID,
    USER_REPLY_ID,
  );
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].character.id, CHARACTER_ID);
  assert.equal(calls[0].worldBook.name, "测试世界书");
  assert.match(calls[0].worldBook.content, /世界书/);
  assert.equal(calls[0].userProfile.name, "我");
  assert.match(calls[0].memoryContext, /散步/);
  assert.match(JSON.stringify(calls[0].messages), /最近聊天记录/);

  const savedReply = findCharacterReply(store.data);
  assert.equal(savedReply.content, "我看到了你的回复。");
  assert.equal(savedReply.status, model.REPLY_STATUS.SENT);
  assert.equal(
    model.findThread(store.data, MOMENT_ID, OTHER_CHARACTER_ID).interaction
      .replies.length,
    0,
  );

  const duplicate = await service.generateReply(
    MOMENT_ID,
    CHARACTER_ID,
    USER_REPLY_ID,
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(calls.length, 1);
}

async function testFailureIsPersistedAndRetryCanSucceed() {
  const store = createFakeStore(createPendingData());
  const failures = [];
  let shouldFail = true;
  const client = createFakeClient(() => {
    if (shouldFail) {
      const error = new Error("上游网络中断");
      error.status = 502;
      throw error;
    }
    return { content: "这次成功了。", status: 200 };
  });
  const service = createService({
    store,
    client,
    onFailure: (failure) => failures.push(failure),
  });

  const failed = await service.generateReply(
    MOMENT_ID,
    CHARACTER_ID,
    USER_REPLY_ID,
  );
  assert.equal(failed.ok, false);
  assert.match(failures[0].message, /上游网络中断/);
  assert.equal(findCharacterReply(store.data).status, model.REPLY_STATUS.FAILED);
  assert.equal(
    model.findThread(store.data, MOMENT_ID, CHARACTER_ID).interaction
      .replies.find((reply) => reply.author === model.REPLY_AUTHOR.USER)
      .content,
    "请回答我。",
  );

  shouldFail = false;
  const retried = await service.retryReply(
    MOMENT_ID,
    CHARACTER_ID,
    USER_REPLY_ID,
  );
  assert.equal(retried.ok, true);
  assert.equal(findCharacterReply(store.data).content, "这次成功了。");
  assert.equal(findCharacterReply(store.data).status, model.REPLY_STATUS.SENT);
  assert.ok(
    store.updates.some(
      (update) =>
        update.changes.status === model.REPLY_STATUS.PENDING &&
        update.changes.content === "",
    ),
  );
}

async function testConcurrentCallsAreDeduplicated() {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let callCount = 0;
  const store = createFakeStore(createPendingData());
  const service = createService({
    store,
    client: createFakeClient(async () => {
      callCount += 1;
      await gate;
      return { content: "只请求一次。", status: 200 };
    }),
  });

  const first = service.generateReply(
    MOMENT_ID,
    CHARACTER_ID,
    USER_REPLY_ID,
  );
  const second = service.generateReply(
    MOMENT_ID,
    CHARACTER_ID,
    USER_REPLY_ID,
  );
  assert.equal((await second).duplicate, true);
  release();
  assert.equal((await first).ok, true);
  assert.equal(callCount, 1);
}

async function testPendingRecoveryAndNoDuplicateSentRequest() {
  const pendingStore = createFakeStore(createPendingData());
  const pendingService = createService({
    store: pendingStore,
    client: createFakeClient(() => ({ content: "不应生成", status: 200 })),
  });
  const recovered = await pendingService.recoverInterrupted();
  assert.equal(recovered.recovered, 1);
  assert.equal(
    findCharacterReply(pendingStore.data).status,
    model.REPLY_STATUS.FAILED,
  );
  assert.match(findCharacterReply(pendingStore.data).error.message, /刷新|关闭/);
}

async function runTests() {
  await testSuccessAndContextIsolation();
  await testFailureIsPersistedAndRetryCanSucceed();
  await testConcurrentCallsAreDeduplicated();
  await testPendingRecoveryAndNoDuplicateSentRequest();
  console.log("Moments thread service tests passed.");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
