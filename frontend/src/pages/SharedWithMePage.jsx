import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Chip,
  Container,
  IconButton,
  Paper,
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
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { downloadDocumentFile, listSharedWithMe } from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime, formatFileSize, getMimeLabel } from '../utils/formatters';
import { BRAND_TOKENS, getFileTypePalette, getPermissionBadgeSx } from '../utils/badgeStyles';

function getFileIcon(mimeType) {
  if (mimeType === 'application/pdf') return <PictureAsPdfOutlinedIcon sx={{ fontSize: 18 }} />;
  if (mimeType?.startsWith('image/')) return <ImageOutlinedIcon sx={{ fontSize: 18 }} />;
  if (mimeType === 'text/plain') return <ArticleOutlinedIcon sx={{ fontSize: 18 }} />;
  return <DescriptionOutlinedIcon sx={{ fontSize: 18 }} />;
}

export default function SharedWithMePage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadShared = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const docs = await listSharedWithMe();
      setDocuments(docs);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load shared documents.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShared();
  }, [loadShared]);

  async function handleDownload(doc) {
    setError('');
    try {
      await downloadDocumentFile(doc.id, doc.originalFilename);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Download denied or failed.'));
    }
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3.5, md: 5 } }}>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={1.5}
        >
          <Box>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.5 }}>
              <Typography
                variant="h4"
                component="h1"
                sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}
              >
                Shared With Me
              </Typography>
              {!loading && (
                <Chip
                  label={`${documents.length} ${documents.length === 1 ? 'file' : 'files'}`}
                  size="small"
                  className="tabular-nums"
                  sx={{
                    bgcolor: '#F3E8FF',
                    color: BRAND_TOKENS.orchidDark,
                    fontWeight: 700,
                    border: '1px solid #D8B4FE',
                  }}
                />
              )}
            </Stack>
            <Typography variant="body1" color="text.secondary">
              Confidential documents shared with your account by their owners.
            </Typography>
          </Box>
          <Chip
            icon={
              <LockOutlinedIcon
                sx={{ fontSize: 15, color: `${BRAND_TOKENS.champagneLime} !important` }}
              />
            }
            label="Backend-Enforced Permissions"
            size="small"
            sx={{
              bgcolor: BRAND_TOKENS.aubergine,
              color: BRAND_TOKENS.champagneLime,
              border: `1px solid ${BRAND_TOKENS.deepPlum}`,
              fontWeight: 600,
            }}
          />
        </Stack>

        {error && <Alert severity="error">{error}</Alert>}

        {loading ? (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: '#FFFFFF',
            }}
          >
            <Stack spacing={2} aria-label="Loading shared documents">
              {[0, 1, 2].map((idx) => (
                <Stack key={idx} direction="row" spacing={2} alignItems="center">
                  <Skeleton variant="rounded" width={36} height={36} />
                  <Box sx={{ flexGrow: 1 }}>
                    <Skeleton variant="text" width="38%" height={22} />
                    <Skeleton variant="text" width="24%" height={16} />
                  </Box>
                  <Skeleton variant="rounded" width={88} height={24} />
                  <Skeleton variant="rounded" width={84} height={24} />
                </Stack>
              ))}
            </Stack>
          </Paper>
        ) : documents.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 4, md: 6 },
              textAlign: 'center',
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: '#FFFFFF',
            }}
          >
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: 2.5,
                bgcolor: BRAND_TOKENS.aubergine,
                color: BRAND_TOKENS.champagneLime,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <FolderSharedOutlinedIcon sx={{ fontSize: 28 }} aria-hidden="true" />
            </Box>
            <Typography variant="h6" sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, mb: 1 }}>
              No documents have been shared with you yet
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mx: 'auto' }}>
              When another user shares a document with your email, it will appear here with your
              assigned VIEW, DOWNLOAD, or EDIT permission.
            </Typography>
          </Paper>
        ) : (
          <TableContainer
            component={Paper}
            elevation={0}
            sx={{
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: '#FFFFFF',
              overflowX: 'auto',
            }}
          >
            <Table sx={{ minWidth: 740 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Document</TableCell>
                  <TableCell>Owner</TableCell>
                  <TableCell>Type / Version / Size</TableCell>
                  <TableCell>Permission</TableCell>
                  <TableCell>Shared</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {documents.map((doc) => {
                  const palette = getFileTypePalette(doc.mimeType);
                  const canDownload = doc.permission === 'DOWNLOAD' || doc.permission === 'EDIT';

                  return (
                    <TableRow
                      key={doc.id}
                      hover
                      sx={{
                        '&:hover': { bgcolor: BRAND_TOKENS.ivoryTinted },
                        '&:last-child td': { borderBottom: 0 },
                      }}
                    >
                      <TableCell>
                        <Stack direction="row" spacing={1.5} alignItems="center">
                          <Box
                            sx={{
                              width: 36,
                              height: 36,
                              borderRadius: 2,
                              bgcolor: palette.bg,
                              color: palette.color,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {getFileIcon(doc.mimeType)}
                          </Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              sx={{ color: BRAND_TOKENS.aubergine }}
                            >
                              {doc.title}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap>
                              {doc.originalFilename}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography
                          variant="body2"
                          fontWeight={500}
                          sx={{ color: BRAND_TOKENS.aubergine }}
                        >
                          {doc.owner?.name || 'Unknown'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {doc.owner?.email}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Chip
                            label={`v${doc.currentVersion || 1}`}
                            size="small"
                            className="tabular-nums"
                            sx={{
                              bgcolor: BRAND_TOKENS.orchidSoft,
                              border: `1px solid ${BRAND_TOKENS.border}`,
                              color: BRAND_TOKENS.aubergine,
                              fontWeight: 700,
                              fontFamily: 'JetBrains Mono, monospace',
                            }}
                          />
                          <Chip
                            label={getMimeLabel(doc.mimeType)}
                            size="small"
                            variant="outlined"
                            sx={{ borderColor: BRAND_TOKENS.border, bgcolor: BRAND_TOKENS.ivoryTinted }}
                          />
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            className="tabular-nums"
                          >
                            {formatFileSize(doc.fileSize)}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={doc.permission}
                          size="small"
                          sx={getPermissionBadgeSx(doc.permission)}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          className="tabular-nums"
                        >
                          {formatDateTime(doc.sharedAt)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="Preview Document">
                            <IconButton
                              component={RouterLink}
                              to={`/documents/${doc.id}/view`}
                              size="small"
                              color="secondary"
                              aria-label={`Preview ${doc.title}`}
                              sx={{ '&:hover': { bgcolor: BRAND_TOKENS.orchidSoft } }}
                            >
                              <VisibilityOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {canDownload && (
                            <Tooltip title="Download Document">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => handleDownload(doc)}
                                aria-label={`Download ${doc.title}`}
                                sx={{ '&:hover': { bgcolor: '#ECFDF5' } }}
                              >
                                <DownloadOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Document Details">
                            <IconButton
                              component={RouterLink}
                              to={`/documents/${doc.id}`}
                              size="small"
                              color="primary"
                              aria-label={`Details for ${doc.title}`}
                              sx={{ '&:hover': { bgcolor: BRAND_TOKENS.orchidSoft } }}
                            >
                              <InfoOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Stack>
    </Container>
  );
}
