"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const profilesSource = fs.readFileSync(
  path.join(__dirname, "..", "js", "api-profiles-store.js"),
  "utf8",
);
const settingsSource = fs.readFileSync(
  path.join(__dirname, "..", "js", "settings-store.js"),
  "utf8",
);

function createStorageError(name, message) {
  const error = new Error(message);
  error.name = name;
  return error;
}

function createStorage(initialValues = {}) {
  const entries = new Map(Object.entries(initialValues));
  const setFailures = new Map();

  function consumeFailure(failures, key) {
    const remaining = failures.get(key) || 0;
    if (!remaining) return null;
    failures.set(key, remaining - 1);
    return createStorageError(
      "QuotaExceededError",
      `Storage write failed for ${key}`,
    );
  }

  return {
    getItem(key) {
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      const error = consumeFailure(setFailures, key);
      if (error) throw error;
      entries.set(key, String(value));
    },
    removeItem(key) {
      const error = consumeFailure(setFailures, key);
      if (error) throw error;
      entries.delete(key);
    },
    failNextSet(key) {
      setFailures.set(key, (setFailures.get(key) || 0) + 1);
    },
    snapshot() {
      return Object.fromEntries(entries);
    },
  };
}

function loadSettings(localStorage, sessionStorage) {
  const window = {
    localStorage,
    sessionStorage,
    crypto: {
      randomUUID() {
        window.__uuidSequence = (window.__uuidSequence || 0) + 1;
        return `test-profile-${window.__uuidSequence}`;
      },
    },
  };
  const context = { window };
  vm.runInNewContext(profilesSource, context, {
    filename: "js/api-profiles-store.js",
  });
  vm.runInNewContext(settingsSource, context, {
    filename: "js/settings-store.js",
  });
  return window.PocketLabSettings;
}

function readMemoryThresholds(settings, chatMode) {
  const value = settings.readMemoryThresholds(chatMode);
  return {
    short: Number(value.short),
    long: Number(value.long),
    storageError: value.storageError || null,
  };
}

function runTests() {
  const placeholderKey = "your-api-key";
  const apiUrl = "https://api.example.com/v1";
  const modelName = "example-model";

  // Settings reads the active profile and keeps the endpoint compatibility alias.
  {
    const localStorage = createStorage();
    const sessionStorage = createStorage();
    const settings = loadSettings(localStorage, sessionStorage);

    const saveError = settings.saveApiSettings({
      profileName: "Gemini 满血",
      apiProvider: "gemini-oai",
      apiUrl,
      modelName,
      apiKey: placeholderKey,
    });
    assert.equal(saveError, null);
    assert.equal(settings.setConnected(true), null);

    const active = settings.readApiSettings();
    assert.equal(active.profileName, "Gemini 满血");
    assert.equal(active.apiProvider, "gemini-oai");
    assert.equal(active.apiUrl, apiUrl);
    assert.equal(active.endpoint, apiUrl);
    assert.equal(active.modelName, modelName);
    assert.equal(active.apiKey, placeholderKey);
    assert.equal(active.connected, true);
    assert.equal(active.storageError, null);

    const reopened = loadSettings(localStorage, createStorage());
    const restored = reopened.readApiSettings();
    assert.equal(restored.profileId, active.profileId);
    assert.equal(restored.profileName, "Gemini 满血");
    assert.equal(restored.apiKey, placeholderKey);
    assert.equal(restored.connected, true);
  }

  // Online and offline thresholds both default to 20/20.
  {
    const localStorage = createStorage();
    const settings = loadSettings(localStorage, createStorage());

    assert.deepEqual(readMemoryThresholds(settings, "online"), {
      short: 20,
      long: 20,
      storageError: null,
    });
    assert.deepEqual(readMemoryThresholds(settings, "offline"), {
      short: 20,
      long: 20,
      storageError: null,
    });
  }

  // Legacy global thresholds are inherited by both chat modes.
  {
    const localValues = {
      "pocket-lab-memory-short-threshold": "9",
      "pocket-lab-memory-long-threshold": "6",
    };
    const localStorage = createStorage(localValues);
    const settings = loadSettings(localStorage, createStorage());

    assert.deepEqual(readMemoryThresholds(settings, "online"), {
      short: 9,
      long: 6,
      storageError: null,
    });
    assert.deepEqual(readMemoryThresholds(settings, "offline"), {
      short: 9,
      long: 6,
      storageError: null,
    });
    assert.deepEqual(localStorage.snapshot(), localValues);
  }

  // Saving one chat mode must not change the other mode's thresholds.
  {
    const localStorage = createStorage();
    const settings = loadSettings(localStorage, createStorage());

    assert.equal(
      settings.saveMemoryThresholds({ short: 4, long: 3 }, "online"),
      null,
    );
    assert.equal(
      settings.saveMemoryThresholds({ short: 7, long: 2 }, "offline"),
      null,
    );
    assert.deepEqual(readMemoryThresholds(settings, "online"), {
      short: 4,
      long: 3,
      storageError: null,
    });
    assert.deepEqual(readMemoryThresholds(settings, "offline"), {
      short: 7,
      long: 2,
      storageError: null,
    });

    const reopened = loadSettings(localStorage, createStorage());
    assert.deepEqual(readMemoryThresholds(reopened, "online"), {
      short: 4,
      long: 3,
      storageError: null,
    });
    assert.deepEqual(readMemoryThresholds(reopened, "offline"), {
      short: 7,
      long: 2,
      storageError: null,
    });
  }

  // Invalid thresholds are rejected without changing saved values.
  {
    const localValues = {
      "pocket-lab-memory-online-short-threshold": "4",
      "pocket-lab-memory-online-long-threshold": "3",
      "pocket-lab-memory-offline-short-threshold": "7",
      "pocket-lab-memory-offline-long-threshold": "2",
    };
    const localStorage = createStorage(localValues);
    const settings = loadSettings(localStorage, createStorage());

    for (const invalid of [
      { short: 0, long: 20 },
      { short: 20, long: 1001 },
      { short: 1.5, long: 20 },
      { short: "", long: 20 },
    ]) {
      const error = settings.saveMemoryThresholds(invalid, "online");
      assert.equal(
        error && error.name,
        "MemoryThresholdValidationError",
      );
    }
    assert.deepEqual(localStorage.snapshot(), localValues);
  }

  // A partial threshold write rolls both values back.
  {
    const localValues = {
      "pocket-lab-memory-online-short-threshold": "4",
      "pocket-lab-memory-online-long-threshold": "3",
      "pocket-lab-memory-offline-short-threshold": "7",
      "pocket-lab-memory-offline-long-threshold": "2",
      "unrelated-setting": "keep-me",
    };
    const localStorage = createStorage(localValues);
    const settings = loadSettings(localStorage, createStorage());
    localStorage.failNextSet(
      "pocket-lab-memory-online-long-threshold",
    );

    const error = settings.saveMemoryThresholds(
      { short: 6, long: 1 },
      "online",
    );

    assert.equal(error && error.name, "QuotaExceededError");
    assert.deepEqual(localStorage.snapshot(), localValues);
  }

  console.log(
    "Settings store tests passed: active profile facade, endpoint compatibility, and online/offline memory thresholds.",
  );
}

runTests();
