"use strict";

const assert = require("node:assert/strict");
const {
  createCharacterEmotionParser,
  parseCharacterEmotion,
} = require("../js/character-emotion-parser");
const {
  normalizeState,
} = require("../js/character-emotion-context");
const sms = require("../js/sms-model");
global.window = globalThis;
require("../js/moments-reaction-client");
const moments = globalThis.PocketLabMomentsReactionClient;

function assertNoXmlMarkup(value, label) {
  assert.doesNotMatch(value, /<\s*\/?\s*(?:emotion|speech|thought)\b/i, label);
}

function runTests() {
  const splitOpeningTag = createCharacterEmotionParser();
  splitOpeningTag.push("<spee");
  splitOpeningTag.push("ch>第一行");
  const splitResult = splitOpeningTag.end();
  assert.equal(splitResult.speech, "第一行");

  const mixedOrder = createCharacterEmotionParser();
  mixedOrder.push("<thou");
  mixedOrder.push("ght>有点担心</tho");
  mixedOrder.push("ught><speech>我在</spee");
  mixedOrder.push("ch>\n<emotion>委");
  mixedOrder.push("屈</emotion>");
  const mixedResult = mixedOrder.end();
  assert.deepEqual(
    {
      emotion: mixedResult.emotion,
      speech: mixedResult.speech,
      thought: mixedResult.thought,
    },
    {
      emotion: "委屈",
      speech: "我在",
      thought: "有点担心",
    },
  );

  const truncatedClosingTag = createCharacterEmotionParser();
  truncatedClosingTag.push("<emotion>开心</emotion><speech>你好</spee");
  const truncatedResult = truncatedClosingTag.end();
  assert.equal(truncatedResult.emotion, "开心");
  assert.equal(truncatedResult.speech, "你好");
  assertNoXmlMarkup(truncatedResult.speech, "残缺结束标签不应进入气泡");

  const truncatedOpeningTag = createCharacterEmotionParser();
  truncatedOpeningTag.push("先到这里<spee");
  const openingResult = truncatedOpeningTag.end();
  assert.equal(openingResult.speech, "先到这里");
  assertNoXmlMarkup(openingResult.speech, "残缺开始标签不应进入气泡");

  assert.deepEqual(parseCharacterEmotion("旧式纯文本回复"), {
    emotion: "",
    speech: "旧式纯文本回复",
    thought: "",
    text: "旧式纯文本回复",
    complete: true,
  });
  assert.equal(normalizeState({ content: "没有 emotion 和 thought 的旧消息" }), null);

  const smsPrompt = sms.buildSmsPrompt("角色", "你还在吗？");
  const apologyPrompt = sms.buildApologyPrompt("角色");
  const momentPrompt = moments.buildMomentPrompt(
    { name: "角色" },
    { content: "今天的天气很好" },
  );
  for (const [label, prompt] of [
    ["短信回复", smsPrompt],
    ["道歉短信", apologyPrompt],
    ["朋友圈", momentPrompt],
  ]) {
    assert.ok(prompt, `${label}提示词不应为空`);
    assertNoXmlMarkup(prompt, `${label}提示词必须保持纯文本`);
  }

  console.log("Character emotion parser tests passed.");
}

runTests();
