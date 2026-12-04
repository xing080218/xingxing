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
  const failures = new Map();

  function failIfRequested(key) {
    const remaining = failures.get(key) || 0;
    if (!remaining) return;
    failures.set(key, remaining - 1);
    throw createStorageError(
      "QuotaExceededError",
      `Storage write failed for ${key}`,
    );
  }

  return {
    getItem(key) {
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      failIfRequested(key);
      entries.set(key, String(value));
    },
    removeItem(key) {
      failIfRequested(key);
      entries.delete(key);
    },
    failNextWrite(key) {
      failures.set(key, (failures.get(key) || 0) + 1);
    },
    snapshot() {
      return Object.fromEntries(entries);
    },
  };
}

function loadModules(localStorage, sessionStorage) {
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
  return {
    profiles: window.PocketLabApiProfiles,
    settings: window.PocketLabSettings,
  };
}

function parseStoredProfiles(storage, key) {
  return JSON.parse(storage.getItem(key) || "[]");
}

function createProfile(overrides = {}) {
  return {
    name: "Gemini 满血",
    provider: "gemini-oai",
    endpoint: "https://api.example.com/v1",
    apiKey: "your-api-key",
    modelName: "example-model",
    ...overrides,
  };
}

function runTests() {
  const profileKey = "pocket-lab-api-profiles";
  const activeKey = "pocket-lab-active-api-profile-id";
  const connectedKey = "pocket-lab-connected";
  const legacyKeys = [
    "pocket-lab-api-provider",
    "pocket-lab-api-url",
    "pocket-lab-model-name",
    "pocket-lab-api-key",
    connectedKey,
  ];

  // A legacy localStorage configuration is migrated once and active immediately.
  {
    const localStorage = createStorage({
      "pocket-lab-api-provider": "gemini-oai",
      "pocket-lab-api-url": "https://api.example.com/v1",
      "pocket-lab-model-name": "example-model",
      "pocket-lab-api-key": "your-api-key",
      [connectedKey]: "true",
    });
    const sessionStorage = createStorage();
    const { profiles } = loadModules(localStorage, sessionStorage);

    const state = profiles.getState();
    assert.equal(state.storageError, null);
    assert.equal(state.profiles.length, 1);
    assert.equal(state.activeProfileId, state.profiles[0].id);
    assert.equal(state.activeProfile.provider, "gemini-oai");
    assert.equal(state.activeProfile.endpoint, "https://api.example.com/v1");
    assert.equal(state.activeProfile.apiKey, "your-api-key");
    assert.equal(state.connected, true);
    assert.equal(parseStoredProfiles(localStorage, profileKey).length, 1);
    assert.equal(localStorage.getItem(activeKey), state.activeProfileId);
    for (const key of legacyKeys.slice(0, 4)) {
      assert.equal(localStorage.getItem(key), null);
    }
  }

  // Session-only legacy values also migrate and are removed from session storage.
  {
    const localStorage = createStorage();
    const sessionStorage = createStorage({
      "pocket-lab-api-provider": "claude",
      "pocket-lab-api-url": "https://api.example.com",
      "pocket-lab-model-name": "claude-example",
      "pocket-lab-api-key": "your-api-key",
    });
    const { profiles } = loadModules(localStorage, sessionStorage);

    const state = profiles.getState();
    assert.equal(state.profiles.length, 1);
    assert.equal(state.activeProfile.provider, "claude");
    assert.equal(state.activeProfile.apiKey, "your-api-key");
    assert.equal(
      sessionStorage.getItem("pocket-lab-api-key"),
      null,
    );
  }

  // The settings form uses profileName while stored records use name.
  {
    const localStorage = createStorage();
    const { profiles } = loadModules(localStorage, createStorage());
    const saved = profiles.saveProfile({
      profileName: "表单名称",
      apiProvider: "claude",
      endpoint: "https://form.example.com/v1",
      apiKey: "your-api-key",
      modelName: "form-model",
    });
    assert.equal(saved.error, null);
    assert.equal(saved.profile.name, "表单名称");
    assert.equal(saved.profile.provider, "claude");
    assert.equal(profiles.readActiveSettings().profileName, "表单名称");
    assert.equal(profiles.readActiveSettings().apiProvider, "claude");
  }

  // Profiles can be created, edited with a stable ID, switched, and restored.
  {
    const localStorage = createStorage();
    const sessionStorage = createStorage();
    const { profiles, settings } = loadModules(localStorage, sessionStorage);

    const first = profiles.saveProfile(
      createProfile({ name: "OpenAI 主力", provider: "openai" }),
    );
    assert.equal(first.error, null);
    const second = profiles.saveProfile(
      createProfile({
        name: "Claude 备用",
        provider: "claude",
        endpoint: "https://claude.example.com",
        modelName: "claude-example",
      }),
    );
    assert.equal(second.error, null);
    assert.equal(profiles.getState().activeProfileId, second.profile.id);

    assert.equal(profiles.activateProfile(first.profile.id).error, null);
    assert.equal(profiles.readActiveSettings().profileName, "OpenAI 主力");

    const edited = profiles.saveProfile(
      {
        ...createProfile({
          name: "OpenAI 常用",
          endpoint: "https://api.example.com/v2",
          modelName: "example-model-v2",
        }),
        allowCreate: true,
      },
      first.profile.id,
    );
    assert.equal(edited.error, null);
    assert.equal(edited.profile.id, first.profile.id);
    assert.equal(profiles.getState().profiles.length, 2);
    assert.equal(profiles.readActiveSettings().profileName, "OpenAI 常用");
    assert.equal(
      profiles.readActiveSettings().endpoint,
      "https://api.example.com/v2",
    );

    const reopened = loadModules(localStorage, createStorage());
    const restored = reopened.profiles.readActiveSettings();
    assert.equal(restored.profileId, first.profile.id);
    assert.equal(restored.profileName, "OpenAI 常用");
    assert.equal(restored.modelName, "example-model-v2");

    reopened.profiles.activateProfile(second.profile.id);
    const facade = reopened.settings.readApiSettings();
    assert.equal(facade.profileId, second.profile.id);
    assert.equal(facade.profileName, "Claude 备用");
    assert.equal(facade.apiUrl, "https://claude.example.com");
    assert.equal(facade.endpoint, "https://claude.example.com");
    assert.equal(facade.apiProvider, "claude");
  }

  // Deleting non-active, active, and the last profile keeps a valid active ID.
  {
    const localStorage = createStorage();
    const sessionStorage = createStorage();
    const { profiles } = loadModules(localStorage, sessionStorage);
    const first = profiles.saveProfile(createProfile({ name: "一号" })).profile;
    const second = profiles.saveProfile(createProfile({ name: "二号" })).profile;
    const third = profiles.saveProfile(createProfile({ name: "三号" })).profile;

    assert.equal(profiles.setConnected(true), null);
    let result = profiles.deleteProfile(first.id);
    assert.equal(result.error, null);
    assert.equal(profiles.getState().activeProfileId, third.id);
    assert.equal(profiles.getState().connected, true);

    result = profiles.deleteProfile(third.id);
    assert.equal(result.error, null);
    assert.equal(profiles.getState().activeProfileId, second.id);
    assert.equal(profiles.getState().connected, false);

    result = profiles.deleteProfile(second.id);
    assert.equal(result.error, null);
    assert.equal(profiles.getState().profiles.length, 0);
    assert.equal(profiles.getState().activeProfileId, "");
    assert.equal(localStorage.getItem(activeKey), "");
  }

  // Corrupt JSON is reported and is never overwritten by a partial operation.
  {
    const corruptValue = "{not valid json";
    const localStorage = createStorage({ [profileKey]: corruptValue });
    const { profiles } = loadModules(localStorage, createStorage());

    const state = profiles.getState();
    assert.equal(state.storageError?.name, "ApiProfileStorageError");
    const result = profiles.saveProfile(createProfile());
    assert.equal(result.error?.name, "ApiProfileStorageError");
    assert.equal(localStorage.getItem(profileKey), corruptValue);
  }

  // Duplicate names are disambiguated and invalid providers use the safe default.
  {
    const localStorage = createStorage();
    const { profiles } = loadModules(localStorage, createStorage());
    const first = profiles.saveProfile(
      createProfile({ name: "工作配置", provider: "unsupported" }),
    );
    const second = profiles.saveProfile(
      createProfile({ name: "工作配置", provider: "also-invalid" }),
    );

    assert.equal(first.profile.provider, "openai");
    assert.equal(second.profile.provider, "openai");
    assert.equal(first.profile.name, "工作配置");
    assert.equal(second.profile.name, "工作配置 (2)");
  }

  // A failed write rolls back both profiles and the active selection.
  {
    const localStorage = createStorage();
    const { profiles } = loadModules(localStorage, createStorage());
    const first = profiles.saveProfile(
      createProfile({ name: "原配置" }),
    ).profile;
    const before = localStorage.snapshot();
    localStorage.failNextWrite(activeKey);

    const result = profiles.saveProfile(
      createProfile({ name: "不应保存" }),
    );
    assert.equal(result.error?.name, "QuotaExceededError");
    assert.deepEqual(localStorage.snapshot(), before);
    assert.equal(profiles.getState().profiles.length, 1);
    assert.equal(profiles.getState().activeProfileId, first.id);
  }

  // Invalid or duplicate stored IDs become unique without mixing profile data.
  {
    const storedProfiles = [
      {
        id: "duplicate-id",
        name: "第一份",
        provider: "openai",
        endpoint: "https://one.example.com",
        apiKey: "your-api-key",
        modelName: "one",
      },
      {
        id: "duplicate-id",
        name: "第二份",
        provider: "gemini",
        endpoint: "https://two.example.com",
        apiKey: "your-api-key",
        modelName: "two",
      },
    ];
    const localStorage = createStorage({
      [profileKey]: JSON.stringify(storedProfiles),
      [activeKey]: "duplicate-id",
    });
    const { profiles } = loadModules(localStorage, createStorage());

    const state = profiles.getState();
    assert.equal(state.profiles.length, 2);
    assert.notEqual(state.profiles[0].id, state.profiles[1].id);
    assert.equal(state.activeProfile.name, "第一份");
    assert.equal(state.profiles[1].endpoint, "https://two.example.com");
  }

  // The settings facade remains compatible with code that still uses apiUrl.
  {
    const localStorage = createStorage();
    const { profiles, settings } = loadModules(localStorage, createStorage());

    const saveError = settings.saveApiSettings({
      profileName: "兼容配置",
      apiProvider: "gemini-oai",
      apiUrl: "https://compat.example.com/v1",
      modelName: "compat-model",
      apiKey: "your-api-key",
    });
    assert.equal(saveError, null);
    assert.equal(settings.setConnected(true), null);

    const active = settings.readApiSettings();
    assert.equal(active.profileName, "兼容配置");
    assert.equal(active.apiUrl, active.endpoint);
    assert.equal(active.connected, true);

    const switched = profiles.saveProfile(
      createProfile({ name: "另一套" }),
    );
    assert.equal(switched.error, null);
    assert.equal(settings.readApiSettings().profileName, "另一套");
    assert.equal(settings.readApiSettings().connected, false);
  }

  // Clearing every profile removes keys and connection state.
  {
    const localStorage = createStorage();
    const { profiles } = loadModules(localStorage, createStorage());
    profiles.saveProfile(createProfile());
    assert.equal(profiles.setConnected(true), null);

    assert.equal(profiles.clearAllProfiles(), null);
    const state = profiles.getState();
    assert.equal(state.profiles.length, 0);
    assert.equal(state.activeProfileId, "");
    assert.equal(state.connected, false);
    assert.equal(localStorage.getItem(profileKey), "[]");
    assert.equal(localStorage.getItem(activeKey), "");
    assert.equal(localStorage.getItem(connectedKey), null);
  }

  console.log(
    "API profiles store tests passed: migration, create/edit/switch/delete, rollback, malformed data, and settings compatibility.",
  );
}

runTests();
