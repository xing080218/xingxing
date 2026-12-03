(function attachChatStreamClient(root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.PocketLabChatStream = api;
    root.ChatStreamError = api.ChatStreamError;
    root.ChatStreamClient = api.ChatStreamClient;
    root.streamChat = api.streamChat;
    root.streamChatRequest = api.streamChatRequest;
    root.requestChatStream = api.requestChatStream;
    root.postChatStream = api.streamChat;
    root.sendChatStream = api.streamChat;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createChatStreamClientModule(root) {
  "use strict";

  class ChatStreamError extends Error {
    constructor(message, details = {}) {
      super(message || "流式请求失败。");
      this.name = "ChatStreamError";
      this.title = details.title || "连接失败";
      this.nextStep = details.nextStep || "检查网络和模型配置后重试。";
      this.status = Number(details.status) || 0;
      this.code = details.code || "CHAT_STREAM_FAILED";
    }
  }

  function isObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function firstValue(...values) {
    return values.find((value) => value !== undefined && value !== null && value !== "");
  }

  function makeError(payload, status = 0) {
    const source = payload && (payload.error || payload);
    return new ChatStreamError(
      (source && (source.message || source.detail)) || `流式请求失败${status ? `（HTTP ${status}）` : ""}`,
      {
        title: source && source.title,
        nextStep: source && source.nextStep,
        status,
        code: source && source.code,
      },
    );
  }

  function parseFrame(frame) {
    const dataLines = [];
    let eventName = "";
    String(frame)
      .split(/\r?\n/)
      .forEach((line) => {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
      });
    if (!dataLines.length) return null;
    const raw = dataLines.join("\n").trim();
    if (!raw) return null;
    if (raw === "[DONE]") return { type: "done", event: eventName };
    try {
      const data = JSON.parse(raw);
      return isObject(data) ? { ...data, event: eventName || data.type } : { data, event: eventName };
    } catch {
      return { type: "delta", text: raw, event: eventName };
    }
  }

  function extractErrorBody(text) {
    try {
      return JSON.parse(text);
    } catch {
      return { error: { message: String(text || "服务端没有返回错误详情。") } };
    }
  }

  function buildRequestBody(options) {
    if (options.body) return options.body;
    if (options.request) return options.request;
    if (options.payload) return options.payload;

    const config = options.config || options.provider || options.apiConfig || options.modelConfig || {
      apiProvider: firstValue(options.apiProvider, options.api_provider),
      apiKey: options.apiKey,
      baseUrl: firstValue(options.baseUrl, options.apiBaseUrl, options.apiBase, options.apiUrl),
      model: firstValue(options.model, options.modelName),
    };
    return {
      config,
      messages: options.messages || [],
      systemPrompt: firstValue(options.systemPrompt, options.system, options.instructions, ""),
      maxTokens: firstValue(options.maxTokens, options.max_tokens),
      maxOutputTokens: firstValue(options.maxOutputTokens, options.max_output_tokens),
      temperature: options.temperature,
    };
  }

  async function streamChat(input, extraOptions = {}) {
    const options =
      typeof input === "string"
        ? { ...extraOptions, url: input }
        : { ...(isObject(input) ? input : {}), ...(isObject(extraOptions) ? extraOptions : {}) };

    const fetchImpl = options.fetchImpl || options.fetch || root?.fetch;
    if (typeof fetchImpl !== "function") {
      throw new ChatStreamError("当前浏览器不支持流式请求。", {
        title: "浏览器不支持流式聊天",
        nextStep: "请升级 Safari、Chrome 或 Edge 后重试。",
        code: "FETCH_UNAVAILABLE",
      });
    }

    const requestBody = buildRequestBody(options);
    const headers = {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(isObject(options.headers) ? options.headers : {}),
    };
    const controller = new AbortController();
    const externalSignal = options.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }

    let timeout = null;
    if (Number(options.timeoutMs) > 0) {
      timeout = setTimeout(() => controller.abort(), Number(options.timeoutMs));
    }

    const onDelta =
      options.onDelta || options.onText || options.onSpeechDelta || options.onSpeech || null;
    const onDone = options.onDone || options.onComplete || null;
    const onEvent = options.onEvent || null;
    let response;

    try {
      response = await fetchImpl(options.url || "/api/chat-stream", {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
    } catch (error) {
      if (error && error.name === "AbortError") {
        throw new ChatStreamError("流式请求已取消或超时。", {
          title: "流式请求已中断",
          nextStep: "检查网络后重试。",
          code: "STREAM_ABORTED",
        });
      }
      throw new ChatStreamError(error?.message || "无法连接流式接口。", {
        title: "无法连接流式接口",
        nextStep: "检查网络、接口地址和登录状态后重试。",
        code: "STREAM_NETWORK_ERROR",
      });
    } finally {
      if (timeout) clearTimeout(timeout);
      if (externalSignal && typeof externalSignal.removeEventListener === "function") {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw makeError(extractErrorBody(text), response.status);
    }

    const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
    let receivedDone = false;
    let completeText = "";

    const emit = (event, text) => {
      if (typeof onDelta !== "function") return;
      onDelta(text, event);
    };

    const handleEvent = (event) => {
      if (!event) return;
      if (typeof onEvent === "function") onEvent(event);

      if (event.type === "error") throw makeError(event, event.error?.status || 0);
      if (event.type === "done") {
        receivedDone = true;
        if (typeof onDone === "function") onDone(event);
        return;
      }
      if (event.type === "delta" && typeof event.text === "string") {
        completeText += event.text;
        emit(event, event.text);
      }
    };

    if (!contentType.includes("text/event-stream")) {
      const raw = await response.text();
      if (contentType.includes("application/json")) {
        const data = extractErrorBody(raw);
        if (data.error) throw makeError(data, response.status);
        const text = data.text || data.content || data.speech || "";
        if (text) {
          completeText += text;
          emit({ type: "delta", text }, text);
        }
      } else if (raw) {
        completeText += raw;
        emit({ type: "delta", text: raw }, raw);
      }
      receivedDone = true;
      if (typeof onDone === "function") onDone({ type: "done" });
      return { text: completeText, done: true };
    }

    if (!response.body || typeof response.body.getReader !== "function") {
      throw new ChatStreamError("服务器没有返回可读取的流。", {
        title: "流式响应不可用",
        nextStep: "刷新页面后重试，或确认部署环境支持流式响应。",
        code: "STREAM_UNAVAILABLE",
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const consumeFrame = (frame) => {
      const event = parseFrame(frame);
      if (event) handleEvent(event);
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          consumeFrame(frame);
          boundary = buffer.indexOf("\n\n");
        }
      }
      buffer += decoder.decode();
      buffer = buffer.replace(/\r\n/g, "\n");
      if (buffer.trim()) consumeFrame(buffer);
    } catch (error) {
      if (error instanceof ChatStreamError) throw error;
      if (error && error.name === "AbortError") {
        throw new ChatStreamError("流式请求已取消或超时。", {
          title: "流式请求已中断",
          nextStep: "检查网络后重试。",
          code: "STREAM_ABORTED",
        });
      }
      throw new ChatStreamError(error?.message || "流式连接在回复完成前中断。", {
        title: "流式回复被中断",
        nextStep: "检查网络后重试。",
        code: "STREAM_INTERRUPTED",
      });
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // The browser may already have released the stream.
      }
    }

    if (!receivedDone) {
      throw new ChatStreamError("流式连接结束了，但没有收到完整的结束标记。", {
        title: "流式回复不完整",
        nextStep: "重新发送本次消息；如果反复出现，请检查服务商是否支持标准流式输出。",
        code: "STREAM_INCOMPLETE",
      });
    }

    return { text: completeText, done: true };
  }

  class ChatStreamClient {
    constructor(defaultOptions = {}) {
      this.defaultOptions = defaultOptions;
    }

    stream(options = {}) {
      return streamChat({ ...this.defaultOptions, ...options });
    }

    static stream(options = {}) {
      return streamChat(options);
    }
  }

  const streamChatRequest = streamChat;
  const requestChatStream = streamChat;

  return {
    ChatStreamClient,
    ChatStreamError,
    streamChat,
    streamChatRequest,
    requestChatStream,
    postChatStream: streamChat,
    sendChatStream: streamChat,
    parseFrame,
  };
});
