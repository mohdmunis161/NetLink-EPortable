// NetLink Electron - Preload Script
// Bridge between main process (Node.js) and renderer process (Browser)

const { contextBridge, ipcRenderer, shell } = require('electron');

// Expose protected methods to renderer
contextBridge.exposeInMainWorld('electronAPI', {
    // ============================================
    // Storage API (replaces chrome.storage.local)
    // ============================================
    storage: {
        get: async (key) => {
            return await ipcRenderer.invoke('store-get', key);
        },
        set: async (key, value) => {
            return await ipcRenderer.invoke('store-set', key, value);
        },
        delete: async (key) => {
            return await ipcRenderer.invoke('store-delete', key);
        },
        getAll: async () => {
            return await ipcRenderer.invoke('store-getAll');
        }
    },

    // ============================================
    // Tray API
    // ============================================
    tray: {
        updateStatus: (connected) => {
            ipcRenderer.send('update-tray-status', connected);
        }
    },

    // ============================================
    // Notifications
    // ============================================
    notify: (title, body) => {
        ipcRenderer.send('show-notification', title, body);
    },

    // ============================================
    // Auto-Launch
    // ============================================
    setAutoLaunch: (enable) => {
        ipcRenderer.send('set-auto-launch', enable);
    },

    // ============================================
    // Logout (for shutdown)
    // ============================================
    performLogout: async () => {
        return await ipcRenderer.invoke('perform-logout');
    },

    // ============================================
    // Event Listeners (from main to renderer)
    // ============================================
    onTrayAction: (callback) => {
        ipcRenderer.on('tray-action', (event, action) => callback(action));
    },

    // ============================================
    // Shell API (open external links)
    // ============================================
    openExternal: (url) => {
        shell.openExternal(url);
    },

    // ============================================
    // App Info
    // ============================================
    getVersion: async () => {
        return await ipcRenderer.invoke('get-app-version');
    },

    // ============================================
    // Prevention API
    // ============================================
    prevention: {
        set: (enabled) => {
            ipcRenderer.send('set-prevention', enabled);
        },
        get: async () => {
            return await ipcRenderer.invoke('get-prevention');
        }
    },

    // ============================================
    // Update API
    // ============================================
    onUpdateAvailable: (callback) => {
        ipcRenderer.on('update-available', (event, data) => {
            callback(data);
        });
    },

    platform: process.platform
});

console.log('[NetLink] Preload script loaded');
