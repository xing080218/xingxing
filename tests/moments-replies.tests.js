"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const model = require("../js/moments-model-v6.js");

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
  assert.equal(migrated.version, model.VERSION);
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
    [
      "reply-first",
      first.characterReply.id,
      "reply-second",
      second.characterReply.id,
    ],
  );
  assert.equal(interaction.replies[0].status, model.REPLY_STATUS.SENT);
  assert.equal(
    interaction.replies[1].status,
    model.REPLY_STATUS.PENDING,
  );
  assert.equal(
    interaction.replies[1].replyToId,
    interaction.replies[0].id,
  );
  assert.equal(interaction.replies[2].status, model.REPLY_STATUS.SENT);
  assert.equal(
    interaction.replies[3].status,
    model.REPLY_STATUS.PENDING,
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

function testCharacterMomentReply() {
  const character = {
    id: "character-author-reply",
    name: "角色作者",
    avatarId: "",
  };
  const characterMoment = model.createCharacterMoment(
    "角色发布了一条动态。",
    character,
    {
      id: "moment-character-reply",
      now: 300,
    },
  );
  const data = model.normalizeMomentData({
    moments: [characterMoment],
  });
  const first = model.appendUserReply(
    data,
    characterMoment.id,
    character.id,
    "角色朋友圈下的第一条留言。",
    {
      id: "character-user-reply",
      characterReplyId: "character-author-placeholder",
      now: 310,
    },
  );
  const thread = model.findThread(
    first.data,
    characterMoment.id,
    character.id,
  );
  assert.equal(
    model.isCharacterAuthorThread(thread.moment, thread.interaction),
    true,
  );
  assert.equal(thread.interaction.comment, "");
  assert.equal(thread.interaction.replies.length, 2);
  assert.equal(
    thread.interaction.replies[0].content,
    "角色朋友圈下的第一条留言。",
  );
  assert.equal(
    thread.interaction.replies[1].status,
    model.REPLY_STATUS.PENDING,
  );

  const sent = model.updateCharacterReply(
    first.data,
    characterMoment.id,
    character.id,
    "character-user-reply",
    {
      content: "角色针对这条留言作出了回应。",
      status: model.REPLY_STATUS.SENT,
      error: null,
    },
    320,
  );
  const sentThread = model.findThread(
    sent,
    characterMoment.id,
    character.id,
  );
  assert.equal(
    sentThread.interaction.replies[1].content,
    "角色针对这条留言作出了回应。",
  );
  assert.deepEqual(
    model.getMomentStats(sentThread.moment),
    { replyCount: 0, likeCount: 0 },
    "Character Moments must still hide reply and like counts.",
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
  const userReplies = replies.filter(
    (reply) => reply.author === model.REPLY_AUTHOR.USER,
  );
  const characterReplies = replies.filter(
    (reply) => reply.author === model.REPLY_AUTHOR.CHARACTER,
  );
  assert.deepEqual(
    userReplies.map((reply) => reply.content),
    ["Queued reply one", "Queued reply two", "Queued reply three"],
  );
  assert.equal(characterReplies.length, 3);
  assert.ok(
    characterReplies.every(
      (reply) =>
        reply.status === model.REPLY_STATUS.PENDING &&
        reply.replyToId &&
        !reply.content,
    ),
  );
}

async function testCharacterMomentPersistence() {
  const character = {
    id: "character-persisted-author",
    name: "持久化角色",
  };
  const moment = model.createCharacterMoment(
    "这条角色动态要刷新后继续保留回复。",
    character,
    {
      id: "moment-persisted-character",
      now: 400,
    },
  );
  const storage = createMemoryStorage({
    [model.APP_DATA_ID]: model.normalizeMomentData({
      moments: [moment],
    }),
  });
  const store = createStore(storage);
  await store.appendUserReply(
    moment.id,
    character.id,
    "刷新后还要看见我。",
  );
  await store.waitForIdle();

  const reloaded = await createStore(storage).load();
  const thread = model.findThread(
    reloaded,
    moment.id,
    character.id,
  );
  assert.equal(thread.interaction.comment, "");
  assert.deepEqual(
    thread.interaction.replies
      .filter((reply) => reply.author === model.REPLY_AUTHOR.USER)
      .map((reply) => reply.content),
    ["刷新后还要看见我。"],
  );
  assert.equal(
    thread.interaction.replies.filter(
      (reply) => reply.author === model.REPLY_AUTHOR.CHARACTER,
    ).length,
    1,
  );
}

function testCharacterReplyUpdatesAndRecovery() {
  const migrated = model.normalizeMomentData(createLegacyData());
  const first = model.appendUserReply(
    migrated,
    "moment-legacy",
    "character-one",
    "Please answer me.",
    {
      id: "reply-user",
      characterReplyId: "reply-character",
      now: 300,
    },
  );
  const thread = model.findThread(
    first.data,
    "moment-legacy",
    "character-one",
  );
  assert.equal(thread.interaction.replies.length, 2);

  const sent = model.updateCharacterReply(
    first.data,
    "moment-legacy",
    "character-one",
    "reply-user",
    {
      content: "I answered you.",
      status: model.REPLY_STATUS.SENT,
      error: null,
    },
  );
  const sentReply = model
    .findThread(sent, "moment-legacy", "character-one")
    .interaction.replies.find((reply) => reply.id === "reply-character");
  assert.equal(sentReply.content, "I answered you.");
  assert.equal(sentReply.status, model.REPLY_STATUS.SENT);
  assert.equal(sentReply.replyToId, "reply-user");

  const recovered = model.recoverInterruptedReplies(first.data, 400);
  const recoveredReply = model
    .findThread(recovered.data, "moment-legacy", "character-one")
    .interaction.replies.find((reply) => reply.id === "reply-character");
  assert.equal(recovered.recovered, 1);
  assert.equal(recoveredReply.status, model.REPLY_STATUS.FAILED);
  assert.match(recoveredReply.error.message, /刷新|关闭/);

  const otherCharacterData = model.normalizeMomentData({
    moments: [
      {
        id: "moment-two-characters",
        content: "Two characters",
        imageIds: [],
        createdAt: 1,
        updatedAt: 1,
        interactions: [
          {
            characterId: "character-one",
            characterName: "One",
            liked: true,
            comment: "First comment",
            status: model.INTERACTION_STATUS.SENT,
            createdAt: 1,
            updatedAt: 1,
          },
          {
            characterId: "character-two",
            characterName: "Two",
            liked: true,
            comment: "Second comment",
            status: model.INTERACTION_STATUS.SENT,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    ],
  });
  const otherCharacterReply = model.appendUserReply(
    otherCharacterData,
    "moment-two-characters",
    "character-two",
    "Only for the second character.",
    { id: "other-user-reply", now: 500 },
  );
  const firstInteraction = model.findThread(
    otherCharacterReply.data,
    "moment-two-characters",
    "character-one",
  ).interaction;
  const secondInteraction = model.findThread(
    otherCharacterReply.data,
    "moment-two-characters",
    "character-two",
  ).interaction;
  assert.equal(firstInteraction.replies.length, 0);
  assert.equal(secondInteraction.replies.length, 2);
}

async function runTests() {
  testModelMigrationAndValidation();
  testReplyAppendAndErrors();
  testCharacterMomentReply();
  testCharacterReplyUpdatesAndRecovery();
  await testStorePersistenceAndQueue();
  await testCharacterMomentPersistence();
  console.log("Moments reply tests passed.");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
