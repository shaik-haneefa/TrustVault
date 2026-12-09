import apiClient from './apiClient';

export async function listAuditLogs({ page = 1, limit = 20, action = '', from = '', to = '', q = '' } = {}) {
  const params = { page, limit };
  if (action) params.action = action;
  if (from) params.from = from;
  if (to) params.to = to;
  if (q && q.trim()) params.q = q.trim();

  const response = await apiClient.get('/audit', { params });
  return response.data?.data || { logs: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } };
}

export async function getDocumentAuditLogs(
  documentId,
  { page = 1, limit = 20, action = '', from = '', to = '', q = '' } = {}
) {
  const params = { page, limit };
  if (action) params.action = action;
  if (from) params.from = from;
  if (to) params.to = to;
  if (q && q.trim()) params.q = q.trim();

  const response = await apiClient.get(`/documents/${documentId}/audit`, { params });
  return response.data?.data || { logs: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } };
}

export async function verifyAuditIntegrity() {
  const response = await apiClient.get('/audit/verify');
  return response.data?.data;
}
