// StateManager for NetLink Electron
// Based on original stateManager.js - adapted for Electron storage

import { STATES, isValidTransition, getStateConfig } from './stateConfig.js';

export default class StateManager {
    constructor(electronAPI) {
        this.electronAPI = electronAPI;
        this.currentState = STATES.ZERO_STATE;
        this.stateData = {};
        this.listeners = [];

        console.log('[StateManager] Initialized with state:', this.currentState);
    }

    /**
     * Get current state
     * @returns {string} Current state name
     */
    getState() {
        return this.currentState;
    }

    /**
     * Get current state data
     * @returns {object} State data object
     */
    getData() {
        return { ...this.stateData };
    }

    /**
     * Set new state with validation
     * @param {string} newState - Target state
     * @param {object} data - Optional state data
     * @returns {Promise<boolean>} Success status
     */
    async setState(newState, data = {}) {
        const oldState = this.currentState;

        // Validate transition
        if (!isValidTransition(oldState, newState)) {
            console.error(
                `[StateManager] Invalid transition: ${oldState} → ${newState}`,
                '\nAllowed transitions:', getStateConfig(oldState)?.allowedTransitions
            );
            return false;
        }

        // Update state
        this.currentState = newState;
        this.stateData = data;

        console.log(
            `[StateManager] State transition: ${oldState} → ${newState}`,
            data
        );

        // Persist to storage
        await this.persistState();

        // Notify all listeners
        this.notifyListeners(newState, data, oldState);

        return true;
    }

    /**
     * Add state change listener
     * @param {Function} callback - Listener function (state, data, oldState) => void
     */
    addListener(callback) {
        if (typeof callback !== 'function') {
            console.error('[StateManager] Listener must be a function');
            return;
        }

        // Prevent duplicate listeners
        if (this.listeners.includes(callback)) {
            console.log('[StateManager] Listener already exists, skipping');
            return;
        }

        this.listeners.push(callback);
        console.log('[StateManager] Listener added, total:', this.listeners.length);
    }

    /**
     * Remove state change listener
     * @param {Function} callback - Listener function to remove
     */
    removeListener(callback) {
        const index = this.listeners.indexOf(callback);
        if (index > -1) {
            this.listeners.splice(index, 1);
            console.log('[StateManager] Listener removed, total:', this.listeners.length);
        }
    }

    /**
     * Notify all listeners of state change
     * @param {string} state - New state
     * @param {object} data - State data
     * @param {string} oldState - Previous state
     */
    notifyListeners(state, data, oldState) {
        console.log(`[StateManager] Notifying ${this.listeners.length} listeners`);

        const config = getStateConfig(state);

        this.listeners.forEach((listener, index) => {
            try {
                listener(state, data, oldState, config);
            } catch (error) {
                console.error(`[StateManager] Listener ${index} error:`, error);
            }
        });
    }

    /**
     * Persist current state to electron-store
     * @returns {Promise<void>}
     */
    async persistState() {
        try {
            await this.electronAPI.storage.set('state', {
                netlinkState: this.currentState,
                netlinkStateData: this.stateData,
                netlinkStateTimestamp: Date.now()
            });

            console.log('[StateManager] State persisted:', this.currentState);
        } catch (error) {
            console.error('[StateManager] Failed to persist state:', error);
        }
    }

    /**
     * Load persisted state from electron-store
     * @returns {Promise<void>}
     */
    async loadPersistedState() {
        try {
            const result = await this.electronAPI.storage.get('state');

            if (result && result.netlinkState) {
                const config = getStateConfig(result.netlinkState);

                // If state no longer exists in config, reset to zeroState
                if (!config) {
                    console.log(
                        '[StateManager] Invalid/deleted state detected, resetting to zeroState:',
                        result.netlinkState
                    );

                    const oldState = result.netlinkState;
                    this.currentState = STATES.ZERO_STATE;
                    this.stateData = {};

                    await this.persistState();
                    this.notifyListeners(this.currentState, this.stateData, oldState);
                    return;
                }

                // Reset volatile states (like connected) to zeroState on startup
                if (config.volatile) {
                    console.log(
                        '[StateManager] Volatile state detected, resetting to zeroState:',
                        result.netlinkState
                    );

                    const oldState = result.netlinkState;
                    this.currentState = STATES.ZERO_STATE;
                    this.stateData = {};

                    await this.persistState();
                    this.notifyListeners(this.currentState, this.stateData, oldState);
                    return;
                }

                const oldState = this.currentState;
                this.currentState = result.netlinkState;
                this.stateData = result.netlinkStateData || {};

                console.log(
                    '[StateManager] State restored from storage:',
                    this.currentState,
                    'timestamp:',
                    new Date(result.netlinkStateTimestamp).toLocaleString()
                );

                // Notify listeners of restored state
                this.notifyListeners(this.currentState, this.stateData, oldState);
            } else {
                console.log('[StateManager] No persisted state found, using default:', this.currentState);
                // Notify with initial state
                this.notifyListeners(this.currentState, this.stateData, null);
            }
        } catch (error) {
            console.error('[StateManager] Failed to load persisted state:', error);
        }
    }

    /**
     * Reset to initial state
     * @returns {Promise<boolean>}
     */
    async reset() {
        console.log('[StateManager] Resetting to zeroState');
        return await this.setState(STATES.ZERO_STATE, { reason: 'reset' });
    }

    /**
     * Get state configuration
     * @param {string} state - State to get config for (default: current state)
     * @returns {object} State configuration
     */
    getConfig(state = null) {
        return getStateConfig(state || this.currentState);
    }
}

// Export STATES for convenience
export { STATES };
