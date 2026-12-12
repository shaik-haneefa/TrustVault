import { useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { uploadDocument } from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatFileSize, getMimeLabel } from '../utils/formatters';
import { BRAND_TOKENS } from '../utils/badgeStyles';

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const MAX_BYTES = 10 * 1024 * 1024;

export default function UploadDocumentPage() {
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [uploadedDoc, setUploadedDoc] = useState(null);

  function handleFileSelected(file) {
    setError('');
    setUploadedDoc(null);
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
    if (!title.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '');
      setTitle(base.slice(0, 150));
    }
  }

  function clearSelectedFile(event) {
    event.stopPropagation();
    setSelectedFile(null);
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
    setUploadedDoc(null);

    if (!selectedFile) {
      setError('Please select a file to upload.');
      return;
    }
    if (!title.trim()) {
      setError('Document title is required.');
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const doc = await uploadDocument({
        title: title.trim(),
        description: description.trim(),
        file: selectedFile,
        onUploadProgress: setProgress,
      });
      setUploadedDoc(doc);
      setTitle('');
      setDescription('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to upload document.'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3.5, md: 5 } }}>
      <Stack spacing={3}>
        <Box>
          <Typography
            variant="h4"
            component="h1"
            sx={{ fontWeight: 700, mb: 0.5, color: BRAND_TOKENS.aubergine }}
          >
            Upload Confidential Document
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 1.5 }}>
            Files are validated by signature, stored privately with UUID keys, and accessible only
            to authorized users through the backend.
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip
              icon={<VerifiedUserOutlinedIcon sx={{ fontSize: 15, color: '#7E22CE !important' }} />}
              label="Magic-Byte Signature Check"
              size="small"
              sx={{
                bgcolor: '#F3E8FF',
                color: BRAND_TOKENS.orchidDark,
                border: '1px solid #D8B4FE',
              }}
            />
            <Chip
              icon={
                <LockOutlinedIcon
                  sx={{ fontSize: 15, color: `${BRAND_TOKENS.champagneLime} !important` }}
                />
              }
              label="Private Storage (No Public URLs)"
              size="small"
              sx={{
                bgcolor: BRAND_TOKENS.aubergine,
                color: BRAND_TOKENS.champagneLime,
                border: `1px solid ${BRAND_TOKENS.deepPlum}`,
              }}
            />
            <Chip
              label="Max 10 MB"
              size="small"
              sx={{
                bgcolor: BRAND_TOKENS.ivoryTinted,
                color: BRAND_TOKENS.slateText,
                border: `1px solid ${BRAND_TOKENS.border}`,
              }}
            />
          </Stack>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        {uploadedDoc && (
          <Alert
            severity="success"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => navigate(`/documents/${uploadedDoc.id}`)}
              >
                View Details
              </Button>
            }
          >
            <strong>{uploadedDoc.title}</strong> uploaded privately and verified (SHA-256 checksum
            recorded).
          </Alert>
        )}

        <Card>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Box component="form" onSubmit={handleSubmit} noValidate>
              <Stack spacing={3}>
                {/* Drag & Drop Zone */}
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
                  aria-label="Select or drop a document file"
                  sx={{
                    p: { xs: 3, sm: 4.5 },
                    textAlign: 'center',
                    borderRadius: 2.5,
                    border: '2px dashed',
                    borderColor: isDragging
                      ? 'secondary.main'
                      : selectedFile
                        ? 'success.main'
                        : '#D2C4DC',
                    bgcolor: isDragging
                      ? '#F3E8FF'
                      : selectedFile
                        ? '#F0FDF4'
                        : BRAND_TOKENS.ivoryTinted,
                    cursor: 'pointer',
                    transition: 'border-color 150ms ease, background-color 150ms ease',
                    '&:hover': {
                      borderColor: 'secondary.main',
                      bgcolor: BRAND_TOKENS.orchidSoft,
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
                      width: 54,
                      height: 54,
                      borderRadius: 2.5,
                      bgcolor: selectedFile ? '#DCFCE7' : BRAND_TOKENS.aubergine,
                      color: selectedFile ? '#15803D' : BRAND_TOKENS.champagneLime,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      mb: 1.5,
                    }}
                  >
                    <CloudUploadOutlinedIcon fontSize="medium" aria-hidden="true" />
                  </Box>
                  <Typography
                    variant="h6"
                    sx={{ mb: 0.5, color: BRAND_TOKENS.aubergine }}
                  >
                    {selectedFile ? selectedFile.name : 'Drag & drop a document here, or click to browse'}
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
                        color="primary"
                        startIcon={<CloseOutlinedIcon fontSize="small" />}
                        onClick={clearSelectedFile}
                      >
                        Remove
                      </Button>
                    </Stack>
                  )}
                </Box>

                <TextField
                  label="Document Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  fullWidth
                  inputProps={{ maxLength: 150 }}
                />

                <TextField
                  label="Description (optional)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  multiline
                  rows={3}
                  fullWidth
                  inputProps={{ maxLength: 1000 }}
                />

                {uploading && (
                  <Box
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.ivoryTinted,
                      border: `1px solid ${BRAND_TOKENS.border}`,
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.75 }}>
                      <Typography variant="body2" color="text.secondary">
                        Validating signature &amp; storing privately...
                      </Typography>
                      <Typography variant="body2" fontWeight={700} className="tabular-nums">
                        {progress}%
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={progress}
                      color="secondary"
                      sx={{ height: 7, borderRadius: 4, bgcolor: BRAND_TOKENS.border }}
                    />
                  </Box>
                )}

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="flex-end">
                  <Button component={RouterLink} to="/documents" variant="outlined" color="primary">
                    Back to My Documents
                  </Button>
                  <Button
                    type="submit"
                    variant="contained"
                    color="secondary"
                    size="large"
                    disabled={uploading}
                  >
                    {uploading ? 'Uploading...' : 'Upload Document'}
                  </Button>
                </Stack>
              </Stack>
            </Box>
          </CardContent>
        </Card>
      </Stack>
    </Container>
  );
}
