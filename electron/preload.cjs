const { contextBridge, ipcRenderer } = require('electron');

const apiBaseUrl = `http://127.0.0.1:${process.env.BIOTECH_API_PORT || 8787}`;
const edition = process.env.BIOTECH_EDITION || 'public';

contextBridge.exposeInMainWorld('biotechDesktop', {
  edition,
  platform: process.platform,
  apiBaseUrl,
  openExternal: (url) => ipcRenderer.invoke('biotech:open-external', url),
  saveFileDialog: (defaultName, content) =>
    ipcRenderer.invoke('biotech:save-file', { defaultName, content }),
  getCredentialsStatus: async () => {
    const res = await fetch(`${apiBaseUrl}/api/providers`);
    const data = await res.json();
    return data.credentialsConfigured || {};
  },
  saveCredentials: async (payload) => {
    const res = await fetch(`${apiBaseUrl}/api/credentials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },
});
