# NetLink Electron Portable - Implementation Plan

## Overview
Convert NetLink Chrome extension to a portable Electron desktop app that works without admin rights and no browser dependency.

---

## Phase 1: Project Setup
- [ ] Create `NetLink_EPortable` folder structure
- [ ] Initialize npm project
- [ ] Install Electron and dependencies
- [ ] Create main.js (Electron entry point)
- [ ] Create preload.js (bridge between main and renderer)

---

## Phase 2: Port UI (HTML/CSS)
- [ ] Copy wrapper.html → main window
- [ ] Copy popup.html → settings panel (or integrate into main window)
- [ ] Copy all CSS styles
- [ ] Copy particles.js for background effect
- [ ] Adapt paths for Electron structure

---

## Phase 3: Port Core Logic
- [ ] Port stateConfig.js → Keep as-is
- [ ] Port StateManager.js → Replace chrome.storage with electron-store
- [ ] Port NetworkManager.js → Keep as-is (fetch works in Electron)
- [ ] Port UIController.js → Use Electron IPC instead of chrome.runtime

---

## Phase 4: Replace Chrome APIs

| Chrome API | Electron Replacement |
|------------|---------------------|
| `chrome.storage.local` | `electron-store` package |
| `chrome.tabs.create` | `new BrowserWindow()` |
| `chrome.tabs.remove` | `window.close()` |
| `chrome.runtime.sendMessage` | `ipcRenderer.send()` |
| `chrome.runtime.onMessage` | `ipcMain.on()` |
| `chrome.alarms` | `setInterval()` / `setTimeout()` |
| `chrome.offscreen` | Not needed (direct fetch) |

---

## Phase 5: New Features (Electron-specific)
- [ ] System tray icon with status indicator
- [ ] Minimize to tray
- [ ] Run on Windows startup (optional)
- [ ] Desktop notifications
- [ ] Auto-update via GitHub releases

---

## Phase 6: Packaging
- [ ] Configure electron-builder
- [ ] Build portable .exe (no installer)
- [ ] Test on clean Windows machine
- [ ] Create GitHub release

---

## File Structure

```
NetLink_EPortable/
├── package.json
├── main.js                 # Electron main process
├── preload.js              # Bridge script
├── src/
│   ├── index.html          # Main window (from wrapper.html)
│   ├── styles.css          # Combined styles
│   ├── particles.js        # Background effect
│   ├── renderer.js         # UI logic (from wrapper-script.js)
│   ├── settings.html       # Settings panel (from popup.html)
│   └── settings.js         # Settings logic (from popup.js)
├── lib/
│   ├── stateConfig.js      # State definitions
│   ├── StateManager.js     # State machine (adapted)
│   ├── NetworkManager.js   # Network requests
│   └── storage.js          # Electron-store wrapper
├── assets/
│   └── icon.png            # App icon
└── dist/                   # Built portable app
```

---

## Dependencies

```json
{
  "devDependencies": {
    "electron": "^28.0.0",
    "electron-builder": "^24.0.0"
  },
  "dependencies": {
    "electron-store": "^8.1.0"
  }
}
```

---

## Build Commands

```bash
# Development
npm start

# Build portable
npm run build
```

---

## Timeline Estimate

| Phase | Time |
|-------|------|
| Phase 1: Setup | 30 min |
| Phase 2: Port UI | 1 hour |
| Phase 3: Port Logic | 2 hours |
| Phase 4: Replace APIs | 2 hours |
| Phase 5: New Features | 1.5 hours |
| Phase 6: Packaging | 30 min |
| Testing & Fixes | 1.5 hours |
| **TOTAL** | **~8-9 hours** |

---

## Next Step
Start with Phase 1: Create project structure and initialize Electron.
