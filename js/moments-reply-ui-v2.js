"use strict";

((root) => {
  const state = {
    activeKey: "",
    drafts: new Map(),
    errors: new Map(),
    feed: null,
    initialized: false,
    model: null,
    onChange: null,
    onDataChange: null,
    retryingThreadReplies: new Set(),
    saving: new Set(),
    storage: null,
    store: null,
    threadService: null,
  };

  function create(options = {}) {
    if (state.initialized) {
      return api;
    }
    if (
      !options.feed ||
      !options.model ||
      !options.store ||
      !options.threadService ||
      !root.document
    ) {
      throw new Error("朋友圈回复界面没有完成加载。");
    }

    state.feed = options.feed;
    state.model = options.model;
    state.store = options.store;
    state.threadService = options.threadService;
    state.storage = options.storage || null;
    state.onChange =
      typeof options.onChange === "function" ? options.onChange : null;
    state.onDataChange =
      typeof options.onDataChange === "function"
        ? options.onDataChange
        : null;
    bindEvents();
    state.initialized = true;
    return api;
  }

  function bindEvents() {
    state.feed.addEventListener("click", handleFeedClick);
    state.feed.addEventListener("input", handleFeedInput);
    state.feed.addEventListener("keydown", handleFeedKeydown);
    root.document.addEventListener("keydown", handleDocumentKeydown);
  }

  function createKey(momentId, characterId) {
    return `${momentId}\u0000${characterId}`;
  }

  function createThreadReplyKey(momentId, characterId, userReplyId) {
    return `${momentId}\u0000${characterId}\u0000${userReplyId}`;
  }

  function createThread(post, interaction) {
    const isCharacterMomentThread =
      state.model.isCharacterAuthorThread?.(post, interaction) === true;
    if (!interaction?.comment && !isCharacterMomentThread) return null;
    const key = createKey(post.id, interaction.characterId);
    const thread = root.document.createElement("div");
    thread.className = "moment-comment-thread";
    thread.classList.toggle(
      "is-character-moment-thread",
      isCharacterMomentThread,
    );
    thread.dataset.momentId = post.id;
    thread.dataset.characterId = interaction.characterId;
    thread.dataset.threadType = isCharacterMomentThread
      ? "character-moment"
      : "character-comment";

    if (interaction.comment) {
      const comment = root.document.createElement("p");
      comment.className = "moment-comment";
      const name = root.document.createElement("strong");
      name.textContent = interaction.characterName || "角色";
      const copy = root.document.createElement("span");
      copy.textContent = interaction.comment;
      comment.append(name, copy);
      thread.append(comment);
    }

    const replies = Array.isArray(interaction.replies)
      ? interaction.replies
      : [];
    if (replies.length) {
      const replyList = root.document.createElement("div");
      replyList.className = "moment-comment-replies";
      replyList.setAttribute(
        "aria-label",
        isCharacterMomentThread ? "朋友圈回复记录" : "评论回复记录",
      );
      replies.forEach((reply) => {
        const row = createReplyRow(post, interaction, reply);
        if (row) replyList.append(row);
      });
      thread.append(replyList);
    }

    const actions = root.document.createElement("div");
    actions.className = "moment-comment-actions";
    const toggle = root.document.createElement("button");
    const isOpen = state.activeKey === key;
    toggle.type = "button";
    toggle.className = "moment-comment-reply-toggle";
    toggle.dataset.momentReplyToggle = "";
    toggle.dataset.momentId = post.id;
    toggle.dataset.characterId = interaction.characterId;
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute(
      "aria-label",
      isCharacterMomentThread
        ? `回复${interaction.characterName || "角色"}的朋友圈`
        : `回复${interaction.characterName || "角色"}的评论`,
    );
    toggle.textContent = isOpen ? "收起" : "回复";
    actions.append(toggle);
    thread.append(actions);

    if (isOpen) {
      thread.append(createComposer(post, interaction, key));
    }
    return thread;
  }

  function createReplyRow(post, interaction, reply) {
    const status = reply?.status || state.model.REPLY_STATUS.SENT;
    if (reply?.author === state.model.REPLY_AUTHOR.CHARACTER) {
      if (status === state.model.REPLY_STATUS.PENDING) {
        return createPendingReply(post, interaction, reply);
      }
      if (status === state.model.REPLY_STATUS.FAILED) {
        return createFailedReply(post, interaction, reply);
      }
    }
    if (!reply?.content) return null;

    const row = root.document.createElement("p");
    row.className = "moment-comment-reply";
    row.dataset.momentReplyId = reply.id || "";
    if (reply.author === state.model.REPLY_AUTHOR.CHARACTER) {
      row.classList.add("is-character");
    } else {
      row.classList.add("is-user");
    }
    const replyName = root.document.createElement("strong");
    replyName.textContent =
      reply.author === state.model.REPLY_AUTHOR.CHARACTER
        ? interaction.characterName || "角色"
        : "我";
    const replyCopy = root.document.createElement("span");
    replyCopy.textContent = reply.content;
    row.append(replyName, replyCopy);
    return row;
  }

  function createPendingReply(post, interaction, reply) {
    const row = root.document.createElement("div");
    row.className =
      "moment-comment-reply is-character moment-thread-reply-pending";
    row.dataset.momentReplyId = reply.id || "";
    row.dataset.characterReplyFor = reply.replyToId || "";
    row.setAttribute("role", "status");
    const replyName = root.document.createElement("strong");
    replyName.textContent = interaction.characterName || "角色";
    const status = root.document.createElement("span");
    status.textContent = "正在回复…";
    row.append(replyName, status);
    return row;
  }

  function createFailedReply(post, interaction, reply) {
    const failure = reply.error || {};
    const key = createThreadReplyKey(
      post.id,
      interaction.characterId,
      reply.replyToId,
    );
    const box = root.document.createElement("div");
    box.className = "moment-thread-reply-failure";
    box.dataset.momentReplyId = reply.id || "";
    box.dataset.characterReplyFor = reply.replyToId || "";
    box.setAttribute("role", "alert");

    const heading = root.document.createElement("div");
    heading.className = "moment-thread-reply-failure-heading";
    const name = root.document.createElement("strong");
    name.textContent = `${interaction.characterName || "角色"}没有回复成功`;
    heading.append(name);
    if (Number(failure.status) > 0) {
      const httpStatus = root.document.createElement("span");
      httpStatus.textContent = `HTTP ${Number(failure.status)}`;
      heading.append(httpStatus);
    }

    const reason = root.document.createElement("p");
    reason.textContent =
      [failure.title, failure.message].filter(Boolean).join("：") ||
      "模型服务没有返回可显示的原因。";
    const next = root.document.createElement("small");
    next.textContent =
      failure.nextStep ||
      "检查 API 设置和网络后，点击“重试”。";
    const retrying = state.retryingThreadReplies.has(key);
    const retry = root.document.createElement("button");
    retry.type = "button";
    retry.dataset.retryMomentThreadReply = "";
    retry.dataset.momentId = post.id;
    retry.dataset.characterId = interaction.characterId;
    retry.dataset.userReplyId = reply.replyToId || "";
    retry.textContent = retrying ? "正在重试…" : "重试";
    retry.disabled = retrying || !reply.replyToId;
    box.append(heading, reason, next, retry);
    return box;
  }

  function createComposer(post, interaction, key) {
    const isCharacterMomentThread =
      state.model.isCharacterAuthorThread?.(post, interaction) === true;
    const composer = root.document.createElement("div");
    composer.className = "moment-reply-composer";
    composer.dataset.momentId = post.id;
    composer.dataset.characterId = interaction.characterId;
    composer.dataset.threadType = isCharacterMomentThread
      ? "character-moment"
      : "character-comment";

    const input = root.document.createElement("textarea");
    input.className = "moment-reply-input";
    input.dataset.momentReplyInput = "";
    input.dataset.momentId = post.id;
    input.dataset.characterId = interaction.characterId;
    input.rows = 2;
    input.placeholder = `回复${interaction.characterName || "角色"}…`;
    input.setAttribute(
      "aria-label",
      isCharacterMomentThread
        ? `回复${interaction.characterName || "角色"}的朋友圈`
        : `回复${interaction.characterName || "角色"}的评论`,
    );
    input.value = state.drafts.get(key) || "";
    composer.append(input);

    const meta = root.document.createElement("div");
    meta.className = "moment-reply-meta";
    const counter = root.document.createElement("span");
    counter.dataset.momentReplyCount = "";
    updateCounter(counter, input.value);
    const keyboardHint = root.document.createElement("span");
    keyboardHint.textContent = "Ctrl/⌘ + Enter 发送";
    meta.append(counter, keyboardHint);
    composer.append(meta);

    const error = state.errors.get(key);
    if (error) {
      const errorBox = root.document.createElement("div");
      errorBox.className = "moment-reply-error";
      errorBox.setAttribute("role", "alert");
      const title = root.document.createElement("strong");
      title.textContent = error.title || "回复保存失败";
      const message = root.document.createElement("span");
      message.textContent = error.message || "浏览器没有返回详细原因。";
      const next = root.document.createElement("small");
      next.textContent =
        error.nextStep || "请先保留输入内容，检查浏览器存储空间后重试。";
      errorBox.append(title, message, next);
      composer.append(errorBox);
    }

    const actions = root.document.createElement("div");
    actions.className = "moment-reply-actions";
    const cancel = root.document.createElement("button");
    cancel.type = "button";
    cancel.className = "moment-reply-cancel";
    cancel.dataset.cancelMomentReply = "";
    cancel.dataset.momentId = post.id;
    cancel.dataset.characterId = interaction.characterId;
    cancel.textContent = "取消";
    const submit = root.document.createElement("button");
    const saving = state.saving.has(key);
    submit.type = "button";
    submit.className = "moment-reply-submit";
    submit.dataset.submitMomentReply = "";
    submit.dataset.momentId = post.id;
    submit.dataset.characterId = interaction.characterId;
    submit.disabled = saving;
    submit.textContent = saving ? "保存中…" : "发送";
    actions.append(cancel, submit);
    composer.append(actions);
    return composer;
  }

  function handleFeedClick(event) {
    const target =
      event.target instanceof root.Element
        ? event.target.closest("button")
        : null;
    if (!target || !state.feed.contains(target)) return;

    if (target.matches("[data-retry-moment-thread-reply]")) {
      void retryThreadReply(
        target.dataset.momentId || "",
        target.dataset.characterId || "",
        target.dataset.userReplyId || "",
      );
      return;
    }
    if (target.matches("[data-moment-reply-toggle]")) {
      toggleComposer(
        target.dataset.momentId || "",
        target.dataset.characterId || "",
      );
      return;
    }
    if (target.matches("[data-cancel-moment-reply]")) {
      cancelComposer(
        target.dataset.momentId || "",
        target.dataset.characterId || "",
      );
      return;
    }
    if (target.matches("[data-submit-moment-reply]")) {
      void submitReply(
        target.dataset.momentId || "",
        target.dataset.characterId || "",
      );
    }
  }

  function handleFeedInput(event) {
    const input =
      event.target instanceof root.Element
        ? event.target.closest("[data-moment-reply-input]")
        : null;
    if (!input) return;
    const key = createKey(
      input.dataset.momentId || "",
      input.dataset.characterId || "",
    );
    state.drafts.set(key, input.value);
    state.errors.delete(key);

    const composer = input.closest(".moment-reply-composer");
    const counter = composer?.querySelector("[data-moment-reply-count]");
    if (counter) updateCounter(counter, input.value);
    composer?.querySelector(".moment-reply-error")?.remove();
  }

  function handleFeedKeydown(event) {
    const input =
      event.target instanceof root.Element
        ? event.target.closest("[data-moment-reply-input]")
        : null;
    if (!input || event.key !== "Enter" || (!event.ctrlKey && !event.metaKey)) {
      return;
    }
    event.preventDefault();
    void submitReply(
      input.dataset.momentId || "",
      input.dataset.characterId || "",
    );
  }

  function handleDocumentKeydown(event) {
    if (
      event.key !== "Escape" ||
      !state.activeKey ||
      state.saving.has(state.activeKey)
    ) {
      return;
    }
    const previousKey = state.activeKey;
    state.activeKey = "";
    state.errors.delete(previousKey);
    requestRender();
  }

  function toggleComposer(momentId, characterId) {
    const key = createKey(momentId, characterId);
    if (!momentId || !characterId || state.saving.has(key)) return;
    state.activeKey = state.activeKey === key ? "" : key;
    state.errors.delete(key);
    requestRender();
    if (state.activeKey) focusActiveInput();
  }

  function cancelComposer(momentId, characterId) {
    const key = createKey(momentId, characterId);
    if (state.saving.has(key)) return;
    state.drafts.delete(key);
    state.errors.delete(key);
    if (state.activeKey === key) state.activeKey = "";
    requestRender();
  }

  async function submitReply(momentId, characterId) {
    const key = createKey(momentId, characterId);
    if (
      !momentId ||
      !characterId ||
      state.saving.has(key) ||
      state.activeKey !== key
    ) {
      return;
    }

    const validation = state.model.validateReply(
      state.drafts.get(key) || "",
    );
    if (!validation.ok) {
      state.errors.set(key, {
        title: "还不能发送",
        message: validation.error,
        nextStep: `回复最多 ${state.model.MAX_REPLY_LENGTH} 个字符，请修改后再发送。`,
      });
      requestRender();
      focusActiveInput();
      return;
    }

    state.saving.add(key);
    state.errors.delete(key);
    requestRender();

    let savedReply = null;
    try {
      const result = await state.store.appendUserReply(
        momentId,
        characterId,
        validation.value,
      );
      state.drafts.delete(key);
      state.errors.delete(key);
      state.activeKey = "";
      savedReply = {
        momentId,
        characterId,
        userReplyId: result.reply?.id || "",
      };
      state.onDataChange?.(result.data.moments);
      root.dispatchEvent(
        new CustomEvent("pocketlab:toast", {
          detail: { message: "回复已发送。" },
        }),
      );
    } catch (error) {
      state.errors.set(key, describeError(error));
    } finally {
      state.saving.delete(key);
      requestRender();
      if (savedReply?.userReplyId) {
        startCharacterReply(savedReply);
      } else if (!state.activeKey) {
        focusActiveInput();
      }
    }
  }

  function startCharacterReply(context) {
    if (!state.threadService || !context.userReplyId) return;
    void state.threadService
      .generateReply(
        context.momentId,
        context.characterId,
        context.userReplyId,
      )
      .catch((error) => {
        dispatchThreadError(error);
      });
  }

  async function retryThreadReply(momentId, characterId, userReplyId) {
    const key = createThreadReplyKey(
      momentId,
      characterId,
      userReplyId,
    );
    if (
      !momentId ||
      !characterId ||
      !userReplyId ||
      !state.threadService ||
      state.retryingThreadReplies.has(key)
    ) {
      return;
    }

    state.retryingThreadReplies.add(key);
    requestRender();
    try {
      await state.threadService.retryReply(
        momentId,
        characterId,
        userReplyId,
      );
    } catch (error) {
      dispatchThreadError(error);
    } finally {
      state.retryingThreadReplies.delete(key);
      requestRender();
    }
  }

  function dispatchThreadError(error) {
    const description =
      state.threadService?.describeGenerationError?.(error) || {};
    root.dispatchEvent(
      new CustomEvent("pocketlab:toast", {
        detail: {
          message: `${
            description.title || "角色回复失败"
          }：${
            description.message ||
            error?.message ||
            "浏览器没有返回详细原因。"
          }`,
        },
      }),
    );
  }

  function describeError(error) {
    if (
      state.storage &&
      typeof state.storage.describeError === "function"
    ) {
      return state.storage.describeError(error, "保存朋友圈回复");
    }
    return {
      title: "回复保存失败",
      message: String(error?.message || "浏览器没有返回详细原因。"),
      nextStep:
        "请保留已经输入的回复，检查浏览器存储空间后再次点击发送。",
    };
  }

  function updateCounter(counter, value) {
    const count = Array.from(String(value || "")).length;
    counter.textContent = `${count} / ${state.model.MAX_REPLY_LENGTH}`;
    counter.classList.toggle(
      "is-over-limit",
      count > state.model.MAX_REPLY_LENGTH,
    );
  }

  function focusActiveInput() {
    root.requestAnimationFrame(() => {
      const input = state.feed?.querySelector(
        "[data-moment-reply-input]",
      );
      if (!input || input.disabled) return;
      input.focus();
      const end = input.value.length;
      input.setSelectionRange?.(end, end);
    });
  }

  function requestRender() {
    state.onChange?.();
  }

  function syncPosts(posts) {
    const validKeys = new Set();
    const validThreadReplyKeys = new Set();
    (Array.isArray(posts) ? posts : []).forEach((post) => {
      (Array.isArray(post.interactions) ? post.interactions : []).forEach(
        (interaction) => {
          if (
            interaction.comment ||
            state.model.isCharacterAuthorThread?.(post, interaction)
          ) {
            validKeys.add(createKey(post.id, interaction.characterId));
          }
          (
            Array.isArray(interaction.replies)
              ? interaction.replies
              : []
          ).forEach((reply) => {
            if (
              reply.author === state.model.REPLY_AUTHOR.CHARACTER &&
              reply.replyToId
            ) {
              validThreadReplyKeys.add(
                createThreadReplyKey(
                  post.id,
                  interaction.characterId,
                  reply.replyToId,
                ),
              );
            }
          });
        },
      );
    });

    [state.drafts, state.errors].forEach((collection) => {
      [...collection.keys()].forEach((key) => {
        if (!validKeys.has(key)) collection.delete(key);
      });
    });
    [...state.retryingThreadReplies].forEach((key) => {
      if (!validThreadReplyKeys.has(key)) {
        state.retryingThreadReplies.delete(key);
      }
    });
    if (
      state.activeKey &&
      !validKeys.has(state.activeKey) &&
      !state.saving.has(state.activeKey)
    ) {
      state.activeKey = "";
    }
  }

  function reset() {
    if (state.activeKey && state.saving.has(state.activeKey)) return;
    state.activeKey = "";
    state.drafts.clear();
    state.errors.clear();
  }

  function isBusy() {
    return (
      state.saving.size > 0 ||
      state.retryingThreadReplies.size > 0
    );
  }

  const api = Object.freeze({
    create,
    createKey,
    createThreadReplyKey,
    createThread,
    isBusy,
    reset,
    retryThreadReply,
    syncPosts,
  });
  root.PocketLabMomentsReplyUI = api;
})(window);
