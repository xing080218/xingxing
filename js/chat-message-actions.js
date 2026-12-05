(() => {
  "use strict";

  const LONG_PRESS_DELAY_MS = 560;
  const MOVE_TOLERANCE_PX = 10;
  const CLICK_SUPPRESSION_MS = 900;
  const ACTION_BUTTON_SIZE_PX = 34;
  const ACTION_BUTTON_GAP_PX = 7;
  const ACTION_EDGE_PX = 7;
  const MESSAGE_ROW_SELECTOR = ".message-row[data-message-id]";
  const MESSAGE_TARGET_SELECTOR = "[data-chat-message-target]";
  const ACTIVE_ROW_CLASS = "has-inline-message-actions";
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
  let actionRail = null;
  let favoriteButton = null;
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
    canFavorite: () => true,
    canDelete: () => true,
    onFavorite: async () => false,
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
    const row = Array.from(
      document.querySelectorAll(MESSAGE_ROW_SELECTOR),
    ).find(
      (candidate) =>
        candidate.dataset.messageId === messageId &&
        candidate.closest(".chat-mode-page.is-active"),
    );
    if (!row) return null;
    const targets = Array.from(
      row.querySelectorAll(MESSAGE_TARGET_SELECTOR),
    );
    const target =
      partIndex === null
        ? targets[0]
        : targets.find(
            (candidate) => readPartIndex(candidate) === partIndex,
          );
    if (!target) return null;
    return { row, target, messageId, partIndex };
  }

  function clearPress() {
    if (press?.timer) window.clearTimeout(press.timer);
    press = null;
  }

  function getActionDetails(
    messageId = activeMessageId,
    partIndex = activePartIndex,
  ) {
    return {
      messageId: String(messageId || "").trim(),
      partIndex:
        partIndex === null ||
        partIndex === undefined ||
        partIndex === ""
          ? null
          : Number(partIndex),
    };
  }

  function canRun(rule, details = getActionDetails()) {
    const handler = config[rule];
    if (typeof handler !== "function" || !details.messageId) return false;
    try {
      return handler(details) !== false;
    } catch {
      return false;
    }
  }

  function syncActionButtons() {
    if (!favoriteButton || !deleteButton) return;
    const details = getActionDetails();
    favoriteButton.disabled =
      busy || !canRun("canFavorite", details);
    deleteButton.disabled =
      busy || !canRun("canDelete", details);
    favoriteButton.setAttribute("aria-busy", String(busy));
    deleteButton.setAttribute("aria-busy", String(busy));
    favoriteButton.title = busy ? "正在收藏" : "收藏选中消息";
    deleteButton.title = busy ? "正在删除" : "删除选中消息";
  }

  function setBusy(nextBusy) {
    busy = Boolean(nextBusy);
    if (root) root.dataset.busy = String(busy);
    syncActionButtons();
  }

  function createIcon(paths) {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        ${paths}
      </svg>
    `;
  }

  function createLayer() {
    const phoneScreen = document.querySelector(".phone-screen");
    if (!phoneScreen) return null;

    const layer = document.createElement("div");
    layer.className = "chat-message-actions-layer";
    layer.hidden = true;
    layer.setAttribute("aria-hidden", "true");

    const rail = document.createElement("div");
    rail.className = "chat-message-actions-rail";
    rail.setAttribute("role", "group");
    rail.setAttribute("aria-label", "消息操作");

    const favorite = document.createElement("button");
    favorite.type = "button";
    favorite.className =
      "chat-message-action-button chat-message-action-favorite";
    favorite.setAttribute("aria-label", "收藏选中消息");
    favorite.title = "收藏选中消息";
    favorite.dataset.chatMessageAction = "favorite";
    favorite.innerHTML = createIcon(
      '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"></path>',
    );

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className =
      "chat-message-action-button chat-message-action-delete";
    remove.setAttribute("aria-label", "删除选中消息");
    remove.title = "删除选中消息";
    remove.dataset.chatMessageAction = "delete";
    remove.innerHTML = createIcon(
      '<path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="m19 6-1 14H6L5 6"></path><path d="M10 11v5"></path><path d="M14 11v5"></path>',
    );

    rail.append(favorite, remove);
    layer.append(rail);
    phoneScreen.append(layer);
    actionRail = rail;
    favoriteButton = favorite;
    deleteButton = remove;
    return layer;
  }

  function clearActiveMessage() {
    activeTarget?.classList.remove(ACTIVE_TARGET_CLASS);
    activeRow?.classList.remove(ACTIVE_ROW_CLASS);
    activeTarget = null;
    activeRow = null;
    activeMessageId = "";
    activePartIndex = null;
  }

  function positionActionRail() {
    if (
      !root ||
      root.hidden ||
      !actionRail ||
      !activeTarget?.isConnected ||
      !activeRow?.isConnected
    ) {
      return;
    }

    const layerRect = root.getBoundingClientRect();
    const targetRect = activeTarget.getBoundingClientRect();
    if (
      targetRect.width <= 0 ||
      targetRect.height <= 0 ||
      targetRect.bottom <= layerRect.top ||
      targetRect.top >= layerRect.bottom
    ) {
      close({ restoreFocus: false, force: true });
      return;
    }

    const buttonWidth = Math.max(
      ACTION_BUTTON_SIZE_PX,
      favoriteButton?.offsetWidth || 0,
      deleteButton?.offsetWidth || 0,
    );
    const railWidth =
      buttonWidth * 2 + ACTION_BUTTON_GAP_PX;
    const railHeight = actionRail.offsetHeight || ACTION_BUTTON_SIZE_PX;
    const minLeft = ACTION_EDGE_PX;
    const maxLeft = Math.max(
      minLeft,
      layerRect.width - railWidth - ACTION_EDGE_PX,
    );
    const rightCandidate =
      targetRect.right - layerRect.left + ACTION_BUTTON_GAP_PX;
    const leftCandidate =
      targetRect.left -
      layerRect.left -
      railWidth -
      ACTION_BUTTON_GAP_PX;
    const left =
      rightCandidate <= maxLeft
        ? Math.max(minLeft, rightCandidate)
        : leftCandidate >= minLeft
          ? Math.min(maxLeft, leftCandidate)
          : maxLeft;
    const maxTop = Math.max(
      ACTION_EDGE_PX,
      layerRect.height - railHeight - ACTION_EDGE_PX,
    );
    const top = Math.min(
      maxTop,
      Math.max(
        ACTION_EDGE_PX,
        targetRect.top -
          layerRect.top +
          (targetRect.height - railHeight) / 2,
      ),
    );

    actionRail.style.left = `${Math.round(left)}px`;
    actionRail.style.top = `${Math.round(top)}px`;
  }

  function focusFirstEnabledAction() {
    const button = [favoriteButton, deleteButton].find(
      (candidate) => candidate && !candidate.disabled,
    );
    button?.focus({ preventScroll: true });
  }

  function openForMessage(messageId, partIndex = null) {
    const normalizedId = String(messageId || "").trim();
    if (!normalizedId || !root) return false;
    const normalizedPartIndex =
      partIndex === null || partIndex === undefined || partIndex === ""
        ? null
        : Number(partIndex);
    if (
      normalizedPartIndex !== null &&
      (!Number.isInteger(normalizedPartIndex) ||
        normalizedPartIndex < 0)
    ) {
      return false;
    }

    const targetInfo = findActiveTarget(
      normalizedId,
      normalizedPartIndex,
    );
    if (!targetInfo) return false;
    const details = getActionDetails(
      normalizedId,
      normalizedPartIndex,
    );
    if (
      !canRun("canOpen", details) ||
      (!canRun("canFavorite", details) &&
        !canRun("canDelete", details))
    ) {
      return false;
    }

    clearActiveMessage();
    activeTarget = targetInfo.target;
    activeRow = targetInfo.row;
    activeMessageId = normalizedId;
    activePartIndex = normalizedPartIndex;
    activeTarget.classList.add(ACTIVE_TARGET_CLASS);
    activeRow.classList.add(ACTIVE_ROW_CLASS);
    busy = false;
    syncActionButtons();
    root.hidden = false;
    root.setAttribute("aria-hidden", "false");
    window.requestAnimationFrame(() => {
      positionActionRail();
      focusFirstEnabledAction();
    });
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
    if (actionRail) {
      actionRail.style.removeProperty("left");
      actionRail.style.removeProperty("top");
    }
    busy = false;
    if (favoriteButton) favoriteButton.disabled = false;
    if (deleteButton) deleteButton.disabled = false;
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
      if (actionRail?.contains(event.target)) return;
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
    if (
      movedX > MOVE_TOLERANCE_PX ||
      movedY > MOVE_TOLERANCE_PX
    ) {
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
    if (event.key !== "Tab" || !actionRail) return;
    const enabledButtons = [favoriteButton, deleteButton].filter(
      (button) => button && !button.disabled,
    );
    if (!enabledButtons.length) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    const currentIndex = enabledButtons.indexOf(
      document.activeElement,
    );
    const direction = event.shiftKey ? -1 : 1;
    const nextIndex =
      currentIndex < 0
        ? 0
        : (currentIndex + direction + enabledButtons.length) %
          enabledButtons.length;
    enabledButtons[nextIndex].focus({ preventScroll: true });
  }

  async function runAction(actionName) {
    if (busy || !activeMessageId) return false;
    const details = getActionDetails();
    const canRunRule =
      actionName === "favorite" ? "canFavorite" : "canDelete";
    const callback =
      actionName === "favorite"
        ? config.onFavorite
        : config.onDelete;
    if (
      !canRun(canRunRule, details) ||
      typeof callback !== "function"
    ) {
      return false;
    }

    setBusy(true);
    try {
      return await callback(details);
    } catch (error) {
      console.error(
        actionName === "favorite"
          ? "收藏聊天消息失败。"
          : "删除聊天消息失败。",
        error,
      );
      return false;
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
    const actionName = target.dataset.chatMessageAction;
    if (actionName === "favorite" || actionName === "delete") {
      void runAction(actionName);
    }
  }

  function handleScroll() {
    clearPress();
    if (root && !root.hidden) positionActionRail();
  }

  function init(options = {}) {
    [
      "canOpen",
      "canFavorite",
      "canDelete",
      "onFavorite",
      "onDelete",
    ].forEach((name) => {
      if (typeof options[name] === "function") {
        config[name] = options[name];
      }
    });
    if (initialized) return api;

    root = createLayer();
    if (!root) {
      throw new Error(
        "没有找到小手机屏幕，无法初始化消息操作。",
      );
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
    window.addEventListener("resize", positionActionRail, {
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
