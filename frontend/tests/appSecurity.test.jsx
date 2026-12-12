import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import theme from '../src/theme/theme';
import { AuthProvider } from '../src/context/AuthContext';
import ProtectedRoute from '../src/components/auth/ProtectedRoute';
import AdminRoute from '../src/components/auth/AdminRoute';
import LoginPage from '../src/pages/LoginPage';
import RegisterPage from '../src/pages/RegisterPage';
import UploadDocumentPage from '../src/pages/UploadDocumentPage';
import DocumentDetailsPage from '../src/pages/DocumentDetailsPage';
import SharedWithMePage from '../src/pages/SharedWithMePage';
import ShareDocumentDialog from '../src/components/documents/ShareDocumentDialog';
import UpdateDocumentDialog from '../src/components/documents/UpdateDocumentDialog';
import AuditLogsPage from '../src/pages/AuditLogsPage';
import AdminAuditVerifyPage from '../src/pages/AdminAuditVerifyPage';
import Navbar from '../src/components/layout/Navbar';
import * as authService from '../src/services/authService';
import * as documentService from '../src/services/documentService';
import * as auditService from '../src/services/auditService';

vi.mock('../src/services/authService');
vi.mock('../src/services/documentService');
vi.mock('../src/services/auditService');

function renderWithProviders(ui, { initialEntries = ['/'] } = {}) {
  return render(
    <ThemeProvider theme={theme}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

describe('Phase 8 — Frontend Integration & Access Control UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.fetchCsrfToken.mockResolvedValue('mock-csrf-token');
  });

  it('redirects unauthenticated users from ProtectedRoute to /login', async () => {
    authService.getCurrentUser.mockRejectedValueOnce(new Error('401'));

    renderWithProviders(
      <Routes>
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <div>Private Dashboard</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      { initialEntries: ['/dashboard'] }
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to TrustVault/i })).toBeInTheDocument();
    });
    expect(screen.queryByText('Private Dashboard')).not.toBeInTheDocument();
  });

  it('restores authenticated session via /api/auth/me and blocks non-ADMIN from AdminRoute', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'USER',
      isActive: true,
    });

    renderWithProviders(
      <Routes>
        <Route
          path="/admin/audit-verification"
          element={
            <AdminRoute>
              <AdminAuditVerifyPage />
            </AdminRoute>
          }
        />
      </Routes>,
      { initialEntries: ['/admin/audit-verification'] }
    );

    await waitFor(() => {
      expect(screen.getByText(/Access Denied: Administrator privileges are required/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/System Audit Integrity Verification/i)).not.toBeInTheDocument();
  });

  it('allows ADMIN user on AdminAuditVerifyPage and renders real backend verification status', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'admin1',
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'ADMIN',
      isActive: true,
    });
    auditService.verifyAuditIntegrity.mockResolvedValueOnce({
      verificationStatus: 'VALID',
      verifiedRecords: 14,
      failedRecord: null,
      failureReason: null,
      verificationTimestamp: '2026-12-06T12:00:00.000Z',
    });

    renderWithProviders(
      <Routes>
        <Route
          path="/admin/audit-verification"
          element={
            <AdminRoute>
              <AdminAuditVerifyPage />
            </AdminRoute>
          }
        />
      </Routes>,
      { initialEntries: ['/admin/audit-verification'] }
    );

    const runBtn = await screen.findByRole('button', { name: /Run Full Verification/i });
    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(screen.getByText(/Verification Status: VALID/i)).toBeInTheDocument();
      expect(screen.getByText(/Verified Records: 14/i)).toBeInTheDocument();
    });
  });

  it('hides Download and owner controls for VIEW-only shared users on DocumentDetailsPage', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u2',
      name: 'Bob',
      email: 'bob@example.com',
      role: 'USER',
      isActive: true,
    });
    documentService.getDocumentDetails.mockResolvedValueOnce({
      document: {
        id: 'doc1',
        title: 'Q4 Forecast',
        description: 'Confidential',
        originalFilename: 'forecast.pdf',
        mimeType: 'application/pdf',
        fileSize: 2048,
        checksum: 'a'.repeat(64),
        createdAt: '2026-12-06T12:00:00.000Z',
      },
      access: {
        level: 'VIEW',
        canView: true,
        canDownload: false,
        canManage: false,
        canDelete: false,
      },
      owner: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
    });

    renderWithProviders(
      <Routes>
        <Route path="/documents/:id" element={<DocumentDetailsPage />} />
      </Routes>,
      { initialEntries: ['/documents/doc1'] }
    );

    await screen.findByRole('heading', { name: 'Q4 Forecast' });
    expect(screen.getByRole('link', { name: /Preview/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Share/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/i })).not.toBeInTheDocument();
  });

  it('shows Download button for DOWNLOAD shared users on DocumentDetailsPage', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u3',
      name: 'Charlie',
      email: 'charlie@example.com',
      role: 'USER',
      isActive: true,
    });
    documentService.getDocumentDetails.mockResolvedValueOnce({
      document: {
        id: 'doc1',
        title: 'Q4 Forecast',
        description: 'Confidential',
        originalFilename: 'forecast.pdf',
        mimeType: 'application/pdf',
        fileSize: 2048,
        checksum: 'a'.repeat(64),
        createdAt: '2026-12-06T12:00:00.000Z',
      },
      access: {
        level: 'DOWNLOAD',
        canView: true,
        canDownload: true,
        canManage: false,
        canDelete: false,
      },
      owner: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
    });

    renderWithProviders(
      <Routes>
        <Route path="/documents/:id" element={<DocumentDetailsPage />} />
      </Routes>,
      { initialEntries: ['/documents/doc1'] }
    );

    await screen.findByRole('heading', { name: 'Q4 Forecast' });
    expect(screen.getByRole('button', { name: /Download/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Share/i })).not.toBeInTheDocument();
  });

  it('prevents open-redirect via malicious state.from on LoginPage', async () => {
    authService.getCurrentUser.mockRejectedValueOnce(new Error('401'));
    authService.loginUser.mockResolvedValueOnce({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'USER',
      isActive: true,
    });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Safe Dashboard</div>} />
      </Routes>,
      { initialEntries: [{ pathname: '/login', state: { from: '//evil.com' } }] }
    );

    fireEvent.change(await screen.findByLabelText(/Email Address/i), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'StrongPassword!2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText('Safe Dashboard')).toBeInTheDocument();
    });
  });

  it('validates password match on RegisterPage and submits valid registration', async () => {
    authService.getCurrentUser.mockRejectedValueOnce(new Error('401'));
    authService.registerUser.mockResolvedValueOnce({ id: 'u1', email: 'new@example.com' });

    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<div>Login Target</div>} />
      </Routes>,
      { initialEntries: ['/register'] }
    );

    fireEvent.change(await screen.findByLabelText(/Full Name/i), { target: { value: 'New User' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'StrongPassword!2026' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Mismatch!1' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();
    expect(authService.registerUser).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'StrongPassword!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByText('Login Target')).toBeInTheDocument();
    });
  });

  it('renders SharedWithMePage with Download button only for DOWNLOAD permission', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u2',
      name: 'Bob',
      email: 'bob@example.com',
      role: 'USER',
      isActive: true,
    });
    documentService.listSharedWithMe.mockResolvedValueOnce([
      {
        id: 'd1',
        title: 'View Only Memo',
        originalFilename: 'memo.pdf',
        mimeType: 'application/pdf',
        fileSize: 1024,
        permission: 'VIEW',
        sharedAt: '2026-12-06T12:00:00.000Z',
        owner: { name: 'Alice', email: 'alice@example.com' },
      },
      {
        id: 'd2',
        title: 'Downloadable Pack',
        originalFilename: 'pack.pdf',
        mimeType: 'application/pdf',
        fileSize: 2048,
        permission: 'DOWNLOAD',
        sharedAt: '2026-12-06T12:05:00.000Z',
        owner: { name: 'Alice', email: 'alice@example.com' },
      },
    ]);

    renderWithProviders(<SharedWithMePage />);

    await screen.findByText('View Only Memo');
    expect(screen.getByText('Downloadable Pack')).toBeInTheDocument();
    expect(screen.queryByLabelText('Download View Only Memo')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Download Downloadable Pack')).toBeInTheDocument();
  });

  it('renders AuditLogsPage entries and hides Verify Integrity button for ordinary USER', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'USER',
      isActive: true,
    });
    auditService.listAuditLogs.mockResolvedValueOnce({
      logs: [
        {
          id: 'log1',
          eventId: 'evt-12345678',
          sequenceNumber: 1,
          actor: { name: 'Alice', email: 'alice@example.com' },
          action: 'DOCUMENT_UPLOAD',
          document: { id: 'd1', title: 'Audit Target' },
          targetUser: null,
          outcome: 'SUCCESS',
          timestamp: '2026-12-06T12:00:00.000Z',
          previousHash: '0'.repeat(64),
          currentHash: 'a'.repeat(64),
          metadata: {},
        },
      ],
      pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
    });

    renderWithProviders(<AuditLogsPage />);

    await screen.findByText('DOCUMENT_UPLOAD');
    expect(screen.getByText('Audit Target')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Verify Integrity/i })).not.toBeInTheDocument();
  });

  it('rejects unsupported file type on UploadDocumentPage before API upload', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'USER',
      isActive: true,
    });

    const { container } = renderWithProviders(<UploadDocumentPage />);
    await screen.findByRole('heading', { name: /Upload Confidential Document/i });

    const fileInput = container.querySelector('input[type="file"]');
    const badFile = new File(['<script>alert(1)</script>'], 'evil.html', { type: 'text/html' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    expect(await screen.findByText(/Unsupported file type/i)).toBeInTheDocument();
    expect(documentService.uploadDocument).not.toHaveBeenCalled();
  });

  it('validates registration inputs on RegisterPage before calling register API', async () => {
    authService.getCurrentUser.mockRejectedValueOnce(new Error('401'));

    renderWithProviders(<RegisterPage />);
    await screen.findByRole('heading', { name: /Create your TrustVault account/i });

    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByText(/Full Name must be between 2 and 80 characters/i)).toBeInTheDocument();
    expect(authService.registerUser).not.toHaveBeenCalled();
  });

  it('renders profile link in Navbar and restricts Verify Chain link to ADMIN role', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'USER',
      isActive: true,
    });

    renderWithProviders(<Navbar />);
    const profileLink = await screen.findByRole('link', { name: /Open User Profile/i });
    expect(profileLink).toHaveAttribute('href', '/profile');
    expect(screen.queryByRole('link', { name: /Verify Chain/i })).not.toBeInTheDocument();
  });

  it('shows Upload New Version, Download, and Version History for EDIT user while hiding owner controls and Upload New Version for VIEW', async () => {
    authService.getCurrentUser.mockResolvedValue({
      id: 'u4',
      name: 'Ed Editor',
      email: 'ed@example.com',
      role: 'USER',
      isActive: true,
    });
    documentService.getDocumentDetails.mockResolvedValueOnce({
      document: {
        id: 'doc1',
        title: 'Product Roadmap',
        description: 'Versioned doc',
        originalFilename: 'roadmap-v2.pdf',
        mimeType: 'application/pdf',
        fileSize: 4096,
        currentVersion: 2,
        checksum: 'b'.repeat(64),
        createdAt: '2026-12-06T12:00:00.000Z',
        updatedAt: '2026-12-07T12:00:00.000Z',
      },
      access: {
        level: 'EDIT',
        canView: true,
        canDownload: true,
        canEdit: true,
        canManage: false,
        canDelete: false,
      },
      owner: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
    });
    documentService.listDocumentVersions.mockResolvedValueOnce({
      currentVersion: 2,
      versions: [
        {
          id: 'ver2',
          versionNumber: 2,
          originalFilename: 'roadmap-v2.pdf',
          mimeType: 'application/pdf',
          fileSize: 4096,
          createdAt: '2026-12-07T12:00:00.000Z',
          uploadedBy: { id: 'u4', name: 'Ed Editor', email: 'ed@example.com' },
        },
        {
          id: 'ver1',
          versionNumber: 1,
          originalFilename: 'roadmap-v1.pdf',
          mimeType: 'application/pdf',
          fileSize: 2048,
          createdAt: '2026-12-06T12:00:00.000Z',
          uploadedBy: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
        },
      ],
    });

    renderWithProviders(
      <Routes>
        <Route path="/documents/:id" element={<DocumentDetailsPage />} />
      </Routes>,
      { initialEntries: ['/documents/doc1'] }
    );

    await screen.findByRole('heading', { name: 'Product Roadmap' });
    expect(screen.getByRole('button', { name: /Upload New Version/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Share/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/i })).not.toBeInTheDocument();

    expect(await screen.findByText(/Document Version History/i)).toBeInTheDocument();
    expect(screen.getByText('roadmap-v1.pdf')).toBeInTheDocument();
    expect(screen.getByLabelText('Download version 1')).toBeInTheDocument();

    documentService.getDocumentDetails.mockResolvedValueOnce({
      document: {
        id: 'doc1',
        title: 'Product Roadmap',
        originalFilename: 'roadmap-v2.pdf',
        mimeType: 'application/pdf',
        fileSize: 4096,
        currentVersion: 2,
        checksum: 'b'.repeat(64),
        createdAt: '2026-12-06T12:00:00.000Z',
      },
      access: {
        level: 'VIEW',
        canView: true,
        canDownload: false,
        canEdit: false,
        canManage: false,
        canDelete: false,
      },
      owner: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
    });
    documentService.listDocumentVersions.mockResolvedValueOnce({ currentVersion: 2, versions: [] });

    renderWithProviders(
      <Routes>
        <Route path="/documents/:id" element={<DocumentDetailsPage />} />
      </Routes>,
      { initialEntries: ['/documents/doc1'] }
    );

    await waitFor(() => {
      expect(screen.getAllByRole('heading', { name: 'Product Roadmap' })).toHaveLength(2);
    });
    expect(screen.getAllByRole('button', { name: /Upload New Version/i })).toHaveLength(1);
  });

  it('enables Download on SharedWithMePage for EDIT grants and offers EDIT in ShareDocumentDialog', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ed Editor',
      email: 'ed@example.com',
      role: 'USER',
      isActive: true,
    });
    documentService.listSharedWithMe.mockResolvedValueOnce([
      {
        id: 'd-edit',
        title: 'Editable Spec',
        originalFilename: 'spec.pdf',
        mimeType: 'application/pdf',
        fileSize: 1024,
        currentVersion: 2,
        permission: 'EDIT',
        sharedAt: '2026-12-07T12:00:00.000Z',
        owner: { name: 'Alice', email: 'alice@example.com' },
      },
    ]);

    renderWithProviders(<SharedWithMePage />);
    await screen.findByText('Editable Spec');
    expect(screen.getByText('EDIT')).toBeInTheDocument();
    expect(screen.getByLabelText('Download Editable Spec')).toBeInTheDocument();

    documentService.shareDocument.mockResolvedValueOnce({
      id: 'perm1',
      permission: 'EDIT',
      sharedWithUser: { email: 'ed@example.com' },
    });

    renderWithProviders(
      <ShareDocumentDialog
        open
        documentId="doc1"
        documentTitle="Roadmap"
        onClose={vi.fn()}
        onShared={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Recipient Email/i), {
      target: { value: 'ed@example.com' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/Permission/i));
    fireEvent.click(await screen.findByRole('option', { name: /EDIT/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Share/i }));

    await waitFor(() => {
      expect(documentService.shareDocument).toHaveBeenCalledWith('doc1', {
        email: 'ed@example.com',
        permission: 'EDIT',
      });
    });
  });

  it('sends expectedVersion on UpdateDocumentDialog upload and handles 409 VERSION_CONFLICT without auto-retry', async () => {
    authService.getCurrentUser.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ed Editor',
      email: 'ed@example.com',
      role: 'USER',
      isActive: true,
    });
    const onRefreshDocument = vi.fn().mockResolvedValue(undefined);

    const { baseElement } = renderWithProviders(
      <UpdateDocumentDialog
        open
        documentId="doc1"
        documentTitle="Roadmap"
        currentVersion={2}
        onClose={vi.fn()}
        onUploaded={vi.fn()}
        onRefreshDocument={onRefreshDocument}
      />
    );

    const input = baseElement.querySelector('input[type="file"]');
    const badFile = new File(['<html></html>'], 'evil.html', { type: 'text/html' });
    fireEvent.change(input, { target: { files: [badFile] } });
    expect(await screen.findByText(/Unsupported file type/i)).toBeInTheDocument();
    expect(documentService.uploadDocumentVersion).not.toHaveBeenCalled();

    const validFile = new File(['%PDF-1.4\n'], 'roadmap-v3.pdf', { type: 'application/pdf' });
    documentService.uploadDocumentVersion.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: {
            code: 'VERSION_CONFLICT',
            message: 'Version conflict: document is currently at version 3. Refresh before uploading.',
          },
        },
      },
    });

    fireEvent.change(input, { target: { files: [validFile] } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload Version' }));

    expect(
      await screen.findByText(/Version conflict: document is currently at version 3/i)
    ).toBeInTheDocument();
    expect(documentService.uploadDocumentVersion).toHaveBeenCalledTimes(1);
    expect(documentService.uploadDocumentVersion).toHaveBeenCalledWith(
      'doc1',
      expect.objectContaining({ file: validFile, expectedVersion: 2 })
    );

    fireEvent.click(screen.getByRole('button', { name: /Refresh Document/i }));
    await waitFor(() => {
      expect(onRefreshDocument).toHaveBeenCalledTimes(1);
    });
  });
});
