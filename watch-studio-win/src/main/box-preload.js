'use strict';

/* The tiny bridge for the themed message box: read the options, report the height the
 * window needs, send the chosen button. No Node and no paths reach the box page. */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boxApi', {
  options: () => ipcRenderer.sendSync('box:options'),
  size: (height) => ipcRenderer.send('box:size', { height: height }),
  answer: (index) => ipcRenderer.send('box:answer', index)
});
