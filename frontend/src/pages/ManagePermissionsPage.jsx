import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import {
  getDocumentDetails,
  listDocumentPermissions,
  revokeDocumentPermission,
  updateDocumentPermission,
} from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime } from '../utils/formatters';
import ShareDocumentDialog from '../components/documents/ShareDocumentDialog';
import RevokeConfirmDialog from '../components/documents/RevokeConfirmDialog';

export default function ManagePermissionsPage() {
  const { id } = useParams();

  const [document, setDocument] = useState(null);
  const [access, setAccess] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareInitialEmail, setShareInitialEmail] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [updatingId, setUpdatingId] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const details = await getDocumentDetails(id);
      setDocument(details.document);
      setAccess(details.access);
      if (!details.access?.canManage) {
        setError('Only the document owner can manage permissions for this document.');
        return;
      }
      const permData = await listDocumentPermissions(id);
      setPermissions(permData.permissions);
      setHistory(permData.history);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load permission settings.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handlePermissionChange(permissionId, newPermission) {
    setUpdatingId(permissionId);
    setError('');
    setNotice('');
    try {
      const updated = await updateDocumentPermission(id, permissionId, newPermission);
      setPermissions((prev) => prev.map((p) => (p.id === permissionId ? updated : p)));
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
      setNotice(`Access revoked immediately for ${revokeTarget.sharedWithUser?.email || 'user'}.`);
      setRevokeTarget(null);
      await loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to revoke access.'));
      setRevokeTarget(null);
    } finally {
      setRevoking(false);
    }
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 12 }}>
        <CircularProgress aria-label="Loading permissions" />
      </Box>
    );
  }

  if (!document || !access?.canManage) {
    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error || 'Access denied.'}
        </Alert>
        <Button component={RouterLink} to="/documents" startIcon={<ArrowBackIcon />}>
          Back to My Documents
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 5 } }}>
      <Stack spacing={3}>
        <Box>
          <Button
            component={RouterLink}
            to={`/documents/${id}`}
            startIcon={<ArrowBackIcon />}
            sx={{ mb: 1 }}
          >
            Back to Document Details
          </Button>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            spacing={2}
          >
            <Box>
              <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
                Manage Permissions: {document.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Grant, update, revoke, or re-share access. Changes are enforced immediately by the backend.
              </Typography>
            </Box>
            <Button
              variant="contained"
              color="secondary"
              startIcon={<ShareOutlinedIcon />}
              onClick={() => {
                setShareInitialEmail('');
                setShareOpen(true);
              }}
            >
              Share Document
            </Button>
          </Stack>
        </Box>

        {notice && <Alert severity="success">{notice}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}

        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>
              Active Authorized Recipients ({permissions.length})
            </Typography>
            {permissions.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No active shared recipients. Click &ldquo;Share Document&rdquo; to grant access.
              </Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>Recipient</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Email</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Permission</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Granted On</TableCell>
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

            <Divider sx={{ my: 3 }} />

            <Typography variant="h6" sx={{ mb: 1 }}>
              Revocation &amp; Permission History ({history.length})
            </Typography>
            {history.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No historical revocations recorded for this document.
              </Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>Recipient</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Permission</TableCell>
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
                            <Chip label="Revoked" size="small" variant="outlined" />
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
            )}
          </CardContent>
        </Card>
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
          await loadAll();
        }}
      />

      <RevokeConfirmDialog
        open={Boolean(revokeTarget)}
        recipientEmail={revokeTarget?.sharedWithUser?.email}
        revoking={revoking}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleConfirmRevoke}
      />
    </Container>
  );
}
