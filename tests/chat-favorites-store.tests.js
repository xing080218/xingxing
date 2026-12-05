"use strict";

const assert = require("node:assert/strict");
const store = require("../js/chat-favorites-store.js");

function createMemoryStorage(initial = {}) {
  const records = new Map(Object.entries(initial));
  let saveCount = 0;
  return {
    records,
    get saveCount() {
      return saveCount;
    },
    async getAppData(appId) {
      return records.get(appId) || null;
    },
    async saveAppData(appId, data) {
      saveCount += 1;
      const record = {
        appId,
        data: JSON.parse(JSON.stringify(data)),
        updatedAt: Date.now(),
      };
      records.set(appId, record);
      return record;
    },
  };
}

function favorite(overrides = {}) {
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

async function run() {
  const memoryStorage = createMemoryStorage();
  store.configure({ storage: memoryStorage });

  const originalCustomEvent = globalThis.CustomEvent;
  const originalDispatchEvent = globalThis.dispatchEvent;
  const events = [];

  class TestCustomEvent {
    constructor(type, options = {}) {
      this.type = type;
      this.detail = options.detail;
    }
  }

  globalThis.CustomEvent = TestCustomEvent;
  globalThis.dispatchEvent = (event) => {
    events.push(event);
    return true;
  };

  try {
    const first = await store.add(favorite());
    assert.equal(first.added, true);
    assert.equal(memoryStorage.saveCount, 1);
    assert.equal(events.length, 1);
    assert.equal(events[0].type, "pocketlab:favorites-changed");
    assert.equal(events[0].detail.action, "added");
    assert.equal(events[0].detail.record.id, "favorite-1");

    const duplicate = await store.add(
      favorite({
        id: "favorite-duplicate",
        content: "Different content, same target",
      }),
    );
    assert.equal(duplicate.duplicate, true);
    assert.equal(memoryStorage.saveCount, 1);
    assert.equal(events.length, 1);

    const missingRemoval = await store.remove("not-found");
    assert.equal(missingRemoval.removed, false);
    assert.equal(memoryStorage.saveCount, 1);
    assert.equal(events.length, 1);

    const removed = await store.remove("favorite-1");
    assert.equal(removed.removed, true);
    assert.equal(memoryStorage.saveCount, 2);
    assert.equal(events.length, 2);
    assert.equal(events[1].detail.action, "removed");
    assert.equal(events[1].detail.record.id, "favorite-1");

    events.length = 0;
    await Promise.all([
      store.add(
        favorite({
          id: "favorite-a",
          messageId: "message-a",
          createdAt: 1000,
        }),
      ),
      store.add(
        favorite({
          id: "favorite-b",
          characterId: "character-2",
          messageId: "message-b",
          createdAt: 2000,
        }),
      ),
    ]);
    const persisted = await store.load();
    assert.deepEqual(
      persisted.records.map((item) => item.id),
      ["favorite-b", "favorite-a"],
    );
    assert.equal(memoryStorage.saveCount, 4);
    assert.equal(events.length, 2);

    events.length = 0;
    const removedCharacter = await store.removeCharacter("character-1");
    assert.equal(removedCharacter.removed, true);
    assert.equal(memoryStorage.saveCount, 5);
    assert.equal(events.length, 1);
    assert.equal(events[0].detail.action, "character-removed");
    assert.equal(events[0].detail.characterId, "character-1");
    assert.equal(events[0].detail.removedCount, 1);

    const missingCharacter = await store.removeCharacter("character-missing");
    assert.equal(missingCharacter.removed, false);
    assert.equal(memoryStorage.saveCount, 5);
    assert.equal(events.length, 1);
  } finally {
    globalThis.CustomEvent = originalCustomEvent;
    globalThis.dispatchEvent = originalDispatchEvent;
    store.resetForTests();
  }

  console.log("chat favorites store tests passed");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
