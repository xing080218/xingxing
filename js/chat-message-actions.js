(() => {
  "use strict";

  const LONG_PRESS_DELAY_MS = 560;
  const MOVE_TOLERANCE_PX = 10;
  const CLICK_SUPPRESSION_MS = 900;
  const DELETE_BUTTON_SIZE_PX = 34;
  const DELETE_BUTTON_GAP_PX = 7;
  const DELETE_BUTTON_EDGE_PX = 7;
  const MESSAGE_ROW_SELECTOR = ".message-row[data-message-id]";
  const MESSAGE_TARGET_SELECTOR = "[data-chat-message-target]";
  const ACTIVE_ROW_CLASS = "has-inline-message-delete";
  const ACTIVE_TARGET_CLASS = "is-message-action-active";
  const INTERACTIVE_TARGET_SELECTOR = [
    "button",
    "a",
    "summary",
    "input",
    "textarea",
    "select",
    "label",
    "[contenteditable]",
    "[role='button']",
    ".message-menu",
    ".chat-retraction-notice",
  ].join(",");

  let initialized = false;
  let root = null;
  let deleteButton = null;
  let activeMessageId = "";
  let activePartIndex = null;
  let activeTarget = null;
  let activeRow = null;
  let press = null;
  let suppressClickMessageId = "";
  let suppressClickPartIndex = null;
  let suppressClickUntil = 0;
  let lastLongPressAt = 0;
  let busy = false;
  let config = {
    canOpen: () => true,
    onDelete: async () => false,
  };

  function readPartIndex(target) {
    const rawIndex = target?.dataset?.messagePartIndex;
    if (rawIndex === undefined || rawIndex === "") return null;
    const partIndex = Number(rawIndex);
    return Number.isInteger(partIndex) && partIndex >= 0 ? partIndex : null;
  }

  function findMessageTarget(target) {
    if (!(target instanceof Element)) return null;
    const messageTarget = target.closest(MESSAGE_TARGET_SELECTOR);
    if (!messageTarget) return null;
    const row = messageTarget.closest(MESSAGE_ROW_SELECTOR);
    if (!row) return null;
    if (!row.closest(".chat-mode-page.is-active")) return null;
    const messageId = String(row.dataset.messageId || "").trim();
    if (!messageId) return null;
    return {
      row,
      target: messageTarget,
      messageId,
      partIndex: readPartIndex(messageTarget),
    };
  }

  function startedOnInteractiveControl(target, row) {
    if (!(target instanceof Element)) return false;
    const interactive = target.closest(INTERACTIVE_TARGET_SELECTOR);
    return Boolean(interactive && row.contains(interactive));
  }

  function findActiveTarget(messageId, partIndex) {
    const row = Array.from(document.querySelectorAll(MESSAGE_ROW_SELECTOR)).find(
      (candidate) =>
        candidate.dataset.messageId === messageId &&
        candidate.closest(".chat-mode-page.is-active"),
    );
    if (!row) return null;
    const targets = Array.from(row.querySelectorAll(MESSAGE_TARGET_SELECTOR));
    const target =
      partIndex === null
        ? targets[0]
        : targets.find((candidate) => readPartIndex(candidate) === partIndex);
    if (!target) return null;
    return { row, target, messageId, partIndex };
  }

  function clearPress() {
    if (press?.timer) window.clearTimeout(press.timer);
    press = null;
  }

  function setBusy(nextBusy) {
    busy = Boolean(nextBusy);
    if (!root) return;
    root.dataset.busy = String(busy);
    if (deleteButton) {
      deleteButton.disabled = busy;
      deleteButton.setAttribute("aria-busy", String(busy));
      deleteButton.title = busy ? "正在删除" : "删除选中的消息";
    }
  }

  function createLayer() {
    const phoneScreen = document.querySelector(".phone-screen");
    if (!phoneScreen) return null;

    const layer = document.createElement("div");
    layer.className = "chat-message-actions-layer";
    layer.hidden = true;
    layer.setAttribute("aria-hidden", "true");
    layer.dataset.view = "delete";
    layer.innerHTML = `
      <button
        class="chat-message-actions-delete"
        type="button"
        aria-label="删除选中的消息"
        title="删除选中的消息"
        data-chat-message-action="delete"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 6h18"></path>
          <path d="M8 6V4h8v2"></path>
          <path d="m19 6-1 14H6L5 6"></path>
          <path d="M10 11v5"></path>
          <path d="M14 11v5"></path>
        </svg>
      </button>
    `;
    phoneScreen.append(layer);
    deleteButton = layer.querySelector("[data-chat-message-action='delete']");
    return layer;
  }

  function canOpenMessage(messageId) {
    try {
      return config.canOpen(messageId) !== false;
    } catch {
      return false;
    }
  }

  function clearActiveMessage() {
    activeTarget?.classList.remove(ACTIVE_TARGET_CLASS);
    activeRow?.classList.remove(ACTIVE_ROW_CLASS);
    activeTarget = null;
    activeRow = null;
    activeMessageId = "";
    activePartIndex = null;
  }

  function positionDeleteButton() {
    if (
      !root ||
      root.hidden ||
      !deleteButton ||
      !activeTarget?.isConnected ||
      !activeRow?.isConnected
    ) {
      return;
    }

    const layerRect = root.getBoundingClientRect();
    const targetRect = activeTarget.getBoundingClientRect();
    const visibleTop = layerRect.top;
    const visibleBottom = layerRect.bottom;
    if (
      targetRect.width <= 0 ||
      targetRect.height <= 0 ||
      targetRect.bottom <= visibleTop ||
      targetRect.top >= visibleBottom
    ) {
      close({ restoreFocus: false, force: true });
      return;
    }

    const buttonWidth =
      deleteButton.offsetWidth || DELETE_BUTTON_SIZE_PX;
    const buttonHeight =
      deleteButton.offsetHeight || DELETE_BUTTON_SIZE_PX;
    const maxLeft = Math.max(
      DELETE_BUTTON_EDGE_PX,
      layerRect.width - buttonWidth - DELETE_BUTTON_EDGE_PX,
    );
    const maxTop = Math.max(
      DELETE_BUTTON_EDGE_PX,
      layerRect.height - buttonHeight - DELETE_BUTTON_EDGE_PX,
    );
    const left = Math.min(
      maxLeft,
      Math.max(
        DELETE_BUTTON_EDGE_PX,
        targetRect.right -
          layerRect.left +
          DELETE_BUTTON_GAP_PX,
      ),
    );
    const top = Math.min(
      maxTop,
      Math.max(
        DELETE_BUTTON_EDGE_PX,
        targetRect.top -
          layerRect.top +
          (targetRect.height - buttonHeight) / 2,
      ),
    );

    deleteButton.style.left = `${Math.round(left)}px`;
    deleteButton.style.top = `${Math.round(top)}px`;
  }

  function openForMessage(messageId, partIndex = null) {
    const normalizedId = String(messageId || "").trim();
    if (!normalizedId || !root || !canOpenMessage(normalizedId)) return false;
    const normalizedPartIndex =
      partIndex === null || partIndex === undefined || partIndex === ""
        ? null
        : Number(partIndex);
    if (
      normalizedPartIndex !== null &&
      (!Number.isInteger(normalizedPartIndex) || normalizedPartIndex < 0)
    ) {
      return false;
    }

    const targetInfo = findActiveTarget(normalizedId, normalizedPartIndex);
    if (!targetInfo) return false;

    clearActiveMessage();
    activeTarget = targetInfo.target;
    activeRow = targetInfo.row;
    activeMessageId = normalizedId;
    activePartIndex = normalizedPartIndex;
    activeTarget.classList.add(ACTIVE_TARGET_CLASS);
    activeRow.classList.add(ACTIVE_ROW_CLASS);
    setBusy(false);
    root.hidden = false;
    root.setAttribute("aria-hidden", "false");
    window.requestAnimationFrame(positionDeleteButton);
    return true;
  }

  function close(options = {}) {
    if (busy && !options.force) return false;
    clearPress();
    clearActiveMessage();
    if (root) {
      root.hidden = true;
      root.setAttribute("aria-hidden", "true");
    }
    if (deleteButton) {
      deleteButton.style.removeProperty("left");
      deleteButton.style.removeProperty("top");
      deleteButton.disabled = false;
      deleteButton.setAttribute("aria-busy", "false");
      deleteButton.title = "删除选中的消息";
    }
    busy = false;
    return true;
  }

  function beginLongPress(pressed) {
    if (!press || press.pointerId !== pressed.pointerId) return;
    press.longPressed = true;
    lastLongPressAt = Date.now();
    suppressClickMessageId = pressed.messageId;
    suppressClickPartIndex = pressed.partIndex;
    suppressClickUntil = Date.now() + CLICK_SUPPRESSION_MS;
    openForMessage(pressed.messageId, pressed.partIndex);
  }

  function handlePointerDown(event) {
    if (!root || busy) return;
    if (!root.hidden) {
      if (root.contains(event.target)) return;
      close({ restoreFocus: false });
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const targetInfo = findMessageTarget(event.target);
    if (
      !targetInfo ||
      startedOnInteractiveControl(event.target, targetInfo.row)
    ) {
      return;
    }

    clearPress();
    const pressed = {
      pointerId: event.pointerId,
      messageId: targetInfo.messageId,
      partIndex: targetInfo.partIndex,
      clientX: event.clientX,
      clientY: event.clientY,
      longPressed: false,
      timer: null,
    };
    pressed.timer = window.setTimeout(
      () => beginLongPress(pressed),
      LONG_PRESS_DELAY_MS,
    );
    press = pressed;
  }

  function handlePointerMove(event) {
    if (!press || press.pointerId !== event.pointerId) return;
    const movedX = Math.abs(event.clientX - press.clientX);
    const movedY = Math.abs(event.clientY - press.clientY);
    if (movedX > MOVE_TOLERANCE_PX || movedY > MOVE_TOLERANCE_PX) {
      clearPress();
    }
  }

  function handlePointerEnd(event) {
    if (!press || press.pointerId !== event.pointerId) return;
    clearPress();
  }

  function handleContextMenu(event) {
    const targetInfo = findMessageTarget(event.target);
    if (
      !targetInfo ||
      startedOnInteractiveControl(event.target, targetInfo.row)
    ) {
      return;
    }
    event.preventDefault();
    clearPress();
    if (Date.now() - lastLongPressAt < CLICK_SUPPRESSION_MS) return;
    openForMessage(targetInfo.messageId, targetInfo.partIndex);
  }

  function handleClickCapture(event) {
    if (Date.now() >= suppressClickUntil || !suppressClickMessageId) {
      suppressClickMessageId = "";
      return;
    }
    if (root?.contains(event.target)) return;
    const targetInfo = findMessageTarget(event.target);
    if (
      !targetInfo ||
      targetInfo.messageId !== suppressClickMessageId ||
      targetInfo.partIndex !== suppressClickPartIndex
    ) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function handleKeydown(event) {
    if (!root || root.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "Tab" || !deleteButton) return;
    event.preventDefault();
    deleteButton.focus({ preventScroll: true });
  }

  async function deleteActiveMessage() {
    if (busy || !activeMessageId) return;
    const messageId = activeMessageId;
    const partIndex = activePartIndex;
    setBusy(true);
    try {
      await config.onDelete({ messageId, partIndex });
    } catch (error) {
      console.error("删除单条聊天消息失败。", error);
    } finally {
      close({ force: true });
    }
  }

  function handleLayerClick(event) {
    const target =
      event.target instanceof Element
        ? event.target.closest("[data-chat-message-action]")
        : null;
    if (!target || !root?.contains(target) || busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.dataset.chatMessageAction === "delete") {
      void deleteActiveMessage();
    }
  }

  function handleScroll() {
    clearPress();
    if (root && !root.hidden) positionDeleteButton();
  }

  function init(options = {}) {
    if (typeof options.canOpen === "function") {
      config.canOpen = options.canOpen;
    }
    if (typeof options.onDelete === "function") {
      config.onDelete = options.onDelete;
    }
    if (initialized) return api;

    root = createLayer();
    if (!root) {
      throw new Error("没有找到小手机屏幕，无法初始化消息操作。");
    }
    root.addEventListener("click", handleLayerClick);
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("pointermove", handlePointerMove, true);
    document.addEventListener("pointerup", handlePointerEnd, true);
    document.addEventListener("pointercancel", handlePointerEnd, true);
    document.addEventListener("scroll", handleScroll, true);
    document.addEventListener("contextmenu", handleContextMenu, true);
    document.addEventListener("click", handleClickCapture, true);
    document.addEventListener("keydown", handleKeydown, true);
    window.addEventListener("resize", positionDeleteButton, {
      passive: true,
    });
    initialized = true;
    return api;
  }

  const api = {
    init,
    openForMessage,
    close,
    isOpen: () => Boolean(root && !root.hidden),
  };

  window.PocketLabChatMessageActions = api;
})();
