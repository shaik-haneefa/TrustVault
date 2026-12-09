import { useEffect, useState } from 'react';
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
  Grid2 as Grid,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { useAuth } from '../context/AuthContext';
import { getDashboardSummary } from '../services/dashboardService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime } from '../utils/formatters';

function getOutcomeColor(outcome) {
  if (outcome === 'SUCCESS') return 'success';
  if (outcome === 'DENIED') return 'error';
  return 'warning';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadSummary() {
      setLoading(true);
      setError('');
      try {
        const data = await getDashboardSummary();
        if (!cancelled) setSummary(data);
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Unable to load dashboard summary.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSummary();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = summary?.stats || {};
  const recentDocs = summary?.recentDocumentActivity || [];
  const recentSec = summary?.recentSecurityActivity || [];

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3.5, md: 5 } }}>
      <Stack spacing={3.5}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
              Welcome back, {user?.name}
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Real-time overview of your documents, active shares, and security audit trail.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1.5} flexWrap="wrap">
            <Button
              component={RouterLink}
              to="/upload"
              variant="contained"
              color="secondary"
              startIcon={<UploadFileOutlinedIcon />}
            >
              Upload Document
            </Button>
            {user?.role === 'ADMIN' && (
              <Button
                component={RouterLink}
                to="/admin/audit-verification"
                variant="outlined"
                color="secondary"
                startIcon={<VerifiedUserOutlinedIcon />}
              >
                Verify Audit Chain
              </Button>
            )}
          </Stack>
        </Stack>

        {error && <Alert severity="error">{error}</Alert>}

        {/* Metric Cards */}
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    Documents I Own
                  </Typography>
                  <FolderOutlinedIcon fontSize="small" color="primary" />
                </Stack>
                {loading ? (
                  <CircularProgress size={24} />
                ) : (
                  <Typography variant="h3" sx={{ fontWeight: 700 }}>
                    {stats.totalOwnedDocuments ?? 0}
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    Shared With Me
                  </Typography>
                  <FolderSharedOutlinedIcon fontSize="small" color="secondary" />
                </Stack>
                {loading ? (
                  <CircularProgress size={24} />
                ) : (
                  <Typography variant="h3" sx={{ fontWeight: 700 }}>
                    {stats.sharedWithMeCount ?? 0}
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    Shared With Others
                  </Typography>
                  <FolderSharedOutlinedIcon fontSize="small" color="success" />
                </Stack>
                {loading ? (
                  <CircularProgress size={24} />
                ) : (
                  <Box>
                    <Typography variant="h3" sx={{ fontWeight: 700 }}>
                      {stats.sharedByMeCount ?? 0}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {stats.activeSharesGranted ?? 0} active recipient grant(s)
                    </Typography>
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    Quick Access
                  </Typography>
                  <HistoryOutlinedIcon fontSize="small" color="primary" />
                </Stack>
                <Stack spacing={1} sx={{ mt: 1 }}>
                  <Button component={RouterLink} to="/documents" size="small" variant="outlined">
                    My Documents
                  </Button>
                  <Button component={RouterLink} to="/shared-with-me" size="small" variant="outlined">
                    Shared With Me
                  </Button>
                  <Button component={RouterLink} to="/audit-logs" size="small" variant="outlined">
                    Audit Logs
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Activity Feeds */}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card elevation={0} sx={{ height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  Recent Document Activity
                </Typography>
                {loading ? (
                  <CircularProgress size={24} />
                ) : recentDocs.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No document activity recorded yet.
                  </Typography>
                ) : (
                  <List dense disablePadding>
                    {recentDocs.map((event) => (
                      <ListItem key={event.id} divider sx={{ px: 0 }}>
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                              <Typography variant="body2" fontWeight={600}>
                                {event.action}
                              </Typography>
                              <Chip
                                label={event.outcome}
                                size="small"
                                color={getOutcomeColor(event.outcome)}
                                variant="outlined"
                              />
                            </Stack>
                          }
                          secondary={
                            <>
                              {event.document?.title ? `${event.document.title} — ` : ''}
                              {formatDateTime(event.timestamp)}
                            </>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Card elevation={0} sx={{ height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Typography variant="h6">Recent Security Activity</Typography>
                  <Button component={RouterLink} to="/audit-logs" size="small">
                    View All
                  </Button>
                </Stack>
                {loading ? (
                  <CircularProgress size={24} />
                ) : recentSec.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No security events recorded yet.
                  </Typography>
                ) : (
                  <List dense disablePadding>
                    {recentSec.map((event) => (
                      <ListItem key={event.id} divider sx={{ px: 0 }}>
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                              <Typography variant="body2" fontWeight={600}>
                                {event.action}
                              </Typography>
                              <Chip
                                label={event.outcome}
                                size="small"
                                color={getOutcomeColor(event.outcome)}
                                variant="outlined"
                              />
                            </Stack>
                          }
                          secondary={
                            <>
                              {event.actor?.email ? `${event.actor.email} — ` : ''}
                              {formatDateTime(event.timestamp)}
                            </>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Stack>
    </Container>
  );
}
