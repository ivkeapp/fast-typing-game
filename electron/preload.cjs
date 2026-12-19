const { contextBridge, ipcRenderer } = require('electron');

// Jedino što igra sme da traži od Windowsa: da se ugasi i da promeni prikaz.
contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'),
  toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
  onFullscreen(show) {
    ipcRenderer.on('fullscreen', (event, full) => show(full));
    ipcRenderer.invoke('is-fullscreen').then(show);
  },
});
