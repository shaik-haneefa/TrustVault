import { useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import {
  downloadDocumentFile,
  fetchDocumentViewBlob,
  getDocumentDetails,
} from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';

export default function DocumentPreviewPage() {
  const { id } = useParams();
  const [document, setDocument] = useState(null);
  const [access, setAccess] = useState(null);
  const [objectUrl, setObjectUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let activeUrl = '';
    let cancelled = false;

    async function loadPreview() {
      setLoading(true);
      setError('');
      setObjectUrl('');
      setTextContent('');

      try {
        const data = await getDocumentDetails(id);
        if (cancelled) return;
        const doc = data.document;
        setDocument(doc);
        setAccess(data.access);

        const { blob } = await fetchDocumentViewBlob(id);
        if (cancelled) return;

        if (doc.mimeType === 'text/plain') {
          const text = await blob.text();
          if (!cancelled) setTextContent(text);
        } else if (
          doc.mimeType === 'application/pdf' ||
          doc.mimeType === 'image/png' ||
          doc.mimeType === 'image/jpeg'
        ) {
          activeUrl = URL.createObjectURL(blob);
          setObjectUrl(activeUrl);
        }
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Unable to load document preview.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPreview();

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [id]);

  async function handleDownload() {
    setError('');
    try {
      await downloadDocumentFile(id, document?.originalFilename || 'document');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Download denied or failed.'));
    }
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 12 }}>
        <CircularProgress aria-label="Loading secure document preview" />
      </Box>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 5 } }}>
      <Stack spacing={2.5}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={1.5}
        >
          <Box>
            <Button
              component={RouterLink}
              to={`/documents/${id}`}
              startIcon={<ArrowBackIcon />}
              sx={{ mb: 0.5 }}
            >
              Back to Details
            </Button>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
              {document ? document.title : 'Document Preview'}
            </Typography>
          </Box>
          {access?.canDownload && document && (
            <Button
              variant="outlined"
              color="success"
              startIcon={<DownloadOutlinedIcon />}
              onClick={handleDownload}
            >
              Download
            </Button>
          )}
        </Stack>

        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : document?.mimeType === 'text/plain' ? (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
              bgcolor: '#FFFFFF',
            }}
          >
            <Box
              component="pre"
              sx={{
                m: 0,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: 'monospace',
                fontSize: '0.9rem',
              }}
            >
              {textContent}
            </Box>
          </Paper>
        ) : document?.mimeType === 'application/pdf' && objectUrl ? (
          <Paper
            elevation={0}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
              overflow: 'hidden',
              height: '75vh',
            }}
          >
            <Box
              component="iframe"
              title={document.title}
              src={objectUrl}
              sx={{ width: '100%', height: '100%', border: 0 }}
            />
          </Paper>
        ) : (document?.mimeType === 'image/png' || document?.mimeType === 'image/jpeg') &&
          objectUrl ? (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              textAlign: 'center',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
            }}
          >
            <Box
              component="img"
              src={objectUrl}
              alt={document.title}
              sx={{ maxWidth: '100%', maxHeight: '75vh', borderRadius: 1 }}
            />
          </Paper>
        ) : (
          <Alert severity="info">
            Inline browser preview is not supported for <strong>{document?.mimeType}</strong> files.
            {access?.canDownload
              ? ' Use the Download button above to open this file locally.'
              : ' Your current VIEW-only permission does not permit downloading.'}
          </Alert>
        )}
      </Stack>
    </Container>
  );
}
