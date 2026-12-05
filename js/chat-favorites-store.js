"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabChatFavoritesStore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const APP_DATA_ID = "chat-favorites.v1";
  const model =
    root.PocketLabChatFavoritesModel ||
    (typeof require === "function"
      ? require("./chat-favorites-model.js")
      : null);
  let storage = root.PocketLabStorage || null;
  let operationQueue = Promise.resolve();

  function requireStorage() {
    if (
      !storage ||
      typeof storage.getAppData !== "function" ||
      typeof storage.saveAppData !== "function"
    ) {
      throw new Error("收藏功能需要的本机存储还没有准备好。");
    }
    return storage;
  }

  function enqueue(task) {
    const operation = operationQueue.then(task, task);
    operationQueue = operation.catch(() => undefined);
    return operation;
  }

  function dispatchChange(detail) {
    if (
      !root ||
      typeof root.dispatchEvent !== "function" ||
      typeof root.CustomEvent !== "function"
    ) {
      return;
    }
    root.dispatchEvent(
      new root.CustomEvent("pocketlab:favorites-changed", {
        detail,
      }),
    );
  }

  async function load() {
    const record = await requireStorage().getAppData(APP_DATA_ID);
    return model.normalizeData(record?.data);
  }

  async function save(value) {
    const data = model.normalizeData(value);
    await requireStorage().saveAppData(APP_DATA_ID, data);
    return data;
  }

  function add(input) {
    return enqueue(async () => {
      const current = await load();
      const result = model.addRecord(current, input);
      if (result.added) {
        await save(result.data);
        dispatchChange({
          action: "added",
          record: result.record,
        });
      }
      return result;
    });
  }

  function remove(recordId) {
    return enqueue(async () => {
      const current = await load();
      const removedRecord =
        current.records.find((record) => record.id === recordId) || null;
      const result = model.removeRecord(current, recordId);
      if (result.removed) {
        await save(result.data);
        dispatchChange({
          action: "removed",
          record: removedRecord,
        });
      }
      return result;
    });
  }

  function removeCharacter(characterId) {
    return enqueue(async () => {
      const current = await load();
      const records = current.records.filter(
        (record) => record.characterId !== characterId,
      );
      const removed = records.length !== current.records.length;
      const data = {
        version: model.STORAGE_VERSION,
        records,
      };
      if (removed) {
        await save(data);
        dispatchChange({
          action: "character-removed",
          characterId,
          removedCount: current.records.length - records.length,
        });
      }
      return { data, removed };
    });
  }

  function configure(options = {}) {
    if (options.storage) storage = options.storage;
    operationQueue = Promise.resolve();
    return api;
  }

  function resetForTests() {
    storage = root.PocketLabStorage || null;
    operationQueue = Promise.resolve();
  }

  const api = {
    APP_DATA_ID,
    configure,
    resetForTests,
    load,
    list: load,
    save,
    add,
    remove,
    removeCharacter,
  };

  return api;
});
