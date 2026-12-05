"use strict";

(() => {
  const elements = {};
  const state = {
    initialized: false,
    options: {},
    groups: [],
    loading: false,
    loadError: "",
    removingIds: new Set(),
    feedback: null,
    refreshSequence: 0,
  };

  function getStore() {
    const store =
      state.options.store || window.PocketLabChatFavoritesStore;
    if (!store) {
      throw new Error("收藏存储模块没有加载。");
    }
    return store;
  }

  function getModel() {
    const model =
      state.options.model || window.PocketLabChatFavoritesModel;
    if (!model) {
      throw new Error("收藏数据模块没有加载。");
    }
    return model;
  }

  function cacheElements() {
    [
      "favorites-view",
      "favorites-back",
      "favorites-count",
      "favorites-feedback",
      "favorites-feedback-title",
      "favorites-feedback-message",
      "favorites-feedback-next",
      "favorites-list",
    ].forEach((id) => {
      elements[id] = document.getElementById(id);
    });
  }

  function bindEvents() {
    elements["favorites-back"]?.addEventListener("click", () => {
      state.options.onExit?.();
    });
    elements["favorites-list"]?.addEventListener("click", (event) => {
      const target =
        event.target instanceof Element
          ? event.target.closest("[data-favorite-action='remove']")
          : null;
      const recordId = String(
        target?.dataset?.favoriteRecordId || "",
      ).trim();
      if (!target || !recordId) return;
      void removeFavorite(recordId);
    });
  }

  function getCharacters() {
    try {
      const characters = state.options.getCharacters?.();
      return Array.isArray(characters) ? characters : [];
    } catch {
      return [];
    }
  }

  function resolveCharacterName(characterId, fallback = "") {
    const character = getCharacters().find(
      (item) => String(item?.id || "") === characterId,
    );
    return String(character?.name || fallback || "未命名角色").trim();
  }

  function formatTimestamp(value) {
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      return "时间未知";
    }
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(timestamp));
  }

  function setFeedback(kind, title, message, nextStep = "") {
    state.feedback = title
      ? { kind, title, message, nextStep }
      : null;
    renderFeedback();
  }

  function renderFeedback() {
    const panel = elements["favorites-feedback"];
    if (!panel) return;
    if (!state.feedback) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    panel.dataset.state = state.feedback.kind || "idle";
    elements["favorites-feedback-title"].textContent =
      state.feedback.title || "";
    elements["favorites-feedback-message"].textContent =
      state.feedback.message || "";
    const next = elements["favorites-feedback-next"];
    next.textContent = state.feedback.nextStep || "";
    next.hidden = !state.feedback.nextStep;
  }

  function createStatePanel(title, message, actionLabel = "", action = null) {
    const panel = document.createElement("div");
    panel.className = "favorites-state";

    const icon = document.createElement("span");
    icon.className = "favorites-state-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.dataset.icon = "bookmark";

    const copy = document.createElement("div");
    const heading = document.createElement("strong");
    heading.textContent = title;
    const description = document.createElement("p");
    description.textContent = message;
    copy.append(heading, description);
    panel.append(icon, copy);

    if (actionLabel && typeof action === "function") {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button favorites-state-action";
      button.textContent = actionLabel;
      button.addEventListener("click", action);
      panel.append(button);
    }
    return panel;
  }

  function createFavoriteCard(record) {
    const card = document.createElement("article");
    card.className = "favorite-card";
    card.dataset.favoriteId = record.id;
    card.setAttribute("role", "listitem");

    const top = document.createElement("div");
    top.className = "favorite-card-top";

    const sender = document.createElement("span");
    sender.className = "favorite-sender";
    sender.dataset.sender = record.sender;
    sender.textContent =
      record.sender === "user"
        ? "我发送"
        : `${resolveCharacterName(
            record.characterId,
            record.characterName,
          )}发送`;

    const mode = document.createElement("span");
    mode.className = "favorite-mode";
    mode.dataset.chatMode = record.chatMode;
    mode.textContent =
      record.chatMode === "offline" ? "线下聊天" : "线上聊天";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "favorite-remove";
    remove.dataset.favoriteAction = "remove";
    remove.dataset.favoriteRecordId = record.id;
    remove.disabled = state.removingIds.has(record.id);
    remove.textContent = state.removingIds.has(record.id)
      ? "正在取消"
      : "取消收藏";
    remove.setAttribute(
      "aria-label",
      `取消收藏：${record.content.slice(0, 40)}`,
    );
    top.append(sender, mode, remove);

    const content = document.createElement("p");
    content.className = "favorite-content";
    content.textContent = record.content;

    const details = document.createElement("div");
    details.className = "favorite-details";
    const favoriteTime = document.createElement("span");
    favoriteTime.textContent = `收藏时间：${formatTimestamp(
      record.createdAt,
    )}`;
    const messageTime = document.createElement("span");
    messageTime.textContent = `原消息时间：${formatTimestamp(
      record.messageCreatedAt,
    )}`;
    details.append(favoriteTime, messageTime);

    if (
      record.sender === "assistant" &&
      record.chatMode === "online" &&
      Number.isInteger(record.bubbleIndex)
    ) {
      const bubble = document.createElement("span");
      bubble.textContent = `原消息第 ${record.bubbleIndex + 1} 条气泡`;
      details.append(bubble);
    }

    card.append(top, content, details);
    return card;
  }

  function createCharacterGroup(group) {
    const section = document.createElement("section");
    section.className = "favorites-character-group";
    section.dataset.characterId = group.characterId;
    section.setAttribute("aria-labelledby", `favorites-${group.characterId}`);

    const header = document.createElement("div");
    header.className = "favorites-character-header";

    const avatar = document.createElement("span");
    avatar.className = "favorites-character-avatar";
    avatar.textContent = Array.from(group.characterName || "角")[0] || "角";
    avatar.setAttribute("aria-hidden", "true");

    const heading = document.createElement("div");
    heading.className = "favorites-character-heading";
    const title = document.createElement("h2");
    title.id = `favorites-${group.characterId}`;
    title.textContent = group.characterName;
    const count = document.createElement("p");
    count.textContent = `${group.records.length} 条收藏`;
    heading.append(title, count);

    header.append(avatar, heading);

    const list = document.createElement("div");
    list.className = "favorite-card-list";
    list.append(...group.records.map(createFavoriteCard));
    section.append(header, list);
    return section;
  }

  function renderList() {
    const list = elements["favorites-list"];
    if (!list) return;

    if (state.loading) {
      list.replaceChildren(
        createStatePanel(
          "正在读取收藏",
          "正在从当前浏览器读取保存在本机的收藏内容。",
        ),
      );
      return;
    }

    if (state.loadError) {
      list.replaceChildren(
        createStatePanel(
          "收藏读取失败",
          state.loadError,
          "重新读取",
          () => refresh(),
        ),
      );
      return;
    }

    if (!state.groups.length) {
      list.replaceChildren(
        createStatePanel(
          "还没有收藏",
          "在聊天中长按一条消息，点击收藏按钮后，内容会保存在这里。",
        ),
      );
      return;
    }

    list.replaceChildren(...state.groups.map(createCharacterGroup));
  }

  function render() {
    const total = state.groups.reduce(
      (sum, group) => sum + group.records.length,
      0,
    );
    if (elements["favorites-count"]) {
      elements["favorites-count"].textContent =
        total > 0 ? `${total} 条` : "0 条";
    }
    renderList();
    renderFeedback();
    if (typeof state.options.hydrateIcons === "function") {
      state.options.hydrateIcons();
    }
  }

  async function refresh(options = {}) {
    const sequence = ++state.refreshSequence;
    state.loading = !options.silent;
    state.loadError = "";
    if (!options.preserveFeedback) state.feedback = null;
    render();

    try {
      const data = await getStore().load();
      if (sequence !== state.refreshSequence) return;
      state.groups = getModel().groupByCharacter(
        data,
        resolveCharacterName,
      );
    } catch (error) {
      if (sequence !== state.refreshSequence) return;
      state.groups = [];
      state.loadError =
        error?.message || "无法读取当前浏览器中的收藏。";
      setFeedback(
        "error",
        "收藏读取失败",
        state.loadError,
        "确认浏览器允许本机存储后点击重新读取。",
      );
    } finally {
      if (sequence !== state.refreshSequence) return;
      state.loading = false;
      render();
    }
  }

  function findRecord(recordId) {
    const id = String(recordId || "").trim();
    for (const group of state.groups) {
      const record = group.records.find((item) => item.id === id);
      if (record) return record;
    }
    return null;
  }

  async function removeFavorite(recordId) {
    const id = String(recordId || "").trim();
    const record = findRecord(id);
    if (!record || state.removingIds.has(id)) return false;

    state.removingIds.add(id);
    setFeedback(
      "idle",
      "正在取消收藏",
      "正在从当前浏览器的收藏列表移除这条消息。",
    );
    renderList();
    try {
      const result = await getStore().remove(id);
      if (!result.removed) {
        throw new Error("这条收藏可能已经被取消，请重新读取收藏列表。");
      }
      await refresh({ silent: true, preserveFeedback: true });
      setFeedback(
        "success",
        "已取消收藏",
        "原聊天消息不会受到影响。",
      );
      return true;
    } catch (error) {
      setFeedback(
        "error",
        "取消收藏失败",
        error?.message || "无法从当前浏览器移除这条收藏。",
        "检查浏览器存储权限和剩余空间后重试。",
      );
      return false;
    } finally {
      state.removingIds.delete(id);
      renderList();
    }
  }

  async function init(options = {}) {
    state.options = { ...state.options, ...options };
    if (!state.initialized) {
      cacheElements();
      bindEvents();
      state.initialized = true;
    }
    await refresh();
    return api;
  }

  async function open(options = {}) {
    state.options = { ...state.options, ...options };
    if (!state.initialized) {
      return init(state.options);
    }
    await refresh();
    elements["favorites-back"]?.focus({ preventScroll: true });
    return api;
  }

  const api = {
    init,
    open,
    refresh,
    removeFavorite,
    getState: () => ({
      groups: state.groups.map((group) => ({
        ...group,
        records: group.records.slice(),
      })),
      loading: state.loading,
      loadError: state.loadError,
      feedback: state.feedback ? { ...state.feedback } : null,
    }),
  };

  window.PocketLabFavoritesApp = api;
})();
