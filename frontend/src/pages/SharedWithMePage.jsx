import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Container,
  IconButton,
  Paper,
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
import { downloadDocumentFile, listSharedWithMe } from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime, formatFileSize, getMimeLabel } from '../utils/formatters';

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
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Shared With Me
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Confidential documents shared with your account by their owners.
          </Typography>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress aria-label="Loading shared documents" />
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
            <FolderSharedOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1.5 }} />
            <Typography variant="h6" sx={{ mb: 1 }}>
              No documents have been shared with you yet
            </Typography>
            <Typography variant="body2" color="text.secondary">
              When another user shares a document with your email, it will appear here with your
              assigned VIEW or DOWNLOAD permission.
            </Typography>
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
                  <TableCell sx={{ fontWeight: 600 }}>Document</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Owner</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Type / Size</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Permission</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Shared</TableCell>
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
                      <Typography variant="caption" color="text.secondary">
                        {doc.originalFilename}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{doc.owner?.name || 'Unknown'}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {doc.owner?.email}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip label={getMimeLabel(doc.mimeType)} size="small" variant="outlined" />
                        <Typography variant="caption" color="text.secondary">
                          {formatFileSize(doc.fileSize)}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={doc.permission}
                        size="small"
                        color={doc.permission === 'DOWNLOAD' ? 'success' : 'info'}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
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
                          >
                            <VisibilityOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        {doc.permission === 'DOWNLOAD' && (
                          <Tooltip title="Download Document">
                            <IconButton
                              size="small"
                              color="success"
                              onClick={() => handleDownload(doc)}
                              aria-label={`Download ${doc.title}`}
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
                          >
                            <InfoOutlinedIcon fontSize="small" />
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
      </Stack>
    </Container>
  );
}
