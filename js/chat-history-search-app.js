"use strict";

(() => {
  const SEARCH_DELAY_MS = 140;
  const RESULT_LIMIT = 100;

  let elements = null;
  let currentRoleId = "";
  let currentRoleName = "当前角色";
  let restoreFocusElement = null;
  let allMessages = [];
  let recordsLoaded = false;
  let loadError = null;
  let loadSequence = 0;
  let searchTimer = 0;

  function cacheElements() {
    const page = document.getElementById("character-history-page");
    if (!page) return false;

    elements = {
      page,
      back: document.getElementById("character-history-back"),
      roleName: document.getElementById("character-history-role-name"),
      form: document.getElementById("character-history-search-form"),
      input: document.getElementById("character-history-search-input"),
      clear: document.getElementById("character-history-search-clear"),
      submit: document.getElementById("character-history-search-submit"),
      status: document.getElementById("character-history-search-status"),
      results: document.getElementById("character-history-search-results"),
    };
    return true;
  }

  function initialize() {
    if (elements) return;
    if (!cacheElements()) return;

    elements.back.addEventListener("click", () => close());
    elements.form.addEventListener("submit", (event) => {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      performSearch();
    });
    elements.input.addEventListener("input", handleInput);
    elements.clear.addEventListener("click", clearSearch);
    elements.page.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    });
  }

  function isOpen() {
    initialize();
    return Boolean(
      elements && !elements.page.classList.contains("is-hidden"),
    );
  }

  function open(options = {}) {
    initialize();
    if (!elements) return false;

    const roleId = String(options.roleId || "").trim();
    if (!roleId) return false;

    currentRoleId = roleId;
    currentRoleName =
      String(options.characterName || "").trim() || "当前角色";
    restoreFocusElement =
      options.trigger instanceof HTMLElement ? options.trigger : null;
    allMessages = [];
    recordsLoaded = false;
    loadError = null;
    window.clearTimeout(searchTimer);
    searchTimer = 0;
    const sequence = ++loadSequence;

    elements.page.classList.remove("is-hidden");
    elements.page.setAttribute("aria-hidden", "false");
    elements.roleName.textContent = currentRoleName;
    elements.input.value = "";
    updateClearButton();
    renderLoading("正在读取当前角色的聊天记录…");

    window.setTimeout(() => {
      if (isOpen()) elements.input.focus();
    }, 50);

    void loadMessages(roleId, sequence);
    return true;
  }

  function close(options = {}) {
    initialize();
    if (!elements) return;

    loadSequence += 1;
    window.clearTimeout(searchTimer);
    searchTimer = 0;
    currentRoleId = "";
    allMessages = [];
    recordsLoaded = false;
    loadError = null;
    elements.page.classList.add("is-hidden");
    elements.page.setAttribute("aria-hidden", "true");
    elements.results.replaceChildren();

    if (options.shouldFocus !== false) {
      const focusTarget = restoreFocusElement;
      window.setTimeout(() => {
        if (focusTarget && focusTarget.isConnected) focusTarget.focus();
      }, 30);
    }
  }

  async function loadMessages(roleId, sequence) {
    try {
      if (!window.PocketLabStorage?.getMessages) {
        throw new Error("聊天记录存储模块没有加载。");
      }

      const messages = await window.PocketLabStorage.getMessages(roleId);
      if (
        sequence !== loadSequence ||
        roleId !== currentRoleId ||
        !isOpen()
      ) {
        return;
      }

      allMessages = Array.isArray(messages) ? messages : [];
      recordsLoaded = true;
      loadError = null;
      renderInitialState();
      performSearch();
    } catch (error) {
      if (
        sequence !== loadSequence ||
        roleId !== currentRoleId ||
        !isOpen()
      ) {
        return;
      }

      loadError =
        window.PocketLabStorage?.describeError?.(error, "读取聊天记录") || {
          title: "读取聊天记录失败",
          message: String(error?.message || error),
          nextStep: "请刷新页面后重试；如果仍然失败，请检查本机存储权限。",
        };
      renderLoadError();
    }
  }

  function handleInput() {
    updateClearButton();
    window.clearTimeout(searchTimer);

    if (!elements.input.value.trim()) {
      if (recordsLoaded) renderInitialState();
      else if (loadError) renderLoadError();
      else renderLoading("正在读取当前角色的聊天记录…");
      return;
    }

    if (loadError) {
      renderLoadError();
      return;
    }
    if (!recordsLoaded) {
      renderLoading("正在读取记录，随后会显示搜索结果…");
      return;
    }

    searchTimer = window.setTimeout(performSearch, SEARCH_DELAY_MS);
  }

  function clearSearch() {
    window.clearTimeout(searchTimer);
    elements.input.value = "";
    updateClearButton();
    if (recordsLoaded) renderInitialState();
    else if (loadError) renderLoadError();
    else renderLoading("正在读取当前角色的聊天记录…");
    elements.input.focus();
  }

  function updateClearButton() {
    const hasText = Boolean(elements.input.value);
    elements.clear.classList.toggle("is-hidden", !hasText);
    elements.input.setAttribute("aria-label", "输入关键词搜索当前角色的聊天记录");
  }

  function performSearch() {
    if (!recordsLoaded) return;
    if (loadError) {
      renderLoadError();
      return;
    }

    const query = elements.input.value.trim();
    if (!query) {
      renderInitialState();
      return;
    }

    const model = window.PocketLabChatHistorySearchModel;
    if (!model?.searchMessages) {
      renderState(
        "error",
        "搜索模块没有加载",
        "请刷新页面后重试。",
        "alert-triangle",
      );
      return;
    }

    const result = model.searchMessages(allMessages, query, {
      roleId: currentRoleId,
      limit: RESULT_LIMIT,
    });
    renderResults(result, query);
  }

  function renderResults(result, query) {
    elements.results.replaceChildren();
    elements.status.dataset.state = result.total ? "ready" : "empty";

    if (!result.total) {
      elements.status.textContent = "没有匹配的记录";
      elements.results.append(
        createState(
          "search",
          "没有找到相关记录",
          `“${query}”没有出现在当前角色的聊天记录中，试试更短的关键词。`,
          "empty",
        ),
      );
      return;
    }

    const shown = result.items.length;
    elements.status.textContent =
      result.total > shown
        ? `找到 ${result.total} 条记录，显示最近 ${shown} 条`
        : `找到 ${result.total} 条记录`;

    const fragment = document.createDocumentFragment();
    result.items.forEach((item) => {
      fragment.append(createResultRow(item, result.query));
    });
    elements.results.append(fragment);
    elements.results.scrollTop = 0;
  }

  function createResultRow(item, query) {
    const row = document.createElement("article");
    row.className = "chat-history-search-result";
    row.dataset.messageId = item.id;
    row.dataset.role = item.role;
    row.dataset.chatMode = item.chatMode;

    const meta = document.createElement("div");
    meta.className = "chat-history-search-result-meta";

    const role = document.createElement("strong");
    role.className = "chat-history-search-result-role";
    role.textContent = item.role === "user" ? "我" : currentRoleName;

    const mode = document.createElement("span");
    mode.className = `chat-history-search-result-mode is-${item.chatMode}`;
    mode.textContent = item.chatMode === "offline" ? "线下" : "线上";

    const time = document.createElement("time");
    time.className = "chat-history-search-result-time";
    const date = toValidDate(item.createdAt);
    time.dateTime = date ? date.toISOString() : "";
    time.textContent = formatResultTime(item.createdAt);

    meta.append(role, mode, time);

    const copy = document.createElement("p");
    copy.className = "chat-history-search-result-copy";
    appendHighlightedText(copy, item.snippet, query);
    row.title = item.text;
    row.append(meta, copy);
    return row;
  }

  function appendHighlightedText(container, text, query) {
    const source = String(text || "");
    const keyword = String(query || "").trim();
    if (!source || !keyword) {
      container.textContent = source;
      return;
    }

    const lowerSource = source.toLowerCase();
    const lowerKeyword = keyword.toLowerCase();
    let cursor = 0;
    let matchIndex = lowerSource.indexOf(lowerKeyword, cursor);

    while (matchIndex >= 0) {
      if (matchIndex > cursor) {
        container.append(source.slice(cursor, matchIndex));
      }
      const mark = document.createElement("mark");
      mark.textContent = source.slice(
        matchIndex,
        matchIndex + keyword.length,
      );
      container.append(mark);
      cursor = matchIndex + keyword.length;
      matchIndex = lowerSource.indexOf(lowerKeyword, cursor);
    }

    if (cursor < source.length) container.append(source.slice(cursor));
  }

  function formatResultTime(timestamp) {
    const date = toValidDate(timestamp);
    if (!date) return "时间未知";

    try {
      return new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date);
    } catch {
      return date.toLocaleString();
    }
  }

  function toValidDate(timestamp) {
    const value = Number(timestamp);
    if (!value || !Number.isFinite(value)) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function renderInitialState() {
    elements.status.dataset.state = "idle";
    elements.results.replaceChildren();

    if (!allMessages.length) {
      elements.status.textContent = "当前角色还没有聊天记录";
      elements.results.append(
        createState(
          "message-square-text",
          "这里还没有记录",
          `和${currentRoleName}发送消息后，就可以在这里搜索。`,
          "empty",
        ),
      );
      return;
    }

    elements.status.textContent = `当前保留 ${allMessages.length} 条记录`;
    elements.results.append(
      createState(
        "search",
        "输入关键词开始搜索",
        `只会查找与${currentRoleName}的聊天，不会混入其他角色。`,
        "idle",
      ),
    );
  }

  function renderLoading(message) {
    elements.status.dataset.state = "loading";
    elements.status.textContent = "正在读取";
    elements.results.replaceChildren(
      createState("loader", "正在读取聊天记录", message, "loading"),
    );
  }

  function renderLoadError() {
    if (!loadError) return;
    renderState(
      "error",
      loadError.title || "读取聊天记录失败",
      `${loadError.message || "本机存储暂时不可用。"}${
        loadError.nextStep ? ` ${loadError.nextStep}` : ""
      }`,
      "alert-triangle",
    );
  }

  function renderState(kind, title, copy, iconName) {
    elements.status.dataset.state = kind;
    elements.status.textContent = title;
    elements.results.replaceChildren(
      createState(iconName, title, copy, kind),
    );
  }

  function createState(iconName, title, copy, kind) {
    const state = document.createElement("div");
    state.className = `chat-history-search-state is-${kind || "idle"}`;

    const icon = document.createElement("span");
    icon.className = "chat-history-search-state-icon";
    icon.dataset.icon = iconName || "search";
    icon.setAttribute("aria-hidden", "true");

    const heading = document.createElement("strong");
    heading.textContent = title;

    const description = document.createElement("p");
    description.textContent = copy;

    state.append(icon, heading, description);
    window.setTimeout(() => window.hydrateIcons?.(), 0);
    return state;
  }

  const api = Object.freeze({
    close,
    isOpen,
    open,
  });

  window.PocketLabChatHistorySearchApp = api;
})();
