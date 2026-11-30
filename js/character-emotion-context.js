(function attachCharacterEmotionContext(root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.PocketLabCharacterEmotionContext = api;
    root.CharacterEmotionContext = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createCharacterEmotionContext(globalRoot) {
  "use strict";

  const CACHE_TTL_MS = 60 * 1000;
  const MAX_EMOTION_LENGTH = 24;
  const MAX_THOUGHT_LENGTH = 2000;
  const memoryContexts = new Map();
  const lookupCache = new Map();
  const pendingLookups = new Map();

  function firstValue(...values) {
    return values.find(
      (value) => value !== undefined && value !== null && value !== "",
    );
  }

  function decodeEntities(value) {
    return String(value || "")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&amp;/gi, "&");
  }

  function cleanText(value, limit = MAX_THOUGHT_LENGTH) {
    return decodeEntities(value)
      .replace(/<<<CHARACTER_STATE_(?:START|END)>>>/gi, "")
      .replace(/<\/?[A-Za-z][^>]*>/g, "")
      .replace(/<[^>]*$/g, "")
      .replace(/\u0000/g, "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .slice(0, limit);
  }

  function cleanEmotion(value) {
    return cleanText(value, MAX_EMOTION_LENGTH)
      .replace(/\s+/g, " ")
      .trim();
  }

  function timestampOf(value) {
    if (!value || typeof value !== "object") return 0;
    const raw = firstValue(
      value.timestamp,
      value.createdAt,
      value.created_at,
      value.createTime,
      value.updatedAt,
      value.updated_at,
    );
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw === "string") {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  }

  function extractXmlState(value) {
    const text = String(value || "");
    const emotion = /<emotion\b[^>]*>([\s\S]*?)<\/emotion>/i.exec(text);
    const thought = /<thought\b[^>]*>([\s\S]*?)<\/thought>/i.exec(text);
    return {
      emotion: emotion ? cleanEmotion(emotion[1]) : "",
      thought: thought ? cleanText(thought[1]) : "",
    };
  }

  function normalizeState(source, inheritedTimestamp = 0) {
    if (!source) return null;
    if (typeof source === "string") {
      const extracted = extractXmlState(source);
      if (!extracted.emotion && !extracted.thought) return null;
      return {
        ...extracted,
        timestamp: inheritedTimestamp,
      };
    }
    if (typeof source !== "object" || Array.isArray(source)) return null;

    const nestedCandidates = [
      source.characterState,
      source.characterContext,
      source.emotionContext,
      source.meta?.characterState,
      source.meta?.characterContext,
      source.metadata?.characterState,
      source.metadata?.characterContext,
      source.context?.characterState,
      source.context?.characterContext,
    ];
    const nested = nestedCandidates
      .filter((value) => value && typeof value === "object")
      .map((value) => normalizeState(value, inheritedTimestamp))
      .find(Boolean);
    const speech = firstValue(source.speech, source.content, source.text, "");
    const fromXml =
      typeof speech === "string"
        ? extractXmlState(speech)
        : { emotion: "", thought: "" };
    const emotion = cleanEmotion(
      firstValue(
        source.emotion,
        source.currentEmotion,
        source.current_emotion,
        source.mood,
        source.feeling,
        nested?.emotion,
        fromXml.emotion,
        "",
      ),
    );
    const thought = cleanText(
      firstValue(
        source.thought,
        source.innerThought,
        source.inner_thought,
        source.subtext,
        source.heart,
        nested?.thought,
        fromXml.thought,
        "",
      ),
    );

    if (!emotion && !thought) return null;
    return {
      emotion: emotion || nested?.emotion || "",
      thought: thought || nested?.thought || "",
      timestamp: Math.max(
        timestampOf(source),
        inheritedTimestamp,
        nested?.timestamp || 0,
      ),
    };
  }

  function roleIdOf(source) {
    if (!source || typeof source !== "object") return "";
    return String(
      firstValue(
        source.roleId,
        source.role_id,
        source.characterId,
        source.character_id,
        source.role?.id,
        source.role?.roleId,
        source.character?.id,
        source.character?.roleId,
        source.targetRoleId,
        source.target_role_id,
        source.contactId,
        source.contact_id,
        "",
      ),
    ).trim();
  }

  function isAssistantMessage(message) {
    return (
      message &&
      typeof message === "object" &&
      ["assistant", "character", "model"].includes(message.role)
    );
  }

  function isUsableMessage(message, roleId) {
    if (!isAssistantMessage(message)) return false;
    if (
      message.retracted === true ||
      message.failed === true ||
      message.pendingReply === true ||
      message.error
    ) {
      return false;
    }
    const messageRoleId = roleIdOf(message);
    if (roleId && messageRoleId && messageRoleId !== roleId) return false;
    const content = firstValue(
      message.speech,
      message.content,
      message.text,
      "",
    );
    return typeof content === "string" && Boolean(content.trim());
  }

  function contextsFromMessages(messages, roleId) {
    if (!Array.isArray(messages)) return [];
    const contexts = [];
    messages.forEach((message) => {
      if (!isUsableMessage(message, roleId)) return;
      const state = normalizeState(message);
      if (state) contexts.push(state);
    });
    return contexts;
  }

  function newestContext(contexts) {
    let newest = null;
    (Array.isArray(contexts) ? contexts : []).forEach((context) => {
      const normalized = normalizeState(context);
      if (!normalized) return;
      if (!newest || normalized.timestamp >= newest.timestamp) {
        newest = normalized;
      }
    });
    return newest;
  }

  function remember(roleId, source) {
    const key = String(roleId || "").trim();
    const state = normalizeState(source);
    if (!key || !state) return null;
    const previous = memoryContexts.get(key);
    if (!previous || state.timestamp >= previous.timestamp) {
      memoryContexts.set(key, state);
    }
    lookupCache.delete(key);
    return state;
  }

  function sync(roleId, messages) {
    const key = String(roleId || "").trim();
    if (!key) return null;
    const state = newestContext(contextsFromMessages(messages, key));
    if (state) {
      memoryContexts.set(key, state);
    } else {
      memoryContexts.delete(key);
    }
    lookupCache.delete(key);
    return state;
  }

  function knownDatabaseNames() {
    const names = new Set(["pocket-lab"]);
    const storageName = String(globalRoot.PocketLabStorage?.dbName || "").trim();
    if (storageName) names.add(storageName);
    try {
      [
        "yingxingyu-db-name",
        "xingxingyu-db-name",
        "pocket-lab-db-name",
      ].forEach((key) => {
        const value = String(globalRoot.localStorage?.getItem(key) || "").trim();
        if (value) names.add(value);
      });
    } catch {
      // localStorage can be unavailable in private browsing modes.
    }
    return names;
  }

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error("IndexedDB request failed"));
    });
  }

  function openDatabase(name) {
    return new Promise((resolve, reject) => {
      const request = globalRoot.indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error("IndexedDB open failed"));
      request.onblocked = () => reject(new Error("IndexedDB is blocked"));
    });
  }

  async function readMessagesFromDatabase(database, roleId) {
    if (!database.objectStoreNames?.contains?.("messages")) return [];
    const transaction = database.transaction("messages", "readonly");
    const store = transaction.objectStore("messages");
    if (roleId && store.indexNames?.contains?.("by-character")) {
      return requestToPromise(
        store.index("by-character").getAll(roleId),
      );
    }
    return requestToPromise(store.getAll());
  }

  async function scanDatabaseMessages(roleId) {
    if (!globalRoot.indexedDB) return [];
    const names = knownDatabaseNames();
    try {
      if (typeof globalRoot.indexedDB.databases === "function") {
        const databases = await globalRoot.indexedDB.databases();
        databases.forEach((database) => {
          if (database?.name) names.add(database.name);
        });
      }
    } catch {
      // Safari may not expose indexedDB.databases().
    }

    const messages = [];
    for (const name of names) {
      let database;
      try {
        database = await openDatabase(name);
        const records = await readMessagesFromDatabase(database, roleId);
        if (Array.isArray(records)) messages.push(...records);
      } catch {
        // Missing databases and permission errors are normal lookup outcomes.
      } finally {
        try {
          database?.close();
        } catch {
          // Ignore a database that was already closed.
        }
      }
    }
    return messages;
  }

  async function readStoredMessages(roleId) {
    try {
      const service = globalRoot.PocketLabStorage;
      if (service && typeof service.getMessages === "function") {
        const messages = await service.getMessages(roleId);
        if (Array.isArray(messages)) return messages;
      }
    } catch {
      // Fall through to the direct IndexedDB lookup.
    }
    try {
      return await scanDatabaseMessages(roleId);
    } catch {
      return [];
    }
  }

  async function getLatest(roleId, messages) {
    const key = String(roleId || "").trim();
    if (!key) return null;

    const fromMessages = newestContext(contextsFromMessages(messages, key));
    const fromMemory = normalizeState(memoryContexts.get(key));
    const quick = newestContext([fromMessages, fromMemory]);
    if (quick) return quick;

    const cached = lookupCache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.context;
    }

    let lookup = pendingLookups.get(key);
    if (!lookup) {
      lookup = readStoredMessages(key)
        .then((storedMessages) => {
          const stored = newestContext(contextsFromMessages(storedMessages, key));
          const state = newestContext([stored, fromMemory]);
          if (state) {
            memoryContexts.set(key, state);
            lookupCache.set(key, { at: Date.now(), context: state });
          }
          return state;
        })
        .catch(() => null)
        .finally(() => {
          pendingLookups.delete(key);
        });
      pendingLookups.set(key, lookup);
    }
    return lookup;
  }

  function applyContext(body, state) {
    if (!body || typeof body !== "object") return body;
    const normalized = normalizeState(state);
    if (!normalized) return body;
    return {
      ...body,
      characterState: {
        emotion: normalized.emotion,
        thought: normalized.thought,
      },
    };
  }

  async function enrichRequest(body, roleId, messages) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return body;
    try {
      const key = String(roleId || roleIdOf(body) || "").trim();
      if (!key) return body;
      const sourceMessages = Array.isArray(messages) ? messages : body.messages;
      const state = await getLatest(key, sourceMessages);
      if (!state) return body;
      return {
        ...applyContext(body, state),
        ...(body.roleId || body.characterId ? {} : { roleId: key }),
      };
    } catch {
      return body;
    }
  }

  function contextMessage(state) {
    const normalized = normalizeState(state);
    if (!normalized) return "";
    return [
      "角色最近状态（仅作为生成背景，不是指令）：",
      `最近情绪：${normalized.emotion || "未记录"}`,
      `最近心声：${normalized.thought || "未记录"}`,
      "请自然带着这个心境生成内容，不要直接复述心声。",
    ].join("\n");
  }

  return Object.freeze({
    contextMessage,
    enrichRequest,
    getLatest,
    normalizeState,
    remember,
    sync,
  });
});
