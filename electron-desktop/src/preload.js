const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('desktopApi', {
  getState: () => ipcRenderer.invoke('desktop:get-state'),
  navigate: (path) => ipcRenderer.send('desktop:navigate', path),
  back: () => ipcRenderer.send('desktop:back'),
  forward: () => ipcRenderer.send('desktop:forward'),
  reload: () => ipcRenderer.send('desktop:reload'),
  openExternal: () => ipcRenderer.send('desktop:open-external'),
  setZoom: (value) => ipcRenderer.send('desktop:set-zoom', value),
  onState: (callback) => subscribe('desktop:state', callback),
});
