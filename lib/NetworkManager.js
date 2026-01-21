// NetworkManager for NetLink Electron
// Handles network checks and Sophos communication

const SOPHOS_URL = 'http://172.16.68.6:8090/httpclient.html';
const SOPHOS_LOGIN_URL = 'http://172.16.68.6:8090/login.xml';
const SOPHOS_LOGOUT_URL = 'http://172.16.68.6:8090/logout.xml';
const TIMEOUT = 5000; // 5 seconds

export default class NetworkManager {
    /**
     * Check if Sophos portal is accessible
     * @returns {Promise<boolean>} - True if Sophos is reachable
     */
    async checkSophosAccess() {
        console.log('[NetworkManager] Checking Sophos access...');

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), TIMEOUT);

            await fetch(SOPHOS_URL, {
                method: 'HEAD',
                mode: 'no-cors',
                signal: controller.signal
            });

            clearTimeout(timeoutId);
            console.log('[NetworkManager] Sophos check result: SUCCESS');
            return true;

        } catch (error) {
            console.error('[NetworkManager] Sophos check error:', error.message);
            console.log('[NetworkManager] Sophos check result: FAILED');
            return false;
        }
    }

    /**
     * Perform login to Sophos
     * @param {string} username 
     * @param {string} password 
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async performLogin(username, password) {
        console.log('[NetworkManager] Attempting login...');

        try {
            const formData = new URLSearchParams();
            formData.append('mode', '191');
            formData.append('username', username);
            formData.append('password', password);
            formData.append('a', Date.now().toString());
            formData.append('producttype', '0');

            const response = await fetch(SOPHOS_LOGIN_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: formData.toString()
            });

            const text = await response.text();
            console.log('[NetworkManager] Login response:', text.substring(0, 200));

            // Parse response
            if (text.includes('LIVE') || text.includes('You are signed in as')) {
                return { success: true, message: 'Login successful' };
            } else if (text.includes('failed') || text.includes('Invalid')) {
                // Extract error message
                const msgMatch = text.match(/<message>([^<]+)<\/message>/);
                const errorMsg = msgMatch ? msgMatch[1] : 'Login failed';
                return { success: false, message: errorMsg };
            } else {
                return { success: false, message: 'Unknown response from Sophos' };
            }
        } catch (error) {
            console.error('[NetworkManager] Login error:', error);
            return { success: false, message: error.message };
        }
    }

    /**
     * Perform logout from Sophos
     * @param {string} username 
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async performLogout(username) {
        console.log('[NetworkManager] Attempting logout...');

        try {
            const formData = new URLSearchParams();
            formData.append('mode', '193');
            formData.append('username', username);
            formData.append('a', Date.now().toString());
            formData.append('producttype', '0');

            const response = await fetch(SOPHOS_LOGOUT_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: formData.toString()
            });

            const text = await response.text();
            console.log('[NetworkManager] Logout response:', text.substring(0, 200));

            return { success: true, message: 'Logout successful' };
        } catch (error) {
            console.error('[NetworkManager] Logout error:', error);
            return { success: false, message: error.message };
        }
    }
}
