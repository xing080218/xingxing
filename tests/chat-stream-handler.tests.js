"use strict";

const assert = require("node:assert/strict");
const {
  OFFLINE_OUTPUT_RULES,
  XML_OUTPUT_RULES,
  normalizeMessages,
} = require("../lib/chat-stream-handler");

const baseBody = {
  messages: [{ role: "user", content: "hello" }],
};
const onlineMessages = normalizeMessages(baseBody);
const offlineMessages = normalizeMessages({
  ...baseBody,
  chatMode: "offline",
});

assert.match(onlineMessages[0].content, /<emotion>/);
assert.match(onlineMessages[0].content, /<speech>/);
assert.doesNotMatch(offlineMessages[0].content, /<emotion>/);
assert.doesNotMatch(offlineMessages[0].content, /<speech>/);
assert.match(offlineMessages[0].content, /线下沉浸叙事模式/);
assert.match(XML_OUTPUT_RULES, /<thought>/);
assert.match(OFFLINE_OUTPUT_RULES, /不要输出 XML/);

const customMessages = normalizeMessages(
  { ...baseBody, messages: [] },
  "",
  "custom rules",
);
assert.equal(customMessages[0].content, "custom rules");

console.log("Chat stream handler tests passed.");
