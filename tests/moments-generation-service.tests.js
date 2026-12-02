"use strict";

const assert = require("node:assert/strict");
const model = require("../js/moments-model-v6.js");
const serviceFactory = require("../js/moments-generation-service.js");

function createCharacters(count = 4) {
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    return {
      id: `character-${number}`,
      name: `角色${number}`,
      persona: `角色${number}的占位人设。`,
      avatarId: `avatar-${number}`,
      worldBookId: number === 1 ? "world-1" : "",
      selfProfileId: number === 2 ? "profile-2" : "",
    };
  });
}

function createFixture(options = {}) {
  const characters = options.characters || createCharacters();
  const savedCalls = [];
  const changes = [];
  const calls = [];
  let data = model.normalizeMomentData({ moments: [] });
  let activeCalls = 0;
  let maxActiveCalls = 0;
  const store = {
    async publishCharacterMoments(moments) {
      savedCalls.push(structuredClone(moments));
      data = model.addMoments(data, moments);
      return {
        data,
        moments,
      };
    },
  };
  const storage = {
    async listCharacters() {
      return characters;
    },
    async getWorldBook(id) {
      if (id !== "world-1") return null;
      return {
        id,
        name: "占位世界书",
        content: "只用于验证角色朋友圈世界书隔离。",
      };
    },
    async getMessages(characterId) {
      return [
        {
          role: "user",
          content: `私密记录-${characterId}`,
        },
        {
          role: "assistant",
          speech: `角色私聊-${characterId}`,
        },
      ];
    },
  };
  const client = {
    DEFAULT_TIMEOUT_MS: 140000,
    async generateMoment(call) {
      calls.push(call);
      activeCalls += 1;
      maxActiveCalls = Math.max(maxActiveCalls, activeCalls);
      try {
        await new Promise((resolve) => setTimeout(resolve, 8));
        if (call.character.id === "character-3") {
          const error = new Error("占位服务暂时不可用。");
          error.status = 503;
          error.apiError = {
            title: "占位服务不可用",
            message: "角色3本次生成失败。",
            nextStep: "检查占位服务后重试。",
            status: 503,
          };
          throw error;
        }
        return {
          content: `${call.character.name}发布了纯文本朋友圈。`,
          status: 200,
        };
      } finally {
        activeCalls -= 1;
      }
    },
  };
  const service = serviceFactory.create({
    model,
    store,
    client,
    storage,
    getApiSettings: () =>
      options.apiSettings || {
        apiUrl: "https://placeholder.example/v1",
        apiKey: "your-api-key",
        modelName: "placeholder-model",
      },
    getProfileById: (id) =>
      id === "profile-2"
        ? {
            id,
            name: "指定本人",
            persona: "指定本人资料。",
          }
        : null,
    getActiveProfile: () => ({
      id: "profile-active",
      name: "当前本人",
      persona: "当前本人资料。",
    }),
    getMemoryContext: (roleId) => `记忆-${roleId}`,
    normalizeError: (error) => error,
    onChange: (nextData, detail) => {
      data = nextData;
      changes.push(detail);
    },
    concurrency: options.concurrency || 2,
  });
  return {
    service,
    store,
    storage,
    calls,
    savedCalls,
    changes,
    getData: () => data,
    getMaxActiveCalls: () => maxActiveCalls,
  };
}

async function testBatchGenerationIsIsolatedAndPartialFailure() {
  const fixture = createFixture();
  const result = await fixture.service.generateAll();

  assert.equal(result.characterCount, 4);
  assert.equal(result.generatedCount, 3);
  assert.equal(result.failedCount, 1);
  assert.equal(result.ok, false);
  assert.equal(fixture.calls.length, 4);
  assert.ok(fixture.getMaxActiveCalls() <= 2);
  assert.equal(
    fixture.savedCalls.length,
    1,
    "Successful character Moments must be saved in one batch.",
  );

  fixture.calls.forEach((call) => {
    assert.match(
      JSON.stringify(call.messages),
      new RegExp(`私密记录-${call.character.id}`, "u"),
    );
    assert.doesNotMatch(
      JSON.stringify(call.messages),
      new RegExp(`私密记录-character-(?!${call.character.id.slice(-1)}\\b)`, "u"),
    );
  });
  const firstCall = fixture.calls.find(
    (call) => call.character.id === "character-1",
  );
  const secondCall = fixture.calls.find(
    (call) => call.character.id === "character-2",
  );
  assert.equal(firstCall.worldBook.name, "占位世界书");
  assert.equal(secondCall.worldBook, null);
  assert.equal(firstCall.userProfile.id, "profile-active");
  assert.equal(secondCall.userProfile.id, "profile-2");
  assert.equal(firstCall.memoryContext, "记忆-character-1");

  const failed = result.failures[0];
  assert.equal(failed.characterId, "character-3");
  assert.equal(failed.failure.title, "占位服务不可用");
  assert.equal(failed.failure.status, 503);

  const generated = fixture
    .getData()
    .moments.filter(
      (moment) => moment.authorType === model.AUTHOR_TYPE.CHARACTER,
    );
  assert.equal(generated.length, 3);
  generated.forEach((moment) => {
    assert.ok(moment.authorId);
    assert.ok(moment.authorName);
    assert.ok(moment.authorAvatarId);
    assert.equal(moment.interactions.length, 1);
    assert.equal(moment.interactions[0].characterId, moment.authorId);
    assert.equal(moment.interactions[0].comment, "");
  });
  assert.equal(fixture.changes.length, 1);
  assert.equal(
    fixture.changes[0].reason,
    "character-moments-generated",
  );
}

async function testDuplicateRefreshSharesOneRun() {
  const fixture = createFixture({ characters: createCharacters(2) });
  const first = fixture.service.generateAll();
  const second = fixture.service.generateAll();
  assert.equal(first, second);

  let idle = false;
  const idlePromise = fixture.service.waitForIdle().then(() => {
    idle = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(idle, false);

  const result = await first;
  await idlePromise;
  assert.equal(result.generatedCount, 2);
  assert.equal(idle, true);
  assert.equal(fixture.calls.length, 2);
  assert.equal(fixture.savedCalls.length, 1);
}

async function testMissingConfigSkipsModelAndStorage() {
  const fixture = createFixture({
    characters: createCharacters(2),
    apiSettings: {},
  });
  const result = await fixture.service.generateAll();

  assert.equal(result.generatedCount, 0);
  assert.equal(result.failedCount, 2);
  assert.equal(fixture.calls.length, 0);
  assert.equal(fixture.savedCalls.length, 0);
  assert.equal(result.failures[0].failure.title, "尚未完成 API 配置");
  assert.match(result.failures[0].failure.message, /接口地址.*API Key.*模型名/u);
}

async function testEmptyCharacterListDoesNotRequestOrSave() {
  const fixture = createFixture({ characters: [] });
  const result = await fixture.service.generateAll();
  assert.equal(result.empty, true);
  assert.equal(result.generatedCount, 0);
  assert.equal(fixture.calls.length, 0);
  assert.equal(fixture.savedCalls.length, 0);
}

async function runTests() {
  await testBatchGenerationIsIsolatedAndPartialFailure();
  await testDuplicateRefreshSharesOneRun();
  await testMissingConfigSkipsModelAndStorage();
  await testEmptyCharacterListDoesNotRequestOrSave();
  console.log("Moments generation service tests passed.");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
