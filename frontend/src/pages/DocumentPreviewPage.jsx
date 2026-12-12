import { useEffect, useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import {
  downloadDocumentFile,
  fetchDocumentViewBlob,
  getDocumentDetails,
} from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatFileSize, getMimeLabel } from '../utils/formatters';
import { BRAND_TOKENS } from '../utils/badgeStyles';

export default function DocumentPreviewPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const rawVersion = searchParams.get('version');
  const requestedVersion = rawVersion && /^[1-9]\d*$/.test(rawVersion) ? Number(rawVersion) : null;

  const [document, setDocument] = useState(null);
  const [access, setAccess] = useState(null);
  const [resolvedMimeType, setResolvedMimeType] = useState('');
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

        const { blob, contentType } = await fetchDocumentViewBlob(id, requestedVersion);
        if (cancelled) return;

        const effectiveMime = (contentType || doc.mimeType || '').split(';')[0].trim();
        setResolvedMimeType(effectiveMime);

        if (effectiveMime === 'text/plain') {
          const text = await blob.text();
          if (!cancelled) setTextContent(text);
        } else if (
          effectiveMime === 'application/pdf' ||
          effectiveMime === 'image/png' ||
          effectiveMime === 'image/jpeg'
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
  }, [id, requestedVersion]);

  async function handleDownload() {
    setError('');
    try {
      await downloadDocumentFile(id, document?.originalFilename || 'document', requestedVersion);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Download denied or failed.'));
    }
  }

  const activeMimeType = resolvedMimeType || document?.mimeType;
  const displayedVersion = requestedVersion || document?.currentVersion || 1;

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
        <Stack spacing={2.5} aria-label="Loading secure document preview">
          <Skeleton variant="rounded" height={94} sx={{ borderRadius: 3 }} />
          <Skeleton variant="rounded" height={420} sx={{ borderRadius: 3 }} />
        </Stack>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={2.5}>
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.25, sm: 2.75 },
            border: `1px solid ${BRAND_TOKENS.border}`,
            borderRadius: 3,
            bgcolor: BRAND_TOKENS.softWhite,
            boxShadow: '0 6px 20px rgba(36, 21, 47, 0.04)',
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            spacing={2}
          >
            <Box sx={{ minWidth: 0 }}>
              <Button
                component={RouterLink}
                to={`/documents/${id}`}
                startIcon={<ArrowBackIcon />}
                size="small"
                sx={{ color: BRAND_TOKENS.mutedText, mb: 0.75 }}
              >
                Back to Details
              </Button>
              <Typography
                variant="h5"
                component="h1"
                sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, wordBreak: 'break-word' }}
              >
                {document ? document.title : 'Document Preview'}
              </Typography>
              {document && (
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                  <Chip
                    icon={<LayersOutlinedIcon sx={{ fontSize: 14, color: 'inherit !important' }} />}
                    label={`v${displayedVersion}`}
                    size="small"
                    className="tabular-nums"
                    sx={{
                      fontFamily: '"JetBrains Mono", monospace',
                      bgcolor: '#F3E8FF',
                      color: BRAND_TOKENS.orchidDark,
                      border: '1px solid #D8B4FE',
                      fontWeight: 700,
                    }}
                  />
                  <Chip
                    label={getMimeLabel(activeMimeType)}
                    size="small"
                    sx={{
                      bgcolor: BRAND_TOKENS.orchidSoft,
                      color: BRAND_TOKENS.aubergine,
                      border: `1px solid ${BRAND_TOKENS.border}`,
                      fontWeight: 600,
                    }}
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
                  <Chip
                    icon={<LockOutlinedIcon sx={{ fontSize: 14, color: 'inherit !important' }} />}
                    label="Authenticated Stream"
                    size="small"
                    sx={{
                      bgcolor: BRAND_TOKENS.aubergine,
                      color: BRAND_TOKENS.champagneLime,
                      fontWeight: 600,
                    }}
                  />
                </Stack>
              )}
            </Box>

            {access?.canDownload && document && (
              <Button
                variant="contained"
                color="secondary"
                startIcon={<DownloadOutlinedIcon />}
                onClick={handleDownload}
                sx={{ flexShrink: 0 }}
              >
                Download
              </Button>
            )}
          </Stack>
        </Paper>

        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : activeMimeType === 'text/plain' ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 2.5, sm: 3.5 },
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: BRAND_TOKENS.softWhite,
            }}
          >
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 2.5,
                borderRadius: 2,
                bgcolor: BRAND_TOKENS.ivoryTinted,
                border: `1px solid ${BRAND_TOKENS.border}`,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: '0.88rem',
                lineHeight: 1.65,
                color: BRAND_TOKENS.aubergine,
              }}
            >
              {textContent}
            </Box>
          </Paper>
        ) : activeMimeType === 'application/pdf' && objectUrl ? (
          <Paper
            elevation={0}
            sx={{
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              overflow: 'hidden',
              height: '75vh',
              bgcolor: BRAND_TOKENS.orchidSoft,
            }}
          >
            <Box
              component="iframe"
              title={document.title}
              src={objectUrl}
              sx={{ width: '100%', height: '100%', border: 0 }}
            />
          </Paper>
        ) : (activeMimeType === 'image/png' || activeMimeType === 'image/jpeg') && objectUrl ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 2, sm: 4 },
              textAlign: 'center',
              border: `1px solid ${BRAND_TOKENS.border}`,
              borderRadius: 3,
              bgcolor: BRAND_TOKENS.ivoryTinted,
            }}
          >
            <Box
              component="img"
              src={objectUrl}
              alt={document.title}
              sx={{
                maxWidth: '100%',
                maxHeight: '75vh',
                borderRadius: 2,
                border: `1px solid ${BRAND_TOKENS.border}`,
                boxShadow: '0 8px 24px rgba(36, 21, 47, 0.08)',
              }}
            />
          </Paper>
        ) : (
          <Alert severity="info">
            Inline browser preview is not supported for <strong>{activeMimeType}</strong> files.
            {access?.canDownload
              ? ' Use the Download button above to open this file locally.'
              : ' Your current VIEW-only permission does not permit downloading.'}
          </Alert>
        )}
      </Stack>
    </Container>
  );
}
