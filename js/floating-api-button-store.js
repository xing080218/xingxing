"use strict";

(() => {
  const keys = Object.freeze({
    imageUrl: "pocket-lab-floating-api-image-url",
    scale: "pocket-lab-floating-api-scale",
    position: "pocket-lab-floating-api-position",
    color: "pocket-lab-floating-api-color",
  });
  const defaultColor = "#101518";
  const scaleBounds = Object.freeze({
    min: 0.6,
    max: 1.4,
  });
  const defaultPosition = Object.freeze({
    x: 0.92,
    y: 0.82,
  });
  const defaultSettings = Object.freeze({
    imageUrl: "",
    scale: 1,
    position: defaultPosition,
    color: "",
  });

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function normalizeImageUrl(value) {
    return String(value ?? "").trim().slice(0, 4096);
  }

  function isSupportedImageUrl(value) {
    const url = normalizeImageUrl(value);
    if (!url) return false;
    if (url.startsWith("//")) return false;
    const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(url);
    if (!schemeMatch) return true;
    return ["http", "https"].includes(schemeMatch[1].toLowerCase());
  }

  function normalizeScale(value) {
    if (value === null || value === undefined || value === "") {
      return defaultSettings.scale;
    }
    const number = Number(value);
    if (!Number.isFinite(number)) return defaultSettings.scale;
    return clamp(number, scaleBounds.min, scaleBounds.max);
  }

  function normalizeColor(value) {
    const color = String(value ?? "").trim().toUpperCase();
    return /^#[0-9A-F]{6}$/.test(color) ? color : "";
  }

  function normalizePosition(value) {
    const source =
      value && typeof value === "object" && !Array.isArray(value)
        ? value
        : {};
    const normalizeCoordinate = (coordinate, fallback) => {
      if (
        coordinate === null ||
        coordinate === undefined ||
        coordinate === ""
      ) {
        return fallback;
      }
      const number = Number(coordinate);
      return Number.isFinite(number)
        ? clamp(number, 0, 1)
        : fallback;
    };
    return {
      x: normalizeCoordinate(source.x, defaultSettings.position.x),
      y: normalizeCoordinate(source.y, defaultSettings.position.y),
    };
  }

  function resolveStorage(storage) {
    try {
      const target = storage || window.localStorage;
      if (
        !target ||
        typeof target.getItem !== "function" ||
        typeof target.setItem !== "function" ||
        typeof target.removeItem !== "function"
      ) {
        throw new Error("浏览器没有提供可用的本地存储。");
      }
      return { storage: target, error: null };
    } catch (error) {
      return { storage: null, error };
    }
  }

  function readText(storage, key) {
    try {
      return {
        value: storage.getItem(key),
        error: null,
      };
    } catch (error) {
      return {
        value: null,
        error,
      };
    }
  }

  function parsePosition(value) {
    if (!value) return defaultSettings.position;
    try {
      return normalizePosition(JSON.parse(value));
    } catch {
      return defaultSettings.position;
    }
  }

  function readSettings(storage) {
    const resolved = resolveStorage(storage);
    if (resolved.error) {
      return {
        ...defaultSettings,
        position: { ...defaultSettings.position },
        storageError: resolved.error,
      };
    }

    const urlResult = readText(resolved.storage, keys.imageUrl);
    const scaleResult = readText(resolved.storage, keys.scale);
    const positionResult = readText(resolved.storage, keys.position);
    const colorResult = readText(resolved.storage, keys.color);
    return {
      imageUrl: normalizeImageUrl(urlResult.value),
      scale: normalizeScale(scaleResult.value),
      position: parsePosition(positionResult.value),
      color: normalizeColor(colorResult.value),
      storageError:
        urlResult.error ||
        scaleResult.error ||
        positionResult.error ||
        colorResult.error ||
        null,
    };
  }

  function writeRaw(storage, key, value) {
    const resolved = resolveStorage(storage);
    if (resolved.error) return resolved.error;
    try {
      if (value === null) {
        resolved.storage.removeItem(key);
      } else {
        resolved.storage.setItem(key, value);
      }
      return null;
    } catch (error) {
      return error;
    }
  }

  function saveImageUrl(imageUrl, storage) {
    const normalized = normalizeImageUrl(imageUrl);
    return writeRaw(storage, keys.imageUrl, normalized || null);
  }

  function saveScale(scale, storage) {
    return writeRaw(
      storage,
      keys.scale,
      String(normalizeScale(scale)),
    );
  }

  function savePosition(position, storage) {
    return writeRaw(
      storage,
      keys.position,
      JSON.stringify(normalizePosition(position)),
    );
  }

  function saveColor(color, storage) {
    const normalized = normalizeColor(color);
    return writeRaw(storage, keys.color, normalized || null);
  }

  window.PocketLabFloatingApiButtonStore = {
    keys,
    defaultColor,
    scaleBounds,
    defaultSettings,
    normalizeImageUrl,
    isSupportedImageUrl,
    normalizeScale,
    normalizeColor,
    normalizePosition,
    readSettings,
    saveImageUrl,
    saveScale,
    savePosition,
    saveColor,
  };
})();
