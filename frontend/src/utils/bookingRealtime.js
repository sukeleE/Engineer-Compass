import { parseLocal } from './booking.js';

// 资源预约实时同步：优先 SSE 推送，断线时自动重连，并以 15 秒轮询兜底。
export function createBookingRealtime(projectId, handlers = {}) {
  const id = Number(projectId);
  let closed = false;
  let connected = false;
  let retryMs = 1000;
  let controller = null;
  let reconnectTimer = null;
  let fallbackTimer = null;
  let boundaryTimer = null;
  let debounceTimer = null;

  const emitChange = (payload) => {
    if (closed) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (!closed) handlers.onChange?.(payload);
    }, 120);
  };

  const emitPoll = () => {
    if (!closed && document.visibilityState === 'visible') handlers.onPoll?.();
  };

  function setStatus(status) {
    if (!closed) handlers.onStatus?.(status);
  }

  function scheduleReconnect() {
    if (closed) return;
    clearTimeout(reconnectTimer);
    const delay = retryMs;
    retryMs = Math.min(15_000, retryMs * 2);
    reconnectTimer = setTimeout(connect, delay);
  }

  async function connect() {
    if (closed || !id || !localStorage.getItem('ec_token')) return;
    controller?.abort();
    const localController = new AbortController();
    controller = localController;
    const token = localStorage.getItem('ec_token') || '';
    setStatus(retryMs > 1000 ? 'reconnecting' : 'connecting');
    try {
      const res = await fetch(`/api/booking/projects/${id}/events`, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        signal: localController.signal,
        cache: 'no-store',
      });
      if (!res.ok || !res.body) throw new Error(`SSE ${res.status}`);
      connected = true;
      retryMs = 1000;
      setStatus('connected');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let end = buffer.indexOf('\n\n');
        while (end >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          let event = 'message';
          let data = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim();
            else if (line.startsWith('data:')) data += line.slice(5).trim();
          }
          if (event === 'booking' && data) {
            try { emitChange({ ...JSON.parse(data), source: 'push' }); } catch { /* 忽略坏帧 */ }
          }
          end = buffer.indexOf('\n\n');
        }
      }
    } catch (error) {
      if (controller === localController && error?.name !== 'AbortError' && !closed) setStatus('reconnecting');
    } finally {
      if (controller !== localController) return;
      connected = false;
      controller = null;
      if (!closed) scheduleReconnect();
    }
  }

  function setBoundary(at) {
    clearTimeout(boundaryTimer);
    if (closed || !at) return;
    const target = parseLocal(at);
    if (!target) return;
    const delay = target.getTime() - Date.now();
    const wait = delay <= 0 ? 350 : Math.min(delay + 700, 6 * 60 * 60 * 1000);
    const tick = () => {
      if (closed) return;
      if (document.visibilityState === 'visible') handlers.onPoll?.();
      // 长预约边界超过 6 小时时分段等待；页面切回前台会立即补一次同步。
      if (delay > 6 * 60 * 60 * 1000) boundaryTimer = setTimeout(tick, 6 * 60 * 60 * 1000);
    };
    boundaryTimer = setTimeout(tick, wait);
  }

  const onVisibility = () => {
    if (document.visibilityState !== 'visible') return;
    handlers.onPoll?.();
    if (!connected) connect();
  };
  const onOnline = () => {
    retryMs = 1000;
    connect();
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  fallbackTimer = setInterval(() => {
    if (!connected) emitPoll();
  }, 15_000);

  if (id) connect();

  return {
    setBoundary,
    refreshNow: () => handlers.onPoll?.(),
    close() {
      closed = true;
      controller?.abort();
      clearTimeout(reconnectTimer);
      clearTimeout(debounceTimer);
      clearTimeout(boundaryTimer);
      clearInterval(fallbackTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    },
  };
}
