import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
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
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import { deleteDocument, listMyDocuments, listRecentDocuments } from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime, formatFileSize, getMimeLabel } from '../utils/formatters';
import { BRAND_TOKENS, getFileTypePalette, getPermissionBadgeSx } from '../utils/badgeStyles';
import DeleteConfirmDialog from '../components/documents/DeleteConfirmDialog';

function getFileIconComponent(mimeType) {
  if (mimeType === 'application/pdf') return PictureAsPdfOutlinedIcon;
  if (mimeType === 'image/png' || mimeType === 'image/jpeg') return ImageOutlinedIcon;
  if (mimeType === 'text/plain') return DescriptionOutlinedIcon;
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return ArticleOutlinedIcon;
  }
  return InsertDriveFileOutlinedIcon;
}

export default function MyDocumentsPage() {
  const [documents, setDocuments] = useState([]);
  const [recentDocs, setRecentDocs] = useState([]);
  const [search, setSearch] = useState('');
  const [mimeFilter, setMimeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [targetToDelete, setTargetToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docs, recent] = await Promise.all([
        listMyDocuments({ q: search, mimeType: mimeFilter }),
        listRecentDocuments(),
      ]);
      setDocuments(docs);
      setRecentDocs(recent);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load documents.'));
    } finally {
      setLoading(false);
    }
  }, [search, mimeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDocuments();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadDocuments]);

  async function handleConfirmDelete() {
    if (!targetToDelete) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      await deleteDocument(targetToDelete.id);
      setNotice(`"${targetToDelete.title}" was deleted permanently.`);
      setTargetToDelete(null);
      await loadDocuments();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete document.'));
      setTargetToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3.5, md: 5 } }}>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Box>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.5 }}>
              <Typography
                variant="h4"
                component="h1"
                sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}
              >
                My Documents
              </Typography>
              {!loading && (
                <Chip
                  label={`${documents.length} ${documents.length === 1 ? 'file' : 'files'}`}
                  size="small"
                  className="tabular-nums"
                  sx={{
                    bgcolor: '#F3E8FF',
                    color: BRAND_TOKENS.orchidDark,
                    border: '1px solid #D8B4FE',
                    fontWeight: 700,
                  }}
                />
              )}
            </Stack>
            <Typography variant="body1" color="text.secondary">
              Private documents owned by your account and protected by server-side authorization.
            </Typography>
          </Box>
          <Button
            component={RouterLink}
            to="/upload"
            variant="contained"
            color="secondary"
            startIcon={<UploadFileOutlinedIcon />}
          >
            Upload Document
          </Button>
        </Stack>

        {notice && <Alert severity="success">{notice}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}

        {/* Search & Filter Bar */}
        <Card>
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
              <TextField
                placeholder="Search by title, description, or filename..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                fullWidth
                size="small"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: BRAND_TOKENS.mutedText }} />
                    </InputAdornment>
                  ),
                }}
              />
              <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 210 } }}>
                <InputLabel id="mime-filter-label">File Type</InputLabel>
                <Select
                  labelId="mime-filter-label"
                  label="File Type"
                  value={mimeFilter}
                  onChange={(e) => setMimeFilter(e.target.value)}
                >
                  <MenuItem value="">All Types</MenuItem>
                  <MenuItem value="application/pdf">PDF</MenuItem>
                  <MenuItem value="image/png">PNG Image</MenuItem>
                  <MenuItem value="image/jpeg">JPEG Image</MenuItem>
                  <MenuItem value="text/plain">Plain Text</MenuItem>
                  <MenuItem value="application/vnd.openxmlformats-officedocument.wordprocessingml.document">
                    DOCX
                  </MenuItem>
                </Select>
              </FormControl>
              {(search || mimeFilter) && (
                <Button
                  size="small"
                  color="primary"
                  onClick={() => {
                    setSearch('');
                    setMimeFilter('');
                  }}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Clear Filters
                </Button>
              )}
            </Stack>
          </CardContent>
        </Card>

        {/* Document Table / States */}
        {loading ? (
          <Card>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                py: 8,
                gap: 1.5,
              }}
            >
              <CircularProgress size={24} color="secondary" aria-label="Loading documents" />
              <Typography variant="body2" color="text.secondary">
                Loading your private documents...
              </Typography>
            </Box>
          </Card>
        ) : documents.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 4, sm: 6 },
              textAlign: 'center',
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: '#FFFFFF',
            }}
          >
            <Box
              sx={{
                width: 60,
                height: 60,
                borderRadius: 2.5,
                bgcolor: BRAND_TOKENS.aubergine,
                color: BRAND_TOKENS.champagneLime,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <FolderOpenOutlinedIcon sx={{ fontSize: 30 }} aria-hidden="true" />
            </Box>
            <Typography variant="h6" sx={{ mb: 1, color: BRAND_TOKENS.aubergine }}>
              {search || mimeFilter ? 'No matching documents found' : 'No documents uploaded yet'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3, maxWidth: 440, mx: 'auto' }}>
              {search || mimeFilter
                ? 'Try clearing your search or file type filter.'
                : 'Upload your first confidential document to store it safely with private access control.'}
            </Typography>
            {!search && !mimeFilter && (
              <Button component={RouterLink} to="/upload" variant="contained" color="secondary">
                Upload First Document
              </Button>
            )}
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
            <Table sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Title</TableCell>
                  <TableCell>File Name</TableCell>
                  <TableCell>Type &amp; Version</TableCell>
                  <TableCell>Size</TableCell>
                  <TableCell>Uploaded</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {documents.map((doc) => {
                  const palette = getFileTypePalette(doc.mimeType);
                  const FileIcon = getFileIconComponent(doc.mimeType);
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
                            <FileIcon fontSize="small" aria-hidden="true" />
                          </Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              noWrap
                              sx={{ maxWidth: 240, color: BRAND_TOKENS.aubergine }}
                            >
                              {doc.title}
                            </Typography>
                            {doc.description && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: 'block', maxWidth: 260 }}
                                noWrap
                              >
                                {doc.description}
                              </Typography>
                            )}
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 190 }}>
                          {doc.originalFilename}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Chip
                            label={getMimeLabel(doc.mimeType)}
                            size="small"
                            variant="outlined"
                            sx={{ bgcolor: BRAND_TOKENS.ivoryTinted, borderColor: BRAND_TOKENS.border }}
                          />
                          <Chip
                            label={`v${doc.currentVersion || 1}`}
                            size="small"
                            className="tabular-nums"
                            sx={{
                              bgcolor: BRAND_TOKENS.orchidSoft,
                              color: BRAND_TOKENS.aubergine,
                              border: `1px solid ${BRAND_TOKENS.border}`,
                              fontWeight: 700,
                              fontFamily: 'JetBrains Mono, monospace',
                            }}
                          />
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" className="tabular-nums">
                          {formatFileSize(doc.fileSize)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary" className="tabular-nums">
                          {formatDateTime(doc.createdAt)}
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
                          <Tooltip title="Manage Permissions">
                            <IconButton
                              component={RouterLink}
                              to={`/documents/${doc.id}/permissions`}
                              size="small"
                              color="primary"
                              aria-label={`Manage permissions for ${doc.title}`}
                              sx={{ '&:hover': { bgcolor: BRAND_TOKENS.orchidSoft } }}
                            >
                              <ManageAccountsOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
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
                          <Tooltip title="Delete Document">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setTargetToDelete(doc)}
                              aria-label={`Delete ${doc.title}`}
                              sx={{ '&:hover': { bgcolor: '#FEF2F2' } }}
                            >
                              <DeleteOutlineIcon fontSize="small" />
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

        {/* Recently Accessed Documents */}
        {recentDocs.length > 0 && (
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="h6" sx={{ color: BRAND_TOKENS.aubergine }}>
                  Recently Accessed Documents
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Verified against current access grants
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap>
                {recentDocs.map((item) => (
                  <Chip
                    key={item.id}
                    component={RouterLink}
                    to={`/documents/${item.id}`}
                    clickable
                    label={`${item.title} (${item.accessLevel})`}
                    sx={getPermissionBadgeSx(item.accessLevel)}
                  />
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}
      </Stack>

      <DeleteConfirmDialog
        open={Boolean(targetToDelete)}
        documentTitle={targetToDelete?.title}
        deleting={deleting}
        onCancel={() => setTargetToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </Container>
  );
}
