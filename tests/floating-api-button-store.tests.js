"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "js", "floating-api-button-store.js"),
  "utf8",
);

function createStorage(initialValues = {}) {
  const entries = new Map(Object.entries(initialValues));
  const readFailures = new Map();
  const writeFailures = new Map();

  return {
    getItem(key) {
      if (readFailures.get(key)) {
        readFailures.set(key, readFailures.get(key) - 1);
        throw new Error(`Storage read failed for ${key}`);
      }
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      if (writeFailures.get(key)) {
        writeFailures.set(key, writeFailures.get(key) - 1);
        throw new Error(`Storage write failed for ${key}`);
      }
      entries.set(key, String(value));
    },
    removeItem(key) {
      if (writeFailures.get(key)) {
        writeFailures.set(key, writeFailures.get(key) - 1);
        throw new Error(`Storage write failed for ${key}`);
      }
      entries.delete(key);
    },
    failNextRead(key) {
      readFailures.set(key, (readFailures.get(key) || 0) + 1);
    },
    failNextWrite(key) {
      writeFailures.set(key, (writeFailures.get(key) || 0) + 1);
    },
    snapshot() {
      return Object.fromEntries(entries);
    },
  };
}

function loadStore(localStorage) {
  const window = { localStorage };
  vm.runInNewContext(source, { window }, {
    filename: "js/floating-api-button-store.js",
  });
  return window.PocketLabFloatingApiButtonStore;
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function runTests() {
  const keys = {
    imageUrl: "pocket-lab-floating-api-image-url",
    scale: "pocket-lab-floating-api-scale",
    position: "pocket-lab-floating-api-position",
    color: "pocket-lab-floating-api-color",
  };

  // Missing storage values restore the documented defaults.
  {
    const storage = createStorage();
    const store = loadStore(storage);
    const settings = store.readSettings();

    assert.equal(settings.imageUrl, "");
    assert.equal(settings.scale, 1);
    assert.deepEqual(plain(settings.position), { x: 0.92, y: 0.82 });
    assert.equal(settings.color, "");
    assert.equal(store.defaultColor, "#101518");
    assert.equal(settings.storageError, null);
  }

  // Colors accept only six-digit hex values and normalize to uppercase.
  {
    const store = loadStore(createStorage());

    assert.equal(store.normalizeColor("#8ab4c7"), "#8AB4C7");
    assert.equal(store.normalizeColor("  #ABCDEF  "), "#ABCDEF");
    assert.equal(store.normalizeColor("#fff"), "");
    assert.equal(store.normalizeColor("8AB4C7"), "");
    assert.equal(store.normalizeColor("#GGGGGG"), "");
    assert.equal(store.normalizeColor(""), "");
    assert.equal(store.normalizeColor(null), "");
    assert.equal(store.normalizeColor(undefined), "");
  }

  // Scale values are clamped and invalid values fall back to 100%.
  {
    const store = loadStore(createStorage());

    assert.equal(store.normalizeScale("0.2"), 0.6);
    assert.equal(store.normalizeScale("1.25"), 1.25);
    assert.equal(store.normalizeScale("2"), 1.4);
    assert.equal(store.normalizeScale("not-a-number"), 1);
    assert.equal(store.normalizeScale(null), 1);
    assert.equal(store.normalizeScale(undefined), 1);
    assert.equal(store.normalizeScale(""), 1);
  }

  // Position values are normalized to the phone screen and malformed values
  // preserve a usable default instead of placing the button off-screen.
  {
    const store = loadStore(createStorage());

    assert.deepEqual(plain(store.normalizePosition({ x: -2, y: 4 })), {
      x: 0,
      y: 1,
    });
    assert.deepEqual(plain(store.normalizePosition({ x: "0.25", y: "0.75" })), {
      x: 0.25,
      y: 0.75,
    });
    assert.deepEqual(plain(store.normalizePosition({ x: "bad", y: null })), {
      x: 0.92,
      y: 0.82,
    });
    assert.deepEqual(plain(store.normalizePosition(["0.1", "0.2"])), {
      x: 0.92,
      y: 0.82,
    });
  }

  // Only safe image sources are accepted. Relative project paths are valid.
  {
    const store = loadStore(createStorage());

    assert.equal(
      store.isSupportedImageUrl("https://example.com/api.png"),
      true,
    );
    assert.equal(
      store.isSupportedImageUrl("http://example.com/api.webp"),
      true,
    );
    assert.equal(
      store.isSupportedImageUrl("/assets/icons/favicon-64.png"),
      true,
    );
    assert.equal(store.isSupportedImageUrl(""), false);
    assert.equal(
      store.isSupportedImageUrl("javascript:alert(1)"),
      false,
    );
    assert.equal(store.isSupportedImageUrl("data:image/png;base64,AA=="), false);
    assert.equal(store.isSupportedImageUrl("//example.com/api.png"), false);
  }

  // Saved values round-trip through storage and are normalized on read.
  {
    const storage = createStorage();
    const store = loadStore(storage);

    assert.equal(
      store.saveImageUrl(
        "  https://example.com/floating-api-button.png  ",
        storage,
      ),
      null,
    );
    assert.equal(store.saveScale(1.25, storage), null);
    assert.equal(store.savePosition({ x: 0.15, y: 0.7 }, storage), null);
    assert.equal(store.saveColor("#8ab4c7", storage), null);

    const restored = store.readSettings(storage);
    assert.equal(
      restored.imageUrl,
      "https://example.com/floating-api-button.png",
    );
    assert.equal(restored.scale, 1.25);
    assert.deepEqual(plain(restored.position), { x: 0.15, y: 0.7 });
    assert.equal(restored.color, "#8AB4C7");
    assert.equal(restored.storageError, null);
  }

  // Clearing the image URL removes the storage entry.
  {
    const storage = createStorage();
    const store = loadStore(storage);

    assert.equal(
      store.saveImageUrl("https://example.com/button.png", storage),
      null,
    );
    assert.ok(storage.snapshot()[keys.imageUrl]);
    assert.equal(store.saveImageUrl("   ", storage), null);
    assert.equal(storage.snapshot()[keys.imageUrl], undefined);
  }

  // Clearing the color removes the storage entry and restores the default.
  {
    const storage = createStorage();
    const store = loadStore(storage);

    assert.equal(store.saveColor("#8AB4C7", storage), null);
    assert.equal(storage.snapshot()[keys.color], "#8AB4C7");
    assert.equal(store.saveColor("", storage), null);
    assert.equal(storage.snapshot()[keys.color], undefined);
    assert.equal(store.readSettings(storage).color, "");
  }

  // Corrupt persisted values do not prevent the button from rendering.
  {
    const storage = createStorage({
      [keys.scale]: "NaN",
      [keys.position]: "{broken-json",
      [keys.color]: "not-a-color",
    });
    const settings = loadStore(storage).readSettings(storage);

    assert.equal(settings.scale, 1);
    assert.deepEqual(plain(settings.position), { x: 0.92, y: 0.82 });
    assert.equal(settings.color, "");
    assert.equal(settings.storageError, null);
  }

  // Storage access failures are surfaced to the settings UI.
  {
    const storage = createStorage({
      [keys.imageUrl]: "https://example.com/button.png",
    });
    const store = loadStore(storage);
    storage.failNextRead(keys.imageUrl);

    const settings = store.readSettings(storage);
    assert.ok(settings.storageError instanceof Error);
    assert.equal(settings.imageUrl, "");
  }

  // Color read failures are surfaced without preventing the default color.
  {
    const storage = createStorage({
      [keys.color]: "#8AB4C7",
    });
    const store = loadStore(storage);
    storage.failNextRead(keys.color);

    const settings = store.readSettings(storage);
    assert.ok(settings.storageError instanceof Error);
    assert.equal(settings.color, "");
  }

  // Write failures return an error instead of silently pretending to save.
  {
    const storage = createStorage();
    const store = loadStore(storage);
    storage.failNextWrite(keys.scale);

    const error = store.saveScale(1.2, storage);
    assert.ok(error instanceof Error);
  }

  // Color write failures must be reported to the settings UI.
  {
    const storage = createStorage();
    const store = loadStore(storage);
    storage.failNextWrite(keys.color);

    const error = store.saveColor("#8AB4C7", storage);
    assert.ok(error instanceof Error);
  }

  // Image URLs are bounded to the same maximum as the settings input.
  {
    const store = loadStore(createStorage());
    const longUrl = `https://example.com/${"a".repeat(5000)}.png`;
    assert.equal(store.normalizeImageUrl(longUrl).length, 4096);
  }

  console.log("floating-api-button-store tests passed");
}

runTests();
