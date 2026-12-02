"use strict";

(() => {
  const elements = {};
  const state = {
    initialized: false,
    options: {},
    characters: [],
    roleId: "",
    chatMode: "online",
    records: [],
    loading: false,
    loadError: "",
    editingId: "",
    editingRoleId: "",
    editingChatMode: "online",
    saving: false,
    retryingIds: new Set(),
    refreshSequence: 0,
    feedback: null,
    thresholds: {
      short: 20,
      long: 20,
    },
    thresholdsChatMode: "",
    thresholdSaving: false,
    thresholdError: "",
  };

  const TYPE_LABELS = Object.freeze({
    short: "短期记忆",
    long: "长期记忆",
  });

  function getStore() {
    const store =
      state.options.store || window.PocketLabMemoryStore;
    if (!store) {
      throw new Error("记忆存储模块没有加载。");
    }
    return store;
  }

  function getChatMemory() {
    const service =
      state.options.chatMemory || window.PocketLabChatMemory;
    if (!service) {
      throw new Error("Memory chat service is not loaded.");
    }
    return service;
  }

  function getSettings() {
    return state.options.settings || window.PocketLabSettings || null;
  }

  function cacheElements() {
    [
      "memory-view",
      "memory-back",
      "add-memory",
      "memory-role-select",
      "memory-mode-switch",
      "memory-mode-online",
      "memory-mode-offline",
      "memory-counter",
      "memory-short-threshold",
      "memory-long-threshold",
      "memory-threshold-description",
      "save-memory-thresholds",
      "memory-threshold-error",
      "memory-short-rule",
      "memory-long-rule",
      "memory-feedback",
      "memory-feedback-title",
      "memory-feedback-message",
      "memory-feedback-next",
      "memory-short-count",
      "memory-long-count",
      "memory-short-list",
      "memory-long-list",
      "memory-modal",
      "memory-modal-title",
      "close-memory-modal",
      "memory-form",
      "memory-type",
      "memory-title",
      "memory-summary",
      "memory-title-error",
      "memory-summary-error",
      "memory-form-error",
      "cancel-memory",
      "save-memory",
      "save-memory-label",
    ].forEach((id) => {
      elements[id] = document.getElementById(id);
    });
  }

  function bindEvents() {
    elements["memory-back"]?.addEventListener("click", () => {
      state.options.onExit?.();
    });
    elements["add-memory"]?.addEventListener("click", () => openEditor());
    elements["memory-role-select"]?.addEventListener("change", (event) => {
      void refresh({ roleId: event.target.value });
    });
    [
      elements["memory-mode-online"],
      elements["memory-mode-offline"],
    ].forEach((button) => {
      button?.addEventListener("click", () => {
        const chatMode = button.dataset.memoryMode;
        if (!chatMode || chatMode === state.chatMode) return;
        void refresh({ chatMode });
      });
    });
    elements["memory-mode-switch"]?.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const targetMode =
        state.chatMode === "online" ? "offline" : "online";
      const target =
        targetMode === "offline"
          ? elements["memory-mode-offline"]
          : elements["memory-mode-online"];
      target?.focus();
      if (!target?.disabled) {
        void refresh({ chatMode: targetMode });
      }
    });
    elements["save-memory-thresholds"]?.addEventListener(
      "click",
      saveThresholds,
    );
    elements["memory-short-threshold"]?.addEventListener("input", () => {
      setThresholdError("");
    });
    elements["memory-long-threshold"]?.addEventListener("input", () => {
      setThresholdError("");
    });
    [
      elements["memory-short-threshold"],
      elements["memory-long-threshold"],
    ].forEach((input) => {
      input?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          void saveThresholds();
        }
      });
    });
    elements["close-memory-modal"]?.addEventListener("click", closeEditor);
    elements["cancel-memory"]?.addEventListener("click", closeEditor);
    elements["memory-modal"]?.addEventListener("click", (event) => {
      if (event.target === elements["memory-modal"] && !state.saving) {
        closeEditor();
      }
    });
    elements["memory-form"]?.addEventListener("submit", saveEditor);
    elements["memory-title"]?.addEventListener("input", () => {
      clearFieldError("memory-title", "memory-title-error");
    });
    elements["memory-summary"]?.addEventListener("input", () => {
      clearFieldError("memory-summary", "memory-summary-error");
      setFormError("");
    });
    elements["memory-type"]?.addEventListener("change", () => {
      setFormError("");
    });
    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        elements["memory-modal"] &&
        !elements["memory-modal"].classList.contains("is-hidden") &&
        !state.saving
      ) {
        closeEditor();
      }
    });
  }

  function setFeedback(kind, title, message, nextStep = "") {
    state.feedback = title
      ? { kind, title, message, nextStep }
      : null;
    renderFeedback();
  }

  function renderFeedback() {
    const panel = elements["memory-feedback"];
    if (!panel) return;
    if (!state.feedback) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    panel.dataset.state = state.feedback.kind || "idle";
    elements["memory-feedback-title"].textContent =
      state.feedback.title || "";
    elements["memory-feedback-message"].textContent =
      state.feedback.message || "";
    const next = elements["memory-feedback-next"];
    next.textContent = state.feedback.nextStep || "";
    next.hidden = !state.feedback.nextStep;
  }

  function setFormError(message) {
    const panel = elements["memory-form-error"];
    if (!panel) return;
    panel.textContent = message || "";
    panel.hidden = !message;
  }

  function setThresholdError(message) {
    state.thresholdError = message || "";
    const panel = elements["memory-threshold-error"];
    if (!panel) return;
    panel.textContent = state.thresholdError;
    panel.hidden = !state.thresholdError;
  }

  function clearFieldError(fieldId, errorId) {
    const field = elements[fieldId];
    const error = elements[errorId];
    field?.closest(".field")?.classList.remove("has-error");
    if (error) error.textContent = "";
  }

  function showFieldError(fieldId, errorId, message) {
    const field = elements[fieldId];
    const error = elements[errorId];
    field?.closest(".field")?.classList.add("has-error");
    if (error) error.textContent = message || "";
  }

  function clearFieldErrors() {
    clearFieldError("memory-title", "memory-title-error");
    clearFieldError("memory-summary", "memory-summary-error");
    setFormError("");
  }

  function normalizeThreshold(value, fallback) {
    const number = Number(value);
    return Number.isInteger(number) && number >= 1 && number <= 1000
      ? number
      : fallback;
  }

  function getChatModeLabel(chatMode = state.chatMode) {
    return normalizeChatMode(chatMode) === "offline"
      ? "线下聊天"
      : "线上聊天";
  }

  function readThresholdForm() {
    const inputs = [
      {
        element: elements["memory-short-threshold"],
        label: "短期记忆触发条数",
        key: "short",
      },
      {
        element: elements["memory-long-threshold"],
        label: "长期记忆触发条数",
        key: "long",
      },
    ];
    const values = {};
    for (const input of inputs) {
      const raw = String(input.element?.value || "").trim();
      const number = Number(raw);
      if (
        !/^\d+$/.test(raw) ||
        !Number.isInteger(number) ||
        number < 1 ||
        number > 1000
      ) {
        input.element?.setAttribute("aria-invalid", "true");
        setThresholdError(
          `${input.label}必须是 1 到 1000 之间的整数。`,
        );
        input.element?.focus();
        return null;
      }
      input.element?.removeAttribute("aria-invalid");
      values[input.key] = number;
    }
    return values;
  }

  function fillThresholdInputs() {
    if (elements["memory-short-threshold"]) {
      elements["memory-short-threshold"].value = String(
        state.thresholds.short,
      );
      elements["memory-short-threshold"].removeAttribute("aria-invalid");
    }
    if (elements["memory-long-threshold"]) {
      elements["memory-long-threshold"].value = String(
        state.thresholds.long,
      );
      elements["memory-long-threshold"].removeAttribute("aria-invalid");
    }
  }

  function renderThresholdSettings() {
    if (elements["memory-threshold-description"]) {
      elements["memory-threshold-description"].textContent =
        `${getChatModeLabel()}的独立设置；修改后仅影响这个聊天范围，不清空已有记忆，也不重置聊天计数。`;
    }
    if (elements["memory-short-rule"]) {
      elements["memory-short-rule"].textContent =
        `每 ${state.thresholds.short} 条有效聊天记录整理一次，可随时修改。`;
    }
    if (elements["memory-long-rule"]) {
      elements["memory-long-rule"].textContent =
        `每 ${state.thresholds.long} 条短期记忆整理一次长期摘要。`;
    }
    if (elements["save-memory-thresholds"]) {
      elements["save-memory-thresholds"].disabled =
        state.thresholdSaving;
      elements["save-memory-thresholds"].textContent =
        state.thresholdSaving ? "保存中" : "保存";
      elements["save-memory-thresholds"].setAttribute(
        "aria-busy",
        state.thresholdSaving ? "true" : "false",
      );
    }
  }

  function loadMemoryThresholds(chatMode = state.chatMode) {
    const normalizedChatMode = normalizeChatMode(chatMode);
    const settings = getSettings();
    if (
      !settings ||
      typeof settings.readMemoryThresholds !== "function"
    ) {
      state.thresholds = { short: 20, long: 20 };
      state.thresholdsChatMode = normalizedChatMode;
      setThresholdError("");
      fillThresholdInputs();
      renderThresholdSettings();
      return;
    }
    const result = settings.readMemoryThresholds(normalizedChatMode);
    state.thresholds = {
      short: normalizeThreshold(result?.short, 20),
      long: normalizeThreshold(result?.long, 20),
    };
    state.thresholdsChatMode = normalizedChatMode;
    fillThresholdInputs();
    setThresholdError(
      result?.storageError
        ? `读取自动总结设置失败：${result.storageError.message || "本机存储不可用。"}`
        : "",
    );
    renderThresholdSettings();
  }

  async function saveThresholds() {
    if (state.thresholdSaving) return;
    const thresholds = readThresholdForm();
    if (!thresholds) return;
    const chatMode = normalizeChatMode(state.chatMode);
    const settings = getSettings();
    if (
      !settings ||
      typeof settings.saveMemoryThresholds !== "function"
    ) {
      setThresholdError("自动总结设置模块没有加载，请刷新页面后重试。");
      return;
    }

    state.thresholdSaving = true;
    setThresholdError("");
    renderThresholdSettings();
    try {
      const saveError = settings.saveMemoryThresholds(
        thresholds,
        chatMode,
      );
      if (saveError) throw saveError;
      state.thresholds = thresholds;
      state.thresholdsChatMode = chatMode;
      fillThresholdInputs();
      renderThresholdSettings();
      setFeedback(
        "success",
        `${getChatModeLabel(chatMode)}的自动总结条数已保存`,
        `这个聊天范围会每 ${thresholds.short} 条有效聊天生成短期记忆，每 ${thresholds.long} 条短期记忆生成长期记忆。另一个聊天范围的设置不受影响。`,
      );
      if (state.roleId) {
        startMemorySweep(state.roleId, {
          chatMode,
          preserveFeedback: true,
        });
      }
    } catch (error) {
      setThresholdError(
        `自动总结设置保存失败：${error?.message || "本机存储不可用。"}`,
      );
      setFeedback(
        "error",
        "自动总结设置保存失败",
        error?.message || "本机存储不可用。",
        "检查浏览器是否允许本地存储和剩余空间，然后重试。",
      );
      fillThresholdInputs();
    } finally {
      state.thresholdSaving = false;
      renderThresholdSettings();
    }
  }

  function getCharacters() {
    try {
      const result = state.options.getCharacters?.();
      return Array.isArray(result) ? result : [];
    } catch {
      return [];
    }
  }

  function getActiveRoleId() {
    try {
      return String(state.options.getActiveCharacterId?.() || "").trim();
    } catch {
      return "";
    }
  }

  function normalizeChatMode(chatMode) {
    return chatMode === "offline" ? "offline" : "online";
  }

  function renderModeSwitch() {
    const online = elements["memory-mode-online"];
    const offline = elements["memory-mode-offline"];
    [
      [online, "online"],
      [offline, "offline"],
    ].forEach(([button, chatMode]) => {
      if (!button) return;
      const selected = state.chatMode === chatMode;
      button.setAttribute("aria-selected", selected ? "true" : "false");
      button.tabIndex = selected ? 0 : -1;
      button.disabled = state.loading;
    });
  }

  function resolveRoleId(requestedRoleId, characters) {
    const requested = String(requestedRoleId || "").trim();
    if (requested) {
      return characters.some((character) => character.id === requested)
        ? requested
        : "";
    }
    if (
      state.roleId &&
      characters.some((character) => character.id === state.roleId)
    ) {
      return state.roleId;
    }
    const activeRoleId = getActiveRoleId();
    if (characters.some((character) => character.id === activeRoleId)) {
      return activeRoleId;
    }
    return characters[0]?.id || "";
  }

  function renderRoleOptions(selectedRoleId) {
    const select = elements["memory-role-select"];
    if (!select) return;
    const options = state.characters.map((character) => {
      const option = document.createElement("option");
      option.value = character.id;
      option.textContent = character.name || "未命名角色";
      return option;
    });
    if (!options.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "暂无角色";
      options.push(option);
    }
    select.replaceChildren(...options);
    select.value = selectedRoleId || "";
    select.disabled = !state.characters.length || state.loading;
  }

  function createStatePanel(title, message, actionLabel = "", action = null) {
    const panel = document.createElement("div");
    panel.className = "memory-state";
    const heading = document.createElement("strong");
    heading.textContent = title;
    const copy = document.createElement("p");
    copy.textContent = message;
    panel.append(heading, copy);
    if (actionLabel && typeof action === "function") {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = actionLabel;
      button.addEventListener("click", action);
      panel.append(button);
    }
    return panel;
  }

  function createMemoryCard(record) {
    const card = document.createElement("article");
    card.className = "memory-card";
    card.dataset.memoryId = record.id;
    card.dataset.status = record.status;

    const top = document.createElement("div");
    top.className = "memory-card-top";
    const status = document.createElement("span");
    status.className = "memory-status";
    status.dataset.status = record.status;
    status.textContent =
      record.status === "pending" ? "待生成" : "已保存";

    const actions = document.createElement("div");
    actions.className = "memory-card-actions";
    if (record.status === "pending") {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "memory-retry-button";
      retry.dataset.action = "retry";
      retry.textContent = state.retryingIds.has(record.id)
        ? "重试中"
        : "重试";
      retry.disabled = state.retryingIds.has(record.id);
      retry.addEventListener("click", () => retryMemory(record.id));
      actions.append(retry);
    }
    const edit = document.createElement("button");
    edit.type = "button";
    edit.dataset.action = "edit";
    edit.textContent = "编辑";
    edit.addEventListener("click", () => openEditor(record.id));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.action = "delete";
    remove.className = "is-danger";
    remove.textContent = "删除";
    remove.addEventListener("click", () => deleteMemory(record.id));
    actions.append(edit, remove);
    top.append(status, actions);

    const title = document.createElement("h3");
    title.textContent = record.title || TYPE_LABELS[record.type];
    const summary = document.createElement("p");
    summary.className = "memory-summary";
    summary.textContent =
      record.summary ||
      (record.status === "pending"
        ? "等待生成总结。聊天记录会保留，可随时重试。"
        : "暂无总结内容。");
    const time = document.createElement("time");
    time.dateTime = new Date(Number(record.createTime) || Date.now())
      .toISOString();
    time.textContent = new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(Number(record.createTime) || Date.now()));
    card.append(top, title, summary, time);

    if (record.lastError?.message) {
      const error = document.createElement("div");
      error.className = "memory-card-error";
      const reason = document.createElement("strong");
      reason.textContent =
        record.lastError.title || "上次生成失败";
      const message = document.createElement("p");
      message.textContent = record.lastError.message;
      error.append(reason, message);
      if (record.lastError.nextStep) {
        const next = document.createElement("small");
        next.textContent = record.lastError.nextStep;
        error.append(next);
      }
      card.append(error);
    }
    return card;
  }

  function renderGroup(type) {
    const list =
      type === "short"
        ? elements["memory-short-list"]
        : elements["memory-long-list"];
    if (!list) return;
    if (state.loading) {
      list.replaceChildren(
        createStatePanel(
          "正在读取记忆",
          "正在从本机 IndexedDB 读取这个角色的记忆。",
        ),
      );
      return;
    }
    if (state.loadError) {
      list.replaceChildren(
        createStatePanel(
          "记忆读取失败",
          state.loadError,
          "重新读取",
          () => refresh({ roleId: state.roleId }),
        ),
      );
      return;
    }
    if (!state.characters.length) {
      list.replaceChildren(
        createStatePanel(
          "还没有角色",
          "请先在对话 App 中创建角色，再回来管理记忆。",
        ),
      );
      return;
    }
    if (!state.roleId) {
      list.replaceChildren(
        createStatePanel(
          "没有可显示的角色",
          "当前角色不存在或已被删除，请从上方重新选择。",
        ),
      );
      return;
    }

    const records = state.records.filter((record) => record.type === type);
    if (!records.length) {
      list.replaceChildren(
        createStatePanel(
          `还没有${TYPE_LABELS[type]}`,
          "聊天记录达到条件后会自动生成，也可以点击右上角加号手动添加。",
        ),
      );
      return;
    }
    list.replaceChildren(...records.map(createMemoryCard));
  }

  function render() {
    renderRoleOptions(state.roleId);
    renderModeSwitch();
    renderThresholdSettings();
    const shortRecords = state.records.filter(
      (record) => record.type === "short",
    );
    const longRecords = state.records.filter(
      (record) => record.type === "long",
    );
    const pendingCount = state.records.filter(
      (record) => record.status === "pending",
    ).length;
    if (elements["memory-short-count"]) {
      elements["memory-short-count"].textContent = String(shortRecords.length);
    }
    if (elements["memory-long-count"]) {
      elements["memory-long-count"].textContent = String(longRecords.length);
    }
    if (elements["memory-counter"]) {
      const character = state.characters.find(
        (item) => item.id === state.roleId,
      );
      const modeLabel =
        state.chatMode === "offline" ? "线下聊天" : "线上聊天";
      elements["memory-counter"].textContent = character
        ? `${character.name || "未命名角色"} · ${modeLabel} · 短期 ${shortRecords.length} · 长期 ${longRecords.length}${pendingCount ? ` · 待重试 ${pendingCount}` : ""}`
        : "请选择角色";
    }
    if (elements["add-memory"]) {
      elements["add-memory"].disabled = !state.roleId || state.loading;
    }
    renderGroup("short");
    renderGroup("long");
    renderFeedback();
  }

  async function refresh(options = {}) {
    if (!state.initialized) {
      await init(state.options);
      if (!options.roleId) return;
    }
    const sequence = ++state.refreshSequence;
    state.characters = getCharacters();
    state.roleId = resolveRoleId(
      options.roleId === undefined ? state.roleId : options.roleId,
      state.characters,
    );
    state.chatMode = normalizeChatMode(
      options.chatMode === undefined ? state.chatMode : options.chatMode,
    );
    if (state.thresholdsChatMode !== state.chatMode) {
      loadMemoryThresholds();
    }
    state.loading = !options.silent;
    state.loadError = "";
    state.records = [];
    if (!options.preserveFeedback) state.feedback = null;
    render();

    if (!state.roleId) {
      state.loading = false;
      render();
      return;
    }

    try {
      const records = await getStore().listByRole(
        state.roleId,
        state.chatMode,
      );
      if (sequence !== state.refreshSequence) return;
      state.records = records;
    } catch (error) {
      if (sequence !== state.refreshSequence) return;
      state.loadError =
        error?.message || "无法读取这个角色的记忆。";
      setFeedback(
        "error",
        "记忆读取失败",
        state.loadError,
        "确认浏览器允许本地存储后重新读取。",
      );
    } finally {
      if (sequence !== state.refreshSequence) return;
      state.loading = false;
      render();
    }
  }

  function openEditor(recordId = "") {
    const record = state.records.find((item) => item.id === recordId);
    if (!state.roleId) return;
    state.editingId = record?.id || "";
    state.editingRoleId = state.roleId;
    state.editingChatMode = state.chatMode;
    elements["memory-modal-title"].textContent = record
      ? "编辑记忆"
      : "添加记忆";
    elements["save-memory-label"].textContent = record
      ? "保存记忆"
      : "创建记忆";
    elements["memory-type"].value = record?.type || "short";
    elements["memory-title"].value = record?.title || "";
    elements["memory-summary"].value = record?.summary || "";
    clearFieldErrors();
    elements["memory-modal"].classList.remove("is-hidden");
    window.setTimeout(() => elements["memory-title"].focus(), 60);
  }

  function closeEditor() {
    if (state.saving) return;
    state.editingId = "";
    state.editingRoleId = "";
    state.editingChatMode = state.chatMode;
    elements["memory-modal"].classList.add("is-hidden");
    elements["add-memory"]?.focus();
  }

  async function saveEditor(event) {
    event.preventDefault();
    const roleId = state.editingRoleId || state.roleId;
    const chatMode = normalizeChatMode(
      state.editingChatMode || state.chatMode,
    );
    if (state.saving || !roleId) return;
    clearFieldErrors();
    const summary = elements["memory-summary"].value.trim();
    const existing = state.records.find(
      (record) =>
        record.id === state.editingId &&
        record.roleId === roleId &&
        normalizeChatMode(record.chatMode) === chatMode,
    );
    if (!summary && existing?.status !== "pending") {
      showFieldError(
        "memory-summary",
        "memory-summary-error",
        "请填写记忆总结。",
      );
      elements["memory-summary"].focus();
      return;
    }

    state.saving = true;
    elements["save-memory"].disabled = true;
    elements["save-memory"].setAttribute("aria-busy", "true");
    try {
      const values = {
        type: elements["memory-type"].value,
        title: elements["memory-title"].value.trim(),
        summary,
      };
      if (existing) {
        await getStore().updateMemory(
          roleId,
          existing.id,
          values,
          chatMode,
        );
      } else {
        await getStore().createMemory({
          ...values,
          roleId,
          chatMode,
          status: "sent",
        });
      }
      await reconcileMemoryRole(roleId, chatMode);
      state.saving = false;
      closeEditor();
      await refresh({ roleId, chatMode, silent: true });
      setFeedback(
        "success",
        existing ? "记忆已更新" : "记忆已添加",
        "修改已保存在当前角色和当前聊天范围下，刷新页面后仍会保留。",
      );
      dispatchChanged();
      startMemorySweep(roleId, { chatMode });
    } catch (error) {
      const description =
        window.PocketLabStorage?.describeError?.(
          error,
          "保存角色记忆",
        ) || {
          title: "记忆保存失败",
          message:
            error?.message || "记忆保存失败，请检查本机存储空间。",
          nextStep: "检查浏览器存储权限和剩余空间后重试。",
        };
      setFormError(description.message);
      setFeedback(
        "error",
        description.title,
        description.message,
        description.nextStep,
      );
    } finally {
      state.saving = false;
      elements["save-memory"].disabled = false;
      elements["save-memory"].removeAttribute("aria-busy");
    }
  }

  async function deleteMemory(recordId) {
    const record = state.records.find((item) => item.id === recordId);
    if (!record || !state.roleId) return;
    const roleId = record.roleId || state.roleId;
    const chatMode = normalizeChatMode(record.chatMode || state.chatMode);
    if (
      !window.confirm(
        `确定删除“${record.title || TYPE_LABELS[record.type]}”吗？删除后无法恢复。`,
      )
    ) {
      return;
    }
    try {
      await getStore().deleteMemory(roleId, record.id, chatMode);
      await reconcileMemoryRole(roleId, chatMode);
      await refresh({ roleId, chatMode, silent: true });
      setFeedback(
        "success",
        "记忆已删除",
        "该记忆只从当前角色的当前聊天范围中删除，其他记忆不受影响。",
      );
      dispatchChanged();
    } catch (error) {
      setFeedback(
        "error",
        "记忆删除失败",
        error?.message || "无法删除这条记忆。",
        "刷新页面后重试；如果仍然失败，请检查本机存储权限。",
      );
    }
  }

  async function readApiConfig() {
    const result = state.options.getApiConfig?.() || {};
    return result && typeof result.then === "function" ? result : result;
  }

  async function reconcileMemoryRole(roleId, chatMode = state.chatMode) {
    if (!roleId) return false;
    try {
      await getChatMemory().reconcileRole(roleId, {
        chatMode: normalizeChatMode(chatMode),
      });
      return true;
    } catch {
      return false;
    }
  }

  function startMemorySweep(roleId, sweepOptions = {}) {
    if (!roleId) return;
    const chatMode = normalizeChatMode(
      sweepOptions.chatMode || state.chatMode,
    );
    let service = null;
    try {
      service = getChatMemory();
    } catch {
      return;
    }

    void Promise.resolve(readApiConfig())
      .then((config) =>
        service.sweepRole(roleId, config, { chatMode }).then(() =>
          service.waitForIdle?.(roleId),
        ),
      )
      .then(() => {
        if (state.roleId === roleId && state.chatMode === chatMode) {
          return refresh({
            roleId,
            chatMode,
            silent: true,
            preserveFeedback: Boolean(sweepOptions.preserveFeedback),
          });
        }
        return undefined;
      })
      .catch(() => undefined);
  }

  function normalizeRetryError(error) {
    return {
      status: Number(error?.status) || 0,
      apiError: {
        title:
          error?.apiError?.title || "记忆重试失败",
        message:
          error?.apiError?.message ||
          error?.message ||
          "暂时无法生成记忆总结。",
        nextStep:
          error?.apiError?.nextStep ||
          "检查 API 配置和网络后再次点击重试。",
      },
    };
  }

  async function retryMemory(recordId) {
    const roleId = state.roleId;
    const record = state.records.find(
      (item) =>
        item.id === recordId &&
        item.roleId === roleId &&
        normalizeChatMode(item.chatMode) === state.chatMode,
    );
    const chatMode = normalizeChatMode(record?.chatMode || state.chatMode);
    if (
      !record ||
      record.status !== "pending" ||
      !roleId ||
      state.retryingIds.has(record.id)
    ) {
      return;
    }
    state.retryingIds.add(record.id);
    render();
    setFeedback(
      "idle",
      "正在重新生成记忆",
      "原始聊天记录仍保留在本机，完成后会自动更新这条记忆。",
    );
    try {
      const config = await readApiConfig();
      const service = getChatMemory();
      await service.retryPending({
        config,
        roleId,
        chatMode,
        memoryId: record.id,
      });
      await service.waitForIdle?.(roleId);
      if (state.roleId === roleId && state.chatMode === chatMode) {
        await refresh({ roleId, chatMode, silent: true });
        setFeedback(
          "success",
          "记忆重试成功",
          "新的总结已经保存，并替换了这条待生成记忆。",
        );
        dispatchChanged();
      }
    } catch (error) {
      const retryError = normalizeRetryError(error);
      if (state.roleId === roleId && state.chatMode === chatMode) {
        await refresh({ roleId, chatMode, silent: true });
        setFeedback(
          "error",
          retryError.apiError.title,
          retryError.apiError.message,
          retryError.apiError.nextStep,
        );
      }
    } finally {
      state.retryingIds.delete(record.id);
      render();
    }
  }

  function dispatchChanged() {
    window.dispatchEvent(
      new CustomEvent("pocketlab:memories-changed", {
        detail: {
          roleId: state.roleId,
          chatMode: state.chatMode,
          memories: [...state.records],
        },
      }),
    );
  }

  async function init(options = {}) {
    if (state.initialized) {
      state.options = { ...state.options, ...options };
      await refresh({
        roleId: options.roleId ?? state.roleId,
        chatMode: options.chatMode ?? state.chatMode,
        preserveFeedback: true,
      });
      return;
    }
    state.options = { ...options };
    cacheElements();
    bindEvents();
    state.initialized = true;
    await refresh({
      roleId: options.roleId,
      chatMode: options.chatMode,
      preserveFeedback: false,
    });
  }

  async function open(options = {}) {
    if (!state.initialized) {
      await init(options);
      return;
    }
    state.options = { ...state.options, ...options };
    await refresh({
      roleId:
        options.roleId === undefined
          ? getActiveRoleId() || state.roleId
          : options.roleId,
      chatMode: options.chatMode ?? state.chatMode,
    });
  }

  window.PocketLabMemoryApp = Object.freeze({
    init,
    open,
    refresh,
    openEditor,
    getState: () => ({
      roleId: state.roleId,
      chatMode: state.chatMode,
      records: [...state.records],
      loading: state.loading,
      loadError: state.loadError,
      feedback: state.feedback ? { ...state.feedback } : null,
      thresholds: { ...state.thresholds },
      thresholdSaving: state.thresholdSaving,
      thresholdError: state.thresholdError,
    }),
  });
})();
