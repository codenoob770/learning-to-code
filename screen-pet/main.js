// Opens a see-through window over the screen. The pet lives inside it (see the pet folder).
const { app, BrowserWindow, ipcMain, Menu, screen, Tray } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { name } = require('./config.json');

const DEFAULTS = { size: 4, hat: 'none', sound: true, mischief: true };
const settingsFile = path.join(app.getPath('userData'), 'settings.json');
let settings = { ...DEFAULTS };
let win;
let tray;

function loadSettings() {
  try {
    settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile, 'utf8')) };
  } catch {
    // First start, or the file is broken. The normal settings are fine.
  }
}

function changeSettings(changes) {
  settings = { ...settings, ...changes };
  fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));
  win.webContents.send('settings', settings);
  buildTrayMenu();
}

// ---- Moving the real mouse (Windows only). Everywhere else the pet just can't do that trick. ----
function mouseControl() {
  if (process.platform !== 'win32') return () => false;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const shell32 = koffi.load('shell32.dll');
    const SetCursorPos = user32.func('int __stdcall SetCursorPos(int x, int y)');
    const GetAsyncKeyState = user32.func('short __stdcall GetAsyncKeyState(int key)');
    const FullScreenState = shell32.func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)');
    const pressed = (key) => (GetAsyncKeyState(key) & 0x8000) !== 0;
    const inFullScreen = () => {
      const state = [0];
      FullScreenState(state);
      return [2, 3, 4].includes(state[0]); // a full-screen app, game or presentation
    };
    return (point) => {
      // Never fights with a click, a drag or a full-screen game.
      if (pressed(1) || pressed(2) || inFullScreen()) return false;
      const real = screen.dipToScreenPoint(point);
      return SetCursorPos(Math.round(real.x), Math.round(real.y)) !== 0;
    };
  } catch (error) {
    console.error('The mouse trick is off:', error.message);
    return () => false;
  }
}

function createWindow() {
  // The work area leaves the taskbar free.
  win = new BrowserWindow({
    ...screen.getPrimaryDisplay().workArea,
    transparent: true, frame: false, resizable: false, movable: false, hasShadow: false, skipTaskbar: true,
    focusable: false, // so clicking the pet never interrupts your typing
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true); // clicks go through to whatever is behind
  win.loadFile(path.join(__dirname, 'pet', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  // Tells the pet where the mouse is.
  const timer = setInterval(() => {
    if (win.isDestroyed() || !win.isVisible()) return;
    const cursor = screen.getCursorScreenPoint();
    const area = win.getBounds();
    win.webContents.send('cursor', { x: cursor.x - area.x, y: cursor.y - area.y });
  }, 30);
  win.on('closed', () => { clearInterval(timer); app.quit(); });
  screen.on('display-metrics-changed', () => win.setBounds(screen.getPrimaryDisplay().workArea));
}

function setVisible(visible) {
  if (visible) win.showInactive(); else win.hide();
  buildTrayMenu();
}

function buildTrayMenu() {
  if (!tray) return;
  const visible = win.isVisible();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: visible ? `Hide ${name}` : `Bring ${name} back`, click: () => setVisible(!visible) },
    { label: `Call ${name} over`, enabled: visible, click: () => win.webContents.send('do', 'come') },
    { type: 'separator' },
    { label: 'Mischief (notes, paint, mouse tricks)', type: 'checkbox', checked: settings.mischief, click: (item) => changeSettings({ mischief: item.checked }) },
    { label: 'Sounds', type: 'checkbox', checked: settings.sound, click: (item) => changeSettings({ sound: item.checked }) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

if (!app.requestSingleInstanceLock()) {
  app.quit(); // one is already running
} else {
  app.on('second-instance', () => setVisible(true));
  app.whenReady().then(() => {
    loadSettings();
    const moveMouse = mouseControl();
    ipcMain.handle('start', () => ({ name, settings }));
    ipcMain.on('interactive', (_event, on) => win.setIgnoreMouseEvents(!on));
    ipcMain.on('settings', (_event, changes) => changeSettings(changes));
    ipcMain.on('hide', () => setVisible(false));
    ipcMain.on('quit', () => app.quit());
    ipcMain.handle('move-mouse', (_event, { x, y }) => {
      const area = win.getBounds();
      return settings.mischief && moveMouse({ x: area.x + x, y: area.y + y });
    });
    createWindow();
    tray = new Tray(path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'tray.png'));
    tray.setToolTip(name);
    tray.on('click', () => setVisible(!win.isVisible()));
    win.on('show', buildTrayMenu);
    buildTrayMenu();
  });
}
