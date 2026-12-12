import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  FormControl,
  Grid2 as Grid,
  MenuItem,
  Paper,
  Select,
  Skeleton,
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
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import {
  getDocumentDetails,
  listDocumentPermissions,
  revokeDocumentPermission,
  updateDocumentPermission,
} from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime } from '../utils/formatters';
import {
  BRAND_TOKENS,
  getPermissionBadgeSx,
  getStatusBadgeSx,
} from '../utils/badgeStyles';
import ShareDocumentDialog from '../components/documents/ShareDocumentDialog';
import RevokeConfirmDialog from '../components/documents/RevokeConfirmDialog';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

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
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
        <Stack spacing={3} aria-label="Loading permissions">
          <Skeleton variant="rounded" width={180} height={32} />
          <Skeleton variant="rounded" height={124} sx={{ borderRadius: 3 }} />
          <Skeleton variant="rounded" height={260} sx={{ borderRadius: 3 }} />
        </Stack>
      </Container>
    );
  }

  if (!document || !access?.canManage) {
    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error || 'Access denied.'}
        </Alert>
        <Button component={RouterLink} to="/documents" variant="outlined" startIcon={<ArrowBackIcon />}>
          Back to My Documents
        </Button>
      </Container>
    );
  }

  const activeBadgeSx = getStatusBadgeSx('Active');
  const revokedBadgeSx = getStatusBadgeSx('Revoked');

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={3}>
        <Box>
          <Button
            component={RouterLink}
            to={`/documents/${id}`}
            startIcon={<ArrowBackIcon />}
            size="small"
            sx={{ color: BRAND_TOKENS.mutedText, mb: 1.5 }}
          >
            Back to Document Details
          </Button>

          <Card
            elevation={0}
            sx={{
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: BRAND_TOKENS.softWhite,
              boxShadow: '0 6px 20px rgba(36, 21, 47, 0.04)',
            }}
          >
            <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', md: 'center' }}
                spacing={2.5}
              >
                <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 50,
                      height: 50,
                      borderRadius: 2.5,
                      bgcolor: BRAND_TOKENS.aubergine,
                      color: BRAND_TOKENS.champagneLime,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <ManageAccountsOutlinedIcon />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      variant="h4"
                      component="h1"
                      sx={{
                        fontWeight: 700,
                        color: BRAND_TOKENS.aubergine,
                        wordBreak: 'break-word',
                      }}
                    >
                      Manage Permissions: {document.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.25 }}>
                      Grant, update, revoke, or re-share access. Changes are enforced immediately by
                      the backend.
                    </Typography>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Chip
                        icon={<VerifiedUserOutlinedIcon sx={{ fontSize: 15, color: 'inherit !important' }} />}
                        label="Owner Only"
                        size="small"
                        sx={getPermissionBadgeSx('OWNER')}
                      />
                      <Chip
                        icon={<LockOutlinedIcon sx={{ fontSize: 14, color: 'inherit !important' }} />}
                        label="Immediate Revocation Enforced"
                        size="small"
                        sx={{
                          bgcolor: BRAND_TOKENS.orchidSoft,
                          color: BRAND_TOKENS.aubergine,
                          border: `1px solid ${BRAND_TOKENS.border}`,
                          fontWeight: 600,
                        }}
                      />
                    </Stack>
                  </Box>
                </Stack>

                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<ShareOutlinedIcon />}
                  onClick={() => {
                    setShareInitialEmail('');
                    setShareOpen(true);
                  }}
                  sx={{ flexShrink: 0 }}
                >
                  Share Document
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Box>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Paper
              elevation={0}
              sx={{
                p: 2.5,
                border: `1px solid ${BRAND_TOKENS.border}`,
                borderRadius: 3,
                bgcolor: BRAND_TOKENS.softWhite,
                height: '100%',
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.mutedText, letterSpacing: '0.04em' }}
                  >
                    ACTIVE RECIPIENTS
                  </Typography>
                  <Typography
                    variant="h4"
                    className="tabular-nums"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, mt: 0.35 }}
                  >
                    {permissions.length}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    width: 42,
                    height: 42,
                    borderRadius: 2.25,
                    bgcolor: '#F3E8FF',
                    color: BRAND_TOKENS.orchidDark,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <PeopleOutlineIcon fontSize="small" />
                </Box>
              </Stack>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Paper
              elevation={0}
              sx={{
                p: 2.5,
                border: `1px solid ${BRAND_TOKENS.border}`,
                borderRadius: 3,
                bgcolor: BRAND_TOKENS.softWhite,
                height: '100%',
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.mutedText, letterSpacing: '0.04em' }}
                  >
                    REVOKED HISTORY RECORDS
                  </Typography>
                  <Typography
                    variant="h4"
                    className="tabular-nums"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, mt: 0.35 }}
                  >
                    {history.length}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    width: 42,
                    height: 42,
                    borderRadius: 2.25,
                    bgcolor: BRAND_TOKENS.orchidSoft,
                    color: BRAND_TOKENS.slateText,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <HistoryOutlinedIcon fontSize="small" />
                </Box>
              </Stack>
            </Paper>
          </Grid>
        </Grid>

        {notice && <Alert severity="success">{notice}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}

        <Card
          elevation={0}
          sx={{
            border: `1px solid ${BRAND_TOKENS.border}`,
            borderRadius: 3,
            bgcolor: BRAND_TOKENS.softWhite,
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={1.5}
              sx={{ mb: 2.5 }}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}>
                  Active Authorized Recipients ({permissions.length})
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  VIEW previews only; DOWNLOAD adds downloads; EDIT adds version uploads (cannot share or delete).
                </Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <Chip label="VIEW" size="small" sx={getPermissionBadgeSx('VIEW')} />
                <Chip label="DOWNLOAD" size="small" sx={getPermissionBadgeSx('DOWNLOAD')} />
                <Chip label="EDIT" size="small" sx={getPermissionBadgeSx('EDIT')} />
              </Stack>
            </Stack>

            {permissions.length === 0 ? (
              <Paper
                elevation={0}
                sx={{
                  p: 4,
                  textAlign: 'center',
                  bgcolor: BRAND_TOKENS.ivoryTinted,
                  border: '1px dashed #D2C4DC',
                  borderRadius: 2.5,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  No active shared recipients. Click &ldquo;Share Document&rdquo; to grant access.
                </Typography>
              </Paper>
            ) : (
              <TableContainer
                component={Paper}
                elevation={0}
                sx={{
                  border: `1px solid ${BRAND_TOKENS.border}`,
                  borderRadius: 2.5,
                  overflowX: 'auto',
                }}
              >
                <Table size="small" sx={{ minWidth: 680 }}>
                  <TableHead sx={{ bgcolor: BRAND_TOKENS.orchidSoft }}>
                    <TableRow>
                      <TableCell>Recipient</TableCell>
                      <TableCell>Email</TableCell>
                      <TableCell>Permission</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Granted On</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {permissions.map((perm) => (
                      <TableRow
                        key={perm.id}
                        hover
                        sx={{
                          '&:hover': { bgcolor: BRAND_TOKENS.ivoryTinted },
                          '&:last-child td': { borderBottom: 0 },
                        }}
                      >
                        <TableCell>
                          <Stack direction="row" spacing={1.25} alignItems="center">
                            <Avatar
                              sx={{
                                width: 30,
                                height: 30,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                bgcolor: BRAND_TOKENS.aubergine,
                                color: BRAND_TOKENS.champagneLime,
                              }}
                            >
                              {getInitials(perm.sharedWithUser?.name, perm.sharedWithUser?.email)}
                            </Avatar>
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              sx={{ color: BRAND_TOKENS.aubergine }}
                            >
                              {perm.sharedWithUser?.name || 'User'}
                            </Typography>
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ color: BRAND_TOKENS.mutedText }}>
                          {perm.sharedWithUser?.email || '—'}
                        </TableCell>
                        <TableCell>
                          <FormControl size="small" sx={{ minWidth: 140 }}>
                            <Select
                              value={perm.permission}
                              disabled={updatingId === perm.id}
                              onChange={(e) => handlePermissionChange(perm.id, e.target.value)}
                              aria-label={`Permission for ${perm.sharedWithUser?.email}`}
                            >
                              <MenuItem value="VIEW">VIEW</MenuItem>
                              <MenuItem value="DOWNLOAD">DOWNLOAD</MenuItem>
                              <MenuItem value="EDIT">EDIT</MenuItem>
                            </Select>
                          </FormControl>
                        </TableCell>
                        <TableCell>
                          <Chip label="Active" size="small" sx={activeBadgeSx} />
                        </TableCell>
                        <TableCell className="tabular-nums" sx={{ color: BRAND_TOKENS.mutedText }}>
                          {formatDateTime(perm.createdAt)}
                        </TableCell>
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
          </CardContent>
        </Card>

        <Card
          elevation={0}
          sx={{
            border: `1px solid ${BRAND_TOKENS.border}`,
            borderRadius: 3,
            bgcolor: BRAND_TOKENS.softWhite,
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Box sx={{ mb: 2.5 }}>
              <Typography variant="h6" sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}>
                Revocation &amp; Permission History ({history.length})
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Revoked permission records are retained permanently for security auditing and safe
                re-sharing.
              </Typography>
            </Box>

            {history.length === 0 ? (
              <Paper
                elevation={0}
                sx={{
                  p: 4,
                  textAlign: 'center',
                  bgcolor: BRAND_TOKENS.ivoryTinted,
                  border: '1px dashed #D2C4DC',
                  borderRadius: 2.5,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  No historical revocations recorded for this document.
                </Typography>
              </Paper>
            ) : (
              <TableContainer
                component={Paper}
                elevation={0}
                sx={{
                  border: `1px solid ${BRAND_TOKENS.border}`,
                  borderRadius: 2.5,
                  overflowX: 'auto',
                }}
              >
                <Table size="small" sx={{ minWidth: 620 }}>
                  <TableHead sx={{ bgcolor: BRAND_TOKENS.orchidSoft }}>
                    <TableRow>
                      <TableCell>Recipient</TableCell>
                      <TableCell>Permission</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Revoked At</TableCell>
                      <TableCell align="right">Action</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {history.map((item) => {
                      const hasActiveNow = permissions.some(
                        (p) => p.sharedWithUser?.id === item.sharedWithUser?.id
                      );
                      return (
                        <TableRow
                          key={item.id}
                          hover
                          sx={{
                            '&:hover': { bgcolor: BRAND_TOKENS.ivoryTinted },
                            '&:last-child td': { borderBottom: 0 },
                          }}
                        >
                          <TableCell>
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              sx={{ color: BRAND_TOKENS.aubergine }}
                            >
                              {item.sharedWithUser?.name || 'User'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {item.sharedWithUser?.email || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={item.permission}
                              size="small"
                              sx={getPermissionBadgeSx(item.permission)}
                            />
                          </TableCell>
                          <TableCell>
                            <Chip label="Revoked" size="small" sx={revokedBadgeSx} />
                          </TableCell>
                          <TableCell className="tabular-nums" sx={{ color: BRAND_TOKENS.mutedText }}>
                            {formatDateTime(item.revokedAt)}
                          </TableCell>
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
