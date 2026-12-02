"use strict";

const assert = require("node:assert/strict");
const client = require("../js/moments-thread-client-v2.js");

const CHARACTER_ID = "character-thread-test";
const MOMENT_ID = "moment-thread-test";
const IMAGE_ID = "photo-secret-id";

function createCharacter() {
  return {
    id: CHARACTER_ID,
    name: "林星",
    persona: "她会认真听我说话，并记得我们的约定。",
  };
}

function createMoment() {
  return {
    id: MOMENT_ID,
    content: "今天的风很舒服。",
    imageIds: [IMAGE_ID, "another-photo-id"],
    createdAt: 100,
    updatedAt: 100,
  };
}

function createInteraction() {
  return {
    characterId: CHARACTER_ID,
    characterName: "林星",
    comment: "我也觉得今天很适合散步。",
    status: "sent",
    replies: [
      {
        id: "user-reply-1",
        author: "user",
        content: "那我们下次一起去吧。",
        status: "sent",
        replyToId: "",
        createdAt: 200,
        updatedAt: 200,
      },
      {
        id: "character-reply-old",
        author: "character",
        content: "好呀，我会记得。",
        status: "sent",
        replyToId: "user-reply-old",
        createdAt: 210,
        updatedAt: 210,
      },
    ],
  };
}

function buildOptions(overrides = {}) {
  return {
    config: {
      apiUrl: "https://placeholder.example/v1",
      apiKey: "placeholder-api-key",
      modelName: "placeholder-model",
    },
    character: createCharacter(),
    moment: createMoment(),
    interaction: createInteraction(),
    userReply: createInteraction().replies[0],
    messages: [
      {
        role: "user",
        content: "最近工作有点忙。",
      },
      {
        role: "assistant",
        content: "<speech>那你要记得休息。</speech><thought>隐藏内容</thought>",
        speech: "那你要记得休息。",
      },
      {
        role: "user",
        content: "已经被撤回的消息",
        retracted: true,
      },
      {
        role: "assistant",
        content: "生成失败的消息",
        error: { message: "failed" },
      },
    ],
    worldBook: {
      name: "星海世界",
      content: "这里有一条只在世界书中出现的规则。",
    },
    userProfile: {
      name: "我",
      persona: "我喜欢散步，也喜欢安静地聊天。",
    },
    memoryContext: "短期记忆：我们约好周末散步。",
    ...overrides,
  };
}

function testPlainTextParsingAndPromptSafety() {
  const parsed = client.normalizePlainReply(
    "<emotion>开心</emotion>\n<speech>好呀，明天见。</speech>\n<thought>不要直接说出这句话。</thought>",
  );
  assert.equal(parsed, "好呀，明天见。");
  assert.equal(
    client.normalizePlainReply('{"content":"这是 JSON 回复。"}'),
    "这是 JSON 回复。",
  );
  assert.equal(
    client.normalizePlainReply("  “这是带引号的回复。”  "),
    "这是带引号的回复。",
  );
  assert.equal(
    client.normalizePlainReply("<speech>第一行\n\n第二行</speech>"),
    "第一行\n第二行",
  );

  const body = client.buildRequestBody(buildOptions());
  const serialized = JSON.stringify(body);
  assert.equal(body.apiUrl, "https://placeholder.example/v1");
  assert.equal(body.apiKey, "placeholder-api-key");
  assert.equal(body.modelName, "placeholder-model");
  assert.equal(body.roleId, CHARACTER_ID);
  assert.equal(body.characterName, "林星");
  assert.match(body.persona, /认真听我说话/);
  assert.match(body.memoryContext, /周末散步/);
  assert.equal(body.worldBook.name, "星海世界");
  assert.match(body.worldBook.content, /世界书/);
  assert.equal(body.userProfile.name, "我");
  assert.match(body.userProfile.persona, /喜欢散步/);
  assert.match(JSON.stringify(body.messages), /最近工作有点忙/);
  assert.match(JSON.stringify(body.messages), /那你要记得休息/);
  assert.doesNotMatch(serialized, new RegExp(IMAGE_ID));
  assert.doesNotMatch(serialized, /data:image|base64|Blob/iu);
  assert.doesNotMatch(serialized, /已经被撤回|生成失败/);
  assert.match(JSON.stringify(body.messages), /2 张照片/);
}

function testRequestValidationAndResponseGeneration() {
  assert.throws(
    () =>
      client.buildRequestBody(
        buildOptions({
          config: {
            apiUrl: "",
            apiKey: "",
            modelName: "",
          },
        }),
      ),
    /API/iu,
  );
  assert.throws(
    () =>
      client.buildRequestBody(
        buildOptions({
          character: { id: CHARACTER_ID, name: "", persona: "" },
        }),
      ),
    /角色/iu,
  );
  const longPersona = "P".repeat(35000);
  const longUserProfile = "U".repeat(5000);
  const longWorldBook = "W".repeat(13000);
  const longBody = client.buildRequestBody(
    buildOptions({
      character: {
        ...createCharacter(),
        persona: longPersona,
      },
      userProfile: {
        name: "我",
        persona: longUserProfile,
      },
      worldBook: {
        name: "星海世界",
        content: longWorldBook,
      },
    }),
  );
  assert.equal(longBody.persona, longPersona);
  assert.equal(longBody.userProfile.persona, longUserProfile);
  assert.equal(longBody.worldBook.content, longWorldBook);
}

async function testGenerateReplyUsesPlainTextEndpoint() {
  const originalFetch = globalThis.fetch;
  let request = null;
  globalThis.fetch = async (url, init) => {
    request = {
      url,
      init,
      body: JSON.parse(String(init?.body || "{}")),
    };
    return new Response(
      JSON.stringify({
        ok: true,
        content:
          "<emotion>开心</emotion><speech>明天见，我会记得带伞。</speech><thought>不能让对方淋雨。</thought>",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  };

  try {
    const result = await client.generateReply(buildOptions());
    assert.equal(result.content, "明天见，我会记得带伞。");
    assert.equal(request.url, "/api/chat");
    assert.equal(request.body.roleId, CHARACTER_ID);
    assert.equal(request.body.apiKey, "placeholder-api-key");
    assert.doesNotMatch(
      JSON.stringify(request.body),
      new RegExp(IMAGE_ID),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function testCharacterMomentPrompt() {
  const characterMoment = {
    ...createMoment(),
    authorType: "character",
    authorId: CHARACTER_ID,
    authorName: "林星",
  };
  const authorThread = {
    ...createInteraction(),
    comment: "",
  };
  const userReply = authorThread.replies[0];
  const body = client.buildRequestBody(
    buildOptions({
      moment: characterMoment,
      interaction: authorThread,
      userReply,
    }),
  );
  const prompt = body.messages.at(-1)?.content || "";

  assert.match(prompt, /你发布的一条朋友圈/u);
  assert.match(prompt, /今天的风很舒服。/u);
  assert.match(prompt, /那我们下次一起去吧。/u);
  assert.match(prompt, /只输出一条纯文本回复/u);
  assert.doesNotMatch(prompt, /你在评论区的原评论/u);
}

async function runTests() {
  testPlainTextParsingAndPromptSafety();
  testRequestValidationAndResponseGeneration();
  testCharacterMomentPrompt();
  await testGenerateReplyUsesPlainTextEndpoint();
  console.log("Moments thread client tests passed.");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
