"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMomentsGenerationService = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const DEFAULT_CONCURRENCY = 2;
  const MAX_CONCURRENCY = 4;

  function create(options = {}) {
    const model = options.model || root.PocketLabMomentsModel;
    const store = options.store || root.PocketLabMomentsStore;
    const client = options.client || root.PocketLabMomentsGenerationClient;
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
    const concurrency = Math.max(
      1,
      Math.min(
        MAX_CONCURRENCY,
        Number(options.concurrency) || DEFAULT_CONCURRENCY,
      ),
    );

    if (!model || !store || !client || !storage) {
      throw new Error("朋友圈角色生成组件没有完成加载。");
    }

    const idleWaiters = [];
    let activeRun = null;

    function notifyChange(data, detail = {}) {
      try {
        onChange(data, detail);
      } catch {
        // Rendering failures must not roll back already saved Moments.
      }
    }

    function resolveIdleIfReady() {
      if (activeRun) return;
      while (idleWaiters.length) idleWaiters.shift()();
    }

    function waitForIdle() {
      if (!activeRun) return Promise.resolve();
      return new Promise((resolve) => idleWaiters.push(resolve));
    }

    function generateAll() {
      if (activeRun) return activeRun;
      activeRun = Promise.resolve()
        .then(runGeneration)
        .finally(() => {
          activeRun = null;
          resolveIdleIfReady();
        });
      return activeRun;
    }

    async function runGeneration() {
      const characters = normalizeCharacters(await storage.listCharacters());
      if (!characters.length) {
        return {
          ok: true,
          empty: true,
          characterCount: 0,
          generatedCount: 0,
          failedCount: 0,
          failures: [],
          moments: [],
          data: null,
        };
      }

      const config = normalizeConfig(getApiSettings());
      const configError = validateConfig(config);
      const outcomes = await mapWithConcurrency(
        characters,
        concurrency,
        (character) =>
          configError
            ? createFailedOutcome(character, configError)
            : generateForCharacter(character, config),
      );
      const successful = outcomes.filter((outcome) => outcome.ok);
      const failures = outcomes.filter((outcome) => !outcome.ok);

      let savedData = null;
      let moments = [];
      if (successful.length) {
        const now = Date.now();
        moments = successful.map((outcome, index) =>
          model.createCharacterMoment(outcome.content, outcome.character, {
            now: now + index,
          }),
        );
        const saved = await store.publishCharacterMoments(moments);
        savedData = saved.data;
        notifyChange(savedData, {
          reason: "character-moments-generated",
          generatedCount: successful.length,
          failedCount: failures.length,
        });
      }

      return {
        ok: failures.length === 0,
        empty: false,
        characterCount: characters.length,
        generatedCount: successful.length,
        failedCount: failures.length,
        failures,
        outcomes,
        moments,
        data: savedData,
      };
    }

    async function generateForCharacter(character, config) {
      try {
        const [worldBook, messages, memoryContext] = await Promise.all([
          character.worldBookId
            ? storage.getWorldBook(character.worldBookId)
            : Promise.resolve(null),
          storage.getMessages(character.id),
          Promise.resolve()
            .then(() => getMemoryContext(character.id))
            .catch(() => ""),
        ]);
        if (character.worldBookId && !worldBook) {
          throw createFailure(
            "角色绑定的世界书不存在",
            "这个角色没有生成朋友圈，因为角色编辑中绑定的世界书已经找不到。",
            "打开角色编辑，重新选择世界书或解除绑定，再点击刷新。",
          );
        }

        const selectedProfileId =
          typeof character.selfProfileId === "string"
            ? character.selfProfileId.trim()
            : "";
        const selectedProfile = selectedProfileId
          ? getProfileById(selectedProfileId)
          : null;
        const userProfile = selectedProfile || getActiveProfile() || null;
        const result = await client.generateMoment({
          config,
          character,
          messages,
          worldBook,
          userProfile,
          memoryContext: String(memoryContext || ""),
        });
        const content =
          typeof result?.content === "string" ? result.content.trim() : "";
        if (!content) {
          throw createFailure(
            "角色没有返回可发布的内容",
            "模型请求已经完成，但朋友圈正文为空。",
            "再点击一次刷新；如果连续出现，请换用能稳定输出纯文本的对话模型。",
          );
        }
        return {
          ok: true,
          character,
          characterId: character.id,
          characterName: character.name,
          content,
        };
      } catch (error) {
        return createFailedOutcome(character, error);
      }
    }

    function createFailedOutcome(character, error) {
      return {
        ok: false,
        character,
        characterId: character.id,
        characterName: character.name,
        failure: describeGenerationError(error),
      };
    }

    function describeGenerationError(error) {
      if (error?.momentsGenerationFailure) {
        return normalizeFailure(error.momentsGenerationFailure);
      }
      if (
        error?.name === "AbortError" ||
        error?.name === "MomentsGenerationTimeout"
      ) {
        return normalizeFailure({
          title: "角色朋友圈生成超时",
          message: `等待模型服务超过约 ${Math.round(
            (client.DEFAULT_TIMEOUT_MS || 140000) / 1000,
          )} 秒，没有收到完整回复。`,
          nextStep:
            "检查网络和服务商状态后点击刷新；如果连续超时，可换用响应更快的对话模型。",
          status: 0,
        });
      }

      const source = error?.apiError
        ? {
            ...error.apiError,
            status: error.status || error.apiError.status,
          }
        : {
            title: "角色朋友圈生成失败",
            message:
              error?.message || "模型服务没有返回可发布的朋友圈内容。",
            nextStep:
              "先到设置页确认 API 配置和连接测试正常，再回到朋友圈点击刷新。",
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
      generateAll,
      waitForIdle,
      describeGenerationError,
    });
  }

  function normalizeCharacters(value) {
    return (Array.isArray(value) ? value : []).filter(
      (character) =>
        character &&
        typeof character.id === "string" &&
        character.id.trim() &&
        typeof character.name === "string" &&
        character.name.trim(),
    );
  }

  function normalizeConfig(value) {
    const source = value && typeof value === "object" ? value : {};
    return {
      apiProvider:
        String(source.apiProvider || source.api_provider || "openai")
          .trim()
          .toLowerCase() || "openai",
      apiUrl: String(source.apiUrl || "").trim(),
      apiKey: String(source.apiKey || "").trim(),
      modelName: String(source.modelName || "").trim(),
    };
  }

  function validateConfig(config) {
    const missing = [
      !config.apiUrl ? "接口地址" : "",
      !config.apiKey ? "API Key" : "",
      !config.modelName ? "模型名" : "",
    ].filter(Boolean);
    if (!missing.length) return null;
    return createFailure(
      "尚未完成 API 配置",
      `缺少${missing.join("、")}，角色这次没有生成朋友圈。`,
      "打开“设置”补齐 API 配置并完成连接测试，然后回到朋友圈点击刷新。",
    );
  }

  function createFailure(title, message, nextStep) {
    const error = new Error(message);
    error.name = "MomentsGenerationFailure";
    error.momentsGenerationFailure = {
      title,
      message,
      nextStep,
      status: 0,
    };
    return error;
  }

  function normalizeFailure(value) {
    const source = value && typeof value === "object" ? value : {};
    return {
      title: String(source.title || "角色朋友圈生成失败").slice(0, 200),
      message: String(
        source.message || "模型服务没有返回可显示的原因。",
      ).slice(0, 1600),
      nextStep: String(
        source.nextStep ||
          "检查 API 设置和网络后，回到朋友圈点击刷新。",
      ).slice(0, 1600),
      status: Math.max(0, Number(source.status) || 0),
    };
  }

  async function mapWithConcurrency(items, concurrency, mapper) {
    const results = new Array(items.length);
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await mapper(items[index], index);
      }
    }

    const workerCount = Math.min(concurrency, items.length);
    await Promise.all(
      Array.from({ length: workerCount }, () => worker()),
    );
    return results;
  }

  return Object.freeze({
    DEFAULT_CONCURRENCY,
    MAX_CONCURRENCY,
    create,
    normalizeCharacters,
    normalizeConfig,
    validateConfig,
    normalizeFailure,
    mapWithConcurrency,
  });
});
