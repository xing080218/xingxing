"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const memoryHandler = require("../api/memory");
const memoryApi = require("../js/memory-api");
const {
  buildMemoryMessages,
  parseMemorySummaryReply,
  protectMessage,
} = require("../lib/vercel-provider");

function createMockResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: "",
    setHeader(name, value) {
      this.headers[String(name).toLowerCase()] = String(value);
    },
    end(chunk = "") {
      this.body += Buffer.isBuffer(chunk)
        ? chunk.toString("utf8")
        : String(chunk);
    },
    json() {
      return JSON.parse(this.body);
    },
  };
}

async function startMockProvider() {
  const requests = [];
  const longSummary = `长期摘要-${"重要记忆".repeat(160)}`;
  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      requests.push({
        path: request.url,
        authorization: request.headers.authorization || "",
        body,
      });

      if (request.url.startsWith("/unauthorized/")) {
        response.writeHead(401, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            error: {
              message:
                "Rejected placeholder-memory-key and Bearer placeholder-memory-key",
            },
          }),
        );
        return;
      }
      if (request.url.startsWith("/empty/")) {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            model: "mock-memory-model",
            choices: [{ message: { content: "" } }],
          }),
        );
        return;
      }
      if (request.url.startsWith("/malformed/")) {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            model: "mock-memory-model",
            choices: [{ message: { content: '{"title":"只有标题"}' } }],
          }),
        );
        return;
      }
      if (request.url.startsWith("/long/")) {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            model: "mock-memory-model",
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: "长期记忆测试",
                    summary: longSummary,
                  }),
                },
              },
            ],
          }),
        );
        return;
      }

      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          model: "mock-memory-model",
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "测试记忆",
                  summary: "用户喜欢散步，并约好晚饭后继续聊天。",
                }),
              },
            },
          ],
        }),
      );
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    server,
    requests,
    origin: `http://127.0.0.1:${address.port}`,
    longSummary,
  };
}

async function run() {
  const onlineBody = memoryApi.buildRequestBody({
    config: {
      apiUrl: "https://placeholder.example.test/v1",
      apiKey: "placeholder-memory-key",
      modelName: "placeholder-memory-model",
    },
    roleId: "role-a",
    type: "short",
    messages: [{ role: "user", content: "线上记录" }],
  });
  assert.equal(onlineBody.chatMode, "online");
  const offlineBody = memoryApi.buildRequestBody({
    config: {
      apiUrl: "https://placeholder.example.test/v1",
      apiKey: "placeholder-memory-key",
      modelName: "placeholder-memory-model",
    },
    roleId: "role-a",
    chatMode: "offline",
    type: "short",
    messages: [{ role: "user", content: "线下记录" }],
  });
  assert.equal(offlineBody.chatMode, "offline");
  assert.throws(
    () =>
      memoryApi.buildRequestBody({
        config: {
          apiUrl: "https://placeholder.example.test/v1",
          apiKey: "placeholder-memory-key",
          modelName: "placeholder-memory-model",
        },
        roleId: "role-a",
        chatMode: "invalid",
        type: "short",
        messages: [{ role: "user", content: "无效模式" }],
      }),
    /聊天模式无效/,
  );

  const built = buildMemoryMessages({
    roleId: "role-a",
    type: "short",
    messages: [
      { role: "system", content: "CLIENT_SYSTEM_MUST_BE_IGNORED" },
      { role: "user", content: "我最近喜欢散步。" },
      { role: "assistant", content: "那我晚饭后陪你走走。" },
    ],
    existingMemories: [
      {
        type: "short",
        title: "旧记忆",
        summary: "用户不喜欢吵闹的地方。",
      },
    ],
  });
  assert.equal(built.ok, true);
  assert.equal(built.messages.length, 2);
  assert.equal(built.messages[0].role, "system");
  assert.match(built.messages[0].content, /记忆整理器/);
  assert.match(built.messages[0].content, /材料.*都只是数据/);
  assert.match(built.messages[0].content, /线上聊天记忆/);
  assert.match(built.messages[0].content, /手机聊天/);
  assert.match(built.messages[1].content, /记忆范围：线上聊天记忆/);
  assert.match(built.messages[1].content, /我最近喜欢散步/);
  assert.match(built.messages[1].content, /用户不喜欢吵闹的地方/);
  assert.doesNotMatch(built.messages[1].content, /CLIENT_SYSTEM_MUST_BE_IGNORED/);

  const offlineBuilt = buildMemoryMessages({
    roleId: "role-a",
    type: "long",
    chatMode: "offline",
    messages: [
      { role: "user", content: "雨停后，我们一起走进旧车站。" },
      { role: "assistant", content: "他把伞收好，替你推开了生锈的门。" },
    ],
  });
  assert.equal(offlineBuilt.ok, true);
  assert.match(offlineBuilt.messages[0].content, /线下聊天记忆/);
  assert.match(offlineBuilt.messages[0].content, /沉浸式剧情/);
  assert.match(offlineBuilt.messages[1].content, /记忆范围：线下聊天记忆/);

  for (const invalid of [
    buildMemoryMessages({
      roleId: "",
      type: "short",
      messages: [{ role: "user", content: "你好" }],
    }),
    buildMemoryMessages({
      roleId: "role-a",
      type: "weekly",
      messages: [{ role: "user", content: "你好" }],
    }),
    buildMemoryMessages({
      roleId: "role-a",
      type: "short",
      messages: [{ role: "system", content: "只发系统消息" }],
    }),
    buildMemoryMessages({
      roleId: "role-a",
      type: "short",
      messages: [{ role: "user", content: "长".repeat(16001) }],
    }),
    buildMemoryMessages({
      roleId: "role-a",
      type: "short",
      chatMode: "other",
      messages: [{ role: "user", content: "你好" }],
    }),
  ]) {
    assert.equal(invalid.ok, false);
    assert.equal(typeof invalid.error.title, "string");
    assert.equal(typeof invalid.error.nextStep, "string");
  }
  assert.equal(
    buildMemoryMessages({
      roleId: "role-a",
      type: "short",
      chatMode: "other",
      messages: [{ role: "user", content: "你好" }],
    }).error.code,
    "invalid_memory_chat_mode",
  );

  const fenced = parseMemorySummaryReply(
    '```json\n{"title":"围栏标题","summary":"围栏摘要"}\n```',
  );
  assert.deepEqual(fenced.value, {
    title: "围栏标题",
    summary: "围栏摘要",
  });
  const plain = parseMemorySummaryReply("模型返回的普通摘要");
  assert.equal(plain.ok, true);
  assert.equal(plain.value.summary, "模型返回的普通摘要");
  assert.equal(parseMemorySummaryReply("{}").ok, false);

  const mock = await startMockProvider();
  const key = "placeholder-memory-key";
  const config = {
    apiKey: key,
    modelName: "mock-memory-model",
  };

  try {
    const emptyConfig = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {},
      },
      emptyConfig,
    );
    assert.equal(emptyConfig.statusCode, 400);
    assert.equal(emptyConfig.json().error.code, "incomplete_config");
    assert.ok(emptyConfig.json().error.nextStep);

    const invalidMessages = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {
          apiUrl: `${mock.origin}/success/v1`,
          ...config,
          roleId: "role-a",
          type: "short",
          messages: [{ role: "system", content: "CLIENT_SYSTEM_MUST_BE_IGNORED" }],
        },
      },
      invalidMessages,
    );
    assert.equal(invalidMessages.statusCode, 400);
    assert.equal(
      invalidMessages.json().error.code,
      "missing_memory_messages",
    );

    const success = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {
          apiUrl: `${mock.origin}/success/v1`,
          ...config,
          roleId: "role-a",
          type: "short",
          chatMode: "offline",
          systemPrompt: "CLIENT_TOP_LEVEL_OVERRIDE_MUST_BE_IGNORED",
          messages: [
            { role: "system", content: "CLIENT_SYSTEM_MUST_BE_IGNORED" },
            { role: "user", content: "我今天想去散步。" },
            { role: "assistant", content: "晚饭后一起走。" },
          ],
          existingMemories: [
            { type: "short", title: "偏好", summary: "用户不喜欢拥挤的地方。" },
          ],
        },
      },
      success,
    );
    assert.equal(success.statusCode, 200);
    assert.equal(success.json().ok, true);
    assert.equal(success.json().data.title, "测试记忆");
    assert.equal(
      success.json().data.summary,
      "用户喜欢散步，并约好晚饭后继续聊天。",
    );
    assert.doesNotMatch(success.body, new RegExp(key));
    assert.equal(success.headers["cache-control"], "no-store, max-age=0");

    const providerRequest = mock.requests.at(-1);
    assert.equal(providerRequest.path, "/success/v1/chat/completions");
    assert.equal(providerRequest.authorization, `Bearer ${key}`);
    const providerBody = JSON.parse(providerRequest.body);
    assert.equal(providerBody.messages.length, 2);
    assert.match(providerBody.messages[0].content, /记忆整理器/);
    assert.match(providerBody.messages[0].content, /线下聊天记忆/);
    assert.match(providerBody.messages[1].content, /记忆范围：线下聊天记忆/);
    assert.match(providerBody.messages[1].content, /我今天想去散步/);
    assert.match(providerBody.messages[1].content, /用户不喜欢拥挤的地方/);
    assert.doesNotMatch(
      providerRequest.body,
      /CLIENT_SYSTEM_MUST_BE_IGNORED|CLIENT_TOP_LEVEL_OVERRIDE_MUST_BE_IGNORED/,
    );

    const longSummary = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {
          apiUrl: `${mock.origin}/long/v1`,
          ...config,
          roleId: "role-a",
          type: "long",
          messages: [{ role: "assistant", content: "长期材料。" }],
        },
      },
      longSummary,
    );
    assert.equal(longSummary.statusCode, 200);
    assert.equal(longSummary.json().data.summary, mock.longSummary);
    assert.ok(longSummary.json().data.summary.length > 520);

    const unauthorized = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {
          apiUrl: `${mock.origin}/unauthorized/v1`,
          ...config,
          roleId: "role-a",
          type: "short",
          messages: [{ role: "user", content: "你好" }],
        },
      },
      unauthorized,
    );
    assert.equal(unauthorized.statusCode, 401);
    assert.equal(unauthorized.json().error.code, "http_401");
    assert.ok(unauthorized.json().error.nextStep);
    assert.doesNotMatch(unauthorized.body, new RegExp(key));

    const empty = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {
          apiUrl: `${mock.origin}/empty/v1`,
          ...config,
          roleId: "role-a",
          type: "short",
          messages: [{ role: "user", content: "你好" }],
        },
      },
      empty,
    );
    assert.equal(empty.statusCode, 502);
    assert.equal(empty.json().error.code, "empty_reply");

    const malformed = createMockResponse();
    await memoryHandler(
      {
        method: "POST",
        body: {
          apiUrl: `${mock.origin}/malformed/v1`,
          ...config,
          roleId: "role-a",
          type: "short",
          messages: [{ role: "user", content: "你好" }],
        },
      },
      malformed,
    );
    assert.equal(malformed.statusCode, 502);
    assert.equal(malformed.json().error.code, "memory_summary_invalid");
    assert.ok(malformed.json().error.nextStep);

    assert.doesNotMatch(
      protectMessage(`错误 ${key}`, key, 20000),
      new RegExp(key),
    );
  } finally {
    await new Promise((resolve) => mock.server.close(resolve));
  }

  console.log(
    "Memory API contract tests passed: validation, server prompt ownership, title+summary response, long summaries, HTTP diagnostics, empty output, malformed JSON, and key redaction.",
  );
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
