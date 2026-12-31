'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = new Set([
  'ui-rects', 'interactive', 'cursor-pos', 'capture-screen', 'list-windows', 'capture-window',
  'save-image', 'save-auto', 'save-many', 'open-with', 'copy-image', 'copy-text', 'save-board', 'open-board',
  'boards-list', 'board-read', 'board-write', 'board-meta', 'board-delete', 'export-pdf', 'export-svg', 'print-images',
  'captures-list', 'capture-save-hist', 'capture-read-hist', 'capture-delete-hist', 'captures-clear',
  'settings-get', 'settings-set', 'settings-reset', 'pick-folder', 'pick-program', 'display-count', 'displays', 'set-display',
  'ocr', 'protect', 'lz-keys', 'lz-start', 'lz-set', 'lz-stop', 'lz-fix', 'renderer-ready', 'sleep-window', 'win-active', 'pin-window', 'wc-start', 'wc-stop', 'wc-at', 'wc-up', 'scroll-step', 'scroll-esc', 'type-text', 'helper-warm', 'mirror-start', 'mirror-stop', 'mirror-state', 'source-id', 'rec-start', 'rec-chunk', 'rec-stop', 'show-item', 'hide', 'quit',
]);

contextBridge.exposeInMainWorld('api', {
  invoke: (channel, ...args) => {
    if (!CHANNELS.has(channel)) throw new Error('Blocked channel: ' + channel);
    return ipcRenderer.invoke(channel, ...args);
  },
  onCommand: (cb) => ipcRenderer.on('command', (_e, name, arg) => cb(name, arg)),
});
