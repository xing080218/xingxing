"use strict";

(() => {
  const root = window;
  const store = root.PocketLabChatFontStore;
  const CHAT_FONT_VARIABLE = "--chat-custom-font-family";
  const LOAD_TIMEOUT_MS = 15000;

  const state = {
    initialized: false,
    data: null,
    busy: false,
    operationChain: Promise.resolve(),
    loadedFonts: new Map(),
    loadGeneration: 0,
    loadAllPromise: null,
    onError: null,
    onSaved: null,
    elements: {},
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    [
      "font-library-url",
      "font-library-import-url",
      "font-library-upload",
      "font-library-file",
      "font-library-list",
      "font-library-reset",
      "font-library-status",
      "font-library-status-title",
      "font-library-status-message",
    ].forEach((id) => {
      state.elements[id] = byId(id);
    });
  }

  function setStatus(kind, title, message) {
    const status = state.elements["font-library-status"];
    if (!status) return;
    status.dataset.state = kind;
    status.setAttribute("aria-busy", String(kind === "working"));
    if (state.elements["font-library-status-title"]) {
      state.elements["font-library-status-title"].textContent = title;
    }
    if (state.elements["font-library-status-message"]) {
      state.elements["font-library-status-message"].textContent = message;
    }
  }

  function setBusy(busy) {
    state.busy = busy;
    ["font-library-url", "font-library-import-url", "font-library-upload", "font-library-reset"].forEach(
      (id) => {
        if (state.elements[id]) state.elements[id].disabled = busy;
      },
    );
    if (state.elements["font-library-list"]) {
      state.elements["font-library-list"]
        .querySelectorAll("button")
        .forEach((button) => {
          button.disabled = busy;
        });
    }
    if (state.elements["font-library-import-url"]) {
      state.elements["font-library-import-url"].textContent = busy
        ? "处理中"
        : "导入链接";
    }
  }

  function runExclusive(task) {
    const operation = state.operationChain.then(task, task);
    state.operationChain = operation.catch(() => {});
    return operation;
  }

  function formatErrorDetail(error) {
    const detail =
      error && typeof error === "object" && "message" in error
        ? error.message
        : error;
    return String(detail || "浏览器没有返回详细原因。")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);
  }

  function storageDescription(error, action) {
    if (
      root.PocketLabStorage &&
      typeof root.PocketLabStorage.describeError === "function"
    ) {
      return root.PocketLabStorage.describeError(error, action);
    }
    return {
      title: `${action || "保存字体"}失败`,
      message: formatErrorDetail(error),
      nextStep:
        "先刷新页面重试；如果仍然失败，请先导出备份，不要清理浏览器站点数据。",
    };
  }

  function showError(error, action) {
    const isFontError =
      error &&
      error.name === "FontLibraryError" &&
      error.title &&
      error.nextStep;
    if (isFontError) {
      setStatus(
        "error",
        error.title,
        `${formatErrorDetail(error)} ${error.nextStep}`.trim(),
      );
      return;
    }

    const description = storageDescription(error, action);
    setStatus(
      "error",
      description.title,
      `${description.message} ${description.nextStep || ""}`.trim(),
    );
    if (typeof state.onError === "function") {
      state.onError(error, action, "chat-font-library");
    }
  }

  function notifySaved(title, message) {
    setStatus("success", title, message);
    if (typeof state.onSaved === "function") state.onSaved();
  }

  function fontFamilyName(fontId) {
    return `PocketLabUserFont-${fontId}`;
  }

  function fontStack(fontId) {
    return `"${fontFamilyName(fontId)}"`;
  }

  function loadedEntry(fontId) {
    return state.loadedFonts.get(fontId) || null;
  }

  function removeLoadedFont(fontId, entry) {
    const current = entry || loadedEntry(fontId);
    if (current?.face && document.fonts?.delete) {
      try {
        document.fonts.delete(current.face);
      } catch {
        // A failed FontFace is already absent from the document font set.
      }
    }
    state.loadedFonts.delete(fontId);
  }

  function clearLoadedFonts() {
    for (const [fontId, entry] of state.loadedFonts.entries()) {
      removeLoadedFont(fontId, entry);
    }
    state.loadedFonts.clear();
    document.documentElement.style.removeProperty(CHAT_FONT_VARIABLE);
  }

  function dataUrlToArrayBuffer(dataUrl) {
    const commaIndex = String(dataUrl || "").indexOf(",");
    if (commaIndex < 0) {
      throw new Error("字体文件 Base64 数据缺少分隔符。");
    }
    const base64 = dataUrl.slice(commaIndex + 1);
    let binary;
    try {
      binary = atob(base64);
    } catch {
      throw new Error("字体文件 Base64 数据无法解码。");
    }
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes.buffer;
  }

  function withTimeout(promise, fontName) {
    let timer = null;
    const timeout = new Promise((_, reject) => {
      timer = window.setTimeout(() => {
        reject(
          new Error(`字体“${fontName}”在 15 秒内没有加载完成。`),
        );
      }, LOAD_TIMEOUT_MS);
    });
    return Promise.race([promise, timeout]).finally(() => {
      window.clearTimeout(timer);
    });
  }

  function fontSource(font) {
    if (font.sourceType === "file") {
      return dataUrlToArrayBuffer(font.value);
    }
    const formatHint =
      font.format === "woff2"
        ? ' format("woff2")'
        : font.format === "ttf"
          ? ' format("truetype")'
          : "";
    return `url(${JSON.stringify(font.value)})${formatHint}`;
  }

  function wrapFontLoadError(error, font) {
    if (error?.name === "FontLibraryError") return error;
    const detail = formatErrorDetail(error);
    if (font.sourceType === "url") {
      return store.createFontError(
        "链接字体加载失败",
        `浏览器无法读取“${font.name}”：${detail}`,
        "常见原因是跨域 CORS、链接 404、文件损坏或链接不是直接字体文件。请改用 HTTPS 直链，或优先上传本地 .ttf/.woff2 文件。",
        "font_url_load_failed",
      );
    }
    return store.createFontError(
      "字体文件无法使用",
      `浏览器无法解析“${font.name}”：${detail}`,
      "请重新选择有效的 .ttf 或 .woff2 文件；如果文件已损坏，换一个字体文件后重试。",
      "font_file_load_failed",
    );
  }

  async function loadFont(font, options = {}) {
    const current = loadedEntry(font.id);
    if (current?.status === "loaded" && !options.force) {
      return current;
    }
    if (current?.status === "loading" && current.promise) {
      return current.promise;
    }
    if (current?.status === "failed" && !options.force) {
      throw current.error;
    }

    if (
      typeof FontFace !== "function" ||
      !document.fonts ||
      typeof document.fonts.add !== "function"
    ) {
      throw store.createFontError(
        "当前浏览器不支持自定义字体",
        "浏览器没有提供 FontFace 字体加载能力。",
        "请更新 Safari、Chrome 或 Edge 后重新打开本页。",
        "font_face_unsupported",
      );
    }

    const family = fontFamilyName(font.id);
    const promise = (async () => {
      const face = new FontFace(family, fontSource(font), {
        display: "swap",
        style: "normal",
        weight: "400",
      });
      const loaded = await withTimeout(face.load(), font.name);
      document.fonts.add(loaded);
      const entry = {
        status: "loaded",
        face: loaded,
        family,
      };
      state.loadedFonts.set(font.id, entry);
      return entry;
    })().catch((error) => {
      const wrapped = wrapFontLoadError(error, font);
      state.loadedFonts.set(font.id, {
        status: "failed",
        error: wrapped,
        family,
      });
      throw wrapped;
    });

    state.loadedFonts.set(font.id, {
      status: "loading",
      promise,
      family,
    });
    return promise;
  }

  function applyActiveFont() {
    const active = state.data ? store.getActiveFont(state.data) : null;
    if (!active) {
      document.documentElement.style.removeProperty(CHAT_FONT_VARIABLE);
      return false;
    }
    const entry = loadedEntry(active.id);
    if (entry?.status !== "loaded") {
      document.documentElement.style.removeProperty(CHAT_FONT_VARIABLE);
      return false;
    }
    document.documentElement.style.setProperty(
      CHAT_FONT_VARIABLE,
      fontStack(active.id),
    );
    return true;
  }

  function createButton(className, text) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    return button;
  }

  function renderList() {
    const list = state.elements["font-library-list"];
    if (!list || !state.data) return;
    list.replaceChildren();

    if (!state.data.fonts.length) {
      const empty = document.createElement("p");
      empty.className = "font-library-empty";
      empty.textContent =
        "还没有保存字体。可以导入字体链接，或上传本机 .ttf/.woff2 文件。";
      list.append(empty);
      if (state.elements["font-library-reset"]) {
        state.elements["font-library-reset"].disabled = true;
      }
      return;
    }

    if (state.elements["font-library-reset"]) {
      state.elements["font-library-reset"].disabled =
        !state.data.activeFontId || state.busy;
    }

    state.data.fonts.forEach((font) => {
      const active = font.id === state.data.activeFontId;
      const entry = loadedEntry(font.id);
      const item = document.createElement("div");
      item.className = "font-library-item";
      item.classList.toggle("is-active", active);
      item.dataset.fontId = font.id;

      const applyButton = document.createElement("button");
      applyButton.type = "button";
      applyButton.className = "font-library-apply";
      applyButton.dataset.fontApply = font.id;
      applyButton.setAttribute("aria-pressed", String(active));
      applyButton.disabled = state.busy;

      const name = document.createElement("span");
      name.className = "font-library-name";
      name.textContent = font.name;
      if (entry?.status === "loaded") {
        name.style.fontFamily = fontStack(font.id);
      }

      const meta = document.createElement("span");
      meta.className = "font-library-meta";
      const sourceLabel =
        font.sourceType === "file" ? "本地上传" : "链接字体";
      const statusLabel =
        entry?.status === "loaded"
          ? active
            ? "正在使用"
            : "点击应用"
          : entry?.status === "failed"
            ? "加载失败，点击重试"
            : "正在加载";
      meta.textContent = `${sourceLabel} · ${statusLabel}`;
      applyButton.append(name, meta);

      const deleteButton = createButton("font-library-delete", "删除");
      deleteButton.dataset.fontDelete = font.id;
      deleteButton.disabled = state.busy;
      deleteButton.setAttribute(
        "aria-label",
        `从字体库删除 ${font.name}`,
      );

      item.append(applyButton, deleteButton);
      list.append(item);
    });
  }

  async function persist(nextData, title, message) {
    try {
      const saved = await store.save(nextData);
      state.data = saved;
      applyActiveFont();
      renderList();
      notifySaved(title, message);
      return saved;
    } catch (error) {
      showError(error, "保存聊天字体库");
      throw error;
    }
  }

  async function applyFontById(fontId) {
    const font = state.data?.fonts.find((item) => item.id === fontId);
    if (!font) return;

    setBusy(true);
    setStatus(
      "working",
      "正在应用字体",
      `正在加载“${font.name}”并更新聊天气泡文字。`,
    );
    try {
      await loadFont(font, { force: true });
      await persist(
        store.setActiveFont(state.data, font.id),
        "聊天字体已更换",
        `“${font.name}”已应用到线上和线下聊天气泡。`,
      );
    } catch (error) {
      if (error?.name !== "FontLibraryError") {
        showError(error, "应用聊天字体");
      } else {
        showError(error, "应用聊天字体");
      }
    } finally {
      setBusy(false);
      renderList();
    }
  }

  async function deleteFont(fontId) {
    const font = state.data?.fonts.find((item) => item.id === fontId);
    if (!font) return;

    setBusy(true);
    setStatus(
      "working",
      "正在删除字体",
      "如果删除的是当前字体，聊天气泡会恢复为默认样式。",
    );
    try {
      removeLoadedFont(font.id);
      const nextData = store.removeFont(state.data, font.id);
      await persist(
        nextData,
        "字体已删除",
        `“${font.name}”已从字体库删除。`,
      );
    } catch {
      void restoreActiveFont();
    } finally {
      setBusy(false);
      renderList();
    }
  }

  async function resetFont() {
    setBusy(true);
    setStatus(
      "working",
      "正在恢复默认字体",
      "聊天气泡会立即恢复为页面默认字体，字体库中的文件仍会保留。",
    );
    try {
      await persist(
        store.setActiveFont(state.data, ""),
        "已恢复默认字体",
        "聊天气泡已恢复默认；字体库中的文件仍然保留。",
      );
    } catch {
      // persist() already explains the failure.
    } finally {
      setBusy(false);
      renderList();
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => {
        reject(
          store.createFontError(
            "字体文件读取失败",
            "FileReader 没有读取到完整文件。",
            "请关闭占用该文件的程序，重新点击“上传字体文件”选择一次。",
            "font_file_read_failed",
          ),
        );
      };
      reader.onabort = () => {
        reject(
          store.createFontError(
            "字体文件读取已取消",
            "浏览器停止了本次文件读取。",
            "重新点击“上传字体文件”，保持页面打开并再次选择文件。",
            "font_file_read_aborted",
          ),
        );
      };
      reader.readAsDataURL(file);
    });
  }

  function normalizeUploadedDataUrl(dataUrl, format) {
    const commaIndex = dataUrl.indexOf(",");
    if (commaIndex < 0) {
      throw store.createFontError(
        "字体文件读取失败",
        "FileReader 返回的数据缺少 Base64 内容。",
        "重新选择字体文件；如果仍然失败，请换一个 .ttf 或 .woff2 文件。",
        "invalid_font_file_reader_result",
      );
    }
    return `data:font/${format};base64,${dataUrl.slice(commaIndex + 1)}`;
  }

  async function importUrlFont() {
    const rawUrl = String(
      state.elements["font-library-url"]?.value || "",
    ).trim();
    if (!rawUrl) {
      showError(
        store.createFontError(
          "请先填写字体链接",
          "字体链接输入框还是空的。",
          "填入直接指向 .ttf 或 .woff2 文件的 HTTP/HTTPS 地址后再导入。",
          "empty_font_url",
        ),
        "导入链接字体",
      );
      state.elements["font-library-url"]?.focus();
      return;
    }

    let normalizedUrl;
    try {
      normalizedUrl = store.normalizeUrl(rawUrl);
      if (
        location.protocol === "https:" &&
        new URL(normalizedUrl).protocol === "http:"
      ) {
        throw store.createFontError(
          "HTTPS 页面不能加载 HTTP 字体",
          "正式网址使用 HTTPS，浏览器会拦截不安全的 HTTP 字体。",
          "把字体链接改成 HTTPS 直链，或直接上传 .ttf/.woff2 文件。",
          "mixed_content_font_url",
        );
      }
    } catch (error) {
      showError(error, "检查字体链接");
      return;
    }

    setBusy(true);
    setStatus(
      "working",
      "正在导入字体链接",
      "字体需要能从服务商直链读取；正在等待浏览器完成解析。",
    );
    try {
      const candidate = store.createFontRecord({
        name: store.parseFontNameFromUrl(normalizedUrl),
        sourceType: "url",
        value: normalizedUrl,
        format: store.detectUrlFormat(normalizedUrl),
      });
      const added = store.addFont(state.data, candidate);
      await loadFont(added.font, { force: true });
      await persist(
        store.setActiveFont(added.data, added.font.id),
        added.duplicate ? "字体已在字体库" : "字体已导入",
        added.duplicate
          ? `“${added.font.name}”原本已保存，现已切换使用。`
          : `“${added.font.name}”已保存并应用到聊天气泡。`,
      );
      if (state.elements["font-library-url"]) {
        state.elements["font-library-url"].value = "";
      }
    } catch (error) {
      showError(error, "导入链接字体");
    } finally {
      setBusy(false);
      renderList();
    }
  }

  async function uploadFontFile() {
    const input = state.elements["font-library-file"];
    const file = input?.files && input.files[0];
    if (!file) return;

    const extension = String(file.name || "")
      .toLowerCase()
      .match(/\.(ttf|woff2)$/)?.[1];
    if (!extension) {
      showError(
        store.createFontError(
          "字体文件格式不支持",
          `“${file.name || "所选文件"}”不是 .ttf 或 .woff2 文件。`,
          "请选择 TTF 或 WOFF2 字体文件；其他格式不会写入字体库。",
          "unsupported_font_file_extension",
        ),
        "读取字体文件",
      );
      input.value = "";
      return;
    }
    if (file.size > store.MAX_FILE_BYTES) {
      showError(
        store.createFontError(
          "字体文件过大",
          `“${file.name}”为 ${(file.size / 1024 / 1024).toFixed(1)} MB，超过 8 MB 上限。`,
          "请换较小的字体文件，或先转换成 WOFF2 后重新上传。",
          "font_file_too_large",
        ),
        "读取字体文件",
      );
      input.value = "";
      return;
    }

    setBusy(true);
    setStatus(
      "working",
      "正在读取字体文件",
      "FileReader 会把字体转成 Base64，完成后只保存在当前浏览器的 IndexedDB 中。",
    );
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const candidate = store.createFontRecord({
        name: String(file.name || "")
          .replace(/\.(?:ttf|woff2)$/i, "")
          .replace(/[_-]+/g, " "),
        sourceType: "file",
        value: normalizeUploadedDataUrl(dataUrl, extension),
        format: extension,
      });
      const added = store.addFont(state.data, candidate);
      await loadFont(added.font, { force: true });
      await persist(
        store.setActiveFont(added.data, added.font.id),
        added.duplicate ? "字体已在字体库" : "字体已上传",
        added.duplicate
          ? `“${added.font.name}”原本已保存，现已切换使用。`
          : `“${added.font.name}”已保存并应用到聊天气泡。`,
      );
    } catch (error) {
      showError(error, "上传聊天字体");
    } finally {
      input.value = "";
      setBusy(false);
      renderList();
    }
  }

  async function restoreActiveFont() {
    const active = state.data ? store.getActiveFont(state.data) : null;
    if (!active) {
      applyActiveFont();
      return;
    }
    try {
      await loadFont(active);
      applyActiveFont();
      setStatus(
        "success",
        "聊天字体已恢复",
        `当前正在使用“${active.name}”，刷新页面后仍会保留。`,
      );
    } catch (error) {
      applyActiveFont();
      showError(error, "恢复聊天字体");
    }
  }

  async function loadAllStoredFonts() {
    if (state.loadAllPromise) return state.loadAllPromise;
    if (!state.data?.fonts.length) {
      setStatus(
        "idle",
        "使用默认聊天字体",
        "导入字体链接或上传本地字体后，可在这里点击应用。",
      );
      renderList();
      return null;
    }

    const generation = state.loadGeneration;
    const fonts = [...state.data.fonts];
    setStatus(
      "working",
      "正在加载字体库",
      `正在为已保存的 ${fonts.length} 个字体准备名称预览。`,
    );

    state.loadAllPromise = (async () => {
      await Promise.allSettled(
        fonts.map(async (font) => {
          try {
            await loadFont(font);
          } catch {
            // Failed entries stay in the list so the user can retry them.
          }
          if (generation === state.loadGeneration) renderList();
        }),
      );
      if (generation !== state.loadGeneration) return;

      renderList();
      const loadedCount = fonts.filter(
        (font) => loadedEntry(font.id)?.status === "loaded",
      ).length;
      const active = store.getActiveFont(state.data);
      if (active && applyActiveFont()) {
        setStatus(
          "success",
          "聊天字体正在使用",
          `“${active.name}”已应用；字体库共 ${fonts.length} 个，成功加载 ${loadedCount} 个。`,
        );
        return;
      }
      if (active) {
        const failure = loadedEntry(active.id)?.error;
        showError(
          failure ||
            store.createFontError(
              "当前字体没有加载",
              `“${active.name}”暂时无法用于聊天文字。`,
              "点击字体库中的该项重试，或上传一个本地字体文件。",
              "active_font_not_loaded",
            ),
          "恢复聊天字体",
        );
        return;
      }
      setStatus(
        loadedCount === fonts.length ? "success" : "idle",
        "字体库已就绪",
        loadedCount === fonts.length
          ? "点击任一字体即可应用到线上和线下聊天气泡。"
          : `成功加载 ${loadedCount}/${fonts.length} 个字体；加载失败的项可点击重试。`,
      );
    })().finally(() => {
      state.loadAllPromise = null;
    });
    return state.loadAllPromise;
  }

  function bindEvents() {
    state.elements["font-library-import-url"]?.addEventListener(
      "click",
      () => {
        if (state.busy) return;
        runExclusive(importUrlFont).catch(() => {});
      },
    );
    state.elements["font-library-url"]?.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Enter" || state.busy) return;
        event.preventDefault();
        runExclusive(importUrlFont).catch(() => {});
      },
    );
    state.elements["font-library-upload"]?.addEventListener("click", () => {
      if (state.busy) return;
      state.elements["font-library-file"]?.click();
    });
    state.elements["font-library-file"]?.addEventListener("change", () => {
      if (state.busy) return;
      runExclusive(uploadFontFile).catch(() => {});
    });
    state.elements["font-library-reset"]?.addEventListener("click", () => {
      if (state.busy || !state.data?.activeFontId) return;
      runExclusive(resetFont).catch(() => {});
    });
    state.elements["font-library-list"]?.addEventListener(
      "click",
      (event) => {
        const target = event.target.closest("button");
        if (!target || state.busy) return;
        if (target.dataset.fontApply) {
          runExclusive(() => applyFontById(target.dataset.fontApply)).catch(
            () => {},
          );
          return;
        }
        if (target.dataset.fontDelete) {
          runExclusive(() => deleteFont(target.dataset.fontDelete)).catch(
            () => {},
          );
        }
      },
    );
  }

  async function loadFromStorage(options = {}) {
    try {
      state.data = await store.load();
    } catch (error) {
      state.data = store.sanitize(store.DEFAULTS);
      renderList();
      applyActiveFont();
      showError(error, "读取聊天字体库");
      return state.data;
    }

    renderList();
    applyActiveFont();
    if (options.loadAll) {
      void loadAllStoredFonts();
    } else {
      void restoreActiveFont();
    }
    return state.data;
  }

  async function init(options = {}) {
    if (state.initialized) return state.data;
    state.onError = options.onError || null;
    state.onSaved = options.onSaved || null;
    cacheElements();
    bindEvents();
    state.initialized = true;
    return loadFromStorage();
  }

  async function reload() {
    await state.operationChain;
    state.loadGeneration += 1;
    clearLoadedFonts();
    return loadFromStorage();
  }

  function refresh() {
    if (!state.initialized) return;
    renderList();
    applyActiveFont();
    if (!state.data?.fonts.length) {
      setStatus(
        "idle",
        "使用默认聊天字体",
        "导入字体链接或上传本地字体后，可在这里点击应用。",
      );
      return;
    }
    void loadAllStoredFonts();
  }

  async function waitForIdle() {
    await state.operationChain;
  }

  root.PocketLabChatFontLibrary = {
    init,
    reload,
    refresh,
    waitForIdle,
    getData() {
      return state.data ? store.sanitize(state.data) : null;
    },
  };
})();
