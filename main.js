const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');

const dev = !app.isPackaged;
const dir = path.join(__dirname);
const nextApp = next({ dev, dir });
const handle = nextApp.getRequestHandler();

let mainWindow;

async function createWindow() {
  await nextApp.prepare();

  // Create a local HTTP server that serves Next.js logic
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  server.listen(0, () => {
    const port = server.address().port;
    
    mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      frame: false, // Frameless window
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js')
      },
      backgroundColor: '#0a0a0a',
      titleBarStyle: 'hidden',
    });

    mainWindow.loadURL(`http://localhost:${port}`);

    mainWindow.on('closed', function () {
      mainWindow = null;
    });
  });
}

app.on('ready', createWindow);

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
  if (mainWindow === null) createWindow();
});

// IPC Handlers for custom title bar
ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});
