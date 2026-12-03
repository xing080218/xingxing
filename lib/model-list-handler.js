"use strict";

const { connectionError, protectMessage, readJsonBody } = require("./vercel-provider");
const { fetchModelList } = require("./model-list-service");

function setResponseHeaders(response) {
  response.setHeader("Cache-Control", "no-store, max-age=0");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
}

function sendJson(response, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  setResponseHeaders(response);
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Content-Length", body.length);
  response.end(body);
}

async function handleModelListRequest(request, response) {
  if (String(request.method || "POST").toUpperCase() !== "POST") {
    response.setHeader("Allow", "POST");
    sendJson(response, 405, {
      ok: false,
      error: connectionError({
        title: "请求方式不正确",
        message: "获取模型列表只接受 POST 请求。",
        nextStep: "返回濴星语 API 设置页重新操作。",
        code: "method_not_allowed",
      }),
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    const tooLarge = error && error.code === "body_too_large";
    sendJson(response, tooLarge ? 413 : 400, {
      ok: false,
      error: connectionError({
        title: tooLarge ? "请求内容过大" : "请求格式不正确",
        message: tooLarge
          ? "模型列表请求超过了安全大小限制。"
          : "页面提交的模型列表请求不是有效 JSON。",
        nextStep: tooLarge
          ? "重新打开 API 设置页再试。"
          : "刷新页面后重新点击“获取模型列表”。",
        code: tooLarge ? "request_too_large" : "invalid_json",
      }),
    });
    return;
  }

  try {
    const result = await fetchModelList({
      apiUrl: body && body.apiUrl,
      apiKey: body && body.apiKey,
      apiProvider:
        (body && (body.apiProvider || body.api_provider)) || "openai",
    });
    sendJson(response, result.status, result.payload);
  } catch {
    sendJson(response, 500, {
      ok: false,
      error: connectionError({
        title: "模型列表服务没有完成请求",
        message: "后端在处理模型列表时发生内部错误。",
        nextStep:
          "刷新页面后重试；若仍失败，请检查最新部署状态，或继续手动填写模型名。",
        code: "model_list_internal",
      }),
    });
  }
}

module.exports = {
  handleModelListRequest,
  sendJson,
};
