"use strict";

(() => {
  const memoryModel = window.PocketLabMemoryModel;
  if (!memoryModel) {
    throw new Error("记忆数据模块未加载，无法初始化本机存储。");
  }
  const DB_NAME = String(window.POCKET_LAB_DB_NAME || "pocket-lab");
  const DB_VERSION = 6;
  const STORES = Object.freeze({
    characters: "characters",
    groupChats: "groupChats",
    messages: "messages",
    memories: "memories",
    memoryCounters: "memoryCounters",
    worldBooks: "worldBooks",
    appData: "appData",
    images: "images",
    meta: "meta",
  });
  const USER_DATA_STORES = Object.freeze([
    STORES.characters,
    STORES.groupChats,
    STORES.messages,
    STORES.memories,
    STORES.memoryCounters,
    STORES.worldBooks,
    STORES.appData,
    STORES.images,
  ]);
  const PRIMARY_CHARACTER_ID = "primary-character";
  const MIGRATION_META_KEY = "legacy-local-storage-migration";
  const CHARACTER_LIST_INITIALIZED_META_KEY =
    "character-list-initialized";
  const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  const MAX_TOTAL_IMAGE_BYTES = 100 * 1024 * 1024;
  const MEMORY_TYPES = memoryModel.MEMORY_TYPES;
  const MEMORY_STATUSES = memoryModel.MEMORY_STATUSES;
  const normalizeMemoryChatMode = memoryModel.normalizeMemoryChatMode;
  const normalizeMemoryRecord = memoryModel.normalizeMemoryRecord;
  const normalizeMemoryCounter = memoryModel.normalizeMemoryCounter;
  const emptyMemoryCounter = memoryModel.emptyMemoryCounter;
  const memoryCounterId = memoryModel.memoryCounterId;

  let databasePromise = null;

  function createId(prefix = "id") {
    const suffix =
      window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    return `${prefix}-${suffix}`;
  }

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB 请求失败。"));
    });
  }

  function transactionToPromise(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error || new Error("IndexedDB 事务失败。"));
      transaction.onabort = () =>
        reject(transaction.error || new Error("IndexedDB 事务已中止。"));
    });
  }

  async function runWriteTransaction(storeNames, work) {
    const database = await open();
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    const transaction = database.transaction(names, "readwrite");
    const completion = transactionToPromise(transaction);

    try {
      work(transaction);
      await completion;
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // The transaction may already have completed or aborted.
      }
      await completion.catch(() => undefined);
      throw error;
    }
  }

  function cleanMemoryId(value) {
    return memoryModel.normalizeStableId(value);
  }

  function cleanMemoryChatMode(value, fallback = "online") {
    const normalizedFallback =
      normalizeMemoryChatMode(fallback) || "online";
    const normalized = normalizeMemoryChatMode(value);
    if (normalized) return normalized;
    const hasValue =
      value !== undefined &&
      value !== null &&
      String(value).trim() !== "";
    if (hasValue) {
      throw new Error("聊天模式只能是线上聊天或线下聊天。");
    }
    return normalizedFallback;
  }

  function ensureMessageIndexes(store) {
    if (!store.indexNames.contains("by-order")) {
      store.createIndex("by-order", "order", { unique: false });
    }
    if (!store.indexNames.contains("by-turn")) {
      store.createIndex("by-turn", "turnId", { unique: false });
    }
    if (!store.indexNames.contains("by-character")) {
      store.createIndex("by-character", "characterId", { unique: false });
    }
  }

  function ensureMemoryIndexes(store) {
    if (!store.indexNames.contains("by-role")) {
      store.createIndex("by-role", "roleId", { unique: false });
    }
    if (!store.indexNames.contains("by-role-mode")) {
      store.createIndex(
        "by-role-mode",
        ["roleId", "chatMode"],
        { unique: false },
      );
    }
  }

  function createStores(database, transaction, oldVersion) {
    const numericOldVersion = Number(oldVersion) || 0;
    if (!database.objectStoreNames.contains(STORES.characters)) {
      database.createObjectStore(STORES.characters, { keyPath: "id" });
    }
    if (!database.objectStoreNames.contains(STORES.groupChats)) {
      database.createObjectStore(STORES.groupChats, { keyPath: "id" });
    }
    let messageStore;
    if (!database.objectStoreNames.contains(STORES.messages)) {
      messageStore = database.createObjectStore(STORES.messages, { keyPath: "id" });
      ensureMessageIndexes(messageStore);
    } else if (transaction) {
      messageStore = transaction.objectStore(STORES.messages);
      ensureMessageIndexes(messageStore);
    }
    let memoryStore;
    if (!database.objectStoreNames.contains(STORES.memories)) {
      memoryStore = database.createObjectStore(STORES.memories, {
        keyPath: "id",
      });
      ensureMemoryIndexes(memoryStore);
    } else if (transaction) {
      memoryStore = transaction.objectStore(STORES.memories);
      ensureMemoryIndexes(memoryStore);
    }
    let memoryCounterStore = null;
    let memoryCounterStoreReady = false;
    const pendingCounterWrites = [];
    const putMemoryCounter = (counter) => {
      const normalized = normalizeMemoryCounter(counter);
      if (!normalized) return;
      if (memoryCounterStoreReady) {
        memoryCounterStore.put(normalized);
      } else {
        pendingCounterWrites.push(normalized);
      }
    };
    const finishMemoryCounterMigration = () => {
      memoryCounterStoreReady = true;
      pendingCounterWrites.splice(0).forEach((counter) => {
        memoryCounterStore.put(counter);
      });
    };
    if (!database.objectStoreNames.contains(STORES.memoryCounters)) {
      memoryCounterStore = database.createObjectStore(STORES.memoryCounters, {
        keyPath: "id",
      });
      finishMemoryCounterMigration();
    } else if (transaction) {
      const existingCounterStore = transaction.objectStore(
        STORES.memoryCounters,
      );
      if (
        numericOldVersion < 6 &&
        existingCounterStore.keyPath !== "id"
      ) {
        const legacyCounters = [];
        const cursorRequest = existingCounterStore.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (cursor) {
            legacyCounters.push(cursor.value);
            cursor.continue();
            return;
          }
          database.deleteObjectStore(STORES.memoryCounters);
          memoryCounterStore = database.createObjectStore(
            STORES.memoryCounters,
            { keyPath: "id" },
          );
          legacyCounters.forEach(putMemoryCounter);
          finishMemoryCounterMigration();
        };
      } else {
        memoryCounterStore = existingCounterStore;
        finishMemoryCounterMigration();
      }
    }
    if (!database.objectStoreNames.contains(STORES.worldBooks)) {
      database.createObjectStore(STORES.worldBooks, { keyPath: "id" });
    }
    if (!database.objectStoreNames.contains(STORES.appData)) {
      database.createObjectStore(STORES.appData, { keyPath: "appId" });
    }
    if (!database.objectStoreNames.contains(STORES.images)) {
      database.createObjectStore(STORES.images, { keyPath: "id" });
    }
    if (!database.objectStoreNames.contains(STORES.meta)) {
      database.createObjectStore(STORES.meta, { keyPath: "key" });
    }

    if (messageStore && numericOldVersion < 2) {
      messageStore.openCursor().onsuccess = (event) => {
        const cursor = event.target.result;
        if (!cursor) return;
        const record = cursor.value;
        if (!record.characterId) {
          cursor.update({
            ...record,
            characterId: PRIMARY_CHARACTER_ID,
          });
        }
        cursor.continue();
      };
    }

    if (messageStore && transaction && numericOldVersion < 6) {
      messageStore.openCursor().onsuccess = (event) => {
        const cursor = event.target.result;
        if (!cursor) return;
        const record = cursor.value;
        const chatMode =
          normalizeMemoryChatMode(record.chatMode) || "online";
        if (record.chatMode !== chatMode) {
          cursor.update({ ...record, chatMode });
        }
        cursor.continue();
      };
    }

    if (memoryStore && transaction && numericOldVersion < 6) {
      const migratedCounts = new Map();
      const cursorRequest = memoryStore.openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) {
          if (numericOldVersion < 5) {
            migratedCounts.forEach(putMemoryCounter);
          }
          return;
        }
        const normalized = normalizeMemoryRecord(cursor.value);
        if (normalized) {
          cursor.update(normalized);
          if (numericOldVersion < 5) {
            const counterKey = memoryCounterId(
              normalized.roleId,
              normalized.chatMode,
            );
            const counter =
              migratedCounts.get(counterKey) ||
              emptyMemoryCounter(
                normalized.roleId,
                normalized.chatMode,
              );
            if (normalized.type === "short") {
              counter.shortMemoryCount += 1;
            } else if (normalized.type === "long") {
              counter.longMemoryCount += 1;
            }
            migratedCounts.set(counterKey, counter);
          }
        }
        cursor.continue();
      };
    }
  }

  function open() {
    if (databasePromise) return databasePromise;

    databasePromise = new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("当前浏览器不支持 IndexedDB，无法安全保存本机数据。"));
        return;
      }

      let request;
      try {
        request = window.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        reject(error);
        return;
      }

      request.onupgradeneeded = (event) =>
        createStores(request.result, request.transaction, event.oldVersion);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = null;
        };
        resolve(database);
      };
      request.onerror = () =>
        reject(request.error || new Error("无法打开本机 IndexedDB 数据库。"));
      request.onblocked = () =>
        reject(new Error("本机数据库被其他旧页面占用，请关闭旧页面后刷新重试。"));
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });

    return databasePromise;
  }

  async function readAll(storeName) {
    const database = await open();
    const transaction = database.transaction(storeName, "readonly");
    return requestToPromise(transaction.objectStore(storeName).getAll());
  }

  async function readOne(storeName, key) {
    const database = await open();
    const transaction = database.transaction(storeName, "readonly");
    return requestToPromise(transaction.objectStore(storeName).get(key));
  }

  async function putOne(storeName, value) {
    await runWriteTransaction(storeName, (transaction) => {
      transaction.objectStore(storeName).put(value);
    });
    return value;
  }

  async function deleteOne(storeName, key) {
    await runWriteTransaction(storeName, (transaction) => {
      transaction.objectStore(storeName).delete(key);
    });
  }

  function makeImageRecord(blob, source = {}) {
    if (!(blob instanceof Blob) || !String(blob.type || "").startsWith("image/")) {
      throw new Error("只能保存图片 Blob。");
    }
    if (!blob.size) {
      throw new Error("不能保存空图片。");
    }
    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error("单张图片超过 25 MB，无法保存。");
    }
    const now = Date.now();
    return {
      id: String(source.id || createId("image")),
      blob,
      mimeType: String(source.mimeType || blob.type || "image/jpeg"),
      size: blob.size,
      createdAt: Number(source.createdAt) || now,
      updatedAt: Number(source.updatedAt) || now,
    };
  }

  async function saveImage(blob, source = {}) {
    const record = makeImageRecord(blob, source);
    return putOne(STORES.images, record);
  }

  async function getImage(imageId) {
    if (!imageId) return null;
    return readOne(STORES.images, imageId);
  }

  async function getImageBlob(imageId) {
    const record = await getImage(imageId);
    return record && record.blob instanceof Blob ? record.blob : null;
  }

  async function deleteImage(imageId) {
    if (!imageId) return;
    await deleteOne(STORES.images, imageId);
  }

  function valueReferencesImage(value, imageId, depth = 0) {
    if (depth > 8 || value === null || value === undefined) return false;
    if (typeof value === "string") return value === imageId;
    if (Array.isArray(value)) {
      return value.some((item) => valueReferencesImage(item, imageId, depth + 1));
    }
    if (typeof value !== "object" || value instanceof Blob) return false;
    return Object.values(value).some((item) =>
      valueReferencesImage(item, imageId, depth + 1),
    );
  }

  async function deleteImageIfUnused(imageId) {
    const id = typeof imageId === "string" ? imageId.trim() : "";
    if (!id) return false;

    const [characters, appDataRecords] = await Promise.all([
      readAll(STORES.characters),
      readAll(STORES.appData),
    ]);
    const usedByCharacter = characters.some(
      (character) =>
        character.avatarId === id || character.chatBackgroundImageId === id,
    );
    const usedByApp = appDataRecords.some((record) =>
      valueReferencesImage(record.data, id),
    );
    if (usedByCharacter || usedByApp) return false;

    await deleteImage(id);
    return true;
  }

  async function getCharacter(characterId = PRIMARY_CHARACTER_ID) {
    return readOne(STORES.characters, characterId);
  }

  async function listCharacters() {
    const characters = await readAll(STORES.characters);
    return characters.sort((left, right) => {
      if (left.id === PRIMARY_CHARACTER_ID) return -1;
      if (right.id === PRIMARY_CHARACTER_ID) return 1;
      return (
        Number(left.createdAt || 0) - Number(right.createdAt || 0) ||
        String(left.name || "").localeCompare(String(right.name || ""), "zh-CN")
      );
    });
  }

  function normalizeGroupMemberIds(value) {
    if (!Array.isArray(value)) return [];
    const ids = [];
    const seen = new Set();
    value.forEach((entry) => {
      if (typeof entry !== "string") return;
      const id = entry.trim();
      if (!id || id.length > 200 || seen.has(id)) return;
      seen.add(id);
      ids.push(id);
    });
    return ids;
  }

  function normalizeGroupChatRecord(value) {
    const model = window.PocketLabGroupChatModel;
    if (model && typeof model.normalizeGroupChat === "function") {
      return model.normalizeGroupChat(value);
    }

    const source = value && typeof value === "object" ? value : {};
    const now = Date.now();
    return {
      id: typeof source.id === "string" ? source.id.trim() : "",
      name:
        typeof source.name === "string"
          ? source.name.trim().slice(0, 40)
          : "",
      announcement:
        typeof source.announcement === "string"
          ? source.announcement.trim().slice(0, 4000)
          : "",
      backgroundSetting:
        typeof source.backgroundSetting === "string"
          ? source.backgroundSetting.trim().slice(0, 4000)
          : "",
      memberCharacterIds: normalizeGroupMemberIds(source.memberCharacterIds),
      createdAt: Number.isFinite(Number(source.createdAt))
        ? Number(source.createdAt)
        : now,
      updatedAt: Number.isFinite(Number(source.updatedAt))
        ? Number(source.updatedAt)
        : now,
    };
  }

  function validateGroupChatRecord(value) {
    const model = window.PocketLabGroupChatModel;
    const validation =
      model && typeof model.validateGroupChat === "function"
        ? model.validateGroupChat(value)
        : {
            ok: Boolean(normalizeGroupChatRecord(value).name),
            errors: {},
            value: normalizeGroupChatRecord(value),
          };
    if (!validation.ok) {
      const firstError =
        Object.values(validation.errors || {}).find(Boolean) ||
        "群聊资料不完整。";
      throw new Error(firstError);
    }
    return normalizeGroupChatRecord(validation.value);
  }

  async function getGroupChat(groupChatId) {
    if (!groupChatId) return null;
    return readOne(STORES.groupChats, String(groupChatId).trim());
  }

  async function listGroupChats() {
    const records = await readAll(STORES.groupChats);
    const normalized = records.map((record) => normalizeGroupChatRecord(record));
    const model = window.PocketLabGroupChatModel;
    return model && typeof model.sortGroupChats === "function"
      ? model.sortGroupChats(normalized)
      : normalized;
  }

  async function saveGroupChat(record) {
    const validation = validateGroupChatRecord(record);
    const id = requireStableId(validation.id || record?.id, "群聊");
    if (validation.memberCharacterIds.length) {
      const characterIds = new Set(
        (await listCharacters()).map((character) => character.id),
      );
      validation.memberCharacterIds.forEach((characterId) => {
        if (!characterIds.has(characterId)) {
          throw new Error(
            "群聊成员引用了不存在的角色，未保存群聊资料。请刷新页面后重新选择成员。",
          );
        }
      });
    }
    const saved = {
      ...validation,
      id,
      createdAt: Number(validation.createdAt) || Date.now(),
      updatedAt: Date.now(),
    };
    await putOne(STORES.groupChats, saved);
    return saved;
  }

  function normalizeWorldBookRecord(value) {
    const model = window.PocketLabWorldBookModel;
    if (model && typeof model.normalizeWorldBook === "function") {
      return model.normalizeWorldBook(value);
    }

    const source = value && typeof value === "object" ? value : {};
    const now = Date.now();
    return {
      id: typeof source.id === "string" ? source.id.trim() : "",
      name: typeof source.name === "string" ? source.name.trim().slice(0, 80) : "",
      category:
        typeof source.category === "string" && source.category.trim()
          ? source.category.trim().slice(0, 40)
          : "未分类",
      content:
        typeof source.content === "string"
          ? source.content.trim()
          : "",
      createdAt: Number.isFinite(Number(source.createdAt))
        ? Number(source.createdAt)
        : now,
      updatedAt: Number.isFinite(Number(source.updatedAt))
        ? Number(source.updatedAt)
        : now,
    };
  }

  function validateWorldBookRecord(value, label = "世界书") {
    const model = window.PocketLabWorldBookModel;
    const validation =
      model && typeof model.validateWorldBook === "function"
        ? model.validateWorldBook(value)
        : { ok: Boolean(normalizeWorldBookRecord(value).name && normalizeWorldBookRecord(value).content) };
    if (!validation.ok) {
      const firstError =
        Object.values(validation.errors || {}).find(Boolean) ||
        `${label}内容不完整。`;
      throw new Error(firstError);
    }
    return normalizeWorldBookRecord(value);
  }

  async function getWorldBook(worldBookId) {
    if (!worldBookId) return null;
    return readOne(STORES.worldBooks, String(worldBookId).trim());
  }

  async function listWorldBooks() {
    const records = await readAll(STORES.worldBooks);
    const normalized = records.map((record) => normalizeWorldBookRecord(record));
    const model = window.PocketLabWorldBookModel;
    return model && typeof model.sortWorldBooks === "function"
      ? model.sortWorldBooks(normalized)
      : normalized;
  }

  async function saveWorldBook(record) {
    const validation = validateWorldBookRecord(record);
    const id = requireStableId(validation.id || record?.id, "世界书");
    const saved = {
      ...validation,
      id,
      updatedAt: Date.now(),
      createdAt: Number(validation.createdAt) || Date.now(),
    };
    await putOne(STORES.worldBooks, saved);
    return saved;
  }

  async function listCharactersUsingWorldBook(worldBookId) {
    const id = typeof worldBookId === "string" ? worldBookId.trim() : "";
    if (!id) return [];
    return (await listCharacters()).filter(
      (character) => String(character.worldBookId || "").trim() === id,
    );
  }

  async function deleteWorldBook(worldBookId) {
    const id = requireStableId(worldBookId, "世界书");
    const users = await listCharactersUsingWorldBook(id);
    if (users.length) {
      const names = users
        .map((character) => String(character.name || "未命名角色"))
        .join("、");
      throw new Error(`世界书仍绑定角色：${names}。请先在角色编辑中解除绑定。`);
    }
    await deleteOne(STORES.worldBooks, id);
    return true;
  }

  function persistentCharacterRecord(
    source,
    id,
    avatarId,
    chatBackgroundImageId,
    updatedAt,
  ) {
    const record = { ...source };
    [
      "avatarUrl",
      "avatar",
      "avatarData",
      "dataUrl",
      "chatBackgroundUrl",
      "chatBackgroundData",
    ].forEach((key) => {
      delete record[key];
    });
    return {
      ...record,
      id,
      avatarId,
      chatBackgroundImageId,
      worldBookId:
        typeof source.worldBookId === "string" &&
        source.worldBookId.trim().length <= 200
          ? source.worldBookId.trim()
          : "",
      selfProfileId:
        typeof source.selfProfileId === "string" &&
        source.selfProfileId.trim().length <= 200
          ? source.selfProfileId.trim()
          : "",
      updatedAt,
    };
  }

  async function saveCharacter(
    record,
    avatarBlob = null,
    chatBackgroundBlob = null,
  ) {
    const source = record && typeof record === "object" ? record : {};
    const avatarImageRecord = avatarBlob ? makeImageRecord(avatarBlob) : null;
    const chatBackgroundImageRecord = chatBackgroundBlob
      ? makeImageRecord(chatBackgroundBlob)
      : null;
    const id = requireStableId(source.id || PRIMARY_CHARACTER_ID, "角色");
    const avatarId = avatarImageRecord
      ? avatarImageRecord.id
      : typeof source.avatarId === "string"
        ? source.avatarId.trim()
        : "";
    const chatBackgroundImageId = chatBackgroundImageRecord
      ? chatBackgroundImageRecord.id
      : typeof source.chatBackgroundImageId === "string"
        ? source.chatBackgroundImageId.trim()
        : "";
    const worldBookId =
      typeof source.worldBookId === "string" ? source.worldBookId.trim() : "";
    const saved = persistentCharacterRecord(
      source,
      id,
      avatarId,
      chatBackgroundImageId,
      Date.now(),
    );

    if (avatarId && !avatarImageRecord) {
      const existingImage = await getImage(avatarId);
      if (!existingImage) {
        throw new Error("角色头像引用不存在，未保存角色资料。");
      }
    }
    if (chatBackgroundImageId && !chatBackgroundImageRecord) {
      const existingImage = await getImage(chatBackgroundImageId);
      if (!existingImage) {
        throw new Error("角色聊天背景引用不存在，未保存角色资料。");
      }
    }
    if (worldBookId) {
      const existingWorldBook = await getWorldBook(worldBookId);
      if (!existingWorldBook) {
        throw new Error("角色绑定的世界书不存在，未保存角色资料。");
      }
    }

    await runWriteTransaction(
      [STORES.characters, STORES.images],
      (transaction) => {
        if (avatarImageRecord) {
          transaction.objectStore(STORES.images).put(avatarImageRecord);
        }
        if (chatBackgroundImageRecord) {
          transaction.objectStore(STORES.images).put(chatBackgroundImageRecord);
        }
        transaction.objectStore(STORES.characters).put(saved);
      },
    );
    return saved;
  }

  async function deleteCharacter(characterId) {
    const id = requireStableId(characterId, "角色");
    const deletionModel = window.PocketLabCharacterDeletionModel;
    if (!deletionModel) {
      throw new Error("角色删除组件没有完成加载，请刷新页面后重试。");
    }

    const character = await getCharacter(id);
    if (!character) {
      throw new Error(
        "要删除的角色已经不存在。请关闭编辑器并刷新角色列表。",
      );
    }

    await runWriteTransaction(
      [
        STORES.characters,
        STORES.messages,
        STORES.memories,
        STORES.memoryCounters,
        STORES.groupChats,
        STORES.appData,
      ],
      (transaction) => {
        transaction.objectStore(STORES.characters).delete(id);

        const messageStore = transaction.objectStore(STORES.messages);
        const messageCursorRequest = messageStore
          .index("by-character")
          .openKeyCursor(IDBKeyRange.only(id));
        messageCursorRequest.onsuccess = () => {
          const cursor = messageCursorRequest.result;
          if (!cursor) return;
          messageStore.delete(cursor.primaryKey);
          cursor.continue();
        };

        const memoryStore = transaction.objectStore(STORES.memories);
        const memoryCursorRequest = memoryStore
          .index("by-role")
          .openKeyCursor(IDBKeyRange.only(id));
        memoryCursorRequest.onsuccess = () => {
          const cursor = memoryCursorRequest.result;
          if (!cursor) return;
          memoryStore.delete(cursor.primaryKey);
          cursor.continue();
        };
        const memoryCounterStore = transaction.objectStore(
          STORES.memoryCounters,
        );
        memoryModel.CHAT_MODES.forEach((chatMode) => {
          memoryCounterStore.delete(memoryCounterId(id, chatMode));
        });

        const groupChatStore = transaction.objectStore(STORES.groupChats);
        const groupChatCursorRequest = groupChatStore.openCursor();
        groupChatCursorRequest.onsuccess = () => {
          const cursor = groupChatCursorRequest.result;
          if (!cursor) return;
          const [nextRecord] =
            deletionModel.removeCharacterFromGroupChats(
              [cursor.value],
              id,
            );
          if (nextRecord !== cursor.value) {
            cursor.update(nextRecord);
          }
          cursor.continue();
        };

        const appDataStore = transaction.objectStore(STORES.appData);
        const smsRequest = appDataStore.get(
          deletionModel.SMS_APP_DATA_ID,
        );
        smsRequest.onsuccess = () => {
          const record = smsRequest.result;
          if (!record) return;
          const nextData =
            deletionModel.removeCharacterFromSmsData(record.data, id);
          if (nextData === record.data) return;
          appDataStore.put({
            ...record,
            data: nextData,
            updatedAt: Date.now(),
          });
        };

        const momentsRequest = appDataStore.get(
          deletionModel.MOMENTS_APP_DATA_ID,
        );
        momentsRequest.onsuccess = () => {
          const record = momentsRequest.result;
          if (!record) return;
          const nextData =
            deletionModel.removeCharacterFromMomentData(record.data, id);
          if (nextData === record.data) return;
          appDataStore.put({
            ...record,
            data: nextData,
            updatedAt: Date.now(),
          });
        };

        const favoritesRequest = appDataStore.get(
          deletionModel.FAVORITES_APP_DATA_ID,
        );
        favoritesRequest.onsuccess = () => {
          const record = favoritesRequest.result;
          if (!record) return;
          const nextData =
            deletionModel.removeCharacterFromFavoriteData(record.data, id);
          if (nextData === record.data) return;
          appDataStore.put({
            ...record,
            data: nextData,
            updatedAt: Date.now(),
          });
        };
      },
    );

    const imageIds = [
      character.avatarId,
      character.chatBackgroundImageId,
    ].filter(
      (imageId, index, records) =>
        typeof imageId === "string" &&
        imageId.trim() &&
        records.indexOf(imageId) === index,
    );
    const imageCleanupErrors = [];
    for (const imageId of imageIds) {
      try {
        await deleteImageIfUnused(imageId);
      } catch (error) {
        imageCleanupErrors.push({
          imageId,
          error,
        });
      }
    }

    return {
      character,
      imageCleanupErrors,
    };
  }

  function normalizeMessageOrder(messages) {
    return messages.map((message, index) => ({
      ...message,
      order: index,
      updatedAt: Date.now(),
    }));
  }

  async function saveMessages(messages) {
    const records = normalizeMessageOrder(Array.isArray(messages) ? messages : []).map(
      (message) => ({
        ...message,
        characterId: message.characterId || PRIMARY_CHARACTER_ID,
      }),
    );
    const ids = new Set();
    records.forEach((message) => {
      const id = requireStableId(message.id, "聊天记录");
      if (ids.has(id)) throw new Error(`聊天记录编号重复：${id}`);
      if (message.role !== "user" && message.role !== "assistant") {
        throw new Error(`聊天记录 ${id} 的角色无效。`);
      }
      if (typeof message.content !== "string" || !message.content.trim()) {
        throw new Error(`聊天记录 ${id} 的内容为空或格式不正确。`);
      }
      ids.add(id);
    });
    await runWriteTransaction(STORES.messages, (transaction) => {
      const store = transaction.objectStore(STORES.messages);
      store.clear();
      records.forEach((message) => store.put(message));
    });
    return records;
  }

  async function saveMessagesForCharacter(characterId, messages) {
    const safeCharacterId = requireStableId(characterId, "角色");
    const records = normalizeMessageOrder(Array.isArray(messages) ? messages : []).map(
      (message) => ({
        ...message,
        characterId: safeCharacterId,
      }),
    );
    const ids = new Set();
    records.forEach((message) => {
      const id = requireStableId(message.id, "聊天记录");
      if (ids.has(id)) throw new Error(`聊天记录编号重复：${id}`);
      if (message.role !== "user" && message.role !== "assistant") {
        throw new Error(`聊天记录 ${id} 的角色无效。`);
      }
      if (typeof message.content !== "string" || !message.content.trim()) {
        throw new Error(`聊天记录 ${id} 的内容为空或格式不正确。`);
      }
      ids.add(id);
    });

    await runWriteTransaction(STORES.messages, (transaction) => {
      const store = transaction.objectStore(STORES.messages);
      const index = store.index("by-character");
      const cursorRequest = index.openKeyCursor(
        IDBKeyRange.only(safeCharacterId),
      );
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
          return;
        }
        records.forEach((message) => store.put(message));
      };
    });
    return records;
  }

  async function getMessages(characterId = "") {
    const messages = characterId
      ? await (async () => {
          const database = await open();
          const transaction = database.transaction(STORES.messages, "readonly");
          return requestToPromise(
            transaction
              .objectStore(STORES.messages)
              .index("by-character")
              .getAll(characterId),
          );
        })()
      : await readAll(STORES.messages);
    return messages.sort((left, right) => {
      const orderDifference = Number(left.order || 0) - Number(right.order || 0);
      if (orderDifference) return orderDifference;
      return Number(left.createdAt || 0) - Number(right.createdAt || 0);
    });
  }

  function validateMemoryRecord(value) {
    return memoryModel.validateMemoryRecord(value, PRIMARY_CHARACTER_ID);
  }

  function validateMemoryCounterRecord(
    value,
    expectedRoleId = "",
    expectedChatMode = "",
  ) {
    const normalized = normalizeMemoryCounter(value, expectedRoleId);
    if (!normalized) {
      throw new Error("记忆计数器缺少角色编号。");
    }
    const expected = cleanMemoryId(expectedRoleId);
    if (expected && normalized.roleId !== expected) {
      throw new Error(`记忆计数器角色编号不一致：${normalized.roleId}`);
    }
    const expectedMode = normalizeMemoryChatMode(expectedChatMode);
    if (expectedMode && normalized.chatMode !== expectedMode) {
      throw new Error(
        `记忆计数器聊天模式不一致：${normalized.chatMode}`,
      );
    }
    if (normalized.id !== memoryCounterId(
      normalized.roleId,
      normalized.chatMode,
    )) {
      throw new Error("记忆计数器编号与角色或聊天模式不一致。");
    }
    if (normalized.validMessageCount !== normalized.validMessageIds.length) {
      throw new Error(
        `记忆计数器 ${normalized.roleId} 的有效消息数与编号列表不一致。`,
      );
    }
    return normalized;
  }

  async function getMemories(roleId = "", chatMode = "") {
    const expectedRoleId = cleanMemoryId(roleId);
    const hasChatMode =
      chatMode !== undefined &&
      chatMode !== null &&
      String(chatMode).trim() !== "";
    const expectedChatMode = hasChatMode
      ? cleanMemoryChatMode(chatMode)
      : "";
    let records;
    if (expectedRoleId && expectedChatMode) {
      const database = await open();
      const transaction = database.transaction(STORES.memories, "readonly");
      records = await requestToPromise(
        transaction
          .objectStore(STORES.memories)
          .index("by-role-mode")
          .getAll([expectedRoleId, expectedChatMode]),
      );
    } else if (expectedRoleId) {
      const database = await open();
      const transaction = database.transaction(STORES.memories, "readonly");
      records = await requestToPromise(
        transaction
          .objectStore(STORES.memories)
          .index("by-role")
          .getAll(expectedRoleId),
      );
    } else {
      records = await readAll(STORES.memories);
    }
    return records
      .map((record) => normalizeMemoryRecord(record, expectedRoleId))
      .filter(Boolean)
      .filter(
        (record) =>
          (!expectedRoleId || record.roleId === expectedRoleId) &&
          (!expectedChatMode || record.chatMode === expectedChatMode),
      )
      .sort((left, right) => {
        if (left.roleId !== right.roleId) {
          return left.roleId.localeCompare(right.roleId);
        }
        if (left.chatMode !== right.chatMode) {
          return left.chatMode === "online" ? -1 : 1;
        }
        return (
          Number(left.createTime || 0) - Number(right.createTime || 0) ||
          left.id.localeCompare(right.id)
        );
      });
  }

  async function getMemory(memoryId) {
    const id = cleanMemoryId(memoryId);
    if (!id) return null;
    return normalizeMemoryRecord(await readOne(STORES.memories, id));
  }

  async function saveMemories(memories) {
    const records = (Array.isArray(memories) ? memories : []).map(
      validateMemoryRecord,
    );
    const ids = new Set();
    records.forEach((memory) => {
      if (ids.has(memory.id)) {
        throw new Error(`记忆编号重复：${memory.id}`);
      }
      ids.add(memory.id);
    });
    await runWriteTransaction(STORES.memories, (transaction) => {
      const store = transaction.objectStore(STORES.memories);
      records.forEach((memory) => store.put(memory));
    });
    return records;
  }

  async function saveMemory(memory) {
    const [saved] = await saveMemories([memory]);
    return saved;
  }

  async function deleteMemory(memoryId) {
    const id = requireStableId(memoryId, "记忆");
    await deleteOne(STORES.memories, id);
    return true;
  }

  async function replaceMemoriesForRole(roleId, chatMode, memories) {
    if (Array.isArray(chatMode)) {
      memories = chatMode;
      chatMode = "online";
    }
    const expectedRoleId = requireStableId(roleId, "角色");
    const expectedChatMode = cleanMemoryChatMode(chatMode);
    const records = (Array.isArray(memories) ? memories : []).map(
      validateMemoryRecord,
    );
    const ids = new Set();
    records.forEach((memory) => {
      if (memory.roleId !== expectedRoleId) {
        throw new Error(`记忆 ${memory.id} 不属于角色 ${expectedRoleId}。`);
      }
      if (memory.chatMode !== expectedChatMode) {
        throw new Error(
          `记忆 ${memory.id} 不属于${expectedChatMode === "online" ? "线上" : "线下"}聊天。`,
        );
      }
      if (ids.has(memory.id)) {
        throw new Error(`记忆编号重复：${memory.id}`);
      }
      ids.add(memory.id);
    });
    await runWriteTransaction(STORES.memories, (transaction) => {
      const store = transaction.objectStore(STORES.memories);
      const cursorRequest = store
        .index("by-role-mode")
        .openKeyCursor(
          IDBKeyRange.only([expectedRoleId, expectedChatMode]),
        );
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
          return;
        }
        records.forEach((memory) => store.put(memory));
      };
    });
    return records;
  }

  async function deleteMemoriesForRole(roleId, chatMode = "online") {
    return replaceMemoriesForRole(roleId, chatMode, []);
  }

  async function getMemoryCounter(roleId, chatMode = "online") {
    const expectedRoleId = requireStableId(roleId, "角色");
    const expectedChatMode = cleanMemoryChatMode(chatMode);
    const record = await readOne(
      STORES.memoryCounters,
      memoryCounterId(expectedRoleId, expectedChatMode),
    );
    return record
      ? validateMemoryCounterRecord(
          record,
          expectedRoleId,
          expectedChatMode,
        )
      : emptyMemoryCounter(expectedRoleId, expectedChatMode);
  }

  async function saveMemoryCounter(counter) {
    const normalized = normalizeMemoryCounter(counter);
    if (!normalized) {
      throw new Error("记忆计数器缺少角色编号。");
    }
    const record = validateMemoryCounterRecord(
      normalized,
      normalized.roleId,
      normalized.chatMode,
    );
    await putOne(STORES.memoryCounters, record);
    return record;
  }

  async function listMemoryCounters() {
    return (await readAll(STORES.memoryCounters))
      .map((record) => normalizeMemoryCounter(record))
      .filter(Boolean);
  }

  async function getAppData(appId) {
    if (!appId) return null;
    return readOne(STORES.appData, appId);
  }

  async function listAppData() {
    return readAll(STORES.appData);
  }

  async function saveAppData(appId, data) {
    const id = String(appId || "").trim();
    if (!id) throw new Error("App 存档必须使用稳定编号。");
    return putOne(STORES.appData, {
      appId: id,
      data,
      updatedAt: Date.now(),
    });
  }

  async function saveAppDataWithImage(
    appId,
    data,
    blob,
    imageSource = {},
  ) {
    const id = String(appId || "").trim();
    if (!id) throw new Error("App 存档必须使用稳定编号。");
    const imageRecord = makeImageRecord(blob, imageSource);
    const record = {
      appId: id,
      data,
      updatedAt: Date.now(),
    };

    await runWriteTransaction(
      [STORES.appData, STORES.images],
      (transaction) => {
        transaction.objectStore(STORES.images).put(imageRecord);
        transaction.objectStore(STORES.appData).put(record);
      },
    );
    return {
      record,
      image: imageRecord,
    };
  }

  async function getMeta(key) {
    const record = await readOne(STORES.meta, key);
    return record ? record.value : null;
  }

  async function setMeta(key, value) {
    return putOne(STORES.meta, {
      key: String(key),
      value,
      updatedAt: Date.now(),
    });
  }

  function requireStableId(value, label) {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`${label}缺少稳定编号。`);
    }
    const id = value.trim();
    if (id.length > 200) {
      throw new Error(`${label}编号过长，无法导入。`);
    }
    return id;
  }

  function requireRecordArray(value, label) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      throw new Error(`备份中的${label}必须是列表。`);
    }
    return value;
  }

  function assertUniqueRecords(records, key, label) {
    const seen = new Set();
    records.forEach((record) => {
      const id = requireStableId(record && record[key], label);
      if (seen.has(id)) {
        throw new Error(`${label}编号重复：${id}`);
      }
      seen.add(id);
    });
    return seen;
  }

  function prepareImportedImages(records) {
    const imageIds = assertUniqueRecords(records, "id", "图片");
    let totalBytes = 0;
    const images = records.map((record) => {
      if (!record || typeof record !== "object") {
        throw new Error("备份中的图片记录格式不正确。");
      }
      if (!(record.blob instanceof Blob)) {
        throw new Error(`图片 ${record.id} 没有成功转换为 Blob。`);
      }
      const mimeType = String(record.mimeType || record.blob.type || "");
      if (!/^image\/(?:png|jpeg|webp|gif)$/i.test(mimeType)) {
        throw new Error(`图片 ${record.id} 的类型不受支持。`);
      }
      if (!record.blob.size || record.blob.size > MAX_IMAGE_BYTES) {
        throw new Error(`图片 ${record.id} 为空或超过 25 MB。`);
      }
      totalBytes += record.blob.size;
      if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
        throw new Error("备份中的图片总量超过 100 MB，无法一次导入。");
      }
      const blob =
        record.blob.type === mimeType
          ? record.blob
          : new Blob([record.blob], { type: mimeType });
      return {
        id: record.id.trim(),
        blob,
        mimeType,
        size: blob.size,
        createdAt: Number(record.createdAt) || Date.now(),
        updatedAt: Number(record.updatedAt) || Date.now(),
      };
    });
    return { images, imageIds };
  }

  function prepareImportedWorldBooks(records) {
    const worldBookIds = assertUniqueRecords(records, "id", "世界书");
    const worldBooks = records.map((record) => {
      if (!record || typeof record !== "object") {
        throw new Error("备份中的世界书记录格式不正确。");
      }
      const validation = validateWorldBookRecord(record);
      return {
        ...validation,
        id: record.id.trim(),
        createdAt: Number(validation.createdAt) || Date.now(),
        updatedAt: Number(validation.updatedAt) || Date.now(),
      };
    });
    return { worldBooks, worldBookIds };
  }

  function prepareImportedGroupChats(records, characterIds) {
    assertUniqueRecords(records, "id", "群聊");
    const groupChats = records.map((record) => {
      if (!record || typeof record !== "object") {
        throw new Error("备份中的群聊记录格式不正确。");
      }
      const validation = validateGroupChatRecord(record);
      validation.memberCharacterIds.forEach((characterId) => {
        if (!characterIds.has(characterId)) {
          throw new Error(
            `群聊 ${record.id.trim()} 引用了备份中不存在的角色 ${characterId}。`,
          );
        }
      });
      return {
        ...validation,
        id: record.id.trim(),
        createdAt: Number(validation.createdAt) || Date.now(),
        updatedAt: Number(validation.updatedAt) || Date.now(),
      };
    });
    return groupChats;
  }

  function prepareImportedCharacters(records, imageIds, worldBookIds) {
    const characterIds = assertUniqueRecords(records, "id", "角色");
    const characters = records.map((record) => {
      if (!record || typeof record !== "object") {
        throw new Error("备份中的角色记录格式不正确。");
      }
      const id = record.id.trim();
      const avatarId =
        typeof record.avatarId === "string" ? record.avatarId.trim() : "";
      const chatBackgroundImageId =
        typeof record.chatBackgroundImageId === "string"
          ? record.chatBackgroundImageId.trim()
          : "";
      const worldBookId =
        typeof record.worldBookId === "string" ? record.worldBookId.trim() : "";
      const selfProfileId =
        typeof record.selfProfileId === "string"
          ? record.selfProfileId.trim()
          : "";
      if (avatarId && !imageIds.has(avatarId)) {
        throw new Error(`角色 ${id} 引用了备份中不存在的头像 ${avatarId}。`);
      }
      if (chatBackgroundImageId && !imageIds.has(chatBackgroundImageId)) {
        throw new Error(
          `角色 ${id} 引用了备份中不存在的聊天背景 ${chatBackgroundImageId}。`,
        );
      }
      if (worldBookId && !worldBookIds.has(worldBookId)) {
        throw new Error(
          `角色 ${id} 引用了备份中不存在的世界书 ${worldBookId}。`,
        );
      }
      return persistentCharacterRecord(
        { ...record, worldBookId, selfProfileId },
        id,
        avatarId,
        chatBackgroundImageId,
        Number(record.updatedAt) || Date.now(),
      );
    });
    return { characters, characterIds };
  }

  function prepareImportedMessages(records, characterIds) {
    const messageIds = assertUniqueRecords(records, "id", "聊天记录");
    const messages = records.map((record) => {
      if (!record || typeof record !== "object") {
        throw new Error("备份中的聊天记录格式不正确。");
      }
      if (record.role !== "user" && record.role !== "assistant") {
        throw new Error(`聊天记录 ${record.id} 的角色无效。`);
      }
      if (typeof record.content !== "string" || !record.content.trim()) {
        throw new Error(`聊天记录 ${record.id} 的内容为空或格式不正确。`);
      }
      const characterId =
        typeof record.characterId === "string" && record.characterId.trim()
          ? record.characterId.trim()
          : PRIMARY_CHARACTER_ID;
      if (!characterIds.has(characterId)) {
        throw new Error(`聊天记录 ${record.id} 引用了备份中不存在的角色 ${characterId}。`);
      }
      return {
        ...record,
        id: record.id.trim(),
        characterId,
        chatMode: record.chatMode === "offline" ? "offline" : "online",
      };
    });
    return { messages, messageIds };
  }

  function prepareImportedMemories(records, characterIds) {
    assertUniqueRecords(records, "id", "记忆");
    return records.map((record) => {
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        throw new Error("备份中的记忆记录格式不正确。");
      }
      const id = record.id.trim();
      const roleId = memoryModel.getMemoryRoleId(
        record,
        PRIMARY_CHARACTER_ID,
      );
      if (!roleId) {
        throw new Error(`记忆 ${id} 的角色编号无效。`);
      }
      if (!characterIds.has(roleId)) {
        throw new Error(`记忆 ${id} 引用了备份中不存在的角色 ${roleId}。`);
      }
      const hasChatMode =
        record.chatMode !== undefined &&
        record.chatMode !== null &&
        String(record.chatMode).trim() !== "";
      const chatMode = normalizeMemoryChatMode(record.chatMode) || "online";
      if (hasChatMode && !normalizeMemoryChatMode(record.chatMode)) {
        throw new Error(`记忆 ${id} 的聊天模式无效。`);
      }
      const rawType = record.type === undefined ? "short" : record.type;
      if (!MEMORY_TYPES.includes(rawType)) {
        throw new Error(`记忆 ${id} 的类型无效。`);
      }
      const rawStatus = record.status === undefined ? "sent" : record.status;
      if (!MEMORY_STATUSES.includes(rawStatus)) {
        throw new Error(`记忆 ${id} 的状态无效。`);
      }
      const summary =
        typeof record.summary === "string"
          ? record.summary.trim()
          : typeof record.content === "string"
            ? record.content.trim()
            : "";
      if (rawStatus === "sent" && !summary) {
        throw new Error(`记忆 ${id} 的总结内容为空。`);
      }
      const normalized = validateMemoryRecord(
        {
          ...record,
          id,
          roleId,
          chatMode,
          type: rawType,
          status: rawStatus,
          summary,
          title:
            typeof record.title === "string" && record.title.trim()
              ? record.title.trim()
              : summary.slice(0, 80),
        },
      );
      return normalized;
    });
  }

  function prepareImportedMemoryIds(value, label) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      throw new Error(`记忆计数器中的${label}必须是列表。`);
    }
    const ids = [];
    const seen = new Set();
    value.forEach((entry) => {
      const id = requireStableId(entry, label);
      if (seen.has(id)) {
        throw new Error(`记忆计数器中的${label}编号重复：${id}`);
      }
      seen.add(id);
      ids.push(id);
    });
    return ids;
  }

  function prepareImportedCounterCount(value, fallback, label, id) {
    if (value === undefined) return fallback;
    const count = Number(value);
    if (!Number.isInteger(count) || count < 0) {
      throw new Error(`记忆计数器 ${id} 的${label}无效。`);
    }
    return count;
  }

  function prepareImportedMemoryCounters(
    records,
    characterIds,
    memories,
    messages,
  ) {
    const countersByMode = new Map();
    const memoryStatsByMode = new Map();
    const messageIdsByMode = new Map();
    const modeLabel = (chatMode) =>
      chatMode === "offline" ? "线下" : "线上";
    const readChatMode = (record, label) => {
      const hasChatMode =
        record.chatMode !== undefined &&
        record.chatMode !== null &&
        String(record.chatMode).trim() !== "";
      const chatMode =
        normalizeMemoryChatMode(record.chatMode) || "online";
      if (hasChatMode && !normalizeMemoryChatMode(record.chatMode)) {
        throw new Error(`${label}的聊天模式无效。`);
      }
      return chatMode;
    };
    messages.forEach((message) => {
      const key = memoryCounterId(
        message.characterId,
        message.chatMode,
      );
      const roleMessageIds =
        messageIdsByMode.get(key) || new Set();
      roleMessageIds.add(message.id);
      messageIdsByMode.set(key, roleMessageIds);
    });
    memories.forEach((memory) => {
      const key = memoryCounterId(memory.roleId, memory.chatMode);
      const stats =
        memoryStatsByMode.get(key) || {
          shortIds: new Set(),
          shortCount: 0,
          longCount: 0,
        };
      if (memory.type === "short") {
        stats.shortIds.add(memory.id);
        stats.shortCount += 1;
      } else if (memory.type === "long") {
        stats.longCount += 1;
      }
      memoryStatsByMode.set(key, stats);
    });

    records.forEach((record) => {
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        throw new Error("备份中的记忆计数器格式不正确。");
      }
      const roleId = memoryModel.getMemoryRoleId(record);
      const id = requireStableId(roleId, "记忆计数器角色");
      const chatMode = readChatMode(record, `记忆计数器 ${id}`);
      const key = memoryCounterId(id, chatMode);
      const label = `${id}（${modeLabel(chatMode)}）`;
      if (!characterIds.has(id)) {
        throw new Error(`记忆计数器引用了备份中不存在的角色 ${id}。`);
      }
      if (countersByMode.has(key)) {
        throw new Error(
          `记忆计数器在同一角色和聊天模式下重复：${label}`,
        );
      }
      const validMessageIds = prepareImportedMemoryIds(
        record.validMessageIds,
        "有效消息",
      );
      const validMessageCount = prepareImportedCounterCount(
        record.validMessageCount,
        validMessageIds.length,
        "有效消息数",
        id,
      );
      if (validMessageCount !== validMessageIds.length) {
        throw new Error(`记忆计数器 ${label} 的有效消息数与编号列表不一致。`);
      }
      const roleMessageIds = messageIdsByMode.get(key) || new Set();
      if (validMessageIds.some((messageId) => !roleMessageIds.has(messageId))) {
        throw new Error(
          `记忆计数器 ${label} 的有效消息不是该角色在对应聊天模式下的记录。`,
        );
      }
      const validMessageIdSet = new Set(validMessageIds);
      const shortCoveredMessageIds = prepareImportedMemoryIds(
        record.shortCoveredMessageIds,
        "已总结消息",
      );
      if (
        shortCoveredMessageIds.some(
          (messageId) => !validMessageIdSet.has(messageId),
        )
      ) {
        throw new Error(`记忆计数器 ${label} 的已总结消息不在有效消息列表中。`);
      }
      const stats = memoryStatsByMode.get(key) || {
        shortIds: new Set(),
        shortCount: 0,
        longCount: 0,
      };
      countersByMode.set(
        key,
        normalizeMemoryCounter(
          {
            ...record,
            id: key,
            roleId: id,
            chatMode,
            validMessageIds,
            validMessageCount,
            shortCoveredMessageIds,
            shortMemoryCount: prepareImportedCounterCount(
              record.shortMemoryCount,
              stats.shortCount,
              "短期记忆数",
              label,
            ),
            longCoveredMemoryIds: prepareImportedMemoryIds(
              record.longCoveredMemoryIds,
              "已总结记忆",
            ),
            longMemoryCount: prepareImportedCounterCount(
              record.longMemoryCount,
              stats.longCount,
              "长期记忆数",
              label,
            ),
          },
          id,
        ),
      );
    });

    memoryStatsByMode.forEach((stats, key) => {
      if (countersByMode.has(key)) return;
      const memory = memories.find(
        (record) => memoryCounterId(record.roleId, record.chatMode) === key,
      );
      if (!memory) return;
      const counter = emptyMemoryCounter(memory.roleId, memory.chatMode);
      counter.shortMemoryCount = stats.shortCount;
      counter.longMemoryCount = stats.longCount;
      countersByMode.set(key, counter);
    });

    countersByMode.forEach((counter, key) => {
      const stats = memoryStatsByMode.get(key) || {
        shortIds: new Set(),
        shortCount: 0,
        longCount: 0,
      };
      const label = `${counter.roleId}（${modeLabel(counter.chatMode)}）`;
      if (counter.shortMemoryCount !== stats.shortCount) {
        throw new Error(
          `记忆计数器 ${label} 的短期记忆数与记忆列表不一致。`,
        );
      }
      if (counter.longMemoryCount !== stats.longCount) {
        throw new Error(
          `记忆计数器 ${label} 的长期记忆数与记忆列表不一致。`,
        );
      }
      if (
        counter.longCoveredMemoryIds.some(
          (memoryId) => !stats.shortIds.has(memoryId),
        )
      ) {
        throw new Error(
          `记忆计数器 ${label} 的长期记忆来源不是对应模式下的短期记忆。`,
        );
      }
    });
    return Array.from(countersByMode.values());
  }

  function prepareImportedAppData(records) {
    assertUniqueRecords(records, "appId", "App 存档");
    return records.map((record) => {
      if (!record || typeof record !== "object") {
        throw new Error("备份中的 App 存档格式不正确。");
      }
      return { ...record, appId: record.appId.trim() };
    });
  }

  function prepareImportRecords(input) {
    const source = input && typeof input === "object" ? input : {};
    const rawCharacters = requireRecordArray(source.characters, "角色");
    const rawMessages = requireRecordArray(source.messages, "聊天记录");
    const rawMemories =
      source.memories === undefined
        ? undefined
        : requireRecordArray(source.memories, "记忆");
    const rawMemoryCounters =
      source.memoryCounters === undefined
        ? undefined
        : requireRecordArray(source.memoryCounters, "记忆计数器");
    const rawWorldBooks = requireRecordArray(source.worldBooks, "世界书");
    const rawGroupChats = requireRecordArray(source.groupChats, "群聊");
    const rawAppData = requireRecordArray(source.appData, "App 存档");
    const rawImages = requireRecordArray(source.images, "图片");
    const preparedImages = prepareImportedImages(rawImages);
    const preparedWorldBooks = prepareImportedWorldBooks(rawWorldBooks);
    let preparedCharacters = prepareImportedCharacters(
      rawCharacters,
      preparedImages.imageIds,
      preparedWorldBooks.worldBookIds,
    );
    const needsPrimaryCharacter = [
      ...rawMessages,
      ...(rawMemories || []),
      ...(rawMemoryCounters || []),
    ].some(
      (record) =>
        !record ||
        (!cleanMemoryId(record.characterId) &&
          !cleanMemoryId(record.roleId)) ||
        cleanMemoryId(record.characterId) === PRIMARY_CHARACTER_ID ||
        cleanMemoryId(record.roleId) === PRIMARY_CHARACTER_ID,
    );
    if (needsPrimaryCharacter && !preparedCharacters.characterIds.has(PRIMARY_CHARACTER_ID)) {
      const profile = window.PocketLabCharacterProfile;
      const fallback = profile
        ? profile.normalizeCharacter({
            id: PRIMARY_CHARACTER_ID,
            ...profile.defaultCharacter,
          })
        : {
            id: PRIMARY_CHARACTER_ID,
            name: "小雾",
            persona:
              "你是小雾，一个住在虚拟小手机里的陪伴角色。请用自然、简洁的中文和对方聊天，保持角色设定，不要替对方说话。",
            avatarId: "",
            chatBackgroundImageId: "",
            maxConsecutiveMessages: 3,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
      preparedCharacters.characters.unshift(fallback);
      preparedCharacters.characterIds.add(PRIMARY_CHARACTER_ID);
    }
    const preparedMessages = prepareImportedMessages(
      rawMessages,
      preparedCharacters.characterIds,
    );
    const preparedMemories = prepareImportedMemories(
      rawMemories || [],
      preparedCharacters.characterIds,
    );
    return {
      characters: preparedCharacters.characters,
      messages: preparedMessages.messages,
      memories: preparedMemories,
      memoryCounters: prepareImportedMemoryCounters(
        rawMemoryCounters || [],
        preparedCharacters.characterIds,
        preparedMemories,
        preparedMessages.messages,
      ),
      preserveMemories: rawMemories === undefined,
      replaceMemoryCounters:
        rawMemoryCounters !== undefined || rawMemories !== undefined,
      worldBooks: preparedWorldBooks.worldBooks,
      groupChats: prepareImportedGroupChats(
        rawGroupChats,
        preparedCharacters.characterIds,
      ),
      appData: prepareImportedAppData(rawAppData),
      images: preparedImages.images,
    };
  }

  async function importRecords(input) {
    const records = prepareImportRecords(input);
    await runWriteTransaction(
      [...USER_DATA_STORES, STORES.meta],
      (transaction) => {
        USER_DATA_STORES.forEach((storeName) => {
          if (storeName === STORES.memories && records.preserveMemories) {
            return;
          }
          if (
            storeName === STORES.memoryCounters &&
            !records.replaceMemoryCounters
          ) {
            return;
          }
          transaction.objectStore(storeName).clear();
        });
        records.characters.forEach((record) => {
          transaction.objectStore(STORES.characters).put(record);
        });
        records.messages.forEach((record) => {
          transaction.objectStore(STORES.messages).put(record);
        });
        if (!records.preserveMemories) {
          records.memories.forEach((record) => {
            transaction.objectStore(STORES.memories).put(record);
          });
        }
        if (records.replaceMemoryCounters) {
          records.memoryCounters.forEach((record) => {
            transaction.objectStore(STORES.memoryCounters).put(record);
          });
        }
        records.worldBooks.forEach((record) => {
          transaction.objectStore(STORES.worldBooks).put(record);
        });
        records.groupChats.forEach((record) => {
          transaction.objectStore(STORES.groupChats).put(record);
        });
        records.appData.forEach((record) => {
          transaction.objectStore(STORES.appData).put(record);
        });
        records.images.forEach((record) => {
          transaction.objectStore(STORES.images).put(record);
        });
        transaction.objectStore(STORES.meta).put({
          key: CHARACTER_LIST_INITIALIZED_META_KEY,
          value: true,
          updatedAt: Date.now(),
        });
      },
    );

    return {
      characters: records.characters.length,
      messages: records.messages.length,
      memories: records.memories.length,
      memoryCounters: records.memoryCounters.length,
      worldBooks: records.worldBooks.length,
      groupChats: records.groupChats.length,
      appData: records.appData.length,
      images: records.images.length,
    };
  }

  async function readAllData() {
    const [
      characters,
      messages,
      memories,
      memoryCounters,
      worldBooks,
      groupChats,
      appData,
      images,
    ] = await Promise.all([
      readAll(STORES.characters),
      getMessages(),
      readAll(STORES.memories),
      readAll(STORES.memoryCounters),
      readAll(STORES.worldBooks),
      readAll(STORES.groupChats),
      readAll(STORES.appData),
      readAll(STORES.images),
    ]);
    return {
      characters,
      messages,
      memories,
      memoryCounters,
      worldBooks,
      groupChats,
      appData,
      images,
    };
  }

  async function migrateLegacyData(input) {
    const source = input && typeof input === "object" ? input : {};
    const legacyCharacter =
      source.character && typeof source.character === "object"
        ? source.character
        : null;
    const legacyMessages = Array.isArray(source.messages) ? source.messages : [];
    const avatarBlob = source.avatarBlob instanceof Blob ? source.avatarBlob : null;
    if (!legacyCharacter && !legacyMessages.length) {
      return { characterMigrated: false, messagesMigrated: 0, avatarMigrated: false };
    }

    const [currentCharacter, currentMessages] = await Promise.all([
      getCharacter(PRIMARY_CHARACTER_ID),
      getMessages(PRIMARY_CHARACTER_ID),
    ]);
    const existingMessageIds = new Set(currentMessages.map((message) => message.id));
    let expectedCharacter = null;
    let expectedAvatarId = "";
    let imageRecord = null;
    let nextOrder =
      currentMessages.reduce(
        (maximum, message) => Math.max(maximum, Number(message.order) || 0),
        -1,
      ) + 1;

    const isUntouchedPlaceholder =
      Boolean(currentCharacter) &&
      currentMessages.length === 0 &&
      !currentCharacter.avatarId &&
      !currentCharacter.chatBackgroundImageId;

    if (legacyCharacter && (!currentCharacter || isUntouchedPlaceholder)) {
      imageRecord = avatarBlob ? makeImageRecord(avatarBlob) : null;
      expectedAvatarId = imageRecord ? imageRecord.id : "";
      expectedCharacter = persistentCharacterRecord(
        {
          ...(currentCharacter || {}),
          name: legacyCharacter.name,
          persona: legacyCharacter.persona,
        },
        PRIMARY_CHARACTER_ID,
        expectedAvatarId,
        "",
        Date.now(),
      );
    } else if (currentCharacter && !currentCharacter.avatarId && avatarBlob) {
      imageRecord = makeImageRecord(avatarBlob);
      expectedAvatarId = imageRecord.id;
      expectedCharacter = persistentCharacterRecord(
        currentCharacter,
        PRIMARY_CHARACTER_ID,
        expectedAvatarId,
        currentCharacter.chatBackgroundImageId || "",
        Date.now(),
      );
    }

    const messagesToWrite = [];
    const legacyMessageIds = new Set();
    legacyMessages.forEach((message) => {
      const id = requireStableId(message && message.id, "旧版聊天记录");
      if (legacyMessageIds.has(id)) {
        throw new Error(`旧版聊天记录编号重复：${id}`);
      }
      legacyMessageIds.add(id);
      if (message.role !== "user" && message.role !== "assistant") {
        throw new Error(`旧版聊天记录 ${id} 的角色无效。`);
      }
      if (typeof message.content !== "string" || !message.content.trim()) {
        throw new Error(`旧版聊天记录 ${id} 的内容为空或格式不正确。`);
      }
      if (existingMessageIds.has(id)) return;
      existingMessageIds.add(id);
      messagesToWrite.push({
        ...message,
        id,
        characterId: PRIMARY_CHARACTER_ID,
        order: nextOrder,
        updatedAt: Date.now(),
      });
      nextOrder += 1;
    });

    await runWriteTransaction(
      [STORES.characters, STORES.messages, STORES.images],
      (transaction) => {
        if (imageRecord) {
          transaction.objectStore(STORES.images).put(imageRecord);
        }
        if (expectedCharacter) {
          transaction.objectStore(STORES.characters).put(expectedCharacter);
        }
        messagesToWrite.forEach((message) => {
          transaction.objectStore(STORES.messages).put(message);
        });
      },
    );

    const [verifiedCharacter, verifiedMessages] = await Promise.all([
      getCharacter(PRIMARY_CHARACTER_ID),
      getMessages(PRIMARY_CHARACTER_ID),
    ]);
    if (expectedCharacter) {
      if (
        !verifiedCharacter ||
        verifiedCharacter.name !== expectedCharacter.name ||
        verifiedCharacter.persona !== expectedCharacter.persona
      ) {
        throw new Error("旧角色文字写入后未能完整读回。");
      }
      if (expectedAvatarId) {
        const blob = await getImageBlob(expectedAvatarId);
        if (!(blob instanceof Blob) || blob.size <= 0) {
          throw new Error("旧头像写入后未能完整读回。");
        }
      }
    }

    const verifiedById = new Map(verifiedMessages.map((message) => [message.id, message]));
    messagesToWrite.forEach((message) => {
      const verified = verifiedById.get(message.id);
      if (!verified || verified.content !== message.content) {
        throw new Error("旧聊天记录写入后未能完整读回。");
      }
    });

    await setMeta(MIGRATION_META_KEY, {
      version: 1,
      completedAt: Date.now(),
      characterMigrated: Boolean(expectedCharacter),
      messagesMigrated: messagesToWrite.length,
      avatarMigrated: Boolean(expectedAvatarId),
    });

    return {
      characterMigrated: Boolean(expectedCharacter),
      messagesMigrated: messagesToWrite.length,
      avatarMigrated: Boolean(expectedAvatarId),
    };
  }

  function isQuotaError(error) {
    const raw = error || {};
    return (
      raw.name === "QuotaExceededError" ||
      raw.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      raw.code === 22 ||
      raw.code === 1014 ||
      /quota|storage is full|存储空间不足|磁盘空间/i.test(String(raw.message || ""))
    );
  }

  function describeError(error, action = "保存本机数据") {
    const raw = error || {};
    const detail = String(raw.message || "浏览器没有返回详细原因。");
    if (isQuotaError(raw)) {
      return {
        title: "本机存储空间不足",
        message: `${action}没有完成：浏览器可用于网页的存储空间已经不足。`,
        nextStep:
          "先到设置页导出备份，再清理浏览器中不需要的站点数据或删除不用的图片，然后刷新页面重试。",
        isQuota: true,
      };
    }

    if (
      raw.name === "SecurityError" ||
      /indexeddb|database|数据库|安全策略|not allowed/i.test(detail)
    ) {
      return {
        title: "浏览器阻止了本机数据库",
        message: `${action}没有完成：${detail}`,
        nextStep:
          "确认没有使用无痕模式或禁用站点数据；关闭其他旧页面，再刷新当前页面重试。",
        isQuota: false,
      };
    }

    return {
      title: `${action}失败`,
      message: detail.slice(0, 500),
      nextStep:
        "先刷新页面重试；如果仍失败，请导出备份并保留旧数据，不要清理浏览器站点数据。",
      isQuota: false,
    };
  }

  async function storageEstimate() {
    if (!navigator.storage || typeof navigator.storage.estimate !== "function") {
      return null;
    }
    try {
      return await navigator.storage.estimate();
    } catch {
      return null;
    }
  }

  async function clearStoreForTests(storeName) {
    if (!Object.values(STORES).includes(storeName)) {
      throw new Error(`未知对象仓库：${storeName}`);
    }
    const database = await open();
    const transaction = database.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).clear();
    await transactionToPromise(transaction);
  }

  async function deleteDatabaseForTests() {
    const database = await open();
    database.close();
    databasePromise = null;
    await new Promise((resolve, reject) => {
      const request = window.indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(request.error || new Error("测试数据库删除失败。"));
    });
  }

  window.PocketLabStorage = {
    dbName: DB_NAME,
    dbVersion: DB_VERSION,
    stores: STORES,
    primaryCharacterId: PRIMARY_CHARACTER_ID,
    migrationMetaKey: MIGRATION_META_KEY,
    characterListInitializedMetaKey:
      CHARACTER_LIST_INITIALIZED_META_KEY,
    open,
    createId,
    readAll,
    getCharacter,
    listCharacters,
    saveCharacter,
    deleteCharacter,
    getGroupChat,
    listGroupChats,
    saveGroupChat,
    getWorldBook,
    listWorldBooks,
    saveWorldBook,
    deleteWorldBook,
    listCharactersUsingWorldBook,
    getMessages,
    saveMessages,
    saveMessagesForCharacter,
    getMemories,
    getMemory,
    saveMemories,
    saveMemory,
    deleteMemory,
    replaceMemoriesForRole,
    deleteMemoriesForRole,
    getMemoryCounter,
    saveMemoryCounter,
    listMemoryCounters,
    getAppData,
    listAppData,
    saveAppData,
    saveAppDataWithImage,
    getImage,
    getImageBlob,
    saveImage,
    deleteImage,
    deleteImageIfUnused,
    getMeta,
    setMeta,
    readAllData,
    prepareImportRecords,
    importRecords,
    migrateLegacyData,
    describeError,
    isQuotaError,
    storageEstimate,
    clearStoreForTests,
    deleteDatabaseForTests,
  };
})();
