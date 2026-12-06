"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "js", "chat-font-library-store.js"),
  "utf8",
);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createHarness(initialData = null) {
  let storedData = initialData ? clone(initialData) : null;
  let lastAppId = "";
  const storage = {
    async getAppData(appId) {
      assert.equal(appId, "beautify.chat-font-library.v1");
      return storedData ? { data: clone(storedData) } : null;
    },
    async saveAppData(appId, data) {
      lastAppId = appId;
      storedData = clone(data);
    },
  };
  const context = {
    URL,
    window: {
      PocketLabStorage: storage,
    },
  };
  vm.runInNewContext(source, context, {
    filename: "js/chat-font-library-store.js",
  });
  return {
    api: context.window.PocketLabChatFontStore,
    getLastAppId() {
      return lastAppId;
    },
    getStoredData() {
      return storedData ? clone(storedData) : null;
    },
  };
}

function expectFontError(fn, code) {
  assert.throws(fn, (error) => {
    assert.equal(error.name, "FontLibraryError");
    assert.equal(error.code, code);
    assert.ok(error.title);
    assert.ok(error.nextStep);
    return true;
  });
}

function urlFont(index) {
  return {
    name: `测试字体 ${index}`,
    sourceType: "url",
    value: `https://fonts.example.com/font-${index}.woff2`,
    format: "woff2",
  };
}

async function runTests() {
  const harness = createHarness();
  const api = harness.api;
  const ttfData = "data:font/ttf;base64,AA==";
  const woff2Data = "data:font/woff2;base64,d09GMg==";

  assert.equal(
    api.normalizeUrl("https://fonts.example.com/a.woff2?version=1"),
    "https://fonts.example.com/a.woff2?version=1",
  );
  assert.equal(
    api.normalizeUrl("http://127.0.0.1:3000/a.ttf"),
    "http://127.0.0.1:3000/a.ttf",
  );
  expectFontError(() => api.normalizeUrl(""), "invalid_font_url");
  expectFontError(
    () => api.normalizeUrl("javascript:alert(1)"),
    "unsupported_font_url_protocol",
  );
  expectFontError(
    () => api.normalizeUrl("file:///C:/Windows/Fonts/arial.ttf"),
    "unsupported_font_url_protocol",
  );

  assert.deepEqual(clone(api.normalizeFileData(ttfData)), {
    value: ttfData,
    format: "ttf",
  });
  assert.deepEqual(clone(api.normalizeFileData(woff2Data)), {
    value: woff2Data,
    format: "woff2",
  });
  expectFontError(
    () => api.normalizeFileData("data:font/ttf;base64,%%%="),
    "invalid_font_file_data",
  );
  expectFontError(
    () => api.normalizeFileData("data:image/png;base64,AA=="),
    "invalid_font_file_data",
  );

  const oversizedBase64 = Buffer.alloc(api.MAX_FILE_BYTES + 1).toString(
    "base64",
  );
  expectFontError(
    () =>
      api.normalizeFileData(
        `data:font/woff2;base64,${oversizedBase64}`,
      ),
    "font_file_too_large",
  );

  const first = api.addFont(
    api.DEFAULTS,
    {
      ...urlFont(1),
      id: "font-one",
    },
    100,
  );
  assert.equal(first.duplicate, false);
  assert.equal(first.data.fonts.length, 1);
  assert.equal(first.font.id, "font-one");

  const duplicate = api.addFont(
    first.data,
    {
      ...urlFont(1),
      id: "font-two",
    },
    200,
  );
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.font.id, "font-one");
  assert.equal(duplicate.data.fonts.length, 1);

  const fileFont = api.addFont(
    duplicate.data,
    {
      id: "file-font",
      name: "本地字体",
      sourceType: "file",
      value: ttfData,
      format: "ttf",
    },
    300,
  );
  assert.equal(fileFont.data.fonts.length, 2);
  assert.equal(fileFont.data.fonts[1].name, "本地字体");

  const active = api.setActiveFont(fileFont.data, "file-font", 400);
  assert.equal(api.getActiveFont(active).id, "file-font");

  const removed = api.removeFont(active, "file-font", 500);
  assert.equal(removed.fonts.length, 1);
  assert.equal(removed.activeFontId, "");
  assert.equal(api.getActiveFont(removed), null);

  let fullData = api.DEFAULTS;
  for (let index = 0; index < api.MAX_FONTS; index += 1) {
    fullData = api.addFont(fullData, urlFont(index), 600 + index).data;
  }
  assert.equal(fullData.fonts.length, api.MAX_FONTS);
  expectFontError(
    () => api.addFont(fullData, urlFont(api.MAX_FONTS), 700),
    "font_library_full",
  );

  const cleaned = api.sanitize({
    activeFontId: "valid-font",
    fonts: [
      {
        id: "valid-font",
        name: "有效字体",
        sourceType: "url",
        value: "https://fonts.example.com/valid.ttf",
      },
      {
        id: "bad id",
        sourceType: "url",
        value: "https://fonts.example.com/invalid-id.ttf",
      },
      {
        id: "unsafe-url",
        sourceType: "url",
        value: "javascript:alert(1)",
      },
      {
        id: "broken-file",
        sourceType: "file",
        value: "data:font/ttf;base64,broken",
      },
      {
        id: "valid-font",
        sourceType: "url",
        value: "https://fonts.example.com/duplicate-id.ttf",
      },
      {
        id: "duplicate-source",
        sourceType: "url",
        value: "https://fonts.example.com/valid.ttf",
      },
    ],
  });
  assert.equal(cleaned.fonts.length, 1);
  assert.equal(cleaned.fonts[0].id, "valid-font");
  assert.equal(cleaned.activeFontId, "valid-font");
  assert.equal(cleaned.fonts[0].format, "ttf");

  const invalidActive = api.sanitize({
    activeFontId: "missing-font",
    fonts: [fileFont.font],
  });
  assert.equal(invalidActive.activeFontId, "");

  const stored = await harness.api.save(cleaned);
  assert.equal(harness.getLastAppId(), "beautify.chat-font-library.v1");
  assert.deepEqual(clone(stored), clone(harness.getStoredData()));
  const loaded = await harness.api.load();
  assert.deepEqual(clone(loaded), clone(cleaned));

  const legacyHarness = createHarness({
    fonts: [{ ...urlFont(5), id: "legacy-font" }],
    activeFontId: "",
  });
  const legacyLoaded = await legacyHarness.api.load();
  assert.equal(legacyLoaded.fonts.length, 1);
  assert.equal(legacyLoaded.fonts[0].format, "woff2");
  assert.equal(legacyLoaded.activeFontId, "");

  console.log("chat font library store tests passed");
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
