"use strict";

const assert = require("node:assert/strict");
const client = require("../js/moments-generation-client.js");

function createCharacter() {
  return {
    id: "character-placeholder",
    name: "占位角色",
    persona: "只用于自动测试的角色人设。",
  };
}

function createConfig() {
  return {
    apiUrl: "https://placeholder.example/v1",
    apiKey: "your-api-key",
    modelName: "placeholder-model",
  };
}

async function testRecentContextIsFilteredAndLimited() {
  const messages = Array.from({ length: 25 }, (_, index) => ({
    id: `message-${index}`,
    role: index % 2 ? "assistant" : "user",
    content: `正文-${index}`,
    speech: index % 2 ? `角色发言-${index}` : "",
    thought: index % 2 ? `不应进入朋友圈上下文-${index}` : "",
  }));
  messages.splice(3, 0, {
    id: "retracted",
    role: "assistant",
    content: "撤回消息",
    retracted: true,
  });
  messages.splice(7, 0, {
    id: "failed",
    role: "assistant",
    content: "失败消息",
    failed: true,
  });
  messages.splice(11, 0, {
    id: "empty",
    role: "user",
    content: "   ",
  });

  const context = client.buildRecentContext(messages);
  assert.equal(context.length, client.MAX_HISTORY_MESSAGES);
  assert.equal(context[0].content, "角色发言-5");
  assert.equal(context.at(-1).content, "正文-24");
  assert.ok(
    context.every(
      (message) =>
        !/撤回消息|失败消息|不应进入朋友圈上下文/u.test(message.content),
    ),
  );
  const assistant = context.find(
    (message) => message.content === "角色发言-23",
  );
  assert.deepEqual(assistant, {
    role: "assistant",
    content: "角色发言-23",
  });
}

function testRequestContainsIsolatedCharacterContext() {
  const character = createCharacter();
  const body = client.buildRequestBody({
    character,
    config: createConfig(),
    messages: [
      { role: "user", content: "最近聊到散步。" },
      { role: "assistant", speech: "我记得那条路。" },
    ],
    worldBook: {
      name: "占位世界书",
      content: "占位世界规则。",
    },
    userProfile: {
      name: "占位用户",
      persona: "占位用户资料。",
    },
    memoryContext: `记忆-${"甲".repeat(client.MAX_MEMORY_CONTEXT_LENGTH)}`,
  });

  assert.equal(body.roleId, character.id);
  assert.equal(body.characterName, character.name);
  assert.equal(body.persona, character.persona);
  assert.equal(body.worldBook.name, "占位世界书");
  assert.equal(body.userProfile.name, "占位用户");
  assert.equal(
    Array.from(body.memoryContext).length,
    client.MAX_MEMORY_CONTEXT_LENGTH,
  );
  assert.deepEqual(body.messages.slice(0, 2), [
    { role: "user", content: "最近聊到散步。" },
    { role: "assistant", content: "我记得那条路。" },
  ]);
  assert.match(body.messages.at(-1).content, /只输出朋友圈正文/u);

  assert.throws(
    () =>
      client.buildRequestBody({
        character,
        config: { ...createConfig(), apiKey: "" },
      }),
    /缺少 API 地址、API Key 或模型名/u,
  );
  assert.throws(
    () =>
      client.buildRequestBody({
        character: { ...character, persona: "" },
        config: createConfig(),
      }),
    /角色人设为空/u,
  );
}

function testPostNormalizationIsPlainTextAndLimited() {
  assert.equal(
    client.normalizePost(
      "<emotion>开心</emotion><speech>今天的风很轻。</speech><thought>不要显示这句。</thought>",
      "占位角色",
    ),
    "今天的风很轻。",
  );
  assert.equal(
    client.normalizePost(
      "```json\n{\"content\":\"把生活写成一首短诗。\"}\n```",
      "占位角色",
    ),
    "把生活写成一首短诗。",
  );
  assert.equal(
    client.normalizePost(
      "占位角色：\n\n## 今天的记录\n\n- 第一行\n- 第二行",
      "占位角色",
    ),
    "今天的记录\n第一行\n第二行",
  );
  assert.equal(
    Array.from(
      client.normalizePost("😀".repeat(client.MAX_POST_LENGTH + 30)),
    ).length,
    client.MAX_POST_LENGTH,
  );
}

async function testGenerateMomentUsesChatEndpoint() {
  const originalFetch = globalThis.fetch;
  const originalEmotionContext =
    globalThis.PocketLabCharacterEmotionContext;
  let request = null;

  globalThis.PocketLabCharacterEmotionContext = {
    async enrichRequest(body) {
      return {
        ...body,
        characterState: { emotion: "平静", thought: "测试注入。" },
      };
    },
  };
  globalThis.fetch = async (url, options) => {
    request = {
      url,
      options,
      body: JSON.parse(options.body),
    };
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          ok: true,
          reply: "<emotion>平静</emotion><speech>晚安。</speech>",
        };
      },
    };
  };

  try {
    const result = await client.generateMoment({
      character: createCharacter(),
      config: createConfig(),
    });
    assert.equal(result.content, "晚安。");
    assert.equal(request.url, "/api/chat");
    assert.equal(request.options.method, "POST");
    assert.equal(request.options.credentials, "same-origin");
    assert.equal(request.body.apiKey, "your-api-key");
    assert.equal(request.body.characterState.emotion, "平静");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.PocketLabCharacterEmotionContext = originalEmotionContext;
  }
}

async function runTests() {
  await testRecentContextIsFilteredAndLimited();
  testRequestContainsIsolatedCharacterContext();
  testPostNormalizationIsPlainTextAndLimited();
  await testGenerateMomentUsesChatEndpoint();
  console.log("Moments generation client tests passed.");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
