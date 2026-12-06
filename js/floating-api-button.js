"use strict";

(() => {
  const EDGE_PADDING = 10;
  const LONG_PRESS_MS = 360;
  const POINTER_MOVE_TOLERANCE = 10;
  const PROFILE_CHANGED_EVENT = "pocket-lab-api-profile-changed";
  const EMPTY_PROFILE_LABEL = "未选择 API 配置";

  const state = {
    initialized: false,
    options: {},
    elements: {},
    settings: null,
    press: null,
    suppressNextClick: false,
    positionFrame: null,
    urlSaveTimer: null,
    scaleSaveTimer: null,
    colorSaveTimer: null,
    lockObserver: null,
    resizeObserver: null,
    imageVersions: {
      global: 0,
      preview: 0,
    },
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function requiredElement(id) {
    const element = byId(id);
    if (!element) {
      throw new Error(`API 悬浮按钮缺少页面元素：${id}`);
    }
    return element;
  }

  function getActiveProfileName() {
    try {
      const profileName = String(
        window.PocketLabApiProfiles?.getState?.()?.activeProfile?.name || "",
      ).trim();
      return profileName || EMPTY_PROFILE_LABEL;
    } catch {
      return EMPTY_PROFILE_LABEL;
    }
  }

  function renderProfileName() {
    if (!state.elements.button || !state.elements.preview) return;
    const profileName = getActiveProfileName();
    [state.elements.button, state.elements.preview].forEach((button) => {
      const label = button.querySelector(
        ".floating-api-button-profile-name",
      );
      if (!label) return;
      label.textContent = profileName;
      label.title = profileName;
    });
    state.elements.button.setAttribute(
      "aria-label",
      `当前 API 配置：${profileName}。点击切换配置`,
    );
    state.elements.button.title =
      `当前 API 配置：${profileName}。短按切换配置；长按拖动`;
    state.elements.preview.title = `当前 API 配置：${profileName}`;
    schedulePositionRender();
  }

  function clearTimer(timer) {
    if (timer) window.clearTimeout(timer);
  }

  function setPreviewFeedback(message, kind = "") {
    const feedback = state.elements.previewFeedback;
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle("is-success", kind === "success");
    feedback.classList.toggle("is-error", kind === "error");
  }

  function setStorageFeedback(message, kind = "") {
    const feedback = state.elements.storageFeedback;
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle("is-success", kind === "success");
    feedback.classList.toggle("is-error", kind === "error");
  }

  function reportStorageError(error, action) {
    if (error && typeof error !== "object") {
      error = new Error(String(error));
    }
    setStorageFeedback(
      `${action}失败。请检查浏览器是否允许本地存储，或清理一些浏览器空间后重试。`,
      "error",
    );
    if (typeof state.options.onStorageError === "function") {
      state.options.onStorageError(error, action);
    }
  }

  function getSafeAreaValue(side) {
    try {
      const value = window
        .getComputedStyle(document.documentElement)
        .getPropertyValue(`--floating-api-safe-${side}`)
        .trim();
      const number = Number.parseFloat(value);
      return Number.isFinite(number) ? number : 0;
    } catch {
      return 0;
    }
  }

  function getPhoneBounds() {
    const rect = state.elements.screen.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      left: rect.left + EDGE_PADDING + getSafeAreaValue("left"),
      right:
        rect.right - EDGE_PADDING - getSafeAreaValue("right"),
      top: rect.top + EDGE_PADDING + getSafeAreaValue("top"),
      bottom:
        rect.bottom - EDGE_PADDING - getSafeAreaValue("bottom"),
      width: rect.width,
      height: rect.height,
      viewportLeft: rect.left,
      viewportTop: rect.top,
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function clampButtonCenter(centerX, centerY) {
    const bounds = getPhoneBounds();
    if (!bounds) return null;
    const rect = state.elements.button.getBoundingClientRect();
    const halfWidth = Math.max(0, rect.width) / 2;
    const halfHeight = Math.max(0, rect.height) / 2;
    const minX = bounds.left + halfWidth;
    const maxX = bounds.right - halfWidth;
    const minY = bounds.top + halfHeight;
    const maxY = bounds.bottom - halfHeight;
    return {
      bounds,
      x:
        minX > maxX
          ? (bounds.left + bounds.right) / 2
          : clamp(centerX, minX, maxX),
      y:
        minY > maxY
          ? (bounds.top + bounds.bottom) / 2
          : clamp(centerY, minY, maxY),
    };
  }

  function applyButtonCenter(centerX, centerY, saveNormalized = false) {
    const clamped = clampButtonCenter(centerX, centerY);
    if (!clamped) return;
    state.elements.button.style.left = `${clamped.x}px`;
    state.elements.button.style.top = `${clamped.y}px`;
    if (saveNormalized) {
      state.settings.position = {
        x: clamp(
          (clamped.x - clamped.bounds.viewportLeft) /
            clamped.bounds.width,
          0,
          1,
        ),
        y: clamp(
          (clamped.y - clamped.bounds.viewportTop) /
            clamped.bounds.height,
          0,
          1,
        ),
      };
    }
  }

  function renderButtonPosition() {
    const bounds = getPhoneBounds();
    if (!bounds) return;
    const centerX =
      bounds.viewportLeft + state.settings.position.x * bounds.width;
    const centerY =
      bounds.viewportTop + state.settings.position.y * bounds.height;
    applyButtonCenter(centerX, centerY);
  }

  function schedulePositionRender() {
    if (state.positionFrame) {
      window.cancelAnimationFrame(state.positionFrame);
    }
    state.positionFrame = window.requestAnimationFrame(() => {
      state.positionFrame = null;
      renderButtonPosition();
    });
  }

  function setScale(scale) {
    const normalized = window.PocketLabFloatingApiButtonStore.normalizeScale(
      scale,
    );
    state.settings.scale = normalized;
    const value = String(normalized);
    state.elements.button.style.setProperty(
      "--floating-api-scale",
      value,
    );
    state.elements.preview.style.setProperty(
      "--floating-api-scale",
      value,
    );
    state.elements.scale.value = String(Math.round(normalized * 100));
    state.elements.scaleValue.textContent =
      `${Math.round(normalized * 100)}%`;
    state.elements.scale.style.setProperty(
      "--floating-api-scale-progress",
      `${((normalized - 0.6) / 0.8) * 100}%`,
    );
    schedulePositionRender();
  }

  function setColor(color) {
    const store = window.PocketLabFloatingApiButtonStore;
    const normalized = store.normalizeColor(color);
    const effectiveColor = normalized || store.defaultColor;
    state.settings.color = normalized;
    [state.elements.button, state.elements.preview].forEach((button) => {
      button.style.setProperty(
        "--floating-api-custom-color",
        effectiveColor,
      );
    });
    state.elements.color.value = effectiveColor;
    state.elements.colorValue.textContent = effectiveColor;
    state.elements.colorReset.disabled = !normalized;
  }

  function resetButtonImage(scope) {
    const button =
      scope === "preview"
        ? state.elements.preview
        : state.elements.button;
    const defaultLayer = button.querySelector(
      ".floating-api-button-default",
    );
    const image = button.querySelector(".floating-api-button-image");
    button.classList.remove("has-image");
    if (defaultLayer) defaultLayer.hidden = false;
    if (image) {
      image.onload = null;
      image.onerror = null;
      image.hidden = true;
      image.removeAttribute("src");
    }
  }

  function renderButtonImage(scope, imageUrl) {
    const button =
      scope === "preview"
        ? state.elements.preview
        : state.elements.button;
    const defaultLayer = button.querySelector(
      ".floating-api-button-default",
    );
    const image = button.querySelector(".floating-api-button-image");
    const store = window.PocketLabFloatingApiButtonStore;
    const normalizedUrl = store.normalizeImageUrl(imageUrl);
    const version = state.imageVersions[scope] + 1;
    state.imageVersions[scope] = version;
    resetButtonImage(scope);

    if (!normalizedUrl) {
      if (scope === "preview") {
        setPreviewFeedback(
          "未填写图片地址，当前显示默认 API 胶囊。",
        );
      }
      return;
    }

    if (!store.isSupportedImageUrl(normalizedUrl)) {
      if (scope === "preview") {
        setPreviewFeedback(
          "图片地址格式不支持。请使用 https://、http:// 或网页内的相对路径。",
          "error",
        );
      }
      return;
    }

    if (scope === "preview") {
      setPreviewFeedback("正在加载图片预览...");
    }

    const loader = new Image();
    loader.decoding = "async";
    loader.onload = () => {
      if (state.imageVersions[scope] !== version) return;
      const currentUrl = store.normalizeImageUrl(state.settings.imageUrl);
      if (currentUrl !== normalizedUrl) return;
      image.src = normalizedUrl;
      image.hidden = false;
      if (defaultLayer) defaultLayer.hidden = true;
      button.classList.add("has-image");
      if (scope === "preview") {
        setPreviewFeedback(
          "图片已加载，将保持原比例并支持透明背景。",
          "success",
        );
      }
      schedulePositionRender();
    };
    loader.onerror = () => {
      if (state.imageVersions[scope] !== version) return;
      resetButtonImage(scope);
      if (scope === "preview") {
        setPreviewFeedback(
          "图片加载失败，已回退为默认胶囊。请检查图片直链是否可公开访问。",
          "error",
        );
      }
      schedulePositionRender();
    };
    loader.src = normalizedUrl;
  }

  function renderImages() {
    renderButtonImage("global", state.settings.imageUrl);
    renderButtonImage("preview", state.settings.imageUrl);
  }

  function saveImageUrl() {
    clearTimer(state.urlSaveTimer);
    state.urlSaveTimer = null;
    const error =
      window.PocketLabFloatingApiButtonStore.saveImageUrl(
        state.settings.imageUrl,
      );
    if (error) {
      reportStorageError(error, "保存悬浮按钮图片设置");
      return;
    }
    setStorageFeedback("悬浮按钮设置已保存在当前浏览器。", "success");
  }

  function scheduleImageUrlSave() {
    clearTimer(state.urlSaveTimer);
    state.urlSaveTimer = window.setTimeout(saveImageUrl, 240);
  }

  function saveScale() {
    clearTimer(state.scaleSaveTimer);
    state.scaleSaveTimer = null;
    const error = window.PocketLabFloatingApiButtonStore.saveScale(
      state.settings.scale,
    );
    if (error) {
      reportStorageError(error, "保存悬浮按钮大小");
      return;
    }
    setStorageFeedback("悬浮按钮设置已保存在当前浏览器。", "success");
  }

  function scheduleScaleSave() {
    clearTimer(state.scaleSaveTimer);
    state.scaleSaveTimer = window.setTimeout(saveScale, 120);
  }

  function saveColor() {
    clearTimer(state.colorSaveTimer);
    state.colorSaveTimer = null;
    const error = window.PocketLabFloatingApiButtonStore.saveColor(
      state.settings.color,
    );
    if (error) {
      reportStorageError(error, "保存悬浮按钮颜色");
      return;
    }
    setStorageFeedback(
      "悬浮按钮设置已保存在当前浏览器。",
      "success",
    );
  }

  function scheduleColorSave() {
    clearTimer(state.colorSaveTimer);
    state.colorSaveTimer = window.setTimeout(saveColor, 120);
  }

  function savePosition() {
    const error =
      window.PocketLabFloatingApiButtonStore.savePosition(
        state.settings.position,
      );
    if (error) {
      reportStorageError(error, "保存悬浮按钮位置");
    }
  }

  function updateButtonVisibility() {
    const lockScreen = byId("lock-screen");
    const isUnlocked = Boolean(
      lockScreen && lockScreen.classList.contains("is-unlocked"),
    );
    state.elements.button.classList.toggle("is-hidden", !isUnlocked);
    state.elements.button.setAttribute(
      "aria-hidden",
      String(!isUnlocked),
    );
    state.elements.button.tabIndex = isUnlocked ? 0 : -1;
    if (!isUnlocked) cancelPress(false);
    if (isUnlocked) {
      renderProfileName();
      schedulePositionRender();
    }
  }

  function openApiProfiles() {
    if (typeof state.options.openApiProfiles === "function") {
      return state.options.openApiProfiles();
    }
    return openApiSettings();
  }

  function openApiSettings() {
    if (typeof state.options.openApiSettings === "function") {
      return state.options.openApiSettings();
    }
  }

  function handleButtonClick(event) {
    if (state.suppressNextClick) {
      state.suppressNextClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (state.elements.button.classList.contains("is-hidden")) return;
    renderProfileName();
    openApiProfiles();
  }

  function clearPressTimer(press) {
    if (!press) return;
    clearTimer(press.timer);
    press.timer = null;
  }

  function releasePointerCapture(pointerId) {
    try {
      if (
        state.elements.button.hasPointerCapture?.(pointerId)
      ) {
        state.elements.button.releasePointerCapture(pointerId);
      }
    } catch {
      // The pointer can already be gone after a cancelled touch gesture.
    }
  }

  function cancelPress(removeDraggingClass = true) {
    const press = state.press;
    if (!press) return;
    clearPressTimer(press);
    releasePointerCapture(press.pointerId);
    state.press = null;
    if (removeDraggingClass) {
      state.elements.button.classList.remove("is-dragging");
    }
  }

  function beginLongPressDrag() {
    const press = state.press;
    if (!press) return;
    press.timer = null;
    press.dragging = true;
    state.elements.button.classList.add("is-dragging");
  }

  function handlePointerDown(event) {
    if (
      state.elements.button.classList.contains("is-hidden") ||
      (event.pointerType === "mouse" && event.button !== 0)
    ) {
      return;
    }
    state.suppressNextClick = false;
    cancelPress();
    const rect = state.elements.button.getBoundingClientRect();
    const press = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startCenterX: rect.left + rect.width / 2,
      startCenterY: rect.top + rect.height / 2,
      dragging: false,
      timer: null,
    };
    state.press = press;
    try {
      state.elements.button.setPointerCapture(event.pointerId);
    } catch {
      // Long-press dragging still works while the pointer stays on the button.
    }
    press.timer = window.setTimeout(beginLongPressDrag, LONG_PRESS_MS);
  }

  function handlePointerMove(event) {
    const press = state.press;
    if (!press || event.pointerId !== press.pointerId) return;
    const distance = Math.hypot(
      event.clientX - press.startX,
      event.clientY - press.startY,
    );
    if (!press.dragging) {
      if (distance > POINTER_MOVE_TOLERANCE) {
        cancelPress();
        state.suppressNextClick = true;
      }
      return;
    }
    event.preventDefault();
    applyButtonCenter(
      press.startCenterX + event.clientX - press.startX,
      press.startCenterY + event.clientY - press.startY,
      true,
    );
  }

  function finishPointer(event) {
    const press = state.press;
    if (!press || event.pointerId !== press.pointerId) return;
    const wasDragging = press.dragging;
    clearPressTimer(press);
    state.press = null;
    state.elements.button.classList.remove("is-dragging");
    releasePointerCapture(press.pointerId);
    if (!wasDragging) return;
    event.preventDefault();
    event.stopPropagation();
    state.suppressNextClick = true;
    savePosition();
  }

  function handlePointerCancel(event) {
    const press = state.press;
    if (!press || event.pointerId !== press.pointerId) return;
    const wasDragging = press.dragging;
    cancelPress();
    if (wasDragging) savePosition();
  }

  function handleImageUrlInput(event) {
    const store = window.PocketLabFloatingApiButtonStore;
    state.settings.imageUrl = store.normalizeImageUrl(event.target.value);
    renderImages();
    scheduleImageUrlSave();
  }

  function handleScaleInput(event) {
    setScale(Number(event.target.value) / 100);
    scheduleScaleSave();
  }

  function handleColorInput(event) {
    setColor(event.target.value);
    scheduleColorSave();
  }

  function resetColor() {
    setColor("");
    saveColor();
    setStorageFeedback("已恢复默认悬浮按钮颜色。", "success");
  }

  function restoreControls(settings) {
    state.elements.imageUrl.value = settings.imageUrl;
    setScale(settings.scale);
    setColor(settings.color);
  }

  function handleStorageEvent(event) {
    const floatingKeys = Object.values(
      window.PocketLabFloatingApiButtonStore.keys,
    );
    const profileKeys = Object.values(
      window.PocketLabApiProfiles?.keys || {},
    );
    const keys = [...floatingKeys, ...profileKeys];
    if (event.key !== null && !keys.includes(event.key)) return;
    const restored =
      window.PocketLabFloatingApiButtonStore.readSettings();
    state.settings = {
      imageUrl: restored.imageUrl,
      scale: restored.scale,
      position: restored.position,
      color: restored.color,
    };
    restoreControls(state.settings);
    renderImages();
    renderProfileName();
    renderButtonPosition();
    if (restored.storageError) {
      reportStorageError(restored.storageError, "同步悬浮按钮设置");
    }
  }

  function bindEvents() {
    state.elements.button.addEventListener("click", handleButtonClick);
    state.elements.button.addEventListener("pointerdown", handlePointerDown);
    state.elements.button.addEventListener("pointermove", handlePointerMove);
    state.elements.button.addEventListener("pointerup", finishPointer);
    state.elements.button.addEventListener("pointercancel", handlePointerCancel);
    state.elements.button.addEventListener("lostpointercapture", (event) => {
      if (state.press?.pointerId === event.pointerId) {
        cancelPress();
      }
    });
    state.elements.button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
    });
    state.elements.button.addEventListener("dragstart", (event) => {
      event.preventDefault();
    });
    state.elements.imageUrl.addEventListener("input", handleImageUrlInput);
    state.elements.imageUrl.addEventListener("change", saveImageUrl);
    state.elements.imageUrl.addEventListener("blur", saveImageUrl);
    state.elements.scale.addEventListener("input", handleScaleInput);
    state.elements.scale.addEventListener("change", saveScale);
    state.elements.color.addEventListener("input", handleColorInput);
    state.elements.color.addEventListener("change", saveColor);
    state.elements.colorReset.addEventListener("click", resetColor);
    window.addEventListener("storage", handleStorageEvent);
    window.addEventListener(PROFILE_CHANGED_EVENT, renderProfileName);
    window.addEventListener("pageshow", renderProfileName);
    window.addEventListener("resize", schedulePositionRender);
    window.visualViewport?.addEventListener(
      "resize",
      schedulePositionRender,
    );
    window.addEventListener("pagehide", () => {
      if (state.urlSaveTimer) saveImageUrl();
      if (state.scaleSaveTimer) saveScale();
      if (state.colorSaveTimer) saveColor();
    });
  }

  function init(options = {}) {
    if (state.initialized) return;
    state.initialized = true;
    state.options = options;
    state.elements = {
      screen: requiredElement("phone-screen"),
      button: requiredElement("floating-api-button"),
      imageUrl: requiredElement("floating-api-image-url"),
      scale: requiredElement("floating-api-scale"),
      scaleValue: requiredElement("floating-api-scale-value"),
      color: requiredElement("floating-api-color"),
      colorValue: requiredElement("floating-api-color-value"),
      colorReset: requiredElement("floating-api-color-reset"),
      preview: requiredElement("floating-api-preview-button"),
      previewFeedback: requiredElement("floating-api-preview-feedback"),
      storageFeedback: requiredElement("floating-api-storage-feedback"),
    };

    const store = window.PocketLabFloatingApiButtonStore;
    if (!store) {
      throw new Error("API 悬浮按钮存储模块没有加载。");
    }
    const restored = store.readSettings();
    state.settings = {
      imageUrl: restored.imageUrl,
      scale: restored.scale,
      position: restored.position,
      color: restored.color,
    };
    restoreControls(state.settings);
    bindEvents();
    renderImages();
    renderProfileName();
    updateButtonVisibility();

    const lockScreen = byId("lock-screen");
    if (lockScreen) {
      state.lockObserver = new MutationObserver(updateButtonVisibility);
      state.lockObserver.observe(lockScreen, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
    if (typeof ResizeObserver === "function") {
      state.resizeObserver = new ResizeObserver(schedulePositionRender);
      state.resizeObserver.observe(state.elements.screen);
      state.resizeObserver.observe(state.elements.button);
    }
    if (restored.storageError) {
      reportStorageError(restored.storageError, "读取悬浮按钮设置");
    }
    schedulePositionRender();
  }

  window.PocketLabFloatingApiButton = {
    init,
    openApiProfiles,
    openApiSettings,
    refreshProfileName: renderProfileName,
    refreshPosition: schedulePositionRender,
  };
})();
