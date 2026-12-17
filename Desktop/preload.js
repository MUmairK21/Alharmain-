const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  platform: process.platform,
  electronVersion: process.versions.electron,
  isDesktop: true,
  createBackup: () => ipcRenderer.invoke("desktop:create-backup"),
  restoreBackup: () => ipcRenderer.invoke("desktop:restore-backup"),
});
