import axios from 'axios';

const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const baseURL = rawApiUrl || '/api';

// Kept strictly in JS memory (never localStorage or sessionStorage)
let inMemoryCsrfToken = null;
let onSessionExpiredCallback = null;

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

export function clearCsrfToken() {
  inMemoryCsrfToken = null;
}

export function setSessionExpiredHandler(callback) {
  onSessionExpiredCallback = callback;
}

const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

// Automatically attach a session-bound CSRF token to state-changing requests
apiClient.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    if (!inMemoryCsrfToken) {
      const tokenResponse = await axios.get(`${baseURL}/auth/csrf-token`, {
        withCredentials: true,
        timeout: 10000,
      });
      inMemoryCsrfToken = tokenResponse?.data?.data?.csrfToken || null;
    }
    if (inMemoryCsrfToken) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = inMemoryCsrfToken;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const errorCode = error?.response?.data?.error?.code;
    const requestUrl = error?.config?.url || '';
    const originalConfig = error?.config;

    // Refresh stale CSRF token once if session was rotated/reset externally
    if (status === 403 && errorCode === 'CSRF_INVALID' && originalConfig && !originalConfig._csrfRetried) {
      originalConfig._csrfRetried = true;
      const tokenResponse = await axios.get(`${baseURL}/auth/csrf-token`, {
        withCredentials: true,
        timeout: 10000,
      });
      inMemoryCsrfToken = tokenResponse?.data?.data?.csrfToken || null;
      if (inMemoryCsrfToken) {
        originalConfig.headers = originalConfig.headers || {};
        originalConfig.headers['X-CSRF-Token'] = inMemoryCsrfToken;
        return apiClient(originalConfig);
      }
    }

    const isAuthCheck = requestUrl.includes('/auth/me') || requestUrl.includes('/auth/login');
    if (status === 401 && !isAuthCheck && typeof onSessionExpiredCallback === 'function') {
      onSessionExpiredCallback();
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error, fallback = 'An unexpected error occurred.') {
  return error?.response?.data?.error?.message || error?.message || fallback;
}

export default apiClient;
