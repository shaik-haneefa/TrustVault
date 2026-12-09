import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  FormControl,
  Grid2 as Grid,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import {
  deleteDocument,
  downloadDocumentFile,
  getDocumentDetails,
  listDocumentPermissions,
  revokeDocumentPermission,
  updateDocumentPermission,
} from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime, formatFileSize, getMimeLabel } from '../utils/formatters';
import DeleteConfirmDialog from '../components/documents/DeleteConfirmDialog';
import RevokeConfirmDialog from '../components/documents/RevokeConfirmDialog';
import ShareDocumentDialog from '../components/documents/ShareDocumentDialog';

export default function DocumentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [document, setDocument] = useState(null);
  const [access, setAccess] = useState(null);
  const [owner, setOwner] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareInitialEmail, setShareInitialEmail] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingId, setUpdatingId] = useState('');

  const loadPermissions = useCallback(async () => {
    try {
      const data = await listDocumentPermissions(id);
      setPermissions(data.permissions);
      setHistory(data.history);
    } catch {
      setPermissions([]);
      setHistory([]);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await getDocumentDetails(id);
        if (cancelled) return;
        setDocument(data.document);
        setAccess(data.access);
        setOwner(data.owner);
        if (data.access?.canManage) {
          const permData = await listDocumentPermissions(id);
          if (!cancelled) {
            setPermissions(permData.permissions);
            setHistory(permData.history);
          }
        }
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Failed to load document details.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleDownload() {
    setError('');
    try {
      await downloadDocumentFile(id, document.originalFilename);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Download denied or failed.'));
    }
  }

  async function handlePermissionChange(permissionId, newPermission) {
    setUpdatingId(permissionId);
    setError('');
    setNotice('');
    try {
      const updated = await updateDocumentPermission(id, permissionId, newPermission);
      setPermissions((prev) => prev.map((item) => (item.id === permissionId ? updated : item)));
      setNotice(
        `Updated permission for ${updated.sharedWithUser?.email || 'recipient'} to ${updated.permission}.`
      );
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update permission.'));
    } finally {
      setUpdatingId('');
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    setError('');
    setNotice('');
    try {
      await revokeDocumentPermission(id, revokeTarget.id);
      setNotice(
        `Access revoked immediately for ${revokeTarget.sharedWithUser?.email || 'recipient'}.`
      );
      setRevokeTarget(null);
      await loadPermissions();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to revoke permission.'));
      setRevokeTarget(null);
    } finally {
      setRevoking(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setError('');
    try {
      await deleteDocument(id);
      navigate('/documents', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete document.'));
      setConfirmOpen(false);
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 12 }}>
        <CircularProgress aria-label="Loading document details" />
      </Box>
    );
  }

  if (!document) {
    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error || 'Document not found or access denied.'}
        </Alert>
        <Button component={RouterLink} to="/documents" startIcon={<ArrowBackIcon />}>
          Back to My Documents
        </Button>
      </Container>
    );
  }

  const isOwner = Boolean(access?.canManage);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={3}>
        <Box>
          <Button
            component={RouterLink}
            to={isOwner ? '/documents' : '/shared-with-me'}
            startIcon={<ArrowBackIcon />}
            sx={{ mb: 1.5 }}
          >
            {isOwner ? 'Back to My Documents' : 'Back to Shared With Me'}
          </Button>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', md: 'center' }}
            spacing={2}
          >
            <Box>
              <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
                {document.title}
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Chip label={getMimeLabel(document.mimeType)} size="small" color="primary" variant="outlined" />
                <Chip
                  label={isOwner ? 'Owner Access' : `Shared (${access?.level || 'VIEW'})`}
                  size="small"
                  color={isOwner || access?.level === 'DOWNLOAD' ? 'success' : 'info'}
                  variant="outlined"
                />
              </Stack>
            </Box>

            <Stack direction="row" spacing={1.25} flexWrap="wrap">
              <Button
                component={RouterLink}
                to={`/documents/${document.id}/view`}
                variant="contained"
                color="secondary"
                startIcon={<VisibilityOutlinedIcon />}
              >
                Preview
              </Button>
              {access?.canDownload && (
                <Button
                  variant="outlined"
                  color="success"
                  startIcon={<DownloadOutlinedIcon />}
                  onClick={handleDownload}
                >
                  Download
                </Button>
              )}
              {isOwner && (
                <>
                  <Button
                    variant="outlined"
                    color="primary"
                    startIcon={<ShareOutlinedIcon />}
                    onClick={() => {
                      setShareInitialEmail('');
                      setShareOpen(true);
                    }}
                  >
                    Share
                  </Button>
                  <Button
                    component={RouterLink}
                    to={`/documents/${document.id}/permissions`}
                    variant="outlined"
                    color="primary"
                  >
                    Manage Permissions
                  </Button>
                  <Button
                    component={RouterLink}
                    to={`/audit-logs?documentId=${document.id}`}
                    variant="outlined"
                    color="inherit"
                  >
                    Audit Trail
                  </Button>
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteOutlineIcon />}
                    onClick={() => setConfirmOpen(true)}
                  >
                    Delete
                  </Button>
                </>
              )}
            </Stack>
          </Stack>
        </Box>

        {notice && <Alert severity="success">{notice}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}

        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Description
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              {document.description || 'No description provided.'}
            </Typography>

            <Divider sx={{ my: 2.5 }} />

            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Original Filename
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {document.originalFilename}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Owner
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {owner ? `${owner.name} (${owner.email})` : 'Document Owner'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  MIME Type
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {document.mimeType}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  File Size
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {formatFileSize(document.fileSize)}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Uploaded At
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {formatDateTime(document.createdAt)}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" color="text.secondary">
                  SHA-256 Checksum
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}
                >
                  {document.checksum}
                </Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {isOwner && (
          <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
            <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1.5}
                sx={{ mb: 2 }}
              >
                <Box>
                  <Typography variant="h6">Shared Users &amp; Permissions</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Manage VIEW and DOWNLOAD permissions for authorized recipients.
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ShareOutlinedIcon />}
                  onClick={() => {
                    setShareInitialEmail('');
                    setShareOpen(true);
                  }}
                >
                  Add Recipient
                </Button>
              </Stack>

              {permissions.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mb: history.length > 0 ? 3 : 0 }}>
                  No active shared recipients right now.
                </Typography>
              ) : (
                <TableContainer component={Paper} variant="outlined" sx={{ mb: history.length > 0 ? 3 : 0 }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 600 }}>Recipient</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Email</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Permission</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Shared On</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          Actions
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {permissions.map((perm) => (
                        <TableRow key={perm.id}>
                          <TableCell>{perm.sharedWithUser?.name || 'User'}</TableCell>
                          <TableCell>{perm.sharedWithUser?.email || '—'}</TableCell>
                          <TableCell>
                            <FormControl size="small" sx={{ minWidth: 130 }}>
                              <Select
                                value={perm.permission}
                                disabled={updatingId === perm.id}
                                onChange={(e) => handlePermissionChange(perm.id, e.target.value)}
                                aria-label={`Permission for ${perm.sharedWithUser?.email}`}
                              >
                                <MenuItem value="VIEW">VIEW</MenuItem>
                                <MenuItem value="DOWNLOAD">DOWNLOAD</MenuItem>
                              </Select>
                            </FormControl>
                          </TableCell>
                          <TableCell>
                            <Chip label="Active" size="small" color="success" variant="outlined" />
                          </TableCell>
                          <TableCell>{formatDateTime(perm.createdAt)}</TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              color="error"
                              variant="outlined"
                              onClick={() => setRevokeTarget(perm)}
                            >
                              Revoke Access
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}

              {history.length > 0 && (
                <Box>
                  <Divider sx={{ my: 2.5 }} />
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5 }}>
                    Permission History (Revoked)
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    Historical sharing grants remain preserved after revocation.
                  </Typography>
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 600 }}>Recipient</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Granted Permission</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Revoked At</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600 }}>
                            Action
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {history.map((item) => {
                          const hasActiveNow = permissions.some(
                            (p) => p.sharedWithUser?.id === item.sharedWithUser?.id
                          );
                          return (
                            <TableRow key={item.id}>
                              <TableCell>
                                <Typography variant="body2">{item.sharedWithUser?.name || 'User'}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {item.sharedWithUser?.email || '—'}
                                </Typography>
                              </TableCell>
                              <TableCell>
                                <Chip label={item.permission} size="small" variant="outlined" />
                              </TableCell>
                              <TableCell>
                                <Chip label="Revoked" size="small" color="default" variant="outlined" />
                              </TableCell>
                              <TableCell>{formatDateTime(item.revokedAt)}</TableCell>
                              <TableCell align="right">
                                {!hasActiveNow && item.sharedWithUser?.email && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    color="secondary"
                                    onClick={() => {
                                      setShareInitialEmail(item.sharedWithUser.email);
                                      setShareOpen(true);
                                    }}
                                  >
                                    Re-share
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}
            </CardContent>
          </Card>
        )}
      </Stack>

      <ShareDocumentDialog
        open={shareOpen}
        documentId={id}
        documentTitle={document.title}
        initialEmail={shareInitialEmail}
        onClose={() => {
          setShareOpen(false);
          setShareInitialEmail('');
        }}
        onShared={async (created) => {
          setNotice(
            `Shared with ${created.sharedWithUser?.email || 'recipient'} (${created.permission}).`
          );
          await loadPermissions();
        }}
      />

      <RevokeConfirmDialog
        open={Boolean(revokeTarget)}
        recipientEmail={revokeTarget?.sharedWithUser?.email}
        revoking={revoking}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleConfirmRevoke}
      />

      <DeleteConfirmDialog
        open={confirmOpen}
        documentTitle={document.title}
        deleting={deleting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
      />
    </Container>
  );
}
