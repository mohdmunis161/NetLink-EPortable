// NetLink Electron - Renderer Process
// Uses StateManager and UIController like original extension

// ============================================
// Imports (ES Modules not supported in renderer, using inline)
// ============================================

// State constants (from stateConfig.js)
const STATES = {
    ZERO_STATE: 'zeroState',
    IDLE: 'idle',
    PRE_FETCH: 'preFetch',
    SEND_LOGGING_REQUEST: 'sendLoggingRequest',
    CONNECTED: 'connected',
    OUT_OF_ACCESS: 'outOfAccess',
    RETRY: 'retry',
    LOGOUT: 'logout'
};

// State configuration (from stateConfig.js)
const STATE_CONFIG = {
    [STATES.ZERO_STATE]: {
        message: 'Welcome to NetLink',
        subMessage: '',
        buttonText: 'Login with NetLink',
        buttonEnabled: true,
        showSpinner: false,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.IDLE]
    },
    [STATES.IDLE]: {
        message: 'Welcome to NetLink',
        subMessage: 'Initializing...',
        buttonText: 'Logging...',
        buttonEnabled: false,
        showSpinner: true,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.PRE_FETCH, STATES.ZERO_STATE],
        volatile: true
    },
    [STATES.PRE_FETCH]: {
        message: 'NetLink fetching Sophos...',
        subMessage: 'Connecting to network',
        buttonText: 'Fetching...',
        buttonEnabled: false,
        showSpinner: true,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.SEND_LOGGING_REQUEST, STATES.OUT_OF_ACCESS, STATES.ZERO_STATE],
        volatile: true
    },
    [STATES.SEND_LOGGING_REQUEST]: {
        message: 'NetLink is connecting...',
        subMessage: 'Sending credentials to Sophos',
        buttonText: 'Connecting...',
        buttonEnabled: false,
        showSpinner: true,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.CONNECTED, STATES.RETRY, STATES.ZERO_STATE],
        volatile: true
    },
    [STATES.CONNECTED]: {
        message: 'NetLink is connected',
        subMessage: 'You are now online',
        buttonText: 'Logout',
        buttonEnabled: true,
        showSpinner: false,
        showPrevention: true,
        trayStatus: true,
        allowedTransitions: [STATES.LOGOUT, STATES.ZERO_STATE],
        volatile: true
    },
    [STATES.OUT_OF_ACCESS]: {
        message: 'NetLink failed to reach Sophos',
        subMessage: 'Check WiFi is connected to the correct portal',
        buttonText: 'Retry',
        buttonEnabled: true,
        showSpinner: false,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.PRE_FETCH, STATES.ZERO_STATE],
        volatile: true
    },
    [STATES.RETRY]: {
        message: 'NetLink: Login failed',
        subMessage: '',
        buttonText: 'Retry',
        buttonEnabled: true,
        showSpinner: false,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.PRE_FETCH, STATES.ZERO_STATE],
        volatile: true
    },
    [STATES.LOGOUT]: {
        message: 'NetLink logging out...',
        subMessage: 'Disconnecting from Sophos',
        buttonText: 'Logging out...',
        buttonEnabled: false,
        showSpinner: true,
        showPrevention: false,
        trayStatus: false,
        allowedTransitions: [STATES.ZERO_STATE]
    }
};

function getStateConfig(state) {
    return STATE_CONFIG[state] || null;
}

function isValidTransition(fromState, toState) {
    if (!fromState) return toState === STATES.ZERO_STATE;
    const config = STATE_CONFIG[fromState];
    return config ? config.allowedTransitions.includes(toState) : false;
}

// ============================================
// Sophos URLs
// ============================================
const SOPHOS_URL = 'http://172.16.68.6:8090/httpclient.html';
const SOPHOS_LOGIN_URL = 'http://172.16.68.6:8090/login.xml';
const SOPHOS_LOGOUT_URL = 'http://172.16.68.6:8090/logout.xml';

// ============================================
// StateManager Class (inline)
// ============================================
class StateManager {
    constructor(electronAPI) {
        this.electronAPI = electronAPI;
        this.currentState = STATES.ZERO_STATE;
        this.stateData = {};
        this.listeners = [];
        console.log('[StateManager] Initialized');
    }

    getState() { return this.currentState; }
    getData() { return { ...this.stateData }; }

    async setState(newState, data = {}) {
        const oldState = this.currentState;

        if (!isValidTransition(oldState, newState)) {
            console.warn(`[StateManager] Invalid transition: ${oldState} → ${newState}`);
            // Allow anyway for flexibility
        }

        this.currentState = newState;
        this.stateData = data;
        console.log(`[StateManager] ${oldState} → ${newState}`, data);

        await this.persistState();
        this.notifyListeners(newState, data, oldState);
        return true;
    }

    addListener(callback) {
        if (!this.listeners.includes(callback)) {
            this.listeners.push(callback);
        }
    }

    notifyListeners(state, data, oldState) {
        const config = getStateConfig(state);
        this.listeners.forEach(cb => {
            try { cb(state, data, oldState, config); }
            catch (e) { console.error('[StateManager] Listener error:', e); }
        });
    }

    async persistState() {
        await this.electronAPI.storage.set('state', {
            netlinkState: this.currentState,
            netlinkStateData: this.stateData,
            netlinkStateTimestamp: Date.now()
        });
    }

    async loadPersistedState() {
        const result = await this.electronAPI.storage.get('state');
        if (result?.netlinkState) {
            const config = getStateConfig(result.netlinkState);
            if (!config || config.volatile) {
                console.log('[StateManager] Volatile/invalid state, resetting');
                this.currentState = STATES.ZERO_STATE;
                this.stateData = {};
                await this.persistState();
            } else {
                this.currentState = result.netlinkState;
                this.stateData = result.netlinkStateData || {};
            }
        }
        this.notifyListeners(this.currentState, this.stateData, null);
        return this.currentState;
    }

    async reset() {
        return await this.setState(STATES.ZERO_STATE, { reason: 'reset' });
    }

    getConfig(state = null) {
        return getStateConfig(state || this.currentState);
    }
}

// ============================================
// DOM Elements
// ============================================
const elements = {
    stateMessage: document.getElementById('stateMessage'),
    stateSubMessage: document.getElementById('stateSubMessage'),
    spinner: document.getElementById('spinner'),
    wrapperButton: document.getElementById('wrapperButton'),
    preventionBtn: document.getElementById('preventionBtn'),
    timerDisplay: document.getElementById('timerDisplay'),
    timerValue: document.getElementById('timerValue'),
    sophosFrame: document.getElementById('sophosFrame'),
    settingsBtn: document.getElementById('settingsBtn'),
    settingsPanel: document.getElementById('settingsPanel'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    // Settings panel elements (matching original popup)
    mainButton: document.getElementById('mainButton'),
    connectionStatus: document.getElementById('connectionStatus'),
    username: document.getElementById('username'),
    password: document.getElementById('password'),
    timerEnabled: document.getElementById('timerEnabled'),
    timerMinutes: document.getElementById('timerMinutes'),
    autoLogout: document.getElementById('autoLogout'),
    // Timestamps
    credentialsSavedTime: document.getElementById('credentialsSavedTime'),
    settingsSavedTime: document.getElementById('settingsSavedTime'),
    // Buttons
    saveCredentialsBtn: document.getElementById('saveCredentialsBtn'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    feedbackBtn: document.getElementById('feedbackBtn')
};

// ============================================
// UIController Class (inline)
// ============================================
class UIController {
    constructor(elements, electronAPI) {
        this.elements = elements;
        this.electronAPI = electronAPI;
    }

    updateUI(state, data = {}) {
        const config = getStateConfig(state);
        if (!config) return;

        console.log('[UIController] Updating for state:', state);

        // Main message
        this.elements.stateMessage.textContent = config.message;
        this.elements.stateSubMessage.textContent = data.message || config.subMessage || '';

        // Spinner
        this.elements.spinner.style.display = config.showSpinner ? 'block' : 'none';

        // Button
        this.elements.wrapperButton.style.display = config.buttonEnabled ? 'inline-block' : 'none';
        this.elements.wrapperButton.textContent = config.buttonText;

        // Prevention
        this.elements.preventionBtn.style.display = config.showPrevention ? 'inline-block' : 'none';

        // Tray
        this.electronAPI.tray.updateStatus(config.trayStatus);

        // Status in settings
        this.elements.connectionStatus.textContent = `State: ${config.trayStatus ? 'Connected ✓' : state}`;
        this.elements.connectionStatus.classList.toggle('connected', config.trayStatus);
        this.elements.connectionStatus.classList.toggle('disconnected', !config.trayStatus);
    }

    updateTimer(show, value = '--') {
        this.elements.timerDisplay.style.display = show ? 'block' : 'none';
        this.elements.timerValue.textContent = value;
    }
}

// ============================================
// Initialize StateManager and UIController
// ============================================
const stateManager = new StateManager(window.electronAPI);
const uiController = new UIController(elements, window.electronAPI);

// Timer state
let timerInterval = null;
let timerEndTime = null;

// ============================================
// State Change Listener
// ============================================
stateManager.addListener((state, data, oldState, config) => {
    console.log('[Renderer] State changed:', oldState, '→', state);
    uiController.updateUI(state, data);
});

// ============================================
// Network Functions
// ============================================
async function checkSophosAccess() {
    console.log('[NetworkManager] Checking Sophos access...');
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        await fetch(SOPHOS_URL, { method: 'HEAD', mode: 'no-cors', signal: controller.signal });
        clearTimeout(timeoutId);
        console.log('[NetworkManager] Sophos accessible');
        return true;
    } catch (error) {
        console.log('[NetworkManager] Sophos not accessible:', error.message);
        return false;
    }
}

async function performLogin(username, password) {
    console.log('[NetworkManager] Attempting login...');

    await stateManager.setState(STATES.SEND_LOGGING_REQUEST);

    try {
        const formData = new URLSearchParams();
        formData.append('mode', '191');
        formData.append('username', username);
        formData.append('password', password);
        formData.append('a', Date.now().toString());
        formData.append('producttype', '0');

        const response = await fetch(SOPHOS_LOGIN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData.toString()
        });

        const text = await response.text();
        console.log('[NetworkManager] Response:', text.substring(0, 200));

        if (text.includes('LIVE') || text.includes('You are signed in as')) {
            console.log('[NetworkManager] Login SUCCESS');
            await stateManager.setState(STATES.CONNECTED);
            handleLoginSuccess();
            return true;
        } else {
            const msgMatch = text.match(/<message>([^<]+)<\/message>/);
            const errorMsg = msgMatch ? msgMatch[1] : 'Login failed';
            console.log('[NetworkManager] Login FAILED:', errorMsg);
            await stateManager.setState(STATES.RETRY, { message: `Sophos: ${errorMsg}` });
            return false;
        }
    } catch (error) {
        console.error('[NetworkManager] Login error:', error);
        await stateManager.setState(STATES.RETRY, { message: error.message });
        return false;
    }
}

async function performLogout() {
    console.log('[NetworkManager] Performing logout...');

    await stateManager.setState(STATES.LOGOUT);
    stopTimer();

    try {
        const credentials = await window.electronAPI.storage.get('credentials');
        const username = credentials?.username || '';

        const formData = new URLSearchParams();
        formData.append('mode', '193');
        formData.append('username', username);
        formData.append('a', Date.now().toString());
        formData.append('producttype', '0');

        await fetch(SOPHOS_LOGOUT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData.toString()
        });

        console.log('[NetworkManager] Logout SUCCESS');
        await stateManager.setState(STATES.ZERO_STATE);
        return true;
    } catch (error) {
        console.error('[NetworkManager] Logout error:', error);
        await stateManager.setState(STATES.ZERO_STATE);
        return false;
    }
}

async function handleLoginSuccess() {
    const settings = await window.electronAPI.storage.get('settings');
    if (settings?.timerEnabled && settings?.timerMinutes > 0) {
        startTimer(settings.timerMinutes);
    }
    if (settings?.showNotifications) {
        window.electronAPI.notify('NetLink', 'Successfully connected!');
    }
}

// ============================================
// Timer Functions (matching original wrapper-script.js)
// ============================================
function startTimer(minutes) {
    console.log(`[Timer] Starting for ${minutes} minutes`);

    // Clear existing interval
    if (timerInterval) {
        clearInterval(timerInterval);
    }

    timerEndTime = Date.now() + (minutes * 60 * 1000);

    // Save to storage (for persistence across restarts)
    window.electronAPI.storage.set('timerEndTime', timerEndTime);

    // Show timer display
    elements.timerDisplay.style.display = 'block';

    // Update immediately
    updateTimerDisplay();

    // Update every second
    timerInterval = setInterval(() => {
        updateTimerDisplay();

        if (Date.now() >= timerEndTime) {
            console.log('[Timer] Expired - auto logout');
            stopTimer();
            performLogout();
        }
    }, 1000);

    console.log('[Timer] Timer display started');
}

function stopTimer() {
    console.log('[Timer] Stopping timer');

    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
    timerEndTime = null;

    // Clear from storage
    window.electronAPI.storage.delete('timerEndTime');

    // Hide timer display
    elements.timerDisplay.style.display = 'none';
}

function updateTimerDisplay() {
    if (!timerEndTime) {
        stopTimer();
        return;
    }

    const now = Date.now();
    const remaining = timerEndTime - now;

    if (remaining <= 0) {
        elements.timerValue.textContent = '0:00';
        return;
    }

    // Calculate hours, minutes, and seconds
    const totalSeconds = Math.floor(remaining / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;

    // Format display (with hours if > 1 hour)
    if (hours > 0) {
        elements.timerValue.textContent = `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    } else {
        elements.timerValue.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    }
}

// Load existing timer on init (in case app was restarted while connected)
async function loadExistingTimer() {
    try {
        const timerEnd = await window.electronAPI.storage.get('timerEndTime');
        const state = await window.electronAPI.storage.get('state');

        if (timerEnd && state?.netlinkState === STATES.CONNECTED) {
            if (timerEnd > Date.now()) {
                timerEndTime = timerEnd;
                elements.timerDisplay.style.display = 'block';
                updateTimerDisplay();

                timerInterval = setInterval(() => {
                    updateTimerDisplay();
                    if (Date.now() >= timerEndTime) {
                        console.log('[Timer] Expired - auto logout');
                        stopTimer();
                        performLogout();
                    }
                }, 1000);

                console.log('[Timer] Restored existing timer');
            } else {
                // Timer expired while app was closed
                window.electronAPI.storage.delete('timerEndTime');
            }
        }
    } catch (error) {
        console.log('[Timer] No existing timer');
    }
}

// ============================================
// Login Flow
// ============================================
async function startLoginFlow() {
    console.log('[Flow] Starting login flow...');

    await stateManager.setState(STATES.IDLE);
    await stateManager.setState(STATES.PRE_FETCH);

    const sophosOk = await checkSophosAccess();

    if (!sophosOk) {
        await stateManager.setState(STATES.OUT_OF_ACCESS);
        return;
    }

    const credentials = await window.electronAPI.storage.get('credentials');
    if (!credentials?.username || !credentials?.password) {
        elements.settingsPanel.classList.remove('hidden');
        await stateManager.setState(STATES.ZERO_STATE, { message: 'Please enter credentials' });
        return;
    }

    await performLogin(credentials.username, credentials.password);
}

// ============================================
// Event Listeners
// ============================================

// Settings panel toggle
elements.settingsBtn.addEventListener('click', () => {
    elements.settingsPanel.classList.remove('hidden');
});
elements.closeSettingsBtn.addEventListener('click', () => {
    elements.settingsPanel.classList.add('hidden');
});

// Main button - context-sensitive
elements.wrapperButton.addEventListener('click', async () => {
    const state = stateManager.getState();
    if (state === STATES.CONNECTED) {
        await performLogout();
    } else if (state === STATES.OUT_OF_ACCESS || state === STATES.RETRY) {
        await startLoginFlow();
    } else {
        await startLoginFlow();
    }
});

// Prevention button - syncs with main process for close handling
elements.preventionBtn.addEventListener('click', async () => {
    const currentState = await window.electronAPI.prevention.get();
    const newState = !currentState;

    window.electronAPI.prevention.set(newState);
    elements.preventionBtn.classList.toggle('active', newState);
    elements.preventionBtn.textContent = newState ? 'Prevention ON' : 'Prevention';

    console.log('[Prevention] Toggled:', newState);
});

// Save credentials
elements.saveCredentialsBtn.addEventListener('click', async () => {
    const username = elements.username.value.trim();
    const password = elements.password.value;
    if (username && password) {
        await window.electronAPI.storage.set('credentials', { username, password });
        if (elements.credentialsSavedTime) {
            elements.credentialsSavedTime.textContent = `Saved: ${new Date().toLocaleTimeString()}`;
        }
        console.log('[Settings] Credentials saved');
    }
});

// Save settings
elements.saveSettingsBtn.addEventListener('click', async () => {
    const minutes = Math.max(1, Math.min(480, parseInt(elements.timerMinutes.value) || 60));
    elements.timerMinutes.value = minutes; // Clamp the value

    const settings = {
        timerEnabled: elements.timerEnabled.checked,
        timerMinutes: minutes,
        autoLogout: elements.autoLogout.checked
    };

    await window.electronAPI.storage.set('settings', settings);

    // Visual feedback - change button text temporarily
    const originalText = elements.saveSettingsBtn.textContent;
    elements.saveSettingsBtn.textContent = 'Saved!';

    if (elements.settingsSavedTime) {
        elements.settingsSavedTime.textContent = `*last saved ${new Date().toLocaleString()}`;
    }

    setTimeout(() => {
        elements.saveSettingsBtn.textContent = originalText;
    }, 1500);

    console.log('[Settings] Settings saved:', settings);

    // If connected, update timer based on new settings
    if (stateManager.getState() === STATES.CONNECTED) {
        if (settings.timerEnabled && settings.timerMinutes > 0) {
            // Restart timer with new duration
            stopTimer();
            startTimer(settings.timerMinutes);
            console.log('[Settings] Timer restarted with new settings');
        } else {
            // Disable timer
            stopTimer();
            console.log('[Settings] Timer disabled');
        }
    }

    // Close settings panel after save
    elements.settingsPanel.classList.add('hidden');
});

// Settings panel main button (like original popup)
elements.mainButton.addEventListener('click', async () => {
    const state = stateManager.getState();
    if (state === STATES.CONNECTED) {
        await performLogout();
    } else {
        await startLoginFlow();
    }
});

// Update main button text when state changes
stateManager.addListener((state, data, oldState, config) => {
    if (elements.mainButton && config) {
        elements.mainButton.textContent = config.buttonText;
        elements.mainButton.disabled = !config.buttonEnabled;
    }
});

// Tray actions
window.electronAPI.onTrayAction(async (action) => {
    console.log('[Tray] Action:', action);
    if (action === 'login') await startLoginFlow();
    else if (action === 'logout') await performLogout();
});

// ============================================
// Initialization
// ============================================
async function init() {
    console.log('[NetLink] Initializing...');

    // Load credentials
    const credentials = await window.electronAPI.storage.get('credentials');
    if (credentials?.username) {
        elements.username.value = credentials.username;
        elements.password.value = credentials.password || '';
    }

    // Load settings
    const settings = await window.electronAPI.storage.get('settings');
    if (settings) {
        elements.timerEnabled.checked = settings.timerEnabled || false;
        elements.timerMinutes.value = settings.timerMinutes || 60;
        elements.autoLogout.checked = settings.autoLogout || false;
    }

    // Load persisted state (will trigger UI update via listener)
    await stateManager.loadPersistedState();

    // Restore prevention button state
    const preventionEnabled = await window.electronAPI.prevention.get();
    if (preventionEnabled) {
        elements.preventionBtn.classList.add('active');
        elements.preventionBtn.textContent = 'Prevention ON';
    }

    // Display version
    const versionDisplay = document.getElementById('versionDisplay');
    if (versionDisplay) {
        const version = await window.electronAPI.getVersion();
        versionDisplay.textContent = `v${version}`;
    }

    console.log('[NetLink] Ready');
}

// Start
init();

// Listen for update available
window.electronAPI.onUpdateAvailable((data) => {
    console.log('[NetLink] Update available:', data.version);

    // Show update button below version
    const updateBtn = document.getElementById('updateBtn');
    if (updateBtn) {
        updateBtn.style.display = 'block';
        updateBtn.onclick = () => {
            window.electronAPI.openExternal(data.downloadUrl);
        };
    }
});
