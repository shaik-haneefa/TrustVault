import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { searchUsers } from '../../services/userService';
import { shareDocument } from '../../services/documentService';
import { getApiErrorMessage } from '../../services/apiClient';

export default function ShareDocumentDialog({
  open,
  documentId,
  documentTitle,
  initialEmail = '',
  onClose,
  onShared,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [email, setEmail] = useState(initialEmail);
  const [permission, setPermission] = useState('VIEW');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setEmail(initialEmail || '');
      setError('');
    } else {
      setSearchTerm('');
      setSearchResults([]);
      setEmail('');
      setPermission('VIEW');
      setError('');
    }
  }, [open, initialEmail]);

  useEffect(() => {
    if (!open || searchTerm.trim().length < 2) {
      setSearchResults([]);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const result = await searchUsers(searchTerm.trim());
        if (!cancelled) {
          setSearchResults(result.users || []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, searchTerm]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Please select or enter a recipient email address.');
      return;
    }

    setSubmitting(true);
    try {
      const createdPermission = await shareDocument(documentId, {
        email: email.trim(),
        permission,
      });
      if (typeof onShared === 'function') {
        onShared(createdPermission);
      }
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to share document.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Share &ldquo;{documentTitle}&rdquo;</DialogTitle>
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogContent>
          <Stack spacing={2.5} sx={{ mt: 0.5 }}>
            {error && <Alert severity="error">{error}</Alert>}

            <TextField
              label="Search Registered Users"
              placeholder="Type at least 2 characters (name or email)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              fullWidth
              size="small"
            />

            {searching && (
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={16} />
                <Typography variant="caption" color="text.secondary">
                  Searching registered users...
                </Typography>
              </Stack>
            )}

            {searchResults.length > 0 && (
              <Paper variant="outlined" sx={{ maxHeight: 160, overflowY: 'auto' }}>
                <List dense disablePadding>
                  {searchResults.map((candidate) => (
                    <ListItemButton
                      key={candidate.id}
                      selected={email.toLowerCase() === candidate.email.toLowerCase()}
                      onClick={() => setEmail(candidate.email)}
                    >
                      <ListItemText primary={candidate.name} secondary={candidate.email} />
                    </ListItemButton>
                  ))}
                </List>
              </Paper>
            )}

            <TextField
              label="Recipient Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              fullWidth
            />

            <FormControl fullWidth>
              <InputLabel id="share-permission-label">Permission</InputLabel>
              <Select
                labelId="share-permission-label"
                label="Permission"
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
              >
                <MenuItem value="VIEW">VIEW — Inline preview only (download blocked)</MenuItem>
                <MenuItem value="DOWNLOAD">DOWNLOAD — Preview and download file</MenuItem>
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={onClose} disabled={submitting} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="secondary" disabled={submitting}>
            {submitting ? 'Sharing...' : 'Confirm Share'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
