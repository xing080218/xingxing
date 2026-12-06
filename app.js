const icons = {
  settings:
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  palette:
    '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2a10 10 0 0 0 0 20 2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5h2a6 6 0 0 0 6-6c0-2.2-3.6-4-8-4Z"/>',
  smartphone:
    '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  type:
    '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  'layout-grid':
    '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  'message-square-text':
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8"/><path d="M8 12h5"/>',
  'swatch-book':
    '<path d="M11 17a4 4 0 0 1-8 0V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2Z"/><path d="M17 17a4 4 0 0 1-8 0V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2Z"/><path d="M17 17a4 4 0 0 0 8 0V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2"/>',
  sparkles:
    '<path d="m12 3-1.9 5.1a2 2 0 0 1-1.2 1.2L4 11l4.9 1.7a2 2 0 0 1 1.2 1.2L12 19l1.9-5.1a2 2 0 0 1 1.2-1.2L20 11l-4.9-1.7a2 2 0 0 1-1.2-1.2Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>',
  star:
    '<path d="m12 2.8 2.8 5.67 6.26.91-4.53 4.42 1.07 6.24L12 17.1l-5.6 2.94 1.07-6.24-4.53-4.42 6.26-.91Z" fill="currentColor" stroke="none"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  'lock-keyhole':
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="12" cy="16" r="1"/>',
  delete:
    '<path d="M20 5H9l-7 7 7 7h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Z"/><path d="m18 9-6 6"/><path d="m12 9 6 6"/>',
  wifi:
    '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><path d="M12 20h.01"/>',
  'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  'arrow-up-right': '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  'plug-zap':
    '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="12" height="7" x="6" y="6" rx="2"/><path d="m11 16-2 5"/><path d="m13 21 2-5"/><path d="M12 13v8"/>',
  'book-open': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  'message-circle': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/>',
  'list-checks':
    '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  'messages-square':
    '<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
  'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  'sliders-horizontal':
    '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  'circle-help':
    '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'server-cog':
    '<path d="M4 2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M4 14h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z"/><path d="M6 6h.01"/><path d="M6 18h.01"/><circle cx="17" cy="18" r="2"/><path d="M17 14v1"/><path d="M17 21v1"/><path d="m20.2 16.2-.9.5"/><path d="m14.7 18.3-.9.5"/><path d="m20.2 19.8-.9-.5"/><path d="m14.7 17.7-.9-.5"/>',
  'link-2': '<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>',
  'key-round': '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
  eye:
    '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  'eye-off':
    '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.817 10.817 0 0 1-1.441 2.498"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  box:
    '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  lightbulb:
    '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  'mouse-pointer-2': '<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>',
  'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  'pen-line': '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'user-round': '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  'users-round':
    '<path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  'scroll-text':
    '<path d="M8 21h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2"/><path d="M8 8h8"/><path d="M12 12h4"/><path d="M12 16h4"/>',
  'image-plus': '<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7"/><path d="m21 15-5-5L5 21"/><path d="M16 5h6"/><path d="M19 2v6"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  'refresh-cw':
    '<path d="M21 12a9 9 0 0 0-15.5-6.2L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15.5 6.2L21 16"/><path d="M16 16h5v5"/>',
  'api-arrows':
    '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  ellipsis:
    '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  'ellipsis-vertical':
    '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  'trash-2':
    '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/>',
  bookmark:
    '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/>',
};

const characterProfile = window.PocketLabCharacterProfile;
const chatListModel = window.PocketLabChatListModel;
const groupChatModel = window.PocketLabGroupChatModel;
const chatTurnModel = window.PocketLabChatTurnModel;
const defaultCharacter = {
  ...characterProfile.normalizeCharacter(characterProfile.defaultCharacter),
  avatarUrl: "",
  chatBackgroundUrl: "",
};
const emptyCharacter = Object.freeze({
  ...defaultCharacter,
  id: "",
  name: "未选择角色",
  persona: "",
});

const chatBatchLimits = {
  maxMessages: 20,
  maxPromptCharacters: 15800,
};
const apiRequestTimeoutMs = 140000;
const settingsPageTitles = {
  menu: "设置",
  lock: "锁屏设置",
  api: "API 模型配置",
  "floating-api": "API 悬浮按钮",
  backup: "导入，导出备份",
};

const state = {
  activeView: "home",
  settingsPage: "menu",
  connected: false,
  toastTimer: null,
  characters: [],
  groupChats: [],
  worldBooks: [],
  activeCharacterId: "",
  character: {
    ...emptyCharacter,
  },
  messages: [],
  isReplying: false,
  isDeletingMessage: false,
  isSwitchingCharacter: false,
  isDeletingCharacter: false,
  isTestingConnection: false,
  replyReveal: {
    messageId: "",
    visibleCount: 0,
    entranceIndex: -1,
  },
  streamPreview: {
    turnId: "",
    text: "",
    chatMode: "online",
  },
  chatMode: "online",
  isSavingCharacter: false,
  isChangingLockPassword: false,
  avatarDraftBlob: null,
  avatarDraftUrl: "",
  avatarDraftOwnsUrl: false,
  chatBackgroundDraftBlob: null,
  chatBackgroundDraftUrl: "",
  chatBackgroundDraftOwnsUrl: false,
  characterEditorMode: "edit",
  editingCharacterId: "",
  localDataStatusKind: "idle",
  localDataErrorSource: "",
};

const elements = {};
let modelListUI = null;
let apiProfilesUI = null;
let floatingApiProfilePicker = null;
let messageSaveChain = Promise.resolve();
let characterSaveChain = Promise.resolve();
let characterListRenderSequence = 0;

function getChatMode(value) {
  return (
    window.PocketLabChatMode?.normalizeChatMode?.(value) ||
    (String(value || "").trim().toLowerCase() === "offline"
      ? "offline"
      : "online")
  );
}

function isOfflineChatMode(value) {
  return getChatMode(value) === "offline";
}

function getChatHistoryPrefix(value) {
  return isOfflineChatMode(value) ? "[线下聊天]" : "[线上聊天]";
}

function renderOfflineNarrative(value) {
  if (window.PocketLabChatMode?.renderOfflineNarrativeHtml) {
    return window.PocketLabChatMode.renderOfflineNarrativeHtml(value);
  }
  return escapeHtml(String(value || "")).replace(/\n/g, "<br />");
}

function getChatModePageElements(value) {
  const mode = getChatMode(value);
  return {
    mode,
    page: document.getElementById(`chat-${mode}-page`),
    scroll: document.getElementById(`chat-scroll-${mode}`),
    empty: document.getElementById(`chat-empty-${mode}`),
    emptyAvatar: document.getElementById(`chat-empty-avatar-${mode}`),
    emptyName: document.getElementById(`chat-empty-name-${mode}`),
    emptyDescription: document.getElementById(
      `chat-empty-description-${mode}`,
    ),
    messageList: document.getElementById(`chat-message-list-${mode}`),
  };
}

function getChatMessagesForMode(value) {
  const mode = getChatMode(value);
  if (
    typeof window.PocketLabChatMode?.filterMessagesByChatMode === "function"
  ) {
    return window.PocketLabChatMode.filterMessagesByChatMode(
      state.messages,
      mode,
    );
  }
  return state.messages.filter(
    (message) => getChatMode(message.chatMode) === mode,
  );
}

document.addEventListener("DOMContentLoaded", initializeApp);

async function initializeApp() {
  try {
    if (window.PocketLabBootstrap && window.PocketLabBootstrap.stage) {
      window.PocketLabBootstrap.stage("正在初始化聊天界面");
    }
    hydrateIcons();
    cacheElements();
    initializeModelListUI();
    initializeApiProfilesUI();
    initializeFloatingApiProfilePicker();
    bindEvents();
    window.PocketLabChatMessageActions.init({
      canOpen({ messageId } = {}) {
        return (
          state.activeView === "chat" &&
          state.messages.some((message) => message.id === messageId)
        );
      },
      canFavorite({ messageId } = {}) {
        return (
          state.activeView === "chat" &&
          state.messages.some((message) => message.id === messageId)
        );
      },
      canDelete({ messageId } = {}) {
        return (
          state.activeView === "chat" &&
          !isChatInteractionLocked() &&
          state.messages.some((message) => message.id === messageId)
        );
      },
      onFavorite: favoriteSingleChatMessage,
      onDelete: deleteSingleChatMessage,
    });
    await restoreSettings();
    restoreLockPasswordSettings();
    await restoreChat();
    await window.PocketLabHomeScreenApp.init({
      onError: reportStorageError,
    });
    await window.PocketLabSelfProfileApp.init();
    await window.PocketLabAppIconSettings.init({
      onError: reportStorageError,
      onSaved: updateStorageUsage,
      hydrateIcons,
    });
    await window.PocketLabSmsApp.init({
      normalizeError: normalizeConnectionError,
      onStorageError: reportStorageError,
      onExit: () => showView("home"),
    });
    await window.PocketLabWorldBookApp.init();
    await window.PocketLabMemoryApp.init({
      getCharacters: () => state.characters,
      getActiveCharacterId: () => state.activeCharacterId,
      getApiConfig: () => {
        const settings = window.PocketLabSettings.readApiSettings();
        return {
          apiProvider: settings.apiProvider,
          apiUrl: settings.apiUrl,
          apiKey: settings.apiKey,
          modelName: settings.modelName,
        };
      },
      onExit: () => showView("home"),
    });
    await window.PocketLabFavoritesApp.init({
      getCharacters: () => state.characters,
      hydrateIcons,
      onExit: () => showView("home"),
    });
    await window.PocketLabGroupChatEditor.init();
    await window.PocketLabConversationTabs.init();
    await window.PocketLabMomentsApp.init({
      normalizeError: normalizeConnectionError,
    });
    await window.PocketLabBeautify.init({
      onError: reportStorageError,
      onSaved: updateStorageUsage,
    });
    await window.PocketLabChatFontLibrary?.init?.({
      onError: reportStorageError,
      onSaved: updateStorageUsage,
    });
    window.PocketLabAppIconSettings.applyAll();
    window.PocketLabLockScreen.init({
      backgroundUrl: window.PocketLabBeautify.getBackgroundUrl("lock"),
    });
    if (window.PocketLabFloatingApiButton) {
      window.PocketLabFloatingApiButton.init({
        openApiProfiles() {
          return floatingApiProfilePicker?.open();
        },
        openApiSettings() {
          showView("settings", { settingsPage: "api" });
        },
        onStorageError: reportStorageError,
      });
    }
    updateClock();
    setInterval(updateClock, 1000);
    renderChat();
    showView("home", { initial: true });
    updateStorageUsage();
    hideBootstrapStatus();
  } catch (error) {
    showBootstrapFailure(error);
    console.error("小手机启动失败。", error);
  }
}

function hideBootstrapStatus() {
  if (window.PocketLabBootstrap && window.PocketLabBootstrap.complete) {
    window.PocketLabBootstrap.complete();
    return;
  }
  const status = document.getElementById("bootstrap-status");
  if (!status) return;
  status.classList.add("is-hidden");
  status.setAttribute("aria-hidden", "true");
}

function showBootstrapFailure(error) {
  const failureMessage =
    error && typeof error.message === "string" && error.message.trim()
      ? error.message.trim().slice(0, 220)
      : "页面初始化时发生了未说明的错误。";
  if (window.PocketLabBootstrap && window.PocketLabBootstrap.fail) {
    window.PocketLabBootstrap.fail(
      "小手机没有完成启动",
      failureMessage,
      "请重新加载页面；如果仍然失败，请先打开纯文字检查页，再返回小手机。",
    );
    return;
  }
  const status = document.getElementById("bootstrap-status");
  if (!status) return;
  status.classList.remove("is-hidden");
  status.classList.add("is-error");
  status.removeAttribute("aria-hidden");
  status.textContent = "";

  const title = document.createElement("strong");
  title.textContent = "小手机没有完成启动";
  const message = document.createElement("span");
  message.textContent = `${failureMessage} 请刷新页面重试；如果仍然停在这里，请先打开检查页，再返回小手机。`;
  status.append(title, message);
}

function hydrateIcons() {
  document.querySelectorAll("[data-icon]").forEach((node) => {
    const name = node.dataset.icon;
    if (!icons[name]) return;
    node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
  });
}

function cacheElements() {
  const ids = [
    "home-view",
    "character-list-view",
    "chat-view",
    "sms-view",
    "settings-view",
    "beautify-view",
    "world-books-view",
    "memory-view",
    "favorites-view",
    "self-profile-view",
    "guide-view",
    "status-time",
    "home-date",
    "header-status",
    "character-list-scroll",
    "character-list-back",
    "add-character-from-list",
    "character-list",
    "settings-back",
    "settings-title",
    "settings-menu",
    "settings-lock-section",
    "settings-api-section",
    "settings-floating-api-section",
    "settings-beautify-section",
    "settings-backup-section",
    "settings-guide-section",
    "settings-lock-page",
    "settings-api-page",
    "settings-floating-api-page",
    "settings-backup-page",
    "guide-back",
    "guide-go-settings",
    "world-books-back",
    "self-profile-back",
    "open-self-profile-app",
    "open-sms-app",
    "chat-header-avatar",
    "chat-header-emotion-chip",
    "chat-header-thought-panel",
    "chat-character-name",
    "character-actions-button",
    "character-actions-menu",
    "open-character-editor-page",
    "open-character-history-search-page",
    "open-character-block-page",
    "character-block-menu-status",
    "character-block-page",
    "character-block-back",
    "character-block-avatar",
    "character-block-name",
    "character-block-status",
    "character-block-info-title",
    "character-block-info-copy",
    "confirm-character-block",
    "confirm-character-block-label",
    "chat-connection-warning",
    "chat-open-settings",
    "chat-mode-pages",
    "chat-form",
    "chat-mode-switch",
    "chat-block-notice",
    "chat-input",
    "send-chat",
    "reply-pending-batch",
    "chat-reply-status",
    "chat-reply-label",
    "chat-back",
    "character-modal",
    "character-modal-title",
    "close-character-modal",
    "character-form",
    "character-avatar-preview",
    "avatar-file",
    "clear-avatar",
    "character-name",
    "character-persona",
    "character-world-book",
    "character-self-profile",
    "character-max-messages",
    "character-max-messages-value",
    "character-background-preview",
    "character-chat-background-file",
    "clear-character-background",
    "character-name-error",
    "character-persona-error",
    "cancel-character",
    "save-character",
    "save-character-label",
    "delete-character-button",
    "delete-character-confirm",
    "cancel-delete-character",
    "confirm-delete-character",
    "delete-character-confirm-label",
    "delete-character-confirm-message",
    "delete-character-confirm-error",
    "delete-character-confirm-error-title",
    "delete-character-confirm-error-message",
    "delete-character-confirm-error-next",
    "export-backup",
    "import-backup",
    "backup-file",
    "storage-usage",
    "local-data-status",
    "local-data-status-title",
    "local-data-status-message",
    "local-data-status-next",
    "api-form",
    "api-profile-panel-title",
    "api-profile-select",
    "api-profile-name",
    "api-profile-count",
    "api-profile-feedback",
    "new-api-profile",
    "save-api-profile",
    "delete-api-profile",
    "api-provider",
    "api-url",
    "api-key",
    "model-name",
    "api-url-error",
    "api-key-error",
    "model-name-error",
    "api-storage-feedback",
    "api-storage-feedback-text",
    "clear-api-settings",
    "lock-password-enabled",
    "lock-password-description",
    "lock-password-summary",
    "open-password-change",
    "password-change-form",
    "current-lock-password",
    "new-lock-password",
    "confirm-lock-password",
    "lock-password-form-error",
    "cancel-password-change",
    "save-lock-password",
    "lock-password-status",
    "toggle-key",
    "test-connection",
    "test-result",
    "result-icon",
    "result-kicker",
    "result-title",
    "result-message",
    "result-meta",
    "next-step",
    "next-step-text",
    "toast",
  ];

  ids.forEach((id) => {
    elements[id] = document.getElementById(id);
  });
}

function initializeModelListUI() {
  const modelListUIModule = window.PocketLabModelListUI;
  if (!modelListUIModule || typeof modelListUIModule.create !== "function") {
    throw new Error("模型列表界面组件没有加载。");
  }

  modelListUI = modelListUIModule.create({
    getConfig() {
      return {
        apiProvider: window.PocketLabSettings.normalizeApiProvider(
          elements["api-provider"].value,
        ),
        apiUrl: elements["api-url"].value,
        apiKey: elements["api-key"].value,
      };
    },
    isConnectionBusy: () => state.isTestingConnection,
    setFieldError,
    clearFieldError,
    showToast,
    hydrateIcons,
    onBeforeRequest() {
      const result = apiProfilesUI?.ensureSaved(getApiFormData());
      if (result?.error) {
        setApiStorageFeedback(
          "error",
          describeApiStorageError(result.error, "保存 API 配置"),
        );
        return result.error;
      }
      setApiStorageFeedback(
        "success",
        "API 配置已保存在当前浏览器，正在获取服务商提供的模型列表。",
      );
      return null;
    },
    onRequestSucceeded({ settingsSaveError }) {
      if (!settingsSaveError) {
        setApiStorageFeedback(
          "success",
          "模型列表已获取；当前模型名没有被自动替换，选择后会保存在当前浏览器。",
        );
      }
    },
    onModelInput() {
      saveSettings({
        hideResult: true,
        reason: "edit-model",
        feedbackMessage:
          "模型名已自动保存在当前浏览器。修改后，请重新点击“连接测试”。",
      });
    },
    onModelSelected() {
      saveSettings({
        hideResult: true,
        reason: "edit-model",
        feedbackMessage:
          "所选模型名已保存在当前浏览器。修改配置后，请重新点击“连接测试”。",
      });
    },
    onBusyChange: syncSettingsRequestControls,
  });
  modelListUI.init();
}

function initializeApiProfilesUI() {
  const apiProfilesUIModule = window.PocketLabApiProfilesUI;
  if (
    !apiProfilesUIModule ||
    typeof apiProfilesUIModule.create !== "function"
  ) {
    throw new Error("API 配置档案界面组件没有加载。");
  }

  apiProfilesUI = apiProfilesUIModule.create({
    getFormData: getApiFormData,
    setFormData: setApiFormData,
    showToast,
    formatError: describeApiStorageError,
    onProfileChanged(change) {
      handleApiProfileChanged(change);
    },
  });
  apiProfilesUI.init();
}

function initializeFloatingApiProfilePicker() {
  const pickerModule = window.PocketLabFloatingApiProfilePicker;
  if (!pickerModule || typeof pickerModule.create !== "function") {
    throw new Error("API 配置档案选择器没有加载。");
  }

  floatingApiProfilePicker = pickerModule.create({
    apiProfilesUI,
    showToast,
    formatError: describeApiStorageError,
    onManageApiSettings() {
      showView("settings", { settingsPage: "api" });
    },
  });
  floatingApiProfilePicker.init();
}

function getApiFormData() {
  return {
    profileName: elements["api-profile-name"]?.value || "",
    apiProvider: window.PocketLabSettings.normalizeApiProvider(
      elements["api-provider"]?.value,
    ),
    endpoint: elements["api-url"]?.value || "",
    apiUrl: elements["api-url"]?.value || "",
    modelName: elements["model-name"]?.value || "",
    apiKey: elements["api-key"]?.value || "",
  };
}

function setApiFormData(value = {}) {
  const source = value && typeof value === "object" ? value : {};
  elements["api-profile-name"].value = source.profileName || "新配置";
  elements["api-provider"].value =
    window.PocketLabSettings.normalizeApiProvider(source.apiProvider);
  elements["api-url"].value = source.endpoint || source.apiUrl || "";
  elements["api-key"].value = source.apiKey || "";
  elements["model-name"].value = source.modelName || "";
  ["api-url", "api-key", "model-name"].forEach(clearFieldError);
  resetApiKeyVisibility();
}

function handleApiProfileChanged({
  profile = null,
  reason = "",
  connected = false,
} = {}) {
  const shouldResetModelList = [
    "restore",
    "switch",
    "delete",
    "clear",
    "draft",
  ].includes(reason);
  if (shouldResetModelList) invalidateModelListSession();
  hideConnectionTestResult();

  state.connected = Boolean(connected) && isApiFormComplete();
  updateConnectionUI();

  if (reason === "switch") {
    setApiStorageFeedback(
      "success",
      `已切换到“${profile?.name || "所选配置"}”。后续聊天、短信和朋友圈会使用这套档案，请重新连接测试。`,
    );
  } else if (reason === "manual-save") {
    setApiStorageFeedback(
      "success",
      `配置档案“${profile?.name || "当前配置"}”已保存。修改连接配置后，请重新点击“连接测试”。`,
    );
  } else if (reason === "delete") {
    setApiStorageFeedback(
      profile ? "success" : "",
      profile
        ? `已删除旧档案，当前切换到“${profile.name}”。请重新连接测试。`
        : "全部 API 配置档案已删除，请填写一套新配置。",
    );
  } else if (reason === "clear") {
    setApiStorageFeedback(
      "success",
      "当前浏览器保存的全部 API 配置档案和连接状态已清除。",
    );
  } else if (reason === "draft") {
    setApiStorageFeedback(
      "",
      "新配置尚未保存。填写完成后点击“保存当前修改”，再连接测试即可使用。",
    );
  }
}

function isApiFormComplete() {
  return Boolean(
    elements["api-url"].value.trim() &&
      elements["api-key"].value.trim() &&
      elements["model-name"].value.trim(),
  );
}

function bindEvents() {
  document
    .getElementById("open-chat-app")
    .addEventListener("click", () => showView("characters"));
  elements["open-sms-app"].addEventListener("click", () =>
    showView("sms"),
  );
  document
    .getElementById("open-world-books-app")
    .addEventListener("click", () => showView("world-books"));
  elements["open-self-profile-app"].addEventListener("click", () =>
    showView("self-profile"),
  );
  document
    .getElementById("open-settings-app")
    .addEventListener("click", () => showView("settings", { settingsPage: "menu" }));
  document
    .getElementById("open-memory-app")
    .addEventListener("click", () =>
      showView("memory", { roleId: state.activeCharacterId }),
    );
  document
    .getElementById("open-favorites-app")
    .addEventListener("click", () => showView("favorites"));
  document
    .getElementById("beautify-back")
    .addEventListener("click", () => {
      if (window.PocketLabBeautify?.goBack?.()) return;
      showView("settings", { settingsPage: "menu" });
    });
  elements["character-list-back"].addEventListener("click", () => showView("home"));
  window.addEventListener(
    "pocketlab:request-new-character",
    openNewCharacterEditor,
  );
  window.addEventListener("pocketlab:request-memory", (event) => {
    showView("memory", {
      roleId: String(event?.detail?.roleId || "").trim(),
    });
  });
  elements["character-list"].addEventListener(
    "click",
    handleCharacterListAction,
  );
  elements["settings-back"].addEventListener("click", () => {
    if (state.settingsPage === "menu") {
      showView("home");
      return;
    }
    showSettingsPage("menu");
  });
  elements["settings-lock-section"].addEventListener("click", () =>
    showSettingsPage("lock"),
  );
  elements["settings-api-section"].addEventListener("click", () =>
    showSettingsPage("api"),
  );
  elements["settings-floating-api-section"].addEventListener("click", () =>
    showSettingsPage("floating-api"),
  );
  elements["settings-beautify-section"].addEventListener("click", () =>
    showView("beautify"),
  );
  elements["settings-backup-section"].addEventListener("click", () =>
    showSettingsPage("backup"),
  );
  elements["settings-guide-section"].addEventListener("click", () =>
    showView("guide"),
  );
  elements["guide-back"].addEventListener("click", () =>
    showView("settings", { settingsPage: "menu" }),
  );
  elements["guide-go-settings"].addEventListener("click", () =>
    showView("settings", { settingsPage: "api" }),
  );
  elements["world-books-back"].addEventListener("click", () => showView("home"));
  elements["self-profile-back"].addEventListener("click", () => showView("home"));
  elements["chat-back"].addEventListener("click", () => showView("characters"));
  elements["chat-header-emotion-chip"].addEventListener("click", () => {
    const messageId =
      elements["chat-header-emotion-chip"].dataset.emotionMessageId;
    if (messageId) toggleCharacterThought(messageId);
  });
  elements["chat-open-settings"].addEventListener("click", () =>
    showView("settings", { settingsPage: "api" }),
  );
  elements["character-actions-button"].addEventListener(
    "click",
    toggleCharacterActionsMenu,
  );
  elements["character-actions-button"].addEventListener(
    "keydown",
    handleCharacterActionsButtonKeydown,
  );
  elements["character-actions-menu"].addEventListener(
    "keydown",
    handleCharacterActionsMenuKeydown,
  );
  elements["open-character-editor-page"].addEventListener(
    "click",
    openCharacterEditor,
  );
  elements["open-character-history-search-page"].addEventListener(
    "click",
    openCharacterHistorySearchPage,
  );
  elements["open-character-block-page"].addEventListener(
    "click",
    openCharacterBlockPage,
  );
  elements["character-block-back"].addEventListener(
    "click",
    closeCharacterBlockPage,
  );
  elements["confirm-character-block"].addEventListener(
    "click",
    toggleCharacterBlock,
  );
  elements["close-character-modal"].addEventListener("click", closeCharacterEditor);
  elements["cancel-character"].addEventListener("click", closeCharacterEditor);
  elements["character-modal"].addEventListener("click", (event) => {
    if (
      event.target === elements["character-modal"] &&
      !isDeleteCharacterConfirmOpen()
    ) {
      closeCharacterEditor();
    }
  });
  elements["delete-character-button"].addEventListener(
    "click",
    openDeleteCharacterConfirm,
  );
  elements["cancel-delete-character"].addEventListener(
    "click",
    closeDeleteCharacterConfirm,
  );
  elements["confirm-delete-character"].addEventListener(
    "click",
    deleteEditingCharacter,
  );
  elements["delete-character-confirm"].addEventListener(
    "click",
    (event) => {
      if (event.target === elements["delete-character-confirm"]) {
        closeDeleteCharacterConfirm();
      }
    },
  );
  elements["character-form"].addEventListener("submit", saveCharacter);
  elements["avatar-file"].addEventListener("change", handleAvatarFile);
  elements["clear-avatar"].addEventListener("click", clearAvatarDraft);
  elements["character-chat-background-file"].addEventListener(
    "change",
    handleChatBackgroundFile,
  );
  elements["clear-character-background"].addEventListener(
    "click",
    clearChatBackgroundDraft,
  );
  elements["character-max-messages"].addEventListener(
    "input",
    updateCharacterMaxMessagesPreview,
  );
  elements["export-backup"].addEventListener("click", exportBackup);
  elements["import-backup"].addEventListener("click", () => {
    elements["backup-file"].click();
  });
  elements["backup-file"].addEventListener("change", importBackupFile);
  elements["chat-form"].addEventListener("submit", handleChatSubmit);
  elements["chat-mode-switch"].addEventListener("click", handleChatModeSwitch);
  elements["chat-mode-pages"].addEventListener("click", handleChatMessageAction);
  elements["reply-pending-batch"].addEventListener("click", handleReplyPendingBatch);
  elements["chat-input"].addEventListener("input", () => {
    resizeChatInput();
    updateSendButton();
  });
  elements["chat-input"].addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      elements["chat-form"].requestSubmit();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.querySelectorAll("details.message-menu[open]").forEach((menu) => {
        menu.removeAttribute("open");
      });
      if (state.isDeletingCharacter) return;
      if (window.PocketLabChatHistorySearchApp?.isOpen?.()) {
        window.PocketLabChatHistorySearchApp.close();
        return;
      }
      if (isCharacterActionsMenuOpen()) {
        closeCharacterActionsMenu(true);
        return;
      }
      if (isCharacterBlockPageOpen()) {
        closeCharacterBlockPage();
        return;
      }
      if (isDeleteCharacterConfirmOpen()) {
        closeDeleteCharacterConfirm();
        return;
      }
      if (!elements["character-modal"].classList.contains("is-hidden")) {
        closeCharacterEditor();
      }
    }
  });
  document.addEventListener("click", (event) => {
    document.querySelectorAll("details.message-menu[open]").forEach((menu) => {
      if (!menu.contains(event.target)) menu.removeAttribute("open");
    });
    if (
      isCharacterActionsMenuOpen() &&
      !elements["character-actions-menu"].contains(event.target) &&
      !elements["character-actions-button"].contains(event.target)
    ) {
      closeCharacterActionsMenu();
    }
    const thoughtTarget =
      event.target instanceof Element
        ? event.target.closest(
            "[data-emotion-message-id], [data-thought-message-id]",
          )
        : null;
    if (!thoughtTarget) closeCharacterThoughts();
  });

  elements["toggle-key"].addEventListener("click", toggleKeyVisibility);
  elements["api-form"].addEventListener("submit", handleConnectionTest);
  elements["api-provider"].addEventListener("change", handleApiProviderChange);
  elements["api-url"].addEventListener("input", handleApiSettingsInput);
  elements["api-key"].addEventListener("input", handleApiSettingsInput);
  elements["clear-api-settings"].addEventListener(
    "click",
    handleClearApiSettings,
  );
  elements["lock-password-enabled"].addEventListener("change", handleLockPasswordToggle);
  elements["open-password-change"].addEventListener("click", openPasswordChangeForm);
  elements["cancel-password-change"].addEventListener("click", () => closePasswordChangeForm());
  elements["password-change-form"].addEventListener("submit", handlePasswordChange);
  [
    elements["current-lock-password"],
    elements["new-lock-password"],
    elements["confirm-lock-password"],
  ].forEach((input) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 4);
      clearPasswordFormError();
    });
  });
  elements["character-name"].addEventListener("input", () => {
    clearFieldError("character-name");
    applyAvatar(
      elements["character-avatar-preview"],
      elements["character-name"].value ||
        state.character?.name ||
        "新角色",
      state.avatarDraftUrl,
    );
  });
  elements["character-persona"].addEventListener("input", () => clearFieldError("character-persona"));
  window.addEventListener("pocketlab:world-books-changed", handleWorldBooksChanged);
  window.addEventListener(
    "pocketlab:group-chats-changed",
    handleGroupChatsChanged,
  );
  window.addEventListener("pocketlab:toast", (event) => {
    const message = String(event?.detail?.message || "").trim();
    if (message) showToast(message);
  });
  window.addEventListener(
    "pocketlab:self-profiles-changed",
    handleSelfProfilesChanged,
  );

}

function showView(viewName, options = {}) {
  if (viewName !== "settings") modelListUI?.close?.();
  if (viewName === "chat" && !state.activeCharacterId) {
    showToast("还没有可聊天的角色，请先创建角色。");
    viewName = "characters";
  }
  if (viewName !== "chat") {
    window.PocketLabChatMessageActions?.close?.({
      restoreFocus: false,
      force: true,
    });
    closeCharacterActionsMenu();
    closeCharacterBlockPage(false);
    window.PocketLabChatHistorySearchApp?.close?.({
      shouldFocus: false,
    });
  }
  const previousView = state.activeView;
  if (
    viewName !== "home" &&
    window.PocketLabHomeScreenApp &&
    window.PocketLabHomeScreenApp.isEditing()
  ) {
    window.PocketLabHomeScreenApp.exitEditMode();
  }
  window.PocketLabAppTransition?.cancel();
  state.activeView = viewName;
  const views = {
    home: elements["home-view"],
    characters: elements["character-list-view"],
    chat: elements["chat-view"],
    sms: elements["sms-view"],
    settings: elements["settings-view"],
    beautify: elements["beautify-view"],
    "world-books": elements["world-books-view"],
    memory: elements["memory-view"],
    favorites: elements["favorites-view"],
    "self-profile": elements["self-profile-view"],
    guide: elements["guide-view"],
  };
  window.PocketLabSmsApp?.setActive?.(viewName === "sms");

  Object.entries(views).forEach(([name, view]) => {
    view.classList.toggle("is-active", name === viewName);
    view.setAttribute("aria-hidden", String(name !== viewName));
  });

  if (!options.initial) {
    const scrollArea = views[viewName].querySelector(
      ".character-list-scroll, .settings-scroll, .guide-scroll, .chat-mode-page:not([hidden]) .chat-scroll, .sms-scroll, .beautify-scroll, .world-book-scroll, .memory-scroll, .favorites-scroll, .self-profile-scroll",
    );
    if (scrollArea) scrollArea.scrollTop = 0;
  }

  if (viewName === "settings") {
    showSettingsPage(options.settingsPage || "menu", {
      preserveScroll: Boolean(options.initial),
    });
  }

  if (viewName === "characters") {
    window.PocketLabConversationTabs?.setActiveTab?.("chat", {
      emit: false,
    });
    renderCharacterList();
  }

  if (
    viewName === "home" &&
    window.PocketLabHomeScreenApp &&
    !options.initial
  ) {
    window.PocketLabHomeScreenApp.refresh({ silent: true });
    window.PocketLabAppIconSettings?.applyAll?.();
  }

  if (viewName === "beautify" && window.PocketLabBeautify) {
    window.PocketLabBeautify.refresh();
    window.PocketLabChatFontLibrary?.refresh?.();
    window.PocketLabAppIconSettings?.applyAll?.();
  }

  if (viewName === "world-books" && window.PocketLabWorldBookApp) {
    window.PocketLabWorldBookApp.refresh({ silent: true });
  }

  if (viewName === "memory" && window.PocketLabMemoryApp) {
    window.PocketLabMemoryApp.open({
      roleId: options.roleId,
    });
  }

  if (viewName === "favorites" && window.PocketLabFavoritesApp) {
    window.PocketLabFavoritesApp.open();
  }

  if (viewName === "self-profile" && window.PocketLabSelfProfileApp) {
    window.PocketLabSelfProfileApp.refresh({ silent: true });
  }

  if (viewName === "sms" && window.PocketLabSmsApp) {
    window.PocketLabSmsApp.refresh({ silent: true });
  }

  if (viewName === "chat") {
    updateChatConnectionUI();
    renderChat();
    window.setTimeout(() => elements["chat-input"].focus(), 180);
  }

  if (!options.initial && previousView === "home" && viewName !== "home") {
    window.PocketLabAppTransition?.play(views[viewName]);
  }
}

function showSettingsPage(pageName, options = {}) {
  const resolvedPage = Object.prototype.hasOwnProperty.call(
    settingsPageTitles,
    pageName,
  )
    ? pageName
    : "menu";
  const isMenu = resolvedPage === "menu";
  state.settingsPage = resolvedPage;
  if (resolvedPage !== "api") modelListUI?.close?.();

  elements["settings-title"].textContent = settingsPageTitles[resolvedPage];
  elements["settings-menu"]
    .querySelectorAll(".settings-section")
    .forEach((section) => {
      section.hidden = !isMenu;
      section.setAttribute("aria-hidden", String(!isMenu));
    });

  ["lock", "api", "floating-api", "backup"].forEach((name) => {
    const page = elements[`settings-${name}-page`];
    const isCurrent = resolvedPage === name;
    page.classList.toggle("is-hidden", !isCurrent);
    page.setAttribute("aria-hidden", String(!isCurrent));
  });

  const backLabel = isMenu ? "返回主屏幕" : "返回设置";
  elements["settings-back"].setAttribute("aria-label", backLabel);
  elements["settings-back"].title = backLabel;

  if (!options.preserveScroll) {
    const scrollArea = elements["settings-view"].querySelector(".settings-scroll");
    if (scrollArea) scrollArea.scrollTop = 0;
  }
}

function handleWorldBooksChanged(event) {
  if (Array.isArray(event?.detail?.worldBooks)) {
    state.worldBooks = event.detail.worldBooks;
  }

  const modal = elements["character-modal"];
  if (modal && !modal.classList.contains("is-hidden")) {
    populateCharacterWorldBookOptions(elements["character-world-book"].value);
  }
}

function handleGroupChatsChanged(event) {
  if (Array.isArray(event?.detail?.groupChats)) {
    state.groupChats = event.detail.groupChats;
  }
  if (state.activeView === "characters") {
    renderCharacterList();
  }
}

function populateCharacterWorldBookOptions(selectedId = "") {
  const select = elements["character-world-book"];
  if (!select) return;

  const unboundOption = document.createElement("option");
  unboundOption.value = "";
  unboundOption.textContent = "不绑定世界书";
  const options = state.worldBooks.map((worldBook) => {
    const option = document.createElement("option");
    option.value = worldBook.id;
    option.textContent = `${worldBook.name} · ${worldBook.category}`;
    return option;
  });

  const normalizedSelectedId = String(selectedId || "").trim();
  if (
    normalizedSelectedId &&
    !state.worldBooks.some((worldBook) => worldBook.id === normalizedSelectedId)
  ) {
    const missingOption = document.createElement("option");
    missingOption.value = normalizedSelectedId;
    missingOption.textContent = "原绑定世界书已不存在，请重新选择";
    missingOption.disabled = true;
    options.push(missingOption);
  }

  select.replaceChildren(unboundOption, ...options);
  select.value = normalizedSelectedId;
}

function handleSelfProfilesChanged() {
  const modal = elements["character-modal"];
  if (!modal || modal.classList.contains("is-hidden")) return;
  populateCharacterSelfProfileOptions(elements["character-self-profile"].value);
}

function populateCharacterSelfProfileOptions(selectedId = "") {
  const select = elements["character-self-profile"];
  if (!select) return;

  const profiles =
    window.PocketLabSelfProfileApp?.getProfiles?.() || [];
  const activeProfile =
    window.PocketLabSelfProfileApp?.getActiveProfile?.();
  const followOption = document.createElement("option");
  followOption.value = "";
  followOption.textContent = profiles.length
    ? "跟随“我”App 当前人设"
    : "跟随“我”App 当前人设（暂无资料）";

  const options = profiles.map((profile) => {
    const option = document.createElement("option");
    option.value = profile.id;
    option.textContent =
      profile.id === activeProfile?.id
        ? `${profile.name}（当前）`
        : profile.name;
    return option;
  });
  const normalizedSelectedId = characterProfile.normalizeStableId(selectedId);
  if (
    normalizedSelectedId &&
    !profiles.some((profile) => profile.id === normalizedSelectedId)
  ) {
    const missingOption = document.createElement("option");
    missingOption.value = normalizedSelectedId;
    missingOption.textContent = "原人设已不存在，将跟随当前人设";
    missingOption.disabled = true;
    options.push(missingOption);
  }

  select.replaceChildren(followOption, ...options);
  select.value = normalizedSelectedId;
}

function updateClock() {
  const now = new Date();
  elements["status-time"].textContent = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  elements["home-date"].textContent = new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
  }).format(now);
}

async function restoreSettings() {
  apiProfilesUI.applyActiveProfile({
    reason: "restore",
    quiet: true,
  });
  const settings = window.PocketLabSettings.readApiSettings();
  modelListUI?.reset?.();
  state.connected =
    settings.connected && isApiFormComplete();
  let storageError = settings.storageError;
  if (!state.connected && settings.connected) {
    storageError =
      window.PocketLabSettings.setConnected(false) || storageError;
  }
  updateConnectionUI();

  if (storageError) {
    setApiStorageFeedback(
      "error",
      describeApiStorageError(storageError, "读取已保存的 API 配置"),
    );
  } else if (state.connected) {
    setApiStorageFeedback(
      "success",
      `已恢复配置档案“${settings.profileName || "当前配置"}”和连接状态。`,
    );
  } else if (
    settings.apiUrl ||
    settings.modelName ||
    settings.apiKey
  ) {
    setApiStorageFeedback(
      "success",
      `已恢复配置档案“${settings.profileName || "当前配置"}”；配置有变化时请重新连接测试。`,
    );
  } else {
    setApiStorageFeedback(
      "",
      "还没有保存 API 配置。填写后可新建一套档案，并在需要时快速切换。",
    );
  }
}

function restoreLockPasswordSettings() {
  const store = window.PocketLabLockPassword;
  if (!store) {
    elements["lock-password-enabled"].disabled = true;
    elements["open-password-change"].disabled = true;
    elements["lock-password-summary"].textContent = "密码组件未加载。";
    setLockPasswordStatus(
      "锁屏密码设置无法读取。下一步：刷新页面；仍然失败时请检查浏览器是否拦截了项目脚本。",
      "error",
    );
    return;
  }

  try {
    updateLockPasswordUi(store.isEnabled(), store.hasCustomPassword());
    setLockPasswordStatus("");
  } catch (error) {
    elements["lock-password-enabled"].disabled = true;
    elements["open-password-change"].disabled = true;
    setLockPasswordStatus(
      describeLockPasswordError(error, "读取锁屏密码设置"),
      "error",
    );
  }
}

function updateLockPasswordUi(enabled, hasCustomPassword) {
  elements["lock-password-enabled"].checked = enabled;
  elements["lock-password-description"].textContent = enabled
    ? "开启后，向上滑动需要输入四位密码才能进入主屏幕。"
    : "已关闭密码验证，向上滑动后直接进入主屏幕。";

  if (enabled) {
    elements["lock-password-summary"].textContent = hasCustomPassword
      ? "已开启，当前使用自定义四位密码。"
      : "已开启，当前使用初始密码 1234。";
    return;
  }

  elements["lock-password-summary"].textContent = hasCustomPassword
    ? "已关闭；重新开启后继续使用原来的四位密码。"
    : "已关闭；重新开启后使用初始密码 1234。";
}

function handleLockPasswordToggle() {
  const store = window.PocketLabLockPassword;
  const toggle = elements["lock-password-enabled"];
  if (!store || toggle.disabled) return;

  const nextEnabled = toggle.checked;
  const saveError = store.setEnabled(nextEnabled);
  if (saveError) {
    toggle.checked = !nextEnabled;
    setLockPasswordStatus(
      describeLockPasswordError(saveError, "保存锁屏密码开关"),
      "error",
    );
    return;
  }

  updateLockPasswordUi(nextEnabled, store.hasCustomPassword());
  setLockPasswordStatus(
    nextEnabled
      ? "锁屏密码已开启。下次解锁需要输入四位密码。"
      : "锁屏密码已关闭。下次向上滑动会直接进入主屏幕。",
    "success",
  );
  closePasswordChangeForm(false);
}

function openPasswordChangeForm() {
  const form = elements["password-change-form"];
  if (!form || !form.classList.contains("is-hidden") || state.isChangingLockPassword) return;

  form.classList.remove("is-hidden");
  elements["open-password-change"].setAttribute("aria-expanded", "true");
  clearPasswordFormError();
  elements["lock-password-status"].textContent = "";
  elements["lock-password-status"].className = "lock-password-status";
  window.setTimeout(() => elements["current-lock-password"].focus(), 0);
}

function closePasswordChangeForm(shouldFocus = true) {
  const form = elements["password-change-form"];
  if (!form || state.isChangingLockPassword) return;

  form.classList.add("is-hidden");
  elements["open-password-change"].setAttribute("aria-expanded", "false");
  [
    elements["current-lock-password"],
    elements["new-lock-password"],
    elements["confirm-lock-password"],
  ].forEach((input) => {
    input.value = "";
  });
  clearPasswordFormError();
  if (shouldFocus) elements["open-password-change"].focus();
}

function clearPasswordFormError() {
  [
    elements["current-lock-password"],
    elements["new-lock-password"],
    elements["confirm-lock-password"],
  ].forEach((input) => {
    const field = input.closest(".field");
    if (field) field.classList.remove("has-error");
  });
  elements["lock-password-form-error"].textContent = "";
}

function showPasswordFormError(message, input) {
  clearPasswordFormError();
  elements["lock-password-form-error"].textContent = message;
  if (input) {
    const field = input.closest(".field");
    if (field) field.classList.add("has-error");
    input.focus();
  }
}

function setPasswordChangeBusy(isBusy) {
  state.isChangingLockPassword = isBusy;
  const form = elements["password-change-form"];
  const saveButton = elements["save-lock-password"];
  form.setAttribute("aria-busy", String(isBusy));
  form.querySelectorAll("input, button").forEach((control) => {
    control.disabled = isBusy;
  });
  saveButton.classList.toggle("is-loading", isBusy);
}

function describeLockPasswordError(error, action) {
  const detail =
    error && typeof error.message === "string" && error.message.trim()
      ? ` 浏览器返回：${error.message.trim().slice(0, 180)}`
      : "";
  return `${action}失败，可能是站点存储权限被限制或浏览器空间不足。${detail} 下一步：允许此网站保存本地数据，退出无痕模式并刷新后重试。`;
}

function setLockPasswordStatus(message, kind = "") {
  const status = elements["lock-password-status"];
  if (!status) return;
  status.textContent = message;
  status.className = "lock-password-status";
  if (kind) status.classList.add(`is-${kind}`);
}

async function handlePasswordChange(event) {
  event.preventDefault();
  if (state.isChangingLockPassword) return;

  const store = window.PocketLabLockPassword;
  const currentInput = elements["current-lock-password"];
  const newInput = elements["new-lock-password"];
  const confirmInput = elements["confirm-lock-password"];
  const currentPassword = currentInput.value;
  const newPassword = newInput.value;
  const confirmPassword = confirmInput.value;

  clearPasswordFormError();
  if (!store) {
    showPasswordFormError("密码组件未加载，请刷新页面后再试。");
    return;
  }
  if (!/^\d{4}$/.test(currentPassword)) {
    showPasswordFormError("请输入当前的四位数字密码。", currentInput);
    return;
  }
  if (!/^\d{4}$/.test(newPassword)) {
    showPasswordFormError("新密码必须是四位数字。", newInput);
    return;
  }
  if (newPassword !== confirmPassword) {
    showPasswordFormError("两次输入的新密码不一致，请重新确认。", confirmInput);
    return;
  }

  let focusAfterSave = currentInput;
  let closeFormAfterSave = false;
  setPasswordChangeBusy(true);
  try {
    let currentIsValid = false;
    try {
      currentIsValid = await store.verifyPassword(currentPassword);
    } catch (error) {
      showPasswordFormError(
        describeLockPasswordError(error, "验证当前密码"),
        currentInput,
      );
      return;
    }

    if (!currentIsValid) {
      showPasswordFormError("当前密码不正确，请重新输入。", currentInput);
      return;
    }

    let saveError = null;
    try {
      saveError = await store.setPassword(newPassword);
    } catch (error) {
      saveError = error;
    }
    if (saveError) {
      focusAfterSave = newInput;
      showPasswordFormError(
        describeLockPasswordError(saveError, "保存新密码"),
        newInput,
      );
      return;
    }

    updateLockPasswordUi(store.isEnabled(), true);
    setLockPasswordStatus(
      "新密码已保存。下次解锁请使用新的四位数字密码。",
      "success",
    );
    showToast("锁屏密码已更新。");
    focusAfterSave = null;
    closeFormAfterSave = true;
  } finally {
    setPasswordChangeBusy(false);
    if (closeFormAfterSave) {
      closePasswordChangeForm(false);
    }
    if (
      focusAfterSave &&
      !elements["password-change-form"].classList.contains("is-hidden")
    ) {
      focusAfterSave.focus();
    }
  }
}

function saveSettings(options = {}) {
  const feedbackMessage =
    typeof options.feedbackMessage === "string"
      ? options.feedbackMessage
      : "API 配置已保存在当前浏览器，刷新页面后仍会保留。";
  const result = apiProfilesUI.save(getApiFormData(), {
    createIfDraft: Boolean(options.createIfDraft),
    applyForm: false,
    notify: true,
    announce: false,
    reason: options.reason || "autosave",
  });
  const error = result?.error || null;

  state.connected = false;
  updateConnectionUI();
  if (options.hideResult) {
    hideConnectionTestResult();
  }

  if (error) {
    setApiStorageFeedback(
      "error",
      describeApiStorageError(error, "保存 API 配置"),
    );
    return error;
  }

  if (result?.skipped) {
    setApiStorageFeedback(
      "",
      "新配置尚未保存。填写完成后点击“保存当前修改”，或直接点击“连接测试”。",
    );
    return null;
  }

  setApiStorageFeedback("success", feedbackMessage);
  return null;
}

function handleApiProviderChange() {
  invalidateModelListSession();
  saveSettings({
    hideResult: true,
    reason: "edit-provider",
    feedbackMessage:
      "接口架构已保存。请确认服务商文档对应的接口地址和模型名，然后重新点击“连接测试”。",
  });
}

function handleApiSettingsInput(event) {
  clearFieldError(event.currentTarget.id);
  invalidateModelListSession();
  saveSettings({
    hideResult: true,
    reason: "edit-connection",
    feedbackMessage:
      "配置已自动保存在当前浏览器。修改配置后，请重新点击“连接测试”。",
  });
}

function invalidateModelListSession() {
  modelListUI?.reset?.();
}

function syncSettingsRequestControls() {
  modelListUI?.syncControls?.();
  const connectionBusy = state.isTestingConnection;
  const anyBusy = connectionBusy || Boolean(modelListUI?.isBusy?.());
  apiProfilesUI?.setBusy(anyBusy);

  [elements["test-connection"], elements["clear-api-settings"]].forEach(
    (control) => {
      if (control) control.disabled = anyBusy;
    },
  );
  [
    elements["api-provider"],
    elements["api-url"],
    elements["api-key"],
    elements["toggle-key"],
  ].forEach((control) => {
    if (control) control.disabled = anyBusy;
  });
}

function handleClearApiSettings() {
  if (state.isTestingConnection || modelListUI?.isBusy?.()) {
    return;
  }
  const result = apiProfilesUI.clearAllProfiles();
  if (result?.canceled) return;
  if (result?.error) {
    setApiStorageFeedback(
      "error",
      describeApiStorageError(result.error, "清除已保存的 API 配置档案"),
    );
    showToast("API 配置没有清除，请查看设置页提示。");
    return;
  }

  modelListUI?.reset?.();
  resetApiKeyVisibility();
  ["api-url", "api-key", "model-name"].forEach(clearFieldError);
  state.connected = false;
  updateConnectionUI();
  hideConnectionTestResult();
  setApiStorageFeedback(
    "success",
    "当前浏览器保存的全部 API 配置档案和连接状态已清除。",
  );
  elements["api-profile-name"].focus();
}

function setApiStorageFeedback(kind, message) {
  const feedback = elements["api-storage-feedback"];
  if (!feedback || !elements["api-storage-feedback-text"]) return;
  feedback.className = "api-storage-feedback";
  if (kind) feedback.classList.add(`is-${kind}`);
  elements["api-storage-feedback-text"].textContent = message;
}

function describeApiStorageError(error, action) {
  const errorName = String(error && error.name ? error.name : "").trim();
  let reason = "浏览器拒绝了本地存储读写";
  if (/QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED/i.test(errorName)) {
    reason = "浏览器本地存储空间不足";
  } else if (/SecurityError|NotAllowedError/i.test(errorName)) {
    reason = "浏览器禁止了当前网址使用本地存储";
  }
  const errorLabel = errorName ? `（${errorName}）` : "";
  return `${action}失败：${reason}${errorLabel}。下一步：允许此网站保存本地数据，退出无痕或受限浏览模式，并确认浏览器存储空间充足后重试。`;
}

function hideConnectionTestResult() {
  if (!elements["test-result"]) return;
  elements["test-result"].className = "test-result is-hidden";
  elements["result-meta"].innerHTML = "";
  elements["next-step"].classList.add("is-hidden");
}

async function restoreChat() {
  let migrationError = null;
  let cleanupError = null;
  let migrationSucceeded = false;
  let migrationResult = null;
  let legacyPresent = false;

  try {
    setLocalDataStatus(
      "working",
      "正在检查本机数据",
      "正在打开 IndexedDB，并检查旧版角色与聊天记录。",
      "请不要关闭页面。",
    );
    await window.PocketLabStorage.open();

    const legacyCharacterText = window.PocketLabSettings.readLegacyValue(
      window.PocketLabSettings.legacyKeys.character,
    );
    const legacyMessagesText = window.PocketLabSettings.readLegacyValue(
      window.PocketLabSettings.legacyKeys.messages,
    );
    legacyPresent = Boolean(legacyCharacterText || legacyMessagesText);
    let legacyCharacter = null;
    let legacyMessages = [];
    let avatarBlob = null;

    try {
      if (legacyCharacterText) {
        legacyCharacter = normalizeLegacyCharacter(JSON.parse(legacyCharacterText));
        if (legacyCharacter.avatar) {
          avatarBlob = window.PocketLabMedia.dataUrlToBlob(legacyCharacter.avatar);
        }
      }
      if (legacyMessagesText) {
        const parsedMessages = JSON.parse(legacyMessagesText);
        if (!Array.isArray(parsedMessages)) {
          throw new Error("旧版聊天记录不是列表格式。");
        }
        legacyMessages = parsedMessages.map((message, index) =>
          normalizeStoredMessage(message, {
            strict: true,
            label: `旧版聊天记录第 ${index + 1} 条`,
          }),
        );
      }
    } catch (error) {
      throw new Error(`旧版本机数据无法完整读取：${error.message}`);
    }

    if (legacyPresent) {
      migrationResult = await window.PocketLabStorage.migrateLegacyData({
        character: legacyCharacter
          ? { name: legacyCharacter.name, persona: legacyCharacter.persona }
          : null,
        messages: legacyMessages,
        avatarBlob,
      });
      migrationSucceeded = true;
    }
  } catch (error) {
    migrationError = error;
  }

  try {
    await loadChatFromDatabase();
  } catch (error) {
    if (!migrationError) migrationError = error;
    releaseCharacterAvatar();
    state.activeCharacterId = "";
    state.character = createEmptyCharacter();
    state.messages = [];
  }

  if (migrationError) {
    reportStorageError(
      migrationError,
      legacyPresent ? "迁移旧版本机数据" : "读取本机数据",
      "migration",
    );
    if (legacyPresent) {
      elements["local-data-status-message"].textContent +=
        " 旧版记录尚未删除；在问题解决前请勿清理浏览器站点数据。";
    }
    return;
  }

  if (migrationSucceeded && legacyPresent) {
    const removeCharacterError = window.PocketLabSettings.removeLegacyValue(
      window.PocketLabSettings.legacyKeys.character,
    );
    const removeMessagesError = window.PocketLabSettings.removeLegacyValue(
      window.PocketLabSettings.legacyKeys.messages,
    );
    if (removeCharacterError || removeMessagesError) {
      cleanupError =
        removeCharacterError ||
        removeMessagesError ||
        new Error("旧版记录清理失败。");
    }
  }

  if (cleanupError) {
    reportStorageError(cleanupError, "清理旧版本机数据", "migration");
    elements["local-data-status-message"].textContent +=
      " IndexedDB 中的新数据已经验证；未清理成功的旧版记录仍会保留。";
    return;
  }

  if (migrationSucceeded && legacyPresent) {
    const parts = [];
    if (migrationResult.characterMigrated) parts.push("角色");
    if (migrationResult.avatarMigrated) parts.push("头像");
    if (migrationResult.messagesMigrated) {
      parts.push(`${migrationResult.messagesMigrated} 条聊天记录`);
    }
    setLocalDataStatus(
      "success",
      "旧数据已迁移",
      parts.length ? `已验证并迁移：${parts.join("、")}。` : "旧数据已确认存在，无需重复写入。",
      "旧版记录只在读回验证成功后清理。",
    );
    showToast("旧版角色和聊天数据已迁移到 IndexedDB。");
    return;
  }

  setLocalDataStatus(
    "success",
    "本机数据已准备",
    "角色、聊天、记忆和 App 存档使用 IndexedDB；图片以 Blob 保存。",
    "可在需要时导出包含文字和图片的备份。",
  );
}

async function loadChatFromDatabase() {
  let savedCharacters = await window.PocketLabStorage.listCharacters();
  const [worldBooks, characterListInitialized] = await Promise.all([
    window.PocketLabStorage.listWorldBooks(),
    window.PocketLabStorage.getMeta(
      window.PocketLabStorage.characterListInitializedMetaKey,
    ),
  ]);
  if (
    !savedCharacters.length &&
    characterListInitialized !== true
  ) {
    const defaultRecord = await window.PocketLabStorage.saveCharacter(
      createDefaultCharacter(),
    );
    await window.PocketLabStorage.setMeta(
      window.PocketLabStorage.characterListInitializedMetaKey,
      true,
    );
    savedCharacters = [defaultRecord];
  } else if (
    savedCharacters.length &&
    characterListInitialized !== true
  ) {
    await window.PocketLabStorage.setMeta(
      window.PocketLabStorage.characterListInitializedMetaKey,
      true,
    );
  }

  const characters = await Promise.all(savedCharacters.map(hydrateCharacter));
  if (!characters.length) {
    releaseCharacterMedia();
    state.characters = [];
    state.worldBooks = worldBooks;
    state.activeCharacterId = "";
    state.character = createEmptyCharacter();
    state.messages = [];
    window.PocketLabSettings.saveActiveCharacterId("");
    applyCharacterChatBackground();
    return;
  }
  const storedActiveId = window.PocketLabSettings.readActiveCharacterId();
  const nextActiveCharacter =
    characters.find((character) => character.id === storedActiveId) ||
    characters.find(
      (character) =>
        character.id === window.PocketLabStorage.primaryCharacterId,
    ) ||
    characters[0];
  const savedMessages = await window.PocketLabStorage.getMessages(
    nextActiveCharacter.id,
  );

  releaseCharacterMedia();
  state.characters = characters;
  state.worldBooks = worldBooks;
  state.activeCharacterId = nextActiveCharacter.id;
  state.character = nextActiveCharacter;
  state.messages = (Array.isArray(savedMessages) ? savedMessages : [])
    .map((message, index) =>
      normalizeStoredMessage(message, {
        strict: true,
        requireId: true,
        characterId: nextActiveCharacter.id,
        label: `本机聊天记录第 ${index + 1} 条`,
      }),
    )
    .slice(-300);
  ensureMessageTurns();
  window.PocketLabSettings.saveActiveCharacterId(nextActiveCharacter.id);
  applyCharacterChatBackground();
}

async function hydrateCharacter(record) {
  const character = normalizeCharacter(record);
  let avatarUrl = "";
  let chatBackgroundUrl = "";

  try {
    if (character.avatarId) {
      const avatarBlob = await window.PocketLabStorage.getImageBlob(
        character.avatarId,
      );
      if (!(avatarBlob instanceof Blob) || !avatarBlob.size) {
        throw new Error(
          `角色头像 ${character.avatarId} 在 IndexedDB 中不存在或图片内容为空。`,
        );
      }
      avatarUrl = window.PocketLabMedia.createObjectUrl(avatarBlob);
      if (!avatarUrl) {
        throw new Error("角色头像已经保存，但浏览器无法生成本地预览。");
      }
    }

    if (character.chatBackgroundImageId) {
      const backgroundBlob = await window.PocketLabStorage.getImageBlob(
        character.chatBackgroundImageId,
      );
      if (!(backgroundBlob instanceof Blob) || !backgroundBlob.size) {
        throw new Error(
          `角色聊天背景 ${character.chatBackgroundImageId} 在 IndexedDB 中不存在或图片内容为空。`,
        );
      }
      chatBackgroundUrl =
        window.PocketLabMedia.createObjectUrl(backgroundBlob);
      if (!chatBackgroundUrl) {
        throw new Error("角色聊天背景已经保存，但浏览器无法生成本地预览。");
      }
    }

    return {
      ...character,
      avatarUrl,
      chatBackgroundUrl,
    };
  } catch (error) {
    window.PocketLabMedia.revokeObjectUrl(avatarUrl);
    window.PocketLabMedia.revokeObjectUrl(chatBackgroundUrl);
    throw error;
  }
}

function createDefaultCharacter() {
  return normalizeCharacter({
    ...defaultCharacter,
    id: window.PocketLabStorage.primaryCharacterId,
  });
}

function createEmptyCharacter() {
  return { ...emptyCharacter };
}

function releaseCharacterMedia() {
  const releasedUrls = new Set();
  [...state.characters, state.character].filter(Boolean).forEach((character) => {
    [
      character.avatarUrl,
      character.chatBackgroundUrl,
    ].forEach((url) => {
      if (!url || releasedUrls.has(url)) return;
      releasedUrls.add(url);
      window.PocketLabMedia.revokeObjectUrl(url);
    });
  });
}

function releaseCharacterAvatar() {
  releaseCharacterMedia();
}

function normalizeLegacyCharacter(value) {
  const source = value && typeof value === "object" ? value : {};
  const name =
    typeof source.name === "string" && source.name.trim()
      ? source.name.trim().slice(0, 24)
      : defaultCharacter.name;
  const persona =
    typeof source.persona === "string" && source.persona.trim()
      ? source.persona.trim()
      : defaultCharacter.persona;
  const avatar =
    typeof source.avatar === "string" && source.avatar.trim()
      ? source.avatar.trim()
      : "";

  if (avatar && !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(avatar)) {
    throw new Error("旧版头像不是受支持的 Base64 图片。");
  }

  return { name, persona, avatar };
}

function normalizeCharacter(value) {
  return {
    ...characterProfile.normalizeCharacter(value),
    avatarUrl: "",
    chatBackgroundUrl: "",
  };
}

function normalizeStoredMessage(value, options = {}) {
  const label = options.label || "聊天记录";
  const invalid = (reason) => {
    if (options.strict) throw new Error(`${label}${reason}`);
    return null;
  };

  if (!value || typeof value !== "object") {
    return invalid("格式不正确。");
  }
  if (value.role !== "user" && value.role !== "assistant") {
    return invalid("的角色无效。");
  }
  const storedContent =
    typeof value.content === "string" ? value.content.trim() : "";
  const storedSpeech =
    value.role === "assistant" && typeof value.speech === "string"
      ? value.speech.trim()
      : "";
  const resolvedContent =
    storedContent || (value.role === "assistant" ? storedSpeech : "");
  if (!resolvedContent) {
    return invalid("的内容为空或格式不正确。");
  }

  const storedId =
    typeof value.id === "string" && value.id.trim() ? value.id.trim() : "";
  if (!storedId && options.requireId) {
    return invalid("缺少稳定编号。");
  }
  if (storedId.length > 200) {
    return invalid("的编号过长。");
  }
  const id = storedId || createId();
  const pendingReply = value.role === "user" && value.pendingReply === true;
  const storedBatchId =
    typeof value.batchId === "string" && value.batchId.trim()
      ? value.batchId.trim().slice(0, 120)
      : "";
  const storedBatchIndex = Number(value.batchIndex);
  const storedTurnId =
    typeof value.turnId === "string" && value.turnId.trim()
      ? value.turnId.trim().slice(0, 160)
      : "";
  const retracted = value.retracted === true;
  const storedMaxConsecutiveMessages = Number(value.maxConsecutiveMessages);
  const hasConsecutiveSnapshot =
    value.role === "assistant" &&
    Number.isInteger(storedMaxConsecutiveMessages) &&
    storedMaxConsecutiveMessages >= characterProfile.MIN_CONSECUTIVE_MESSAGES &&
    storedMaxConsecutiveMessages <= characterProfile.MAX_CONSECUTIVE_MESSAGES;
  const storedReplyLines = Array.isArray(value.replyLines)
    ? characterProfile.normalizeReplyLines(value.replyLines)
    : [];
  const message = {
    id,
    characterId: characterProfile.normalizeMessageCharacterId(
      value.characterId,
      options.characterId || state.activeCharacterId,
    ),
    role: value.role,
    content: resolvedContent,
    createdAt: Number.isFinite(Number(value.createdAt)) ? Number(value.createdAt) : Date.now(),
    failed: value.role === "user" && value.failed === true,
    pendingReply,
    batchId:
      value.role === "user"
        ? storedBatchId || (pendingReply ? `batch-${id}` : "")
        : "",
    batchIndex:
      value.role === "user" && Number.isInteger(storedBatchIndex) && storedBatchIndex > 0
        ? storedBatchIndex
        : 0,
    turnId: storedTurnId,
    retracted,
    retractedMode:
      retracted && value.retractedMode === "reply"
        ? "reply"
        : retracted
          ? "turn"
          : "",
    chatMode: getChatMode(value.chatMode),
  };

  if (hasConsecutiveSnapshot) {
    message.maxConsecutiveMessages = storedMaxConsecutiveMessages;
  }
  if (value.role === "assistant") {
    message.speech = storedSpeech || resolvedContent;
    message.emotion =
      typeof value.emotion === "string"
        ? value.emotion.trim().slice(0, 24)
        : "";
    message.thought =
      typeof value.thought === "string"
        ? value.thought.trim().slice(0, 12000)
        : "";
  }
  if (value.role === "assistant" && storedReplyLines.length) {
    message.replyLines = hasConsecutiveSnapshot
      ? characterProfile.limitReplyLines(
          storedReplyLines,
          storedMaxConsecutiveMessages,
        )
      : storedReplyLines;
  }

  if (message.failed && value.error && typeof value.error === "object") {
    message.error = {
      title: String(value.error.title || "回复失败").slice(0, 160),
      message: String(value.error.message || "服务商没有返回可用的回复。").slice(0, 1200),
      nextStep: String(value.error.nextStep || "检查 API 设置后再重试。").slice(0, 1200),
      status: Number(value.error.status) || 0,
    };
  }

  return message;
}

function ensureMessageTurns() {
  if (!chatTurnModel) {
    throw new Error("聊天轮次模块没有加载。");
  }
  chatTurnModel.normalizeMessageTurns(state.messages);
}

function getTurnId(message) {
  return (message && message.turnId) || "";
}

function getTurnMessages(turnId) {
  return state.messages.filter((message) => getTurnId(message) === turnId);
}

function getLatestTurnId() {
  for (let index = state.messages.length - 1; index >= 0; index -= 1) {
    const turnId = getTurnId(state.messages[index]);
    if (turnId) return turnId;
  }
  return "";
}

function getRetractionState(turnId) {
  const turnMessages = getTurnMessages(turnId);
  const retractedMessages = turnMessages.filter((message) => message.retracted);
  if (!retractedMessages.length) return null;

  return {
    mode: retractedMessages.some((message) => message.retractedMode === "turn")
      ? "turn"
      : "reply",
    messages: retractedMessages,
  };
}

function isLatestTurn(turnId) {
  return Boolean(turnId) && turnId === getLatestTurnId();
}

function persistMessageSnapshot(characterId, messages) {
  if (!characterId) return Promise.resolve(false);
  const snapshot = (Array.isArray(messages) ? messages : []).slice(-300).map((message) => ({
    ...message,
    characterId,
    ...(message.error ? { error: { ...message.error } } : {}),
  }));
  const operation = messageSaveChain.then(() =>
    window.PocketLabStorage.saveMessagesForCharacter(characterId, snapshot),
  );
  messageSaveChain = operation
    .then(() => {
      syncChatMemoryAfterSave(characterId, snapshot);
      syncCharacterEmotionContext(characterId, snapshot);
      if (
        state.localDataStatusKind === "error" &&
        state.localDataErrorSource === "messages"
      ) {
        setLocalDataStatus(
          "success",
          "本机保存已恢复",
          "最新聊天记录已经重新写入 IndexedDB。",
          "刷新页面后仍可恢复。",
        );
      }
      return true;
    })
    .catch((error) => {
      reportStorageError(error, "保存聊天记录", "messages");
      return false;
    });
  return messageSaveChain;
}

function persistMessages() {
  return persistMessageSnapshot(state.activeCharacterId, state.messages);
}

function syncCharacterEmotionContext(roleId, messages) {
  const service = window.PocketLabCharacterEmotionContext;
  if (!service || typeof service.sync !== "function") return;
  try {
    service.sync(roleId, messages);
  } catch {
    // Emotion context is best-effort and must never affect chat persistence.
  }
}

function syncChatMemoryAfterSave(roleId, messages) {
  const service = window.PocketLabChatMemory;
  if (!service || typeof service.syncMessages !== "function") return;

  let settings = null;
  try {
    settings = window.PocketLabSettings?.readApiSettings?.() || null;
  } catch {
    settings = null;
  }
  const config = {
    apiProvider: String(settings?.apiProvider || "openai").trim(),
    apiUrl: String(settings?.apiUrl || "").trim(),
    apiKey: String(settings?.apiKey || "").trim(),
    modelName: String(settings?.modelName || "").trim(),
  };
  const syncMode = (chatMode) =>
    Promise.resolve(
      service.syncMessages({
        roleId,
        chatMode,
        messages,
        config,
        replaceMissing: true,
      }),
    ).catch(() => {
      console.warn(
        `Chat memory sync failed after ${chatMode} messages were saved.`,
      );
    });

  void Promise.allSettled([syncMode("online"), syncMode("offline")]);
}

function setLocalDataStatus(kind, title, message, nextStep = "", source = "") {
  state.localDataStatusKind = kind;
  state.localDataErrorSource = kind === "error" ? source : "";
  if (!elements["local-data-status"]) return;
  elements["local-data-status"].classList.toggle("is-error", kind === "error");
  elements["local-data-status"].classList.toggle("is-success", kind === "success");
  elements["local-data-status-title"].textContent = title;
  elements["local-data-status-message"].textContent = message;
  elements["local-data-status-next"].textContent = nextStep;
}

function reportStorageError(error, action = "保存本机数据", source = "") {
  const description = window.PocketLabStorage.describeError(error, action);
  setLocalDataStatus(
    "error",
    description.title,
    description.message,
    description.nextStep,
    source,
  );
  showToast(`${description.title}。请查看设置页的“本机数据”提示。`);
  updateStorageUsage();
}

async function updateStorageUsage() {
  if (!elements["storage-usage"]) return;
  const estimate = await window.PocketLabStorage.storageEstimate();
  if (!estimate || !Number.isFinite(Number(estimate.usage))) {
    elements["storage-usage"].textContent = "浏览器未提供额度";
    return;
  }
  const usage = formatByteSize(estimate.usage);
  const quota = Number(estimate.quota);
  elements["storage-usage"].textContent = quota
    ? `已用 ${usage} / ${formatByteSize(quota)}`
    : `已用 ${usage}`;
}

function formatByteSize(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const amount = bytes / 1024 ** index;
  return `${amount >= 10 || index === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[index]}`;
}

function setBackupBusy(button, isBusy) {
  if (!button) return;
  button.disabled = isBusy;
  button.setAttribute("aria-busy", String(isBusy));
}

async function exportBackup() {
  const button = elements["export-backup"];
  if (!button || button.disabled) return;
  setBackupBusy(button, true);
  setLocalDataStatus(
    "working",
    "正在生成备份",
    "正在读取角色、聊天、记忆、App 存档和图片。",
    "图片会转换为 Base64 写入 JSON；API Key 不会写入备份。",
  );

  let objectUrl = "";
  try {
    await waitForPendingLocalSaves();
    const json = await window.PocketLabBackup.createJson();
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    link.href = objectUrl;
    link.download = `pocket-lab-backup-${stamp}.json`;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setLocalDataStatus(
      "success",
      "备份已导出",
      "备份包含文字记录和图片；API Key 没有写入文件。",
      "请把 JSON 文件保存到你信任的位置。",
    );
    await updateStorageUsage();
  } catch (error) {
    reportStorageError(error, "导出备份");
  } finally {
    setBackupBusy(button, false);
    if (objectUrl) {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
    }
  }
}

async function importBackupFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const button = elements["import-backup"];
  setBackupBusy(button, true);
  setLocalDataStatus(
    "working",
    "正在导入备份",
    `正在读取 ${file.name || "备份文件"}，并校验格式和图片。`,
    "导入失败时不会清空当前本机数据。",
  );

  try {
    await waitForPendingLocalSaves();
    const text =
      typeof file.text === "function"
        ? await file.text()
        : await readFileAsText(file);
    const result = await window.PocketLabBackup.importJson(text);
    await loadChatFromDatabase();
    await window.PocketLabWorldBookApp.refresh({ silent: true });
    await window.PocketLabGroupChatEditor.refresh();
    await window.PocketLabMomentsApp.refresh();
    state.groupChats = await window.PocketLabStorage.listGroupChats();
    await window.PocketLabBeautify.reload();
    await window.PocketLabChatFontLibrary?.reload?.();
    await window.PocketLabAppIconSettings.reload();
    renderChat();
    await updateStorageUsage();
    setLocalDataStatus(
      "success",
      "备份导入完成",
      `已导入 ${result.characters || 0} 个角色、${result.groupChats || 0} 个群聊、${result.worldBooks || 0} 本世界书、${result.messages || 0} 条聊天、${result.memories || 0} 条记忆、${result.images || 0} 张图片。`,
      "刷新页面后仍会保留；API Key 没有从备份恢复。",
    );
    showToast("备份已导入，本机数据已刷新。");
  } catch (error) {
    reportStorageError(error, "导入备份");
  } finally {
    setBackupBusy(button, false);
    event.target.value = "";
  }
}

async function waitForPendingLocalSaves() {
  const appearanceSave =
    window.PocketLabBeautify && typeof window.PocketLabBeautify.flush === "function"
      ? window.PocketLabBeautify.flush()
      : Promise.resolve();
  const momentsSave =
    window.PocketLabMomentsStore &&
    typeof window.PocketLabMomentsStore.waitForIdle === "function"
      ? window.PocketLabMomentsStore.waitForIdle()
      : Promise.resolve();
  const momentsReactionWait =
    window.PocketLabMomentsApp &&
    typeof window.PocketLabMomentsApp.waitForIdle === "function"
      ? window.PocketLabMomentsApp.waitForIdle()
      : Promise.resolve();
  const smsSave =
    window.PocketLabSmsStore &&
    typeof window.PocketLabSmsStore.waitForIdle === "function"
      ? window.PocketLabSmsStore.waitForIdle()
      : Promise.resolve();
  const appIconSave =
    window.PocketLabAppIconSettings &&
    typeof window.PocketLabAppIconSettings.flush === "function"
      ? window.PocketLabAppIconSettings.flush()
      : Promise.resolve();
  const chatFontSave =
    window.PocketLabChatFontLibrary &&
    typeof window.PocketLabChatFontLibrary.waitForIdle === "function"
      ? window.PocketLabChatFontLibrary.waitForIdle()
      : Promise.resolve();
  await Promise.all([
    messageSaveChain,
    characterSaveChain,
    appearanceSave,
    momentsSave,
    momentsReactionWait,
    smsSave,
    appIconSave,
    chatFontSave,
  ]);
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("备份文件读取失败。"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsText(file);
  });
}

function isCharacterActionsMenuOpen() {
  return !elements["character-actions-menu"].classList.contains("is-hidden");
}

function setCharacterActionsMenuOpen(isOpen, options = {}) {
  const menu = elements["character-actions-menu"];
  menu.classList.toggle("is-hidden", !isOpen);
  menu.hidden = !isOpen;
  elements["character-actions-button"].setAttribute(
    "aria-expanded",
    String(isOpen),
  );
  if (isOpen) {
    closeCharacterThoughts();
    updateCharacterBlockPage();
    if (options.focusFirst) {
      window.setTimeout(
        () => menu.querySelector(".chat-character-menu-item:not(:disabled)")?.focus(),
        0,
      );
    }
  }
}

function toggleCharacterActionsMenu() {
  setCharacterActionsMenuOpen(!isCharacterActionsMenuOpen(), {
    focusFirst: document.activeElement === elements["character-actions-button"],
  });
}

function closeCharacterActionsMenu(shouldFocus = false) {
  if (!isCharacterActionsMenuOpen()) {
    if (shouldFocus) elements["character-actions-button"].focus();
    return;
  }
  setCharacterActionsMenuOpen(false);
  if (shouldFocus) elements["character-actions-button"].focus();
}

function handleCharacterActionsButtonKeydown(event) {
  if (event.key !== "ArrowDown") return;
  event.preventDefault();
  setCharacterActionsMenuOpen(true, { focusFirst: true });
}

function handleCharacterActionsMenuKeydown(event) {
  const items = Array.from(
    elements["character-actions-menu"].querySelectorAll(
      ".chat-character-menu-item:not(:disabled)",
    ),
  );
  if (!items.length) return;
  const currentIndex = items.indexOf(document.activeElement);

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex =
      currentIndex < 0
        ? direction > 0
          ? 0
          : items.length - 1
        : (currentIndex + direction + items.length) % items.length;
    items[nextIndex].focus();
    return;
  }

  if (event.key === "Home" || event.key === "End") {
    event.preventDefault();
    items[event.key === "Home" ? 0 : items.length - 1].focus();
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeCharacterActionsMenu(true);
  }
}

function isCharacterBlockPageOpen() {
  return !elements["character-block-page"].classList.contains("is-hidden");
}

function openCharacterHistorySearchPage() {
  closeCharacterActionsMenu();
  closeCharacterBlockPage(false);
  closeCharacterThoughts();

  if (!state.activeCharacterId || !state.character?.id) {
    showToast("请先从角色列表选择要搜索的角色。");
    showView("characters");
    return;
  }

  const opened = window.PocketLabChatHistorySearchApp?.open?.({
    roleId: state.activeCharacterId,
    characterName: state.character.name,
    trigger: elements["character-actions-button"],
  });

  if (!opened) {
    showToast("搜索记录页面没有加载，请刷新页面后重试。");
  }
}

function openCharacterBlockPage() {
  closeCharacterActionsMenu();
  window.PocketLabChatHistorySearchApp?.close?.({
    shouldFocus: false,
  });
  if (isChatInteractionLocked()) {
    showToast("请等待当前回复或保存完成后再管理拉黑状态。");
    return;
  }
  if (!state.activeCharacterId || !state.character?.id) {
    showToast("请先从角色列表选择要管理的角色。");
    showView("characters");
    return;
  }
  updateCharacterBlockPage();
  elements["character-block-page"].classList.remove("is-hidden");
  elements["character-block-page"].setAttribute("aria-hidden", "false");
  window.setTimeout(() => elements["character-block-back"].focus(), 40);
}

function closeCharacterBlockPage(shouldFocus = true) {
  const restoreFocus = shouldFocus !== false;
  elements["character-block-page"].classList.add("is-hidden");
  elements["character-block-page"].setAttribute("aria-hidden", "true");
  if (restoreFocus && state.activeView === "chat") {
    window.setTimeout(() => elements["character-actions-button"].focus(), 40);
  }
}

function updateCharacterBlockPage() {
  const character = state.character || createEmptyCharacter();
  const hasCharacter = Boolean(state.activeCharacterId && character.id);
  const isBlocked = isCurrentCharacterBlocked();
  const action = elements["confirm-character-block"];

  applyAvatar(
    elements["character-block-avatar"],
    character.name,
    character.avatarUrl,
  );
  elements["character-block-name"].textContent = character.name;
  elements["character-block-status"].textContent = isBlocked
    ? "已拉黑 · 正常聊天已暂停"
    : "当前可正常聊天";
  elements["character-block-status"].classList.toggle(
    "is-blocked",
    isBlocked,
  );
  elements["character-block-info-title"].textContent = isBlocked
    ? "解除后可以继续聊天"
    : "拉黑后会发生什么";
  elements["character-block-info-copy"].textContent = isBlocked
    ? "聊天记录、记忆和短信都会保留。解除拉黑后，角色会恢复聊天，也可以继续通过短信交流。"
    : "角色会停止正常回复，聊天记录会保留。首次拉黑后，对方仍可能通过短信发来一条道歉；解除拉黑后即可继续聊天。";
  elements["character-block-menu-status"].textContent = isBlocked
    ? "已拉黑 · 进入管理或解除"
    : "管理聊天与短信权限";

  action.classList.toggle("is-blocked", isBlocked);
  action.setAttribute("aria-pressed", String(isBlocked));
  action.disabled = !hasCharacter || isChatInteractionLocked();
  elements["confirm-character-block-label"].textContent = isBlocked
    ? "解除拉黑"
    : "拉黑这个角色";
}

function updateCharacterUI() {
  const character = state.character || createEmptyCharacter();
  const { name, avatarUrl } = character;
  const hasCharacter = Boolean(state.activeCharacterId && character.id);
  const isBlocked = isCurrentCharacterBlocked();
  elements["chat-character-name"].textContent = name;
  applyAvatar(elements["chat-header-avatar"], name, avatarUrl);
  ["online", "offline"].forEach((mode) => {
    const pageElements = getChatModePageElements(mode);
    pageElements.emptyName.textContent = name;
    pageElements.emptyDescription.textContent =
      mode === "offline"
        ? "写下你的行动或想说的话，让故事从这里继续。"
        : `用消息和 ${name} 聊聊，这段对话只留在本机。`;
    applyAvatar(pageElements.emptyAvatar, name, avatarUrl);
  });
  elements["character-actions-button"].disabled =
    !hasCharacter || isChatInteractionLocked();
  elements["character-actions-button"].setAttribute(
    "aria-label",
    isBlocked
      ? `打开 ${name} 的角色操作菜单，当前已拉黑`
      : `打开 ${name} 的角色操作菜单`,
  );
  elements["chat-block-notice"].classList.toggle("is-hidden", !isBlocked);
  updateCharacterBlockPage();
  updateChatHeaderEmotion();
}

function updateChatHeaderEmotion() {
  const chip = elements["chat-header-emotion-chip"];
  const panel = elements["chat-header-thought-panel"];
  if (!chip || !panel) return;

  const characterId = state.activeCharacterId;
  const latestReply = [...getChatMessagesForMode(state.chatMode)]
    .reverse()
    .find(
      (message) =>
        message.role === "assistant" &&
        !message.retracted &&
        (!characterId ||
          !message.characterId ||
          message.characterId === characterId),
    );
  const emotion =
    latestReply && typeof latestReply.emotion === "string"
      ? latestReply.emotion.trim()
      : "";
  const thought =
    latestReply && typeof latestReply.thought === "string"
      ? latestReply.thought.trim()
      : "";

  if (!latestReply || !emotion) {
    chip.hidden = true;
    chip.disabled = false;
    chip.textContent = "";
    chip.setAttribute("aria-expanded", "false");
    chip.removeAttribute("data-emotion-message-id");
    panel.hidden = true;
    panel.textContent = "";
    panel.removeAttribute("data-thought-message-id");
    return;
  }

  const wasOpen =
    !panel.hidden &&
    panel.dataset.thoughtMessageId === latestReply.id;
  chip.hidden = false;
  chip.disabled = !thought;
  chip.textContent = emotion;
  chip.dataset.emotionMessageId = latestReply.id;
  chip.setAttribute("aria-expanded", String(Boolean(thought) && wasOpen));
  chip.setAttribute(
    "aria-label",
    thought
      ? `查看角色心声，当前情绪：${emotion}`
      : `当前情绪：${emotion}`,
  );
  chip.title = thought ? "查看角色心声" : "本轮没有可展开的心声";

  panel.textContent = thought;
  if (thought) {
    panel.dataset.thoughtMessageId = latestReply.id;
    panel.hidden = !wasOpen;
  } else {
    panel.hidden = true;
    panel.removeAttribute("data-thought-message-id");
  }
}

function applyAvatar(element, name, avatar) {
  if (!element) return;
  const hasAvatar = Boolean(avatar);
  element.classList.toggle("has-image", hasAvatar);
  element.style.backgroundImage = hasAvatar ? `url("${avatar}")` : "";
  element.textContent = hasAvatar ? "" : getInitial(name);
}

function getInitial(name) {
  const characters = Array.from(String(name || "").trim());
  return characters.length > 0 ? characters[0] : "?";
}

function getPendingMessages(batchId = "") {
  const pendingTurn = chatTurnModel.getPendingTurn(
    state.messages,
    batchId,
    { chatMode: state.chatMode },
  );
  if (!pendingTurn) return [];
  return pendingTurn.userMessages.filter(
    (message) => message.pendingReply && !message.retracted,
  );
}

function isCurrentCharacterBlocked() {
  return state.character?.isBlocked === true;
}

function isChatInteractionLocked() {
  return (
    state.isReplying ||
    state.isDeletingMessage ||
    state.isSwitchingCharacter ||
    state.isSavingCharacter ||
    state.isDeletingCharacter
  );
}

async function toggleCharacterBlock() {
  if (isChatInteractionLocked()) {
    showToast("请等待当前回复或保存完成后再切换拉黑状态。");
    return;
  }

  const currentCharacter = state.character;
  if (!currentCharacter || !currentCharacter.id) return;

  const wasBlocked = currentCharacter.isBlocked === true;
  const nextBlocked = !isCurrentCharacterBlocked();
  state.isSavingCharacter = true;
  updateBatchControls();
  updateSendButton();

  try {
    const savedRecord = await queueCharacterSave({
      ...currentCharacter,
      isBlocked: nextBlocked,
    });
    const savedCharacter = normalizeCharacter(savedRecord);
    savedCharacter.avatarUrl = currentCharacter.avatarUrl || "";
    savedCharacter.chatBackgroundUrl =
      currentCharacter.chatBackgroundUrl || "";

    const existingIndex = state.characters.findIndex(
      (character) => character.id === savedCharacter.id,
    );
    if (existingIndex >= 0) {
      state.characters.splice(existingIndex, 1, savedCharacter);
    } else {
      state.characters.push(savedCharacter);
    }
    state.character = savedCharacter;
    if (!wasBlocked && savedCharacter.isBlocked === true) {
      window.dispatchEvent(
        new CustomEvent("pocketlab:character-blocked", {
          detail: {
            characterId: savedCharacter.id,
            characterName: savedCharacter.name,
            blockEventId: `block-${createId()}`,
            occurredAt: Date.now(),
          },
        }),
      );
    }
    renderChat();
    showToast(
      nextBlocked
        ? `已拉黑 ${savedCharacter.name}，解除拉黑后可继续聊天。`
        : `已解除对 ${savedCharacter.name} 的拉黑。`,
    );
  } catch (error) {
    reportStorageError(error, "切换角色拉黑状态");
  } finally {
    state.isSavingCharacter = false;
    updateCharacterUI();
    updateBatchControls();
    updateSendButton();
  }
}

function updateBatchControls() {
  const pendingMessages = getPendingMessages();
  const hasPending = pendingMessages.length > 0;
  const hasFailedGroup = pendingMessages.some((message) => message.failed);
  const hasCharacter = Boolean(
    state.activeCharacterId && state.character?.id,
  );
  const button = elements["reply-pending-batch"];
  if (!button) return;

  button.classList.toggle("is-hidden", !hasPending);
  button.disabled =
    isChatInteractionLocked() ||
    isCurrentCharacterBlocked() ||
    !hasCharacter ||
    !state.connected;
  const label = state.isReplying
    ? "正在总结并回复"
    : hasFailedGroup
      ? "重新总结并回复"
      : "总结并回复";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.setAttribute("aria-busy", String(state.isReplying));
}

function updateChatModeControls() {
  const control = elements["chat-mode-switch"];
  if (!control) return;

  const mode = getChatMode(state.chatMode);
  const hasCharacter = Boolean(
    state.activeCharacterId && state.character?.id,
  );
  const disabled =
    !hasCharacter ||
    isChatInteractionLocked() ||
    getPendingMessages().length > 0;

  const button = control.querySelector("[data-chat-mode]");
  if (!button) return;
  const label = mode === "offline" ? "线下聊天" : "线上聊天";
  const actionLabel =
    mode === "offline"
      ? "当前为线下聊天，点击切换到线上聊天"
      : "当前为线上聊天，点击切换到线下聊天";

  button.dataset.chatMode = mode;
  button.textContent = label;
  button.classList.toggle("is-active", true);
  button.classList.toggle("is-offline", mode === "offline");
  button.setAttribute("aria-pressed", "true");
  button.setAttribute("aria-label", actionLabel);
  button.title = actionLabel;
  button.disabled = disabled;

  elements["chat-form"].dataset.chatMode = mode;
  elements["chat-form"].classList.toggle("is-offline", mode === "offline");
  elements["chat-input"].placeholder =
    mode === "offline" ? "描述你的行动或对白…" : "输入消息…";
  elements["chat-input"].setAttribute(
    "aria-label",
    mode === "offline" ? "线下场景中的行动或对白" : "线上聊天消息",
  );
}

function handleChatModeSwitch(event) {
  const target =
    event.target instanceof Element
      ? event.target.closest("[data-chat-mode]")
      : null;
  if (!target || !elements["chat-mode-switch"].contains(target)) return;
  if (isChatInteractionLocked()) return;
  if (getPendingMessages().length) {
    showToast("请先点击发送箭头右侧的星星按钮，再切换聊天模式。");
    return;
  }

  const currentMode = getChatMode(state.chatMode);
  const nextMode = currentMode === "online" ? "offline" : "online";
  state.chatMode = nextMode;
  updateChatModeControls();
  renderChat();
}

function updateChatConnectionUI() {
  elements["chat-connection-warning"].classList.toggle("is-hidden", state.connected);
  updateBatchControls();
  updateChatModeControls();
  updateSendButton();
}

function renderChat(options = {}) {
  updateCharacterUI();
  applyCharacterChatBackground();

  const activeMode = getChatMode(state.chatMode);
  const streamPreviewText = state.streamPreview.text;
  const streamMode = getChatMode(
    state.streamPreview.chatMode || state.chatMode,
  );
  const typingHtmlByMode = {
    online: "",
    offline: "",
  };
  if (state.isReplying) {
    typingHtmlByMode[streamMode] = `
        <div class="chat-typing-row">
          <div class="message-avatar-wrap">
            <div class="message-avatar" data-assistant-avatar></div>
          </div>
          ${
            streamPreviewText
              ? buildChatStreamPreviewHtml(streamPreviewText, streamMode)
              : `<div class="typing-bubble" aria-label="正在回复">
                  <span></span><span></span><span></span>
                </div>`
          }
        </div>
      `;
  }

  ["online", "offline"].forEach((mode) => {
    const pageElements = getChatModePageElements(mode);
    const messageHtml = buildMessageListHtml(mode);
    const typingHtml = typingHtmlByMode[mode];
    const isActive = mode === activeMode;

    pageElements.page.classList.toggle("is-active", isActive);
    pageElements.page.hidden = !isActive;
    pageElements.page.setAttribute("aria-hidden", String(!isActive));
    pageElements.messageList.innerHTML = messageHtml + typingHtml;
    pageElements.messageList
      .querySelectorAll("[data-assistant-avatar]")
      .forEach((node) => {
        applyAvatar(node, state.character.name, state.character.avatarUrl);
      });
    pageElements.empty.classList.toggle(
      "is-hidden",
      Boolean(messageHtml || typingHtml),
    );
  });

  elements["chat-reply-status"].classList.toggle("is-hidden", !state.isReplying);
  elements["chat-reply-label"].textContent = state.replyReveal.messageId
    ? "正在回复"
    : "正在总结并回复";
  updateBatchControls();
  updateChatModeControls();
  updateSendButton();
  hydrateIcons();

  if (state.activeView === "chat" && options.scrollToBottom !== false) {
    window.requestAnimationFrame(() => scrollChatToBottom(activeMode));
  }
}

function buildMessageHtml(message) {
  const isUser = message.role === "user";
  const time = formatMessageTime(message.createdAt);
  const failureHtml = isUser ? buildMessageFailureHtml(message) : "";
  const turnId = getTurnId(message);
  const canEdit = isLatestTurn(turnId);
  const menuHtml = buildMessageMenuHtml(message, canEdit);

  if (isOfflineChatMode(message.chatMode)) {
    return buildOfflineMessageHtml(message, {
      isUser,
      time,
      failureHtml,
      menuHtml,
    });
  }

  if (isUser) {
    return `
      <div class="message-row message-row-user" data-message-id="${escapeHtml(message.id)}" data-turn-id="${escapeHtml(turnId)}">
        <div class="message-body">
          <div class="message-bubble user-bubble" data-chat-message-target>${escapeHtml(message.content)}</div>
          <div class="message-meta">
            <span class="message-time">${escapeHtml(time)}</span>
            ${menuHtml}
          </div>
        </div>
      </div>
      ${failureHtml}
    `;
  }

  const reveal = state.replyReveal;
  const isRevealing = reveal.messageId === message.id;
  const storedLines = characterProfile.normalizeReplyLines(message.replyLines);
  const allLines = storedLines.length
    ? storedLines
    : splitReplyLines(message.content);
  const visibleLines = isRevealing ? allLines.slice(0, reveal.visibleCount) : allLines;
  const bubbles = visibleLines
    .map((line, index) => {
      const enteringClass =
        isRevealing && index === reveal.entranceIndex ? " is-entering" : "";
      return `<div class="message-bubble assistant-bubble${enteringClass}" data-chat-message-target data-message-part-index="${index}">${escapeHtml(line)}</div>`;
    })
    .join("");
  const metaHtml = isRevealing
    ? ""
    : `
        <div class="message-meta">
          <span class="message-time">${escapeHtml(time)}</span>
          ${menuHtml}
        </div>
      `;
  return `
    <div class="message-row message-row-assistant" data-message-id="${escapeHtml(message.id)}" data-turn-id="${escapeHtml(turnId)}">
      <div class="message-avatar-wrap">
        <div class="message-avatar" data-assistant-avatar></div>
      </div>
      <div class="message-body">
        <div class="assistant-bubbles">${bubbles}</div>
        ${metaHtml}
      </div>
    </div>
  `;
}

function buildOfflineMessageHtml(message, { isUser, time, failureHtml, menuHtml }) {
  const isRevealing = state.replyReveal.messageId === message.id;
  const content = message.content || message.speech || "";
  const narrative = renderOfflineNarrative(content);
  const metaHtml = isRevealing
    ? ""
    : `
      <div class="message-meta">
        <span class="message-time">${escapeHtml(time)}</span>
        ${menuHtml}
      </div>
    `;

  if (isUser) {
    return `
      <div class="message-row message-row-user offline-message-row offline-message-row-user" data-message-id="${escapeHtml(message.id)}" data-turn-id="${escapeHtml(getTurnId(message))}">
        <div class="message-body offline-message-body">
          <div class="message-bubble user-bubble offline-message-copy" data-chat-message-target>${narrative}</div>
          ${metaHtml}
        </div>
      </div>
      ${failureHtml}
    `;
  }

  return `
    <div class="message-row message-row-assistant offline-message-row" data-message-id="${escapeHtml(message.id)}" data-turn-id="${escapeHtml(getTurnId(message))}">
      <div class="message-avatar-wrap">
        <div class="message-avatar" data-assistant-avatar></div>
      </div>
      <div class="message-body offline-message-body">
        <div class="assistant-bubbles">
          <div class="message-bubble assistant-bubble offline-message-copy${isRevealing ? " is-entering" : ""}" data-chat-message-target>${narrative}</div>
        </div>
        ${metaHtml}
      </div>
    </div>
  `;
}

function buildMessageListHtml(value = state.chatMode) {
  const messages = getChatMessagesForMode(value);
  const lastIndexByTurn = new Map();
  messages.forEach((message, index) => {
    lastIndexByTurn.set(getTurnId(message), index);
  });

  return messages
    .map((message, index) => {
      const turnId = getTurnId(message);
      let html = "";
      if (!message.retracted) {
        html = buildMessageHtml(message);
      }

      if (lastIndexByTurn.get(turnId) === index) {
        const retraction = getRetractionState(turnId);
        if (retraction) {
          html += buildRetractionNoticeHtml(turnId, retraction);
        }
      }

      return html;
    })
    .join("");
}

function buildMessageMenuHtml(message, canEdit) {
  if (!canEdit || state.isReplying) return "";

  const deleteReplyHtml =
    message.role === "assistant"
      ? `
        <button class="message-menu-item" type="button" data-delete-reply-id="${escapeHtml(message.id)}">
          <span data-icon="trash-2"></span>
          删除回复
        </button>
      `
      : "";

  return `
    <details class="message-menu">
      <summary aria-label="消息操作" title="消息操作">
        <span data-icon="ellipsis"></span>
      </summary>
      <div class="message-menu-panel">
        ${deleteReplyHtml}
        <button class="message-menu-item" type="button" data-retract-turn-id="${escapeHtml(getTurnId(message))}">
          <span data-icon="rotate-ccw"></span>
          撤回本轮
        </button>
      </div>
    </details>
  `;
}

function buildRetractionNoticeHtml(turnId, retraction) {
  const isWholeTurn = retraction.mode === "turn";
  const isBlocked = isCurrentCharacterBlocked();
  const title = isWholeTurn ? "本次对话已撤回" : "回复已撤回";
  const description = isWholeTurn
    ? "这轮的提问和回复都已收起，可以重新生成或彻底删除。"
    : "你的提问还在，可以重新生成角色回复或彻底删除这轮对话。";
  const regenerateLabel = isWholeTurn ? "重新生成本轮" : "重新生成回复";

  return `
    <div class="chat-retraction-notice" data-retraction-notice="${escapeHtml(turnId)}" role="status">
      <span class="retraction-icon" data-icon="rotate-ccw"></span>
      <div class="retraction-copy">
        <strong>${title}</strong>
        <p>${description}</p>
        <div class="retraction-actions">
          <button class="regenerate-button" type="button" data-regenerate-turn-id="${escapeHtml(turnId)}" ${state.isReplying || isBlocked ? "disabled" : ""}>
            <span data-icon="refresh-cw"></span>
            ${regenerateLabel}
          </button>
          <button class="delete-turn-button" type="button" data-delete-turn-id="${escapeHtml(turnId)}" ${state.isReplying ? "disabled" : ""}>
            <span data-icon="trash-2"></span>
            彻底删除
          </button>
        </div>
      </div>
    </div>
  `;
}

function buildMessageFailureHtml(message) {
  if (!message.failed || !message.error) return "";
  const isSummaryFailure = Boolean(message.batchId && message.pendingReply);
  const isBlocked = isCurrentCharacterBlocked();
  return `
    <div class="message-failure">
      <div class="failure-copy">
        <strong>${escapeHtml(message.error.title)}</strong>
        <p>${escapeHtml(message.error.message)}</p>
        <small>${escapeHtml(message.error.nextStep)}</small>
      </div>
      <button class="retry-button" type="button" data-retry-message-id="${escapeHtml(message.id)}" ${isBlocked || state.isReplying ? "disabled" : ""}>
        <span data-icon="rotate-ccw"></span>
        ${isSummaryFailure ? "重试总结" : "重试"}
      </button>
    </div>
  `;
}

function splitReplyLines(content) {
  return window.PocketLabChatSummary.splitMessages(content);
}

async function revealAssistantReply(message, lines) {
  if (!message || !Array.isArray(lines) || !lines.length) return;

  const messageId = message.id;
  await window.PocketLabReplyReveal.runSequentially(lines, {
    onShow(_line, index) {
      state.replyReveal = {
        messageId,
        visibleCount: index + 1,
        entranceIndex: index,
      };
      renderChat();
    },
    onComplete() {
      if (state.replyReveal.messageId !== messageId) return;
      state.replyReveal = {
        messageId: "",
        visibleCount: 0,
        entranceIndex: -1,
      };
    },
  });
}

function formatMessageTime(timestamp) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

function scrollChatToBottom(value = state.chatMode) {
  const scroll = getChatModePageElements(value).scroll;
  if (!scroll) return;
  scroll.scrollTop = scroll.scrollHeight;
}

function resizeChatInput() {
  const input = elements["chat-input"];
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 104)}px`;
}

function updateSendButton() {
  if (!elements["send-chat"]) return;
  const hasText = Boolean(elements["chat-input"].value.trim());
  const hasCharacter = Boolean(
    state.activeCharacterId && state.character?.id,
  );
  const pendingMessages = getPendingMessages();
  const groupIsFull = pendingMessages.length >= chatBatchLimits.maxMessages;
  const interactionLocked = isChatInteractionLocked();
  const isBlocked = isCurrentCharacterBlocked();
  const disabled =
    !hasCharacter ||
    !state.connected ||
    interactionLocked ||
    isBlocked ||
    !hasText ||
    groupIsFull;
  elements["send-chat"].disabled = disabled;
  elements["chat-input"].disabled = interactionLocked || isBlocked;
  elements["send-chat"].classList.toggle(
    "is-loading",
    state.isReplying || state.isSwitchingCharacter,
  );
  elements["send-chat"].setAttribute(
    "aria-label",
    isBlocked
      ? "角色已拉黑，请先解除"
      : state.isReplying
        ? "正在总结并回复"
        : "发送消息",
  );
  const iconName =
    state.isReplying || state.isSwitchingCharacter ? "loader" : "arrow-up";
  if (elements["send-chat"].dataset.iconState !== iconName) {
    elements["send-chat"].innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[iconName]}</svg>`;
    elements["send-chat"].dataset.iconState = iconName;
  }
  elements["add-character-from-list"].disabled = interactionLocked;
  elements["character-actions-button"].disabled =
    interactionLocked || !hasCharacter;
  elements["confirm-character-block"].disabled =
    interactionLocked || !hasCharacter;
  updateChatModeControls();
}

function openCharacterEditor() {
  closeCharacterActionsMenu();
  if (isChatInteractionLocked()) {
    showToast("请等待当前回复或保存完成后再编辑角色。");
    return;
  }
  if (!state.activeCharacterId || !state.character?.id) {
    showToast("请先从角色列表选择要编辑的角色。");
    showView("characters");
    return;
  }
  showCharacterEditor(state.character, "edit", { page: true });
}

function openNewCharacterEditor() {
  if (isChatInteractionLocked()) {
    showToast("请等待当前回复或保存完成后再新建角色。");
    return;
  }
  showCharacterEditor(
    normalizeCharacter({
      id: `character-${createId()}`,
      name: "新角色",
      persona: "",
      maxConsecutiveMessages: characterProfile.DEFAULT_MAX_CONSECUTIVE_MESSAGES,
    }),
    "new",
    {
      blankFields: true,
    },
  );
}

function showCharacterEditor(character, mode, options = {}) {
  releaseAvatarDraft();
  releaseChatBackgroundDraft();
  closeDeleteCharacterConfirm({ shouldFocus: false, force: true });
  const isNew = mode === "new";
  const isPage = options.page === true;
  state.characterEditorMode = isNew ? "new" : "edit";
  state.editingCharacterId = character.id;
  state.avatarDraftBlob = null;
  state.avatarDraftUrl = isNew ? "" : character.avatarUrl;
  state.avatarDraftOwnsUrl = false;
  state.chatBackgroundDraftBlob = null;
  state.chatBackgroundDraftUrl =
    isNew || options.blankFields ? "" : character.chatBackgroundUrl;
  state.chatBackgroundDraftOwnsUrl = false;

  elements["character-modal-title"].textContent = isNew
    ? "添加新角色"
    : "编辑角色";
  elements["save-character-label"].textContent = isNew
    ? "创建并开始聊天"
    : "保存角色";
  elements["character-modal"].classList.toggle(
    "character-editor-page",
    isPage,
  );
  const closeButton = elements["close-character-modal"];
  closeButton.setAttribute(
    "aria-label",
    isPage ? "返回角色聊天" : "关闭角色编辑",
  );
  closeButton.title = isPage ? "返回聊天" : "关闭";
  closeButton.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[isPage ? "chevron-left" : "x"]}</svg>`;
  elements["character-form"].classList.toggle("is-new", isNew);
  elements["delete-character-button"].classList.toggle(
    "is-hidden",
    isNew,
  );
  elements["character-name"].value = options.blankFields ? "" : character.name;
  elements["character-persona"].value = options.blankFields
    ? ""
    : character.persona;
  populateCharacterWorldBookOptions(character.worldBookId || "");
  populateCharacterSelfProfileOptions(character.selfProfileId || "");
  elements["character-max-messages"].value =
    characterProfile.normalizeMaxConsecutiveMessages(
      character.maxConsecutiveMessages,
    );
  updateCharacterMaxMessagesPreview();
  elements["avatar-file"].value = "";
  elements["character-chat-background-file"].value = "";
  clearFieldError("character-name");
  clearFieldError("character-persona");
  applyAvatar(
    elements["character-avatar-preview"],
    options.blankFields ? "新角色" : character.name,
    state.avatarDraftUrl,
  );
  updateCharacterBackgroundPreview();
  elements["character-modal"].classList.remove("is-hidden");
  window.setTimeout(() => elements["character-name"].focus(), 60);
}

function closeCharacterEditor(shouldFocus = true) {
  if (state.isDeletingCharacter) return;
  closeDeleteCharacterConfirm({ shouldFocus: false, force: true });
  releaseAvatarDraft();
  releaseChatBackgroundDraft();
  elements["character-modal"].classList.add("is-hidden");
  elements["character-modal"].classList.remove("character-editor-page");
  if (!shouldFocus) return;
  const focusTarget =
    state.characterEditorMode === "new"
      ? elements["add-character-from-list"]
      : elements["character-actions-button"];
  if (focusTarget) focusTarget.focus();
}

function isDeleteCharacterConfirmOpen() {
  return !elements["delete-character-confirm"].classList.contains(
    "is-hidden",
  );
}

function clearDeleteCharacterConfirmError() {
  elements["delete-character-confirm-error"].classList.add("is-hidden");
  elements["delete-character-confirm-error-title"].textContent = "";
  elements["delete-character-confirm-error-message"].textContent = "";
  elements["delete-character-confirm-error-next"].textContent = "";
}

function showDeleteCharacterConfirmError(error) {
  const description = window.PocketLabStorage.describeError(
    error,
    "删除角色",
  );
  elements["delete-character-confirm-error-title"].textContent =
    description.title;
  elements["delete-character-confirm-error-message"].textContent =
    description.message;
  elements["delete-character-confirm-error-next"].textContent =
    description.nextStep;
  elements["delete-character-confirm-error"].classList.remove("is-hidden");
}

function openDeleteCharacterConfirm() {
  if (isChatInteractionLocked()) return;
  if (state.characterEditorMode !== "edit") return;
  const character = state.characters.find(
    (item) => item.id === state.editingCharacterId,
  );
  if (!character) {
    showToast("这个角色已经不存在，请关闭编辑器并刷新列表。");
    return;
  }

  clearDeleteCharacterConfirmError();
  elements["delete-character-confirm-message"].textContent =
    `确定删除“${character.name}”吗？角色资料、聊天记录、记忆、短信、该角色发布的朋友圈及其朋友圈互动都会被清理，删除后无法恢复。群聊会保留，但会移除这个角色。`;
  elements["delete-character-confirm"].classList.remove("is-hidden");
  elements["delete-character-confirm"].setAttribute("aria-hidden", "false");
  window.setTimeout(() => elements["cancel-delete-character"].focus(), 40);
}

function closeDeleteCharacterConfirm(options = {}) {
  const force = options && options.force === true;
  const shouldFocus = !options || options.shouldFocus !== false;
  if (state.isDeletingCharacter && !force) return;
  if (!isDeleteCharacterConfirmOpen()) return;

  elements["delete-character-confirm"].classList.add("is-hidden");
  elements["delete-character-confirm"].setAttribute("aria-hidden", "true");
  clearDeleteCharacterConfirmError();
  if (
    shouldFocus &&
    !elements["character-modal"].classList.contains("is-hidden")
  ) {
    elements["delete-character-button"].focus();
  }
}

function setCharacterDeletionBusy(isBusy) {
  elements["character-modal"].setAttribute("aria-busy", String(isBusy));
  elements["delete-character-confirm"].setAttribute(
    "aria-busy",
    String(isBusy),
  );
  elements["character-form"]
    .querySelectorAll("input, textarea, select, button")
    .forEach((control) => {
      control.disabled = isBusy;
    });
  elements["close-character-modal"].disabled = isBusy;
  elements["cancel-delete-character"].disabled = isBusy;
  elements["confirm-delete-character"].disabled = isBusy;
  elements["delete-character-confirm-label"].textContent = isBusy
    ? "正在删除…"
    : "删除角色";
  elements["confirm-delete-character"].setAttribute(
    "aria-busy",
    String(isBusy),
  );
}

async function deleteEditingCharacter() {
  if (state.isDeletingCharacter || isChatInteractionLocked()) return;
  const characterId = state.editingCharacterId;
  const deletedIndex = state.characters.findIndex(
    (character) => character.id === characterId,
  );
  const deletedCharacter = state.characters[deletedIndex];
  if (!characterId || !deletedCharacter) {
    showDeleteCharacterConfirmError(
      new Error("要删除的角色已经不存在，请关闭编辑器并刷新角色列表。"),
    );
    return;
  }

  const remainingCharacters = state.characters.filter(
    (character) => character.id !== characterId,
  );
  const preferredCharacter =
    remainingCharacters[
      Math.min(deletedIndex, remainingCharacters.length - 1)
    ] || null;

  state.isDeletingCharacter = true;
  clearDeleteCharacterConfirmError();
  setCharacterDeletionBusy(true);

  try {
    await waitForPendingLocalSaves();
    await window.PocketLabStorage.deleteCharacter(characterId);
  } catch (error) {
    state.isDeletingCharacter = false;
    setCharacterDeletionBusy(false);
    showDeleteCharacterConfirmError(error);
    return;
  }

  window.PocketLabSettings.saveActiveCharacterId(
    preferredCharacter?.id || "",
  );
  state.characters = remainingCharacters;
  state.activeCharacterId = "";
  state.character = createEmptyCharacter();
  state.messages = [];
  window.PocketLabMedia.revokeObjectUrl(deletedCharacter.avatarUrl);
  window.PocketLabMedia.revokeObjectUrl(
    deletedCharacter.chatBackgroundUrl,
  );

  state.isDeletingCharacter = false;
  setCharacterDeletionBusy(false);
  closeDeleteCharacterConfirm({ shouldFocus: false, force: true });
  closeCharacterEditor(false);

  try {
    await refreshAfterCharacterDeletion();
    renderChat();
    showView("characters");
    setLocalDataStatus(
      "success",
      "角色已删除",
      `“${deletedCharacter.name}”的角色资料、聊天、记忆、收藏、短信、角色朋友圈和朋友圈互动已清理。`,
      "群聊仍会保留，但成员列表已经移除这个角色。",
    );
    showToast(`“${deletedCharacter.name}”已删除。`);
  } catch (error) {
    renderChat();
    showView("characters");
    reportStorageError(error, "刷新删除后的本机数据");
    showToast("角色已删除，但页面刷新未完成；请重新加载页面查看最新数据。");
  }
}

async function refreshAfterCharacterDeletion() {
  await loadChatFromDatabase();
  await Promise.all([
    window.PocketLabWorldBookApp.refresh({ silent: true }),
    window.PocketLabGroupChatEditor.refresh(),
    window.PocketLabSmsApp.refresh({ silent: true }),
    window.PocketLabMomentsApp.refresh(),
    window.PocketLabFavoritesApp.refresh({ silent: true }),
  ]);
  state.groupChats = await window.PocketLabStorage.listGroupChats();
  await updateStorageUsage();
}

function releaseAvatarDraft() {
  if (state.avatarDraftOwnsUrl) {
    window.PocketLabMedia.revokeObjectUrl(state.avatarDraftUrl);
  }
  state.avatarDraftBlob = null;
  state.avatarDraftUrl = "";
  state.avatarDraftOwnsUrl = false;
}

function releaseChatBackgroundDraft() {
  if (state.chatBackgroundDraftOwnsUrl) {
    window.PocketLabMedia.revokeObjectUrl(state.chatBackgroundDraftUrl);
  }
  state.chatBackgroundDraftBlob = null;
  state.chatBackgroundDraftUrl = "";
  state.chatBackgroundDraftOwnsUrl = false;
}

function queueCharacterSave(
  record,
  avatarBlob = null,
  chatBackgroundBlob = null,
) {
  const operation = characterSaveChain.then(() =>
    window.PocketLabStorage.saveCharacter(
      record,
      avatarBlob,
      chatBackgroundBlob,
    ),
  );
  characterSaveChain = operation.catch(() => undefined);
  return operation;
}

async function renderCharacterList() {
  const list = elements["character-list"];
  if (!list) return;
  const renderSequence = ++characterListRenderSequence;

  const characters = state.characters.slice();
  const loadingRows = characters.map((character) => ({
    kind: "character",
    character,
    preview: chatListModel.LOADING_PREVIEW,
    timeLabel: "",
    timestamp: 0,
  }));
  list.setAttribute("aria-busy", "true");
  list.innerHTML = loadingRows.length
    ? buildCharacterListRowsHtml(loadingRows)
    : `
      <div class="character-list-empty" role="status">
        <strong>正在读取对话</strong>
        <p>正在读取角色和群聊，请稍等。</p>
      </div>
    `;
  applyCharacterListAvatars(list, characters);

  try {
    await messageSaveChain;
    const [messageSets, groupChats] = await Promise.all([
      Promise.all(
        characters.map((character) =>
          window.PocketLabStorage.getMessages(character.id),
        ),
      ),
      window.PocketLabStorage.listGroupChats(),
    ]);
    if (
      renderSequence !== characterListRenderSequence ||
      state.activeView !== "characters"
    ) {
      return;
    }

    state.groupChats = groupChats;
    const characterRows = chatListModel.buildCharacterRows(
      characters.map((character, index) => ({
        character,
        messages: messageSets[index],
      })),
    ).map((row) => ({ ...row, kind: "character" }));
    const rows = mergeConversationListRows(
      characterRows,
      buildGroupChatListRows(groupChats),
    );
    if (!rows.length) {
      list.innerHTML = `
        <div class="character-list-empty" role="status">
          <strong>还没有角色或群聊</strong>
          <p>点右上角的加号，创建角色或群聊。</p>
        </div>
      `;
      list.removeAttribute("aria-busy");
      return;
    }
    list.innerHTML = buildCharacterListRowsHtml(rows);
    applyCharacterListAvatars(list, characters);
    list.removeAttribute("aria-busy");
  } catch (error) {
    if (
      renderSequence !== characterListRenderSequence ||
      state.activeView !== "characters"
    ) {
      return;
    }
    const description = window.PocketLabStorage.describeError(
      error,
      "读取人物列表",
    );
    list.removeAttribute("aria-busy");
    list.innerHTML = `
      <div class="character-list-empty character-list-error" role="alert">
        <strong>${escapeHtml(description.title)}</strong>
        <p>${escapeHtml(description.message)}</p>
        <p>${escapeHtml(description.nextStep)}</p>
        <button type="button" data-retry-character-list>重新读取</button>
      </div>
    `;
    reportStorageError(error, "读取人物列表", "messages");
  }
}

function buildGroupChatListRows(groupChats, nowValue = Date.now()) {
  return (Array.isArray(groupChats) ? groupChats : []).map(
    (groupChat, originalIndex) => {
      const timestamp = Math.max(
        Number(groupChat.updatedAt) || 0,
        Number(groupChat.createdAt) || 0,
      );
      return {
        kind: "group",
        groupChat,
        preview: groupChatModel.getPreview(groupChat),
        timeLabel: timestamp
          ? chatListModel.formatListTime(timestamp, nowValue)
          : "",
        timestamp,
        originalIndex,
      };
    },
  );
}

function mergeConversationListRows(characterRows, groupRows) {
  return [...characterRows, ...groupRows]
    .map((row, sortIndex) => ({ ...row, sortIndex }))
    .sort((left, right) => {
      if (left.timestamp && right.timestamp) {
        return (
          right.timestamp - left.timestamp ||
          left.sortIndex - right.sortIndex
        );
      }
      if (left.timestamp) return -1;
      if (right.timestamp) return 1;
      return left.sortIndex - right.sortIndex;
    });
}

function buildCharacterListRowsHtml(rows) {
  return rows
    .map((row) => {
      const timestamp = Number(row.timestamp) || 0;
      const dateTime = timestamp
        ? new Date(timestamp).toISOString()
        : "";
      const timeHtml = row.timeLabel
        ? `<time class="character-list-time" datetime="${escapeHtml(dateTime)}">${escapeHtml(row.timeLabel)}</time>`
        : "";
      if (row.kind === "group") {
        const groupChat = row.groupChat;
        return `
          <div class="character-list-row" role="listitem">
            <button
              class="character-list-item"
              type="button"
              data-group-chat-id="${escapeHtml(groupChat.id)}"
              aria-label="编辑群聊 ${escapeHtml(groupChat.name)}"
            >
              <span class="group-chat-list-avatar character-list-avatar" aria-hidden="true">
                <svg viewBox="0 0 24 24">${icons["users-round"]}</svg>
              </span>
              <span class="character-list-copy">
                <span class="character-list-name-row">
                  <strong>${escapeHtml(groupChat.name)}</strong>
                  ${timeHtml}
                </span>
                <span class="character-list-preview" title="${escapeHtml(row.preview)}">${escapeHtml(row.preview)}</span>
              </span>
            </button>
          </div>
        `;
      }

      const character = row.character;
      return `
        <div class="character-list-row" role="listitem">
          <button
            class="character-list-item"
            type="button"
            data-character-id="${escapeHtml(character.id)}"
          >
            <span class="chat-avatar character-list-avatar" data-list-avatar="${escapeHtml(character.id)}" aria-hidden="true"></span>
            <span class="character-list-copy">
              <span class="character-list-name-row">
                <strong>${escapeHtml(character.name)}</strong>
                ${timeHtml}
              </span>
              <span class="character-list-preview" title="${escapeHtml(row.preview)}">${escapeHtml(row.preview)}</span>
            </span>
          </button>
        </div>
      `;
    })
    .join("");
}

function applyCharacterListAvatars(list, characters) {
  const characterById = new Map(
    characters.map((character) => [character.id, character]),
  );
  list.querySelectorAll("[data-list-avatar]").forEach((node) => {
    const character = characterById.get(node.dataset.listAvatar);
    if (!character) return;
    applyAvatar(node, character.name, character.avatarUrl);
  });
}

function handleCharacterListAction(event) {
  if (state.isSwitchingCharacter) return;
  const eventTarget = event.target;
  const target =
    eventTarget instanceof Element
      ? eventTarget
      : eventTarget && eventTarget.parentElement;
  if (target && target.closest("[data-retry-character-list]")) {
    renderCharacterList();
    return;
  }
  const groupChatItem = target && target.closest("[data-group-chat-id]");
  if (
    groupChatItem &&
    elements["character-list"].contains(groupChatItem)
  ) {
    window.PocketLabGroupChatEditor.openEdit(
      groupChatItem.dataset.groupChatId,
    );
    return;
  }
  const item = target && target.closest("[data-character-id]");
  if (!item || !elements["character-list"].contains(item)) return;
  switchCharacter(item.dataset.characterId, { openChat: true });
}

async function switchCharacter(characterId, options = {}) {
  if (isChatInteractionLocked()) {
    showToast("请等待当前回复或保存完成后再切换角色。");
    return;
  }
  const nextCharacter = state.characters.find(
    (character) => character.id === characterId,
  );
  if (!nextCharacter) {
    showToast("这个角色已经不存在，请刷新页面后重试。");
    return;
  }

  state.isSwitchingCharacter = true;
  updateBatchControls();
  updateSendButton();
  try {
    await messageSaveChain;
    const savedMessages = await window.PocketLabStorage.getMessages(characterId);
    state.replyReveal = {
      messageId: "",
      visibleCount: 0,
      entranceIndex: -1,
    };
    state.messages = (Array.isArray(savedMessages) ? savedMessages : [])
      .map((message, index) =>
        normalizeStoredMessage(message, {
          strict: true,
          requireId: true,
          characterId,
          label: `角色聊天记录第 ${index + 1} 条`,
        }),
      )
      .slice(-300);
    ensureMessageTurns();
    state.activeCharacterId = characterId;
    state.character = nextCharacter;
    state.chatMode = "online";
    window.PocketLabSettings.saveActiveCharacterId(characterId);
    elements["chat-input"].value = "";
    resizeChatInput();
    applyCharacterChatBackground();
    renderChat();
    if (options.openChat !== false) {
      showView("chat");
    }
    showToast(`已切换到 ${nextCharacter.name}。`);
    window.setTimeout(() => elements["chat-input"].focus(), 80);
  } catch (error) {
    reportStorageError(error, "切换角色", "messages");
  } finally {
    state.isSwitchingCharacter = false;
    updateBatchControls();
    updateSendButton();
  }
}

async function saveCharacter(event) {
  event.preventDefault();
  if (
    state.isSwitchingCharacter ||
    state.isSavingCharacter ||
    state.isDeletingCharacter
  ) {
    return;
  }
  clearFieldError("character-name");
  clearFieldError("character-persona");

  const isNew = state.characterEditorMode === "new";
  const previousCharacter = isNew
    ? null
    : state.characters.find(
        (character) => character.id === state.editingCharacterId,
      );
  if (!isNew && !previousCharacter) {
    showToast("这个角色已经不存在，无法保存。请关闭编辑器并刷新角色列表。");
    return;
  }

  const name = elements["character-name"].value.trim();
  const persona = elements["character-persona"].value.trim();
  let isValid = true;

  if (!name) {
    setFieldError("character-name", "请填写角色名字。");
    isValid = false;
  }
  if (!persona) {
    setFieldError("character-persona", "请填写角色人设。");
    isValid = false;
  }
  if (!isValid) return;

  const characterId =
    previousCharacter?.id ||
    state.editingCharacterId ||
    `character-${createId()}`;
  const avatarBlob = state.avatarDraftBlob;
  const chatBackgroundBlob = state.chatBackgroundDraftBlob;
  const hasAvatar = Boolean(state.avatarDraftUrl);
  const hasChatBackground = Boolean(state.chatBackgroundDraftUrl);
  let saveSucceeded = false;
  let savedCharacter = null;
  state.isSavingCharacter = true;
  elements["save-character"].disabled = true;
  elements["save-character"].setAttribute("aria-busy", "true");
  updateBatchControls();
  updateSendButton();

  try {
    const savedRecord = await queueCharacterSave(
      {
        id: characterId,
        name: name.slice(0, 24),
        persona,
        avatarId: hasAvatar ? previousCharacter?.avatarId || "" : "",
        chatBackgroundImageId: hasChatBackground
          ? previousCharacter?.chatBackgroundImageId || ""
          : "",
        worldBookId: elements["character-world-book"].value,
        selfProfileId: elements["character-self-profile"].value,
        maxConsecutiveMessages:
          characterProfile.normalizeMaxConsecutiveMessages(
            elements["character-max-messages"].value,
          ),
        isBlocked: previousCharacter?.isBlocked === true,
        createdAt: previousCharacter?.createdAt || Date.now(),
      },
      avatarBlob,
      chatBackgroundBlob,
    );
    const nextCharacter = normalizeCharacter(savedRecord);
    savedCharacter = nextCharacter;

    let nextAvatarUrl = "";
    if (avatarBlob) {
      nextAvatarUrl = state.avatarDraftUrl;
      state.avatarDraftOwnsUrl = false;
      state.avatarDraftUrl = "";
    } else if (
      previousCharacter &&
      savedRecord.avatarId === previousCharacter.avatarId
    ) {
      nextAvatarUrl = previousCharacter.avatarUrl;
    } else if (savedRecord.avatarId) {
      const savedBlob = await window.PocketLabStorage.getImageBlob(savedRecord.avatarId);
      nextAvatarUrl = window.PocketLabMedia.createObjectUrl(savedBlob);
    }

    let nextChatBackgroundUrl = "";
    if (chatBackgroundBlob) {
      nextChatBackgroundUrl = state.chatBackgroundDraftUrl;
      state.chatBackgroundDraftOwnsUrl = false;
      state.chatBackgroundDraftUrl = "";
    } else if (
      previousCharacter &&
      savedRecord.chatBackgroundImageId ===
        previousCharacter.chatBackgroundImageId
    ) {
      nextChatBackgroundUrl = previousCharacter.chatBackgroundUrl;
    } else if (savedRecord.chatBackgroundImageId) {
      const savedBlob = await window.PocketLabStorage.getImageBlob(
        savedRecord.chatBackgroundImageId,
      );
      nextChatBackgroundUrl = window.PocketLabMedia.createObjectUrl(savedBlob);
    }

    if (
      previousCharacter?.avatarUrl &&
      previousCharacter.avatarUrl !== nextAvatarUrl
    ) {
      window.PocketLabMedia.revokeObjectUrl(previousCharacter.avatarUrl);
    }
    if (
      previousCharacter?.chatBackgroundUrl &&
      previousCharacter.chatBackgroundUrl !== nextChatBackgroundUrl
    ) {
      window.PocketLabMedia.revokeObjectUrl(
        previousCharacter.chatBackgroundUrl,
      );
    }

    nextCharacter.avatarUrl = nextAvatarUrl;
    nextCharacter.chatBackgroundUrl = nextChatBackgroundUrl;
    state.avatarDraftBlob = null;
    state.chatBackgroundDraftBlob = null;

    const existingIndex = state.characters.findIndex(
      (character) => character.id === nextCharacter.id,
    );
    if (existingIndex >= 0) {
      state.characters.splice(existingIndex, 1, nextCharacter);
    } else {
      state.characters.push(nextCharacter);
    }
    state.activeCharacterId = nextCharacter.id;
    state.character = nextCharacter;
    window.PocketLabSettings.saveActiveCharacterId(nextCharacter.id);
    await window.PocketLabWorldBookApp.refresh({ silent: true });

    if (isNew) {
      state.messages = [];
      await window.PocketLabStorage.saveMessagesForCharacter(
        nextCharacter.id,
        [],
      );
    }

    const staleImageIds = new Set();
    if (
      previousCharacter?.avatarId &&
      previousCharacter.avatarId !== nextCharacter.avatarId
    ) {
      staleImageIds.add(previousCharacter.avatarId);
    }
    if (
      previousCharacter?.chatBackgroundImageId &&
      previousCharacter.chatBackgroundImageId !==
        nextCharacter.chatBackgroundImageId
    ) {
      staleImageIds.add(previousCharacter.chatBackgroundImageId);
    }
    await Promise.all(
      [...staleImageIds].map((imageId) =>
        window.PocketLabStorage.deleteImageIfUnused(imageId).catch(
          () => undefined,
        ),
      ),
    );

    setLocalDataStatus(
      "success",
      isNew ? "新角色已创建" : "角色资料已保存",
      "名字、人设、世界书绑定、指定本人设、头像、最大连发数和聊天背景已经写入 IndexedDB。",
      "角色聊天记录独立保存，刷新页面后仍会恢复。",
    );
    applyCharacterChatBackground();
    renderChat();
    updateStorageUsage();
    saveSucceeded = true;
  } catch (error) {
    reportStorageError(error, "保存角色资料");
  } finally {
    state.isSavingCharacter = false;
    elements["save-character"].disabled = false;
    elements["save-character"].removeAttribute("aria-busy");
    updateBatchControls();
    updateSendButton();
    if (saveSucceeded && savedCharacter) {
      closeCharacterEditor(false);
      if (isNew) {
        showView("chat");
      }
      showToast(
        isNew
          ? `已创建 ${savedCharacter.name}。`
          : "角色资料已保存在本机。",
      );
      window.setTimeout(
        () =>
          (isNew
            ? elements["chat-input"]
            : elements["character-actions-button"]
          ).focus(),
        80,
      );
    }
  }
}

async function handleAvatarFile(event) {
  if (
    state.isDeletingCharacter ||
    elements["character-modal"].classList.contains("is-hidden") ||
    (state.characterEditorMode === "edit" && !getCharacterEditorBase())
  ) {
    event.target.value = "";
    return;
  }
  const files = event.target && event.target.files;
  const file = files && files[0];
  if (!file) return;

  if (!/^image\/(?:png|jpeg|webp)$/i.test(file.type)) {
    showToast("请选择 PNG、JPG 或 WebP 图片。");
    event.target.value = "";
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    showToast("头像文件不能超过 8 MB。");
    event.target.value = "";
    return;
  }

  try {
    const avatarBlob = await window.PocketLabMedia.resizeImageToBlob(file, {
      maxSize: 256,
      quality: 0.84,
    });
    if (state.avatarDraftOwnsUrl) {
      window.PocketLabMedia.revokeObjectUrl(state.avatarDraftUrl);
    }
    state.avatarDraftBlob = avatarBlob;
    state.avatarDraftUrl = window.PocketLabMedia.createObjectUrl(avatarBlob);
    state.avatarDraftOwnsUrl = Boolean(state.avatarDraftUrl);
    if (!state.avatarDraftUrl) {
      throw new Error("浏览器无法生成头像预览。");
    }
    applyAvatar(
      elements["character-avatar-preview"],
      elements["character-name"].value ||
        state.character?.name ||
        "新角色",
      state.avatarDraftUrl,
    );
  } catch (error) {
    state.avatarDraftBlob = null;
    state.avatarDraftUrl = getCharacterEditorBase()?.avatarUrl || "";
    state.avatarDraftOwnsUrl = false;
    reportStorageError(error, "读取头像图片");
  } finally {
    event.target.value = "";
  }
}

function clearAvatarDraft() {
  if (state.avatarDraftOwnsUrl) {
    window.PocketLabMedia.revokeObjectUrl(state.avatarDraftUrl);
  }
  state.avatarDraftBlob = null;
  state.avatarDraftUrl = "";
  state.avatarDraftOwnsUrl = false;
  elements["avatar-file"].value = "";
  applyAvatar(
    elements["character-avatar-preview"],
    elements["character-name"].value || "新角色",
    "",
  );
}

function getCharacterEditorBase() {
  if (state.characterEditorMode !== "edit") return null;
  return state.characters.find(
    (character) => character.id === state.editingCharacterId,
  );
}

function updateCharacterMaxMessagesPreview() {
  const input = elements["character-max-messages"];
  const value = characterProfile.normalizeMaxConsecutiveMessages(input.value);
  input.value = String(value);
  elements["character-max-messages-value"].textContent = `${value} 条`;
  input.setAttribute("aria-valuetext", `${value} 条连续消息`);
}

function updateCharacterBackgroundPreview() {
  const preview = elements["character-background-preview"];
  const url = state.chatBackgroundDraftUrl;
  preview.classList.toggle("has-image", Boolean(url));
  preview.style.backgroundImage = url ? `url("${url}")` : "";
  preview.querySelector("span").textContent = url
    ? "这个角色会使用独立聊天背景"
    : "使用全局聊天背景";
}

async function handleChatBackgroundFile(event) {
  if (
    state.isDeletingCharacter ||
    elements["character-modal"].classList.contains("is-hidden") ||
    (state.characterEditorMode === "edit" && !getCharacterEditorBase())
  ) {
    event.target.value = "";
    return;
  }
  const files = event.target && event.target.files;
  const file = files && files[0];
  if (!file) return;

  if (!/^image\/(?:png|jpeg|webp)$/i.test(file.type)) {
    showToast("聊天背景请选择 PNG、JPG 或 WebP 图片。");
    event.target.value = "";
    return;
  }
  if (file.size > 16 * 1024 * 1024) {
    showToast("聊天背景文件不能超过 16 MB。");
    event.target.value = "";
    return;
  }

  try {
    const backgroundBlob = await window.PocketLabMedia.resizeWallpaperToBlob(
      file,
      {
        maxDimension: 1600,
        quality: 0.82,
      },
    );
    if (state.chatBackgroundDraftOwnsUrl) {
      window.PocketLabMedia.revokeObjectUrl(state.chatBackgroundDraftUrl);
    }
    state.chatBackgroundDraftBlob = backgroundBlob;
    state.chatBackgroundDraftUrl =
      window.PocketLabMedia.createObjectUrl(backgroundBlob);
    state.chatBackgroundDraftOwnsUrl = Boolean(
      state.chatBackgroundDraftUrl,
    );
    if (!state.chatBackgroundDraftUrl) {
      throw new Error("浏览器无法生成聊天背景预览。");
    }
    updateCharacterBackgroundPreview();
  } catch (error) {
    state.chatBackgroundDraftBlob = null;
    state.chatBackgroundDraftUrl =
      getCharacterEditorBase()?.chatBackgroundUrl || "";
    state.chatBackgroundDraftOwnsUrl = false;
    updateCharacterBackgroundPreview();
    reportStorageError(error, "读取聊天背景图片");
  } finally {
    event.target.value = "";
  }
}

function clearChatBackgroundDraft() {
  if (state.chatBackgroundDraftOwnsUrl) {
    window.PocketLabMedia.revokeObjectUrl(state.chatBackgroundDraftUrl);
  }
  state.chatBackgroundDraftBlob = null;
  state.chatBackgroundDraftUrl = "";
  state.chatBackgroundDraftOwnsUrl = false;
  elements["character-chat-background-file"].value = "";
  updateCharacterBackgroundPreview();
}

function applyCharacterChatBackground() {
  const chatView = elements["chat-view"];
  if (!chatView) return;
  const url = state.character?.chatBackgroundUrl || "";
  chatView.style.setProperty(
    "--character-chat-background-image",
    url ? `url("${url}")` : "none",
  );
  chatView.classList.toggle("has-character-background", Boolean(url));
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getActiveCharacterRecord() {
  const activeCharacterId = state.activeCharacterId;
  if (
    !activeCharacterId ||
    state.character?.id !== activeCharacterId
  ) {
    return null;
  }
  return (
    state.characters.find(
      (character) => character.id === activeCharacterId,
    ) || null
  );
}

function ensureConnectedForChat() {
  if (!getActiveCharacterRecord()) {
    showToast("还没有可聊天的角色，请先创建角色。");
    showView("characters");
    return null;
  }
  if (isCurrentCharacterBlocked()) {
    showToast("这个角色已被拉黑，解除拉黑后才能生成回复。");
    return null;
  }

  const { apiProvider, apiUrl, modelName, apiKey } =
    window.PocketLabSettings.readApiSettings();

  if (state.connected && apiUrl && modelName && apiKey) {
    return { apiProvider, apiUrl, modelName, apiKey };
  }

  state.connected = false;
  window.PocketLabSettings.setConnected(false);
  updateConnectionUI();
  showToast("请先在设置页完成 API 连接。");
  showView("settings", { settingsPage: "api" });
  window.setTimeout(() => elements["api-url"].focus(), 200);
  return null;
}

function discardPendingRetractionsBeforeNewTurn() {
  const retractedTurnIds = new Set(
    state.messages
      .filter((message) => message.retracted)
      .map((message) => getTurnId(message))
      .filter(Boolean),
  );
  if (!retractedTurnIds.size) return false;

  state.messages = state.messages.filter((message) => {
    if (!retractedTurnIds.has(getTurnId(message))) return true;
    return message.role === "user" && !message.retracted;
  });
  return true;
}

function handleChatSubmit(event) {
  event.preventDefault();
  if (isChatInteractionLocked()) return;
  if (!getActiveCharacterRecord()) {
    showToast("还没有可聊天的角色，请先创建角色。");
    showView("characters");
    return;
  }

  const content = elements["chat-input"].value.trim();
  if (!content) return;

  const config = ensureConnectedForChat();
  if (!config) return;

  const pendingMessages = getPendingMessages();
  const nextBatchIndex = pendingMessages.length + 1;

  if (nextBatchIndex > chatBatchLimits.maxMessages) {
    showToast(`这一组最多 ${chatBatchLimits.maxMessages} 条，请先点击发送箭头右侧的星星按钮。`);
    return;
  }

  const nextContent = content.slice(0, 4000);
  const chatMode = getChatMode(
    (pendingMessages[0] && pendingMessages[0].chatMode) || state.chatMode,
  );
  const message = {
    id: createId(),
    characterId: state.activeCharacterId,
    role: "user",
    content: nextContent,
    createdAt: Date.now(),
    turnId: (pendingMessages[0] && pendingMessages[0].turnId) || `turn-${createId()}`,
    failed: false,
    retracted: false,
    retractedMode: "",
    pendingReply: true,
    batchId: (pendingMessages[0] && pendingMessages[0].batchId) || `batch-${createId()}`,
    batchIndex: nextBatchIndex,
    chatMode,
  };

  if (
    window.PocketLabChatSummary.buildPrompt([...pendingMessages, message]).length >
      chatBatchLimits.maxPromptCharacters
  ) {
    showToast("这一组消息总字数过长，请先点击发送箭头右侧的星星按钮。");
    return;
  }

  discardPendingRetractionsBeforeNewTurn();
  state.messages.push(message);
  elements["chat-input"].value = "";
  resizeChatInput();
  persistMessages();
  renderChat();
  window.setTimeout(() => elements["chat-input"].focus(), 40);
}

function buildProviderMessages(requestInput) {
  const currentMessages = (Array.isArray(requestInput) ? requestInput : [requestInput]).filter(
    Boolean,
  );
  if (!currentMessages.length) return [];

  ensureMessageTurns();
  const currentTurnId = getTurnId(currentMessages[0]);
  const currentMode = getChatMode(
    currentMessages[0].chatMode || state.chatMode,
  );
  const recentHistory = chatTurnModel.getCompletedHistory(
    state.messages,
    currentTurnId,
    { limit: 20, includeChatMode: true },
  );
  const historyWithMode = recentHistory.map((message) => ({
    role: message.role,
    content: `${getChatHistoryPrefix(message.chatMode)}\n${message.content}`,
  }));

  const summaryPrompt = window.PocketLabChatSummary.buildPrompt(
    currentMessages,
    currentMode,
  );
  if (!summaryPrompt) return [];

  return [
    ...historyWithMode,
    {
      role: "user",
      content: summaryPrompt,
    },
  ];
}

function handleReplyPendingBatch() {
  if (isChatInteractionLocked()) return;

  const pendingMessages = getPendingMessages();
  if (!pendingMessages.length) return;

  const config = ensureConnectedForChat();
  if (config) requestSummaryReply(pendingMessages, config);
}

function closeCharacterThoughts(exceptMessageId = "") {
  document
    .querySelectorAll("[data-thought-message-id]")
    .forEach((panel) => {
      if (panel.dataset.thoughtMessageId === exceptMessageId) return;
      panel.hidden = true;
      document
        .querySelectorAll(
          `[data-emotion-message-id="${CSS.escape(panel.dataset.thoughtMessageId)}"]`,
        )
        .forEach((chip) => chip.setAttribute("aria-expanded", "false"));
    });
}

function toggleCharacterThought(messageId) {
  const panel = document.querySelector(
    `[data-thought-message-id="${CSS.escape(messageId)}"]`,
  );
  const chips = document.querySelectorAll(
    `[data-emotion-message-id="${CSS.escape(messageId)}"]`,
  );
  if (!panel || !chips.length) return;
  const shouldOpen = panel.hidden;
  closeCharacterThoughts(shouldOpen ? messageId : "");
  panel.hidden = !shouldOpen;
  chips.forEach((chip) =>
    chip.setAttribute("aria-expanded", shouldOpen ? "true" : "false"),
  );
}

function buildChatStreamPreviewHtml(text, mode) {
  if (isOfflineChatMode(mode)) {
    return `<div class="message-bubble assistant-bubble chat-stream-preview offline-message-copy offline-stream-preview" data-chat-stream-preview>${renderOfflineNarrative(text)}</div>`;
  }
  return `<div class="message-bubble chat-stream-preview" data-chat-stream-preview>${escapeHtml(text)}</div>`;
}

function updateChatStreamPreview(text) {
  const value = String(text || "");
  state.streamPreview.text = value;
  const streamMode = getChatMode(state.streamPreview.chatMode);
  const pageElements = getChatModePageElements(streamMode);
  const preview = pageElements.messageList.querySelector(
    "[data-chat-stream-preview]",
  );
  if (preview) {
    if (isOfflineChatMode(streamMode)) {
      preview.innerHTML = renderOfflineNarrative(value);
    } else {
      preview.textContent = value;
    }
    scrollChatToBottom(streamMode);
    return;
  }
  renderChat();
}

function resetChatStreamPreview() {
  state.streamPreview = {
    turnId: "",
    text: "",
    chatMode: "online",
  };
}

function handleChatMessageAction(event) {
  if (state.isSwitchingCharacter) return;
  const eventTarget = event.target;
  const target =
    eventTarget instanceof Element ? eventTarget : eventTarget && eventTarget.parentElement;
  if (!target) return;

  const emotionButton = target.closest("[data-emotion-message-id]");
  if (emotionButton) {
    toggleCharacterThought(emotionButton.dataset.emotionMessageId);
    return;
  }

  const retryButton = target.closest("[data-retry-message-id]");
  if (retryButton) {
    const message = state.messages.find(
      (item) => item.id === retryButton.dataset.retryMessageId,
    );
    if (!message || message.retracted || state.isReplying) return;
    const config = ensureConnectedForChat();
    if (!config) return;

    const groupMessages = message.batchId
      ? getPendingMessages(message.batchId)
      : [message];
    requestSummaryReply(groupMessages.length ? groupMessages : [message], config);
    return;
  }

  const deleteReplyButton = target.closest("[data-delete-reply-id]");
  if (deleteReplyButton) {
    deleteMessageReply(deleteReplyButton.dataset.deleteReplyId);
    return;
  }

  const retractButton = target.closest("[data-retract-turn-id]");
  if (retractButton) {
    retractTurn(retractButton.dataset.retractTurnId);
    return;
  }

  const regenerateButton = target.closest("[data-regenerate-turn-id]");
  if (regenerateButton) {
    regenerateTurn(regenerateButton.dataset.regenerateTurnId);
    return;
  }

  const deleteTurnButton = target.closest("[data-delete-turn-id]");
  if (deleteTurnButton) {
    deleteTurn(deleteTurnButton.dataset.deleteTurnId);
    return;
  }
}

function canEditTurn(turnId) {
  if (isChatInteractionLocked()) return false;
  if (isLatestTurn(turnId)) return true;
  showToast("为避免打乱后续上下文，目前只能撤回最近一轮对话。");
  return false;
}

function deleteMessageReply(messageId) {
  if (isChatInteractionLocked()) return;
  const message = state.messages.find((item) => item.id === messageId);
  if (!message || message.role !== "assistant" || message.retracted) return;

  const turnId = getTurnId(message);
  if (!canEditTurn(turnId)) return;

  getTurnMessages(turnId)
    .filter((item) => item.role === "assistant")
    .forEach((item) => {
      item.retracted = true;
      item.retractedMode = "reply";
    });
  persistMessages();
  renderChat();
  showToast("回复已撤回，可以重新生成。");
}

function retractTurn(turnId) {
  if (isChatInteractionLocked()) return;
  const turnMessages = getTurnMessages(turnId);
  if (!turnMessages.length || !canEditTurn(turnId)) return;

  turnMessages.forEach((message) => {
    message.retracted = true;
    message.retractedMode = "turn";
    if (message.role === "user") message.pendingReply = false;
  });
  persistMessages();
  renderChat();
  showToast("本轮对话已撤回，可以重新生成或彻底删除。");
}

function deleteTurn(turnId) {
  if (isChatInteractionLocked()) return;
  if (!isLatestTurn(turnId)) {
    showToast("目前只能删除最近一轮对话。");
    return;
  }

  state.messages = state.messages.filter((message) => getTurnId(message) !== turnId);
  persistMessages();
  renderChat();
  showToast("本轮对话已彻底删除。");
}

async function favoriteSingleChatMessage({
  messageId,
  partIndex = null,
} = {}) {
  const roleId = state.activeCharacterId;
  const targetMessage = state.messages.find(
    (message) => message.id === messageId,
  );
  if (!roleId || !state.character?.id || !targetMessage) {
    showToast(
      "没有找到这条消息，可能已经删除；请刷新页面后重试。",
    );
    return false;
  }

  const chatMode = getChatMode(targetMessage.chatMode);
  const normalizedPartIndex =
    partIndex === null || partIndex === undefined || partIndex === ""
      ? null
      : Number(partIndex);
  const isAssistantBubble =
    targetMessage.role === "assistant" &&
    !isOfflineChatMode(chatMode) &&
    Number.isInteger(normalizedPartIndex) &&
    normalizedPartIndex >= 0;
  let bubbleIndex = null;
  let content = "";

  if (isAssistantBubble) {
    const storedLines = characterProfile.normalizeReplyLines(
      targetMessage.replyLines,
    );
    const allLines = storedLines.length
      ? storedLines
      : splitReplyLines(
          targetMessage.content || targetMessage.speech || "",
        );
    if (normalizedPartIndex >= allLines.length) {
      showToast(
        "没有找到这个气泡，可能已经变化；请关闭后重新长按。",
      );
      return false;
    }
    bubbleIndex = normalizedPartIndex;
    content = allLines[normalizedPartIndex];
  } else {
    content =
      targetMessage.content || targetMessage.speech || "";
  }

  content = String(content || "").trim();
  if (!content) {
    showToast("这条消息没有可收藏的文字内容。");
    return false;
  }

  try {
    const store = window.PocketLabChatFavoritesStore;
    if (!store || typeof store.add !== "function") {
      throw new Error("收藏存储模块没有加载。");
    }
    const now = Date.now();
    const result = await store.add({
      id: `favorite-${createId()}`,
      characterId: roleId,
      characterName: state.character.name || "未命名角色",
      messageId,
      bubbleIndex,
      sender:
        targetMessage.role === "user" ? "user" : "assistant",
      chatMode,
      content,
      messageCreatedAt:
        Number(targetMessage.createdAt) || now,
      createdAt: now,
    });

    if (result.duplicate) {
      showToast("这条消息已经收藏过了。");
      return false;
    }
    showToast(
      isAssistantBubble
        ? "已收藏这条角色气泡。"
        : targetMessage.role === "user"
          ? "已收藏你发送的消息。"
          : "已收藏这条线下剧情。",
    );
    return true;
  } catch (error) {
    console.error("收藏聊天消息失败。", error);
    if (window.PocketLabStorage?.describeError) {
      reportStorageError(error, "保存收藏");
    } else {
      showToast(
        "收藏保存失败。请检查浏览器存储权限或剩余空间后重试。",
      );
    }
    return false;
  }
}

async function deleteSingleChatMessage({ messageId, partIndex = null } = {}) {
  if (isChatInteractionLocked()) {
    showToast("正在回复或保存，结束后才能删除消息。");
    return false;
  }

  const roleId = state.activeCharacterId;
  const targetMessage = state.messages.find(
    (message) => message.id === messageId,
  );
  if (!roleId || !state.character?.id || !targetMessage) {
    showToast("没有找到这条消息，可能已经删除；请刷新页面后重试。");
    return false;
  }

  const previousMessages = state.messages.slice();
  const normalizedPartIndex = Number(partIndex);
  const isAssistantBubble =
    targetMessage.role === "assistant" &&
    !isOfflineChatMode(targetMessage.chatMode) &&
    Number.isInteger(normalizedPartIndex) &&
    normalizedPartIndex >= 0;
  let nextMessages;
  let ownerLabel =
    targetMessage.role === "user" ? "你发送的消息" : "角色发送的消息";

  if (isAssistantBubble) {
    const storedLines = characterProfile.normalizeReplyLines(
      targetMessage.replyLines,
    );
    const allLines = storedLines.length
      ? storedLines
      : splitReplyLines(targetMessage.content || targetMessage.speech || "");
    if (normalizedPartIndex >= allLines.length) {
      showToast("没有找到这个气泡，可能已经删除；请关闭后重试。");
      return false;
    }

    const remainingLines = allLines.filter(
      (_, index) => index !== normalizedPartIndex,
    );
    ownerLabel = "角色的一条气泡";
    nextMessages = remainingLines.length
      ? previousMessages.map((message) => {
          if (message.id !== messageId) return message;
          const nextContent = remainingLines.join("\n");
          return {
            ...message,
            content: nextContent,
            speech: nextContent,
            replyLines: remainingLines,
          };
        })
      : previousMessages.filter((message) => message.id !== messageId);
  } else {
    nextMessages = previousMessages.filter(
      (message) => message.id !== messageId,
    );
  }

  const scroll = getChatModePageElements(state.chatMode).scroll;
  const previousScrollTop = scroll?.scrollTop || 0;

  const restorePreviousMessages = () => {
    state.messages = previousMessages;
    ensureMessageTurns();
    renderChat({ scrollToBottom: false });
    if (scroll) scroll.scrollTop = previousScrollTop;
  };

  state.isDeletingMessage = true;
  updateBatchControls();
  updateSendButton();

  try {
    state.messages = nextMessages;
    ensureMessageTurns();
    renderChat({ scrollToBottom: false });
    if (scroll) scroll.scrollTop = previousScrollTop;

    const saved = await persistMessageSnapshot(roleId, nextMessages);
    if (!saved) {
      restorePreviousMessages();
      showToast(
        "消息未删除，已经恢复。请到设置页查看“本机数据”提示，释放空间或检查浏览器存储权限后重试。",
      );
      return false;
    }

    showToast(`已删除${ownerLabel}。`);
    return true;
  } catch (error) {
    restorePreviousMessages();
    console.error("删除单条聊天消息失败。", error);
    showToast(
      "消息未删除，已经恢复。请刷新页面确认聊天记录，仍失败时检查浏览器存储权限。",
    );
    return false;
  } finally {
    state.isDeletingMessage = false;
    updateBatchControls();
    updateSendButton();
  }
}

async function regenerateTurn(turnId) {
  if (!canEditTurn(turnId)) return;

  const config = ensureConnectedForChat();
  if (!config) return;

  const turnMessages = getTurnMessages(turnId);
  const userMessages = turnMessages.filter(
    (message) => message.role === "user" && message.content.trim(),
  );
  if (!userMessages.length) {
    showToast("这一轮没有可以重新发送的提问。");
    return;
  }

  userMessages.forEach((message) => {
    message.retracted = false;
    message.retractedMode = "";
    message.failed = false;
    message.error = null;
  });
  state.messages = state.messages.filter(
    (message) => !(getTurnId(message) === turnId && message.role === "assistant"),
  );
  persistMessages();

  await requestSummaryReply(userMessages, config);
}

async function requestSummaryReply(messages, config) {
  if (isChatInteractionLocked()) return;
  const activeCharacter = getActiveCharacterRecord();
  if (!activeCharacter) {
    showToast("当前角色已经不存在，请回到角色列表重新选择。");
    showView("characters");
    return;
  }
  if (isCurrentCharacterBlocked()) {
    showToast("这个角色已被拉黑，解除拉黑后才能生成回复。");
    return;
  }

  const requestMessages = messages.filter(
    (message) =>
      message &&
      message.role === "user" &&
      typeof message.content === "string" &&
      !message.retracted,
  );
  if (!requestMessages.length) return;

  const requestMode = getChatMode(
    requestMessages[0].chatMode || state.chatMode,
  );
  state.chatMode = requestMode;
  const requestCharacter = { ...activeCharacter };
  const requestCharacterId = requestCharacter.id;
  state.isReplying = true;
  requestMessages.forEach((message) => {
    message.failed = false;
    message.error = null;
    message.pendingReply = true;
  });
  persistMessages();
  renderChat();

  let boundWorldBook = null;
  let assistantReplyLines = [];
  let assistantNarrative = "";
  let assistantEmotion = "";
  let assistantThought = "";
  let assistantMessage = null;
  let conversationSelfProfile = null;
  let latestHeartThought = null;
  let offlineHeartRequest = null;
  let failure = null;
  let streamReveal = null;
  let streamedNarrative = "";

  if (requestCharacter.worldBookId) {
    try {
      boundWorldBook = await window.PocketLabStorage.getWorldBook(
        requestCharacter.worldBookId,
      );
    } catch (error) {
      failure = {
        title: "无法读取角色世界书",
        message: error?.message || "本机世界书数据库没有响应。",
        nextStep: "刷新页面后重试；如果仍然失败，请重新选择角色绑定的世界书。",
        status: 0,
      };
    }
    if (!boundWorldBook && !failure) {
      failure = {
        title: "角色绑定的世界书不存在",
        message: "这个角色原绑定的世界书已经找不到，本次请求没有发送。",
        nextStep: "打开角色编辑，重新选择一本世界书或改为“不绑定世界书”，然后重试。",
        status: 0,
      };
    }
  }

  let memoryContext = "";
  try {
    memoryContext =
      (await window.PocketLabChatMemory?.getContext?.(requestCharacterId)) || "";
  } catch {
    memoryContext = "";
  }

  if (
    isOfflineChatMode(requestMode) &&
    typeof window.PocketLabCharacterEmotionContext?.getLatest === "function"
  ) {
    try {
      latestHeartThought =
        await window.PocketLabCharacterEmotionContext.getLatest(
          requestCharacterId,
          state.messages,
        );
    } catch {
      latestHeartThought = null;
    }
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), apiRequestTimeoutMs);

  try {
    if (!failure) {
      const requestBody = {
        apiProvider: config.apiProvider,
        apiUrl: config.apiUrl,
        apiKey: config.apiKey,
        modelName: config.modelName,
        roleId: requestCharacterId,
        characterName: requestCharacter.name,
        persona: requestCharacter.persona,
        chatMode: requestMode,
        messages: buildProviderMessages(requestMessages),
      };
      if (boundWorldBook) {
        requestBody.worldBook = {
          name: boundWorldBook.name,
          content: boundWorldBook.content,
        };
      }
      if (memoryContext) {
        requestBody.memoryContext = memoryContext;
      }
      const selectedSelfProfileId = characterProfile.normalizeStableId(
        requestCharacter.selfProfileId,
      );
      const selectedSelfProfile = selectedSelfProfileId
        ? window.PocketLabSelfProfileApp?.getProfileById?.(
            selectedSelfProfileId,
          )
        : null;
      const activeSelfProfile =
        window.PocketLabSelfProfileApp?.getActiveProfile?.();
      conversationSelfProfile =
        selectedSelfProfile || activeSelfProfile;
      if (
        conversationSelfProfile?.name &&
        conversationSelfProfile?.persona
      ) {
        requestBody.userProfile = {
          name: conversationSelfProfile.name,
          persona: conversationSelfProfile.persona,
        };
      }

      const requiresEmotionParser = !isOfflineChatMode(requestMode);
      if (
        !window.PocketLabChatStream ||
        typeof window.PocketLabChatStream.requestChatStream !== "function" ||
        !window.PocketLabChatStreamReveal ||
        (requiresEmotionParser &&
          (!window.PocketLabCharacterEmotion ||
            typeof window.PocketLabCharacterEmotion.createStreamingParser !==
              "function"))
      ) {
        throw new Error("流式聊天前端模块没有正确加载，请刷新页面后重试。");
      }

      const parser = requiresEmotionParser
        ? window.PocketLabCharacterEmotion.createStreamingParser()
        : null;
      streamReveal = window.PocketLabChatStreamReveal.create({
        delay: 12,
        onRender(text) {
          updateChatStreamPreview(text);
        },
      });
      state.streamPreview = {
        turnId: requestMessages[0].turnId,
        text: "",
        chatMode: requestMode,
      };

      const enrichedRequestBody =
        (await window.PocketLabCharacterEmotionContext?.enrichRequest?.(
          requestBody,
          requestCharacterId,
          state.messages,
        )) || requestBody;

      await window.PocketLabChatStream.requestChatStream({
        body: enrichedRequestBody,
        signal: controller.signal,
        onDelta(delta) {
          if (isOfflineChatMode(requestMode)) {
            streamedNarrative += String(delta || "");
            streamReveal.push(delta);
            return;
          }
          const parsedDelta = parser?.feed(delta);
          if (parsedDelta && parsedDelta.speechDelta) {
            streamReveal.push(parsedDelta.speechDelta);
          }
        },
      });

      if (isOfflineChatMode(requestMode)) {
        await streamReveal.finish();
        const narrative =
          window.PocketLabChatMode?.normalizeOfflineText?.(streamedNarrative) ||
          String(streamedNarrative || "").trim();
        if (!narrative) {
          failure = {
            title: "模型没有返回线下叙事",
            message: "流式请求已经完成，但没有可显示的线下叙事文字。",
            nextStep: "点击发送箭头右侧的星星按钮重试；如果连续出现，请确认模型支持流式输出。",
            status: 0,
          };
        } else {
          assistantNarrative = narrative;
          assistantReplyLines = [narrative];
        }
      } else {
        const parsedReply = parser.finish();
        await streamReveal.finish();
        const reply = String(parsedReply.speech || "").trim();
        const normalizedReply =
          window.PocketLabChatSummary.normalizeReply(reply);
        const replyLines = characterProfile.limitReplyLines(
          splitReplyLines(normalizedReply),
          requestCharacter.maxConsecutiveMessages,
        );
        if (!replyLines.length) {
          failure = {
            title: "模型没有返回可显示的话",
            message:
              "流式请求已经完成，但 <speech> 标签里没有可显示的文字。",
            nextStep:
              "点击发送箭头右侧的星星按钮重试；如果连续出现，请确认模型支持流式输出并能按 XML 格式返回。",
            status: 0,
          };
        } else {
          assistantReplyLines = replyLines;
          assistantEmotion = parsedReply.emotion;
          assistantThought = parsedReply.thought;
        }
      }
    }
  } catch (error) {
    if (streamReveal && typeof streamReveal.cancel === "function") {
      streamReveal.cancel();
    }
    if (error.name === "AbortError") {
      failure = {
        title: "回复超时",
        message: `浏览器等待后端和模型服务商超过约 ${Math.round(
          apiRequestTimeoutMs / 1000,
        )} 秒，没有返回完整回复。`,
        nextStep: "先检查测试网址和后端部署状态；若页面能打开，再检查服务商状态，然后点击“重试总结”。",
        status: 0,
      };
    } else {
      failure = {
        title: error.title || "无法连接后端聊天服务",
        message: error.message || "后端服务没有响应。",
        nextStep:
          error.nextStep ||
          `刷新 ${window.location.origin} 后重试；如果页面本身仍能打开，先检查后端部署状态，不要反复重新填写 API Key。`,
        status: Number(error.status) || 0,
      };
    }
  } finally {
    window.clearTimeout(timeout);
  }

  if (assistantReplyLines.length) {
    requestMessages.forEach((message) => {
      message.pendingReply = false;
      message.failed = false;
      message.error = null;
    });
    assistantMessage = {
      id: createId(),
      characterId: requestCharacterId,
      role: "assistant",
      content:
        assistantNarrative || assistantReplyLines.join("\n"),
      speech:
        assistantNarrative || assistantReplyLines.join("\n"),
      emotion: assistantEmotion,
      thought: assistantThought,
      replyLines: assistantReplyLines,
      chatMode: requestMode,
      maxConsecutiveMessages: characterProfile.normalizeMaxConsecutiveMessages(
        requestCharacter.maxConsecutiveMessages,
      ),
      createdAt: Date.now(),
      turnId: requestMessages[0].turnId,
      failed: false,
      retracted: false,
      retractedMode: "",
    };
    state.messages.push(assistantMessage);
    const assistantPersisted = await persistMessages();
    if (
      assistantPersisted &&
      isOfflineChatMode(requestMode) &&
      assistantNarrative
    ) {
      offlineHeartRequest = {
        config: { ...config },
        roleId: requestCharacterId,
        messageId: assistantMessage.id,
        characterName: requestCharacter.name,
        persona: requestCharacter.persona,
        userProfile:
          conversationSelfProfile?.name &&
          conversationSelfProfile?.persona
            ? {
                name: conversationSelfProfile.name,
                persona: conversationSelfProfile.persona,
              }
            : null,
        worldBook: boundWorldBook
          ? {
              name: boundWorldBook.name,
              content: boundWorldBook.content,
            }
          : null,
        memoryContext,
        messages: state.messages.map((message) => ({ ...message })),
        latestHeartThought: latestHeartThought
          ? {
              emotion: latestHeartThought.emotion,
              thought: latestHeartThought.thought,
            }
          : null,
        narrative: assistantNarrative,
      };
    }
    resetChatStreamPreview();
    await revealAssistantReply(assistantMessage, assistantReplyLines);
  } else {
    const failedMessage = requestMessages[requestMessages.length - 1];
    requestMessages.forEach((message) => {
      message.failed = false;
      message.error = null;
      message.pendingReply = true;
    });
    failedMessage.failed = true;
    failedMessage.error = failure || normalizeChatError(
      {
        title: "回复失败",
        message: "没有收到模型回复。",
        nextStep: "检查 API 设置后再重试。",
      },
      0,
    );
  }

  resetChatStreamPreview();
  state.isReplying = false;
  persistMessages();
  renderChat();
  window.setTimeout(() => elements["chat-input"].focus(), 80);
  if (offlineHeartRequest) {
    void generateOfflineHeartThought(offlineHeartRequest);
  }
}

async function generateOfflineHeartThought(request) {
  const client = window.PocketLabOfflineHeartClient;
  if (
    !request ||
    !client ||
    typeof client.requestHeartThought !== "function" ||
    typeof client.applyHeartThoughtToMessages !== "function"
  ) {
    console.warn("线下心声模块没有加载，线下剧情已正常保存。");
    return;
  }

  const character = state.characters.find(
    (item) => item.id === request.roleId,
  );
  if (!character || character.isBlocked === true) return;

  let heart;
  try {
    heart = await client.requestHeartThought(request);
  } catch (error) {
    console.warn(
      "线下心声生成失败，线下剧情已正常保存。",
      error?.apiError?.title || "请求未完成",
    );
    return;
  }

  const isCurrentRole = () =>
    state.activeCharacterId === request.roleId &&
    state.character?.id === request.roleId;

  try {
    if (isCurrentRole()) {
      await messageSaveChain;
    }

    const records = isCurrentRole()
      ? state.messages
      : await window.PocketLabStorage.getMessages(request.roleId);
    const applied = client.applyHeartThoughtToMessages(
      records,
      heart,
      {
        roleId: request.roleId,
        messageId: request.messageId,
      },
    );
    if (!applied.changed) return;

    if (isCurrentRole()) {
      const saved = await persistMessages();
      if (saved && isCurrentRole()) {
        renderChat();
      }
      return;
    }

    await persistMessageSnapshot(request.roleId, records);
  } catch (error) {
    reportStorageError(error, "保存线下心声", "messages");
  }
}

function normalizeChatError(rawError, fallbackStatus) {
  const error = normalizeConnectionError(rawError || {});
  return {
    title: error.title,
    message: error.message,
    nextStep: error.nextStep,
    status: Number(rawError && rawError.status) || Number(fallbackStatus) || 0,
  };
}

function updateConnectionUI() {
  elements["header-status"].classList.toggle("is-connected", state.connected);
  elements["header-status"].innerHTML = state.connected
    ? '<span class="status-dot"></span>已连接'
    : '<span class="status-dot"></span>未连接';

  updateChatConnectionUI();
}

function resetApiKeyVisibility() {
  elements["api-key"].type = "password";
  elements["toggle-key"].setAttribute("aria-label", "显示 API Key");
  elements["toggle-key"].innerHTML = '<span data-icon="eye"></span>';
  hydrateIcons();
}

function toggleKeyVisibility() {
  const isPassword = elements["api-key"].type === "password";
  elements["api-key"].type = isPassword ? "text" : "password";
  elements["toggle-key"].setAttribute("aria-label", isPassword ? "隐藏 API Key" : "显示 API Key");
  elements["toggle-key"].innerHTML = `<span data-icon="${isPassword ? "eye-off" : "eye"}"></span>`;
  hydrateIcons();
}

function clearFieldError(fieldId) {
  const input = document.getElementById(fieldId);
  const error = document.getElementById(`${fieldId}-error`);
  input.closest(".field").classList.remove("has-error");
  error.textContent = "";
}

function setFieldError(fieldId, message) {
  const input = document.getElementById(fieldId);
  const error = document.getElementById(`${fieldId}-error`);
  input.closest(".field").classList.add("has-error");
  error.textContent = message;
}

function validateSettings() {
  let isValid = true;
  const apiUrl = elements["api-url"].value.trim();
  const apiKey = elements["api-key"].value.trim();
  const modelName = elements["model-name"].value.trim();
  const apiProvider = window.PocketLabSettings.normalizeApiProvider(
    elements["api-provider"].value,
  );

  ["api-url", "api-key", "model-name"].forEach(clearFieldError);

  if (!apiUrl) {
    setFieldError("api-url", "请填写接口地址。");
    isValid = false;
  } else if (!isHttpUrl(apiUrl)) {
    setFieldError("api-url", "接口地址需要以 http:// 或 https:// 开头。");
    isValid = false;
  }

  if (!apiKey) {
    setFieldError("api-key", "请填写 API Key。");
    isValid = false;
  }

  if (!modelName) {
    setFieldError("model-name", "请填写服务商提供的模型 ID。");
    isValid = false;
  }

  return isValid;
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeConnectionError(error) {
  const raw = error || {};
  const message = String(raw.message || "系统没有返回错误详情。");
  const isWindowsTlsCredentialError =
    raw.code === "windows_tls_credentials" ||
    /安全包中没有可用的凭证|security package has no credentials?|no credentials are available in the security package|SEC_E_NO_CREDENTIALS|0x8009030e/i.test(
      message,
    );

  if (isWindowsTlsCredentialError) {
    return {
      title: "正在运行旧版连接组件",
      message: `当前页面收到了旧版 Windows HTTPS 组件的错误：${message}`,
      nextStep:
        "关闭所有旧的启动窗口，再到项目文件夹双击 start.bat，等新服务启动后强制刷新本页面，再点一次“连接测试”。新版本只使用 Node/OpenSSL，不再调用 Windows Schannel。这不是 API Key、模型名或接口地址内容错误。",
    };
  }

  const isSocketPermissionError =
    /以一种访问权限不允许的方式做了一个访问套接字的尝试|An attempt was made to access a socket in a way forbidden by its access permissions|10013.*socket|socket.*10013|访问套接字/i.test(
      message,
    );
  if (isSocketPermissionError) {
    return {
      title: "运行环境网络权限阻止了连接",
      message: `运行环境阻止了后端访问接口地址：${message}`,
      nextStep:
        "先刷新页面再测试。若仍出现，请检查运行后端的 Windows、防火墙和安全软件网络权限；云端测试版则检查 Vercel Function 的出站网络。这不是 API Key 错误。",
    };
  }

  const isStructuredTransportError =
    raw.code &&
    !["network", "request_incomplete", "tls_transport"].includes(raw.code);
  const isTlsError =
    /\bSSL\b|\bTLS\b|secure channel|安全通道|Schannel|SEC_E_|0x800903|authentication failed/i.test(message);
  if (isTlsError && !isStructuredTransportError) {
    return {
      title: "本机无法建立 HTTPS 连接",
      message: `Windows 在建立加密连接时返回：${message}`,
      nextStep:
        "先用浏览器打开服务商官网，确认当前网络能正常访问；再检查 VPN、代理、公司网络或安全软件是否拦截 HTTPS。这不是 API Key 错误。",
    };
  }

  if (raw.code === "connection_reset") {
    const hasBackendContext =
      /页面已经连接到.*后端服务|浏览器到后端/.test(message);
    return {
      title: "后端无法连接模型服务商",
      message: hasBackendContext
        ? message
        : `页面已经连接到濴星语后端服务，说明浏览器到后端这一段正常；失败发生在后端到模型服务商这一段。${message}`,
      nextStep:
        raw.nextStep ||
        "检查后端网络、VPN、代理或服务商的 IP 白名单；这不是页面白屏，也不应先修改 API Key。若使用本地测试版，可重启本地服务后再试。",
    };
  }

  if (
    raw.code === "timeout" ||
    raw.code === "api_proxy_timeout" ||
    /接口地址在 \d+ 秒内没有响应|连接超时|响应超时/.test(message)
  ) {
    return {
      title: "连接超时",
      message:
        raw.code === "api_proxy_timeout"
          ? "页面已经连接到濴星语后端服务，但后端等待模型服务商时超时。失败发生在后端到模型服务商这一段，不是手机 Wi-Fi 或 API Key 格式问题。"
          : message,
      nextStep:
        raw.nextStep ||
        "先确认服务商控制台可访问，再检查后端网络、VPN、代理和服务商地区限制；若仍超时，可换用响应更快的普通对话模型。",
    };
  }

  if (raw.code === "api_proxy_unavailable" || raw.code === "transport_internal") {
    return {
      title: "后端 API 服务没有响应",
      message,
      nextStep:
        raw.nextStep ||
        "先刷新测试网址；若页面能打开但接口仍失败，请检查最新 Vercel 部署和后端函数状态，不要先修改 API Key。",
    };
  }

  return {
    title: raw.title || "连接失败",
    message,
    nextStep: raw.nextStep || "请核对接口地址、API Key 和模型名后重试。",
  };
}

async function handleConnectionTest(event) {
  event.preventDefault();
  if (state.isTestingConnection || modelListUI?.isBusy?.()) return;
  if (!validateSettings()) {
    showResultError("配置还没填完整", "请先检查表单里标红的内容。", "补齐必填项后再点一次“连接测试”。");
    return;
  }

  const savedResult = apiProfilesUI.ensureSaved(getApiFormData());
  if (!savedResult?.profile || savedResult.error) {
    const error =
      savedResult?.error ||
      new Error("API 配置档案没有保存成功。");
    state.connected = false;
    updateConnectionUI();
    setApiStorageFeedback(
      "error",
      describeApiStorageError(error, "保存 API 配置档案"),
    );
    showResultError(
      "API 配置保存失败",
      describeApiStorageError(error, "保存 API 配置档案"),
      "允许浏览器保存本地数据，退出无痕或受限模式，并确认存储空间充足后重试。",
    );
    return;
  }

  const {
    provider: apiProvider,
    endpoint: apiUrl,
    apiKey,
    modelName,
  } = savedResult.profile;
  modelListUI?.cancel?.();
  modelListUI?.close?.();
  setApiStorageFeedback(
    "success",
    `配置档案“${savedResult.profile.name}”已保存在当前浏览器，正在验证连接。`,
  );
  setLoading(true);
  showTestingResult();

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), apiRequestTimeoutMs);

  try {
    const response = await fetch("/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiProvider, apiUrl, apiKey, modelName }),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);
    if (!payload) {
      throw new Error(`后端测试服务返回了无法识别的结果（HTTP ${response.status}）。`);
    }

    if (response.ok && payload.ok) {
      state.connected = true;
      const connectionStorageError =
        window.PocketLabSettings.setConnected(true);
      updateConnectionUI();
      showResultSuccess(payload);
      setApiStorageFeedback(
        connectionStorageError ? "error" : "success",
        connectionStorageError
          ? describeApiStorageError(
              connectionStorageError,
              "保存连接成功状态",
            )
          : `连接成功，配置档案“${savedResult.profile.name}”和连接状态都已保存在当前浏览器。`,
      );
    } else {
      state.connected = false;
      const connectionStorageError =
        window.PocketLabSettings.setConnected(false);
      updateConnectionUI();
      const error = normalizeConnectionError(payload.error);
      showResultError(
        error.title,
        error.message,
        error.nextStep,
        response.status,
      );
      if (connectionStorageError) {
        setApiStorageFeedback(
          "error",
          describeApiStorageError(
            connectionStorageError,
            "保存连接失败状态",
          ),
        );
      } else {
        setApiStorageFeedback(
          "success",
          `连接测试未通过，但配置档案“${savedResult.profile.name}”仍保存在当前浏览器，修正后可直接重试。`,
        );
      }
    }
  } catch (error) {
    state.connected = false;
    const connectionStorageError =
      window.PocketLabSettings.setConnected(false);
    updateConnectionUI();
    if (error.name === "AbortError") {
      showResultError(
        "连接超时",
        `浏览器等待濴星语后端和模型服务商超过约 ${Math.round(
          apiRequestTimeoutMs / 1000,
        )} 秒。云端模型请求通常会在约 50 秒时先返回 HTTP 504，因此这个提示表示后端本身没有及时完成响应。`,
        "先检查测试网址和 Backend Function 状态；若页面能打开，再检查服务商控制台、后端网络和服务商地区限制，不要先修改 API Key。",
        504,
      );
    } else {
      showResultError(
        "无法连接后端测试服务",
        error.message || "后端服务没有响应。",
        `刷新 ${window.location.origin} 后重试；如果页面本身仍能打开，先检查后端服务状态，不要反复重新填写 API Key。`,
      );
    }
    if (connectionStorageError) {
      setApiStorageFeedback(
        "error",
        describeApiStorageError(
          connectionStorageError,
          "保存连接失败状态",
        ),
      );
    } else {
      setApiStorageFeedback(
        "success",
        `连接测试未完成，但配置档案“${savedResult.profile.name}”仍保存在当前浏览器，检查网络后可直接重试。`,
      );
    }
  } finally {
    window.clearTimeout(timeout);
    setLoading(false);
  }
}

function setLoading(isLoading) {
  state.isTestingConnection = isLoading;
  syncSettingsRequestControls();
  elements["test-connection"].classList.toggle("is-loading", isLoading);
  elements["test-connection"].setAttribute("aria-busy", String(isLoading));
}

function showTestingResult() {
  const result = elements["test-result"];
  result.className = "test-result";
  elements["result-icon"].innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" class="result-spinner">' + icons.loader + "</svg>";
  elements["result-kicker"].textContent = "正在测试";
  elements["result-title"].textContent = "正在请求模型服务";
  elements["result-message"].textContent = "通常需要几秒，请保持当前页面打开。";
  elements["result-meta"].innerHTML = "";
  elements["next-step"].classList.add("is-hidden");
}

function showResultSuccess(payload) {
  const result = elements["test-result"];
  result.className = "test-result is-success";
  elements["result-icon"].innerHTML = `<span data-icon="circle-check"></span>`;
  elements["result-kicker"].textContent = "连接成功";
  elements["result-title"].textContent = "API 已可用";
  elements["result-message"].textContent = payload.reply
    ? `模型回复：“${truncate(payload.reply, 160)}”`
    : "服务商已接受请求并返回有效响应。";

  const protocol = String(payload.protocol || "").toLowerCase();
  const endpoint = String(payload.endpoint || "").replace(/\/+$/, "");
  const protocolLabel =
    protocol === "responses" || /\/responses$/i.test(endpoint)
      ? "OpenAI Responses"
      : protocol === "gemini" || /:(?:generateContent|streamGenerateContent)$/i.test(endpoint)
        ? "Gemini generateContent"
        : protocol === "claude" || /\/messages$/i.test(endpoint)
          ? "Anthropic Messages"
          : "OpenAI Chat Completions";
  const providerLabel =
    payload.provider ||
    {
      openai: "OpenAI",
      "gemini-oai": "Gemini OAI (OpenAI-compatible)",
      gemini: "Gemini API (native)",
      claude: "Claude API (Anthropic native)",
    }[payload.apiProvider] ||
    elements["api-provider"].selectedOptions[0]?.textContent?.trim() ||
    "OpenAI";
  const metaItems = [
    ["状态", `HTTP ${payload.status || 200}`],
    ["架构", providerLabel],
    ["协议", protocolLabel],
    ["模型", payload.model || elements["model-name"].value.trim()],
    ["耗时", `${payload.latencyMs || 0} ms`],
    ["测试端点", payload.endpoint || "chat/completions"],
  ];
  elements["result-meta"].innerHTML = metaItems
    .map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd title="${escapeHtml(value)}">${escapeHtml(value)}</dd></div>`)
    .join("");
  elements["next-step"].classList.add("is-hidden");
  hydrateIcons();
  result.scrollIntoView({ behavior: "smooth", block: "nearest" });
  showToast("连接成功，API 配置已可用。");
}

function showResultError(title, message, nextStep, status) {
  const result = elements["test-result"];
  result.className = "test-result is-error";
  elements["result-icon"].innerHTML = `<span data-icon="alert-triangle"></span>`;
  elements["result-kicker"].textContent = status ? `连接失败 · HTTP ${status}` : "连接失败";
  elements["result-title"].textContent = title;
  elements["result-message"].textContent = message;
  elements["result-meta"].innerHTML = "";
  elements["next-step"].classList.remove("is-hidden");
  elements["next-step-text"].textContent = nextStep;
  hydrateIcons();
  result.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function showToast(message) {
  window.clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  state.toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove("is-visible");
  }, 2800);
}

function truncate(value, maxLength) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1)}…`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
