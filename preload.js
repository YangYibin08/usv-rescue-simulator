const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  showSaveDialog: (defaultPath) => {
    ipcRenderer.send('show-save-dialog', defaultPath);
  },
  onSaveData: (callback) => {
    ipcRenderer.on('save-data', (event, filePath) => {
      callback(filePath);
    });
  },
  onExportData: (callback) => {
    ipcRenderer.on('export-data', callback);
  },
  onResetSimulation: (callback) => {
    ipcRenderer.on('reset-simulation', callback);
  },
  saveData: (data, filePath) => {
    ipcRenderer.send('save-file', { data, filePath });
  },
  platform: process.platform,
  getServerConfig: () => ipcRenderer.sendSync('get-server-config')
});
