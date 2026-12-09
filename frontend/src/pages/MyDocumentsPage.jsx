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
import { deleteDocument, listMyDocuments, listRecentDocuments } from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime, formatFileSize, getMimeLabel } from '../utils/formatters';
import DeleteConfirmDialog from '../components/documents/DeleteConfirmDialog';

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
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
              My Documents
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Private documents owned by your account.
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
        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                placeholder="Search by title, description, or filename..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                fullWidth
                size="small"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                }}
              />
              <FormControl size="small" sx={{ minWidth: 200 }}>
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
            </Stack>
          </CardContent>
        </Card>

        {/* Document Table / States */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress aria-label="Loading documents" />
          </Box>
        ) : documents.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: 6,
              textAlign: 'center',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
            }}
          >
            <FolderOpenOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1.5 }} />
            <Typography variant="h6" sx={{ mb: 1 }}>
              {search || mimeFilter ? 'No matching documents found' : 'No documents uploaded yet'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              {search || mimeFilter
                ? 'Try clearing your search or file type filter.'
                : 'Upload your first confidential document to store it securely.'}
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
            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}
          >
            <Table>
              <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Title</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>File Name</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Type</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Size</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Uploaded</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600 }}>
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {documents.map((doc) => (
                  <TableRow key={doc.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {doc.title}
                      </Typography>
                      {doc.description && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', maxWidth: 280 }}
                          noWrap
                        >
                          {doc.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {doc.originalFilename}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={getMimeLabel(doc.mimeType)} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{formatFileSize(doc.fileSize)}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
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
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* Recently Accessed Documents */}
        {recentDocs.length > 0 && (
          <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>
                Recently Accessed Documents
              </Typography>
              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                {recentDocs.map((item) => (
                  <Chip
                    key={item.id}
                    component={RouterLink}
                    to={`/documents/${item.id}`}
                    clickable
                    label={`${item.title} (${item.accessLevel})`}
                    variant="outlined"
                    color="secondary"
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
