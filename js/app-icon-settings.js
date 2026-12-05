"use strict";

((root) => {
  const model = root.PocketLabAppIconModel;
  const store = root.PocketLabAppIconStore;
  const MAX_FILE_MB = 12;

  const state = {
    initialized: false,
    loading: false,
    metadata: null,
    blobUrls: new Map(),
    missingImageIds: new Set(),
    busyApps: new Set(),
    saveChain: Promise.resolve(),
    onError: null,
    onSaved: null,
    hydrateIcons: null,
    elements: {
      list: null,
      status: null,
      statusTitle: null,
      statusMessage: null,
    },
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getAppCard(appId) {
    return state.elements.list?.querySelector(
      `[data-app-icon-app="${String(appId || "")}"]`,
    ) || null;
  }

  function getCardInput(appId) {
    return getAppCard(appId)?.querySelector("[data-app-icon-name]") || null;
  }

  function setGlobalStatus(kind, title, message) {
    const status = state.elements.status;
    if (!status) return;
    status.dataset.state = kind;
    state.elements.statusTitle.textContent = title;
    state.elements.statusMessage.textContent = message;
  }

  function setCardStatus(appId, kind, message) {
    const card = getAppCard(appId);
    const status = card?.querySelector("[data-app-icon-card-status]");
    if (!status) return;
    status.dataset.state = kind;
    status.textContent = message;
    status.hidden = !message;
  }

  function describeError(error, action) {
    if (
      root.PocketLabStorage &&
      typeof root.PocketLabStorage.describeError === "function"
    ) {
      return root.PocketLabStorage.describeError(error, action);
    }
    return {
      title: `${action || "保存"}失败`,
      message:
        error && error.message
          ? String(error.message)
          : "浏览器没有返回详细原因。",
      nextStep:
        "先刷新页面重试；如果仍失败，请先导出备份，不要清理浏览器站点数据。",
    };
  }

  function reportError(error, action, appId = "") {
    const description = describeError(error, action);
    const fullMessage = `${description.message} ${description.nextStep || ""}`.trim();
    setGlobalStatus("error", description.title, fullMessage);
    if (appId) {
      setCardStatus(appId, "error", fullMessage);
    }
    if (typeof state.onError === "function") {
      state.onError(error, action, "app-icon-settings");
    }
  }

  function notifySaved(message) {
    setGlobalStatus("success", "已保存到本机", message);
    if (typeof state.onSaved === "function") {
      state.onSaved();
    }
  }

  function releaseBlobUrl(appId) {
    const url = state.blobUrls.get(appId);
    if (url) root.PocketLabMedia.revokeObjectUrl(url);
    state.blobUrls.delete(appId);
  }

  function releaseAllBlobUrls() {
    model.listApps().forEach((app) => releaseBlobUrl(app.id));
  }

  function setBlob(appId, blob) {
    releaseBlobUrl(appId);
    if (!(blob instanceof Blob) || !blob.size) return;
    const url = root.PocketLabMedia.createObjectUrl(blob);
    if (url) {
      state.blobUrls.set(appId, url);
    }
  }

  function getAppState(appId) {
    return state.metadata
      ? state.metadata.apps[appId] || null
      : null;
  }

  function ensureCustomImage(icon) {
    let image = icon.querySelector(".app-custom-icon-image");
    if (image) return image;
    image = document.createElement("img");
    image.className = "app-custom-icon-image";
    image.alt = "";
    image.draggable = false;
    image.hidden = true;
    icon.append(image);
    return image;
  }

  function getLabel(tile) {
    let label = tile.querySelector(".home-app-label");
    if (label) return label;
    const directSpans = Array.from(tile.children).filter(
      (child) => child instanceof HTMLElement && child.tagName === "SPAN",
    );
    label = directSpans[directSpans.length - 1] || null;
    if (label) label.classList.add("home-app-label");
    return label;
  }

  function applyTile(tile, app, appState) {
    if (!(tile instanceof HTMLElement)) return;
    const name = appState.name || app.defaultName;
    const label = getLabel(tile);
    if (label) label.textContent = name;
    tile.dataset.homeAppName = name;
    tile.setAttribute("aria-label", `打开${name}`);
    tile.title = `打开${name}`;

    const icon = tile.querySelector(".app-icon");
    if (!icon) return;
    const image = ensureCustomImage(icon);
    const url = state.blobUrls.get(app.id) || "";
    if (url) {
      image.onerror = () => {
        image.hidden = true;
        image.removeAttribute("src");
        icon.classList.remove("has-custom-icon");
      };
      image.src = url;
      image.hidden = false;
      icon.classList.add("has-custom-icon");
      return;
    }

    image.onerror = null;
    image.hidden = true;
    image.removeAttribute("src");
    icon.classList.remove("has-custom-icon");
  }

  function applyAll() {
    if (!state.metadata) return;
    model.listApps().forEach((app) => {
      const appState = getAppState(app.id);
      if (!appState) return;
      document
        .querySelectorAll(`[data-home-app-id="${app.id}"]`)
        .forEach((tile) => applyTile(tile, app, appState));
    });
  }

  function updateNameCount(card) {
    const input = card.querySelector("[data-app-icon-name]");
    const count = card.querySelector("[data-app-icon-name-count]");
    if (!input || !count) return;
    count.textContent = `${model.countCharacters(input.value)}/${model.MAX_NAME_LENGTH}`;
  }

  function syncCard(appId) {
    const app = model.getApp(appId);
    const appState = getAppState(appId);
    const card = getAppCard(appId);
    if (!app || !appState || !card) return;

    const input = card.querySelector("[data-app-icon-name]");
    const preview = card.querySelector("[data-app-icon-preview]");
    const previewImage = card.querySelector("[data-app-icon-preview-image]");
    const typeLabel = card.querySelector("[data-app-icon-type]");
    const uploadLabel = card.querySelector("[data-app-icon-upload-text]");
    const resetIcon = card.querySelector('[data-app-icon-action="reset-icon"]');
    const resetName = card.querySelector('[data-app-icon-action="reset-name"]');
    const saveName = card.querySelector('[data-app-icon-action="save-name"]');
    const url = state.blobUrls.get(app.id) || "";

    if (input && document.activeElement !== input) {
      input.value = appState.name;
    }
    updateNameCount(card);

    if (preview && previewImage) {
      preview.classList.toggle("has-custom-icon", Boolean(url));
      previewImage.hidden = !url;
      if (url) {
        previewImage.src = url;
      } else {
        previewImage.removeAttribute("src");
      }
    }
    if (typeLabel) {
      typeLabel.textContent = appState.imageId ? "自定义图标" : "默认图标";
    }
    if (uploadLabel) {
      uploadLabel.textContent = appState.imageId ? "更换图标" : "上传图标";
    }
    if (resetIcon) resetIcon.disabled = !appState.imageId;
    if (resetName) {
      resetName.disabled = appState.name === app.defaultName;
    }
    if (saveName && input) {
      saveName.disabled =
        state.busyApps.has(appId) ||
        model.normalizeName(input.value, app.defaultName) === appState.name;
    }
  }

  function syncCards() {
    model.listApps().forEach((app) => syncCard(app.id));
  }

  function renderCards() {
    if (!state.elements.list) return;
    state.elements.list.innerHTML = model
      .listApps()
      .map(
        (app) => `
          <article class="app-icon-editor-card" data-app-icon-app="${app.id}">
            <div class="app-icon-editor-main">
              <span
                class="app-icon app-icon-settings-preview"
                data-app-icon-preview
                aria-hidden="true"
              >
                <span data-icon="${app.defaultIcon}"></span>
                <img
                  class="app-custom-icon-image"
                  data-app-icon-preview-image
                  alt=""
                  hidden
                />
              </span>
              <div class="app-icon-editor-copy">
                <div class="app-icon-editor-heading">
                  <strong>${escapeHtml(app.defaultName)}</strong>
                  <span data-app-icon-type>默认图标</span>
                </div>
                <label class="app-icon-name-field">
                  <span>APP 名称</span>
                  <input
                    type="text"
                    maxlength="${model.MAX_NAME_LENGTH}"
                    autocomplete="off"
                    data-app-icon-name
                    aria-label="${escapeHtml(app.defaultName)}的 APP 名称"
                  />
                </label>
                <span class="app-icon-name-count" data-app-icon-name-count>
                  0/${model.MAX_NAME_LENGTH}
                </span>
              </div>
            </div>
            <div class="app-icon-editor-actions">
              <label class="app-icon-editor-upload">
                <span data-app-icon-upload-text>上传图标</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  data-app-icon-file
                />
              </label>
              <button type="button" data-app-icon-action="save-name">保存名称</button>
              <button type="button" data-app-icon-action="reset-icon">恢复默认图标</button>
              <button type="button" data-app-icon-action="reset-name">恢复默认名称</button>
            </div>
            <p
              class="app-icon-card-status"
              data-app-icon-card-status
              role="status"
              aria-live="polite"
              hidden
            ></p>
          </article>
        `,
      )
      .join("");

    if (typeof state.hydrateIcons === "function") {
      state.hydrateIcons();
    }
    syncCards();
    state.missingImageIds.forEach((appId) => {
      setCardStatus(
        appId,
        "warning",
        "图标文件缺失或无法读取。请重新上传，或点击“恢复默认图标”。",
      );
    });
  }

  function setCardBusy(appId, busy) {
    const card = getAppCard(appId);
    if (!card) return;
    if (busy) {
      state.busyApps.add(appId);
    } else {
      state.busyApps.delete(appId);
    }
    card.classList.toggle("is-busy", busy);
    card.setAttribute("aria-busy", String(busy));
    card.querySelectorAll("button, input").forEach((control) => {
      control.disabled = busy;
    });
    const upload = card.querySelector(".app-icon-editor-upload");
    if (upload) {
      upload.classList.toggle("is-disabled", busy);
      upload.setAttribute("aria-disabled", String(busy));
    }
    if (!busy) syncCard(appId);
  }

  function enqueueSave(work) {
    const operation = state.saveChain.then(work);
    state.saveChain = operation.catch(() => undefined);
    return operation;
  }

  async function flush() {
    await state.saveChain;
  }

  function acceptLoadedState(loaded) {
    releaseAllBlobUrls();
    state.metadata = model.normalizeMetadata(loaded.metadata);
    state.missingImageIds = new Set(
      Array.isArray(loaded.missingImageIds) ? loaded.missingImageIds : [],
    );
    model.listApps().forEach((app) => {
      const blob = loaded.blobs && loaded.blobs[app.id];
      if (blob instanceof Blob && blob.size) {
        setBlob(app.id, blob);
      }
    });
    applyAll();
    renderCards();

    const missingCount = state.missingImageIds.size;
    setGlobalStatus(
      missingCount ? "warning" : "idle",
      missingCount ? "部分 APP 图标缺失" : "图标与名称已就绪",
      missingCount
        ? `${missingCount} 个自定义图标文件没有读回，主屏幕已临时显示默认图标。请逐项重新上传或恢复默认图标。`
        : "可以逐项上传图标、修改名称；改动会保存在当前浏览器，刷新和备份恢复后仍会保留。",
    );
  }

  async function reload() {
    await flush();
    state.loading = true;
    try {
      const loaded = await store.load();
      acceptLoadedState(loaded);
      return state.metadata;
    } catch (error) {
      reportError(error, "读取 APP 图标与名称");
      releaseAllBlobUrls();
      state.metadata = model.createEmptyMetadata();
      state.missingImageIds = new Set();
      applyAll();
      renderCards();
      return state.metadata;
    } finally {
      state.loading = false;
    }
  }

  async function saveName(appId) {
    if (state.busyApps.has(appId)) return;
    const app = model.getApp(appId);
    const input = getCardInput(appId);
    if (!app || !input) return;

    let name;
    try {
      name = model.validateAppName(input.value);
    } catch (error) {
      setCardStatus(appId, "error", error.message);
      input.focus();
      return;
    }

    setCardStatus(appId, "", "");
    setCardBusy(appId, true);
    try {
      state.metadata = await enqueueSave(async () => {
        const next = model.setAppName(state.metadata, appId, name);
        return store.saveMetadata(next);
      });
      input.value = state.metadata.apps[appId].name;
      applyAll();
      syncCard(appId);
      setCardStatus(appId, "success", "名称已保存到本机，刷新后仍会保留。");
      notifySaved(`“${state.metadata.apps[appId].name}”的名称已保存。`);
    } catch (error) {
      reportError(error, "保存 APP 名称", appId);
    } finally {
      setCardBusy(appId, false);
    }
  }

  async function resetName(appId) {
    if (state.busyApps.has(appId)) return;
    const app = model.getApp(appId);
    if (!app) return;
    setCardStatus(appId, "working", "正在恢复默认名称…");
    setCardBusy(appId, true);
    try {
      state.metadata = await enqueueSave(async () => {
        const next = model.setAppName(
          state.metadata,
          appId,
          app.defaultName,
        );
        return store.saveMetadata(next);
      });
      applyAll();
      syncCard(appId);
      setCardStatus(appId, "success", `已恢复默认名称“${app.defaultName}”。`);
      notifySaved(`${app.defaultName}的默认名称已恢复。`);
    } catch (error) {
      reportError(error, "恢复 APP 默认名称", appId);
    } finally {
      setCardBusy(appId, false);
    }
  }

  async function uploadIcon(appId, file) {
    if (state.busyApps.has(appId)) return;
    const app = model.getApp(appId);
    if (!app) return;
    if (!(file instanceof Blob) || !String(file.type || "").startsWith("image/")) {
      setCardStatus(appId, "error", "请选择 PNG、JPG、WebP 或 GIF 图片。");
      return;
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setCardStatus(appId, "error", `图片超过 ${MAX_FILE_MB} MB，请先压缩后再上传。`);
      return;
    }
    if (!root.PocketLabMedia?.resizeAppIconToBlob) {
      reportError(
        new Error("图片处理模块没有加载。"),
        "准备 APP 图标",
        appId,
      );
      return;
    }

    setCardStatus(appId, "working", "正在裁切并保存图标…");
    setCardBusy(appId, true);
    try {
      const blob = await root.PocketLabMedia.resizeAppIconToBlob(file, {
        maxSize: 512,
        quality: 0.9,
      });
      const result = await enqueueSave(async () => {
        const next = model.setAppImage(
          state.metadata,
          appId,
          app.imageId,
        );
        return store.saveIcon(next, appId, blob);
      });
      state.metadata = result.metadata;
      state.missingImageIds.delete(appId);
      setBlob(appId, result.blob);
      applyAll();
      syncCard(appId);
      setCardStatus(
        appId,
        "success",
        "图标已保存到本机，并同步到主屏幕与 Dock。",
      );
      notifySaved(`${state.metadata.apps[appId].name}的图标已更新。`);
    } catch (error) {
      reportError(error, "保存 APP 图标", appId);
    } finally {
      setCardBusy(appId, false);
    }
  }

  async function resetIcon(appId) {
    if (state.busyApps.has(appId)) return;
    const app = model.getApp(appId);
    if (!app) return;
    setCardStatus(appId, "working", "正在恢复默认图标…");
    setCardBusy(appId, true);
    try {
      const result = await enqueueSave(() =>
        store.resetIcon(state.metadata, appId),
      );
      state.metadata = result.metadata;
      state.missingImageIds.delete(appId);
      releaseBlobUrl(appId);
      applyAll();
      syncCard(appId);
      if (result.cleanupError) {
        setCardStatus(
          appId,
          "warning",
          "默认图标已恢复，但旧图片文件没有清理完成；不影响当前显示，下次导入或清理存储时可再处理。",
        );
      } else {
        setCardStatus(appId, "success", "已恢复内置默认图标。");
      }
      notifySaved(`${state.metadata.apps[appId].name}已恢复默认图标。`);
    } catch (error) {
      reportError(error, "恢复 APP 默认图标", appId);
    } finally {
      setCardBusy(appId, false);
    }
  }

  function handleListInput(event) {
    const input = event.target.closest("[data-app-icon-name]");
    if (!input) return;
    const card = input.closest("[data-app-icon-app]");
    if (!card) return;
    const appId = card.dataset.appIconApp;
    const appState = getAppState(appId);
    const app = model.getApp(appId);
    const save = card.querySelector('[data-app-icon-action="save-name"]');
    updateNameCount(card);
    if (save && app && appState) {
      save.disabled =
        model.normalizeName(input.value, app.defaultName) === appState.name;
    }
    const status = card.querySelector("[data-app-icon-card-status]");
    if (status) status.hidden = true;
  }

  function handleListChange(event) {
    const fileInput = event.target.closest("[data-app-icon-file]");
    if (fileInput) {
      const file = fileInput.files && fileInput.files[0];
      const appId =
        fileInput.closest("[data-app-icon-app]")?.dataset.appIconApp || "";
      fileInput.value = "";
      if (file && appId) uploadIcon(appId, file);
      return;
    }

    const nameInput = event.target.closest("[data-app-icon-name]");
    if (nameInput) {
      const appId =
        nameInput.closest("[data-app-icon-app]")?.dataset.appIconApp || "";
      if (appId) saveName(appId);
    }
  }

  function handleListClick(event) {
    const button = event.target.closest("[data-app-icon-action]");
    if (!button) return;
    const appId =
      button.closest("[data-app-icon-app]")?.dataset.appIconApp || "";
    if (!appId) return;
    const action = button.dataset.appIconAction;
    if (action === "save-name") saveName(appId);
    if (action === "reset-name") resetName(appId);
    if (action === "reset-icon") resetIcon(appId);
  }

  function handleListKeydown(event) {
    if (event.key !== "Enter") return;
    const input = event.target.closest("[data-app-icon-name]");
    if (!input) return;
    event.preventDefault();
    const appId =
      input.closest("[data-app-icon-app]")?.dataset.appIconApp || "";
    if (appId) saveName(appId);
  }

  function bindEvents() {
    state.elements.list?.addEventListener("input", handleListInput);
    state.elements.list?.addEventListener("change", handleListChange);
    state.elements.list?.addEventListener("click", handleListClick);
    state.elements.list?.addEventListener("keydown", handleListKeydown);
    root.addEventListener("pagehide", releaseAllBlobUrls, { once: true });
  }

  async function init(options = {}) {
    if (state.initialized) return state.metadata;
    if (!model || !store) {
      throw new Error("APP 图标设置模块没有完成加载。");
    }
    state.initialized = true;
    state.onError =
      typeof options.onError === "function" ? options.onError : null;
    state.onSaved =
      typeof options.onSaved === "function" ? options.onSaved : null;
    state.hydrateIcons =
      typeof options.hydrateIcons === "function" ? options.hydrateIcons : null;
    state.elements.list = byId("app-icon-settings-list");
    state.elements.status = byId("app-icon-settings-status");
    state.elements.statusTitle = byId("app-icon-settings-status-title");
    state.elements.statusMessage = byId("app-icon-settings-status-message");
    bindEvents();
    return reload();
  }

  root.PocketLabAppIconSettings = Object.freeze({
    init,
    reload,
    flush,
    applyAll,
  });
})(window);
