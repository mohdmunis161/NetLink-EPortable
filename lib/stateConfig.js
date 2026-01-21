// State configuration for NetLink Electron
// Based on original stateConfig.js - adapted for single window

// State constants (same as original)
export const STATES = {
    ZERO_STATE: 'zeroState',
    IDLE: 'idle',
    PRE_FETCH: 'preFetch',
    SEND_LOGGING_REQUEST: 'sendLoggingRequest',
    CONNECTED: 'connected',
    OUT_OF_ACCESS: 'outOfAccess',
    RETRY: 'retry',
    LOGOUT: 'logout'
};

// State metadata: UI text, tray status, and allowed transitions
export const STATE_CONFIG = {
    [STATES.ZERO_STATE]: {
        // UI Text
        message: 'Welcome to NetLink',
        subMessage: '',
        buttonText: 'Login with NetLink',
        buttonEnabled: true,
        showSpinner: false,
        showPrevention: false,
        // Tray
        trayStatus: false,
        trayTooltip: 'NetLink - Disconnected',
        // Transitions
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
        trayTooltip: 'NetLink - Initializing',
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
        trayTooltip: 'NetLink - Fetching',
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
        trayTooltip: 'NetLink - Connecting',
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
        trayTooltip: 'NetLink - Connected ✓',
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
        trayTooltip: 'NetLink - Error',
        allowedTransitions: [STATES.PRE_FETCH, STATES.ZERO_STATE],
        volatile: true
    },

    [STATES.RETRY]: {
        message: 'NetLink: Login failed',
        subMessage: '', // Will be dynamically set to Sophos error
        buttonText: 'Retry',
        buttonEnabled: true,
        showSpinner: false,
        showPrevention: false,
        trayStatus: false,
        trayTooltip: 'NetLink - Login Failed',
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
        trayTooltip: 'NetLink - Logging out',
        allowedTransitions: [STATES.ZERO_STATE]
    }
};

/**
 * Validate if a state transition is allowed
 * @param {string} fromState - Current state
 * @param {string} toState - Target state
 * @returns {boolean} - True if transition is valid
 */
export function isValidTransition(fromState, toState) {
    // Allow any transition if starting from undefined (initial state)
    if (!fromState) {
        return toState === STATES.ZERO_STATE;
    }

    const config = STATE_CONFIG[fromState];
    if (!config) {
        console.error(`[StateConfig] Invalid fromState: ${fromState}`);
        return false;
    }

    return config.allowedTransitions.includes(toState);
}

/**
 * Get state configuration
 * @param {string} state - State name
 * @returns {object} - State configuration object
 */
export function getStateConfig(state) {
    return STATE_CONFIG[state] || null;
}
