const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const http = require('node:http');

const EDITION = process.env.BIOTECH_EDITION || 'public';
const API_PORT = Number(process.env.BIOTECH_API_PORT || 8787);
const IS_DEV = process.env.ELECTRON_DEV === '1';

let mainWindow = null;
let serverProc = null;

function waitForServer(port, retries = 35) {
  return new Promise((resolve) => {
    let count = 0;
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => {
        count++;
        if (count >= retries) resolve(false);
        else setTimeout(check, 200);
      });
    };
    check();
  });
}

async function startLocalBackend() {
  const alreadyUp = await waitForServer(API_PORT, 2);
  if (alreadyUp) return true;

  const serverScript = path.join(__dirname, '..', 'server', 'index.mjs');
  if (!fs.existsSync(serverScript)) return false;

  const vaultDir = path.join(app.getPath('userData'), 'vault');
  serverProc = spawn(process.execPath, [serverScript], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      BIOTECH_API_PORT: String(API_PORT),
      BIOTECH_EDITION: EDITION,
      BIOTECH_VAULT_DIR: vaultDir,
    },
    stdio: 'pipe',
  });

  serverProc.stderr?.on('data', (d) => {
    console.error('[Biotech API]', d.toString().trim());
  });

  return waitForServer(API_PORT, 35);
}

function createWindow() {
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: 1460,
    height: 940,
    minWidth: 1120,
    minHeight: 720,
    title: 'Biotech Google Lab',
    backgroundColor: isMac ? '#00000000' : '#07090e',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 18, y: 17 } : undefined,
    vibrancy: isMac ? 'under-window' : undefined,
    visualEffectState: isMac ? 'active' : undefined,
    transparent: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (IS_DEV) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

ipcMain.handle('biotech:open-external', async (_ev, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
  }
});

ipcMain.handle('biotech:save-file', async (_ev, { defaultName, content }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName || 'biotech-export.txt',
  });
  if (canceled || !filePath) return { saved: false };
  fs.writeFileSync(filePath, content, 'utf8');
  return { saved: true, path: filePath };
});

app.whenReady().then(async () => {
  await startLocalBackend();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
