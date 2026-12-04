"use strict";

(() => {
  function create(options = {}) {
    const documentRef = options.document || window.document;
    let elements = null;
    let listeners = [];
    let lockObserver = null;
    let initialized = false;
    let open = false;
    let busy = false;
    let restoreFocusOnClose = true;
    const state = {
      profiles: [],
      activeProfileId: "",
      storageError: null,
    };

    function getStore() {
      const store = options.store || window.PocketLabApiProfiles;
      if (!store || typeof store.getState !== "function") {
        throw new Error("API 配置档案存储组件没有加载。");
      }
      return store;
    }

    function getProfilesUI() {
      const profilesUI =
        options.apiProfilesUI || options.getApiProfilesUI?.();
      if (
        !profilesUI ||
        typeof profilesUI.applyActiveProfile !== "function"
      ) {
        throw new Error("API 配置档案设置界面没有加载。");
      }
      return profilesUI;
    }

    function byId(id) {
      return documentRef.getElementById(id);
    }

    function requiredElement(id) {
      const element = byId(id);
      if (!element) {
        throw new Error(`API 配置档案选择器缺少页面元素：${id}`);
      }
      return element;
    }

    function bind(target, type, listener, eventOptions) {
      target.addEventListener(type, listener, eventOptions);
      listeners.push([target, type, listener, eventOptions]);
    }

    function setFeedback(kind = "", message = "") {
      if (!elements?.feedback) return;
      elements.feedback.className = "floating-api-profile-feedback";
      if (kind) elements.feedback.classList.toggle(`is-${kind}`, true);
      elements.feedback.textContent = message;
      elements.feedback.classList.toggle("is-hidden", !message);
    }

    function describeError(error, action) {
      if (typeof options.formatError === "function") {
        return options.formatError(error, action);
      }
      const detail = String(error?.message || "").trim();
      return `${action}失败：${
        detail || "浏览器无法读取或切换 API 配置档案"
      }。下一步：进入“管理 API 配置”确认档案仍然存在，并检查浏览器是否允许本地存储后重试。`;
    }

    function providerLabel(profile) {
      const labels =
        getStore().providerLabels ||
        window.PocketLabApiProfiles?.providerLabels;
      return (
        labels?.[profile?.provider] ||
        String(profile?.provider || "OpenAI")
      );
    }

    function createProfileOption(profile) {
      const button = documentRef.createElement("button");
      button.type = "button";
      button.className = "floating-api-profile-option";
      button.dataset.profileId = profile.id;
      button.setAttribute("role", "radio");
      button.setAttribute(
        "aria-checked",
        String(profile.id === state.activeProfileId),
      );
      button.classList.toggle(
        "is-active",
        profile.id === state.activeProfileId,
      );

      const marker = documentRef.createElement("span");
      marker.className = "floating-api-profile-marker";
      marker.setAttribute("aria-hidden", "true");

      const copy = documentRef.createElement("span");
      copy.className = "floating-api-profile-copy";

      const name = documentRef.createElement("strong");
      name.className = "floating-api-profile-name";
      name.textContent = profile.name;

      const meta = documentRef.createElement("span");
      meta.className = "floating-api-profile-meta";
      const modelName = String(profile.modelName || "").trim();
      meta.textContent = `${providerLabel(profile)} · ${
        modelName || "未填写模型名"
      }`;

      copy.append(name, meta);
      button.append(marker, copy);

      if (profile.id === state.activeProfileId) {
        const active = documentRef.createElement("span");
        active.className = "floating-api-profile-active";
        active.textContent = "当前使用";
        button.append(active);
      }

      return button;
    }

    function render() {
      if (!elements) return;
      const hasProfiles = state.profiles.length > 0;
      elements.count.textContent = hasProfiles
        ? `${state.profiles.length} 个已保存档案`
        : "尚未保存配置";
      elements.list.hidden = !hasProfiles;
      elements.empty.hidden = hasProfiles;
      elements.manageLabel.textContent = hasProfiles
        ? "管理 API 配置"
        : "去添加 API 配置";

      const fragment = documentRef.createDocumentFragment();
      state.profiles.forEach((profile) => {
        fragment.append(createProfileOption(profile));
      });
      elements.list.replaceChildren(fragment);
      elements.list.setAttribute("aria-busy", String(busy));
      elements.list
        .querySelectorAll("button")
        .forEach((button) => {
          button.disabled = busy;
        });
      elements.close.disabled = busy;
      elements.manage.disabled = busy;
    }

    function refresh() {
      let snapshot;
      try {
        snapshot = getStore().getState();
      } catch (error) {
        setFeedback("error", describeError(error, "读取 API 配置档案"));
        return false;
      }

      state.profiles = Array.isArray(snapshot.profiles)
        ? snapshot.profiles.slice()
        : [];
      state.activeProfileId = snapshot.activeProfileId || "";
      state.storageError = snapshot.storageError || null;
      render();

      if (state.storageError) {
        setFeedback(
          "error",
          describeError(state.storageError, "读取 API 配置档案"),
        );
      } else {
        setFeedback("", "");
      }
      return true;
    }

    function getFocusableElements() {
      if (!elements) return [];
      return [
        ...elements.panel.querySelectorAll(
          "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
        ),
      ].filter((element) => !element.hidden);
    }

    function focusInitialControl() {
      window.requestAnimationFrame(() => {
        const activeOption = elements.list.querySelector(
          ".floating-api-profile-option.is-active",
        );
        const firstOption = elements.list.querySelector(
          ".floating-api-profile-option",
        );
        (activeOption || firstOption || elements.manage || elements.close)?.focus(
          { preventScroll: true },
        );
      });
    }

    function setTriggerExpanded(expanded) {
      const trigger = byId("floating-api-button");
      trigger?.setAttribute("aria-expanded", String(Boolean(expanded)));
      trigger?.classList.toggle("is-picker-open", Boolean(expanded));
    }

    function openPicker() {
      if (!initialized || open) {
        if (open) focusInitialControl();
        return open;
      }
      const lockScreen = byId("lock-screen");
      const trigger = byId("floating-api-button");
      if (
        !lockScreen?.classList.contains("is-unlocked") ||
        trigger?.classList.contains("is-hidden")
      ) {
        return false;
      }

      busy = false;
      restoreFocusOnClose = true;
      refresh();
      elements.overlay.classList.remove("is-hidden");
      elements.overlay.setAttribute("aria-hidden", "false");
      elements.overlay.dataset.open = "true";
      open = true;
      setTriggerExpanded(true);
      focusInitialControl();
      return true;
    }

    function closePicker({ shouldRestoreFocus = true } = {}) {
      if (!initialized || !open) {
        setTriggerExpanded(false);
        return;
      }
      open = false;
      busy = false;
      const shouldFocus = shouldRestoreFocus && restoreFocusOnClose;
      elements.overlay.classList.add("is-hidden");
      elements.overlay.setAttribute("aria-hidden", "true");
      elements.overlay.dataset.open = "false";
      elements.overlay.removeAttribute("aria-busy");
      elements.list.setAttribute("aria-busy", "false");
      setTriggerExpanded(false);

      if (shouldFocus) {
        const trigger = byId("floating-api-button");
        if (trigger && !trigger.classList.contains("is-hidden")) {
          window.requestAnimationFrame(() => {
            trigger.focus({ preventScroll: true });
          });
        }
      }
    }

    function setBusy(value) {
      busy = Boolean(value);
      elements.overlay.setAttribute("aria-busy", String(busy));
      render();
    }

    function switchProfile(profileId) {
      const id = String(profileId || "").trim();
      if (!id || busy || !open) return;
      const previousId = state.activeProfileId;
      let profilesUI;
      let result;

      try {
        profilesUI = getProfilesUI();
        result = getStore().activateProfile(id);
      } catch (error) {
        setFeedback("error", describeError(error, "切换 API 配置档案"));
        return;
      }

      if (result.error) {
        setFeedback(
          "error",
          describeError(result.error, "切换 API 配置档案"),
        );
        return;
      }

      setBusy(true);
      try {
        profilesUI.applyActiveProfile({
          reason: "switch",
          quiet: false,
        });
        state.activeProfileId = result.profile?.id || id;
        closePicker({ shouldRestoreFocus: true });
        const changed = previousId !== state.activeProfileId;
        options.showToast?.(
          changed
            ? `已切换到“${result.profile?.name || "所选配置"}”，请重新连接测试。`
            : `当前正在使用“${result.profile?.name || "所选配置"}”。`,
        );
      } catch (error) {
        setFeedback(
          "error",
          `${describeError(error, "同步 API 配置")} 配置可能已经切换，请刷新页面后重新打开选择器确认。`,
        );
      } finally {
        setBusy(false);
      }
    }

    function handleKeydown(event) {
      if (!open) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closePicker();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = getFocusableElements();
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && documentRef.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && documentRef.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function handleStorageEvent(event) {
      if (!open) return;
      const keys = Object.values(getStore().keys || {});
      if (event.key !== null && !keys.includes(event.key)) return;
      refresh();
    }

    function init() {
      if (initialized) return api;
      elements = {
        overlay: requiredElement("floating-api-profile-picker"),
        backdrop: requiredElement("floating-api-profile-backdrop"),
        panel: requiredElement("floating-api-profile-panel"),
        close: requiredElement("floating-api-profile-close"),
        count: requiredElement("floating-api-profile-count"),
        list: requiredElement("floating-api-profile-list"),
        empty: requiredElement("floating-api-profile-empty"),
        feedback: requiredElement("floating-api-profile-feedback"),
        manage: requiredElement("floating-api-profile-manage"),
        manageLabel: requiredElement("floating-api-profile-manage-label"),
      };

      bind(elements.close, "click", () => closePicker());
      bind(elements.backdrop, "click", () => closePicker());
      bind(elements.manage, "click", () => {
        if (busy) return;
        closePicker({ shouldRestoreFocus: false });
        options.onManageApiSettings?.();
      });
      bind(elements.list, "click", (event) => {
        const option = event.target.closest?.(
          ".floating-api-profile-option",
        );
        if (!option || !elements.list.contains(option)) return;
        switchProfile(option.dataset.profileId);
      });
      bind(elements.overlay, "keydown", handleKeydown);
      bind(window, "storage", handleStorageEvent);

      const lockScreen = byId("lock-screen");
      if (lockScreen && typeof MutationObserver === "function") {
        lockObserver = new MutationObserver(() => {
          if (!lockScreen.classList.contains("is-unlocked")) {
            closePicker({ shouldRestoreFocus: false });
          }
        });
        lockObserver.observe(lockScreen, {
          attributes: true,
          attributeFilter: ["class"],
        });
      }

      initialized = true;
      return api;
    }

    function destroy() {
      listeners.forEach(([target, type, listener, eventOptions]) => {
        target.removeEventListener(type, listener, eventOptions);
      });
      listeners = [];
      lockObserver?.disconnect();
      lockObserver = null;
      elements = null;
      initialized = false;
      open = false;
      busy = false;
    }

    const api = Object.freeze({
      init,
      destroy,
      open: openPicker,
      close: closePicker,
      refresh,
      isOpen: () => open,
    });
    return api;
  }

  window.PocketLabFloatingApiProfilePicker = Object.freeze({
    create,
  });
})();
