"use strict";

(() => {
  const apiProviders = Object.freeze([
    "openai",
    "gemini-oai",
    "gemini",
    "claude",
  ]);
  const defaultApiProvider = "openai";
  const maxProfileNameLength = 60;

  const keys = Object.freeze({
    profiles: "pocket-lab-api-profiles",
    activeProfileId: "pocket-lab-active-api-profile-id",
    connected: "pocket-lab-connected",
    legacyProvider: "pocket-lab-api-provider",
    legacyEndpoint: "pocket-lab-api-url",
    legacyModelName: "pocket-lab-model-name",
    legacyApiKey: "pocket-lab-api-key",
  });

  const legacyApiKeys = Object.freeze([
    keys.legacyProvider,
    keys.legacyEndpoint,
    keys.legacyModelName,
    keys.legacyApiKey,
    keys.connected,
  ]);

  const providerLabels = Object.freeze({
    openai: "OpenAI",
    "gemini-oai": "Gemini OAI",
    gemini: "Gemini",
    claude: "Claude",
  });

  function createError(name, message) {
    const error = new Error(message);
    error.name = name;
    return error;
  }

  function createStorageError(message) {
    return createError("ApiProfileStorageError", message);
  }

  function createValidationError(message) {
    return createError("ApiProfileValidationError", message);
  }

  function normalizeApiProvider(value) {
    const provider = String(value || "").trim().toLowerCase();
    return apiProviders.includes(provider) ? provider : defaultApiProvider;
  }

  function resolveStorage(name) {
    try {
      const storage = window[name];
      if (
        !storage ||
        typeof storage.getItem !== "function" ||
        typeof storage.setItem !== "function" ||
        typeof storage.removeItem !== "function"
      ) {
        throw createStorageError("浏览器没有提供可用的本地存储。");
      }
      return { storage, error: null };
    } catch (error) {
      return { storage: null, error };
    }
  }

  function readRaw(storage, key) {
    if (!storage) return { value: null, error: null };
    try {
      return { value: storage.getItem(key), error: null };
    } catch (error) {
      return { value: null, error };
    }
  }

  function writeRaw(storage, key, value) {
    try {
      if (value === null) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, value);
      }
      return null;
    } catch (error) {
      return error;
    }
  }

  function snapshotStorage(storage, storageKeys) {
    const snapshot = [];
    if (!storage) return { snapshot, error: null };
    for (const key of storageKeys) {
      const result = readRaw(storage, key);
      if (result.error) return { snapshot, error: result.error };
      snapshot.push({ key, value: result.value });
    }
    return { snapshot, error: null };
  }

  function restoreSnapshot(storage, snapshot) {
    const errors = [];
    if (!storage) return errors;
    for (const entry of snapshot) {
      const error = writeRaw(storage, entry.key, entry.value);
      if (error) errors.push(error);
    }
    return errors;
  }

  function attachRollbackError(error, rollbackErrors) {
    if (!error || !rollbackErrors.length) return error;
    try {
      Object.defineProperty(error, "rollbackError", {
        configurable: true,
        enumerable: false,
        value: rollbackErrors[0],
      });
    } catch {
      // Keep the original storage error if extra details cannot be attached.
    }
    return error;
  }

  function commitChanges(localStorage, sessionStorage, changes) {
    const localKeys = changes
      .filter((change) => change.storage === localStorage)
      .map((change) => change.key);
    const sessionKeys = changes
      .filter((change) => change.storage === sessionStorage)
      .map((change) => change.key);
    const localSnapshot = snapshotStorage(localStorage, [...new Set(localKeys)]);
    if (localSnapshot.error) return localSnapshot.error;
    const sessionSnapshot = snapshotStorage(sessionStorage, [
      ...new Set(sessionKeys),
    ]);
    if (sessionSnapshot.error) return sessionSnapshot.error;

    let writeError = null;
    for (const change of changes) {
      if (!change.storage) continue;
      writeError = writeRaw(change.storage, change.key, change.value);
      if (writeError) break;
    }
    if (!writeError) return null;

    const rollbackErrors = [
      ...restoreSnapshot(localStorage, localSnapshot.snapshot),
      ...restoreSnapshot(sessionStorage, sessionSnapshot.snapshot),
    ];
    return attachRollbackError(writeError, rollbackErrors);
  }

  function createProfileId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
      }
    } catch {
      // Fall back to a timestamp-based identifier.
    }
    return `api-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
  }

  function normalizeId(value, usedIds) {
    const requested = String(value || "")
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 100);
    let id = requested;
    while (!id || usedIds.has(id)) {
      id = createProfileId();
    }
    usedIds.add(id);
    return id;
  }

  function normalizeProfileName(value, fallback) {
    const name = String(value || "").trim();
    return (name || fallback || "API 配置").slice(0, maxProfileNameLength);
  }

  function createUniqueName(name, profiles, excludedId = "") {
    const baseName = normalizeProfileName(name);
    let candidate = baseName;
    let suffix = 2;
    while (
      profiles.some(
        (profile) =>
          profile.id !== excludedId &&
          profile.name.toLocaleLowerCase() === candidate.toLocaleLowerCase(),
      )
    ) {
      const suffixText = ` (${suffix})`;
      candidate = `${baseName.slice(
        0,
        maxProfileNameLength - suffixText.length,
      )}${suffixText}`;
      suffix += 1;
    }
    return candidate;
  }

  function normalizeProfile(value, index, usedIds) {
    const source = value && typeof value === "object" ? value : {};
    return {
      id: normalizeId(source.id, usedIds),
      name: normalizeProfileName(
        source.name ?? source.profileName,
        `配置 ${index + 1}`,
      ),
      provider: normalizeApiProvider(source.provider ?? source.apiProvider),
      endpoint: String(source.endpoint ?? source.apiUrl ?? "").trim(),
      apiKey: String(source.apiKey || "").trim(),
      modelName: String(source.modelName ?? source.model ?? "").trim(),
    };
  }

  function parseProfiles(rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === "") {
      return { profiles: [], valid: true, error: null };
    }
    try {
      const parsed = JSON.parse(rawValue);
      const source = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray(parsed.profiles)
          ? parsed.profiles
          : null;
      if (!source) {
        return {
          profiles: [],
          valid: false,
          error: createStorageError("API 配置档案数据格式无法识别。"),
        };
      }
      const usedIds = new Set();
      const profiles = [];
      source.forEach((profile, index) => {
        const normalized = normalizeProfile(profile, index, usedIds);
        normalized.name = createUniqueName(normalized.name, profiles);
        profiles.push(normalized);
      });
      return { profiles, valid: true, error: null };
    } catch {
      return {
        profiles: [],
        valid: false,
        error: createStorageError("API 配置档案数据已损坏，无法读取。"),
      };
    }
  }

  function readLegacyValue(localStorage, sessionStorage, key) {
    const local = readRaw(localStorage, key);
    if (local.error) return { value: null, error: local.error };
    if (local.value !== null) return local;
    return readRaw(sessionStorage, key);
  }

  function readLegacyValues(localStorage, sessionStorage) {
    const values = {};
    let firstError = null;
    for (const key of legacyApiKeys) {
      const result = readLegacyValue(localStorage, sessionStorage, key);
      values[key] = result.value;
      firstError ||= result.error || null;
    }
    return { values, error: firstError };
  }

  function hasLegacyConfig(values) {
    return [
      keys.legacyProvider,
      keys.legacyEndpoint,
      keys.legacyModelName,
      keys.legacyApiKey,
    ].some((key) => String(values[key] || "").trim());
  }

  function selectActiveProfile(profiles, activeProfileId) {
    return (
      profiles.find((profile) => profile.id === activeProfileId) ||
      profiles[0] ||
      null
    );
  }

  function createState(profiles, activeProfileId, connected, storageError) {
    const activeProfile = selectActiveProfile(profiles, activeProfileId);
    return {
      profiles,
      activeProfileId: activeProfile?.id || "",
      activeProfile,
      connected: Boolean(activeProfile && connected),
      storageError: storageError || null,
    };
  }

  function migrateLegacyProfile(localStorage, sessionStorage, legacyValues) {
    const provider = normalizeApiProvider(legacyValues[keys.legacyProvider]);
    const profile = normalizeProfile(
      {
        id: createProfileId(),
        name: `${providerLabels[provider]} 默认配置`,
        provider,
        endpoint: legacyValues[keys.legacyEndpoint],
        modelName: legacyValues[keys.legacyModelName],
        apiKey: legacyValues[keys.legacyApiKey],
      },
      0,
      new Set(),
    );
    const connected = legacyValues[keys.connected] === "true";
    const error = commitChanges(localStorage, sessionStorage, [
      {
        storage: localStorage,
        key: keys.profiles,
        value: JSON.stringify([profile]),
      },
      {
        storage: localStorage,
        key: keys.activeProfileId,
        value: profile.id,
      },
      {
        storage: localStorage,
        key: keys.connected,
        value: connected ? "true" : null,
      },
      ...legacyApiKeys.map((key) => ({
        storage: localStorage,
        key,
        value: null,
      })),
      ...legacyApiKeys.map((key) => ({
        storage: sessionStorage,
        key,
        value: null,
      })),
    ]);
    return {
      state: createState([profile], profile.id, connected, error),
      error,
    };
  }

  function getState() {
    const localResult = resolveStorage("localStorage");
    if (localResult.error) {
      return createState([], "", false, localResult.error);
    }
    const sessionResult = resolveStorage("sessionStorage");
    const localStorage = localResult.storage;
    const sessionStorage =
      sessionResult.error ? null : sessionResult.storage;

    const profilesRead = readRaw(localStorage, keys.profiles);
    if (profilesRead.error) {
      return createState([], "", false, profilesRead.error);
    }
    const parsed = parseProfiles(profilesRead.value);
    const legacy = readLegacyValues(localStorage, sessionStorage);

    if (
      parsed.valid &&
      parsed.profiles.length === 0 &&
      hasLegacyConfig(legacy.values)
    ) {
      const migration = migrateLegacyProfile(
        localStorage,
        sessionStorage,
        legacy.values,
      );
      return {
        ...migration.state,
        storageError:
          migration.state.storageError || legacy.error || parsed.error || null,
      };
    }

    if (!parsed.valid) {
      return createState([], "", false, parsed.error);
    }

    const activeRead = readRaw(localStorage, keys.activeProfileId);
    const connectedRead = readLegacyValue(
      localStorage,
      sessionStorage,
      keys.connected,
    );
    const activeProfile = selectActiveProfile(
      parsed.profiles,
      activeRead.value || "",
    );
    let storageError =
      sessionResult.error ||
      activeRead.error ||
      connectedRead.error ||
      legacy.error ||
      null;

    if (
      activeProfile &&
      activeRead.value !== activeProfile.id &&
      !storageError
    ) {
      storageError = writeRaw(
        localStorage,
        keys.activeProfileId,
        activeProfile.id,
      );
    }
    return createState(
      parsed.profiles,
      activeProfile?.id || "",
      connectedRead.value === "true",
      storageError,
    );
  }

  function writeProfileState(
    profiles,
    activeProfileId,
    { clearConnection = true } = {},
  ) {
    const localResult = resolveStorage("localStorage");
    if (localResult.error) return localResult.error;
    const sessionResult = resolveStorage("sessionStorage");
    const sessionStorage =
      sessionResult.error ? null : sessionResult.storage;
    const changes = [
      {
        storage: localResult.storage,
        key: keys.profiles,
        value: JSON.stringify(profiles),
      },
      {
        storage: localResult.storage,
        key: keys.activeProfileId,
        value: activeProfileId || "",
      },
    ];
    if (clearConnection) {
      changes.push(
        {
          storage: localResult.storage,
          key: keys.connected,
          value: null,
        },
        {
          storage: sessionStorage,
          key: keys.connected,
          value: null,
        },
      );
    }
    return commitChanges(localResult.storage, sessionStorage, changes);
  }

  function saveProfile(value, profileId = "") {
    const state = getState();
    if (state.storageError) {
      return { profile: null, error: state.storageError };
    }
    const source = value && typeof value === "object" ? value : {};
    const requestedId = String(profileId || source.id || "").trim();
    const existingIndex = requestedId
      ? state.profiles.findIndex((profile) => profile.id === requestedId)
      : -1;
    if (requestedId && existingIndex < 0 && source.allowCreate !== true) {
      return {
        profile: null,
        error: createValidationError("要修改的 API 配置档案不存在。"),
      };
    }

    const usedIds = new Set(state.profiles.map((profile) => profile.id));
    if (existingIndex >= 0) {
      usedIds.delete(state.profiles[existingIndex].id);
    }
    const normalized = normalizeProfile(
      {
        ...source,
        id:
          existingIndex >= 0
            ? state.profiles[existingIndex].id
            : source.id,
      },
      existingIndex >= 0 ? existingIndex : state.profiles.length,
      usedIds,
    );
    normalized.name = createUniqueName(
      normalized.name,
      state.profiles,
      existingIndex >= 0 ? state.profiles[existingIndex].id : "",
    );

    const nextProfiles = state.profiles.slice();
    if (existingIndex >= 0) {
      nextProfiles[existingIndex] = normalized;
    } else {
      nextProfiles.push(normalized);
    }
    const error = writeProfileState(nextProfiles, normalized.id);
    return {
      profile: error ? null : normalized,
      activeProfileId: error ? state.activeProfileId : normalized.id,
      error,
    };
  }

  function activateProfile(profileId) {
    const state = getState();
    if (state.storageError) return { profile: null, error: state.storageError };
    const id = String(profileId || "").trim();
    const profile = state.profiles.find((item) => item.id === id);
    if (!profile) {
      return {
        profile: null,
        error: createValidationError("要切换的 API 配置档案不存在。"),
      };
    }
    if (state.activeProfileId === profile.id) {
      return { profile, error: null };
    }

    const localResult = resolveStorage("localStorage");
    if (localResult.error) return { profile: null, error: localResult.error };
    const sessionResult = resolveStorage("sessionStorage");
    const sessionStorage =
      sessionResult.error ? null : sessionResult.storage;
    const error = commitChanges(localResult.storage, sessionStorage, [
      {
        storage: localResult.storage,
        key: keys.activeProfileId,
        value: profile.id,
      },
      {
        storage: localResult.storage,
        key: keys.connected,
        value: null,
      },
      {
        storage: sessionStorage,
        key: keys.connected,
        value: null,
      },
    ]);
    return { profile: error ? null : profile, error };
  }

  function deleteProfile(profileId) {
    const state = getState();
    if (state.storageError) {
      return { profiles: state.profiles, error: state.storageError };
    }
    const id = String(profileId || "").trim();
    const deletedIndex = state.profiles.findIndex(
      (profile) => profile.id === id,
    );
    if (deletedIndex < 0) {
      return {
        profiles: state.profiles,
        error: createValidationError("要删除的 API 配置档案不存在。"),
      };
    }
    const deletingActive = state.activeProfileId === id;
    const nextProfiles = state.profiles.filter((profile) => profile.id !== id);
    const nextActiveProfile = deletingActive
      ? nextProfiles[Math.min(deletedIndex, nextProfiles.length - 1)] || null
      : selectActiveProfile(nextProfiles, state.activeProfileId);
    const error = writeProfileState(
      nextProfiles,
      nextActiveProfile?.id || "",
      { clearConnection: deletingActive },
    );
    return {
      profiles: error ? state.profiles : nextProfiles,
      activeProfileId: error
        ? state.activeProfileId
        : nextActiveProfile?.id || "",
      activeProfile: error ? state.activeProfile : nextActiveProfile,
      error,
    };
  }

  function clearAllProfiles() {
    const localResult = resolveStorage("localStorage");
    if (localResult.error) return localResult.error;
    const sessionResult = resolveStorage("sessionStorage");
    const sessionStorage =
      sessionResult.error ? null : sessionResult.storage;
    const changes = [
      {
        storage: localResult.storage,
        key: keys.profiles,
        value: "[]",
      },
      {
        storage: localResult.storage,
        key: keys.activeProfileId,
        value: "",
      },
      {
        storage: localResult.storage,
        key: keys.connected,
        value: null,
      },
      ...legacyApiKeys.map((key) => ({
        storage: localResult.storage,
        key,
        value: null,
      })),
      ...legacyApiKeys.map((key) => ({
        storage: sessionStorage,
        key,
        value: null,
      })),
    ];
    return commitChanges(localResult.storage, sessionStorage, changes);
  }

  function setConnected(connected) {
    const state = getState();
    if (state.storageError) return state.storageError;
    if (connected && !state.activeProfile) {
      return createValidationError("请先保存一份 API 配置档案。");
    }
    const localResult = resolveStorage("localStorage");
    if (localResult.error) return localResult.error;
    const sessionResult = resolveStorage("sessionStorage");
    const sessionStorage =
      sessionResult.error ? null : sessionResult.storage;
    return commitChanges(localResult.storage, sessionStorage, [
      {
        storage: localResult.storage,
        key: keys.connected,
        value: connected ? "true" : null,
      },
      {
        storage: sessionStorage,
        key: keys.connected,
        value: null,
      },
    ]);
  }

  function readActiveSettings() {
    const state = getState();
    const profile = state.activeProfile;
    return {
      profileId: profile?.id || "",
      profileName: profile?.name || "",
      apiProvider: profile?.provider || defaultApiProvider,
      endpoint: profile?.endpoint || "",
      apiUrl: profile?.endpoint || "",
      modelName: profile?.modelName || "",
      apiKey: profile?.apiKey || "",
      connected: state.connected,
      storageError: state.storageError,
    };
  }

  function saveActiveSettings(value) {
    const source = value && typeof value === "object" ? value : {};
    const state = getState();
    if (state.storageError) return state.storageError;
    const result = saveProfile(
      {
        name:
          source.profileName ||
          state.activeProfile?.name ||
          `${providerLabels[normalizeApiProvider(source.apiProvider)]} 默认配置`,
        provider: source.apiProvider,
        endpoint: source.endpoint ?? source.apiUrl,
        modelName: source.modelName,
        apiKey: source.apiKey,
        allowCreate: true,
      },
      state.activeProfile?.id || "",
    );
    return result.error;
  }

  window.PocketLabApiProfiles = Object.freeze({
    keys,
    legacyApiKeys,
    apiProviders,
    providerLabels,
    defaultApiProvider,
    normalizeApiProvider,
    createProfileId,
    getState,
    saveProfile,
    activateProfile,
    deleteProfile,
    clearAllProfiles,
    setConnected,
    readActiveSettings,
    saveActiveSettings,
  });
})();
