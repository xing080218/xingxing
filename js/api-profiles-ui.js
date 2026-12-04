"use strict";

(() => {
  const draftProfileId = "__new_api_profile__";
  const providerLabels = Object.freeze({
    openai: "OpenAI",
    "gemini-oai": "Gemini OAI",
    gemini: "Gemini",
    claude: "Claude",
  });

  function create(options = {}) {
    const documentRef = options.document || window.document;
    let elements = null;
    let listeners = [];
    let externalBusy = false;
    const state = {
      profiles: [],
      activeProfileId: "",
      activeProfile: null,
      connected: false,
      draft: true,
      storageError: null,
    };

    function getStore() {
      const store = options.store || window.PocketLabApiProfiles;
      if (!store) {
        const error = new Error("API 配置档案组件没有加载。");
        error.name = "ApiProfileStorageError";
        throw error;
      }
      return store;
    }

    function bind(target, type, listener) {
      target.addEventListener(type, listener);
      listeners.push([target, type, listener]);
    }

    function getElements() {
      const ids = {
        panel: "api-profile-panel-title",
        select: "api-profile-select",
        name: "api-profile-name",
        count: "api-profile-count",
        create: "new-api-profile",
        save: "save-api-profile",
        remove: "delete-api-profile",
        feedback: "api-profile-feedback",
      };
      const resolved = {};
      const missing = [];
      Object.entries(ids).forEach(([key, id]) => {
        const element = documentRef?.getElementById(id);
        if (element) {
          resolved[key] = element;
        } else {
          missing.push(id);
        }
      });
      if (missing.length) {
        throw new Error(`API 配置档案界面缺少元素：${missing.join("、")}`);
      }
      return resolved;
    }

    function showToast(message) {
      if (!message) return;
      options.showToast?.(message);
    }

    function setFeedback(kind, message) {
      if (!elements) return;
      elements.feedback.className = "api-profile-feedback";
      if (kind) elements.feedback.classList.add(`is-${kind}`);
      elements.feedback.textContent = message || "";
      elements.feedback.classList.toggle("is-hidden", !message);
    }

    function reportError(error, action) {
      const message =
        options.formatError?.(error, action) ||
        `${action}失败：${error?.message || "浏览器无法保存 API 配置档案。"} 下一步：检查浏览器本地存储权限后重试。`;
      setFeedback("error", message);
      showToast(`${action}失败，请查看 API 设置页提示。`);
      options.onError?.(error, action);
    }

    function normalizeProvider(value) {
      return getStore().normalizeApiProvider(value);
    }

    function createEmptyProfile(name = "新配置") {
      const provider = getStore().defaultApiProvider;
      return {
        id: "",
        name,
        provider,
        endpoint: "",
        apiKey: "",
        modelName: "",
      };
    }

    function toFormValue(profile) {
      const source = profile || createEmptyProfile();
      const provider = normalizeProvider(source.provider);
      return {
        profileId: source.id || "",
        profileName: source.name || "",
        apiProvider: provider,
        endpoint: source.endpoint || "",
        apiUrl: source.endpoint || "",
        modelName: source.modelName || "",
        apiKey: source.apiKey || "",
      };
    }

    function setFormValue(profile) {
      options.setFormData?.(toFormValue(profile));
    }

    function readSnapshot() {
      const snapshot = getStore().getState();
      state.profiles = Array.isArray(snapshot.profiles)
        ? snapshot.profiles.slice()
        : [];
      state.activeProfileId = snapshot.activeProfileId || "";
      state.activeProfile = snapshot.activeProfile || null;
      state.connected = Boolean(snapshot.connected);
      state.storageError = snapshot.storageError || null;
      if (!state.activeProfileId) {
        state.draft = true;
      }
      return state;
    }

    function createOption(value, text, selected) {
      const option = documentRef.createElement("option");
      option.value = value;
      option.textContent = text;
      option.selected = Boolean(selected);
      return option;
    }

    function render() {
      if (!elements) return;
      const fragment = documentRef.createDocumentFragment();
      state.profiles.forEach((profile) => {
        fragment.append(
          createOption(
            profile.id,
            profile.name,
            !state.draft && profile.id === state.activeProfileId,
          ),
        );
      });
      if (state.draft || !state.profiles.length) {
        fragment.append(
          createOption(draftProfileId, "新配置（未保存）", true),
        );
      }
      elements.select.replaceChildren(fragment);
      elements.count.textContent = state.profiles.length
        ? `${state.profiles.length} 个档案`
        : "尚未保存";

      elements.select.disabled = externalBusy;
      elements.name.disabled = externalBusy;
      elements.create.disabled = externalBusy;
      elements.save.disabled = externalBusy;
      elements.remove.disabled =
        externalBusy || state.draft || !state.activeProfileId;
      elements.select.setAttribute(
        "aria-label",
        state.draft
          ? "新 API 配置尚未保存"
          : "当前 API 配置档案",
      );
    }

    function notifyProfileChanged(
      reason,
      profile = state.activeProfile,
      connected = state.connected,
    ) {
      const detail = {
        profile,
        reason,
        connected,
      };
      options.onProfileChanged?.(detail);
      const windowRef = documentRef?.defaultView || window;
      windowRef.dispatchEvent(
        new windowRef.CustomEvent("pocket-lab-api-profile-changed", {
          detail,
        }),
      );
    }

    function applyActiveProfile({
      reason = "restore",
      quiet = true,
    } = {}) {
      readSnapshot();
      if (state.storageError) {
        reportError(state.storageError, "读取 API 配置档案");
      }
      state.draft = !state.activeProfile;
      setFormValue(state.activeProfile);
      render();
      notifyProfileChanged(state.draft ? "draft" : reason);
      if (!quiet) {
        setFeedback(
          "success",
          state.activeProfile
            ? `已切换到“${state.activeProfile.name}”，后续聊天会立即使用这套配置。`
            : "当前是新配置，填写并保存后会创建一套 API 配置档案。",
        );
      }
      return state;
    }

    function refresh({ applyActive = false, reason = "refresh" } = {}) {
      readSnapshot();
      if (state.storageError) {
        reportError(state.storageError, "读取 API 配置档案");
      }
      render();
      if (applyActive) {
        return applyActiveProfile({ reason, quiet: true });
      }
      return state;
    }

    function startNewDraft({
      notify = true,
      quiet = false,
      reason = "draft",
    } = {}) {
      state.draft = true;
      state.activeProfileId = "";
      state.activeProfile = null;
      state.connected = false;
      const profile = createEmptyProfile("新配置");
      setFormValue(profile);
      elements.name.value = profile.name;
      elements.name.focus();
      elements.name.select();
      render();
      if (notify) {
        notifyProfileChanged(reason, null, false);
      }
      if (!quiet) {
        setFeedback(
          "",
          "这是尚未保存的新配置。填写接口信息后点击“保存当前修改”；直接连接测试也会自动创建档案。",
        );
        showToast("已新建 API 配置草稿。");
      }
      return profile;
    }

    function getFormData() {
      const value = options.getFormData?.() || {};
      const provider = normalizeProvider(value.apiProvider);
      return {
        profileName:
          String(value.profileName || "").trim() ||
          `${providerLabels[provider] || "API"} 配置`,
        apiProvider: provider,
        endpoint: String(value.endpoint ?? value.apiUrl ?? "").trim(),
        apiUrl: String(value.endpoint ?? value.apiUrl ?? "").trim(),
        modelName: String(value.modelName || "").trim(),
        apiKey: String(value.apiKey || "").trim(),
      };
    }

    function save(
      profileData = getFormData(),
      {
        createIfDraft = true,
        applyForm = false,
        notify = true,
        announce = false,
        reason = "save",
      } = {},
    ) {
      const store = getStore();
      readSnapshot();
      if (state.storageError) {
        reportError(state.storageError, "读取 API 配置档案");
        return {
          profile: null,
          created: false,
          skipped: false,
          error: state.storageError,
        };
      }

      const activeProfileId = state.draft ? "" : state.activeProfileId;
      if (!activeProfileId && !createIfDraft) {
        return {
          profile: null,
          created: false,
          skipped: true,
          error: null,
        };
      }

      const created = !activeProfileId;
      const result = store.saveProfile(
        {
          ...profileData,
          allowCreate: created,
        },
        activeProfileId,
      );
      if (result.error) {
        reportError(result.error, created ? "新建 API 配置档案" : "保存 API 配置档案");
        return {
          profile: null,
          created: false,
          skipped: false,
          error: result.error,
        };
      }

      readSnapshot();
      state.draft = false;
      state.activeProfileId = result.profile.id;
      state.activeProfile = result.profile;
      if (applyForm) setFormValue(result.profile);
      render();
      if (notify) {
        notifyProfileChanged(reason, result.profile, false);
      }
      if (announce) {
        setFeedback(
          "success",
          created
            ? `已保存新配置“${result.profile.name}”。`
            : `已保存配置“${result.profile.name}”。`,
        );
        showToast(created ? "新 API 配置已保存。" : "API 配置已保存。");
      } else {
        setFeedback("", "");
      }
      return {
        profile: result.profile,
        created,
        skipped: false,
        error: null,
      };
    }

    function ensureSaved(profileData = getFormData()) {
      return save(profileData, {
        createIfDraft: true,
        applyForm: true,
        notify: true,
        announce: false,
        reason: "save-before-request",
      });
    }

    function activateProfile(profileId) {
      const id = String(profileId || "").trim();
      if (!id || id === draftProfileId) {
        return startNewDraft();
      }
      const result = getStore().activateProfile(id);
      if (result.error) {
        reportError(result.error, "切换 API 配置档案");
        render();
        return result;
      }
      applyActiveProfile({ reason: "switch", quiet: false });
      showToast("已切换 API 配置，请重新连接测试。");
      return result;
    }

    function deleteActiveProfile() {
      readSnapshot();
      if (state.draft || !state.activeProfile) {
        setFeedback("", "当前是新配置草稿，没有可删除的已保存档案。");
        return { error: null };
      }
      const confirmed = window.confirm(
        `确定删除 API 配置“${state.activeProfile.name}”吗？聊天、短信和朋友圈会停止使用这套档案。`,
      );
      if (!confirmed) return { canceled: true, error: null };

      const deletedName = state.activeProfile.name;
      const result = getStore().deleteProfile(state.activeProfile.id);
      if (result.error) {
        reportError(result.error, "删除 API 配置档案");
        return result;
      }

      readSnapshot();
      render();
      if (state.activeProfile) {
        applyActiveProfile({ reason: "delete", quiet: false });
      } else {
        startNewDraft({
          reason: "delete",
          quiet: true,
        });
        setFeedback(
          "success",
          `已删除配置“${deletedName}”。当前没有已保存档案，请填写一套新配置。`,
        );
      }
      showToast(`已删除配置“${deletedName}”。`);
      return result;
    }

    function clearAllProfiles() {
      const confirmed = window.confirm(
        "确定清除当前浏览器保存的全部 API 配置档案、API Key 和连接状态吗？此操作不会影响聊天记录。",
      );
      if (!confirmed) return { canceled: true, error: null };

      const error = getStore().clearAllProfiles();
      if (error) {
        reportError(error, "清除全部 API 配置档案");
        return { error };
      }
      state.profiles = [];
      state.activeProfileId = "";
      state.activeProfile = null;
      state.connected = false;
      state.storageError = null;
      startNewDraft({
        reason: "clear",
        quiet: true,
      });
      setFeedback("success", "全部 API 配置档案和连接状态已清除。");
      showToast("已清除全部 API 配置档案。");
      return { error: null };
    }

    function handleSave() {
      save(getFormData(), {
        createIfDraft: true,
        applyForm: true,
        notify: true,
        announce: true,
        reason: "manual-save",
      });
    }

    function handleNameInput() {
      if (state.draft) {
        setFeedback(
          "",
          "新配置尚未保存。填写接口信息后点击“保存当前修改”。",
        );
        return;
      }
      setFeedback(
        "",
        "配置名称修改后，请点击“保存当前修改”或直接进行连接测试。",
      );
    }

    function handleNameKeydown(event) {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      handleSave();
    }

    function setBusy(busy) {
      externalBusy = Boolean(busy);
      render();
    }

    function getActiveProfileId() {
      return state.draft ? "" : state.activeProfileId;
    }

    function isDraft() {
      return Boolean(state.draft);
    }

    function init() {
      if (elements) return api;
      elements = getElements();
      bind(elements.select, "change", (event) =>
        activateProfile(event.currentTarget.value),
      );
      bind(elements.create, "click", () => startNewDraft());
      bind(elements.save, "click", handleSave);
      bind(elements.remove, "click", deleteActiveProfile);
      bind(elements.name, "input", handleNameInput);
      bind(elements.name, "keydown", handleNameKeydown);
      refresh();
      if (!state.activeProfile) {
        setFormValue(null);
      }
      return api;
    }

    function destroy() {
      listeners.forEach(([target, type, listener]) => {
        target.removeEventListener(type, listener);
      });
      listeners = [];
      elements = null;
    }

    const api = Object.freeze({
      init,
      destroy,
      refresh,
      applyActiveProfile,
      startNewDraft,
      save,
      ensureSaved,
      activateProfile,
      deleteActiveProfile,
      clearAllProfiles,
      setBusy,
      getFormData,
      getActiveProfileId,
      isDraft,
      isBusy: () => externalBusy,
    });
    return api;
  }

  window.PocketLabApiProfilesUI = Object.freeze({
    draftProfileId,
    create,
  });
})();
