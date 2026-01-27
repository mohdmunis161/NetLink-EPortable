// NetLink Electron - Main Process
// This is the entry point for the Electron app

const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, Notification, powerMonitor, dialog } = require('electron');
const path = require('path');
const Store = require('electron-store');
const { spawn } = require('child_process');

// Shutdown helper process reference
let shutdownHelper = null;

// Initialize persistent storage
const store = new Store({
    name: 'netlink-data',
    defaults: {
        credentials: { username: '', password: '' },
        settings: {
            timerEnabled: false,
            timerMinutes: 60,
            autoLogout: false
        },
        state: {
            netlinkState: 'zeroState',
            netlinkStateData: {}
        },
        preventionEnabled: false
    }
});

// Keep references to prevent garbage collection
let mainWindow = null;
let tray = null;
let isConnected = false;

// ============================================
// Auto-Start on Windows Startup
// ============================================
function setAutoLaunch(enable) {
    app.setLoginItemSettings({
        openAtLogin: enable,
        path: app.getPath('exe'),
        args: ['--hidden']
    });
    console.log(`[NetLink] Auto-launch ${enable ? 'enabled' : 'disabled'}`);
}

// ============================================
// Desktop Notifications
// ============================================
function showNotification(title, body) {
    const settings = store.get('settings');
    if (settings.showNotifications && Notification.isSupported()) {
        const notification = new Notification({
            title: title,
            body: body,
            icon: path.join(__dirname, 'assets', 'icon.png'),
            silent: false
        });
        notification.show();
    }
}

// ============================================
// Update Checker (GitHub API)
// ============================================
const CURRENT_VERSION = require('./package.json').version;
const GITHUB_RELEASES_API = 'https://api.github.com/repos/mohdmunis161/netlink_ver/releases/latest';
const DOWNLOAD_PAGE_URL = 'https://mohdmunis161.github.io/netlink_ver/';

async function checkForUpdates() {
    console.log(`[NetLink] Checking for updates... Current version: ${CURRENT_VERSION}`);
    try {
        const { net } = require('electron');
        const request = net.request({
            method: 'GET',
            url: GITHUB_RELEASES_API
        });

        // GitHub API requires User-Agent
        request.setHeader('User-Agent', 'NetLink-App');

        request.on('response', (response) => {
            console.log(`[NetLink] GitHub API response status: ${response.statusCode}`);
            let data = '';
            response.on('data', (chunk) => { data += chunk; });
            response.on('end', () => {
                try {
                    const release = JSON.parse(data);
                    const latestVersion = release.tag_name.replace('v', '');
                    console.log(`[NetLink] Latest version on GitHub: ${latestVersion}`);

                    if (isNewerVersion(latestVersion, CURRENT_VERSION)) {
                        console.log(`[NetLink] Update available: v${latestVersion}`);
                        if (mainWindow) {
                            mainWindow.webContents.send('update-available', {
                                version: release.tag_name,
                                downloadUrl: DOWNLOAD_PAGE_URL
                            });
                        }
                    } else {
                        console.log(`[NetLink] App is up to date (v${CURRENT_VERSION})`);
                    }
                } catch (e) {
                    console.log('[NetLink] Failed to parse update response:', e.message);
                }
            });
        });

        request.on('error', (err) => {
            console.log('[NetLink] Update check failed (network error):', err.message);
        });

        request.end();
    } catch (e) {
        console.log('[NetLink] Update check failed:', e.message);
    }
}

function isNewerVersion(latest, current) {
    const latestParts = latest.split('.').map(Number);
    const currentParts = current.split('.').map(Number);

    for (let i = 0; i < 3; i++) {
        if ((latestParts[i] || 0) > (currentParts[i] || 0)) return true;
        if ((latestParts[i] || 0) < (currentParts[i] || 0)) return false;
    }
    return false;
}

// ============================================
// Anonymous Analytics (Google Sheets)
// ============================================
const ANALYTICS_URL = 'https://script.google.com/macros/s/AKfycbzTt0F8RFhjv5WtBw9L0nzQdOfNkVDQ2KSWzQyQqQM4cFAHhnHD5yxHahVBjIJQpvli/exec';

function sendAnalyticsPing() {
    // Check if already pinged today
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const lastPingDate = store.get('lastPingDate');

    if (lastPingDate === today) {
        console.log('[NetLink] Analytics: Already pinged today, skipping');
        return;
    }

    // Send ping
    const { net } = require('electron');
    const request = net.request({
        method: 'POST',
        url: ANALYTICS_URL
    });

    request.setHeader('Content-Type', 'application/json');

    request.on('response', (response) => {
        if (response.statusCode === 200 || response.statusCode === 302) {
            store.set('lastPingDate', today);
            console.log('[NetLink] Analytics: Ping sent successfully');
        }
    });

    request.on('error', (err) => {
        console.log('[NetLink] Analytics: Ping failed (silent)', err.message);
    });

    request.write(JSON.stringify({ version: CURRENT_VERSION }));
    request.end();
}

// ============================================
// Shutdown Helper (Native Windows Blocker)
// ============================================
function startShutdownHelper(username) {
    if (shutdownHelper) {
        console.log('[NetLink] Shutdown helper already running');
        return;
    }

    if (!username) {
        console.log('[NetLink] No username provided for shutdown helper');
        return;
    }

    // Path to helper EXE (bundled in resources when packaged, native/ in development)
    let helperPath;
    if (app.isPackaged) {
        helperPath = path.join(process.resourcesPath, 'shutdown-helper.exe');
    } else {
        helperPath = path.join(__dirname, 'native', 'shutdown-helper.exe');
    }

    try {
        // Pass username as command line argument
        shutdownHelper = spawn(helperPath, [username], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true
        });

        shutdownHelper.unref();

        console.log('[NetLink] Shutdown helper started (PID:', shutdownHelper.pid, ') for user:', username);
    } catch (error) {
        console.error('[NetLink] Failed to start shutdown helper:', error.message);
        shutdownHelper = null;
    }
}

function stopShutdownHelper() {
    if (shutdownHelper) {
        try {
            // Kill the helper process
            shutdownHelper.kill();
            console.log('[NetLink] Shutdown helper stopped');
        } catch (error) {
            console.error('[NetLink] Failed to stop shutdown helper:', error.message);
        }
        shutdownHelper = null;
    }
}

// ============================================
// Create Main Window
// ============================================
function createWindow() {
    // Check if started with --hidden flag
    const startHidden = process.argv.includes('--hidden');

    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 800,
        minHeight: 600,
        icon: path.join(__dirname, 'assets', 'icon.png'),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        },
        backgroundColor: '#0a1628',
        show: false
    });

    // Load the main HTML file
    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

    // Show window when ready (unless started hidden)
    mainWindow.once('ready-to-show', () => {
        if (!startHidden) {
            mainWindow.show();
        }
    });

    // Handle external link clicks (open in default browser)
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('http://') || url.startsWith('https://')) {
            const { shell } = require('electron');
            shell.openExternal(url);
            return { action: 'deny' };
        }
        return { action: 'allow' };
    });

    // ============================================
    // Unified Window Close Handler
    // Handles: Prevention dialog + Auto-logout
    // ============================================
    mainWindow.on('close', async (event) => {
        // If app is already quitting (from tray or system), let it close
        if (app.isQuitting) {
            return;
        }

        const state = store.get('state');
        const settings = store.get('settings');
        const preventionEnabled = store.get('preventionEnabled');

        // Only handle special cases when connected
        if (state.netlinkState === 'connected') {

            // Case 1: Prevention is ON - show confirmation dialog
            if (preventionEnabled) {
                event.preventDefault();

                const result = await dialog.showMessageBox(mainWindow, {
                    type: 'warning',
                    title: 'NetLink - Still Connected',
                    message: 'You are still connected to Sophos.',
                    detail: settings.autoLogout
                        ? 'Leaving will log you out automatically.'
                        : 'Leaving without logout may cause session issues.',
                    buttons: ['Stay Connected', 'Leave'],
                    defaultId: 0,
                    cancelId: 0
                });

                // User chose "Leave"
                if (result.response === 1) {
                    if (settings.autoLogout) {
                        await performAutoLogout();
                    }
                    app.isQuitting = true;
                    app.quit();
                }
                // User chose "Stay" - window stays open
                return;
            }

            // Case 2: Prevention is OFF but auto-logout is ON
            if (settings.autoLogout) {
                event.preventDefault();
                await performAutoLogout();
                app.isQuitting = true;
                app.quit();
                return;
            }
        }

        // Case 3: Not connected or no special settings - just close
        app.isQuitting = true;
    });

    // Open DevTools in development
    if (process.argv.includes('--dev')) {
        mainWindow.webContents.openDevTools();
    }
}

// ============================================
// Create System Tray
// ============================================
function createTray() {
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });

    tray = new Tray(trayIcon);
    updateTrayMenu();

    // Show window on tray icon click
    tray.on('click', () => {
        if (mainWindow.isVisible()) {
            mainWindow.hide();
        } else {
            mainWindow.show();
        }
    });
}

// Update tray menu based on connection status
function updateTrayMenu() {
    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Show NetLink',
            click: () => mainWindow.show()
        },
        { type: 'separator' },
        {
            label: isConnected ? '🟢 Connected' : '🔴 Disconnected',
            enabled: false
        },
        { type: 'separator' },
        {
            label: 'Login',
            enabled: !isConnected,
            click: () => mainWindow.webContents.send('tray-action', 'login')
        },
        {
            label: 'Logout',
            enabled: isConnected,
            click: () => mainWindow.webContents.send('tray-action', 'logout')
        },
        { type: 'separator' },
        {
            label: 'Quit',
            click: () => {
                app.isQuitting = true;
                app.quit();
            }
        }
    ]);

    tray.setToolTip(isConnected ? 'NetLink - Connected ✓' : 'NetLink - Disconnected');
    tray.setContextMenu(contextMenu);
}

// Update tray status
function updateTrayStatus(connected) {
    isConnected = connected;
    if (tray) {
        updateTrayMenu();
    }
}

// ============================================
// Auto-Logout on Shutdown/Sleep
// ============================================
// ============================================
// Auto-Logout on Shutdown/Sleep
// ============================================
async function performAutoLogout(blockShutdown = false) {
    const settings = store.get('settings');
    const state = store.get('state');

    // Always logout on sleep/shutdown if connected, regardless of "on close" setting
    // But if blockShutdown is true, we ONLY proceed if we are actually connected
    if (state.netlinkState === 'connected') {
        console.log('[NetLink] Performing auto-logout...');

        // Visual feedback for shutdown screen (Change title)
        if (blockShutdown && mainWindow) {
            mainWindow.setTitle('NetLink: Logging out from Sophos...');
        }

        return new Promise((resolve) => {
            const credentials = store.get('credentials');
            const username = credentials?.username || '';

            // Timebox the request - wait at least 3 seconds for visibility if shutting down
            // But don't wait forever if network fails
            const startTime = Date.now();
            const minWaitTime = blockShutdown ? 3000 : 0;

            try {
                const { net } = require('electron');
                const request = net.request({
                    method: 'POST',
                    url: 'http://172.16.68.6:8090/logout.xml'
                });

                request.setHeader('Content-Type', 'application/x-www-form-urlencoded');

                request.on('response', (response) => {
                    console.log(`[NetLink] Logout response: ${response.statusCode}`);
                    finishLogout();
                });

                request.on('error', (error) => {
                    console.error('[NetLink] Logout error:', error);
                    // Even on error, we assume disconnected locally
                    finishLogout();
                });

                const body = `mode=193&username=${encodeURIComponent(username)}&a=${startTime}&producttype=0`;
                request.write(body);
                request.end();

            } catch (error) {
                console.error('[NetLink] Request setup error:', error);
                finishLogout();
            }

            function finishLogout() {
                // Determine how much time is left of our 3-second hold
                const elapsed = Date.now() - startTime;
                const remaining = Math.max(0, minWaitTime - elapsed);

                console.log(`[NetLink] Logout done. Waiting ${remaining}ms loop...`);

                // Wait remaining time then resolve
                setTimeout(() => {
                    // Stop shutdown helper (allow shutdown to proceed)
                    stopShutdownHelper();

                    // Force state update locally
                    store.set('state', { netlinkState: 'zeroState', netlinkStateData: {} });
                    console.log('[NetLink] State reset to zeroState');
                    resolve();
                }, remaining);
            }
        });
    }
    return Promise.resolve();
}

// ============================================
// IPC Handlers
// ============================================

// Storage operations
ipcMain.handle('store-get', (event, key) => {
    return store.get(key);
});

ipcMain.handle('store-set', (event, key, value) => {
    store.set(key, value);
    return true;
});

ipcMain.handle('store-delete', (event, key) => {
    store.delete(key);
    return true;
});

ipcMain.handle('store-getAll', () => {
    return store.store;
});

// Update tray status and manage shutdown helper
ipcMain.on('update-tray-status', (event, connected) => {
    updateTrayStatus(connected);

    // Start/stop shutdown helper based on connection state
    if (connected) {
        // Get username from stored credentials
        const credentials = store.get('credentials');
        const username = credentials?.username || '';
        startShutdownHelper(username);

        // Check for updates when connected (user has internet)
        checkForUpdates();

        // Send anonymous daily analytics ping
        sendAnalyticsPing();
    } else {
        stopShutdownHelper();
    }
});

// Show notification from renderer
ipcMain.on('show-notification', (event, title, body) => {
    showNotification(title, body);
});

// Set auto-launch
ipcMain.on('set-auto-launch', (event, enable) => {
    setAutoLaunch(enable);
});

// Perform logout (for shutdown)
ipcMain.handle('perform-logout', async () => {
    await performAutoLogout();
});

// Prevention toggle
ipcMain.on('set-prevention', (event, enabled) => {
    store.set('preventionEnabled', enabled);
    console.log(`[NetLink] Prevention ${enabled ? 'enabled' : 'disabled'}`);
});

ipcMain.handle('get-prevention', () => {
    return store.get('preventionEnabled');
});

// Get app version
ipcMain.handle('get-app-version', () => {
    return app.getVersion();
});

// ============================================
// App Lifecycle
// ============================================

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
        }
    });
}

// Flag to prevent infinite quit loop
let isQuittingSafely = false;

// Handle quit events - simplified since helper handles shutdown logout
app.on('before-quit', (event) => {
    // Just let it quit - helper handles the actual logout during shutdown
    // This is mainly for when user manually quits from tray
    console.log('[NetLink] App quitting...');
});

// App ready
app.whenReady().then(() => {
    createWindow();
    createTray();

    // NOTE: We don't attempt logout on sleep/suspend because:
    // 1. Network is usually suspended before we can send the request
    // 2. Causes ERR_NETWORK_IO_SUSPENDED error dialogs
    // Shutdown/restart is handled by shutdown-helper.exe

    // Apply saved auto-launch setting
    const settings = store.get('settings');
    if (settings.runOnStartup) {
        setAutoLaunch(true);
    }

    console.log('[NetLink] App started');
});

// macOS: Re-create window when dock icon clicked
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    } else {
        mainWindow.show();
    }
});

// Quit when all windows are closed (except macOS)
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        // Don't quit, minimize to tray
        const settings = store.get('settings');
        if (!settings.minimizeToTray) {
            app.quit();
        }
    }
});

// Before quit - perform auto-logout
app.on('before-quit', async (event) => {
    if (!app.logoutPerformed) {
        event.preventDefault();
        app.logoutPerformed = true;
        await performAutoLogout();
        app.quit();
    }
});

// Will quit cleanup
app.on('will-quit', () => {
    console.log('[NetLink] App quitting...');
});
