import { useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputAdornment,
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
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ClearIcon from '@mui/icons-material/Clear';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { searchUsers } from '../../services/userService';
import { shareDocument } from '../../services/documentService';
import { getApiErrorMessage } from '../../services/apiClient';
import { BRAND_TOKENS } from '../../utils/badgeStyles';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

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

  const trimmedQuery = searchTerm.trim();

  const permissionPreview =
    permission === 'EDIT'
      ? {
          bg: '#F3E8FF',
          border: '#D8B4FE',
          color: BRAND_TOKENS.orchidDark,
          icon: <EditOutlinedIcon sx={{ fontSize: 18, color: BRAND_TOKENS.orchidDark }} />,
          text: 'Recipient can view, download, and upload new versions. Cannot share, manage permissions, or delete.',
        }
      : permission === 'DOWNLOAD'
        ? {
            bg: '#ECFDF5',
            border: '#BBF7D0',
            color: '#15803D',
            icon: <DownloadOutlinedIcon sx={{ fontSize: 18, color: '#15803D' }} />,
            text: 'Recipient can preview inline and download a local copy.',
          }
        : {
            bg: BRAND_TOKENS.orchidSoft,
            border: '#D8CEE0',
            color: BRAND_TOKENS.aubergine,
            icon: <VisibilityOutlinedIcon sx={{ fontSize: 18, color: BRAND_TOKENS.aubergine }} />,
            text: 'Recipient can preview inline only. Backend blocks all downloads.',
          };

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="share-dialog-title"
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
      <DialogTitle id="share-dialog-title" sx={{ pb: 1.5 }}>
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
              <ShareOutlinedIcon fontSize="small" />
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
                Share &ldquo;{documentTitle}&rdquo;
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Grant controlled VIEW, DOWNLOAD, or EDIT access to a registered user
              </Typography>
            </Box>
          </Stack>
          <IconButton
            onClick={onClose}
            disabled={submitting}
            size="small"
            aria-label="Close dialog"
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
            {error && <Alert severity="error">{error}</Alert>}

            <Box>
              <TextField
                label="Search Registered Users"
                placeholder="Type at least 2 characters (name or email)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                fullWidth
                size="small"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlinedIcon fontSize="small" sx={{ color: BRAND_TOKENS.mutedText }} />
                    </InputAdornment>
                  ),
                  endAdornment: searchTerm ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setSearchTerm('')}
                        aria-label="Clear user search"
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />

              {searching && (
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                  <CircularProgress size={14} color="secondary" />
                  <Typography variant="caption" color="text.secondary">
                    Searching registered users...
                  </Typography>
                </Stack>
              )}

              {!searching && trimmedQuery.length >= 2 && searchResults.length === 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  No matching registered users found. You can still enter an exact recipient email below.
                </Typography>
              )}

              {searchResults.length > 0 && (
                <Paper
                  variant="outlined"
                  sx={{
                    mt: 1,
                    maxHeight: 184,
                    overflowY: 'auto',
                    borderRadius: 2.25,
                    borderColor: BRAND_TOKENS.border,
                  }}
                >
                  <List dense disablePadding>
                    {searchResults.map((candidate) => {
                      const isSelected = email.toLowerCase() === candidate.email.toLowerCase();
                      return (
                        <ListItemButton
                          key={candidate.id}
                          selected={isSelected}
                          onClick={() => setEmail(candidate.email)}
                          sx={{
                            py: 1,
                            borderBottom: `1px solid ${BRAND_TOKENS.border}`,
                            '&:last-child': { borderBottom: 0 },
                            '&:hover': { bgcolor: BRAND_TOKENS.ivoryTinted },
                            '&.Mui-selected': {
                              bgcolor: '#F3E8FF',
                              '&:hover': { bgcolor: '#E9D5FF' },
                            },
                          }}
                        >
                          <Avatar
                            sx={{
                              width: 30,
                              height: 30,
                              mr: 1.5,
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              bgcolor: isSelected
                                ? BRAND_TOKENS.orchidCta
                                : BRAND_TOKENS.aubergine,
                              color: isSelected
                                ? BRAND_TOKENS.softWhite
                                : BRAND_TOKENS.champagneLime,
                            }}
                          >
                            {getInitials(candidate.name, candidate.email)}
                          </Avatar>
                          <ListItemText
                            primary={
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{ color: BRAND_TOKENS.aubergine }}
                              >
                                {candidate.name}
                              </Typography>
                            }
                            secondary={candidate.email}
                          />
                          {isSelected && (
                            <Chip
                              icon={<CheckCircleOutlineIcon sx={{ fontSize: 14, color: 'inherit !important' }} />}
                              label="Selected"
                              size="small"
                              sx={{
                                bgcolor: BRAND_TOKENS.aubergine,
                                color: BRAND_TOKENS.champagneLime,
                                fontWeight: 600,
                                height: 22,
                              }}
                            />
                          )}
                        </ListItemButton>
                      );
                    })}
                  </List>
                </Paper>
              )}
            </Box>

            <TextField
              label="Recipient Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              fullWidth
              placeholder="recipient@example.com"
            />

            <Box>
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
                  <MenuItem value="EDIT">
                    EDIT — View, download, and upload replacement versions
                  </MenuItem>
                </Select>
              </FormControl>

              <Paper
                elevation={0}
                sx={{
                  mt: 1.25,
                  p: 1.5,
                  borderRadius: 2,
                  bgcolor: permissionPreview.bg,
                  border: `1px solid ${permissionPreview.border}`,
                }}
              >
                <Stack direction="row" spacing={1} alignItems="center">
                  {permissionPreview.icon}
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 600,
                      color: permissionPreview.color,
                    }}
                  >
                    {permissionPreview.text}
                  </Typography>
                </Stack>
              </Paper>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2.5, pt: 1, gap: 1 }}>
          <Button
            onClick={onClose}
            disabled={submitting}
            color="inherit"
            variant="outlined"
            sx={{ borderColor: BRAND_TOKENS.border, color: BRAND_TOKENS.slateText }}
          >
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
