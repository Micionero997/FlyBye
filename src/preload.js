'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('flybye', {
  lookup: (code) => ipcRenderer.invoke('flight:lookup', code),
  position: (provider, flight) => ipcRenderer.invoke('flight:position', provider, flight),
  getState: () => ipcRenderer.invoke('state:get'),
  setState: (patch) => ipcRenderer.send('state:set', patch),
  resize: (height) => ipcRenderer.send('window:resize', height),
  pin: (pinned) => ipcRenderer.send('window:pin', pinned),
  minimize: () => ipcRenderer.send('window:minimize'),
  close: () => ipcRenderer.send('window:close'),
  notify: (title, body) => ipcRenderer.send('notify', title, body),
});
