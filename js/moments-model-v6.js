"use strict";

((root, factory) => {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.PocketLabMomentsModel = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  const APP_DATA_ID = "moments.v1";
  const VERSION = 7;
  const MAX_CONTENT_LENGTH = 2000;
  const MAX_IMAGE_COUNT = 9;
  const MAX_COMMENT_LENGTH = 600;
  const MAX_REPLY_LENGTH = 600;
  const AUTHOR_TYPE = Object.freeze({
    USER: "user",
    CHARACTER: "character",
  });
  const INTERACTION_STATUS = Object.freeze({
    PENDING: "pending",
    SENT: "sent",
    FAILED: "failed",
  });
  const REPLY_AUTHOR = Object.freeze({
    USER: "user",
    CHARACTER: "character",
  });
  const REPLY_STATUS = Object.freeze({
    PENDING: "pending",
    SENT: "sent",
    FAILED: "failed",
  });

  let fallbackIdSequence = 0;

  function normalizeStableId(value) {
    if (typeof value !== "string") return "";
    const normalized = value.trim();
    return normalized && normalized.length <= 200 ? normalized : "";
  }

  function normalizeTimestamp(value, fallback) {
    const timestamp = Number(value);
    return Number.isFinite(timestamp) && timestamp >= 0 ? timestamp : fallback;
  }

  function normalizeAuthorName(value, fallback) {
    const normalized =
      typeof value === "string" ? value.trim().slice(0, 120) : "";
    return normalized || fallback;
  }

  function normalizeContent(value) {
    if (typeof value !== "string") return "";
    const normalized = value
      .replace(/\r\n?/gu, "\n")
      .trim();
    return Array.from(normalized).slice(0, MAX_CONTENT_LENGTH).join("");
  }

  function validateContent(value) {
    if (typeof value !== "string") {
      return {
        ok: false,
        error: "请写一点想发布的内容。",
        value: "",
      };
    }

    const normalized = value.replace(/\r\n?/gu, "\n").trim();
    const characters = Array.from(normalized);
    if (!characters.length) {
      return {
        ok: false,
        error: "请写一点想发布的内容。",
        value: "",
      };
    }
    if (characters.length > MAX_CONTENT_LENGTH) {
      return {
        ok: false,
        error: `朋友圈内容不能超过 ${MAX_CONTENT_LENGTH} 个字符。`,
        value: characters.slice(0, MAX_CONTENT_LENGTH).join(""),
      };
    }

    return {
      ok: true,
      error: "",
      value: normalized,
    };
  }

  function normalizeUniqueImageIds(value, maxCount) {
    const seen = new Set();
    const imageIds = [];
    (Array.isArray(value) ? value : []).forEach((item) => {
      const id = normalizeStableId(item);
      if (!id || seen.has(id) || imageIds.length >= maxCount) return;
      seen.add(id);
      imageIds.push(id);
    });
    return imageIds;
  }

  function normalizeImageIds(value) {
    return normalizeUniqueImageIds(value, MAX_IMAGE_COUNT);
  }

  function normalizeVisibleCharacterIds(value) {
    if (!Array.isArray(value)) return null;
    const seen = new Set();
    const ids = [];
    value.forEach((item) => {
      const id = normalizeStableId(item);
      if (!id || seen.has(id)) return;
      seen.add(id);
      ids.push(id);
    });
    return ids;
  }

  function normalizeImageResourceIds(value) {
    return normalizeUniqueImageIds(value, Number.POSITIVE_INFINITY);
  }

  function validateMoment(value, imageIdsValue = []) {
    const normalized = typeof value === "string"
      ? value.replace(/\r\n?/gu, "\n").trim()
      : "";
    const characters = Array.from(normalized);
    const rawImageIds = Array.isArray(imageIdsValue) ? imageIdsValue : [];
    const imageIds = normalizeImageIds(rawImageIds);

    if (rawImageIds.length > MAX_IMAGE_COUNT) {
      return {
        ok: false,
        error: `每条朋友圈最多添加 ${MAX_IMAGE_COUNT} 张照片。`,
        content: characters.slice(0, MAX_CONTENT_LENGTH).join(""),
        imageIds: imageIds.slice(0, MAX_IMAGE_COUNT),
      };
    }
    if (characters.length > MAX_CONTENT_LENGTH) {
      return {
        ok: false,
        error: `朋友圈内容不能超过 ${MAX_CONTENT_LENGTH} 个字符。`,
        content: characters.slice(0, MAX_CONTENT_LENGTH).join(""),
        imageIds,
      };
    }
    if (!characters.length && !imageIds.length) {
      return {
        ok: false,
        error: "请写一点想发布的内容，或添加至少一张照片。",
        content: "",
        imageIds: [],
      };
    }

    return {
      ok: true,
      error: "",
      content: normalized,
      imageIds,
    };
  }

  function normalizeComment(value) {
    if (typeof value !== "string") return "";
    return Array.from(value.replace(/\r\n?/gu, "\n").trim())
      .slice(0, MAX_COMMENT_LENGTH)
      .join("");
  }

  function validateReply(value) {
    if (typeof value !== "string") {
      return {
        ok: false,
        error: "请写一点回复内容。",
        value: "",
      };
    }

    const normalized = value.replace(/\r\n?/gu, "\n").trim();
    const characters = Array.from(normalized);
    if (!characters.length) {
      return {
        ok: false,
        error: "请写一点回复内容。",
        value: "",
      };
    }
    if (characters.length > MAX_REPLY_LENGTH) {
      return {
        ok: false,
        error: `回复不能超过 ${MAX_REPLY_LENGTH} 个字符。`,
        value: characters.slice(0, MAX_REPLY_LENGTH).join(""),
      };
    }

    return {
      ok: true,
      error: "",
      value: normalized,
    };
  }

  function normalizeReply(value, now = Date.now()) {
    const source = value && typeof value === "object" ? value : {};
    const status = Object.values(REPLY_STATUS).includes(source.status)
      ? source.status
      : REPLY_STATUS.SENT;
    return {
      id: normalizeStableId(source.id),
      author:
        source.author === REPLY_AUTHOR.CHARACTER
          ? REPLY_AUTHOR.CHARACTER
          : REPLY_AUTHOR.USER,
      content: normalizeComment(source.content),
      status,
      replyToId: normalizeStableId(source.replyToId),
      error: normalizeInteractionError(source.error),
      createdAt: normalizeTimestamp(source.createdAt, now),
      updatedAt: normalizeTimestamp(source.updatedAt, now),
    };
  }

  function normalizeReplies(value, now = Date.now()) {
    const byId = new Map();
    (Array.isArray(value) ? value : []).forEach((record, index) => {
      const reply = normalizeReply(record, now);
      const needsPlaceholder =
        reply.status === REPLY_STATUS.PENDING ||
        reply.status === REPLY_STATUS.FAILED;
      if (!reply.id || (!reply.content && !needsPlaceholder)) return;
      const existing = byId.get(reply.id);
      if (!existing || reply.updatedAt >= existing.reply.updatedAt) {
        byId.set(reply.id, { reply, index });
      }
    });
    return [...byId.values()]
      .sort(
        (left, right) =>
          left.reply.createdAt - right.reply.createdAt ||
          left.reply.updatedAt - right.reply.updatedAt ||
          left.index - right.index,
      )
      .map((entry) => entry.reply);
  }

  function normalizeInteractionStatus(value) {
    return Object.values(INTERACTION_STATUS).includes(value)
      ? value
      : INTERACTION_STATUS.FAILED;
  }

  function normalizeInteractionError(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const title = String(value.title || "").trim().slice(0, 200);
    const message = String(value.message || "").trim().slice(0, 1600);
    const nextStep = String(value.nextStep || "").trim().slice(0, 1600);
    if (!title && !message && !nextStep) return null;
    return {
      title: title || "角色互动失败",
      message: message || "模型服务没有返回可显示的原因。",
      nextStep:
        nextStep || "检查 API 设置和网络后，点击这条动态上的“重试”。",
      status: Math.max(0, Number(value.status) || 0),
    };
  }

  function normalizeInteraction(value, now = Date.now()) {
    const source = value && typeof value === "object" ? value : {};
    return {
      characterId: normalizeStableId(source.characterId),
      characterName:
        typeof source.characterName === "string"
          ? source.characterName.trim().slice(0, 120)
          : "",
      liked: source.liked === true,
      comment: normalizeComment(source.comment),
      status: normalizeInteractionStatus(source.status),
      error: normalizeInteractionError(source.error),
      replies: normalizeReplies(source.replies, now),
      createdAt: normalizeTimestamp(source.createdAt, now),
      updatedAt: normalizeTimestamp(source.updatedAt, now),
    };
  }

  function normalizeInteractions(value, now = Date.now()) {
    const byCharacterId = new Map();
    (Array.isArray(value) ? value : []).forEach((record) => {
      const interaction = normalizeInteraction(record, now);
      if (!interaction.characterId) return;
      const existing = byCharacterId.get(interaction.characterId);
      if (!existing || interaction.updatedAt >= existing.updatedAt) {
        byCharacterId.set(interaction.characterId, interaction);
      }
    });
    return [...byCharacterId.values()];
  }

  function isCharacterAuthorThread(moment, interaction) {
    return Boolean(
      moment?.authorType === AUTHOR_TYPE.CHARACTER &&
        normalizeStableId(moment.authorId) &&
        normalizeStableId(moment.authorId) ===
          normalizeStableId(interaction?.characterId),
    );
  }

  function ensureCharacterAuthorThread(moment, interactions, now) {
    if (moment.authorType !== AUTHOR_TYPE.CHARACTER) return interactions;
    const existing = interactions.find((interaction) =>
      isCharacterAuthorThread(moment, interaction),
    );
    const authorThread = normalizeInteraction(
      {
        ...(existing || {}),
        characterId: moment.authorId,
        characterName: moment.authorName,
        liked: false,
        comment: "",
        status: INTERACTION_STATUS.SENT,
        error: null,
        replies: existing?.replies || [],
        createdAt: existing?.createdAt ?? moment.createdAt,
        updatedAt: existing?.updatedAt ?? moment.updatedAt,
      },
      now,
    );
    if (!existing) return [...interactions, authorThread];
    return interactions.map((interaction) =>
      interaction === existing ? authorThread : interaction,
    );
  }

  function normalizeMoment(value, now = Date.now()) {
    const source = value && typeof value === "object" ? value : {};
    const authorId = normalizeStableId(source.authorId);
    const authorType =
      source.authorType === AUTHOR_TYPE.CHARACTER && authorId
        ? AUTHOR_TYPE.CHARACTER
        : AUTHOR_TYPE.USER;
    const moment = {
      id: normalizeStableId(source.id),
      authorType,
      authorId: authorType === AUTHOR_TYPE.CHARACTER ? authorId : "",
      authorName: normalizeAuthorName(
        source.authorName,
        authorType === AUTHOR_TYPE.CHARACTER ? "角色" : "我",
      ),
      authorAvatarId:
        authorType === AUTHOR_TYPE.CHARACTER
          ? normalizeStableId(source.authorAvatarId)
          : "",
      content: normalizeContent(source.content),
      imageIds: normalizeImageIds(source.imageIds),
      visibleCharacterIds: normalizeVisibleCharacterIds(
        source.visibleCharacterIds,
      ),
      createdAt: normalizeTimestamp(source.createdAt, now),
      updatedAt: normalizeTimestamp(source.updatedAt, now),
    };
    moment.interactions = ensureCharacterAuthorThread(
      moment,
      normalizeInteractions(source.interactions, now),
      now,
    );
    return moment;
  }

  function sortMoments(records) {
    return (Array.isArray(records) ? records : [])
      .map((record, index) => ({
        record: normalizeMoment(record),
        index,
      }))
      .sort(
        (left, right) =>
          right.record.createdAt - left.record.createdAt ||
          right.record.updatedAt - left.record.updatedAt ||
          left.index - right.index,
      )
      .map((entry) => entry.record);
  }

  function normalizeMomentData(value) {
    const source = value && typeof value === "object" ? value : {};
    const seenIds = new Set();
    const moments = [];

    (Array.isArray(source.moments) ? source.moments : []).forEach((record) => {
      const moment = normalizeMoment(record);
      if (
        !moment.id ||
        (!moment.content && !moment.imageIds.length) ||
        seenIds.has(moment.id)
      ) {
        return;
      }
      seenIds.add(moment.id);
      moments.push(moment);
    });

    return {
      version: VERSION,
      moments: sortMoments(moments),
    };
  }

  function createId(now) {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return `moment-${crypto.randomUUID()}`;
    }
    fallbackIdSequence += 1;
    return `moment-${now}-${fallbackIdSequence}`;
  }

  function createImageId() {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return `moment-photo-${crypto.randomUUID()}`;
    }
    fallbackIdSequence += 1;
    return `moment-photo-${Date.now()}-${fallbackIdSequence}`;
  }

  function createReplyId(now) {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return `moment-reply-${crypto.randomUUID()}`;
    }
    fallbackIdSequence += 1;
    return `moment-reply-${now}-${fallbackIdSequence}`;
  }

  function createReply(value, options = {}) {
    const validation = validateReply(value);
    if (!validation.ok) {
      const error = new Error(validation.error);
      error.code = "INVALID_MOMENT_REPLY";
      throw error;
    }

    const now = normalizeTimestamp(options.now, Date.now());
    return {
      id: normalizeStableId(options.id) || createReplyId(now),
      author: REPLY_AUTHOR.USER,
      content: validation.value,
      status: REPLY_STATUS.SENT,
      replyToId: "",
      error: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  function createCharacterReplyPlaceholder(userReply, options = {}) {
    const source =
      userReply && typeof userReply === "object"
        ? normalizeReply(userReply, options.now)
        : null;
    if (
      !source ||
      !source.id ||
      source.author !== REPLY_AUTHOR.USER ||
      !source.content
    ) {
      throw new Error("生成角色回复前缺少有效的用户回复。");
    }

    const now = normalizeTimestamp(options.now, Date.now());
    return normalizeReply(
      {
        id: normalizeStableId(options.id) || createReplyId(now),
        author: REPLY_AUTHOR.CHARACTER,
        content: "",
        status: REPLY_STATUS.PENDING,
        replyToId: source.id,
        error: null,
        createdAt: now,
        updatedAt: now,
      },
      now,
    );
  }

  function createMoment(value, options = {}) {
    const validation = validateMoment(value, options.imageIds);
    if (!validation.ok) {
      const error = new Error(validation.error);
      error.code = "INVALID_MOMENT_CONTENT";
      throw error;
    }

    const now = normalizeTimestamp(options.now, Date.now());
    const id = normalizeStableId(options.id) || createId(now);
    return {
      id,
      authorType: AUTHOR_TYPE.USER,
      authorId: "",
      authorName: "我",
      authorAvatarId: "",
      content: validation.content,
      imageIds: validation.imageIds,
      visibleCharacterIds: normalizeVisibleCharacterIds(
        options.visibleCharacterIds,
      ),
      createdAt: now,
      updatedAt: now,
      interactions: [],
    };
  }

  function canCharacterViewMoment(moment, characterId) {
    const normalizedCharacterId = normalizeStableId(characterId);
    if (!normalizedCharacterId) return false;
    const visibleCharacterIds = normalizeVisibleCharacterIds(
      moment?.visibleCharacterIds,
    );
    return (
      visibleCharacterIds === null ||
      visibleCharacterIds.includes(normalizedCharacterId)
    );
  }

  function createCharacterMoment(value, character, options = {}) {
    const validation = validateMoment(value, []);
    if (!validation.ok) {
      const error = new Error(validation.error);
      error.code = "INVALID_MOMENT_CONTENT";
      throw error;
    }

    const authorId = normalizeStableId(character?.id);
    const authorName = normalizeAuthorName(character?.name, "");
    if (!authorId || !authorName) {
      const error = new Error("角色朋友圈缺少稳定的角色编号或名字。");
      error.code = "INVALID_MOMENT_AUTHOR";
      throw error;
    }

    const now = normalizeTimestamp(options.now, Date.now());
    return normalizeMoment({
      id: normalizeStableId(options.id) || createId(now),
      authorType: AUTHOR_TYPE.CHARACTER,
      authorId,
      authorName,
      authorAvatarId: normalizeStableId(character?.avatarId),
      content: validation.content,
      imageIds: [],
      createdAt: now,
      updatedAt: now,
      interactions: [],
    }, now);
  }

  function addMoment(data, moment) {
    const normalizedMoment = normalizeMoment(moment);
    if (
      !normalizedMoment.id ||
      (!normalizedMoment.content && !normalizedMoment.imageIds.length)
    ) {
      throw new Error("朋友圈记录缺少稳定编号、正文或照片。");
    }
    const normalizedData = normalizeMomentData(data);
    return normalizeMomentData({
      version: VERSION,
      moments: [normalizedMoment, ...normalizedData.moments],
    });
  }

  function addMoments(data, moments) {
    const additions = (Array.isArray(moments) ? moments : []).map(
      (moment) => normalizeMoment(moment),
    );
    additions.forEach((moment) => {
      if (
        !moment.id ||
        (!moment.content && !moment.imageIds.length)
      ) {
        throw new Error("朋友圈记录缺少稳定编号、正文或照片。");
      }
    });
    if (!additions.length) return normalizeMomentData(data);
    const normalizedData = normalizeMomentData(data);
    return normalizeMomentData({
      version: VERSION,
      moments: [...additions, ...normalizedData.moments],
    });
  }

  function getMoment(data, momentId) {
    const id = normalizeStableId(momentId);
    if (!id) return null;
    return (
      normalizeMomentData(data).moments.find((moment) => moment.id === id) ||
      null
    );
  }

  function createInteraction(value, options = {}) {
    const source = value && typeof value === "object" ? value : {};
    const characterId = normalizeStableId(source.characterId);
    if (!characterId) {
      throw new Error("角色互动缺少稳定角色编号。");
    }
    const now = normalizeTimestamp(options.now, Date.now());
    return normalizeInteraction(
      {
        ...source,
        characterId,
        liked: false,
        comment: "",
        status: INTERACTION_STATUS.PENDING,
        error: null,
        createdAt: now,
        updatedAt: now,
      },
      now,
    );
  }

  function addInteractions(data, momentId, interactions, now = Date.now()) {
    const id = normalizeStableId(momentId);
    if (!id) throw new Error("找不到要添加互动的朋友圈。");
    const normalizedData = normalizeMomentData(data);
    let found = false;
    const moments = normalizedData.moments.map((moment) => {
      if (moment.id !== id) return moment;
      found = true;
      const existingIds = new Set(
        moment.interactions.map((interaction) => interaction.characterId),
      );
      const additions = normalizeInteractions(interactions, now).filter(
        (interaction) => !existingIds.has(interaction.characterId),
      );
      return {
        ...moment,
        interactions: [...moment.interactions, ...additions],
        updatedAt: additions.length ? now : moment.updatedAt,
      };
    });
    if (!found) throw new Error("要添加互动的朋友圈已经不存在。");
    return normalizeMomentData({
      version: VERSION,
      moments,
    });
  }

  function updateInteraction(
    data,
    momentId,
    characterId,
    changes,
    now = Date.now(),
  ) {
    const normalizedMomentId = normalizeStableId(momentId);
    const normalizedCharacterId = normalizeStableId(characterId);
    if (!normalizedMomentId || !normalizedCharacterId) {
      throw new Error("更新角色互动时缺少稳定编号。");
    }
    const patch = changes && typeof changes === "object" ? changes : {};
    const normalizedData = normalizeMomentData(data);
    let foundMoment = false;
    let foundInteraction = false;
    const moments = normalizedData.moments.map((moment) => {
      if (moment.id !== normalizedMomentId) return moment;
      foundMoment = true;
      const interactions = moment.interactions.map((interaction) => {
        if (interaction.characterId !== normalizedCharacterId) {
          return interaction;
        }
        foundInteraction = true;
        return normalizeInteraction(
          {
            ...interaction,
            ...patch,
            characterId: interaction.characterId,
            updatedAt: now,
          },
          now,
        );
      });
      return {
        ...moment,
        interactions,
        updatedAt: foundInteraction ? now : moment.updatedAt,
      };
    });
    if (!foundMoment) throw new Error("要更新互动的朋友圈已经不存在。");
    if (!foundInteraction) throw new Error("要更新的角色互动已经不存在。");
    return normalizeMomentData({
      version: VERSION,
      moments,
    });
  }

  function appendUserReply(
    data,
    momentId,
    characterId,
    content,
    options = {},
  ) {
    const normalizedMomentId = normalizeStableId(momentId);
    const normalizedCharacterId = normalizeStableId(characterId);
    if (!normalizedMomentId || !normalizedCharacterId) {
      throw new Error("回复角色评论时缺少稳定编号。");
    }

    const validation = validateReply(content);
    if (!validation.ok) {
      const error = new Error(validation.error);
      error.code = "INVALID_MOMENT_REPLY";
      throw error;
    }

    const now = normalizeTimestamp(options.now, Date.now());
    const reply = createReply(validation.value, {
      id: options.id,
      now,
    });
    const characterReply = createCharacterReplyPlaceholder(reply, {
      id: options.characterReplyId,
      now,
    });
    const normalizedData = normalizeMomentData(data);
    let foundMoment = false;
    let foundInteraction = false;
    const moments = normalizedData.moments.map((moment) => {
      if (moment.id !== normalizedMomentId) return moment;
      foundMoment = true;
      const interactions = moment.interactions.map((interaction) => {
        if (interaction.characterId !== normalizedCharacterId) {
          return interaction;
        }
        if (
          !interaction.comment &&
          !isCharacterAuthorThread(moment, interaction)
        ) {
          throw new Error("这条角色评论已经不存在。");
        }
        foundInteraction = true;
        return {
          ...interaction,
          replies: [...interaction.replies, reply, characterReply],
          updatedAt: now,
        };
      });
      return {
        ...moment,
        interactions,
        updatedAt: foundInteraction ? now : moment.updatedAt,
      };
    });
    if (!foundMoment) throw new Error("要回复的朋友圈已经不存在。");
    if (!foundInteraction) throw new Error("要回复的角色评论已经不存在。");

    return {
      data: normalizeMomentData({
        version: VERSION,
        moments,
      }),
      reply,
      characterReply,
    };
  }

  function updateCharacterReply(
    data,
    momentId,
    characterId,
    userReplyId,
    changes,
    now = Date.now(),
  ) {
    const normalizedMomentId = normalizeStableId(momentId);
    const normalizedCharacterId = normalizeStableId(characterId);
    const normalizedUserReplyId = normalizeStableId(userReplyId);
    if (
      !normalizedMomentId ||
      !normalizedCharacterId ||
      !normalizedUserReplyId
    ) {
      throw new Error("更新角色评论回复时缺少稳定编号。");
    }

    const patch = changes && typeof changes === "object" ? changes : {};
    const normalizedData = normalizeMomentData(data);
    let foundMoment = false;
    let foundInteraction = false;
    let foundReply = false;
    const moments = normalizedData.moments.map((moment) => {
      if (moment.id !== normalizedMomentId) return moment;
      foundMoment = true;
      const interactions = moment.interactions.map((interaction) => {
        if (interaction.characterId !== normalizedCharacterId) {
          return interaction;
        }
        foundInteraction = true;
        const replies = interaction.replies.map((reply) => {
          if (
            reply.author !== REPLY_AUTHOR.CHARACTER ||
            reply.replyToId !== normalizedUserReplyId
          ) {
            return reply;
          }
          foundReply = true;
          return normalizeReply(
            {
              ...reply,
              ...patch,
              author: REPLY_AUTHOR.CHARACTER,
              replyToId: normalizedUserReplyId,
              updatedAt: now,
            },
            now,
          );
        });
        return {
          ...interaction,
          replies,
          updatedAt: foundReply ? now : interaction.updatedAt,
        };
      });
      return {
        ...moment,
        interactions,
        updatedAt: foundReply ? now : moment.updatedAt,
      };
    });
    if (!foundMoment) throw new Error("要更新回复的朋友圈已经不存在。");
    if (!foundInteraction) throw new Error("要更新的角色评论已经不存在。");
    if (!foundReply) throw new Error("要更新的角色回复已经不存在。");
    return normalizeMomentData({
      version: VERSION,
      moments,
    });
  }

  function findThread(data, momentId, characterId) {
    const moment = getMoment(data, momentId);
    if (!moment) return null;
    const interaction =
      moment.interactions.find(
        (entry) => entry.characterId === normalizeStableId(characterId),
      ) || null;
    if (!interaction) return null;
    return {
      moment,
      interaction,
    };
  }

  function recoverInterruptedInteractions(data, now = Date.now()) {
    const normalizedData = normalizeMomentData(data);
    let recovered = 0;
    const moments = normalizedData.moments.map((moment) => {
      let changed = false;
      const interactions = moment.interactions.map((interaction) => {
        if (interaction.status !== INTERACTION_STATUS.PENDING) {
          return interaction;
        }
        changed = true;
        recovered += 1;
        return normalizeInteraction(
          {
            ...interaction,
            status: INTERACTION_STATUS.FAILED,
            error: {
              title: "角色互动被中断",
              message:
                "页面在生成点赞和评论时被刷新或关闭，本次没有收到完整结果。",
              nextStep:
                "确认 API 设置和网络可用后，点击该角色旁边的“重试”。",
              status: 0,
            },
            updatedAt: now,
          },
          now,
        );
      });
      return changed
        ? {
            ...moment,
            interactions,
            updatedAt: now,
          }
        : moment;
    });
    return {
      data: normalizeMomentData({
        version: VERSION,
        moments,
      }),
      recovered,
    };
  }

  function recoverInterruptedReplies(data, now = Date.now()) {
    const normalizedData = normalizeMomentData(data);
    let recovered = 0;
    const moments = normalizedData.moments.map((moment) => {
      let changed = false;
      const interactions = moment.interactions.map((interaction) => {
        let interactionChanged = false;
        const replies = interaction.replies.map((reply) => {
          if (
            reply.author !== REPLY_AUTHOR.CHARACTER ||
            reply.status !== REPLY_STATUS.PENDING
          ) {
            return reply;
          }
          interactionChanged = true;
          changed = true;
          recovered += 1;
          return normalizeReply(
            {
              ...reply,
              status: REPLY_STATUS.FAILED,
              error: {
                title: "角色回复被中断",
                message:
                  "页面在生成这条回复时被刷新或关闭，本次没有收到完整结果。",
                nextStep:
                  "确认 API 设置和网络可用后，点击这条回复旁的“重试”。",
                status: 0,
              },
              updatedAt: now,
            },
            now,
          );
        });
        return interactionChanged
          ? {
              ...interaction,
              replies,
              updatedAt: now,
            }
          : interaction;
      });
      return changed
        ? {
            ...moment,
            interactions,
            updatedAt: now,
          }
        : moment;
    });
    return {
      data: normalizeMomentData({
        version: VERSION,
        moments,
      }),
      recovered,
    };
  }

  function getMomentStats(dataOrMoment) {
    const moment =
      dataOrMoment &&
      typeof dataOrMoment === "object" &&
      Array.isArray(dataOrMoment.moments)
        ? null
        : normalizeMoment(dataOrMoment);
    if (!moment) {
      return { replyCount: 0, likeCount: 0 };
    }
    if (moment.authorType === AUTHOR_TYPE.CHARACTER) {
      return { replyCount: 0, likeCount: 0 };
    }

    const sentInteractions = moment.interactions.filter(
      (interaction) => interaction.status === INTERACTION_STATUS.SENT,
    );
    const commentReplyCount = sentInteractions.reduce(
      (count, interaction) =>
        count +
        (interaction.comment ? 1 : 0) +
        interaction.replies.filter(
          (reply) => reply.status === REPLY_STATUS.SENT,
        ).length,
      0,
    );
    return {
      replyCount: commentReplyCount,
      likeCount: sentInteractions.filter(
        (interaction) => interaction.liked,
      ).length,
    };
  }

  return Object.freeze({
    APP_DATA_ID,
    VERSION,
    MAX_CONTENT_LENGTH,
    MAX_IMAGE_COUNT,
    MAX_COMMENT_LENGTH,
    MAX_REPLY_LENGTH,
    AUTHOR_TYPE,
    INTERACTION_STATUS,
    REPLY_AUTHOR,
    REPLY_STATUS,
    normalizeStableId,
    normalizeContent,
    normalizeImageIds,
    normalizeImageResourceIds,
    normalizeVisibleCharacterIds,
    normalizeComment,
    normalizeReply,
    normalizeReplies,
    validateContent,
    validateMoment,
    validateReply,
    canCharacterViewMoment,
    normalizeInteraction,
    normalizeInteractions,
    isCharacterAuthorThread,
    normalizeMoment,
    normalizeMomentData,
    sortMoments,
    createImageId,
    createReplyId,
    createMoment,
    createReply,
    createCharacterReplyPlaceholder,
    addMoment,
    addMoments,
    getMoment,
    createCharacterMoment,
    createInteraction,
    addInteractions,
    updateInteraction,
    appendUserReply,
    updateCharacterReply,
    findThread,
    recoverInterruptedInteractions,
    recoverInterruptedReplies,
    getMomentStats,
  });
});
