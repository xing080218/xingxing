"use strict";

const assert = require("node:assert/strict");
const model = require("../js/chat-favorites-model.js");

function record(overrides = {}) {
  return {
    id: "favorite-1",
    characterId: "character-1",
    characterName: "Character One",
    messageId: "message-1",
    bubbleIndex: 0,
    sender: "assistant",
    chatMode: "online",
    content: "Saved bubble",
    messageCreatedAt: 1000,
    createdAt: 2000,
    ...overrides,
  };
}

const normalizedUser = model.normalizeRecord(
  record({
    sender: "user",
    bubbleIndex: 4,
    chatMode: "offline",
  }),
);
assert.equal(normalizedUser.bubbleIndex, null);
assert.equal(normalizedUser.chatMode, "offline");

const normalizedOfflineAssistant = model.normalizeRecord(
  record({
    chatMode: "offline",
  }),
);
assert.equal(normalizedOfflineAssistant.bubbleIndex, null);

const normalizedOnlineAssistant = model.normalizeRecord(record());
assert.equal(normalizedOnlineAssistant.bubbleIndex, 0);

const missingName = model.normalizeRecord(
  record({
    characterName: "",
  }),
);
assert.equal(missingName.characterName, "未命名角色");

const trimmed = model.normalizeRecord(
  record({
    id: "  favorite-trimmed  ",
    content: `  ${"x".repeat(model.MAX_CONTENT_LENGTH + 10)}  `,
  }),
);
assert.equal(trimmed.id, "favorite-trimmed");
assert.equal(Array.from(trimmed.content).length, model.MAX_CONTENT_LENGTH);

assert.equal(model.normalizeRecord(record({ content: "   " })), null);
assert.equal(model.normalizeRecord(record({ sender: "system" })), null);
assert.equal(model.normalizeRecord(null), null);

const firstWhole = model.addRecord({}, record());
assert.equal(firstWhole.added, true);
assert.equal(firstWhole.data.records.length, 1);

const duplicateWhole = model.addRecord(
  firstWhole.data,
  record({
    id: "different-id",
    content: "Same message and whole bubble",
  }),
);
assert.equal(duplicateWhole.added, false);
assert.equal(duplicateWhole.duplicate, true);
assert.equal(duplicateWhole.record.id, "favorite-1");
assert.equal(duplicateWhole.data.records.length, 1);

const secondBubble = model.addRecord(
  firstWhole.data,
  record({
    id: "favorite-2",
    bubbleIndex: 1,
    content: "Second bubble",
    createdAt: 3000,
  }),
);
assert.equal(secondBubble.added, true);
assert.equal(secondBubble.data.records.length, 2);
assert.equal(secondBubble.data.records[0].id, "favorite-2");

const removed = model.removeRecord(secondBubble.data, "favorite-2");
assert.equal(removed.removed, true);
assert.equal(removed.data.records.length, 1);

const missingRemoval = model.removeRecord(removed.data, "not-found");
assert.equal(missingRemoval.removed, false);
assert.equal(missingRemoval.data.records.length, 1);

const grouped = model.groupByCharacter(
  {
    records: [
      record({
        id: "favorite-a",
        characterId: "character-a",
        characterName: "Stored A",
        createdAt: 1000,
      }),
      record({
        id: "favorite-b",
        characterId: "character-b",
        characterName: "Stored B",
        messageId: "message-2",
        createdAt: 2000,
      }),
      record({
        id: "favorite-c",
        characterId: "character-a",
        characterName: "Stored A",
        messageId: "message-3",
        createdAt: 3000,
      }),
    ],
  },
  (characterId, fallbackName) =>
    characterId === "character-b" ? "Current B" : fallbackName,
);

assert.equal(grouped.length, 2);
assert.equal(grouped[0].characterId, "character-a");
assert.equal(grouped[0].characterName, "Stored A");
assert.equal(grouped[1].characterId, "character-b");
assert.equal(grouped[1].characterName, "Current B");
assert.deepEqual(
  grouped[0].records.map((item) => item.id),
  ["favorite-c", "favorite-a"],
);

const fallbackGroup = model.groupByCharacter({
  records: [
    record({
      characterId: "character-missing",
      characterName: "",
    }),
  ],
});
assert.equal(fallbackGroup[0].characterName, "未命名角色");

const deduplicated = model.normalizeData({
  records: [
    record({ id: "favorite-1" }),
    record({ id: "favorite-2", messageId: "message-2" }),
    record({ id: "favorite-1" }),
    record({ id: "favorite-3", messageId: "message-3" }),
  ],
});
assert.equal(deduplicated.records.length, 3);

console.log("chat favorites model tests passed");
