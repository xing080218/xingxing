"use strict";

const assert = require("node:assert/strict");
const model = require("../js/memory-model.js");

const legacy = model.normalizeMemoryRecord({
  id: "memory-legacy",
  characterId: "role-a",
  type: "short",
  title: "旧记忆",
  content: "  旧版正文  ",
  createdAt: 1234,
});
assert.equal(legacy.roleId, "role-a");
assert.equal(legacy.summary, "旧版正文");
assert.equal(legacy.createTime, 1234);
assert.equal(legacy.status, "sent");
assert.equal(legacy.characterId, undefined);
assert.equal(legacy.content, undefined);

const fallback = model.normalizeMemoryRecord({
  id: "memory-fallback",
  summary: "没有角色字段的旧记录",
});
assert.equal(fallback.roleId, model.PRIMARY_ROLE_ID);

assert.equal(
  model.normalizeMemoryRecord({
    id: "memory-invalid-role",
    roleId: " ",
    characterId: "role-should-not-be-used",
    summary: "显式角色字段无效时不能回退",
  }),
  null,
);
assert.throws(
  () =>
    model.validateMemoryRecord({
      id: "memory-sent-empty",
      roleId: "role-a",
      status: "sent",
      summary: "",
    }),
  /总结内容为空/,
);
assert.equal(
  model.validateMemoryRecord({
    id: "memory-pending",
    roleId: "role-a",
    status: "pending",
    summary: "",
  }).status,
  "pending",
);

const counter = model.normalizeMemoryCounter({
  roleId: "role-a",
  validMessageIds: ["message-1", "message-2", "message-2"],
  validMessageCount: 99,
  shortCoveredMessageIds: ["message-1", "message-missing"],
  shortMemoryCount: 2,
  longCoveredMemoryIds: ["memory-short-1"],
  longMemoryCount: 1,
});
assert.equal(counter.validMessageCount, 2);
assert.deepEqual(counter.validMessageIds, ["message-1", "message-2"]);
assert.deepEqual(counter.shortCoveredMessageIds, ["message-1"]);
assert.equal(counter.shortMemoryCount, 2);
assert.equal(counter.longMemoryCount, 1);
assert.equal(
  model.normalizeMemoryCounter({
    roleId: " ",
    characterId: "role-fallback-not-allowed",
  }),
  null,
);

console.log("memory model tests passed");
