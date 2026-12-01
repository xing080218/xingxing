"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const model = require("../js/moments-model.js");

const root = path.resolve(__dirname, "..");
const storeSource = fs.readFileSync(
  path.join(root, "js/moments-store.js"),
  "utf8",
);

function createMemoryStorage(initialData = {}) {
  const appData = new Map(Object.entries(initialData));
  return {
    appData,
    async getAppData(id) {
      const data = appData.get(id);
      return data ? { data: structuredClone(data) } : null;
    },
    async saveAppData(id, data) {
      appData.set(id, structuredClone(data));
    },
  };
}

function createStore(storage) {
  const context = {
    PocketLabMomentsModel: model,
    PocketLabStorage: storage,
  };
  context.window = context;
  vm.runInNewContext(storeSource, context, {
    filename: path.join(root, "js/moments-store.js"),
  });
  return context.PocketLabMomentsStore;
}

function createLegacyData() {
  return {
    version: 3,
    moments: [
      {
        id: "moment-legacy",
        content: "A legacy Moment",
        imageIds: ["photo-legacy"],
        createdAt: 100,
        updatedAt: 110,
        interactions: [
          {
            characterId: "character-one",
            characterName: "Character One",
            liked: true,
            comment: "I saw this.",
            status: model.INTERACTION_STATUS.SENT,
            error: null,
            createdAt: 120,
            updatedAt: 120,
          },
        ],
      },
    ],
  };
}

function testModelMigrationAndValidation() {
  const migrated = model.normalizeMomentData(createLegacyData());
  assert.equal(migrated.version, 4);
  assert.equal(migrated.moments.length, 1);
  assert.equal(migrated.moments[0].content, "A legacy Moment");
  assert.deepEqual(migrated.moments[0].imageIds, ["photo-legacy"]);
  assert.equal(migrated.moments[0].interactions.length, 1);
  assert.equal(
    migrated.moments[0].interactions[0].comment,
    "I saw this.",
  );
  assert.deepEqual(migrated.moments[0].interactions[0].replies, []);

  assert.equal(model.validateReply("   ").ok, false);
  assert.equal(model.validateReply("  first reply  ").value, "first reply");
  assert.equal(
    model.validateReply("😀".repeat(model.MAX_REPLY_LENGTH)).ok,
    true,
  );
  assert.equal(
    model.validateReply("😀".repeat(model.MAX_REPLY_LENGTH + 1)).ok,
    false,
  );

  const normalizedReplies = model.normalizeReplies(
    [
      {
        id: "reply-one",
        author: model.REPLY_AUTHOR.USER,
        content: "older",
        createdAt: 10,
        updatedAt: 10,
      },
      {
        id: "reply-one",
        author: model.REPLY_AUTHOR.USER,
        content: "newer",
        createdAt: 10,
        updatedAt: 20,
      },
      {
        id: "reply-two",
        author: model.REPLY_AUTHOR.CHARACTER,
        content: "second",
        createdAt: 30,
        updatedAt: 30,
      },
    ],
    100,
  );
  assert.deepEqual(
    normalizedReplies.map((reply) => reply.id),
    ["reply-one", "reply-two"],
  );
  assert.equal(normalizedReplies[0].content, "newer");
  assert.equal(
    normalizedReplies[1].author,
    model.REPLY_AUTHOR.CHARACTER,
  );
}

function testReplyAppendAndErrors() {
  const migrated = model.normalizeMomentData(createLegacyData());
  const first = model.appendUserReply(
    migrated,
    "moment-legacy",
    "character-one",
    "  Thanks for the comment.  ",
    { id: "reply-first", now: 200 },
  );
  assert.equal(first.reply.content, "Thanks for the comment.");
  assert.equal(first.reply.author, model.REPLY_AUTHOR.USER);
  assert.equal(first.reply.createdAt, 200);

  const second = model.appendUserReply(
    first.data,
    "moment-legacy",
    "character-one",
    "One more reply.",
    { id: "reply-second", now: 210 },
  );
  const interaction = model.getMoment(
    second.data,
    "moment-legacy",
  ).interactions[0];
  assert.deepEqual(
    interaction.replies.map((reply) => reply.id),
    ["reply-first", "reply-second"],
  );
  assert.equal(interaction.updatedAt, 210);

  assert.throws(
    () =>
      model.appendUserReply(
        second.data,
        "missing-moment",
        "character-one",
        "Reply",
      ),
    /no longer exists|已经不存在/u,
  );
  assert.throws(
    () =>
      model.appendUserReply(
        second.data,
        "moment-legacy",
        "missing-character",
        "Reply",
      ),
    /no longer exists|已经不存在/u,
  );

  const withoutComment = model.normalizeMomentData({
    moments: [
      {
        id: "moment-without-comment",
        content: "Photo only",
        imageIds: ["photo-one"],
        createdAt: 1,
        updatedAt: 1,
        interactions: [
          {
            characterId: "character-one",
            characterName: "Character One",
            liked: true,
            comment: "",
            status: model.INTERACTION_STATUS.SENT,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    ],
  });
  assert.throws(
    () =>
      model.appendUserReply(
        withoutComment,
        "moment-without-comment",
        "character-one",
        "Reply",
      ),
    /comment.*no longer exists|评论已经不存在/iu,
  );
}

async function testStorePersistenceAndQueue() {
  const storage = createMemoryStorage({
    [model.APP_DATA_ID]: createLegacyData(),
  });
  const firstStore = createStore(storage);
  await Promise.all([
    firstStore.appendUserReply(
      "moment-legacy",
      "character-one",
      "Queued reply one",
    ),
    firstStore.appendUserReply(
      "moment-legacy",
      "character-one",
      "Queued reply two",
    ),
    firstStore.appendUserReply(
      "moment-legacy",
      "character-one",
      "Queued reply three",
    ),
  ]);
  await firstStore.waitForIdle();

  const refreshedStore = createStore(storage);
  const reloaded = await refreshedStore.load();
  const replies =
    reloaded.moments[0].interactions[0].replies;
  assert.deepEqual(
    replies.map((reply) => reply.content),
    ["Queued reply one", "Queued reply two", "Queued reply three"],
  );
  assert.ok(replies.every((reply) => reply.author === model.REPLY_AUTHOR.USER));
}

async function runTests() {
  testModelMigrationAndValidation();
  testReplyAppendAndErrors();
  await testStorePersistenceAndQueue();
  console.log("Moments reply tests passed.");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
