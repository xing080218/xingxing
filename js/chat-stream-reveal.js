(function attachChatStreamReveal(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PocketLabChatStreamReveal = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createModule() {
  "use strict";

  function create({ onRender, delay = 12 } = {}) {
    let queue = "";
    let visible = "";
    let timer = null;
    let finishRequested = false;
    let cancelled = false;
    let resolveFinished = null;
    const finished = new Promise((resolve) => {
      resolveFinished = resolve;
    });

    function schedule() {
      if (timer !== null) return;
      timer = setTimeout(pump, Math.max(0, Number(delay) || 0));
    }

    function pump() {
      timer = null;
      if (cancelled) return;
      if (queue) {
        const codePoint = queue.codePointAt(0);
        const character = String.fromCodePoint(codePoint);
        queue = queue.slice(character.length);
        visible += character;
        if (typeof onRender === "function") onRender(visible);
      }
      if (queue) {
        schedule();
        return;
      }
      if (finishRequested && resolveFinished) {
        resolveFinished(visible);
        resolveFinished = null;
      }
    }

    return {
      push(value) {
        const text = String(value || "");
        if (!text) return;
        queue += text;
        schedule();
      },
      finish() {
        finishRequested = true;
        if (!queue && timer === null && resolveFinished) {
          resolveFinished(visible);
          resolveFinished = null;
        } else if (!queue && timer === null) {
          schedule();
        }
        return finished;
      },
      cancel() {
        if (cancelled) return;
        cancelled = true;
        queue = "";
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (resolveFinished) {
          resolveFinished(visible);
          resolveFinished = null;
        }
      },
      get visibleText() {
        return visible;
      },
    };
  }

  return { create };
});
