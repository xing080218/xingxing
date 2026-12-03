"use strict";

const assert = require("node:assert/strict");
const {
  buildProviderHeaders,
  buildProviderRequestBody,
  extractProviderError,
  extractProviderStreamText,
  extractProviderText,
  getProviderLabel,
  normalizeApiProvider,
  providerStreamEventMarksCompletion,
  resolveProviderEndpoint,
} = require("../lib/provider-protocol");

assert.equal(normalizeApiProvider(undefined), "openai");
assert.equal(normalizeApiProvider("GEMINI OAI"), "gemini-oai");
assert.equal(normalizeApiProvider("anthropic"), "claude");
assert.equal(normalizeApiProvider("gemini native"), "gemini");
assert.match(getProviderLabel("claude"), /Claude/);

assert.deepEqual(
  (() => {
    const { endpoint, protocol, apiProvider } = resolveProviderEndpoint({
      apiUrl: "https://api.example.com",
      apiProvider: "openai",
      modelName: "gpt-test",
    });
    return { endpoint, protocol, apiProvider };
  })(),
  {
    endpoint: "https://api.example.com/v1/chat/completions",
    protocol: "chat",
    apiProvider: "openai",
  },
);

assert.equal(
  resolveProviderEndpoint({
    apiUrl: "https://api.example.com/v1/responses",
    apiProvider: "openai",
    modelName: "gpt-test",
  }).protocol,
  "responses",
);

assert.equal(
  resolveProviderEndpoint({
    apiUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiProvider: "gemini-oai",
    modelName: "gemini-test",
  }).endpoint,
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
);

assert.equal(
  resolveProviderEndpoint({
    apiUrl: "https://generativelanguage.googleapis.com/v1beta",
    apiProvider: "gemini",
    modelName: "gemini-2.5-flash",
  }).endpoint,
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
);

assert.equal(
  resolveProviderEndpoint({
    apiUrl: "https://generativelanguage.googleapis.com",
    apiProvider: "gemini",
    modelName: "gemini-2.5-flash",
    stream: true,
  }).endpoint,
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse",
);

assert.equal(
  resolveProviderEndpoint({
    apiUrl: "https://api.anthropic.com",
    apiProvider: "claude",
    modelName: "claude-test",
  }).endpoint,
  "https://api.anthropic.com/v1/messages",
);

const openAiHeaders = buildProviderHeaders({
  apiProvider: "openai",
  apiKey: "placeholder-key",
});
assert.equal(openAiHeaders.Authorization, "Bearer placeholder-key");
assert.equal("x-api-key" in openAiHeaders, false);

const geminiHeaders = buildProviderHeaders({
  apiProvider: "gemini",
  apiKey: "placeholder-key",
});
assert.equal(geminiHeaders["x-goog-api-key"], "placeholder-key");
assert.equal("Authorization" in geminiHeaders, false);

const claudeHeaders = buildProviderHeaders({
  apiProvider: "claude",
  apiKey: "placeholder-key",
});
assert.equal(claudeHeaders["x-api-key"], "placeholder-key");
assert.equal(claudeHeaders["anthropic-version"], "2023-06-01");
assert.equal("Authorization" in claudeHeaders, false);

const messages = [
  { role: "system", content: "system rules" },
  { role: "user", content: "hello" },
  { role: "assistant", content: "hi" },
];

const openAiBody = buildProviderRequestBody({
  apiProvider: "openai",
  protocol: "chat",
  modelName: "gpt-test",
  messages,
  stream: false,
});
assert.equal(openAiBody.model, "gpt-test");
assert.equal(openAiBody.messages[0].role, "system");
assert.equal(openAiBody.stream, false);

const geminiBody = buildProviderRequestBody({
  apiProvider: "gemini",
  modelName: "gemini-test",
  messages,
});
assert.equal(geminiBody.systemInstruction.parts[0].text, "system rules");
assert.deepEqual(
  geminiBody.contents.map((item) => item.role),
  ["user", "model"],
);
assert.equal("model" in geminiBody, false);

const claudeBody = buildProviderRequestBody({
  apiProvider: "claude",
  modelName: "claude-test",
  messages,
});
assert.equal(claudeBody.system, "system rules");
assert.equal(claudeBody.max_tokens, 4096);
assert.deepEqual(
  claudeBody.messages.map((item) => item.role),
  ["user", "assistant"],
);

assert.equal(
  extractProviderText(
    {
      candidates: [
        {
          content: {
            parts: [
              { text: "hidden", thought: true },
              { text: "visible answer" },
            ],
          },
        },
      ],
    },
    "gemini",
  ),
  "visible answer",
);

assert.equal(
  extractProviderText(
    {
      content: [
        { type: "thinking", thinking: "hidden" },
        { type: "text", text: "visible answer" },
      ],
    },
    "claude",
  ),
  "visible answer",
);

assert.equal(
  extractProviderStreamText(
    {
      type: "content_block_delta",
      delta: { type: "text_delta", text: "stream text" },
    },
    "claude",
  ),
  "stream text",
);
assert.equal(
  extractProviderStreamText(
    {
      type: "content_block_delta",
      delta: { type: "thinking_delta", thinking: "hidden" },
    },
    "claude",
  ),
  "",
);
assert.equal(
  providerStreamEventMarksCompletion(
    {
      candidates: [{ finishReason: "STOP" }],
    },
    "gemini",
  ),
  true,
);
assert.equal(
  providerStreamEventMarksCompletion({ type: "message_stop" }, "claude"),
  true,
);
assert.equal(
  extractProviderError({
    error: { message: "provider rejected request" },
  }),
  "provider rejected request",
);

console.log("Provider protocol tests passed.");
