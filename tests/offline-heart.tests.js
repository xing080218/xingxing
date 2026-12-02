"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  MAX_EMOTION_LENGTH,
  MAX_THOUGHT_LENGTH,
  buildOfflineHeartMessages,
  cleanText,
  parseOfflineHeartReply,
} = require("../lib/offline-heart");
const {
  applyHeartThoughtToMessages,
  createClient,
  redactSecrets,
} = require("../js/offline-heart-client");

const root = path.resolve(__dirname, "..");
const placeholderKey = "placeholder-offline-heart-key";

function createSuccessfulResponse(data = {}) {
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        ok: true,
        data: {
          emotion: "吃醋",
          thought: "她刚才提到别人，我有一点在意，但不能直接说出口。",
          ...data,
        },
      };
    },
  };
}

async function run() {
  const built = buildOfflineHeartMessages({
    roleId: "role-offline-1",
    characterName: "占位角色",
    persona: "角色外冷内热，不轻易承认在意。",
    userProfile: {
      name: "占位用户",
      persona: "用户和角色刚刚在雨里走回住处。",
    },
    worldBook: {
      name: "占位世界书",
      content: "这座城市终年多雨，夜晚的街道很安静。",
    },
    memoryContext: "角色记得用户不吃香菜。",
    messages: [
      { role: "user", content: "我们到家了。" },
      { role: "assistant", content: "她把伞靠在门边，没有马上开灯。" },
      { role: "assistant", content: "已被撤回的旧剧情", retracted: true },
      { role: "assistant", content: "失败剧情", failed: true },
    ],
    latestHeartThought: {
      emotion: "紧张",
      thought: "希望对方没有发现我一路都在看她。",
    },
    narrative:
      "雨水顺着窗沿落下。她替你收起外套，指尖停顿了一瞬，随后故意转身去倒热水。",
  });

  assert.equal(built.ok, true);
  assert.equal(built.messages.length, 2);
  const prompt = built.messages.map((message) => message.content).join("\n");
  assert.match(prompt, /占位角色/);
  assert.match(prompt, /角色外冷内热/);
  assert.match(prompt, /占位用户/);
  assert.match(prompt, /用户和角色刚刚在雨里走回住处/);
  assert.match(prompt, /占位世界书/);
  assert.match(prompt, /这座城市终年多雨/);
  assert.match(prompt, /角色记得用户不吃香菜/);
  assert.match(prompt, /我们到家了/);
  assert.match(prompt, /她把伞靠在门边/);
  assert.match(prompt, /希望对方没有发现我一路都在看她/);
  assert.match(prompt, /雨水顺着窗沿落下/);
  assert.match(prompt, /刚完成的线下剧情/);
  assert.doesNotMatch(prompt, /已被撤回的旧剧情|失败剧情/);
  assert.match(prompt, /只输出一个 JSON 对象/);

  const longPersona = "P".repeat(35000);
  const longUserProfile = "U".repeat(5000);
  const longWorldBook = "W".repeat(13000);
  const longContextResult = buildOfflineHeartMessages({
    roleId: "role-offline-long",
    characterName: "长篇角色",
    persona: longPersona,
    userProfile: {
      name: "长篇用户",
      persona: longUserProfile,
    },
    worldBook: {
      name: "长篇世界书",
      content: longWorldBook,
    },
    messages: [{ role: "assistant", content: "她合上了书。" }],
    narrative: "窗外下起了细雨。",
  });
  assert.equal(longContextResult.ok, true);
  const longContextPrompt = longContextResult.messages
    .map((message) => message.content)
    .join("\n");
  assert.ok(longContextPrompt.includes(longPersona));
  assert.ok(longContextPrompt.includes(longUserProfile));
  assert.ok(longContextPrompt.includes(longWorldBook));

  assert.deepEqual(parseOfflineHeartReply(
    '{"emotion":"开心","thought":"终于等到这句话了。"}',
  ), {
    ok: true,
    value: {
      emotion: "开心",
      thought: "终于等到这句话了。",
    },
  });
  assert.deepEqual(parseOfflineHeartReply(
    '```json\n{"emotion":"警觉","thought":"门外还有第二个人的脚步声。"}\n```',
  ).value, {
    emotion: "警觉",
    thought: "门外还有第二个人的脚步声。",
  });
  assert.equal(parseOfflineHeartReply("不是 JSON").ok, false);
  assert.equal(parseOfflineHeartReply('{"emotion":"","thought":"有想法"}').ok, false);
  assert.equal(parseOfflineHeartReply('{"emotion":"平静","thought":""}').ok, false);

  const capped = parseOfflineHeartReply(
    JSON.stringify({
      emotion: "情".repeat(MAX_EMOTION_LENGTH + 5),
      thought: "想".repeat(MAX_THOUGHT_LENGTH + 20),
    }),
  );
  assert.equal(capped.ok, true);
  assert.equal(Array.from(capped.value.emotion).length, MAX_EMOTION_LENGTH);
  assert.equal(Array.from(capped.value.thought).length, MAX_THOUGHT_LENGTH);
  assert.equal(cleanText("<thought>秘密</thought>"), "秘密");

  let requestPath = "";
  let requestBody = null;
  const client = createClient({
    fetchImpl: async (url, options) => {
      requestPath = url;
      requestBody = JSON.parse(options.body);
      return createSuccessfulResponse();
    },
  });
  const heart = await client.requestHeartThought({
    config: {
      apiUrl: "https://provider.example/v1",
      apiKey: placeholderKey,
      modelName: "placeholder-model",
    },
    roleId: "role-offline-1",
    messageId: "assistant-offline-1",
    characterName: "占位角色",
    persona: "角色人设",
    userProfile: { name: "占位用户", persona: "用户人设" },
    worldBook: { name: "占位世界书", content: "世界书内容" },
    memoryContext: "占位记忆",
    messages: [{ role: "assistant", content: "线下剧情" }],
    latestHeartThought: { emotion: "紧张", thought: "上一轮心声" },
    narrative: "她关上门，房间里只剩下雨声。",
  });
  assert.equal(requestPath, "/api/offline-heart");
  assert.equal(requestBody.apiKey, placeholderKey);
  assert.equal(requestBody.roleId, "role-offline-1");
  assert.equal(requestBody.messageId, "assistant-offline-1");
  assert.equal(requestBody.narrative, "她关上门，房间里只剩下雨声。");
  assert.equal(heart.emotion, "吃醋");
  assert.match(heart.thought, /不能直接说出口/);

  const secretMessage = `Bearer ${placeholderKey} failed`;
  assert.doesNotMatch(redactSecrets(secretMessage, placeholderKey), new RegExp(placeholderKey));
  const failingClient = createClient({
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      async json() {
        return {
          error: {
            title: `Failed ${placeholderKey}`,
            message: `Bearer ${placeholderKey}`,
            nextStep: `Remove ${placeholderKey}`,
          },
        };
      },
    }),
  });
  await assert.rejects(
    () =>
      failingClient.requestHeartThought({
        config: {
          apiUrl: "https://provider.example/v1",
          apiKey: placeholderKey,
          modelName: "placeholder-model",
        },
        roleId: "role-offline-1",
        messageId: "assistant-offline-1",
        characterName: "占位角色",
        persona: "角色人设",
        messages: [{ role: "assistant", content: "线下剧情" }],
        narrative: "她关上门。",
      }),
    (error) => {
      const visible = [
        error.message,
        error.apiError?.title,
        error.apiError?.nextStep,
      ].join("\n");
      assert.doesNotMatch(visible, new RegExp(placeholderKey));
      assert.match(visible, /已隐藏/);
      return true;
    },
  );

  const offlineMessage = {
    id: "assistant-offline-1",
    characterId: "role-offline-1",
    role: "assistant",
    chatMode: "offline",
    content: "她关上门，房间里只剩下雨声。",
    retracted: false,
    failed: false,
  };
  const applied = applyHeartThoughtToMessages(
    [offlineMessage],
    { emotion: "安静", thought: "她其实还想再说些什么。" },
    { roleId: "role-offline-1", messageId: "assistant-offline-1" },
  );
  assert.equal(applied.changed, true);
  assert.equal(offlineMessage.emotion, "安静");
  assert.equal(offlineMessage.thought, "她其实还想再说些什么。");

  for (const [label, messages, expected] of [
    [
      "role mismatch",
      [{ ...offlineMessage, characterId: "role-other" }],
      { roleId: "role-offline-1", messageId: "assistant-offline-1" },
    ],
    [
      "online message",
      [{ ...offlineMessage, chatMode: "online" }],
      { roleId: "role-offline-1", messageId: "assistant-offline-1" },
    ],
    [
      "retracted message",
      [{ ...offlineMessage, retracted: true }],
      { roleId: "role-offline-1", messageId: "assistant-offline-1" },
    ],
    [
      "missing message",
      [{ ...offlineMessage, id: "another-message" }],
      { roleId: "role-offline-1", messageId: "assistant-offline-1" },
    ],
  ]) {
    const result = applyHeartThoughtToMessages(
      messages,
      { emotion: "开心", thought: "不应写入" },
      expected,
    );
    assert.equal(result.changed, false, `${label} must not update`);
  }

  const appSource = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.match(appSource, /PocketLabOfflineHeartClient/);
  assert.match(appSource, /requestHeartThought\(request\)/);
  assert.match(appSource, /narrative:\s*assistantNarrative/);
  assert.match(appSource, /generateOfflineHeartThought\(offlineHeartRequest\)/);
  assert.match(appSource, /persistMessageSnapshot\(request\.roleId, records\)/);
  assert.doesNotMatch(
    appSource,
    /!\s*isOfflineChatMode\(message\.chatMode\)\s*&&/,
  );
  assert.doesNotMatch(
    appSource,
    /isOfflineChatMode\(requestMode\)\s*\?\s*requestBody\s*:/,
  );

  console.log("Offline heart tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
