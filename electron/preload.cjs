const { contextBridge, ipcRenderer } = require('electron');

// Jedino što igra sme da traži od Windowsa: da se ugasi.
contextBridge.exposeInMainWorld('desktop', { quit: () => ipcRenderer.send('quit') });
