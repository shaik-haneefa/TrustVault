import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  FormControl,
  Grid2 as Grid,
  IconButton,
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
  Tooltip,
  Typography,
} from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import {
  deleteDocument,
  downloadDocumentFile,
  getDocumentDetails,
  listDocumentPermissions,
  listDocumentVersions,
  revokeDocumentPermission,
  updateDocumentPermission,
} from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime, formatFileSize, getMimeLabel } from '../utils/formatters';
import {
  BRAND_TOKENS,
  getFileTypePalette,
  getPermissionBadgeSx,
  getStatusBadgeSx,
} from '../utils/badgeStyles';
import DeleteConfirmDialog from '../components/documents/DeleteConfirmDialog';
import RevokeConfirmDialog from '../components/documents/RevokeConfirmDialog';
import ShareDocumentDialog from '../components/documents/ShareDocumentDialog';
import UpdateDocumentDialog from '../components/documents/UpdateDocumentDialog';

function getFileIcon(mimeType) {
  if (mimeType === 'application/pdf') {
    return <PictureAsPdfOutlinedIcon sx={{ fontSize: 22 }} />;
  }
  if (mimeType?.startsWith('image/')) {
    return <ImageOutlinedIcon sx={{ fontSize: 22 }} />;
  }
  if (mimeType === 'text/plain') {
    return <ArticleOutlinedIcon sx={{ fontSize: 22 }} />;
  }
  return <DescriptionOutlinedIcon sx={{ fontSize: 22 }} />;
}

export default function DocumentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [document, setDocument] = useState(null);
  const [access, setAccess] = useState(null);
  const [owner, setOwner] = useState(null);
  const [versions, setVersions] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [permissions, setPermissions] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [shareInitialEmail, setShareInitialEmail] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingId, setUpdatingId] = useState('');

  const loadPermissions = useCallback(async () => {
    try {
      const data = await listDocumentPermissions(id);
      setPermissions(data?.permissions || []);
      setHistory(data?.history || []);
    } catch {
      setPermissions([]);
      setHistory([]);
    }
  }, [id]);

  const loadVersions = useCallback(async () => {
    setVersionsLoading(true);
    try {
      const versionData = await listDocumentVersions(id);
      setVersions(versionData?.versions || []);
    } catch {
      setVersions([]);
    } finally {
      setVersionsLoading(false);
    }
  }, [id]);

  const refreshDocumentData = useCallback(async () => {
    setError('');
    try {
      const data = await getDocumentDetails(id);
      setDocument(data.document);
      setAccess(data.access);
      setOwner(data.owner);
      await loadVersions();
      if (data.access?.canManage) {
        await loadPermissions();
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to refresh document details.'));
    }
  }, [id, loadPermissions, loadVersions]);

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

        const [versionResult, permResult] = await Promise.all([
          listDocumentVersions(id).catch(() => null),
          data.access?.canManage ? listDocumentPermissions(id).catch(() => null) : Promise.resolve(null),
        ]);

        if (!cancelled) {
          setVersions(versionResult?.versions || []);
          if (permResult) {
            setPermissions(permResult.permissions || []);
            setHistory(permResult.history || []);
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

  async function handleDownload(versionNumber = null, customFilename = null) {
    setError('');
    try {
      await downloadDocumentFile(
        id,
        customFilename || document.originalFilename,
        versionNumber
      );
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
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
        <Stack spacing={3} aria-label="Loading document details">
          <Skeleton variant="rounded" width={170} height={34} />
          <Skeleton variant="rounded" height={124} sx={{ borderRadius: 3 }} />
          <Skeleton variant="rounded" height={280} sx={{ borderRadius: 3 }} />
        </Stack>
      </Container>
    );
  }

  if (!document) {
    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error || 'Document not found or access denied.'}
        </Alert>
        <Button component={RouterLink} to="/documents" variant="outlined" startIcon={<ArrowBackIcon />}>
          Back to My Documents
        </Button>
      </Container>
    );
  }

  const isOwner = Boolean(access?.canManage);
  const canEdit = Boolean(access?.canEdit);
  const currentVersion = document.currentVersion || 1;
  const filePalette = getFileTypePalette(document.mimeType);
  const accessBadge = getPermissionBadgeSx(isOwner ? 'OWNER' : access?.level || 'VIEW');
  const activeBadgeSx = getStatusBadgeSx('Active');
  const revokedBadgeSx = getStatusBadgeSx('Revoked');

  const metadataFields = [
    { label: 'Original Filename', value: document.originalFilename, wrap: true },
    {
      label: 'Owner',
      value: owner ? `${owner.name} (${owner.email})` : 'Document Owner',
    },
    { label: 'MIME Type', value: document.mimeType },
    { label: 'File Size', value: formatFileSize(document.fileSize), tabular: true },
    { label: 'Active Version', value: `Version ${currentVersion}`, tabular: true },
    {
      label: 'Last Updated',
      value: formatDateTime(document.updatedAt || document.createdAt),
      tabular: true,
    },
  ];

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={3}>
        <Box>
          <Button
            component={RouterLink}
            to={isOwner ? '/documents' : '/shared-with-me'}
            startIcon={<ArrowBackIcon />}
            size="small"
            sx={{ color: BRAND_TOKENS.mutedText, mb: 1.5 }}
          >
            {isOwner ? 'Back to My Documents' : 'Back to Shared With Me'}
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
                direction={{ xs: 'column', lg: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', lg: 'center' }}
                spacing={2.5}
              >
                <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 50,
                      height: 50,
                      borderRadius: 2.5,
                      bgcolor: filePalette.bg,
                      color: filePalette.color,
                      border: `1px solid ${BRAND_TOKENS.border}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getFileIcon(document.mimeType)}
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
                      {document.title}
                    </Typography>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.1 }}>
                      <Chip
                        label={getMimeLabel(document.mimeType)}
                        size="small"
                        sx={{
                          bgcolor: BRAND_TOKENS.orchidSoft,
                          color: BRAND_TOKENS.aubergine,
                          border: `1px solid ${BRAND_TOKENS.border}`,
                          fontWeight: 600,
                        }}
                      />
                      <Chip
                        icon={<LayersOutlinedIcon sx={{ fontSize: 15, color: 'inherit !important' }} />}
                        label={`v${currentVersion}`}
                        size="small"
                        className="tabular-nums"
                        sx={{
                          fontFamily: '"JetBrains Mono", monospace',
                          fontWeight: 700,
                          bgcolor: '#F3E8FF',
                          color: BRAND_TOKENS.orchidDark,
                          border: '1px solid #D8B4FE',
                        }}
                      />
                      <Chip
                        icon={<VerifiedUserOutlinedIcon sx={{ fontSize: 15, color: 'inherit !important' }} />}
                        label={isOwner ? 'Owner Access' : `Shared (${access?.level || 'VIEW'})`}
                        size="small"
                        sx={accessBadge}
                      />
                      <Chip
                        label={formatFileSize(document.fileSize)}
                        size="small"
                        variant="outlined"
                        className="tabular-nums"
                        sx={{
                          borderColor: BRAND_TOKENS.border,
                          color: BRAND_TOKENS.mutedText,
                          fontWeight: 600,
                        }}
                      />
                    </Stack>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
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
                      onClick={() => handleDownload()}
                    >
                      Download
                    </Button>
                  )}
                  {canEdit && (
                    <Button
                      variant="outlined"
                      color="secondary"
                      startIcon={<CloudUploadOutlinedIcon />}
                      onClick={() => setUpdateOpen(true)}
                    >
                      Upload New Version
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
                        startIcon={<ManageAccountsOutlinedIcon />}
                      >
                        Manage Permissions
                      </Button>
                      <Button
                        component={RouterLink}
                        to={`/audit-logs?documentId=${document.id}`}
                        variant="outlined"
                        color="inherit"
                        startIcon={<HistoryOutlinedIcon />}
                        sx={{
                          borderColor: BRAND_TOKENS.border,
                          color: BRAND_TOKENS.slateText,
                          '&:hover': {
                            borderColor: '#C4B5D0',
                            bgcolor: BRAND_TOKENS.ivoryTinted,
                          },
                        }}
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
            </CardContent>
          </Card>
        </Box>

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
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Typography variant="h6" sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, mb: 0.75 }}>
              Document Overview
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3, lineHeight: 1.65 }}>
              {document.description || 'No description provided.'}
            </Typography>

            <Divider sx={{ my: 2.5 }} />

            <Grid container spacing={2}>
              {metadataFields.map((field) => (
                <Grid key={field.label} size={{ xs: 12, sm: 6, md: 4 }}>
                  <Box
                    sx={{
                      p: 1.75,
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.ivoryTinted,
                      border: `1px solid ${BRAND_TOKENS.border}`,
                      height: '100%',
                    }}
                  >
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 600, color: BRAND_TOKENS.mutedText }}
                    >
                      {field.label}
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      className={field.tabular ? 'tabular-nums' : undefined}
                      sx={{
                        color: BRAND_TOKENS.aubergine,
                        mt: 0.35,
                        wordBreak: field.wrap ? 'break-word' : undefined,
                      }}
                    >
                      {field.value}
                    </Typography>
                  </Box>
                </Grid>
              ))}
              <Grid size={{ xs: 12 }}>
                <Box
                  sx={{
                    p: 1.75,
                    borderRadius: 2,
                    bgcolor: BRAND_TOKENS.ivoryTinted,
                    border: `1px solid ${BRAND_TOKENS.border}`,
                  }}
                >
                  <Typography variant="caption" sx={{ fontWeight: 600, color: BRAND_TOKENS.mutedText }}>
                    SHA-256 Checksum
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      fontFamily: '"JetBrains Mono", monospace',
                      wordBreak: 'break-all',
                      color: BRAND_TOKENS.aubergine,
                      mt: 0.5,
                      fontSize: '0.825rem',
                    }}
                  >
                    {document.checksum}
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Document Version History */}
        {(versionsLoading || versions.length > 0) && (
          <Card
            elevation={0}
            sx={{
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: BRAND_TOKENS.softWhite,
            }}
          >
            <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1.5}
                sx={{ mb: 2.5 }}
              >
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="h6" sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}>
                      Document Version History
                    </Typography>
                    <Chip
                      label={`${versions.length} ${versions.length === 1 ? 'version' : 'versions'}`}
                      size="small"
                      className="tabular-nums"
                      sx={{
                        bgcolor: BRAND_TOKENS.orchidSoft,
                        color: BRAND_TOKENS.aubergine,
                        border: `1px solid ${BRAND_TOKENS.border}`,
                        fontWeight: 600,
                      }}
                    />
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                    Previous versions remain preserved in private storage with uploader attribution.
                  </Typography>
                </Box>
              </Stack>

              {versionsLoading ? (
                <Stack spacing={1.5} aria-label="Loading document versions">
                  <Skeleton variant="rounded" height={44} />
                  <Skeleton variant="rounded" height={44} />
                </Stack>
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
                  <Table size="small" sx={{ minWidth: 740 }}>
                    <TableHead sx={{ bgcolor: BRAND_TOKENS.orchidSoft }}>
                      <TableRow>
                        <TableCell>Version</TableCell>
                        <TableCell>File Name</TableCell>
                        <TableCell>Type / Size</TableCell>
                        <TableCell>Uploaded By</TableCell>
                        <TableCell>Uploaded At</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {versions.map((ver) => {
                        const isCurrent = ver.versionNumber === currentVersion;
                        return (
                          <TableRow
                            key={ver.id || ver.versionNumber}
                            hover
                            sx={{
                              '&:hover': { bgcolor: BRAND_TOKENS.ivoryTinted },
                              '&:last-child td': { borderBottom: 0 },
                            }}
                          >
                            <TableCell>
                              <Stack direction="row" spacing={0.75} alignItems="center">
                                <Chip
                                  label={`v${ver.versionNumber}`}
                                  size="small"
                                  className="tabular-nums"
                                  sx={{
                                    fontFamily: '"JetBrains Mono", monospace',
                                    fontWeight: 700,
                                    bgcolor: isCurrent ? '#F3E8FF' : BRAND_TOKENS.orchidSoft,
                                    color: isCurrent
                                      ? BRAND_TOKENS.orchidDark
                                      : BRAND_TOKENS.slateText,
                                    border: '1px solid',
                                    borderColor: isCurrent ? '#D8B4FE' : BRAND_TOKENS.border,
                                  }}
                                />
                                {isCurrent && (
                                  <Chip label="Current" size="small" sx={activeBadgeSx} />
                                )}
                              </Stack>
                            </TableCell>
                            <TableCell
                              sx={{
                                fontWeight: 500,
                                color: BRAND_TOKENS.aubergine,
                                wordBreak: 'break-word',
                              }}
                            >
                              {ver.originalFilename}
                            </TableCell>
                            <TableCell>
                              <Stack direction="row" spacing={1} alignItems="center">
                                <Chip
                                  label={getMimeLabel(ver.mimeType)}
                                  size="small"
                                  variant="outlined"
                                  sx={{ borderColor: BRAND_TOKENS.border, fontWeight: 600 }}
                                />
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  className="tabular-nums"
                                >
                                  {formatFileSize(ver.fileSize)}
                                </Typography>
                              </Stack>
                            </TableCell>
                            <TableCell>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{ color: BRAND_TOKENS.aubergine }}
                              >
                                {ver.uploadedBy?.name || 'User'}
                              </Typography>
                              {ver.uploadedBy?.email && (
                                <Typography variant="caption" color="text.secondary">
                                  {ver.uploadedBy.email}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell className="tabular-nums" sx={{ color: BRAND_TOKENS.mutedText }}>
                              {formatDateTime(ver.createdAt)}
                            </TableCell>
                            <TableCell align="right">
                              <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                                <Tooltip title={`View version v${ver.versionNumber}`}>
                                  <IconButton
                                    component={RouterLink}
                                    to={`/documents/${document.id}/view?version=${ver.versionNumber}`}
                                    size="small"
                                    color="secondary"
                                    aria-label={`View version ${ver.versionNumber}`}
                                    sx={{ '&:hover': { bgcolor: BRAND_TOKENS.orchidSoft } }}
                                  >
                                    <VisibilityOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                {access?.canDownload && (
                                  <Tooltip title={`Download version v${ver.versionNumber}`}>
                                    <IconButton
                                      size="small"
                                      color="success"
                                      onClick={() =>
                                        handleDownload(ver.versionNumber, ver.originalFilename)
                                      }
                                      aria-label={`Download version ${ver.versionNumber}`}
                                      sx={{ '&:hover': { bgcolor: '#ECFDF5' } }}
                                    >
                                      <DownloadOutlinedIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                              </Stack>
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
        )}

        {isOwner && (
          <Card
            elevation={0}
            sx={{
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: BRAND_TOKENS.softWhite,
            }}
          >
            <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1.5}
                sx={{ mb: 2.5 }}
              >
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}>
                    Shared Users &amp; Permissions
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Manage VIEW, DOWNLOAD, and EDIT permissions for authorized recipients.
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="contained"
                  color="secondary"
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
                <Paper
                  elevation={0}
                  sx={{
                    p: 3,
                    textAlign: 'center',
                    bgcolor: BRAND_TOKENS.ivoryTinted,
                    border: '1px dashed #D2C4DC',
                    borderRadius: 2.5,
                    mb: history.length > 0 ? 3 : 0,
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    No active shared recipients right now.
                  </Typography>
                </Paper>
              ) : (
                <TableContainer
                  component={Paper}
                  elevation={0}
                  sx={{
                    border: `1px solid ${BRAND_TOKENS.border}`,
                    borderRadius: 2.5,
                    mb: history.length > 0 ? 3 : 0,
                    overflowX: 'auto',
                  }}
                >
                  <Table size="small" sx={{ minWidth: 640 }}>
                    <TableHead sx={{ bgcolor: BRAND_TOKENS.orchidSoft }}>
                      <TableRow>
                        <TableCell>Recipient</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>Permission</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Shared On</TableCell>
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
                          <TableCell sx={{ fontWeight: 600, color: BRAND_TOKENS.aubergine }}>
                            {perm.sharedWithUser?.name || 'User'}
                          </TableCell>
                          <TableCell sx={{ color: BRAND_TOKENS.mutedText }}>
                            {perm.sharedWithUser?.email || '—'}
                          </TableCell>
                          <TableCell>
                            <FormControl size="small" sx={{ minWidth: 136 }}>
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

              {history.length > 0 && (
                <Box>
                  <Divider sx={{ my: 2.5 }} />
                  <Typography
                    variant="subtitle1"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, mb: 0.5 }}
                  >
                    Permission History (Revoked)
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    Historical sharing grants remain preserved after revocation.
                  </Typography>
                  <TableContainer
                    component={Paper}
                    elevation={0}
                    sx={{
                      border: `1px solid ${BRAND_TOKENS.border}`,
                      borderRadius: 2.5,
                      overflowX: 'auto',
                    }}
                  >
                    <Table size="small" sx={{ minWidth: 580 }}>
                      <TableHead sx={{ bgcolor: BRAND_TOKENS.orchidSoft }}>
                        <TableRow>
                          <TableCell>Recipient</TableCell>
                          <TableCell>Granted Permission</TableCell>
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

      <UpdateDocumentDialog
        open={updateOpen}
        documentId={id}
        documentTitle={document.title}
        currentVersion={currentVersion}
        onClose={() => setUpdateOpen(false)}
        onRefreshDocument={refreshDocumentData}
        onUploaded={async (result) => {
          const newVer =
            result?.version?.versionNumber ||
            result?.document?.currentVersion ||
            currentVersion + 1;
          setNotice(`Uploaded new document version (v${newVer}) successfully.`);
          await refreshDocumentData();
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
