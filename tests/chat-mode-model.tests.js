"use strict";

const assert = require("node:assert/strict");
const {
  OFFLINE_CHAT_MODE,
  ONLINE_CHAT_MODE,
  filterMessagesByChatMode,
  getHistoryPrefix,
  normalizeChatMode,
  normalizeOfflineText,
  renderOfflineNarrativeHtml,
} = require("../js/chat-mode-model");

assert.equal(normalizeChatMode(undefined), ONLINE_CHAT_MODE);
assert.equal(normalizeChatMode("unknown"), ONLINE_CHAT_MODE);
assert.equal(normalizeChatMode("OFFLINE"), OFFLINE_CHAT_MODE);
assert.equal(getHistoryPrefix("offline"), "[线下聊天]");
assert.equal(getHistoryPrefix("online"), "[线上聊天]");

const mixedMessages = [
  { id: "online-default", content: "旧消息" },
  { id: "online", chatMode: "online", content: "线上" },
  { id: "offline", chatMode: " Offline ", content: "线下" },
  { id: "unknown", chatMode: "other", content: "未知" },
];
assert.deepEqual(
  filterMessagesByChatMode(mixedMessages, "online").map((message) => message.id),
  ["online-default", "online", "unknown"],
);
assert.deepEqual(
  filterMessagesByChatMode(mixedMessages, "offline").map((message) => message.id),
  ["offline"],
);
assert.deepEqual(filterMessagesByChatMode(null, "offline"), []);

assert.equal(
  normalizeOfflineText("  ## Title\r\n\r\n\r\n```text\r\nHello\r\n```  "),
  "Title\n\nHello",
);
assert.equal(
  normalizeOfflineText("<speech>第一句。</speech>\n\n<thought>第二句。</thought>"),
  "第一句。\n\n第二句。",
);

const narrative = renderOfflineNarrativeHtml("她看着你，说：“走吧。”\n<script>alert(1)</script>");
assert.match(narrative, /offline-dialogue/);
assert.match(narrative, /alert\(1\)/);
assert.doesNotMatch(narrative, /<script>/);

console.log("Chat mode model tests passed.");
