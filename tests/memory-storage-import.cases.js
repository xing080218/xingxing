"use strict";

((root, factory) => {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMemoryStorageImportCases = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  function assertTruthy(value, message) {
    if (!value) throw new Error(message);
  }

  function assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(`${message}: expected ${expected}, received ${actual}`);
    }
  }

  function assertThrows(action, expectedText, message) {
    let caught = null;
    try {
      action();
    } catch (error) {
      caught = error;
    }
    assertTruthy(caught, `${message}: expected an error`);
    assertTruthy(
      String(caught.message || caught).includes(expectedText),
      `${message}: received "${String(caught.message || caught)}"`,
    );
  }

  function character(id, worldBookId = "") {
    return {
      id,
      name: id,
      persona: `${id} persona`,
      avatarId: "",
      chatBackgroundImageId: "",
      worldBookId,
      selfProfileId: "",
      maxConsecutiveMessages: 3,
      createdAt: 1,
      updatedAt: 1,
    };
  }

  function message(id, characterId, role, content, order) {
    return {
      id,
      characterId,
      role,
      content,
      order,
      createdAt: order + 1,
      updatedAt: order + 1,
    };
  }

  function payload(overrides = {}) {
    return {
      characters: [character("role-a")],
      messages: [],
      memories: [],
      memoryCounters: [],
      worldBooks: [],
      groupChats: [],
      appData: [],
      images: [],
      ...overrides,
    };
  }

  function run(storage) {
    const legacyMemory = {
      id: "memory-legacy",
      characterId: "role-a",
      type: "short",
      title: "Legacy title",
      content: "  Legacy summary.  ",
      createdAt: 1234,
    };
    const pendingMemory = {
      id: "memory-pending",
      roleId: "role-a",
      type: "short",
      title: "Pending",
      summary: "",
      status: "pending",
    };
    const validMessages = [
      message("message-1", "role-a", "user", "Hello", 0),
      message("message-2", "role-a", "assistant", "Hi", 1),
    ];
    const validCounter = {
      roleId: "role-a",
      validMessageIds: ["message-1", "message-2"],
      validMessageCount: 2,
      shortCoveredMessageIds: ["message-1"],
      shortMemoryCount: 2,
      longCoveredMemoryIds: [],
      longMemoryCount: 0,
    };

    const valid = storage.prepareImportRecords(
      payload({
        messages: validMessages,
        memories: [legacyMemory, pendingMemory],
        memoryCounters: [validCounter],
      }),
    );
    assertEqual(valid.memories.length, 2, "valid memories should import");
    assertEqual(valid.memoryCounters.length, 1, "counter should import");
    const normalizedLegacy = valid.memories.find(
      (record) => record.id === "memory-legacy",
    );
    assertEqual(normalizedLegacy.roleId, "role-a", "legacy role should migrate");
    assertEqual(
      normalizedLegacy.summary,
      "Legacy summary.",
      "legacy content should migrate",
    );
    assertEqual(
      normalizedLegacy.createTime,
      1234,
      "legacy timestamp should migrate",
    );
    assertEqual(normalizedLegacy.status, "sent", "legacy status should default");
    assertEqual(
      normalizedLegacy.chatMode,
      "online",
      "legacy memories should default to online mode",
    );
    assertEqual(
      normalizedLegacy.characterId,
      undefined,
      "legacy role field should be removed",
    );
    const normalizedPending = valid.memories.find(
      (record) => record.id === "memory-pending",
    );
    assertEqual(
      normalizedPending.summary,
      "",
      "pending memory may have an empty summary",
    );
    assertEqual(
      valid.memoryCounters[0].validMessageCount,
      2,
      "counter size should normalize",
    );
    assertEqual(
      valid.memoryCounters[0].chatMode,
      "online",
      "legacy memory counters should default to online mode",
    );

    const missingMemories = storage.prepareImportRecords(
      payload({
        messages: validMessages,
        memories: undefined,
        memoryCounters: undefined,
      }),
    );
    assertEqual(
      missingMemories.preserveMemories,
      true,
      "old backups without memories must preserve existing memories",
    );
    assertEqual(
      missingMemories.replaceMemoryCounters,
      false,
      "old backups without memories must preserve existing counters",
    );

    assertThrows(
      () =>
        storage.prepareImportRecords(
          payload({
            memories: [
              {
                id: "memory-invalid-role",
                roleId: " ",
                characterId: "role-a",
                summary: "Invalid role.",
              },
            ],
          }),
        ),
      "角色编号无效",
      "explicitly blank roles must not fall back",
    );

    assertThrows(
      () =>
        storage.prepareImportRecords(
          payload({
            memories: [legacyMemory],
            memoryCounters: [
              {
                ...validCounter,
                validMessageIds: ["message-1", "message-2"],
                validMessageCount: 1,
                shortMemoryCount: 1,
              },
            ],
          }),
        ),
      "有效消息数与编号列表不一致",
      "counter list and count must match",
    );

    assertThrows(
      () =>
        storage.prepareImportRecords(
          payload({
            messages: validMessages,
            memories: [legacyMemory, pendingMemory],
            memoryCounters: [
              {
                ...validCounter,
                validMessageIds: ["message-missing"],
                validMessageCount: 1,
                shortCoveredMessageIds: [],
              },
            ],
          }),
        ),
      "不是该角色在对应聊天模式下的记录",
      "counter messages must exist for the same role",
    );

    assertThrows(
      () =>
        storage.prepareImportRecords(
          payload({
            messages: validMessages,
            memories: [legacyMemory, pendingMemory],
            memoryCounters: [
              {
                ...validCounter,
                shortCoveredMessageIds: ["message-missing"],
              },
            ],
          }),
        ),
      "已总结消息不在有效消息列表",
      "covered messages must belong to valid messages",
    );

    assertThrows(
      () =>
        storage.prepareImportRecords(
          payload({
            messages: validMessages,
            memories: [legacyMemory, pendingMemory],
            memoryCounters: [
              {
                ...validCounter,
                shortMemoryCount: 3,
              },
            ],
          }),
        ),
      "短期记忆数与记忆列表不一致",
      "short memory count must match imported memories",
    );

    assertThrows(
      () =>
        storage.prepareImportRecords(
          payload({
            messages: validMessages,
            memories: [
              legacyMemory,
              pendingMemory,
              {
                id: "memory-long",
                roleId: "role-a",
                type: "long",
                title: "Long",
                summary: "Long summary.",
                status: "sent",
              },
            ],
            memoryCounters: [
              {
                ...validCounter,
                longMemoryCount: 2,
              },
            ],
          }),
        ),
      "长期记忆数与记忆列表不一致",
      "long memory count must match imported memories",
    );

    return {
      importedMemories: valid.memories.length,
      importedCounters: valid.memoryCounters.length,
      validatedRejections: 6,
    };
  }

  return Object.freeze({ run });
});
