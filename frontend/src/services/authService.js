import apiClient, { clearCsrfToken, setCsrfToken } from './apiClient';

export async function fetchCsrfToken() {
  const response = await apiClient.get('/auth/csrf-token');
  const token = response.data?.data?.csrfToken || null;
  setCsrfToken(token);
  return token;
}

export async function registerUser({ name, email, password }) {
  const response = await apiClient.post('/auth/register', { name, email, password });
  return response.data?.data?.user;
}

export async function loginUser({ email, password }) {
  const response = await apiClient.post('/auth/login', { email, password });
  const { user, csrfToken } = response.data?.data || {};
  if (csrfToken) {
    setCsrfToken(csrfToken);
  }
  return user;
}

export async function logoutUser() {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    clearCsrfToken();
  }
}

export async function getCurrentUser() {
  const response = await apiClient.get('/auth/me');
  return response.data?.data?.user || null;
}
