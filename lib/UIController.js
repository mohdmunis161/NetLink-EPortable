// UIController for NetLink Electron
// Simplified single-window UI controller (no popup/wrapper separation)

import { getStateConfig } from './stateConfig.js';

export default class UIController {
    constructor(elements, electronAPI) {
        this.elements = elements;
        this.electronAPI = electronAPI;

        console.log('[UIController] Initialized');
    }

    /**
     * Update UI based on state
     * @param {string} state - Current state name
     * @param {object} data - State data (for dynamic messages)
     */
    updateUI(state, data = {}) {
        const config = getStateConfig(state);

        if (!config) {
            console.error('[UIController] Unknown state:', state);
            return;
        }

        console.log('[UIController] Updating UI for state:', state);

        // Update main message
        this.elements.stateMessage.textContent = config.message;

        // Update sub message (use data.message if available, else config)
        this.elements.stateSubMessage.textContent = data.message || config.subMessage || '';

        // Update spinner
        this.elements.spinner.style.display = config.showSpinner ? 'block' : 'none';

        // Update main button
        this.elements.wrapperButton.style.display = config.buttonEnabled ? 'inline-block' : 'none';
        this.elements.wrapperButton.textContent = config.buttonText;
        this.elements.wrapperButton.disabled = !config.buttonEnabled;

        // Update prevention button
        this.elements.preventionBtn.style.display = config.showPrevention ? 'inline-block' : 'none';

        // Update tray status
        this.electronAPI.tray.updateStatus(config.trayStatus);

        // Update connection status in settings panel
        this.updateConnectionStatus(config.trayStatus, state);

        console.log('[UIController] UI updated:', {
            message: config.message,
            button: config.buttonText,
            spinner: config.showSpinner,
            tray: config.trayStatus
        });
    }

    /**
     * Update connection status display in settings
     * @param {boolean} connected 
     * @param {string} state 
     */
    updateConnectionStatus(connected, state) {
        const statusEl = this.elements.connectionStatus;
        if (statusEl) {
            statusEl.textContent = `State: ${connected ? 'Connected ✓' : state}`;
            statusEl.classList.toggle('connected', connected);
            statusEl.classList.toggle('disconnected', !connected);
        }
    }

    /**
     * Show/hide timer display
     * @param {boolean} show 
     * @param {string} value 
     */
    updateTimer(show, value = '--') {
        if (this.elements.timerDisplay) {
            this.elements.timerDisplay.style.display = show ? 'block' : 'none';
        }
        if (this.elements.timerValue) {
            this.elements.timerValue.textContent = value;
        }
    }

    /**
     * Update last saved timestamp
     * @param {string} type - 'credentials' or 'settings'
     */
    updateLastSaved(type) {
        const time = new Date().toLocaleTimeString();
        if (this.elements.lastSaved) {
            this.elements.lastSaved.textContent = `${type} saved: ${time}`;
        }
    }
}
