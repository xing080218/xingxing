"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const cases = require("./memory-storage-import.cases.js");

function loadStorage() {
  const sandbox = {
    Array,
    Blob,
    Date,
    Error,
    JSON,
    Map,
    Math,
    Number,
    Object,
    Promise,
    Set,
    String,
    console,
    crypto: globalThis.crypto,
    navigator: {},
  };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  const files = [
    "js/memory-model.js",
    "js/character-profile.js",
    "js/world-book-model.js",
    "js/group-chat-model.js",
    "js/storage.js",
  ];

  files.forEach((file) => {
    vm.runInContext(
      fs.readFileSync(path.join(__dirname, "..", file), "utf8"),
      context,
      { filename: file },
    );
  });
  return sandbox.PocketLabStorage;
}

const result = cases.run(loadStorage());
console.log(
  `Memory storage import tests passed (${result.importedMemories} memories, ${result.importedCounters} counter, ${result.validatedRejections} rejections).`,
);
