const api = window.desktopApi;
const backButton = document.getElementById('back');
const forwardButton = document.getElementById('forward');
const reloadButton = document.getElementById('reload');
const zoomSelect = document.getElementById('zoom');
const openBrowser = document.getElementById('openBrowser');
const activityTrack = document.querySelector('.activity-track');
const statusbar = document.querySelector('.statusbar');
const statusText = document.getElementById('statusText');
const statusAddress = document.getElementById('statusAddress');
const navButtons = [...document.querySelectorAll('[data-path]')];

let latestState = null;

function activeNav(path) {
  if (path === '/' || !path) return '/';
  if (path.startsWith('/schedule') || path.startsWith('/study')) return '/schedule';
  if (path.startsWith('/team')) return '/team';
  if (path.startsWith('/share') || /^\/[^/]+\/[^/]+/.test(path)) return '/share';
  if (path.startsWith('/booking')) return '/booking';
  if (path.startsWith('/purchase')) return '/purchase';
  if (path.startsWith('/expense')) return '/expense';
  if (path.startsWith('/manual')) return '/manual';
  if (path.startsWith('/me') || path.startsWith('/account-security')) return '/me';
  return '';
}

function compactAddress(urlText) {
  try {
    const parsed = new URL(urlText);
    const suffix = parsed.pathname === '/' ? '' : parsed.pathname;
    return parsed.host + suffix;
  } catch {
    return urlText || 'gkjsdh.xyz';
  }
}

function render(nextState) {
  if (!nextState) return;
  latestState = nextState;
  const selectedPath = activeNav(nextState.path);

  for (const button of navButtons) {
    button.classList.toggle('active', button.dataset.path === selectedPath);
  }

  backButton.disabled = !nextState.canGoBack;
  forwardButton.disabled = !nextState.canGoForward;
  reloadButton.classList.toggle('spinning', Boolean(nextState.loading));
  activityTrack.classList.toggle('loading', Boolean(nextState.loading));
  statusbar.classList.toggle('offline', nextState.online === false);
  statusText.textContent = nextState.status || (nextState.loading ? '正在载入内容' : '已连接 Engineer-Compass');
  statusAddress.textContent = compactAddress(nextState.url);
  statusAddress.title = nextState.url || '';

  const zoomValue = String(nextState.zoom || 1);
  const option = [...zoomSelect.options].find((item) => Math.abs(Number(item.value) - Number(zoomValue)) < 0.001);
  if (option) zoomSelect.value = option.value;
}

for (const button of navButtons) {
  button.addEventListener('click', () => api.navigate(button.dataset.path));
}

backButton.addEventListener('click', () => api.back());
forwardButton.addEventListener('click', () => api.forward());
reloadButton.addEventListener('click', () => api.reload());
openBrowser.addEventListener('click', () => api.openExternal());
zoomSelect.addEventListener('change', () => api.setZoom(zoomSelect.value));

api.onState(render);
api.getState().then(render).catch(() => {
  statusText.textContent = '桌面工具栏连接失败';
  statusbar.classList.add('offline');
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'F1') {
    event.preventDefault();
    api.navigate('/manual');
  }
  if ((event.ctrlKey || event.metaKey) && event.key === '0') {
    event.preventDefault();
    zoomSelect.value = '1';
    api.setZoom(1);
  }
});
