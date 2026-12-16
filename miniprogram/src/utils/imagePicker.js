function baseName(path) {
  const value = String(path || '').replace(/\\/g, '/');
  return value.split('/').pop() || `image_${Date.now()}.jpg`;
}

function showChooseError(message) {
  uni.showToast({
    title: message || '当前客户端暂不支持选择图片，请更新 App 后重试',
    icon: 'none',
    duration: 2800,
  });
}

function normalizeUniResult(result, count) {
  const paths = Array.isArray(result?.tempFilePaths) ? result.tempFilePaths : [];
  const files = Array.isArray(result?.tempFiles) ? result.tempFiles : [];
  const rows = (paths.length ? paths : files)
    .slice(0, count)
    .map((item, index) => {
      if (typeof item === 'string') {
        return { path: item, size: Number(files[index]?.size) || 0 };
      }
      return {
        path: item?.path || item?.tempFilePath || '',
        size: Number(item?.size) || 0,
      };
    })
    .filter((item) => item.path);
  if (!rows.length) throw new Error('未选择图片');
  return rows.map((item) => ({ ...item, name: baseName(item.path) }));
}

function resolveFileSize(path) {
  return new Promise((resolve) => {
    if (typeof uni.getFileInfo !== 'function') {
      resolve(0);
      return;
    }
    uni.getFileInfo({
      filePath: path,
      success: (result) => resolve(Number(result.size) || 0),
      fail: () => resolve(0),
    });
  });
}

function stripBase64Prefix(value) {
  const text = String(value || '');
  return text.replace(/^data:[^;]+;base64,/, '');
}

function readWithUniFileSystem(filePath) {
  return new Promise((resolve, reject) => {
    if (typeof uni.getFileSystemManager !== 'function') {
      reject(new Error('当前客户端不支持读取图片文件'));
      return;
    }
    uni.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: (result) => resolve(String(result.data || '')),
      fail: reject,
    });
  });
}

function readWithBrowser(filePath) {
  // #ifdef H5
  if (String(filePath).startsWith('data:')) {
    return Promise.resolve(stripBase64Prefix(filePath));
  }
  return fetch(filePath)
    .then((response) => response.blob())
    .then((blob) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(stripBase64Prefix(reader.result));
      reader.onerror = () => reject(new Error('图片读取失败'));
      reader.readAsDataURL(blob);
    }));
  // #endif
  return Promise.reject(new Error('当前环境不支持浏览器图片读取'));
}

function readWithPlusIo(filePath) {
  // #ifdef APP-PLUS
  if (typeof plus === 'undefined' || !plus.io?.resolveLocalFileSystemURL) {
    return Promise.reject(new Error('当前客户端不支持本地图片读取'));
  }
  return new Promise((resolve, reject) => {
    const localPath = plus.io.convertLocalFileSystemURL
      ? plus.io.convertLocalFileSystemURL(filePath)
      : filePath;
    plus.io.resolveLocalFileSystemURL(
      localPath,
      (entry) => {
        entry.file(
          (file) => {
            const reader = new plus.io.FileReader();
            reader.onload = (event) => resolve(stripBase64Prefix(event.target.result));
            reader.onerror = () => reject(new Error('图片读取失败'));
            reader.readAsDataURL(file);
          },
          () => reject(new Error('无法读取所选图片')),
        );
      },
      () => reject(new Error('无法访问所选图片')),
    );
  });
  // #endif
  return Promise.reject(new Error('当前环境不支持 App 图片读取'));
}

export function readFileAsBase64(filePath) {
  const path = String(filePath || '');
  if (!path) return Promise.reject(new Error('图片路径为空'));
  // #ifdef APP-PLUS
  return readWithPlusIo(path)
    .catch(() => readWithUniFileSystem(path))
    .catch(() => {
      throw new Error('图片读取失败，请重新选择');
    });
  // #endif
  // #ifdef H5
  return readWithBrowser(path);
  // #endif
  // #ifdef MP-WEIXIN
  return readWithUniFileSystem(path);
  // #endif
  return readWithUniFileSystem(path);
}

function chooseWithPlus(count) {
  // #ifdef APP-PLUS
  if (typeof plus === 'undefined' || !plus.gallery?.pick) {
    return Promise.reject(new Error('当前客户端未安装系统相册能力'));
  }
  return new Promise((resolve, reject) => {
    plus.gallery.pick(
      (selected) => {
        const paths = (Array.isArray(selected) ? selected : [selected])
          .map((item) => String(item || ''))
          .filter(Boolean)
          .slice(0, count);
        if (!paths.length) {
          reject(new Error('未选择图片'));
          return;
        }
        resolve(paths.map((path) => ({ path, size: 0, name: baseName(path) })));
      },
      (error) => reject(new Error(error?.message || '选择图片失败')),
      { filter: 'image', multiple: count > 1, maximum: count, system: true },
    );
  });
  // #endif
  return Promise.reject(new Error('当前客户端暂不支持选择图片'));
}

export function chooseImageFiles(options = {}) {
  const count = Math.max(1, Number(options.count) || 1);
  const compressed = options.compressed !== false;
  if (typeof uni.chooseImage !== 'function') {
    return chooseWithPlus(count).catch((error) => {
      showChooseError(error?.message);
      throw error;
    });
  }
  return new Promise((resolve, reject) => {
    uni.chooseImage({
      count,
      sourceType: ['album', 'camera'],
      sizeType: compressed ? ['compressed'] : ['original'],
      success: async (result) => {
        try {
          const files = normalizeUniResult(result, count);
          resolve(await Promise.all(files.map(async (file) => ({
            ...file,
            size: file.size || await resolveFileSize(file.path),
          }))));
        } catch (error) {
          reject(error);
        }
      },
      fail: (error) => {
        const message = String(error?.errMsg || error?.message || '选择图片失败');
        if (!/cancel/i.test(message)) showChooseError(message);
        reject(new Error(message));
      },
    });
  });
}
