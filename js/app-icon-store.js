"use strict";

((root) => {
  const model = root.PocketLabAppIconModel;
  const storage = root.PocketLabStorage;

  function requireDependencies() {
    if (!model) {
      throw new Error("APP 图标配置模型没有加载。");
    }
    if (!storage) {
      throw new Error("本机存储模块没有加载。");
    }
  }

  function isImageBlob(blob) {
    return (
      blob instanceof Blob &&
      blob.size > 0 &&
      String(blob.type || "").toLowerCase().startsWith("image/")
    );
  }

  function canDecodeImage(blob) {
    if (
      typeof Image !== "function" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      return Promise.resolve(true);
    }

    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const image = new Image();
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        image.onload = null;
        image.onerror = null;
        try {
          URL.revokeObjectURL(url);
        } catch {
          // The validation result is more useful than URL cleanup failures.
        }
        resolve(result);
      };
      image.onload = () =>
        finish(Number(image.naturalWidth) > 0 && Number(image.naturalHeight) > 0);
      image.onerror = () => finish(false);
      image.src = url;
    });
  }

  async function load() {
    requireDependencies();
    const record = await storage.getAppData(model.STORAGE_KEY);
    const metadata = model.normalizeMetadata(record && record.data);
    const blobs = {};
    const missingImageIds = [];

    await Promise.all(
      model.APPS.map(async (app) => {
        const state = metadata.apps[app.id];
        if (!state.imageId) return;
        const blob = await storage.getImageBlob(state.imageId);
        if (!isImageBlob(blob) || !(await canDecodeImage(blob))) {
          missingImageIds.push(app.id);
          return;
        }
        blobs[app.id] = blob;
      }),
    );

    return {
      metadata,
      blobs,
      missingImageIds,
    };
  }

  async function saveMetadata(metadata) {
    requireDependencies();
    const normalized = model.normalizeMetadata(metadata);
    await storage.saveAppData(model.STORAGE_KEY, normalized);
    return normalized;
  }

  async function saveIcon(metadata, appId, blob) {
    requireDependencies();
    const app = model.getApp(appId);
    if (!app) {
      throw new Error("要上传图标的 APP 不存在。");
    }
    if (!isImageBlob(blob)) {
      throw new Error("图标文件不是可保存的图片。");
    }

    const normalized = model.normalizeMetadata(metadata);
    normalized.apps[app.id].imageId = app.imageId;
    await storage.saveAppDataWithImage(
      model.STORAGE_KEY,
      normalized,
      blob,
      {
        id: app.imageId,
        mimeType: blob.type,
      },
    );
    return {
      metadata: normalized,
      blob,
    };
  }

  async function resetIcon(metadata, appId) {
    requireDependencies();
    const app = model.getApp(appId);
    if (!app) {
      throw new Error("要恢复图标的 APP 不存在。");
    }

    const normalized = model.normalizeMetadata(metadata);
    normalized.apps[app.id].imageId = "";
    await storage.saveAppData(model.STORAGE_KEY, normalized);

    let cleanupError = null;
    try {
      await storage.deleteImageIfUnused(app.imageId);
    } catch (error) {
      cleanupError = error;
    }
    return {
      metadata: normalized,
      cleanupError,
    };
  }

  root.PocketLabAppIconStore = Object.freeze({
    load,
    saveMetadata,
    saveIcon,
    resetIcon,
  });
})(window);
