"use strict";

((root, factory) => {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabModelListUI = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, (root) => {
  const FAILURE_PREFIX =
    "获取模型列表失败，请检查接口地址和 API Key，或保持手动输入。";
  const RENDER_LIMIT = 250;

  function isHttpUrl(value) {
    try {
      const url = new root.URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }

  function normalizeError(error) {
    const raw = error || {};
    return {
      title: String(raw.title || "获取模型列表失败").trim(),
      message: String(
        raw.message || "服务商没有返回更具体的错误信息。",
      ).trim(),
      nextStep: String(
        raw.nextStep ||
          "检查接口地址和 API Key 后重试，或继续手动填写模型名。",
      ).trim(),
    };
  }

  function create(options = {}) {
    const documentRef = options.document || root.document;
    const state = {
      models: [],
      query: "",
      activeIndex: -1,
      controller: null,
      requestId: 0,
      isLoading: false,
      isOpen: false,
    };
    let elements = null;
    let listeners = [];

    function getElements() {
      const ids = {
        field: "model-picker-field",
        input: "model-name",
        menu: "model-list-menu",
        status: "model-list-status",
        options: "model-list-options",
        feedback: "model-list-feedback",
        refresh: "refresh-model-list",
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
        throw new Error(`模型列表界面缺少元素：${missing.join("、")}`);
      }
      return resolved;
    }

    function bind(target, type, listener) {
      target.addEventListener(type, listener);
      listeners.push([target, type, listener]);
    }

    function clearFieldErrors() {
      options.clearFieldError?.("api-url");
      options.clearFieldError?.("api-key");
    }

    function validateRequiredFields(config) {
      let isValid = true;
      clearFieldErrors();

      if (!config.apiUrl) {
        options.setFieldError?.("api-url", "请填写接口地址。");
        isValid = false;
      } else if (!isHttpUrl(config.apiUrl)) {
        options.setFieldError?.(
          "api-url",
          "接口地址需要以 http:// 或 https:// 开头。",
        );
        isValid = false;
      }

      if (!config.apiKey) {
        options.setFieldError?.("api-key", "请填写 API Key。");
        isValid = false;
      }
      return isValid;
    }

    function getFilteredModels() {
      const query = state.query.trim().toLocaleLowerCase();
      if (!query) return state.models;
      return state.models.filter((model) =>
        model.toLocaleLowerCase().includes(query),
      );
    }

    function updateStatus(filteredModels, visibleModels) {
      let message = "";

      if (state.isLoading) {
        message = state.models.length
          ? "正在刷新，当前显示上一次获取的列表。"
          : "正在获取模型列表...";
      } else if (!state.models.length) {
        message = "";
      } else if (!filteredModels.length) {
        message = "没有匹配的模型，可继续手动输入模型名。";
      } else if (filteredModels.length > visibleModels.length) {
        message = `匹配 ${filteredModels.length} 个模型，先显示 ${visibleModels.length} 个；继续输入可缩小范围。`;
      } else if (state.query.trim()) {
        message = `找到 ${filteredModels.length} 个匹配模型。`;
      }

      elements.status.textContent = message;
      elements.status.classList.toggle("is-hidden", !message);
    }

    function renderOptions(renderOptions = {}) {
      if (!state.isOpen || !elements) return;

      const filteredModels = getFilteredModels();
      const visibleModels = filteredModels.slice(0, RENDER_LIMIT);
      if (state.activeIndex >= visibleModels.length) {
        state.activeIndex = -1;
      }

      const currentModel = elements.input.value.trim();
      const fragment = documentRef.createDocumentFragment();

      visibleModels.forEach((model, index) => {
        const option = documentRef.createElement("button");
        option.type = "button";
        option.id = `model-list-option-${index}`;
        option.className = "model-list-option";
        option.dataset.modelIndex = String(index);
        option.setAttribute("role", "option");
        option.setAttribute(
          "aria-selected",
          String(index === state.activeIndex),
        );
        option.title = model;
        option.textContent = model;
        if (index === state.activeIndex) option.classList.add("is-active");
        if (model === currentModel) option.classList.add("is-current");
        fragment.append(option);
      });

      elements.options.replaceChildren(fragment);
      updateStatus(filteredModels, visibleModels);

      if (state.activeIndex >= 0) {
        const activeId = `model-list-option-${state.activeIndex}`;
        elements.input.setAttribute("aria-activedescendant", activeId);
        if (renderOptions.revealActive) {
          root.requestAnimationFrame?.(() => {
            documentRef.getElementById(activeId)?.scrollIntoView({
              block: "nearest",
            });
          });
        }
      } else {
        elements.input.removeAttribute("aria-activedescendant");
      }
    }

    function openIfAvailable() {
      if (!elements) return;
      if (!state.models.length && !state.isLoading) return;

      state.isOpen = true;
      elements.menu.classList.remove("is-hidden");
      elements.input.setAttribute("aria-expanded", "true");
      renderOptions();
    }

    function close() {
      state.isOpen = false;
      state.activeIndex = -1;
      elements?.menu.classList.add("is-hidden");
      elements?.input.setAttribute("aria-expanded", "false");
      elements?.input.removeAttribute("aria-activedescendant");
    }

    function setFeedback(kind, message) {
      if (!elements) return;
      if (!message) {
        hideFeedback();
        return;
      }

      const iconName =
        kind === "success"
          ? "circle-check"
          : kind === "loading"
            ? "loader"
            : "alert-triangle";
      const icon = documentRef.createElement("span");
      icon.dataset.icon = iconName;
      const text = documentRef.createElement("span");
      text.id = "model-list-feedback-text";
      text.textContent = message;

      elements.feedback.className = "model-list-feedback";
      if (kind) elements.feedback.classList.add(`is-${kind}`);
      elements.feedback.replaceChildren(icon, text);
      options.hydrateIcons?.();
    }

    function hideFeedback() {
      if (!elements) return;
      elements.feedback.className = "model-list-feedback is-hidden";
      elements.feedback.replaceChildren();
    }

    function syncControls() {
      if (!elements) return;
      const connectionBusy = Boolean(options.isConnectionBusy?.());
      const anyBusy = connectionBusy || state.isLoading;
      const label = elements.refresh.querySelector(".model-refresh-label");

      elements.refresh.disabled = anyBusy;
      elements.input.disabled = connectionBusy;
      elements.refresh.classList.toggle("is-loading", state.isLoading);
      elements.refresh.setAttribute("aria-busy", String(state.isLoading));
      if (label) {
        label.textContent = state.isLoading
          ? "正在获取"
          : "获取模型列表";
      }
    }

    function setLoading(nextValue) {
      const next = Boolean(nextValue);
      if (state.isLoading === next) return;
      state.isLoading = next;
      syncControls();
      options.onBusyChange?.(next);
    }

    function cancel() {
      const controller = state.controller;
      state.controller = null;
      state.requestId += 1;
      if (controller && !controller.signal.aborted) controller.abort();
      setLoading(false);
    }

    function reset() {
      cancel();
      state.models = [];
      state.query = "";
      state.activeIndex = -1;
      close();
      hideFeedback();
      elements?.options.replaceChildren();
      elements?.status.classList.add("is-hidden");
      syncControls();
    }

    function moveActive(direction, itemCount) {
      if (!itemCount) {
        state.activeIndex = -1;
      } else if (state.activeIndex < 0) {
        state.activeIndex = direction > 0 ? 0 : itemCount - 1;
      } else {
        state.activeIndex =
          (state.activeIndex + direction + itemCount) % itemCount;
      }
      renderOptions({ revealActive: true });
    }

    function selectModel(index) {
      const model = getFilteredModels()[index];
      if (!model) return;

      elements.input.value = model;
      state.query = model;
      options.clearFieldError?.("model-name");
      options.onModelSelected?.(model);
      setFeedback("success", `已选择模型：${model}。模型名可继续手动修改。`);
      close();
      elements.input.focus();
      options.showToast?.("模型名已填入，请点击“连接测试”验证。");
    }

    function handleInput(event) {
      const value = event.currentTarget.value;
      options.clearFieldError?.("model-name");
      state.query = value;
      state.activeIndex = -1;

      if (state.models.length || state.isLoading) {
        state.isOpen = true;
        openIfAvailable();
      } else if (state.isOpen) {
        renderOptions();
      }
      options.onModelInput?.(value);
    }

    function handleKeydown(event) {
      if (event.key === "Escape") {
        if (!state.isOpen) return;
        event.preventDefault();
        close();
        return;
      }

      if (event.key === "Tab") {
        close();
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const filteredModels = getFilteredModels();
        if (!filteredModels.length) return;
        event.preventDefault();
        if (!state.isOpen) openIfAvailable();
        moveActive(event.key === "ArrowDown" ? 1 : -1, filteredModels.length);
        return;
      }

      if (event.key !== "Enter" || !state.isOpen) return;
      const filteredModels = getFilteredModels();
      if (!filteredModels.length) return;

      event.preventDefault();
      if (state.activeIndex >= 0) {
        selectModel(state.activeIndex);
      } else if (filteredModels.length === 1) {
        selectModel(0);
      } else {
        state.activeIndex = 0;
        renderOptions({ revealActive: true });
      }
    }

    function handleOptionClick(event) {
      const option = event.target.closest("[data-model-index]");
      if (!option || !elements.options.contains(option)) return;
      const index = Number(option.dataset.modelIndex);
      if (!Number.isInteger(index) || index < 0) return;
      selectModel(index);
    }

    async function handleRefresh(event) {
      event.preventDefault();
      if (options.isConnectionBusy?.() || state.isLoading) return;

      const config = options.getConfig?.() || {};
      const normalizedConfig = {
        apiProvider: String(config.apiProvider || "openai").trim(),
        apiUrl: String(config.apiUrl || "").trim(),
        apiKey: String(config.apiKey || "").trim(),
      };

      if (!validateRequiredFields(normalizedConfig)) {
        setFeedback(
          "error",
          `${FAILURE_PREFIX} 请先补齐标红的接口地址和 API Key，再重新获取；也可以继续手动填写模型名。`,
        );
        options.showToast?.(FAILURE_PREFIX);
        return;
      }

      const settingsSaveError =
        options.onBeforeRequest?.(normalizedConfig) || null;
      if (settingsSaveError) {
        const failure = normalizeError(settingsSaveError);
        setFeedback(
          "error",
          `${FAILURE_PREFIX} ${failure.title}：${failure.message} 下一步：${failure.nextStep}`,
        );
        options.showToast?.(FAILURE_PREFIX);
        return;
      }
      cancel();
      const requestId = state.requestId;
      const controller =
        typeof root.AbortController === "function"
          ? new root.AbortController()
          : null;
      state.controller = controller;
      state.activeIndex = -1;
      setLoading(true);
      state.isOpen = true;
      setFeedback("loading", "正在从服务商获取模型列表，请稍候。");
      openIfAvailable();

      try {
        const client = root.PocketLabModelListClient;
        if (!client || typeof client.requestModels !== "function") {
          const error = new Error("模型列表组件没有加载。");
          error.title = "模型列表组件不可用";
          error.nextStep =
            "强制刷新页面；如果仍然失败，请检查测试网址是否已部署最新版本，或继续手动填写模型名。";
          throw error;
        }

        const payload = await client.requestModels({
          ...normalizedConfig,
          signal: controller?.signal,
        });
        if (requestId !== state.requestId) return;

        state.models = payload.models.slice();
        state.query = "";
        state.activeIndex = -1;
        state.isOpen = true;
        setFeedback(
          "success",
          `已获取 ${payload.count} 个模型，可搜索选择或继续手动输入。`,
        );
        openIfAvailable();
        options.onRequestSucceeded?.({ payload, settingsSaveError });
      } catch (error) {
        if (requestId !== state.requestId) return;
        const failure = normalizeError(error);
        setFeedback(
          "error",
          `${FAILURE_PREFIX} ${failure.title}：${failure.message} 下一步：${failure.nextStep}`,
        );
        options.showToast?.(FAILURE_PREFIX);
      } finally {
        if (requestId !== state.requestId) return;
        state.controller = null;
        setLoading(false);
        if (state.isOpen) renderOptions();
      }
    }

    function handleOutsideClick(event) {
      if (
        state.isOpen &&
        event.target instanceof root.Element &&
        !elements.field.contains(event.target)
      ) {
        close();
      }
    }

    function init() {
      if (elements) return api;
      elements = getElements();
      bind(elements.input, "input", handleInput);
      bind(elements.input, "focus", openIfAvailable);
      bind(elements.input, "click", openIfAvailable);
      bind(elements.input, "keydown", handleKeydown);
      bind(elements.refresh, "click", handleRefresh);
      bind(elements.options, "click", handleOptionClick);
      bind(documentRef, "click", handleOutsideClick);
      syncControls();
      return api;
    }

    function destroy() {
      cancel();
      listeners.forEach(([target, type, listener]) => {
        target.removeEventListener(type, listener);
      });
      listeners = [];
      elements = null;
    }

    const api = Object.freeze({
      init,
      close,
      reset,
      cancel,
      destroy,
      isOpen: () => state.isOpen,
      isBusy: () => state.isLoading,
      syncControls,
    });
    return api;
  }

  return Object.freeze({
    FAILURE_PREFIX,
    RENDER_LIMIT,
    create,
  });
});
