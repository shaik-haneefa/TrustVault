import apiClient from './apiClient';

export async function searchUsers(query, page = 1, limit = 10) {
  const response = await apiClient.get('/users/search', {
    params: { q: query, page, limit },
  });
  return response.data?.data || { users: [], pagination: { page: 1, limit: 10, total: 0 } };
}
