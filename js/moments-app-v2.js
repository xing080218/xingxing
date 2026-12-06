"use strict";

((root) => {
  const state = {
    audienceCharacters: [],
    audienceLoadError: null,
    audienceLoading: false,
    audienceRequestSequence: 0,
    audienceSelectedIds: new Set(),
    avatarLoadingIds: new Set(),
    avatarResourceGeneration: 0,
    avatarResources: new Map(),
    generationNotice: null,
    generationService: null,
    initialized: false,
    isPublishing: false,
    isRefreshing: false,
    loadSequence: 0,
    normalizeError: null,
    photoController: null,
    photoLoadingIds: new Set(),
    photoResourceGeneration: 0,
    photoResources: new Map(),
    posts: [],
    reactionService: null,
    replyUi: null,
    retryingInteractions: new Set(),
    threadService: null,
  };
  const elements = {};

  function init(options = {}) {
    if (state.initialized) return refresh();
    cacheElements();
    if (
      !elements.feed ||
      !elements.modal ||
      !elements.form ||
      !root.PocketLabMomentsStore ||
      !root.PocketLabMomentsReactionService ||
      !root.PocketLabMomentsPhotoUI ||
      !root.PocketLabMomentsReplyUI ||
      !root.PocketLabMomentsThreadClient ||
      !root.PocketLabMomentsThreadService ||
      !root.PocketLabMomentsGenerationClient ||
      !root.PocketLabMomentsGenerationService ||
      !root.PocketLabMedia
    ) {
      throw new Error("朋友圈页面没有完成加载。");
    }

    state.normalizeError =
      typeof options.normalizeError === "function"
        ? options.normalizeError
        : null;
    state.photoController =
      root.PocketLabMomentsPhotoUI.createComposerController({
        media: root.PocketLabMedia,
        model: root.PocketLabMomentsModel,
        input: elements["moments-photo-input"],
        trigger: elements["add-moment-photos"],
        preview: elements["moments-photo-preview"],
        countLabel: elements["moments-photo-count"],
        onChange: () => {
          clearComposerError();
          syncComposerActions();
        },
        onBusyChange: syncComposerActions,
        onError: (description) => {
          const title = description?.title || "照片处理失败";
          const message =
            description?.message || "浏览器没有返回照片处理失败的原因。";
          const nextStep =
            description?.nextStep ||
            "换一张较小的 PNG、JPG 或 WebP 照片后重试。";
          if (isComposerOpen()) {
            showComposerError(title, message, nextStep);
            return;
          }
          root.dispatchEvent(
            new CustomEvent("pocketlab:toast", {
              detail: {
                message: `${title}：${message}`,
              },
            }),
          );
        },
      });
    bindEvents();
    state.threadService = root.PocketLabMomentsThreadService.create({
      model: root.PocketLabMomentsModel,
      store: root.PocketLabMomentsStore,
      client: root.PocketLabMomentsThreadClient,
      storage: root.PocketLabStorage,
      normalizeError: state.normalizeError,
      onChange: (data) => {
        if (!state.initialized) return;
        state.posts = data.moments;
        renderPosts();
      },
    });
    state.replyUi = root.PocketLabMomentsReplyUI.create({
      feed: elements.feed,
      model: root.PocketLabMomentsModel,
      store: root.PocketLabMomentsStore,
      threadService: state.threadService,
      storage: root.PocketLabStorage,
      onChange: renderPosts,
      onDataChange: (moments) => {
        state.posts = moments;
        renderPosts();
      },
    });
    state.reactionService = root.PocketLabMomentsReactionService.create({
      model: root.PocketLabMomentsModel,
      store: root.PocketLabMomentsStore,
      client: root.PocketLabMomentsReactionClient,
      storage: root.PocketLabStorage,
      normalizeError: state.normalizeError,
      onChange: (data) => {
        if (!state.initialized) return;
        state.posts = data.moments;
        renderPosts();
      },
    });
    state.generationService =
      root.PocketLabMomentsGenerationService.create({
        model: root.PocketLabMomentsModel,
        store: root.PocketLabMomentsStore,
        client: root.PocketLabMomentsGenerationClient,
        storage: root.PocketLabStorage,
        normalizeError: state.normalizeError,
        onChange: (data) => {
          if (!state.initialized) return;
          state.posts = data.moments;
          renderPosts();
        },
      });
    state.initialized = true;
    return recoverInterruptedInteractions().then(refresh);
  }

  async function recoverInterruptedInteractions() {
    try {
      await state.reactionService.recoverInterrupted();
      await state.threadService.recoverInterrupted();
    } catch (error) {
      root.dispatchEvent(
        new CustomEvent("pocketlab:toast", {
          detail: {
            message:
              error?.message ||
              "朋友圈互动状态未能恢复，将重新读取现有内容。",
          },
        }),
      );
    }
  }

  function cacheElements() {
    [
      "publish-moment",
      "refresh-character-moments",
      "moments-feed",
      "moments-feed-scroll",
      "moments-composer-modal",
      "moments-composer-form",
      "moments-content",
      "moments-character-count",
      "add-moment-photos",
      "moments-photo-input",
      "moments-photo-preview",
      "moments-photo-count",
      "moments-audience-summary",
      "moments-audience-list",
      "moments-audience-select-all",
      "moments-audience-clear",
      "moments-form-error",
      "moments-form-error-title",
      "moments-form-error-message",
      "moments-form-error-next",
      "close-moments-composer",
      "cancel-moments-composer",
      "submit-moment",
      "submit-moment-label",
    ].forEach((id) => {
      elements[id] = root.document.getElementById(id);
    });
    elements.modal = elements["moments-composer-modal"];
    elements.form = elements["moments-composer-form"];
    elements.feed = elements["moments-feed"];
    elements.textarea = elements["moments-content"];
  }

  function bindEvents() {
    elements["publish-moment"]?.addEventListener("click", openComposer);
    elements["refresh-character-moments"]?.addEventListener(
      "click",
      handleRefreshCharacterMoments,
    );
    elements["close-moments-composer"]?.addEventListener(
      "click",
      closeComposer,
    );
    elements["cancel-moments-composer"]?.addEventListener(
      "click",
      closeComposer,
    );
    elements.form.addEventListener("submit", handlePublish);
    elements.textarea.addEventListener("input", handleContentInput);
    elements["moments-audience-select-all"]?.addEventListener(
      "click",
      selectAllAudienceCharacters,
    );
    elements["moments-audience-clear"]?.addEventListener(
      "click",
      clearAudienceSelection,
    );
    elements["moments-audience-list"]?.addEventListener(
      "change",
      handleAudienceSelectionChange,
    );
    elements["moments-audience-list"]?.addEventListener(
      "click",
      handleAudienceListClick,
    );
    elements.modal.addEventListener("click", (event) => {
      if (event.target === elements.modal) closeComposer();
    });
    elements.feed.addEventListener("click", (event) => {
      const retryFeed =
        event.target instanceof Element
          ? event.target.closest("[data-retry-moments]")
          : null;
      if (retryFeed) {
        refresh();
        return;
      }

      const retryInteraction =
        event.target instanceof Element
          ? event.target.closest("[data-retry-moment-interaction]")
          : null;
      if (retryInteraction) {
        retryMomentInteraction(
          retryInteraction.dataset.momentId || "",
          retryInteraction.dataset.characterId || "",
        );
      }
    });
    root.document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isComposerOpen()) {
        closeComposer();
      }
    });
    root.addEventListener(
      "pocketlab:conversation-tab-changed",
      (event) => {
        if (event?.detail?.tab === "moments") {
          refresh();
          return;
        }
        closeComposer({ force: true });
        state.replyUi?.reset();
        state.generationNotice = null;
        releaseAllPhotoResources();
        releaseAllAvatarResources();
      },
    );
  }

  async function refresh() {
    if (!state.initialized) return;
    const sequence = ++state.loadSequence;
    releaseAllPhotoResources();
    releaseAllAvatarResources();
    state.generationNotice = null;
    renderLoading();
    try {
      const data = await root.PocketLabMomentsStore.load();
      if (sequence !== state.loadSequence) return;
      state.posts = data.moments;
      renderPosts();
    } catch (error) {
      if (sequence !== state.loadSequence) return;
      renderLoadError(error);
    }
  }

  function renderLoading() {
    setFeedBusy(true);
    const status = root.document.createElement("div");
    status.className = "moments-state";
    status.setAttribute("role", "status");
    const title = root.document.createElement("strong");
    title.textContent = "正在读取朋友圈";
    const copy = root.document.createElement("p");
    copy.textContent = "正在从本机数据库读取已发布内容。";
    status.append(title, copy);
    elements.feed.replaceChildren(status);
  }

  function renderPosts() {
    setFeedBusy(false);
    state.replyUi?.syncPosts(state.posts);
    const generationNotice = createGenerationNotice();
    if (!state.posts.length) {
      prunePhotoResources([]);
      pruneAvatarResources([]);
      const empty = root.document.createElement("div");
      empty.className = "moments-state moments-empty";
      const mark = root.document.createElement("span");
      mark.className = "moments-empty-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "我";
      const title = root.document.createElement("strong");
      title.textContent = "还没有朋友圈";
      const copy = root.document.createElement("p");
      copy.textContent = "点右上角的加号，发布第一条朋友圈。";
      empty.append(mark, title, copy);
      elements.feed.replaceChildren(
        ...(generationNotice ? [generationNotice, empty] : [empty]),
      );
      return;
    }

    const activeImageIds = collectActiveImageIds();
    const activeAvatarIds = collectActiveAvatarIds();
    prunePhotoResources(activeImageIds);
    pruneAvatarResources(activeAvatarIds);
    const cards = state.posts.map(createPostCard);
    elements.feed.replaceChildren(
      ...(generationNotice ? [generationNotice, ...cards] : cards),
    );
    void ensurePhotoResources(activeImageIds);
    void ensureAvatarResources(activeAvatarIds);
  }

  function createPostCard(post) {
    const article = root.document.createElement("article");
    article.className = "moment-card";
    article.dataset.momentId = post.id;
    article.dataset.authorType = post.authorType || "user";

    const authorRow = root.document.createElement("div");
    authorRow.className = "moment-author";
    const avatar = root.document.createElement("span");
    avatar.className = "moment-author-avatar";
    avatar.setAttribute("aria-hidden", "true");
    const authorName =
      typeof post.authorName === "string" && post.authorName.trim()
        ? post.authorName.trim()
        : "我";
    const authorAvatarId = resolvePostAvatarId(post);
    const avatarResource = authorAvatarId
      ? state.avatarResources.get(authorAvatarId)
      : null;
    const avatarUrl = avatarResource?.url || "";
    if (avatarUrl) {
      avatar.classList.add("has-image");
      avatar.style.backgroundImage = `url("${avatarUrl}")`;
    } else {
      avatar.textContent =
        authorName === "我"
          ? "我"
          : Array.from(authorName)[0] || "角";
    }

    const identity = root.document.createElement("span");
    identity.className = "moment-author-copy";
    const name = root.document.createElement("strong");
    name.textContent = authorName;
    const time = root.document.createElement("time");
    const createdAt = new Date(post.createdAt);
    time.dateTime = Number.isNaN(createdAt.getTime())
      ? ""
      : createdAt.toISOString();
    time.textContent = formatTime(post.createdAt);
    identity.append(name, time);
    authorRow.append(avatar, identity);

    article.append(authorRow);
    if (post.content) {
      const content = root.document.createElement("p");
      content.className = "moment-content";
      content.textContent = post.content;
      article.append(content);
    }

    const photoGrid =
      root.PocketLabMomentsPhotoUI.createFeedPhotoGrid(
        post.imageIds,
        state.photoResources,
        {
          media: root.PocketLabMedia,
          model: root.PocketLabMomentsModel,
        },
      );
    if (photoGrid) article.append(photoGrid);

    const stats = createMomentStats(post);
    if (stats) article.append(stats);
    const interactions =
      post.authorType === root.PocketLabMomentsModel.AUTHOR_TYPE.USER
        ? createInteractionsPanel(post)
        : createCharacterThreadPanel(post);
    if (interactions) article.append(interactions);
    return article;
  }

  function createGenerationNotice() {
    const notice = state.generationNotice;
    if (!notice) return null;

    const panel = root.document.createElement("section");
    panel.className = "moments-generation-notice";
    panel.dataset.state = notice.kind || "loading";
    panel.setAttribute(
      "role",
      notice.kind === "error" ? "alert" : "status",
    );
    panel.setAttribute("aria-live", "polite");

    const title = root.document.createElement("strong");
    title.textContent = notice.title;
    const message = root.document.createElement("p");
    message.textContent = notice.message;
    panel.append(title, message);
    if (notice.nextStep) {
      const nextStep = root.document.createElement("small");
      nextStep.textContent = notice.nextStep;
      panel.append(nextStep);
    }
    return panel;
  }

  async function handleRefreshCharacterMoments() {
    const service = state.generationService;
    if (!service || state.isRefreshing) return;

    state.isRefreshing = true;
    state.generationNotice = null;
    setRefreshing(true);
    renderPosts();

    try {
      const result = await service.generateAll();
      if (result.data) {
        state.posts = result.data.moments;
      }
      state.generationNotice = describeGenerationResult(result);
    } catch (error) {
      const description = describeStorageError(
        error,
        "刷新角色朋友圈",
      );
      state.generationNotice = {
        kind: "error",
        title: description.title,
        message: description.message,
        nextStep: description.nextStep,
      };
    } finally {
      state.isRefreshing = false;
      setRefreshing(false);
      renderPosts();
    }
  }

  function describeGenerationResult(result) {
    if (result.empty) {
      return {
        kind: "error",
        title: "还没有可以生成朋友圈的角色",
        message: "当前小手机里没有角色，所以这次没有请求模型。",
        nextStep: "先到“对话”页新建角色，再回到朋友圈点击刷新。",
      };
    }

    if (!result.failedCount) {
      return null;
    }

    const failedOutcome = result.failures[0] || {};
    const firstFailure = failedOutcome.failure || {};
    const failureLead = failedOutcome.characterName
      ? `${failedOutcome.characterName}：`
      : "";
    if (!result.generatedCount) {
      return {
        kind: "error",
        title: firstFailure.title || "角色朋友圈没有生成",
        message: `${result.failedCount} 个角色均未生成。${failureLead}${firstFailure.message || "模型服务没有返回可显示的原因。"}`,
        nextStep:
          firstFailure.nextStep ||
          "检查 API 设置和网络后，再点击刷新。",
      };
    }

    return {
      kind: "partial",
      title: "部分角色已更新朋友圈",
      message: `成功 ${result.generatedCount} 个，失败 ${result.failedCount} 个。${failureLead}${firstFailure.message || "模型服务没有返回可显示的原因。"}`,
      nextStep:
        firstFailure.nextStep ||
        "检查失败角色的资料和 API 设置后，再点击刷新重试。",
    };
  }

  function setRefreshing(isRefreshing) {
    const button = elements["refresh-character-moments"];
    if (!button) return;
    button.disabled = Boolean(isRefreshing);
    button.classList.toggle("is-refreshing", Boolean(isRefreshing));
    button.setAttribute("aria-busy", String(Boolean(isRefreshing)));
    const label = "让所有角色发布新朋友圈";
    button.setAttribute("aria-label", label);
    button.title = label;
  }

  function createMomentStats(post) {
    if (
      post.authorType !==
      root.PocketLabMomentsModel.AUTHOR_TYPE.USER
    ) {
      return null;
    }
    const stats = root.PocketLabMomentsModel.getMomentStats(post);
    const panel = root.document.createElement("p");
    panel.className = "moment-stats";

    const replyCount = root.document.createElement("span");
    replyCount.textContent = `${stats.replyCount} 条回复`;
    const likeCount = root.document.createElement("span");
    likeCount.textContent = `${stats.likeCount} 人点赞`;
    const separator = root.document.createElement("span");
    separator.className = "moment-stats-separator";
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = "·";
    panel.append(replyCount, separator, likeCount);
    return panel;
  }

  function createInteractionsPanel(post) {
    const interactions = Array.isArray(post.interactions)
      ? post.interactions
      : [];
    if (!interactions.length) return null;

    const status = root.PocketLabMomentsModel.INTERACTION_STATUS;
    const sent = interactions.filter(
      (interaction) => interaction.status === status.SENT,
    );
    const pending = interactions.filter(
      (interaction) => interaction.status === status.PENDING,
    );
    const failed = interactions.filter(
      (interaction) => interaction.status === status.FAILED,
    );
    const panel = root.document.createElement("section");
    panel.className = "moment-interactions";
    panel.setAttribute("aria-label", "角色互动");

    const liked = sent.filter((interaction) => interaction.liked);
    if (liked.length) {
      const likes = root.document.createElement("p");
      likes.className = "moment-likes";
      const mark = root.document.createElement("span");
      mark.className = "moment-like-mark";
      mark.textContent = "赞";
      const names = root.document.createElement("span");
      names.textContent = liked
        .map((interaction) => interaction.characterName || "角色")
        .join("、");
      likes.append(mark, names);
      panel.append(likes);
    }

    const comments = sent.filter((interaction) => interaction.comment);
    if (comments.length) {
      const list = root.document.createElement("div");
      list.className = "moment-comments";
      comments.forEach((interaction) => {
        const thread = state.replyUi?.createThread(post, interaction);
        if (thread) list.append(thread);
      });
      panel.append(list);
    }

    if (pending.length) {
      const loading = root.document.createElement("p");
      loading.className = "moment-reactions-pending";
      loading.setAttribute("role", "status");
      loading.textContent = `${pending
        .map((interaction) => interaction.characterName || "角色")
        .join("、")}正在看这条动态…`;
      panel.append(loading);
    }

    failed.forEach((interaction) => {
      const failure = interaction.error || {};
      const errorBox = root.document.createElement("div");
      errorBox.className = "moment-reaction-error";
      errorBox.setAttribute("role", "alert");

      const heading = root.document.createElement("div");
      heading.className = "moment-reaction-error-heading";
      const title = root.document.createElement("strong");
      title.textContent = `${interaction.characterName || "角色"}没有完成互动`;
      heading.append(title);
      if (Number(failure.status) > 0) {
        const httpStatus = root.document.createElement("span");
        httpStatus.textContent = `HTTP ${Number(failure.status)}`;
        heading.append(httpStatus);
      }

      const reason = root.document.createElement("p");
      reason.textContent = [
        failure.title,
        failure.message,
      ]
        .filter(Boolean)
        .join("：") || "模型服务没有返回可显示的原因。";
      const next = root.document.createElement("small");
      next.textContent =
        failure.nextStep ||
        "检查 API 设置和网络后，点击“重试”。";
      const retry = root.document.createElement("button");
      retry.type = "button";
      retry.dataset.retryMomentInteraction = "";
      retry.dataset.momentId = post.id;
      retry.dataset.characterId = interaction.characterId;
      retry.textContent = state.retryingInteractions.has(
        createInteractionKey(post.id, interaction.characterId),
      )
        ? "正在重试…"
        : "重试";
      retry.disabled = state.retryingInteractions.has(
        createInteractionKey(post.id, interaction.characterId),
      );
      errorBox.append(heading, reason, next, retry);
      panel.append(errorBox);
    });

    return panel;
  }

  function createCharacterThreadPanel(post) {
    const interactions = (
      Array.isArray(post.interactions) ? post.interactions : []
    ).filter((interaction) =>
      root.PocketLabMomentsModel.isCharacterAuthorThread(
        post,
        interaction,
      ),
    );
    if (!interactions.length) return null;

    const panel = root.document.createElement("section");
    panel.className = "moment-character-thread";
    panel.dataset.threadType = "character-moment";
    panel.setAttribute(
      "aria-label",
      `${post.authorName || "角色"}的朋友圈回复`,
    );
    interactions.slice(0, 1).forEach((interaction) => {
      const thread = state.replyUi?.createThread(post, interaction);
      if (thread) panel.append(thread);
    });
    return panel.childElementCount ? panel : null;
  }

  function createInteractionKey(momentId, characterId) {
    return `${momentId}\u0000${characterId}`;
  }

  async function retryMomentInteraction(momentId, characterId) {
    const service = state.reactionService;
    const key = createInteractionKey(momentId, characterId);
    if (!service || !momentId || !characterId || state.retryingInteractions.has(key)) {
      return;
    }

    state.retryingInteractions.add(key);
    renderPosts();
    try {
      await service.retryInteraction(momentId, characterId);
    } catch (error) {
      const description = describeReactionError(error);
      root.dispatchEvent(
        new CustomEvent("pocketlab:toast", {
          detail: {
            message: `${description.title}：${description.message}`,
          },
        }),
      );
    } finally {
      state.retryingInteractions.delete(key);
      renderPosts();
    }
  }

  async function startCharacterInteractions(momentId) {
    if (!state.reactionService || !momentId) return;
    try {
      await state.reactionService.reactToMoment(momentId);
    } catch (error) {
      const description = describeReactionError(error);
      root.dispatchEvent(
        new CustomEvent("pocketlab:toast", {
          detail: {
            message: `${description.title}：${description.message}`,
          },
        }),
      );
    }
  }

  function describeReactionError(error) {
    if (state.normalizeError) {
      const normalized = state.normalizeError(error || {});
      if (normalized && typeof normalized === "object") {
        return {
          title: normalized.title || "角色互动失败",
          message:
            normalized.message ||
            "朋友圈已保存，但角色互动没有完成。",
        };
      }
    }
    return {
      title: "角色互动失败",
      message:
        error?.message ||
        "朋友圈已保存，但角色互动没有完成。",
    };
  }

  function formatTime(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "刚刚";
    return new Intl.DateTimeFormat("zh-CN", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  }

  function collectActiveImageIds() {
    const active = new Set();
    state.posts.forEach((post) => {
      root.PocketLabMomentsModel.normalizeImageIds(post.imageIds).forEach(
        (id) => active.add(id),
      );
    });
    return [...active];
  }

  function collectActiveAvatarIds() {
    const active = new Set();
    state.posts.forEach((post) => {
      const avatarId = resolvePostAvatarId(post);
      if (avatarId) active.add(avatarId);
    });
    return [...active];
  }

  function resolvePostAvatarId(post) {
    const storedAvatarId = String(post?.authorAvatarId || "").trim();
    if (storedAvatarId) return storedAvatarId;
    if (
      post?.authorType !== root.PocketLabMomentsModel.AUTHOR_TYPE.USER
    ) {
      return "";
    }
    const activeProfile =
      root.PocketLabSelfProfileApp?.getActiveProfile?.() || null;
    return typeof activeProfile?.avatarId === "string"
      ? activeProfile.avatarId.trim()
      : "";
  }

  function prunePhotoResources(activeImageIds) {
    const active = new Set(activeImageIds);
    const unused = new Map();
    state.photoResources.forEach((resource, id) => {
      if (active.has(id)) return;
      unused.set(id, resource);
      state.photoResources.delete(id);
    });
    if (unused.size) {
      root.PocketLabMomentsPhotoUI.releasePhotoResources(unused, {
        media: root.PocketLabMedia,
      });
    }
  }

  function releaseAllPhotoResources() {
    state.photoResourceGeneration += 1;
    state.photoLoadingIds.clear();
    root.PocketLabMomentsPhotoUI.releasePhotoResources(
      state.photoResources,
      {
        media: root.PocketLabMedia,
      },
    );
  }

  function pruneAvatarResources(activeAvatarIds) {
    const active = new Set(activeAvatarIds);
    state.avatarResources.forEach((resource, id) => {
      if (active.has(id)) return;
      root.PocketLabMedia.revokeObjectUrl(resource?.url);
      state.avatarResources.delete(id);
    });
  }

  function releaseAllAvatarResources() {
    state.avatarResourceGeneration += 1;
    state.avatarLoadingIds.clear();
    state.avatarResources.forEach((resource) => {
      root.PocketLabMedia.revokeObjectUrl(resource?.url);
    });
    state.avatarResources.clear();
  }

  async function ensureAvatarResources(avatarIdsValue) {
    const avatarIds = root.PocketLabMomentsModel.normalizeImageResourceIds(
      avatarIdsValue,
    );
    const missing = avatarIds.filter(
      (id) =>
        !state.avatarResources.has(id) &&
        !state.avatarLoadingIds.has(id),
    );
    if (!missing.length) return;

    const generation = state.avatarResourceGeneration;
    missing.forEach((id) => state.avatarLoadingIds.add(id));
    const loadedResources = new Map();
    await Promise.all(
      missing.map(async (id) => {
        try {
          const blob = await root.PocketLabStorage.getImageBlob(id);
          loadedResources.set(id, {
            url: blob
              ? root.PocketLabMedia.createObjectUrl(blob)
              : "",
            error: blob
              ? null
              : new Error("角色头像在本机数据库中找不到。"),
          });
        } catch (error) {
          loadedResources.set(id, {
            url: "",
            error,
          });
        }
      }),
    );

    if (generation !== state.avatarResourceGeneration) {
      loadedResources.forEach((resource) => {
        root.PocketLabMedia.revokeObjectUrl(resource?.url);
      });
      return;
    }

    missing.forEach((id) => state.avatarLoadingIds.delete(id));
    const active = new Set(collectActiveAvatarIds());
    loadedResources.forEach((resource, id) => {
      if (!active.has(id)) {
        root.PocketLabMedia.revokeObjectUrl(resource?.url);
        return;
      }
      state.avatarResources.set(id, resource);
    });
    renderPosts();
  }

  async function ensurePhotoResources(imageIdsValue) {
    const imageIds = root.PocketLabMomentsModel.normalizeImageResourceIds(
      imageIdsValue,
    );
    const missing = imageIds.filter(
      (id) =>
        !state.photoResources.has(id) &&
        !state.photoLoadingIds.has(id),
    );
    if (!missing.length) return;

    const generation = state.photoResourceGeneration;
    missing.forEach((id) => state.photoLoadingIds.add(id));
    let loadedResources = new Map();
    try {
      loadedResources =
        await root.PocketLabMomentsPhotoUI.loadPhotoResources(missing, {
          media: root.PocketLabMedia,
          model: root.PocketLabMomentsModel,
          store: root.PocketLabMomentsStore,
        });
    } catch (error) {
      missing.forEach((id) => {
        loadedResources.set(id, {
          url: "",
          error,
        });
      });
    } finally {
      if (generation === state.photoResourceGeneration) {
        missing.forEach((id) => state.photoLoadingIds.delete(id));
      }
    }

    if (generation !== state.photoResourceGeneration) {
      root.PocketLabMomentsPhotoUI.releasePhotoResources(
        loadedResources,
        {
          media: root.PocketLabMedia,
        },
      );
      return;
    }

    const active = new Set(collectActiveImageIds());
    loadedResources.forEach((resource, id) => {
      if (!active.has(id)) {
        root.PocketLabMomentsPhotoUI.releasePhotoResources(
          new Map([[id, resource]]),
          {
            media: root.PocketLabMedia,
          },
        );
        return;
      }
      state.photoResources.set(id, resource);
    });
    renderPosts();
  }

  function renderLoadError(error) {
    setFeedBusy(false);
    const description = describeStorageError(error, "读取朋友圈");
    const status = root.document.createElement("div");
    status.className = "moments-state moments-state-error";
    status.setAttribute("role", "alert");
    const title = root.document.createElement("strong");
    title.textContent = description.title;
    const message = root.document.createElement("p");
    message.textContent = description.message;
    const next = root.document.createElement("p");
    next.textContent = description.nextStep;
    const retry = root.document.createElement("button");
    retry.type = "button";
    retry.dataset.retryMoments = "";
    retry.textContent = "重新读取";
    status.append(title, message, next, retry);
    elements.feed.replaceChildren(status);
  }

  function setFeedBusy(isBusy) {
    elements.feed.setAttribute("aria-busy", String(Boolean(isBusy)));
  }

  function openComposer() {
    if (isComposerOpen()) return;
    elements.form.reset();
    state.photoController?.clear();
    resetAudiencePicker();
    clearComposerError();
    updateCharacterCount();
    syncComposerActions();
    elements.modal.classList.remove("is-hidden");
    elements.modal.setAttribute("aria-hidden", "false");
    void loadAudienceCharacters();
    root.setTimeout(() => elements.textarea.focus(), 50);
  }

  function closeComposer(options = {}) {
    if (state.isPublishing && !options.force) return;
    if (!isComposerOpen()) return;
    elements.modal.classList.add("is-hidden");
    elements.modal.setAttribute("aria-hidden", "true");
    clearComposerError();
    clearComposerDraft();
    if (!options.force) {
      elements["publish-moment"]?.focus();
    }
  }

  function isComposerOpen() {
    return (
      elements.modal &&
      !elements.modal.classList.contains("is-hidden")
    );
  }

  function resetAudiencePicker() {
    state.audienceRequestSequence += 1;
    state.audienceCharacters = [];
    state.audienceSelectedIds = new Set();
    state.audienceLoadError = null;
    state.audienceLoading = true;
    renderAudiencePicker();
  }

  async function loadAudienceCharacters() {
    const requestSequence = ++state.audienceRequestSequence;
    state.audienceLoading = true;
    state.audienceLoadError = null;
    renderAudiencePicker();
    syncComposerActions();

    try {
      const value = await root.PocketLabStorage.listCharacters();
      if (requestSequence !== state.audienceRequestSequence) return;

      const seenIds = new Set();
      state.audienceCharacters = (
        Array.isArray(value) ? value : []
      ).flatMap((character) => {
        const id = root.PocketLabMomentsModel.normalizeStableId(
          character?.id,
        );
        if (!id || seenIds.has(id)) return [];
        seenIds.add(id);
        const name =
          String(character?.name || "").trim().slice(0, 120) ||
          "未命名角色";
        return [{ id, name }];
      });
      state.audienceSelectedIds = new Set(
        state.audienceCharacters.map((character) => character.id),
      );
    } catch (error) {
      if (requestSequence !== state.audienceRequestSequence) return;
      state.audienceCharacters = [];
      state.audienceSelectedIds = new Set();
      state.audienceLoadError = describeStorageError(
        error,
        "读取角色列表",
      );
    } finally {
      if (requestSequence !== state.audienceRequestSequence) return;
      state.audienceLoading = false;
      renderAudiencePicker();
      syncComposerActions();
    }
  }

  function renderAudiencePicker() {
    const list = elements["moments-audience-list"];
    const summary = elements["moments-audience-summary"];
    if (!list || !summary) return;

    const total = state.audienceCharacters.length;
    const selectedCount = state.audienceCharacters.reduce(
      (count, character) =>
        count + (state.audienceSelectedIds.has(character.id) ? 1 : 0),
      0,
    );
    let summaryText = "仅自己可见";
    let summaryState = "none";
    if (state.audienceLoading) {
      summaryText = "正在读取角色…";
      summaryState = "loading";
    } else if (state.audienceLoadError) {
      summaryText = "角色列表读取失败";
      summaryState = "error";
    } else if (total > 0 && selectedCount === total) {
      summaryText = "全部角色可见";
      summaryState = "all";
    } else if (selectedCount > 0) {
      summaryText = `${selectedCount} / ${total} 个角色可见`;
      summaryState = "partial";
    }
    summary.textContent = summaryText;
    summary.dataset.state = summaryState;
    list.replaceChildren();

    if (state.audienceLoading) {
      appendAudienceState(list, "正在读取角色…");
      return;
    }

    if (state.audienceLoadError) {
      const errorBox = root.document.createElement("div");
      errorBox.className = "moments-audience-state is-error";
      errorBox.setAttribute("role", "alert");
      const title = root.document.createElement("strong");
      title.textContent = state.audienceLoadError.title;
      const message = root.document.createElement("p");
      message.textContent = state.audienceLoadError.message;
      const retry = root.document.createElement("button");
      retry.type = "button";
      retry.dataset.retryMomentsAudience = "";
      retry.textContent = "重新读取";
      errorBox.append(title, message, retry);
      list.append(errorBox);
      return;
    }

    if (!total) {
      appendAudienceState(
        list,
        "还没有角色，本次朋友圈仅自己可见。",
      );
      return;
    }

    state.audienceCharacters.forEach((character) => {
      const option = root.document.createElement("label");
      option.className = "moments-audience-option";
      const input = root.document.createElement("input");
      input.type = "checkbox";
      input.dataset.characterId = character.id;
      input.checked = state.audienceSelectedIds.has(character.id);
      const name = root.document.createElement("span");
      name.className = "moments-audience-name";
      name.textContent = character.name;
      const visibility = root.document.createElement("span");
      visibility.className = "moments-audience-option-state";
      visibility.textContent = input.checked ? "可见" : "不可见";
      option.append(input, name, visibility);
      list.append(option);
    });
  }

  function appendAudienceState(list, message) {
    const stateNode = root.document.createElement("p");
    stateNode.className = "moments-audience-state";
    stateNode.textContent = message;
    list.append(stateNode);
  }

  function handleAudienceSelectionChange(event) {
    const input = event.target;
    if (
      !input?.matches?.('input[type="checkbox"][data-character-id]')
    ) {
      return;
    }
    const characterId =
      root.PocketLabMomentsModel.normalizeStableId(
        input.dataset.characterId,
      );
    if (!characterId) return;
    if (input.checked) {
      state.audienceSelectedIds.add(characterId);
    } else {
      state.audienceSelectedIds.delete(characterId);
    }
    renderAudiencePicker();
    syncComposerActions();
    clearComposerError();
  }

  function selectAllAudienceCharacters() {
    if (state.audienceLoading || state.audienceLoadError) return;
    state.audienceSelectedIds = new Set(
      state.audienceCharacters.map((character) => character.id),
    );
    renderAudiencePicker();
    syncComposerActions();
    clearComposerError();
  }

  function clearAudienceSelection() {
    if (state.audienceLoading || state.audienceLoadError) return;
    state.audienceSelectedIds.clear();
    renderAudiencePicker();
    syncComposerActions();
    clearComposerError();
  }

  function handleAudienceListClick(event) {
    const retry =
      event.target instanceof Element
        ? event.target.closest("[data-retry-moments-audience]")
        : null;
    if (retry) {
      void loadAudienceCharacters();
    }
  }

  async function handlePublish(event) {
    event.preventDefault();
    if (state.isPublishing || state.photoController?.isBusy()) return;
    if (state.audienceLoading) {
      showComposerError(
        "还在读取角色",
        "角色列表尚未读取完成，暂时不能确定这条朋友圈的可见范围。",
        "请稍等片刻；如果一直没有完成，请关闭发布框后重试。",
      );
      return;
    }
    if (state.audienceLoadError) {
      showComposerError(
        state.audienceLoadError.title,
        state.audienceLoadError.message,
        state.audienceLoadError.nextStep,
      );
      elements["moments-audience-list"]
        ?.querySelector("[data-retry-moments-audience]")
        ?.focus();
      return;
    }
    const photos = state.photoController?.getPhotos() || [];
    const validation = root.PocketLabMomentsModel.validateMoment(
      elements.textarea.value,
      photos.map((photo) => photo.id),
    );
    if (!validation.ok) {
      showComposerError(
        "还不能发布",
        validation.error,
        "可以填写文字、添加照片，或同时发布；照片最多 9 张，文字最多 2000 个字符。",
      );
      elements.textarea.focus();
      return;
    }

    setPublishing(true);
    clearComposerError();
    try {
      const visibleCharacterIds = state.audienceCharacters
        .filter((character) =>
          state.audienceSelectedIds.has(character.id),
        )
        .map((character) => character.id);
      const activeProfile =
        root.PocketLabSelfProfileApp?.getActiveProfile?.() || null;
      const authorAvatarId =
        typeof activeProfile?.avatarId === "string"
          ? activeProfile.avatarId.trim()
          : "";
      const result = await root.PocketLabMomentsStore.publish(
        validation.content,
        photos,
        visibleCharacterIds,
        { authorAvatarId },
      );
      state.posts = result.data.moments;
      renderPosts();
      closeComposer({ force: true });
      elements["publish-moment"]?.focus();
      root.dispatchEvent(
        new CustomEvent("pocketlab:toast", {
          detail: { message: "朋友圈已发布。" },
        }),
      );
      void startCharacterInteractions(result.moment.id);
    } catch (error) {
      const description = describeStorageError(error, "发布朋友圈");
      showComposerError(
        description.title,
        description.message,
        description.nextStep,
      );
    } finally {
      setPublishing(false);
    }
  }

  function setPublishing(isPublishing) {
    state.isPublishing = Boolean(isPublishing);
    elements.form.setAttribute("aria-busy", String(state.isPublishing));
    elements.textarea.disabled = state.isPublishing;
    state.photoController?.setDisabled(state.isPublishing);
    syncComposerActions();
  }

  function syncComposerActions() {
    const publishing = state.isPublishing;
    const processingPhotos = Boolean(state.photoController?.isBusy());
    const audienceReady =
      !state.audienceLoading && !state.audienceLoadError;
    const selectedCount = state.audienceCharacters.reduce(
      (count, character) =>
        count + (state.audienceSelectedIds.has(character.id) ? 1 : 0),
      0,
    );
    elements["close-moments-composer"].disabled = publishing;
    elements["cancel-moments-composer"].disabled = publishing;
    elements["submit-moment"].disabled =
      publishing || processingPhotos || !audienceReady;
    elements["moments-audience-select-all"].disabled =
      publishing ||
      state.audienceLoading ||
      Boolean(state.audienceLoadError) ||
      !state.audienceCharacters.length ||
      selectedCount === state.audienceCharacters.length;
    elements["moments-audience-clear"].disabled =
      publishing ||
      state.audienceLoading ||
      Boolean(state.audienceLoadError) ||
      selectedCount === 0;
    elements["moments-audience-list"]
      .querySelectorAll('input[type="checkbox"]')
      .forEach((input) => {
        input.disabled = publishing || state.audienceLoading;
      });
    elements["submit-moment-label"].textContent = publishing
      ? "发布中…"
      : state.audienceLoading
        ? "正在读取角色…"
      : processingPhotos
        ? "正在处理照片…"
        : "发布";
  }

  function clearComposerDraft() {
    elements.form.reset();
    state.photoController?.clear();
    resetAudiencePicker();
    renderAudiencePicker();
    updateCharacterCount();
    syncComposerActions();
  }

  function handleContentInput() {
    updateCharacterCount();
    clearComposerError();
  }

  function updateCharacterCount() {
    const count = Array.from(elements.textarea.value).length;
    elements["moments-character-count"].textContent =
      `${count} / ${root.PocketLabMomentsModel.MAX_CONTENT_LENGTH}`;
    elements["moments-character-count"].classList.toggle(
      "is-over-limit",
      count > root.PocketLabMomentsModel.MAX_CONTENT_LENGTH,
    );
  }

  function showComposerError(title, message, nextStep) {
    elements["moments-form-error-title"].textContent = title;
    elements["moments-form-error-message"].textContent = message;
    elements["moments-form-error-next"].textContent = nextStep;
    elements["moments-form-error"].classList.remove("is-hidden");
  }

  function clearComposerError() {
    elements["moments-form-error"]?.classList.add("is-hidden");
  }

  function describeStorageError(error, action) {
    if (
      root.PocketLabStorage &&
      typeof root.PocketLabStorage.describeError === "function"
    ) {
      return root.PocketLabStorage.describeError(error, action);
    }
    return {
      title: `${action}失败`,
      message: String(error?.message || "浏览器没有返回详细原因。"),
      nextStep: "刷新页面后重试；如果仍失败，请先保留本机数据。",
    };
  }

  root.PocketLabMomentsApp = Object.freeze({
    init,
    refresh,
    waitForIdle: async () => {
      const waitForStore =
        typeof root.PocketLabMomentsStore?.waitForIdle === "function"
          ? () => root.PocketLabMomentsStore.waitForIdle()
          : () => Promise.resolve();
      await waitForStore();
      await Promise.all([
        state.generationService
          ? state.generationService.waitForIdle()
          : Promise.resolve(),
        state.reactionService
          ? state.reactionService.waitForIdle()
          : Promise.resolve(),
        state.threadService
          ? state.threadService.waitForIdle()
          : Promise.resolve(),
      ]);
      await waitForStore();
    },
  });
})(window);
