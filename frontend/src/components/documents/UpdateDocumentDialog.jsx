import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import CloseIcon from '@mui/icons-material/Close';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { uploadDocumentVersion } from '../../services/documentService';
import { getApiErrorMessage } from '../../services/apiClient';
import { formatFileSize, getMimeLabel } from '../../utils/formatters';
import { BRAND_TOKENS } from '../../utils/badgeStyles';

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const MAX_BYTES = 10 * 1024 * 1024;

export default function UpdateDocumentDialog({
  open,
  documentId,
  documentTitle,
  currentVersion = 1,
  onClose,
  onUploaded,
  onRefreshDocument,
}) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [isConflict, setIsConflict] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelectedFile(null);
      setIsDragging(false);
      setUploading(false);
      setRefreshing(false);
      setProgress(0);
      setError('');
      setIsConflict(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [open]);

  function handleFileSelected(file) {
    setError('');
    setIsConflict(false);
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setSelectedFile(null);
      setError('Unsupported file type. Allowed formats: PDF, PNG, JPEG, TXT, and DOCX.');
      return;
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      setSelectedFile(null);
      setError('File size must be between 1 byte and 10 MB.');
      return;
    }

    setSelectedFile(file);
  }

  function clearSelectedFile(event) {
    event.stopPropagation();
    setSelectedFile(null);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer?.files?.[0];
    handleFileSelected(file);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsConflict(false);

    if (!selectedFile) {
      setError('Please select a replacement file to upload.');
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const result = await uploadDocumentVersion(documentId, {
        file: selectedFile,
        expectedVersion: currentVersion || 1,
        onUploadProgress: setProgress,
      });
      if (typeof onUploaded === 'function') {
        await onUploaded(result);
      }
      onClose();
    } catch (err) {
      const errorCode = err?.response?.data?.error?.code;
      const status = err?.response?.status;
      if (status === 409 || errorCode === 'VERSION_CONFLICT') {
        setIsConflict(true);
        setError(
          getApiErrorMessage(
            err,
            'A newer version of this document already exists. Please refresh the document before uploading again.'
          )
        );
      } else {
        setError(getApiErrorMessage(err, 'Failed to upload new document version.'));
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleRefreshClick() {
    if (typeof onRefreshDocument !== 'function') return;
    setRefreshing(true);
    setError('');
    setIsConflict(false);
    try {
      await onRefreshDocument();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={uploading ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="update-version-dialog-title"
      slotProps={{
        paper: {
          sx: {
            borderRadius: 3,
            border: `1px solid ${BRAND_TOKENS.border}`,
            bgcolor: BRAND_TOKENS.softWhite,
          },
        },
      }}
    >
      <DialogTitle id="update-version-dialog-title" sx={{ pb: 1.5 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
            <Box
              sx={{
                width: 42,
                height: 42,
                borderRadius: 2.25,
                bgcolor: BRAND_TOKENS.aubergine,
                color: BRAND_TOKENS.champagneLime,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <CloudUploadOutlinedIcon fontSize="small" />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="h6"
                component="span"
                sx={{
                  fontWeight: 700,
                  color: BRAND_TOKENS.aubergine,
                  display: 'block',
                  wordBreak: 'break-word',
                }}
              >
                Upload New Version: &ldquo;{documentTitle}&rdquo;
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Replaces the active version (v{currentVersion || 1}) while preserving all prior
                versions
              </Typography>
            </Box>
          </Stack>
          <IconButton
            onClick={onClose}
            disabled={uploading}
            size="small"
            aria-label="Close upload version dialog"
            sx={{ color: BRAND_TOKENS.mutedText }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Divider />

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogContent sx={{ pt: 2.5 }}>
          <Stack spacing={2.5}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
              <Chip
                label={`Expected Base Version: v${currentVersion || 1}`}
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
                label="Max 10 MB • PDF, PNG, JPEG, TXT, DOCX"
                size="small"
                sx={{
                  bgcolor: BRAND_TOKENS.orchidSoft,
                  color: BRAND_TOKENS.mutedText,
                  border: `1px solid ${BRAND_TOKENS.border}`,
                  fontWeight: 600,
                }}
              />
            </Stack>

            {error && (
              <Alert
                severity={isConflict ? 'warning' : 'error'}
                action={
                  isConflict && typeof onRefreshDocument === 'function' ? (
                    <Button
                      color="inherit"
                      size="small"
                      startIcon={<RefreshIcon fontSize="small" />}
                      onClick={handleRefreshClick}
                      disabled={refreshing}
                    >
                      {refreshing ? 'Refreshing...' : 'Refresh Document'}
                    </Button>
                  ) : null
                }
              >
                {error}
              </Alert>
            )}

            <Box
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              aria-label="Select or drop a replacement document file"
              sx={{
                p: { xs: 3, sm: 4 },
                textAlign: 'center',
                borderRadius: 2.5,
                border: '2px dashed',
                borderColor: isDragging
                  ? BRAND_TOKENS.orchidCta
                  : selectedFile
                    ? '#15803D'
                    : '#D2C4DC',
                bgcolor: isDragging
                  ? 'rgba(147, 51, 234, 0.06)'
                  : selectedFile
                    ? 'rgba(21, 128, 61, 0.04)'
                    : BRAND_TOKENS.ivoryTinted,
                cursor: 'pointer',
                transition: 'border-color 150ms ease, background-color 150ms ease',
                '&:hover': {
                  borderColor: BRAND_TOKENS.orchidCta,
                  bgcolor: 'rgba(147, 51, 234, 0.03)',
                },
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept=".pdf,.png,.jpg,.jpeg,.txt,.docx"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />
              <Box
                sx={{
                  width: 50,
                  height: 50,
                  borderRadius: 2.5,
                  bgcolor: BRAND_TOKENS.aubergine,
                  color: BRAND_TOKENS.champagneLime,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  mb: 1.5,
                }}
              >
                <CloudUploadOutlinedIcon aria-hidden="true" />
              </Box>
              <Typography
                variant="subtitle1"
                fontWeight={600}
                sx={{ color: BRAND_TOKENS.aubergine, mb: 0.5, wordBreak: 'break-word' }}
              >
                {selectedFile
                  ? selectedFile.name
                  : 'Drag & drop a replacement file here, or click to browse'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Allowed: PDF, PNG, JPG/JPEG, TXT, DOCX — Max 10 MB
              </Typography>

              {selectedFile && (
                <Stack
                  direction="row"
                  spacing={1}
                  justifyContent="center"
                  alignItems="center"
                  sx={{ mt: 2 }}
                >
                  <Chip
                    icon={<InsertDriveFileOutlinedIcon fontSize="small" />}
                    label={`${getMimeLabel(selectedFile.type)} • ${formatFileSize(selectedFile.size)}`}
                    color="success"
                    variant="outlined"
                    size="small"
                  />
                  <Button
                    size="small"
                    color="inherit"
                    startIcon={<CloseOutlinedIcon fontSize="small" />}
                    onClick={clearSelectedFile}
                  >
                    Remove
                  </Button>
                </Stack>
              )}
            </Box>

            {uploading && (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2.25,
                  bgcolor: BRAND_TOKENS.ivoryTinted,
                  border: `1px solid ${BRAND_TOKENS.border}`,
                }}
              >
                <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
                  <Typography variant="body2" color="text.secondary">
                    Validating signature &amp; saving version v{(currentVersion || 1) + 1}...
                  </Typography>
                  <Typography
                    variant="body2"
                    fontWeight={700}
                    className="tabular-nums"
                    sx={{ color: BRAND_TOKENS.aubergine }}
                  >
                    {progress}%
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={progress}
                  color="secondary"
                  sx={{ height: 7, borderRadius: 4, bgcolor: BRAND_TOKENS.orchidSoft }}
                />
              </Box>
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2.5, pt: 1, gap: 1 }}>
          <Button
            onClick={onClose}
            disabled={uploading}
            color="inherit"
            variant="outlined"
            sx={{ borderColor: BRAND_TOKENS.border, color: BRAND_TOKENS.slateText }}
          >
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="secondary" disabled={uploading}>
            {uploading ? 'Uploading Version...' : 'Upload Version'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
