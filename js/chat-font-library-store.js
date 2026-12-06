"use strict";

(() => {
  const APP_ID = "beautify.chat-font-library.v1";
  const VERSION = 1;
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const MAX_URL_LENGTH = 4096;
  const MAX_NAME_LENGTH = 64;
  const MAX_FONTS = 40;
  const ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;
  const BASE64_PATTERN = /^[a-zA-Z0-9+/]*={0,2}$/;
  const DATA_URL_PATTERN =
    /^data:font\/(ttf|woff2);base64,([a-zA-Z0-9+/]*={0,2})$/i;

  const DEFAULTS = Object.freeze({
    version: VERSION,
    activeFontId: "",
    fonts: Object.freeze([]),
  });

  function createFontError(title, message, nextStep, code) {
    const error = new Error(message);
    error.name = "FontLibraryError";
    error.title = title;
    error.nextStep = nextStep;
    error.code = code || "font_library_error";
    return error;
  }

  function createId() {
    const random = Math.random().toString(36).slice(2, 10);
    return `font-${Date.now().toString(36)}-${random}`;
  }

  function normalizeId(value) {
    const id = typeof value === "string" ? value.trim() : "";
    return ID_PATTERN.test(id) ? id : "";
  }

  function normalizeName(value, fallback) {
    const name = String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_NAME_LENGTH);
    return name || fallback || "未命名字体";
  }

  function normalizeUrl(value) {
    const raw = typeof value === "string" ? value.trim() : "";
    if (!raw || raw.length > MAX_URL_LENGTH) {
      throw createFontError(
        "字体链接格式不正确",
        raw
          ? "字体链接过长，浏览器无法可靠保存。"
          : "请先填写字体文件的 HTTP 或 HTTPS 直链。",
        "链接应直接指向 .ttf 或 .woff2 字体文件，而不是网页或字体介绍页。",
        "invalid_font_url",
      );
    }

    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw createFontError(
        "字体链接格式不正确",
        "链接不是完整网址，可能缺少 https:// 或格式有误。",
        "补全协议后重试，例如 https://example.com/font.woff2。",
        "invalid_font_url",
      );
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw createFontError(
        "字体链接协议不受支持",
        `当前链接使用 ${parsed.protocol || "未知"} 协议。`,
        "只支持 HTTP 或 HTTPS 直链；也可以改用本地字体文件上传。",
        "unsupported_font_url_protocol",
      );
    }
    return parsed.href;
  }

  function detectUrlFormat(url) {
    try {
      return (
        new URL(url).pathname.toLowerCase().match(/\.(woff2|ttf)$/)?.[1] ||
        "url"
      );
    } catch {
      return "url";
    }
  }

  function parseFontNameFromUrl(value) {
    try {
      const parsed = new URL(value);
      const segments = parsed.pathname.split("/").filter(Boolean);
      const rawName = segments.length
        ? decodeURIComponent(segments[segments.length - 1])
        : parsed.hostname;
      return normalizeName(
        rawName.replace(/\.(?:woff2|ttf)$/i, "").replace(/[_-]+/g, " "),
        parsed.hostname || "链接字体",
      );
    } catch {
      return "链接字体";
    }
  }

  function estimateBase64Bytes(base64) {
    const normalized = String(base64 || "");
    if (
      !normalized ||
      normalized.length % 4 !== 0 ||
      !BASE64_PATTERN.test(normalized)
    ) {
      return Number.NaN;
    }
    const padding = normalized.endsWith("==")
      ? 2
      : normalized.endsWith("=")
        ? 1
        : 0;
    return Math.floor((normalized.length * 3) / 4) - padding;
  }

  function normalizeFileData(value) {
    const raw = typeof value === "string" ? value.trim() : "";
    const match = raw.match(DATA_URL_PATTERN);
    if (!match) {
      throw createFontError(
        "字体文件数据无效",
        "保存内容不是浏览器读取到的 Base64 字体文件。",
        "请重新点击“上传字体文件”，选择 .ttf 或 .woff2 文件。",
        "invalid_font_file_data",
      );
    }

    const format = match[1].toLowerCase();
    const base64 = match[2];
    const bytes = estimateBase64Bytes(base64);
    if (!Number.isFinite(bytes) || bytes <= 0) {
      throw createFontError(
        "字体文件数据无效",
        "字体文件的 Base64 数据不完整或已经损坏。",
        "请重新选择原字体文件；如果仍然失败，先换一个字体文件测试。",
        "invalid_font_file_data",
      );
    }
    if (bytes > MAX_FILE_BYTES) {
      throw createFontError(
        "字体文件过大",
        `字体文件约 ${(bytes / 1024 / 1024).toFixed(1)} MB，超过 8 MB 上限。`,
        "请换较小的字体文件，或先转换成 WOFF2 后再上传。",
        "font_file_too_large",
      );
    }

    return {
      value: `data:font/${format};base64,${base64}`,
      format,
    };
  }

  function normalizeFont(record, now = Date.now()) {
    if (!record || typeof record !== "object") return null;
    const id = normalizeId(record.id);
    if (!id) return null;
    const sourceType = String(record.sourceType || "").trim().toLowerCase();
    if (sourceType !== "url" && sourceType !== "file") return null;

    try {
      let value = "";
      let format = "";
      if (sourceType === "url") {
        value = normalizeUrl(record.value);
        const storedFormat = String(record.format || "").toLowerCase();
        format = ["ttf", "woff2"].includes(storedFormat)
          ? storedFormat
          : detectUrlFormat(value);
      } else {
        const file = normalizeFileData(record.value);
        value = file.value;
        format = file.format;
      }

      return {
        id,
        name: normalizeName(
          record.name,
          sourceType === "url"
            ? parseFontNameFromUrl(value)
            : `本地字体（${format.toUpperCase()}）`,
        ),
        sourceType,
        value,
        format,
        createdAt:
          Number.isFinite(Number(record.createdAt)) &&
          Number(record.createdAt) > 0
            ? Number(record.createdAt)
            : now,
      };
    } catch {
      return null;
    }
  }

  function sourceKey(font) {
    return `${font.sourceType}:${font.value}`;
  }

  function sanitize(value, now = Date.now()) {
    const source = value && typeof value === "object" ? value : {};
    const records = Array.isArray(source.fonts) ? source.fonts : [];
    const seenIds = new Set();
    const seenSources = new Set();
    const fonts = [];

    for (const record of records) {
      if (fonts.length >= MAX_FONTS) break;
      const font = normalizeFont(record, now);
      if (!font || seenIds.has(font.id) || seenSources.has(sourceKey(font))) {
        continue;
      }
      seenIds.add(font.id);
      seenSources.add(sourceKey(font));
      fonts.push(font);
    }

    const requestedActiveId = normalizeId(source.activeFontId);
    const activeFontId = fonts.some((font) => font.id === requestedActiveId)
      ? requestedActiveId
      : "";

    return {
      version: VERSION,
      activeFontId,
      fonts,
    };
  }

  function createFontRecord(input, now = Date.now()) {
    const source = input && typeof input === "object" ? input : {};
    const sourceType = String(source.sourceType || "").trim().toLowerCase();
    if (sourceType !== "url" && sourceType !== "file") {
      throw createFontError(
        "字体来源不受支持",
        "字体只能来自 HTTP/HTTPS 链接或本地上传。",
        "检查链接后重试，或改用“上传字体文件”。",
        "unsupported_font_source",
      );
    }

    const record = normalizeFont(
      {
        ...source,
        id: normalizeId(source.id) || createId(),
        sourceType,
        createdAt: source.createdAt || now,
      },
      now,
    );
    if (!record) {
      throw createFontError(
        "字体记录无法保存",
        "字体链接或文件数据没有通过格式检查。",
        "确认链接是直接字体文件；本地上传仅支持 .ttf 或 .woff2。",
        "invalid_font_record",
      );
    }
    return record;
  }

  function uniqueFontId(data, requestedId) {
    const ids = new Set(data.fonts.map((font) => font.id));
    let id = normalizeId(requestedId);
    while (!id || ids.has(id)) id = createId();
    return id;
  }

  function addFont(value, input, now = Date.now()) {
    const data = sanitize(value, now);
    const candidate = createFontRecord(input, now);
    const existing = data.fonts.find(
      (font) => sourceKey(font) === sourceKey(candidate),
    );
    if (existing) {
      return {
        data,
        font: existing,
        duplicate: true,
      };
    }
    if (data.fonts.length >= MAX_FONTS) {
      throw createFontError(
        "字体库已满",
        `最多保存 ${MAX_FONTS} 个字体。`,
        "请先从字体库删除不再使用的字体，再导入新字体。",
        "font_library_full",
      );
    }

    const font = {
      ...candidate,
      id: uniqueFontId(data, candidate.id),
    };
    return {
      data: sanitize(
        {
          ...data,
          fonts: [...data.fonts, font],
        },
        now,
      ),
      font,
      duplicate: false,
    };
  }

  function removeFont(value, fontId, now = Date.now()) {
    const data = sanitize(value, now);
    const id = normalizeId(fontId);
    return sanitize(
      {
        ...data,
        fonts: data.fonts.filter((font) => font.id !== id),
        activeFontId: data.activeFontId === id ? "" : data.activeFontId,
      },
      now,
    );
  }

  function setActiveFont(value, fontId, now = Date.now()) {
    const data = sanitize(value, now);
    const id = normalizeId(fontId);
    return sanitize(
      {
        ...data,
        activeFontId: data.fonts.some((font) => font.id === id) ? id : "",
      },
      now,
    );
  }

  function getActiveFont(value) {
    const data = sanitize(value);
    return data.fonts.find((font) => font.id === data.activeFontId) || null;
  }

  function requireStorage() {
    const storage = window.PocketLabStorage;
    if (
      !storage ||
      typeof storage.getAppData !== "function" ||
      typeof storage.saveAppData !== "function"
    ) {
      throw new Error("聊天字体库需要的本机存储还没有准备好。");
    }
    return storage;
  }

  async function load() {
    const record = await requireStorage().getAppData(APP_ID);
    return sanitize(record && record.data);
  }

  async function save(value) {
    const normalized = sanitize(value);
    await requireStorage().saveAppData(APP_ID, normalized);
    return normalized;
  }

  window.PocketLabChatFontStore = {
    APP_ID,
    VERSION,
    MAX_FILE_BYTES,
    MAX_FONTS,
    DEFAULTS,
    createFontError,
    createFontRecord,
    createId,
    detectUrlFormat,
    estimateBase64Bytes,
    getActiveFont,
    normalizeFileData,
    normalizeFont,
    normalizeUrl,
    parseFontNameFromUrl,
    sanitize,
    sourceKey,
    addFont,
    removeFont,
    setActiveFont,
    load,
    save,
  };
})();
