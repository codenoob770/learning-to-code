const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  start: () => ipcRenderer.invoke('start'),
  interactive: (on) => ipcRenderer.send('interactive', on),
  saveSettings: (changes) => ipcRenderer.send('settings', changes),
  moveMouse: (point) => ipcRenderer.invoke('move-mouse', point),
  hide: () => ipcRenderer.send('hide'),
  quit: () => ipcRenderer.send('quit'),
  onCursor: (listener) => ipcRenderer.on('cursor', (_event, point) => listener(point)),
  onDo: (listener) => ipcRenderer.on('do', (_event, action) => listener(action)),
  onSettings: (listener) => ipcRenderer.on('settings', (_event, settings) => listener(settings)),
});
