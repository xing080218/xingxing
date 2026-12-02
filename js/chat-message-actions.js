(() => {
  "use strict";

  const LONG_PRESS_DELAY_MS = 560;
  const MOVE_TOLERANCE_PX = 10;
  const CLICK_SUPPRESSION_MS = 900;
  const MESSAGE_ROW_SELECTOR = ".message-row[data-message-id]";
  const MESSAGE_TARGET_SELECTOR = "[data-chat-message-target]";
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
  let activeMessageId = "";
  let activePartIndex = null;
  let activeTarget = null;
  let previousFocus = null;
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
    const targets = Array.from(
      row.querySelectorAll(MESSAGE_TARGET_SELECTOR),
    );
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

  function setView(viewName) {
    if (!root) return;
    root.querySelectorAll("[data-chat-message-actions-view]").forEach((view) => {
      const isCurrent = view.dataset.chatMessageActionsView === viewName;
      view.hidden = !isCurrent;
    });
    root.dataset.view = viewName;
    if (viewName === "confirm") {
      window.requestAnimationFrame(() => {
        root
          ?.querySelector("[data-chat-message-action='confirm']")
          ?.focus();
      });
      return;
    }
    window.requestAnimationFrame(() => {
      root
        ?.querySelector("[data-chat-message-action='delete']")
        ?.focus();
    });
  }

  function setBusy(nextBusy) {
    if (!root) return;
    busy = Boolean(nextBusy);
    root.dataset.busy = String(busy);
    root.querySelectorAll("[data-chat-message-action]").forEach((button) => {
      button.disabled = busy;
    });
    const confirmButton = root.querySelector(
      "[data-chat-message-action='confirm']",
    );
    if (confirmButton) {
      confirmButton.textContent = busy ? "正在删除..." : "确认删除";
    }
  }

  function createLayer() {
    const phoneScreen = document.querySelector(".phone-screen");
    if (!phoneScreen) return null;

    const layer = document.createElement("div");
    layer.className = "chat-message-actions-layer";
    layer.hidden = true;
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = `
      <button
        class="chat-message-actions-backdrop"
        type="button"
        aria-label="关闭消息操作"
        data-chat-message-action="close"
      ></button>
      <section
        class="chat-message-actions-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-message-actions-title"
        aria-describedby="chat-message-actions-description"
      >
        <span class="chat-message-actions-handle" aria-hidden="true"></span>
        <header class="chat-message-actions-header">
          <div>
            <h2 id="chat-message-actions-title">消息操作</h2>
            <p id="chat-message-actions-description">
              只处理选中的这一条，其他消息和气泡都会保留。
            </p>
          </div>
          <button
            class="chat-message-actions-close"
            type="button"
            aria-label="关闭消息操作"
            data-chat-message-action="close"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18"></path>
              <path d="m6 6 12 12"></path>
            </svg>
          </button>
        </header>

        <div class="chat-message-actions-view" data-chat-message-actions-view="actions">
          <button
            class="chat-message-actions-delete"
            type="button"
            data-chat-message-action="delete"
          >
            <span class="chat-message-actions-button-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 6h18"></path>
                <path d="M8 6V4h8v2"></path>
                <path d="m19 6-1 14H6L5 6"></path>
                <path d="M10 11v5"></path>
                <path d="M14 11v5"></path>
              </svg>
            </span>
            <span>
              <strong>删除选中的这一条</strong>
              <small data-chat-message-actions-owner>删除后无法恢复</small>
            </span>
          </button>
          <button
            class="chat-message-actions-cancel"
            type="button"
            data-chat-message-action="close"
          >
            取消
          </button>
        </div>

        <div
          class="chat-message-actions-view chat-message-actions-confirm"
          data-chat-message-actions-view="confirm"
          hidden
        >
          <div class="chat-message-actions-warning" role="alert">
            <span aria-hidden="true">!</span>
            <p>
              <strong>确认删除选中的这一条？</strong>
              删除后会立即写入本机，刷新页面也不会恢复。
            </p>
          </div>
          <div class="chat-message-actions-confirm-buttons">
            <button
              class="chat-message-actions-cancel"
              type="button"
              data-chat-message-action="back"
            >
              取消
            </button>
            <button
              class="chat-message-actions-confirm-delete"
              type="button"
              data-chat-message-action="confirm"
            >
              确认删除
            </button>
          </div>
        </div>
      </section>
    `;
    phoneScreen.append(layer);
    return layer;
  }

  function canOpenMessage(messageId) {
    try {
      return config.canOpen(messageId) !== false;
    } catch {
      return false;
    }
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

    activeTarget?.classList.remove("is-message-action-active");
    activeTarget = targetInfo.target;
    activeMessageId = normalizedId;
    activePartIndex = normalizedPartIndex;
    previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    activeTarget.classList.add("is-message-action-active");

    const owner = root.querySelector("[data-chat-message-actions-owner]");
    if (owner) {
      owner.textContent = targetInfo.row.classList.contains("message-row-user")
        ? "这是你发送的消息，删除后无法恢复"
        : "这是角色发送的一条气泡，删除后无法恢复";
    }
    setBusy(false);
    setView("actions");
    root.hidden = false;
    root.setAttribute("aria-hidden", "false");
    return true;
  }

  function close(options = {}) {
    if (busy && !options.force) return false;
    clearPress();
    activeTarget?.classList.remove("is-message-action-active");
    activeTarget = null;
    activeMessageId = "";
    activePartIndex = null;
    if (!root) return true;
    root.hidden = true;
    root.setAttribute("aria-hidden", "true");
    root.dataset.busy = "false";
    busy = false;
    if (options.restoreFocus !== false && previousFocus?.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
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
    if (!root || !root.hidden || busy) return;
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
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      root.querySelectorAll("button:not([disabled]), [href], [tabindex='0']"),
    ).filter(
      (node) =>
        !node.hidden &&
        !node.disabled &&
        node.getClientRects().length > 0,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function confirmDelete() {
    if (busy || !activeMessageId) return;
    const messageId = activeMessageId;
    const partIndex = activePartIndex;
    setBusy(true);
    try {
      await config.onDelete({ messageId, partIndex });
    } catch (error) {
      console.error("删除单条聊天消息失败。", error);
    } finally {
      setBusy(false);
      close({ restoreFocus: false, force: true });
    }
  }

  function handleLayerClick(event) {
    const target =
      event.target instanceof Element
        ? event.target.closest("[data-chat-message-action]")
        : null;
    if (!target || !root?.contains(target)) return;
    event.preventDefault();
    event.stopPropagation();
    const action = target.dataset.chatMessageAction;
    if (busy && action !== "close") return;
    if (action === "close") {
      close();
      return;
    }
    if (action === "delete") {
      setView("confirm");
      return;
    }
    if (action === "back") {
      setView("actions");
      return;
    }
    if (action === "confirm") {
      void confirmDelete();
    }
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
    document.addEventListener("scroll", clearPress, true);
    document.addEventListener("contextmenu", handleContextMenu, true);
    document.addEventListener("click", handleClickCapture, true);
    document.addEventListener("keydown", handleKeydown, true);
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
