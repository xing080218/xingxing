"use strict";

((root) => {
  function create(options = {}) {
    const model = options.model || root.PocketLabMomentsModel;
    const store = options.store || root.PocketLabMomentsStore;
    const client = options.client || root.PocketLabMomentsThreadClient;
    const storage = options.storage || root.PocketLabStorage;
    const getApiSettings =
      typeof options.getApiSettings === "function"
        ? options.getApiSettings
        : () => root.PocketLabSettings?.readApiSettings?.() || {};
    const getProfileById =
      typeof options.getProfileById === "function"
        ? options.getProfileById
        : (id) =>
            root.PocketLabSelfProfileApp?.getProfileById?.(id) || null;
    const getActiveProfile =
      typeof options.getActiveProfile === "function"
        ? options.getActiveProfile
        : () => root.PocketLabSelfProfileApp?.getActiveProfile?.() || null;
    const getMemoryContext =
      typeof options.getMemoryContext === "function"
        ? options.getMemoryContext
        : (roleId) =>
            root.PocketLabChatMemory?.getContext?.(roleId) ||
            Promise.resolve("");
    const normalizeError =
      typeof options.normalizeError === "function"
        ? options.normalizeError
        : (error) => error;
    const onChange =
      typeof options.onChange === "function" ? options.onChange : () => {};
    const onFailure =
      typeof options.onFailure === "function" ? options.onFailure : () => {};

    if (!model || !store || !client || !storage) {
      throw new Error("朋友圈线程回复组件没有完成加载。");
    }

    const activeKeys = new Set();
    const idleWaiters = [];
    let activeOperations = 0;

    function createKey(momentId, characterId, userReplyId) {
      return `${momentId}\u0000${characterId}\u0000${userReplyId}`;
    }

    function notifyChange(data, detail = {}) {
      try {
        onChange(data, detail);
      } catch {
        // A rendering callback must not turn a successful request into a failure.
      }
    }

    function resolveIdle() {
      if (activeOperations) return;
      while (idleWaiters.length) idleWaiters.shift()();
    }

    function track(work) {
      activeOperations += 1;
      return Promise.resolve()
        .then(work)
        .finally(() => {
          activeOperations -= 1;
          resolveIdle();
        });
    }

    function waitForIdle() {
      if (!activeOperations) return Promise.resolve();
      return new Promise((resolve) => idleWaiters.push(resolve));
    }

    function getThreadOrThrow(data, momentId, characterId, userReplyId) {
      const thread = model.findThread(data, momentId, characterId);
      if (!thread) {
        throw createFailure(
          "朋友圈线程不存在",
          "要回复的动态或角色评论已经不存在。",
          "刷新朋友圈后重新打开这条评论；如果仍不存在，请重新发布动态。",
        );
      }
      const userReply = thread.interaction.replies.find(
        (reply) =>
          reply.id === userReplyId &&
          reply.author === model.REPLY_AUTHOR.USER &&
          reply.content,
      );
      if (!userReply) {
        throw createFailure(
          "找不到要回复的内容",
          "用户刚刚发送的评论没有保存到本机，无法生成角色回复。",
          "返回朋友圈刷新后重试；如果仍失败，请检查浏览器存储权限。",
        );
      }
      const characterReply = thread.interaction.replies.find(
        (reply) =>
          reply.author === model.REPLY_AUTHOR.CHARACTER &&
          reply.replyToId === userReplyId,
      );
      if (!characterReply) {
        throw createFailure(
          "找不到角色回复占位",
          "这条用户评论没有对应的角色待回复记录。",
          "刷新朋友圈后重试；如果仍失败，请检查本机数据是否完整。",
        );
      }
      return {
        thread,
        userReply,
        characterReply,
      };
    }

    async function readConfig() {
      const settings = getApiSettings() || {};
      return {
        apiProvider:
          String(settings.apiProvider || settings.api_provider || "openai")
            .trim()
            .toLowerCase() || "openai",
        apiUrl: String(settings.apiUrl || "").trim(),
        apiKey: String(settings.apiKey || "").trim(),
        modelName: String(settings.modelName || "").trim(),
      };
    }

    async function getContext(character) {
      const selectedProfileId =
        typeof character.selfProfileId === "string"
          ? character.selfProfileId.trim()
          : "";
      const selectedProfile = selectedProfileId
        ? getProfileById(selectedProfileId)
        : null;
      const userProfile = selectedProfile || getActiveProfile() || null;
      const [worldBook, messages, memoryContext] = await Promise.all([
        character.worldBookId
          ? storage.getWorldBook(character.worldBookId)
          : Promise.resolve(null),
        storage.getMessages(character.id),
        Promise.resolve(getMemoryContext(character.id)).catch(() => ""),
      ]);
      return {
        worldBook,
        messages,
        userProfile,
        memoryContext: String(memoryContext || ""),
      };
    }

    async function performReply(momentId, characterId, userReplyId) {
      try {
        const [data, character, config] = await Promise.all([
          store.load(),
          storage.getCharacter(characterId),
          readConfig(),
        ]);
        const { thread, userReply, characterReply } = getThreadOrThrow(
          data,
          momentId,
          characterId,
          userReplyId,
        );
        if (characterReply.status === model.REPLY_STATUS.SENT) {
          return {
            ok: true,
            duplicate: true,
            momentId,
            characterId,
            userReplyId,
            reply: characterReply,
          };
        }
        if (!character) {
          throw createFailure(
            "角色资料已删除",
            "这个角色已经不在角色列表中，无法生成朋友圈回复。",
            "重新添加角色后，再打开这条动态查看旧记录。",
          );
        }
        if (
          !config.apiUrl ||
          !config.apiKey ||
          !config.modelName
        ) {
          const missing = [
            !config.apiUrl ? "接口地址" : "",
            !config.apiKey ? "API Key" : "",
            !config.modelName ? "模型名" : "",
          ].filter(Boolean);
          throw createFailure(
            "尚未完成 API 配置",
            `缺少${missing.join("、")}，角色这次没有收到朋友圈回复。`,
            "打开“设置”补齐 API 配置并完成连接测试，然后回到朋友圈点击“重试”。",
          );
        }

        const context = await getContext(character);
        if (character.worldBookId && !context.worldBook) {
          throw createFailure(
            "角色绑定的世界书不存在",
            "这次没有调用模型，因为角色绑定的世界书已经找不到。",
            "打开角色编辑，重新选择世界书或解除绑定，再点击“重试”。",
          );
        }
        const result = await client.generateReply({
          config,
          character,
          moment: thread.moment,
          interaction: thread.interaction,
          userReply,
          messages: context.messages,
          worldBook: context.worldBook,
          userProfile: context.userProfile,
          memoryContext: context.memoryContext,
        });
        const saved = await store.updateCharacterReply(
          momentId,
          characterId,
          userReplyId,
          {
            content: result.content,
            status: model.REPLY_STATUS.SENT,
            error: null,
          },
        );
        notifyChange(saved.data, {
          momentId,
          characterId,
          userReplyId,
          reason: "thread-reply-sent",
        });
        return {
          ok: true,
          momentId,
          characterId,
          userReplyId,
          reply: saved.reply,
        };
      } catch (error) {
        const failure = describeGenerationError(error);
        try {
          const saved = await store.updateCharacterReply(
            momentId,
            characterId,
            userReplyId,
            {
              content: "",
              status: model.REPLY_STATUS.FAILED,
              error: failure,
            },
          );
          notifyChange(saved.data, {
            momentId,
            characterId,
            userReplyId,
            reason: "thread-reply-failed",
            failure,
          });
          try {
            onFailure(failure, {
              momentId,
              characterId,
              userReplyId,
              reply: saved.reply,
            });
          } catch {
            // Presentation callbacks are best-effort only.
          }
          return {
            ok: false,
            momentId,
            characterId,
            userReplyId,
            failure,
            reply: saved.reply,
          };
        } catch (storageError) {
          storageError.momentsThreadFailure = failure;
          throw storageError;
        }
      }
    }

    function generateReply(momentId, characterId, userReplyId) {
      const key = createKey(momentId, characterId, userReplyId);
      if (activeKeys.has(key)) {
        return Promise.resolve({
          ok: false,
          duplicate: true,
          momentId,
          characterId,
          userReplyId,
        });
      }
      activeKeys.add(key);
      return track(() => performReply(momentId, characterId, userReplyId))
        .finally(() => activeKeys.delete(key));
    }

    function retryReply(momentId, characterId, userReplyId) {
      const key = createKey(momentId, characterId, userReplyId);
      if (activeKeys.has(key)) {
        return Promise.resolve({
          ok: false,
          duplicate: true,
          momentId,
          characterId,
          userReplyId,
        });
      }
      activeKeys.add(key);
      return track(async () => {
        const data = await store.load();
        const { characterReply } = getThreadOrThrow(
          data,
          momentId,
          characterId,
          userReplyId,
        );
        if (
          characterReply.status !== model.REPLY_STATUS.FAILED &&
          characterReply.status !== model.REPLY_STATUS.PENDING
        ) {
          throw createFailure(
            "这条回复不需要重试",
            "只有失败或中断的角色回复可以重试。",
            "刷新朋友圈查看当前状态。",
          );
        }
        const pending = await store.updateCharacterReply(
          momentId,
          characterId,
          userReplyId,
          {
            content: "",
            status: model.REPLY_STATUS.PENDING,
            error: null,
          },
        );
        notifyChange(pending.data, {
          momentId,
          characterId,
          userReplyId,
          reason: "thread-reply-retry-started",
        });
        return performReply(momentId, characterId, userReplyId);
      }).finally(() => activeKeys.delete(key));
    }

    async function recoverInterrupted() {
      const result = await store.recoverInterruptedReplies();
      if (result.recovered) {
        notifyChange(result.data, {
          reason: "thread-replies-recovered",
          recovered: result.recovered,
        });
      }
      return result;
    }

    function describeGenerationError(error) {
      if (error?.momentsThreadFailure) {
        return normalizeFailure(error.momentsThreadFailure);
      }
      if (
        error?.name === "AbortError" ||
        error?.name === "MomentsThreadTimeout"
      ) {
        return normalizeFailure({
          title: "角色回复等待超时",
          message: `等待模型服务超过约 ${Math.round(
            client.DEFAULT_TIMEOUT_MS / 1000,
          )} 秒，没有收到完整回复。`,
          nextStep: "检查网络和服务商状态后点击“重试”。",
          status: 0,
        });
      }
      const source = error?.apiError
        ? {
            ...error.apiError,
            status: error.status || error.apiError.status,
          }
        : {
            title: "角色回复失败",
            message:
              error?.message || "模型服务没有返回可显示的朋友圈回复。",
            nextStep:
              "先到设置页确认 API 配置和连接测试正常，再点击这条线程里的“重试”。",
            status: Number(error?.status) || 0,
          };
      const normalized = normalizeError(source);
      return normalizeFailure({
        ...source,
        ...normalized,
        status:
          Number(source.status) ||
          Number(normalized?.status) ||
          0,
      });
    }

    return Object.freeze({
      generateReply,
      retryReply,
      recoverInterrupted,
      describeGenerationError,
      waitForIdle,
    });
  }

  function normalizeFailure(value) {
    const source = value && typeof value === "object" ? value : {};
    return {
      title: String(source.title || "角色回复失败").slice(0, 200),
      message: String(
        source.message || "模型服务没有返回可显示的原因。",
      ).slice(0, 1600),
      nextStep: String(
        source.nextStep ||
          "检查 API 设置和网络后，点击线程里的“重试”。",
      ).slice(0, 1600),
      status: Math.max(0, Number(source.status) || 0),
    };
  }

  function createFailure(title, message, nextStep) {
    const error = new Error(message);
    error.name = "MomentsThreadFailure";
    error.momentsThreadFailure = { title, message, nextStep, status: 0 };
    return error;
  }

  root.PocketLabMomentsThreadService = Object.freeze({
    create,
    normalizeFailure,
  });
})(window);
