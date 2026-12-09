import { useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import { uploadDocument } from '../services/documentService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatFileSize } from '../utils/formatters';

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
    <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Upload Confidential Document
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Files are validated by signature, stored privately with UUID keys, and accessible only
            to authorized users through the backend.
          </Typography>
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

        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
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
                    p: 4,
                    textAlign: 'center',
                    borderRadius: 2,
                    border: '2px dashed',
                    borderColor: isDragging ? 'secondary.main' : 'divider',
                    bgcolor: isDragging ? 'rgba(37, 99, 235, 0.06)' : '#F8FAFC',
                    cursor: 'pointer',
                    transition: 'border-color 0.2s, background-color 0.2s',
                    '&:hover': {
                      borderColor: 'secondary.main',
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
                  <CloudUploadOutlinedIcon
                    sx={{ fontSize: 44, color: 'secondary.main', mb: 1 }}
                    aria-hidden="true"
                  />
                  <Typography variant="h6" sx={{ mb: 0.5 }}>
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
                      sx={{ mt: 1.5 }}
                    >
                      <InsertDriveFileOutlinedIcon fontSize="small" color="primary" />
                      <Typography variant="body2" fontWeight={600}>
                        {formatFileSize(selectedFile.size)}
                      </Typography>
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
                  <Box>
                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                      <Typography variant="body2" color="text.secondary">
                        Encrypting transfer &amp; storing privately...
                      </Typography>
                      <Typography variant="body2" fontWeight={600}>
                        {progress}%
                      </Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={progress} />
                  </Box>
                )}

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="flex-end">
                  <Button component={RouterLink} to="/documents" variant="outlined" color="inherit">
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
