import apiClient from './apiClient';

export async function uploadDocument({ title, description, file, onUploadProgress }) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description || '');
  formData.append('file', file);

  // Unset Content-Type so the browser automatically injects multipart/form-data with boundary
  const response = await apiClient.post('/documents/upload', formData, {
    headers: { 'Content-Type': undefined },
    onUploadProgress: (progressEvent) => {
      if (typeof onUploadProgress === 'function' && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onUploadProgress(percent);
      }
    },
  });

  return response.data?.data?.document;
}

export async function uploadDocumentVersion(
  documentId,
  { file, expectedVersion, onUploadProgress }
) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('expectedVersion', String(expectedVersion));

  const response = await apiClient.post(`/documents/${documentId}/versions`, formData, {
    headers: { 'Content-Type': undefined },
    onUploadProgress: (progressEvent) => {
      if (typeof onUploadProgress === 'function' && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onUploadProgress(percent);
      }
    },
  });

  return response.data?.data;
}

export async function listMyDocuments({ q = '', mimeType = '' } = {}) {
  const params = {};
  if (q.trim()) params.q = q.trim();
  if (mimeType) params.mimeType = mimeType;

  const response = await apiClient.get('/documents', { params });
  return response.data?.data?.documents || [];
}

export async function getDocumentDetails(documentId) {
  const response = await apiClient.get(`/documents/${documentId}`);
  return response.data?.data;
}

export async function listDocumentVersions(documentId) {
  const response = await apiClient.get(`/documents/${documentId}/versions`);
  return {
    currentVersion: response.data?.data?.currentVersion || 1,
    versions: response.data?.data?.versions || [],
  };
}

export async function listSharedWithMe() {
  const response = await apiClient.get('/documents/shared');
  return response.data?.data?.documents || [];
}

export async function listRecentDocuments() {
  const response = await apiClient.get('/documents/recent');
  return response.data?.data?.documents || [];
}

export async function shareDocument(documentId, { email, permission }) {
  const response = await apiClient.post(`/documents/${documentId}/share`, { email, permission });
  return response.data?.data?.permission;
}

export async function listDocumentPermissions(documentId) {
  const response = await apiClient.get(`/documents/${documentId}/permissions`);
  return {
    permissions: response.data?.data?.permissions || [],
    history: response.data?.data?.history || [],
  };
}

export async function updateDocumentPermission(documentId, permissionId, permission) {
  const response = await apiClient.patch(`/documents/${documentId}/permissions/${permissionId}`, {
    permission,
  });
  return response.data?.data?.permission;
}

export async function revokeDocumentPermission(documentId, permissionId) {
  const response = await apiClient.delete(`/documents/${documentId}/permissions/${permissionId}`);
  return response.data?.data;
}

export async function fetchDocumentViewBlob(documentId, versionNumber = null) {
  const params = versionNumber ? { version: versionNumber } : undefined;
  const response = await apiClient.get(`/documents/${documentId}/view`, {
    params,
    responseType: 'blob',
  });
  return {
    blob: response.data,
    contentType: response.headers['content-type'] || response.data.type || 'application/octet-stream',
  };
}

export async function downloadDocumentFile(
  documentId,
  fallbackFilename = 'document',
  versionNumber = null
) {
  const params = versionNumber ? { version: versionNumber } : undefined;
  const response = await apiClient.get(`/documents/${documentId}/download`, {
    params,
    responseType: 'blob',
  });

  const url = URL.createObjectURL(response.data);
  try {
    const link = window.document.createElement('a');
    link.href = url;
    link.download = fallbackFilename;
    window.document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function deleteDocument(documentId) {
  const response = await apiClient.delete(`/documents/${documentId}`);
  return response.data?.data;
}
