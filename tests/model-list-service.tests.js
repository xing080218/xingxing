"use strict";

const assert = require("node:assert/strict");
const {
  removeAuthenticationHeaders,
} = require("../lib/provider-node-transport");
const {
  MODEL_LIST_TIMEOUT_MS,
  buildModelListHeaders,
  extractModelIds,
  fetchModelList,
  resolveModelListEndpoint,
} = require("../lib/model-list-service");

const API_KEY = "placeholder-model-list-key";

function assertNoApiKey(value) {
  assert.doesNotMatch(JSON.stringify(value), new RegExp(API_KEY));
  assert.doesNotMatch(JSON.stringify(value), /Bearer\s+placeholder/i);
}

function createRequestRecorder(result) {
  const calls = [];
  return {
    calls,
    requestWithRecovery: async (options) => {
      calls.push(options);
      return result;
    },
  };
}

async function run() {
  assert.equal(MODEL_LIST_TIMEOUT_MS, 20000);

  assert.equal(
    resolveModelListEndpoint({
      apiUrl: "https://api.example.test/v1",
      apiProvider: "openai",
    }).endpoint,
    "https://api.example.test/v1/models",
  );
  assert.equal(
    resolveModelListEndpoint({
      apiUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiProvider: "gemini-oai",
    }).endpoint,
    "https://generativelanguage.googleapis.com/v1beta/openai/models",
  );
  assert.equal(
    resolveModelListEndpoint({
      apiUrl: "https://generativelanguage.googleapis.com/v1beta",
      apiProvider: "gemini",
    }).endpoint,
    "https://generativelanguage.googleapis.com/v1beta/models",
  );
  assert.equal(
    resolveModelListEndpoint({
      apiUrl: "https://api.anthropic.com",
      apiProvider: "claude",
    }).endpoint,
    "https://api.anthropic.com/v1/models",
  );
  assert.equal(
    resolveModelListEndpoint({
      apiUrl: "https://proxy.example.test/custom/models",
      apiProvider: "openai",
    }).endpoint,
    "https://proxy.example.test/custom/models",
  );
  assert.throws(
    () =>
      resolveModelListEndpoint({
        apiUrl: "file:///tmp/models",
        apiProvider: "openai",
      }),
    /只支持/,
  );

  const openAiHeaders = buildModelListHeaders({
    apiProvider: "openai",
    apiKey: API_KEY,
  });
  assert.equal(openAiHeaders.Authorization, `Bearer ${API_KEY}`);
  assert.equal(openAiHeaders.Accept, "application/json");
  assert.equal("Content-Type" in openAiHeaders, false);

  const geminiHeaders = buildModelListHeaders({
    apiProvider: "gemini",
    apiKey: API_KEY,
  });
  assert.equal(geminiHeaders["x-goog-api-key"], API_KEY);
  assert.equal("Authorization" in geminiHeaders, false);

  const claudeHeaders = buildModelListHeaders({
    apiProvider: "claude",
    apiKey: API_KEY,
  });
  assert.equal(claudeHeaders["x-api-key"], API_KEY);
  assert.equal(claudeHeaders["anthropic-version"], "2023-06-01");
  assert.equal("Authorization" in claudeHeaders, false);

  assert.deepEqual(
    extractModelIds({
      data: [
        { id: "z-model" },
        { id: "a-model" },
        { id: "z-model" },
        { id: "" },
        "m-string",
      ],
    }),
    ["a-model", "m-string", "z-model"],
  );
  assert.deepEqual(
    extractModelIds({
      models: [
        { name: "models/gemini-2.5-pro" },
        { name: "models/gemini-2.5-flash" },
      ],
    }),
    ["gemini-2.5-flash", "gemini-2.5-pro"],
  );

  const successRecorder = createRequestRecorder({
    ok: true,
    statusCode: 200,
    body: JSON.stringify({
      data: [{ id: "placeholder-model-b" }, { id: "placeholder-model-a" }],
    }),
  });
  const success = await fetchModelList(
    {
      apiUrl: "https://api.example.test/v1",
      apiKey: API_KEY,
      apiProvider: "openai",
    },
    { requestWithRecovery: successRecorder.requestWithRecovery },
  );
  assert.equal(success.status, 200);
  assert.equal(success.payload.ok, true);
  assert.equal(success.payload.count, 2);
  assert.deepEqual(success.payload.models, [
    "placeholder-model-a",
    "placeholder-model-b",
  ]);
  assert.equal(success.payload.endpointPath, "/v1/models");
  assert.equal(successRecorder.calls.length, 1);
  assert.equal(successRecorder.calls[0].method, "GET");
  assert.equal(
    successRecorder.calls[0].url,
    "https://api.example.test/v1/models",
  );
  assert.equal(
    successRecorder.calls[0].headers.Authorization,
    `Bearer ${API_KEY}`,
  );
  assert.deepEqual(successRecorder.calls[0].secrets, [API_KEY]);

  for (const [status, expectedCode, expectedText] of [
    [401, "http_401", /拒绝/],
    [404, "http_404", /没有找到模型列表接口/],
    [429, "http_429", /限制|限流/],
    [503, "http_503", /暂时/],
  ]) {
    const recorder = createRequestRecorder({
      ok: true,
      statusCode: status,
      body: JSON.stringify({
        error: {
          message: `Rejected ${API_KEY} with Bearer ${API_KEY}`,
        },
      }),
    });
    const result = await fetchModelList(
      {
        apiUrl: "https://api.example.test/v1",
        apiKey: API_KEY,
        apiProvider: "openai",
      },
      { requestWithRecovery: recorder.requestWithRecovery },
    );
    assert.equal(result.status, status);
    assert.equal(result.payload.ok, false);
    assert.equal(result.payload.error.code, expectedCode);
    assert.match(result.payload.error.message, expectedText);
    assertNoApiKey(result.payload);
  }

  const timeoutRecorder = createRequestRecorder({
    ok: false,
    transportError: {
      code: "timeout",
      message: `Timed out while using ${API_KEY}`,
      nextStep: "检查后端网络后重试。",
    },
  });
  const timeout = await fetchModelList(
    {
      apiUrl: "https://api.example.test/v1",
      apiKey: API_KEY,
      apiProvider: "openai",
    },
    { requestWithRecovery: timeoutRecorder.requestWithRecovery },
  );
  assert.equal(timeout.status, 504);
  assert.equal(timeout.payload.error.code, "timeout");
  assertNoApiKey(timeout.payload);

  const invalidJson = await fetchModelList(
    {
      apiUrl: "https://api.example.test/v1",
      apiKey: API_KEY,
      apiProvider: "openai",
    },
    {
      requestWithRecovery: createRequestRecorder({
        ok: true,
        statusCode: 200,
        body: "<html>not json</html>",
      }).requestWithRecovery,
    },
  );
  assert.equal(invalidJson.status, 502);
  assert.equal(invalidJson.payload.error.code, "invalid_model_list_json");

  const empty = await fetchModelList(
    {
      apiUrl: "https://api.example.test/v1",
      apiKey: API_KEY,
      apiProvider: "openai",
    },
    {
      requestWithRecovery: createRequestRecorder({
        ok: true,
        statusCode: 200,
        body: JSON.stringify({ data: [] }),
      }).requestWithRecovery,
    },
  );
  assert.equal(empty.status, 502);
  assert.equal(empty.payload.error.code, "empty_model_list");

  const missingKey = await fetchModelList({
    apiUrl: "https://api.example.test/v1",
    apiKey: "",
    apiProvider: "openai",
  });
  assert.equal(missingKey.status, 400);
  assert.equal(missingKey.payload.error.code, "missing_api_key");

  const redirectHeaders = {
    Authorization: `Bearer ${API_KEY}`,
    "x-api-key": API_KEY,
    "x-goog-api-key": API_KEY,
    "anthropic-version": "2023-06-01",
    Accept: "application/json",
  };
  removeAuthenticationHeaders(redirectHeaders);
  assert.deepEqual(redirectHeaders, { Accept: "application/json" });

  console.log(
    "Model list service tests passed: provider endpoints, headers, parsing, diagnostics, timeout, redirect auth removal, and key redaction.",
  );
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
