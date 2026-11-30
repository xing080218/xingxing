(function attachCharacterEmotionParser(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.PocketLabCharacterEmotion = api;
    root.CharacterEmotionParser = api.CharacterEmotionParser;
    root.StreamingCharacterEmotionParser = api.StreamingCharacterEmotionParser;
    root.CharacterEmotionStreamParser = api.CharacterEmotionParser;
    root.createCharacterEmotionParser = api.createCharacterEmotionParser;
    root.createStreamingCharacterEmotionParser = api.createCharacterEmotionParser;
    root.createStreamingParser = api.createCharacterEmotionParser;
    root.parseCharacterEmotion = api.parseCharacterEmotion;
    root.parseCharacterEmotionStream = api.parseCharacterEmotion;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createParserModule() {
  "use strict";

  const TAGS = new Set(["emotion", "speech", "thought"]);
  const EMPTY_RESULT = () => ({ emotion: "", speech: "", thought: "" });

  function decodeEntities(value) {
    return String(value || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }

  function stripMarkdownFences(value) {
    return String(value || "")
      .replace(/^\s*```(?:xml|XML)?\s*/i, "")
      .replace(/\s*```\s*$/i, "")
      .trim();
  }

  function isPotentialKnownTagFragment(value) {
    const text = String(value || "").trimStart();
    if (!text.startsWith("<")) return false;
    const candidate = text.slice(1).trimStart().replace(/^\//, "");
    const match = /^[a-z]*/i.exec(candidate);
    const name = match ? match[0].toLowerCase() : "";
    if (!name) return false;
    return Array.from(TAGS).some((tag) => tag.startsWith(name));
  }

  function findTagEnd(text, start) {
    let quote = "";
    for (let index = start; index < text.length; index += 1) {
      const char = text[index];
      if (quote) {
        if (char === quote) quote = "";
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === ">") {
        return index;
      }
    }
    return -1;
  }

  class StreamingCharacterEmotionParser {
    constructor(options = {}) {
      this.options = options && typeof options === "object" ? options : {};
      this.buffer = "";
      this.currentTag = null;
      this.values = EMPTY_RESULT();
      this.raw = "";
      this.hasTag = false;
      this.started = false;
      this.leading = true;
      this.ended = false;
      this.onSpeech =
        this.options.onSpeech ||
        this.options.onSpeechDelta ||
        this.options.onText ||
        this.options.onDelta ||
        null;
      this.onThought = this.options.onThought || null;
      this.onEmotion = this.options.onEmotion || null;
      this.onUpdate = this.options.onUpdate || null;
      this.onDone = this.options.onDone || this.options.onComplete || null;
    }

    push(chunk) {
      if (this.ended) {
        return {
          ...this.snapshot(),
          speechDelta: "",
        };
      }
      const previousSpeechLength = this.values.speech.length;
      if (chunk !== undefined && chunk !== null && chunk !== "") {
        const text = String(chunk);
        this.raw += text;
        this.buffer += text;
        this._discardLeadingNoise();
        this._drain(false);
        this._update();
      }
      return {
        ...this.snapshot(),
        speechDelta: this.values.speech.slice(previousSpeechLength),
      };
    }

    feed(chunk) {
      return this.push(chunk);
    }

    write(chunk) {
      return this.push(chunk);
    }

    chunk(chunk) {
      return this.push(chunk);
    }

    consume(chunk) {
      return this.push(chunk);
    }

    get emotion() {
      return this.values.emotion;
    }

    get speech() {
      return this.values.speech;
    }

    get thought() {
      return this.values.thought;
    }

    get text() {
      return this.values.speech;
    }

    end() {
      if (this.ended) return this.snapshot();
      this._drain(true);
      this._finishValues();
      this.ended = true;
      const result = this.snapshot();
      if (typeof this.onDone === "function") this.onDone(result);
      return result;
    }

    finish() {
      return this.end();
    }

    close() {
      return this.end();
    }

    reset() {
      this.buffer = "";
      this.currentTag = null;
      this.values = EMPTY_RESULT();
      this.raw = "";
      this.hasTag = false;
      this.started = false;
      this.leading = true;
      this.ended = false;
      return this.snapshot();
    }

    getResult() {
      return this.snapshot();
    }

    getState() {
      return this.snapshot();
    }

    snapshot() {
      return {
        emotion: this.values.emotion,
        speech: this.values.speech,
        thought: this.values.thought,
        text: this.values.speech,
        complete: this.ended,
      };
    }

    _discardLeadingNoise() {
      if (this.hasTag || this.started || !this.leading) return;

      while (this.buffer) {
        const whitespace = /^[\s\uFEFF]+/.exec(this.buffer);
        if (whitespace) {
          this.buffer = this.buffer.slice(whitespace[0].length);
          if (!this.buffer) return;
        }

        if (this.buffer[0] === "`") {
          if (this.buffer.length < 3) return;
          if (!this.buffer.startsWith("```")) break;
          const lineEnd = this.buffer.indexOf("\n");
          if (lineEnd === -1) return;
          const fence = this.buffer.slice(0, lineEnd).trim();
          if (!/^```(?:xml)?$/i.test(fence)) break;
          this.buffer = this.buffer.slice(lineEnd + 1);
          continue;
        }
        break;
      }
    }

    _drain(final) {
      while (this.buffer) {
        const firstLt = this.buffer.indexOf("<");
        if (firstLt === -1) {
          const text = this.buffer;
          this.buffer = "";
          this._emit(text);
          return;
        }

        if (firstLt > 0) {
          const text = this.buffer.slice(0, firstLt);
          this.buffer = this.buffer.slice(firstLt);
          this._emit(text);
          if (!this.buffer) return;
        }

        if (this.buffer.startsWith("<![CDATA[")) {
          const close = this.buffer.indexOf("]]>");
          if (close === -1) {
            if (!final) return;
            this.buffer = "";
            return;
          }
          this._emit(this.buffer.slice(9, close));
          this.buffer = this.buffer.slice(close + 3);
          continue;
        }

        if (this.buffer.startsWith("<!--")) {
          const close = this.buffer.indexOf("-->");
          if (close === -1) {
            if (!final) return;
            this.buffer = "";
            return;
          }
          this.buffer = this.buffer.slice(close + 3);
          continue;
        }

        const tagEnd = findTagEnd(this.buffer, 1);
        if (tagEnd === -1) {
          if (final) {
            if (isPotentialKnownTagFragment(this.buffer)) {
              this.buffer = "";
              return;
            }
            const text = this.buffer;
            this.buffer = "";
            this._emit(text);
          }
          return;
        }

        const token = this.buffer.slice(0, tagEnd + 1);
        const match = /^<\s*(\/?)\s*([a-zA-Z][\w:-]*)\b[^>]*>$/.exec(token);
        if (!match) {
          if (/^<\s*\/?\s*[a-zA-Z][\w:-]*\b/.test(token)) {
            this.buffer = this.buffer.slice(tagEnd + 1);
          } else {
            this._emit("<");
            this.buffer = this.buffer.slice(1);
          }
          continue;
        }

        const closing = Boolean(match[1]);
        const name = match[2].toLowerCase();
        this.buffer = this.buffer.slice(tagEnd + 1);

        if (TAGS.has(name)) {
          this.hasTag = true;
          if (closing) {
            this.currentTag = null;
            this._emitTagUpdate(name);
          } else {
            this.currentTag = name;
          }
          continue;
        }

        if (name === "br") {
          this._emit("\n");
        }
        // Unknown XML tags are ignored so they cannot leak into a bubble.
      }

      if (final && this.buffer) {
        const text = this.buffer;
        this.buffer = "";
        this._emit(text);
      }
    }

    _emit(text) {
      if (!text) return;
      const target = this.currentTag;
      if (target) {
        this.values[target] += text;
        if (target === "speech" && typeof this.onSpeech === "function") {
          this.onSpeech(text);
        } else if (target === "thought" && typeof this.onThought === "function") {
          this.onThought(text);
        }
        return;
      }

      if (!this.hasTag) {
        this.values.speech += text;
        if (text.trim()) this.started = true;
        if (typeof this.onSpeech === "function") this.onSpeech(text);
      }
    }

    _emitTagUpdate(name) {
      if (name === "emotion" && typeof this.onEmotion === "function") {
        this.onEmotion(this.values.emotion);
      }
    }

    _finishValues() {
      this.values.emotion = decodeEntities(this.values.emotion).trim();
      this.values.speech = stripMarkdownFences(decodeEntities(this.values.speech));
      this.values.thought = stripMarkdownFences(decodeEntities(this.values.thought));
      if (
        !this.hasTag &&
        !this.values.speech &&
        this.raw &&
        !isPotentialKnownTagFragment(this.raw)
      ) {
        this.values.speech = stripMarkdownFences(decodeEntities(this.raw));
      }
    }

    _update() {
      if (typeof this.onUpdate === "function") this.onUpdate(this.snapshot());
    }
  }

  class CharacterEmotionParser extends StreamingCharacterEmotionParser {}

  function createCharacterEmotionParser(options) {
    return new CharacterEmotionParser(options);
  }

  function parseCharacterEmotion(value) {
    const parser = new CharacterEmotionParser();
    parser.push(String(value || ""));
    return parser.end();
  }

  CharacterEmotionParser.parse = parseCharacterEmotion;
  CharacterEmotionParser.create = createCharacterEmotionParser;

  return {
    CharacterEmotionParser,
    CharacterEmotionStreamParser: CharacterEmotionParser,
    StreamingCharacterEmotionParser,
    createCharacterEmotionParser,
    createStreamingCharacterEmotionParser: createCharacterEmotionParser,
    createStreamingParser: createCharacterEmotionParser,
    parseCharacterEmotion,
    parseCharacterEmotionStream: parseCharacterEmotion,
    decodeEntities,
    stripMarkdownFences,
  };
});
