const {
  app,
  BaseWindow,
  WebContentsView,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  session,
  shell,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const APP_DATA_ROOT = app.isPackaged
  ? path.join(path.dirname(process.execPath), 'data')
  : path.join(__dirname, '..', '.profile');
const POSITIONAL_WRITE_ERRORS = new Set(['EPERM', 'EACCES']);

function ensureDirectory(directory) {
  try {
    fs.mkdirSync(directory, { recursive: true });
    return true;
  } catch (error) {
    if (!POSITIONAL_WRITE_ERRORS.has(error?.code)) throw error;
    return false;
  }
}

ensureDirectory(APP_DATA_ROOT);
app.setPath('userData', APP_DATA_ROOT);
try { app.setPath('crashDumps', path.join(APP_DATA_ROOT, 'Crashpad')); } catch {}

const LOG_FILE = path.join(APP_DATA_ROOT, 'desktop.log');

function writeLog(message) {
  try {
    fs.appendFileSync(
      LOG_FILE,
      `[${new Date().toISOString()}] ${message}\r\n`,
      'utf8',
    );
  } catch {}
}

process.on('uncaughtException', (error) => writeLog(`uncaughtException ${error.stack || error}`));
process.on('unhandledRejection', (error) => writeLog(`unhandledRejection ${error?.stack || error}`));
writeLog(`boot pid=${process.pid} electron=${process.versions.electron}`);

const APP_NAME = 'Engineer-Compass';
const WEB_BASE = 'https://gkjsdh.xyz';
const PARTITION = 'persist:engineer-compass';
const TOP_BAR_HEIGHT = 68;
const BOTTOM_BAR_HEIGHT = 28;
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 1.5;

let mainWindow = null;
let chromeView = null;
let siteView = null;
let persistentSession = null;
let isQuitting = false;
let lastCrashReloadAt = 0;

const state = {
  url: WEB_BASE + '/',
  path: '/',
  title: APP_NAME,
  canGoBack: false,
  canGoForward: false,
  loading: true,
  zoom: 1,
  status: '正在连接 Engineer-Compass',
  online: true,
};

const navPaths = new Set([
  '/',
  '/schedule',
  '/study',
  '/team',
  '/share',
  '/booking',
  '/purchase',
  '/expense',
  '/manual',
  '/me',
]);

function appPathFor(urlText) {
  try {
    const parsed = new URL(urlText || WEB_BASE);
    return parsed.pathname || '/';
  } catch {
    return '/';
  }
}

function safeWebUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function appUrl(target) {
  if (!target) return WEB_BASE + '/';
  if (/^https?:\/\//i.test(target)) return target;
  return WEB_BASE + (target.startsWith('/') ? target : `/${target}`);
}

function canGoBack() {
  const webContents = siteView?.webContents;
  if (!webContents || webContents.isDestroyed()) return false;
  if (webContents.navigationHistory && typeof webContents.navigationHistory.canGoBack === 'function') {
    return webContents.navigationHistory.canGoBack();
  }
  return typeof webContents.canGoBack === 'function' && webContents.canGoBack();
}

function canGoForward() {
  const webContents = siteView?.webContents;
  if (!webContents || webContents.isDestroyed()) return false;
  if (webContents.navigationHistory && typeof webContents.navigationHistory.canGoForward === 'function') {
    return webContents.navigationHistory.canGoForward();
  }
  return typeof webContents.canGoForward === 'function' && webContents.canGoForward();
}

function goBack() {
  const webContents = siteView?.webContents;
  if (!webContents || webContents.isDestroyed()) return;
  if (webContents.navigationHistory && typeof webContents.navigationHistory.goBack === 'function') {
    webContents.navigationHistory.goBack();
  } else if (typeof webContents.goBack === 'function') {
    webContents.goBack();
  }
}

function goForward() {
  const webContents = siteView?.webContents;
  if (!webContents || webContents.isDestroyed()) return;
  if (webContents.navigationHistory && typeof webContents.navigationHistory.goForward === 'function') {
    webContents.navigationHistory.goForward();
  } else if (typeof webContents.goForward === 'function') {
    webContents.goForward();
  }
}

function sendState() {
  if (!chromeView || chromeView.webContents.isDestroyed()) return;
  chromeView.webContents.send('desktop:state', state);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setTitle(state.title || APP_NAME);
}

function syncState(status) {
  if (!siteView || siteView.webContents.isDestroyed()) return;
  const webContents = siteView.webContents;
  const currentUrl = webContents.getURL() || WEB_BASE + state.path;
  state.url = currentUrl;
  state.path = appPathFor(currentUrl);
  state.title = webContents.getTitle() || APP_NAME;
  state.canGoBack = canGoBack();
  state.canGoForward = canGoForward();
  state.zoom = webContents.getZoomFactor();
  if (status) state.status = status;
  sendState();
}

function layoutViews() {
  if (!mainWindow || !chromeView || !siteView) return;
  const [width, height] = mainWindow.getContentSize();
  chromeView.setBounds({ x: 0, y: 0, width, height });
  siteView.setBounds({
    x: 0,
    y: TOP_BAR_HEIGHT,
    width,
    height: Math.max(1, height - TOP_BAR_HEIGHT - BOTTOM_BAR_HEIGHT),
  });
}

function navigate(target, status = '正在打开页面') {
  if (!siteView || siteView.webContents.isDestroyed()) return;
  const nextUrl = appUrl(target);
  state.loading = true;
  state.status = status;
  sendState();
  siteView.webContents.loadURL(nextUrl).catch((error) => {
    state.loading = false;
    state.online = false;
    state.status = `加载失败：${error.message}`;
    sendState();
  });
}

function reload() {
  if (!siteView || siteView.webContents.isDestroyed()) return;
  state.loading = true;
  state.status = '正在刷新';
  sendState();
  siteView.webContents.reload();
}

function setZoom(rawValue) {
  if (!siteView || siteView.webContents.isDestroyed()) return;
  const value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(rawValue) || 1));
  siteView.webContents.setZoomFactor(value);
  state.zoom = value;
  state.status = `显示比例 ${Math.round(value * 100)}%`;
  sendState();
}

function wireNavigationShortcuts(webContents) {
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = String(input.key || '').toLowerCase();
    const command = input.control || input.meta;

    if (key === 'f5' || (command && key === 'r')) {
      event.preventDefault();
      reload();
      return;
    }
    if (input.alt && key === 'left') {
      event.preventDefault();
      if (canGoBack()) goBack();
      return;
    }
    if (input.alt && key === 'right') {
      event.preventDefault();
      if (canGoForward()) goForward();
      return;
    }
    if (command && (key === '0' || key === 'num0')) {
      event.preventDefault();
      setZoom(1);
      return;
    }
    if (command && (key === '=' || key === '+')) {
      event.preventDefault();
      setZoom((siteView?.webContents.getZoomFactor() || 1) + 0.1);
      return;
    }
    if (command && key === '-') {
      event.preventDefault();
      setZoom((siteView?.webContents.getZoomFactor() || 1) - 0.1);
    }
  });
}

function configureDownloadHandling(targetSession) {
  targetSession.on('will-download', (_event, item) => {
    const suggested = item.getFilename() || 'Engineer-Compass-download';
    const savePath = dialog.showSaveDialogSync(mainWindow, {
      title: '保存下载文件',
      defaultPath: path.join(app.getPath('downloads'), suggested),
      buttonLabel: '保存',
    });
    if (!savePath) {
      item.cancel();
      state.status = '已取消下载';
      sendState();
      return;
    }

    item.setSavePath(savePath);
    state.status = `正在下载 ${suggested}`;
    sendState();
    item.on('updated', (_downloadEvent, downloadState) => {
      if (downloadState === 'progressing') {
        const total = item.getTotalBytes();
        const received = item.getReceivedBytes();
        const percent = total > 0 ? Math.round((received / total) * 100) : 0;
        state.status = `正在下载 ${suggested} ${percent}%`;
        sendState();
      }
    });
    item.once('done', (_downloadEvent, downloadState) => {
      state.status = downloadState === 'completed'
        ? `下载完成：${path.basename(savePath)}`
        : '下载未完成';
      sendState();
    });
  });
}

function configurePermissions(targetSession) {
  const trustedHosts = new Set([
    'gkjsdh.xyz',
    'www.gkjsdh.xyz',
    'github.com',
    'feishu.cn',
    'www.feishu.cn',
    'accounts.feishu.cn',
    'open.feishu.cn',
    'larksuite.com',
  ]);
  const firstPartyOrAuth = (urlText) => {
    try {
      const parsed = new URL(urlText);
      return parsed.protocol === 'https:' && (
        parsed.hostname === 'gkjsdh.xyz'
        || parsed.hostname.endsWith('.gkjsdh.xyz')
        || parsed.hostname.endsWith('.feishu.cn')
        || parsed.hostname.endsWith('.larksuite.com')
        || trustedHosts.has(parsed.hostname)
      );
    } catch {
      return false;
    }
  };
  const nonPrompting = new Set([
    'fullscreen',
    'clipboard-sanitized-write',
  ]);
  const prompted = new Set([
    'media',
    'geolocation',
    'notifications',
    'clipboard-read',
    'midi',
    'midiSysex',
  ]);
  const labels = {
    media: '使用摄像头或麦克风',
    geolocation: '读取当前位置',
    notifications: '发送桌面通知',
    'clipboard-read': '读取剪贴板',
    midi: '访问 MIDI 设备',
    midiSysex: '访问 MIDI 设备',
  };

  targetSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return (nonPrompting.has(permission) || prompted.has(permission)) && firstPartyOrAuth(requestingOrigin);
  });

  targetSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details.requestingUrl || webContents.getURL();
    if (!firstPartyOrAuth(origin)) {
      callback(false);
      return;
    }
    if (nonPrompting.has(permission)) {
      callback(true);
      return;
    }
    if (!prompted.has(permission)) {
      callback(false);
      return;
    }

    let host = origin;
    try { host = new URL(origin).host; } catch {}
    dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: '权限请求',
      message: `${host} 请求${labels[permission] || permission}`,
      detail: '仅在你准备使用该功能时允许。拒绝不会影响其他网页功能。',
      buttons: ['允许', '拒绝'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    }).then((result) => callback(result.response === 0)).catch(() => callback(false));
  });
}

function configureSiteEvents() {
  const webContents = siteView.webContents;
  wireNavigationShortcuts(webContents);
  webContents.setUserAgent(`${webContents.getUserAgent()} EngineerCompassDesktop/1.0`);

  webContents.on('did-start-loading', () => {
    state.loading = true;
    state.online = true;
    state.status = '正在载入内容';
    sendState();
  });
  webContents.on('did-stop-loading', () => {
    state.loading = false;
    if (state.online !== false) {
      state.online = true;
      state.status = '已连接 Engineer-Compass';
    }
    syncState();
  });
  webContents.on('did-start-navigation', (_event, _url, _isInPlace, isMainFrame) => {
    if (isMainFrame) {
      state.loading = true;
      state.online = true;
      state.status = '正在打开页面';
      sendState();
    }
  });
  webContents.on('did-navigate', (_event, url) => {
    state.path = appPathFor(url);
    syncState();
  });
  webContents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) {
      state.path = appPathFor(url);
      syncState();
    }
  });
  webContents.on('page-title-updated', (_event, title) => {
    state.title = title || APP_NAME;
    sendState();
  });
  webContents.on('did-fail-load', (_event, code, description, validatedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    state.loading = false;
    state.online = false;
    state.status = `连接失败：${description || code}`;
    state.url = validatedUrl || state.url;
    sendState();
  });
  webContents.on('render-process-gone', (_event, details) => {
    state.loading = false;
    state.status = `页面进程已退出：${details.reason}`;
    sendState();
    const now = Date.now();
    if (now - lastCrashReloadAt > 8000) {
      lastCrashReloadAt = now;
      setTimeout(() => reload(), 800);
    }
  });

  webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('mailto:') || url.startsWith('tel:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    if (!safeWebUrl(url)) return { action: 'deny' };

    try {
      const target = new URL(url);
      if (target.hostname === 'gkjsdh.xyz' || target.hostname.endsWith('.gkjsdh.xyz')) {
        navigate(url, '正在打开新页面');
        return { action: 'deny' };
      }
    } catch {}

    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 920,
        height: 780,
        minWidth: 720,
        minHeight: 560,
        parent: mainWindow,
        modal: false,
        autoHideMenuBar: true,
        backgroundColor: '#f7f9fa',
        icon: path.join(__dirname, '..', 'assets', 'app.ico'),
        title: 'Engineer-Compass 授权',
        webPreferences: {
          session: persistentSession,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          spellcheck: true,
        },
      },
    };
  });

  webContents.on('did-create-window', (childWindow, details) => {
    childWindow.setMenuBarVisibility(false);
    const maybeRefreshParent = (url) => {
      if (/oauth|callback|github-login|feishu-login/i.test(url || '')) {
        setTimeout(() => {
          if (siteView && !siteView.webContents.isDestroyed()) siteView.webContents.reload();
        }, 900);
      }
    };
    childWindow.webContents.on('did-navigate', (_event, url) => maybeRefreshParent(url));
    childWindow.webContents.on('did-navigate-in-page', (_event, url) => maybeRefreshParent(url));
    childWindow.webContents.on('page-title-updated', (_event, title) => {
      if (title) childWindow.setTitle(`${title} - Engineer-Compass`);
    });
  });

  webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('mailto:') || url.startsWith('tel:')) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
      return;
    }
    if (!safeWebUrl(url)) event.preventDefault();
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'app.ico');
  const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;
  mainWindow = new BaseWindow({
    width: 1520,
    height: 940,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    title: APP_NAME,
    backgroundColor: '#f7f9fa',
    icon,
    autoHideMenuBar: true,
  });

  persistentSession = session.fromPartition(PARTITION);
  configurePermissions(persistentSession);
  configureDownloadHandling(persistentSession);

  chromeView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  chromeView.setBackgroundColor('#f7f9fa');
  mainWindow.contentView.addChildView(chromeView);

  siteView = new WebContentsView({
    webPreferences: {
      session: persistentSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      backgroundThrottling: false,
    },
  });
  siteView.setBackgroundColor('#ffffff');
  mainWindow.contentView.addChildView(siteView);

  wireNavigationShortcuts(chromeView.webContents);
  chromeView.webContents.loadFile(path.join(__dirname, 'shell.html'));
  chromeView.webContents.once('did-finish-load', () => {
    layoutViews();
    mainWindow.show();
    mainWindow.focus();
    sendState();
  });

  configureSiteEvents();
  layoutViews();
  mainWindow.on('resize', layoutViews);
  mainWindow.on('maximize', layoutViews);
  mainWindow.on('unmaximize', layoutViews);
  mainWindow.on('enter-full-screen', layoutViews);
  mainWindow.on('leave-full-screen', layoutViews);
  mainWindow.on('closed', () => {
    chromeView = null;
    siteView = null;
    mainWindow = null;
  });
  mainWindow.on('close', () => {
    isQuitting = true;
  });

  navigate('/', '正在连接 Engineer-Compass');
}

function isValidShellSender(event) {
  return Boolean(chromeView && !chromeView.webContents.isDestroyed() && event.sender === chromeView.webContents);
}

function installIpc() {
  ipcMain.handle('desktop:get-state', (event) => {
    if (!isValidShellSender(event)) return null;
    return state;
  });
  ipcMain.on('desktop:navigate', (event, target) => {
    if (!isValidShellSender(event) || typeof target !== 'string') return;
    navigate(target);
  });
  ipcMain.on('desktop:back', (event) => {
    if (!isValidShellSender(event)) return;
    if (canGoBack()) goBack();
  });
  ipcMain.on('desktop:forward', (event) => {
    if (!isValidShellSender(event)) return;
    if (canGoForward()) goForward();
  });
  ipcMain.on('desktop:reload', (event) => {
    if (isValidShellSender(event)) reload();
  });
  ipcMain.on('desktop:open-external', (event) => {
    if (!isValidShellSender(event)) return;
    const current = siteView?.webContents.getURL();
    if (current && safeWebUrl(current)) shell.openExternal(current).catch(() => {});
  });
  ipcMain.on('desktop:set-zoom', (event, value) => {
    if (isValidShellSender(event)) setZoom(value);
  });
}

function installMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '打开说明书', accelerator: 'F1', click: () => navigate('/manual') },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '查看',
      submenu: [
        { label: '刷新', accelerator: 'CmdOrCtrl+R', click: reload },
        { type: 'separator' },
        { label: '实际大小', accelerator: 'CmdOrCtrl+0', click: () => setZoom(1) },
        { label: '放大', accelerator: 'CmdOrCtrl+=', click: () => setZoom((siteView?.webContents.getZoomFactor() || 1) + 0.1) },
        { label: '缩小', accelerator: 'CmdOrCtrl+-', click: () => setZoom((siteView?.webContents.getZoomFactor() || 1) - 0.1) },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '切换全屏' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '使用说明书', click: () => navigate('/manual') },
        { label: '在浏览器中打开', click: () => {
          const current = siteView?.webContents.getURL();
          if (current && safeWebUrl(current)) shell.openExternal(current).catch(() => {});
        } },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setName(APP_NAME);
    app.setAppUserModelId('xyz.gkjsdh.engineercompass');
    installIpc();
    installMenu();
    createWindow();

    app.on('activate', () => {
      if (!mainWindow) createWindow();
      else {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) app.quit();
  });
  app.on('before-quit', () => { isQuitting = true; });
}
