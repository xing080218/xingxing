"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const {
  buildEndpoint,
  buildRequestBody,
  streamProvider,
} = require("../lib/chat-stream-provider");

function sse(data) {
  return `data: ${JSON.stringify(data)}\n\n`;
}

async function startMockStreamProvider() {
  const requests = [];
  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      requests.push({
        path: request.url,
        headers: { ...request.headers },
        body,
      });

      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
      });

      if (request.url.startsWith("/gemini/")) {
        response.write(
          sse({
            candidates: [
              {
                content: {
                  parts: [
                    { text: "hidden", thought: true },
                    { text: "Gemini " },
                  ],
                },
              },
            ],
          }),
        );
        response.write(
          sse({
            candidates: [
              {
                content: { parts: [{ text: "stream" }] },
                finishReason: "STOP",
              },
            ],
          }),
        );
        response.end();
        return;
      }

      if (request.url.startsWith("/claude/")) {
        response.write(
          sse({
            type: "content_block_delta",
            delta: { type: "thinking_delta", thinking: "hidden" },
          }),
        );
        response.write(
          sse({
            type: "content_block_delta",
            delta: { type: "text_delta", text: "Claude " },
          }),
        );
        response.write(
          sse({
            type: "content_block_delta",
            delta: { type: "text_delta", text: "stream" },
          }),
        );
        response.write(sse({ type: "message_stop" }));
        response.end();
        return;
      }

      response.write(
        sse({ choices: [{ delta: { content: "OpenAI " } }] }),
      );
      response.write(
        sse({
          choices: [{ delta: { content: "stream" }, finish_reason: "stop" }],
        }),
      );
      response.end("data: [DONE]\n\n");
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    server,
    requests,
    origin: `http://127.0.0.1:${server.address().port}`,
  };
}

async function run() {
  const mock = await startMockStreamProvider();
  try {
    assert.equal(
      buildEndpoint(
        {
          baseUrl: "https://generativelanguage.googleapis.com",
          apiProvider: "gemini",
          model: "gemini-test",
        },
        true,
      ),
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:streamGenerateContent?alt=sse",
    );

    const geminiBody = buildRequestBody(
      {
        apiProvider: "gemini",
        model: "gemini-test",
      },
      [
        { role: "system", content: "system rules" },
        { role: "user", content: "hello" },
      ],
      "gemini",
    );
    assert.equal(geminiBody.contents[0].role, "user");
    assert.equal(geminiBody.systemInstruction.parts[0].text, "system rules");

    const openAiDeltas = [];
    const openAi = await streamProvider({
      config: {
        apiProvider: "openai",
        baseUrl: `${mock.origin}/openai`,
        apiKey: "placeholder-openai-key",
        model: "openai-test",
      },
      messages: [{ role: "user", content: "hello" }],
      onDelta: (delta) => openAiDeltas.push(delta),
    });
    assert.equal(openAi.text, "OpenAI stream");
    assert.deepEqual(openAiDeltas, ["OpenAI ", "stream"]);
    assert.equal(openAi.protocol, "chat");
    assert.equal(
      mock.requests.at(-1).headers.authorization,
      "Bearer placeholder-openai-key",
    );

    const geminiDeltas = [];
    const gemini = await streamProvider({
      config: {
        apiProvider: "gemini",
        baseUrl: `${mock.origin}/gemini/v1beta`,
        apiKey: "placeholder-gemini-key",
        model: "gemini-test",
      },
      messages: [{ role: "user", content: "hello" }],
      onDelta: (delta) => geminiDeltas.push(delta),
    });
    assert.equal(gemini.text, "Gemini stream");
    assert.deepEqual(geminiDeltas, ["Gemini ", "stream"]);
    assert.equal(gemini.protocol, "gemini");
    const geminiRequest = mock.requests.at(-1);
    assert.match(geminiRequest.path, /:streamGenerateContent\?alt=sse$/);
    assert.equal(geminiRequest.headers["x-goog-api-key"], "placeholder-gemini-key");
    assert.equal(geminiRequest.headers.authorization, undefined);

    const claudeDeltas = [];
    const claude = await streamProvider({
      config: {
        apiProvider: "claude",
        baseUrl: `${mock.origin}/claude`,
        apiKey: "placeholder-claude-key",
        model: "claude-test",
      },
      messages: [{ role: "user", content: "hello" }],
      onDelta: (delta) => claudeDeltas.push(delta),
    });
    assert.equal(claude.text, "Claude stream");
    assert.deepEqual(claudeDeltas, ["Claude ", "stream"]);
    assert.equal(claude.protocol, "claude");
    const claudeRequest = mock.requests.at(-1);
    assert.equal(claudeRequest.path, "/claude/v1/messages");
    assert.equal(claudeRequest.headers["x-api-key"], "placeholder-claude-key");
    assert.equal(claudeRequest.headers["anthropic-version"], "2023-06-01");
    assert.equal(claudeRequest.headers.authorization, undefined);
  } finally {
    await new Promise((resolve) => mock.server.close(resolve));
  }

  console.log("Chat stream provider tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
