"use strict";

((root, factory) => {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabAppIconModel = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const STORAGE_KEY = "home-screen.app-icons.v1";
  const VERSION = 1;
  const MAX_NAME_LENGTH = 20;
  const APPS = Object.freeze([
    Object.freeze({
      id: "chat",
      defaultName: "对话",
      defaultIcon: "message-circle",
      imageId: "app-icon-chat",
    }),
    Object.freeze({
      id: "sms",
      defaultName: "短信",
      defaultIcon: "message-square-text",
      imageId: "app-icon-sms",
    }),
    Object.freeze({
      id: "world-books",
      defaultName: "世界书",
      defaultIcon: "book-open",
      imageId: "app-icon-world-books",
    }),
    Object.freeze({
      id: "settings",
      defaultName: "设置",
      defaultIcon: "settings",
      imageId: "app-icon-settings",
    }),
    Object.freeze({
      id: "memory",
      defaultName: "记忆",
      defaultIcon: "sparkles",
      imageId: "app-icon-memory",
    }),
    Object.freeze({
      id: "favorites",
      defaultName: "收藏",
      defaultIcon: "bookmark",
      imageId: "app-icon-favorites",
    }),
    Object.freeze({
      id: "self-profile",
      defaultName: "我",
      defaultIcon: "user-round",
      imageId: "app-icon-self-profile",
    }),
  ]);
  const APP_MAP = new Map(APPS.map((app) => [app.id, app]));

  function getApp(appId) {
    return APP_MAP.get(String(appId || "").trim()) || null;
  }

  function listApps() {
    return APPS.slice();
  }

  function imageIdFor(appId) {
    return getApp(appId)?.imageId || "";
  }

  function cleanNameText(value) {
    return String(value ?? "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function countCharacters(value) {
    return Array.from(cleanNameText(value)).length;
  }

  function normalizeName(value, fallback = "") {
    const text = cleanNameText(value) || cleanNameText(fallback);
    return Array.from(text).slice(0, MAX_NAME_LENGTH).join("");
  }

  function validateAppName(value) {
    const text = cleanNameText(value);
    if (!text) {
      throw new Error("APP 名称不能为空。");
    }
    if (countCharacters(text) > MAX_NAME_LENGTH) {
      throw new Error(`APP 名称最多 ${MAX_NAME_LENGTH} 个字符。`);
    }
    return text;
  }

  function createEmptyMetadata() {
    const apps = {};
    APPS.forEach((app) => {
      apps[app.id] = {
        name: app.defaultName,
        imageId: "",
      };
    });
    return {
      version: VERSION,
      apps,
    };
  }

  function normalizeMetadata(value) {
    const source = value && typeof value === "object" ? value : {};
    const sourceApps =
      source.apps && typeof source.apps === "object" && !Array.isArray(source.apps)
        ? source.apps
        : source;
    const metadata = createEmptyMetadata();

    APPS.forEach((app) => {
      const entry =
        sourceApps[app.id] &&
        typeof sourceApps[app.id] === "object" &&
        !Array.isArray(sourceApps[app.id])
          ? sourceApps[app.id]
          : {};
      const requestedImageId =
        typeof entry.imageId === "string" ? entry.imageId.trim() : "";
      metadata.apps[app.id] = {
        name: normalizeName(entry.name, app.defaultName),
        imageId: requestedImageId === app.imageId ? app.imageId : "",
      };
    });

    return metadata;
  }

  function getAppState(value, appId) {
    const app = getApp(appId);
    if (!app) return null;
    return normalizeMetadata(value).apps[app.id];
  }

  function setAppName(value, appId, name) {
    const app = getApp(appId);
    if (!app) {
      throw new Error("无法修改未知 APP 的名称。");
    }
    const metadata = normalizeMetadata(value);
    metadata.apps[app.id].name = validateAppName(name);
    return metadata;
  }

  function setAppImage(value, appId, imageId) {
    const app = getApp(appId);
    if (!app) {
      throw new Error("无法修改未知 APP 的图标。");
    }
    const normalizedImageId = typeof imageId === "string" ? imageId.trim() : "";
    if (normalizedImageId && normalizedImageId !== app.imageId) {
      throw new Error("APP 图标必须使用固定编号保存。");
    }
    const metadata = normalizeMetadata(value);
    metadata.apps[app.id].imageId = normalizedImageId;
    return metadata;
  }

  return Object.freeze({
    STORAGE_KEY,
    VERSION,
    MAX_NAME_LENGTH,
    APPS,
    getApp,
    listApps,
    imageIdFor,
    countCharacters,
    normalizeName,
    validateAppName,
    createEmptyMetadata,
    normalizeMetadata,
    getAppState,
    setAppName,
    setAppImage,
  });
});
