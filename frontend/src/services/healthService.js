import apiClient from './apiClient';

/**
 * Fetches backend health and database connectivity status from GET /api/health.
 * Handles HTTP 503 (server running, database disconnected) gracefully so the UI
 * can show accurate diagnostics without exposing internal details.
 */
export async function checkBackendHealth() {
  try {
    const response = await apiClient.get('/health');
    return {
      reachable: true,
      httpStatus: response.status,
      ...response.data.data,
    };
  } catch (error) {
    if (error.response && error.response.data && error.response.data.data) {
      return {
        reachable: true,
        httpStatus: error.response.status,
        ...error.response.data.data,
      };
    }

    throw new Error(
      error.code === 'ECONNABORTED'
        ? 'Backend health check timed out.'
        : 'Unable to reach the TrustVault backend API. Ensure the backend server is running.'
    );
  }
}
