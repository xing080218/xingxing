"use strict";

const assert = require("node:assert/strict");
const {
  buildSnippet,
  getMessageText,
  searchMessages,
} = require("../js/chat-history-search-model");

const roleId = "role-alpha";
const messages = [
  {
    id: "user-1",
    characterId: roleId,
    role: "user",
    content: "我们明天去海边看日出吧",
    chatMode: "online",
    createdAt: 100,
    order: 1,
  },
  {
    id: "assistant-1",
    characterId: roleId,
    role: "assistant",
    content: "完整回复里也提到海边",
    speech: "我会准备好海边的东西。",
    thought: "不能让对方失望",
    chatMode: "online",
    createdAt: 200,
    order: 2,
  },
  {
    id: "offline-1",
    characterId: roleId,
    role: "assistant",
    content: "海边风掠过窗沿，潮声越来越近。",
    speech: "不该覆盖线下正文",
    chatMode: "offline",
    createdAt: 300,
    order: 3,
  },
  {
    id: "retracted-1",
    characterId: roleId,
    role: "assistant",
    content: "这条海边消息已经撤回",
    chatMode: "online",
    retracted: true,
    createdAt: 400,
    order: 4,
  },
  {
    id: "other-role-1",
    characterId: "role-beta",
    role: "assistant",
    content: "另一个角色的海边记录",
    chatMode: "online",
    createdAt: 500,
    order: 1,
  },
  {
    id: "user-2",
    characterId: roleId,
    role: "user",
    content: "HELLO from the shore",
    chatMode: "online",
    createdAt: 50,
    order: 5,
  },
  {
    id: "system-1",
    characterId: roleId,
    role: "system",
    content: "海边系统提示",
    chatMode: "online",
    createdAt: 600,
    order: 6,
  },
];

assert.equal(
  getMessageText(messages[1]),
  "我会准备好海边的东西。",
);
assert.equal(
  getMessageText(messages[2]),
  "海边风掠过窗沿，潮声越来越近。",
);
assert.equal(getMessageText(messages[3]), "");
assert.equal(getMessageText(messages[6]), "");

const chineseResult = searchMessages(messages, "海边", { roleId });
assert.equal(chineseResult.query, "海边");
assert.equal(chineseResult.total, 3);
assert.deepEqual(
  chineseResult.items.map((item) => item.id),
  ["offline-1", "assistant-1", "user-1"],
);
assert.equal(chineseResult.items[0].chatMode, "offline");
assert.equal(chineseResult.items[1].chatMode, "online");

const caseInsensitiveResult = searchMessages(messages, "hello", { roleId });
assert.deepEqual(
  caseInsensitiveResult.items.map((item) => item.id),
  ["user-2"],
);

const trimmedResult = searchMessages(messages, "  HELLO  ", { roleId });
assert.equal(trimmedResult.query, "HELLO");
assert.equal(trimmedResult.total, 1);

assert.equal(
  searchMessages(messages, "海边").total,
  4,
  "不传 roleId 时应搜索全部有效消息",
);
assert.equal(
  searchMessages(messages, "海边", { roleId }).items.some(
    (item) => item.id === "retracted-1",
  ),
  false,
);
assert.equal(searchMessages(messages, "   ", { roleId }).total, 0);
assert.equal(searchMessages(messages, "海边", { roleId, limit: 1 }).items.length, 1);
assert.equal(searchMessages(messages, "海边", { roleId, limit: 1 }).total, 3);

const longText =
  "开头".repeat(40) + "关键词" + "结尾".repeat(80);
const snippet = buildSnippet(longText, "关键词", 40);
assert.ok(snippet.includes("关键词"));
assert.ok(snippet.startsWith("…"));
assert.ok(snippet.endsWith("…"));
assert.ok(Array.from(snippet).length <= 42);

assert.equal(
  buildSnippet("短消息", "消息", 20),
  "短消息",
);

console.log("Chat history search model tests passed.");
