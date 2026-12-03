const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
function createWindow() {
  const win = new BrowserWindow({ width: 1280, height: 800, minWidth: 1280, minHeight: 720, webPreferences: { contextIsolation: true } });
  // mailto: links (manual email option) open in the default mail app instead of inside the window.
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('mailto:')) { event.preventDefault(); shell.openExternal(url); }
  });
  if (app.isPackaged) win.loadFile(path.join(__dirname, '../dist/index.html'));
  else win.loadURL('http://localhost:5173');
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
