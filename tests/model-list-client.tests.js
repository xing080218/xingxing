"use strict";

const assert = require("node:assert/strict");
const modelListClient = require("../js/model-list-client");

const API_KEY = "placeholder-model-list-client-key";

async function run() {
  assert.equal(
    modelListClient.normalizeConfig({
      apiProvider: "gemini-oai",
      apiUrl: "https://api.example.test/v1",
      apiKey: API_KEY,
    }).apiProvider,
    "gemini-oai",
  );
  assert.throws(
    () =>
      modelListClient.normalizeConfig({
        apiProvider: "openai",
        apiUrl: "",
        apiKey: API_KEY,
      }),
    (error) => error.code === "missing_api_url",
  );
  assert.throws(
    () =>
      modelListClient.normalizeConfig({
        apiProvider: "openai",
        apiUrl: "https://api.example.test/v1",
        apiKey: "",
      }),
    (error) => error.code === "missing_api_key",
  );

  const normalized = modelListClient.normalizeModels(
    {
      ok: true,
      models: ["placeholder-model-b", "placeholder-model-a"],
      count: 2,
      apiProvider: "openai",
      provider: "OpenAI",
      endpointPath: "/v1/models",
      status: 200,
    },
    API_KEY,
  );
  assert.equal(normalized.count, 2);
  assert.deepEqual(normalized.models, [
    "placeholder-model-b",
    "placeholder-model-a",
  ]);
  assert.throws(
    () =>
      modelListClient.normalizeModels({
        ok: true,
        models: ["placeholder-model-a"],
        count: 2,
      }),
    (error) => error.code === "invalid_model_count",
  );
  assert.throws(
    () =>
      modelListClient.normalizeModels(
        {
          ok: false,
          error: {
            title: "服务商拒绝",
            message: `错误包含 ${API_KEY} 和 Bearer ${API_KEY}`,
            nextStep: "检查配置。",
            status: 401,
            code: "http_401",
          },
        },
        API_KEY,
      ),
    (error) =>
      error.code === "http_401" &&
      !error.message.includes(API_KEY) &&
      !error.apiError.message.includes(API_KEY),
  );

  const fetchCalls = [];
  const successClient = modelListClient.createClient({
    endpoint: "/api/models",
    fetchImpl: async (url, options) => {
      fetchCalls.push({ url, options });
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            ok: true,
            models: ["placeholder-model-a", "placeholder-model-b"],
            count: 2,
            apiProvider: "openai",
            provider: "OpenAI",
            endpointPath: "/v1/models",
            status: 200,
          };
        },
      };
    },
  });
  const success = await successClient.requestModels({
    apiProvider: "openai",
    apiUrl: "https://api.example.test/v1",
    apiKey: API_KEY,
  });
  assert.equal(success.count, 2);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, "/api/models");
  assert.equal(fetchCalls[0].options.method, "POST");
  assert.equal(fetchCalls[0].options.credentials, "same-origin");
  assert.equal(fetchCalls[0].options.cache, "no-store");
  assert.deepEqual(JSON.parse(fetchCalls[0].options.body), {
    apiProvider: "openai",
    apiUrl: "https://api.example.test/v1",
    apiKey: API_KEY,
  });

  const failureClient = modelListClient.createClient({
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      async json() {
        return {
          ok: false,
          error: {
            title: "API Key 无效",
            message: `服务商拒绝 ${API_KEY} 和 Bearer ${API_KEY}`,
            nextStep: "检查 Key。",
            code: "http_401",
            status: 401,
          },
        };
      },
    }),
  });
  await assert.rejects(
    () =>
      failureClient.requestModels({
        apiProvider: "openai",
        apiUrl: "https://api.example.test/v1",
        apiKey: API_KEY,
      }),
    (error) =>
      error.code === "http_401" &&
      !error.message.includes(API_KEY) &&
      !error.nextStep.includes(API_KEY),
  );

  const invalidJsonClient = modelListClient.createClient({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        throw new SyntaxError("invalid json");
      },
    }),
  });
  await assert.rejects(
    () =>
      invalidJsonClient.requestModels({
        apiProvider: "openai",
        apiUrl: "https://api.example.test/v1",
        apiKey: API_KEY,
      }),
    (error) => error.code === "invalid_model_list_json",
  );

  const timeoutClient = modelListClient.createClient({
    fetchImpl: (url, options) =>
      new Promise((resolve, reject) => {
        options.signal.addEventListener(
          "abort",
          () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          },
          { once: true },
        );
      }),
    setTimeoutImpl: (callback) => {
      queueMicrotask(callback);
      return 1;
    },
    clearTimeoutImpl: () => {},
  });
  await assert.rejects(
    () =>
      timeoutClient.requestModels({
        apiProvider: "openai",
        apiUrl: "https://api.example.test/v1",
        apiKey: API_KEY,
        timeoutMs: 1000,
      }),
    (error) => error.code === "timeout" && error.status === 504,
  );

  const externalController = new AbortController();
  const cancelClient = modelListClient.createClient({
    fetchImpl: (url, options) =>
      new Promise((resolve, reject) => {
        options.signal.addEventListener(
          "abort",
          () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          },
          { once: true },
        );
      }),
  });
  const cancelled = cancelClient.requestModels({
    apiProvider: "openai",
    apiUrl: "https://api.example.test/v1",
    apiKey: API_KEY,
    signal: externalController.signal,
  });
  externalController.abort();
  await assert.rejects(cancelled, (error) => error.code === "aborted");

  const protectedText = modelListClient.protectText(
    `Authorization: Bearer ${API_KEY}; key=${API_KEY}; sk-placeholder-secret`,
    API_KEY,
  );
  assert.doesNotMatch(protectedText, new RegExp(API_KEY));
  assert.doesNotMatch(protectedText, /sk-placeholder-secret/);
  assert.match(protectedText, /\[已隐藏\]/);

  console.log(
    "Model list client tests passed: validation, success, failure, invalid JSON, timeout, cancellation, and key redaction.",
  );
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
