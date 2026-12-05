"use strict";

const assert = require("node:assert/strict");
const model = require("../js/app-icon-model.js");

function runTests() {
  assert.equal(model.VERSION, 1);
  assert.equal(model.MAX_NAME_LENGTH, 20);
  assert.equal(model.STORAGE_KEY, "home-screen.app-icons.v1");

  assert.deepEqual(
    model.listApps().map((app) => ({
      id: app.id,
      defaultName: app.defaultName,
      imageId: app.imageId,
    })),
    [
      {
        id: "chat",
        defaultName: "对话",
        imageId: "app-icon-chat",
      },
      {
        id: "sms",
        defaultName: "短信",
        imageId: "app-icon-sms",
      },
      {
        id: "world-books",
        defaultName: "世界书",
        imageId: "app-icon-world-books",
      },
      {
        id: "settings",
        defaultName: "设置",
        imageId: "app-icon-settings",
      },
      {
        id: "memory",
        defaultName: "记忆",
        imageId: "app-icon-memory",
      },
      {
        id: "favorites",
        defaultName: "收藏",
        imageId: "app-icon-favorites",
      },
      {
        id: "self-profile",
        defaultName: "我",
        imageId: "app-icon-self-profile",
      },
    ],
  );

  const imageIds = model.listApps().map((app) => app.imageId);
  assert.equal(new Set(imageIds).size, imageIds.length);
  assert.equal(model.getApp("chat").defaultName, "对话");
  assert.equal(model.getApp(" missing "), null);
  assert.equal(model.imageIdFor("sms"), "app-icon-sms");
  assert.equal(model.imageIdFor("unknown"), "");

  const empty = model.createEmptyMetadata();
  assert.equal(empty.version, model.VERSION);
  assert.deepEqual(
    Object.keys(empty.apps),
    model.listApps().map((app) => app.id),
  );
  model.listApps().forEach((app) => {
    assert.deepEqual(empty.apps[app.id], {
      name: app.defaultName,
      imageId: "",
    });
  });

  const named = model.setAppName(empty, "chat", "  小   星  ");
  assert.equal(named.apps.chat.name, "小 星");
  assert.equal(empty.apps.chat.name, "对话");

  const withImage = model.setAppImage(
    named,
    "chat",
    " app-icon-chat ",
  );
  assert.equal(withImage.apps.chat.imageId, "app-icon-chat");
  assert.throws(
    () => model.setAppImage(withImage, "chat", "unstable-image-id"),
    /固定编号/,
  );
  assert.throws(
    () => model.setAppImage(withImage, "unknown", ""),
    /未知 APP/,
  );

  const resetImage = model.setAppImage(withImage, "chat", "");
  assert.equal(resetImage.apps.chat.imageId, "");
  assert.equal(resetImage.apps.chat.name, "小 星");

  assert.throws(() => model.validateAppName("   "), /不能为空/);
  assert.throws(
    () => model.validateAppName("一".repeat(model.MAX_NAME_LENGTH + 1)),
    /最多 20 个字符/,
  );
  assert.equal(
    model.validateAppName("一".repeat(model.MAX_NAME_LENGTH)),
    "一".repeat(model.MAX_NAME_LENGTH),
  );

  const emojiName = "😀".repeat(model.MAX_NAME_LENGTH + 3);
  assert.equal(
    model.countCharacters(emojiName),
    model.MAX_NAME_LENGTH + 3,
  );
  assert.equal(
    model.normalizeName(emojiName),
    "😀".repeat(model.MAX_NAME_LENGTH),
  );

  const normalized = model.normalizeMetadata({
    version: 99,
    apps: {
      chat: {
        name: "  聊天   伙伴 ",
        imageId: "app-icon-chat",
      },
      sms: {
        name: "   ",
        imageId: "wrong-image-id",
      },
      "world-books": {
        name: "书".repeat(30),
        imageId: "app-icon-world-books",
      },
      unknown: {
        name: "不应保留",
        imageId: "app-icon-chat",
      },
    },
  });
  assert.equal(normalized.version, model.VERSION);
  assert.equal(normalized.apps.chat.name, "聊天 伙伴");
  assert.equal(normalized.apps.chat.imageId, "app-icon-chat");
  assert.equal(normalized.apps.sms.name, "短信");
  assert.equal(normalized.apps.sms.imageId, "");
  assert.equal(
    normalized.apps["world-books"].name,
    "书".repeat(model.MAX_NAME_LENGTH),
  );
  assert.equal(normalized.apps.unknown, undefined);
  assert.equal(model.getAppState(normalized, "memory").name, "记忆");

  const partial = model.normalizeMetadata({
    chat: {
      name: "聊天",
      imageId: "app-icon-chat",
    },
  });
  assert.equal(partial.apps.chat.imageId, "app-icon-chat");
  assert.equal(partial.apps.settings.name, "设置");

  const resetName = model.setAppName(withImage, "chat", "对话");
  assert.equal(resetName.apps.chat.name, "对话");
  assert.equal(resetName.apps.chat.imageId, "app-icon-chat");

  console.log("app-icon-model tests passed");
}

runTests();
