import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Grid2 as Grid,
  List,
  ListItem,
  ListItemText,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import { useAuth } from '../context/AuthContext';
import { getDashboardSummary } from '../services/dashboardService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime } from '../utils/formatters';
import { BRAND_TOKENS, getOutcomeBadgeSx } from '../utils/badgeStyles';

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

  const statCards = [
    {
      label: 'Documents I Own',
      value: stats.totalOwnedDocuments ?? 0,
      subtext: 'Stored in private vault',
      icon: FolderOutlinedIcon,
      iconBg: BRAND_TOKENS.orchidSoft,
      iconColor: BRAND_TOKENS.aubergine,
      to: '/documents',
    },
    {
      label: 'Shared With Me',
      value: stats.sharedWithMeCount ?? 0,
      subtext: 'Active grants received',
      icon: FolderSharedOutlinedIcon,
      iconBg: '#F3E8FF',
      iconColor: BRAND_TOKENS.orchidDark,
      to: '/shared-with-me',
    },
    {
      label: 'Shared With Others',
      value: stats.sharedByMeCount ?? 0,
      subtext: `${stats.activeSharesGranted ?? 0} active recipient grant(s)`,
      icon: ShareOutlinedIcon,
      iconBg: '#ECFDF5',
      iconColor: '#15803D',
      to: '/documents',
    },
  ];

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3.5, md: 5 } }}>
      <Stack spacing={3.5}>
        {/* Executive Welcome Banner */}
        <Card
          sx={{
            p: { xs: 2.5, sm: 3.5 },
            bgcolor: BRAND_TOKENS.aubergine,
            color: '#FFFFFF',
            borderColor: BRAND_TOKENS.deepPlum,
          }}
        >
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', md: 'center' }}
            spacing={2.5}
          >
            <Box>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <Chip
                  icon={
                    <ShieldOutlinedIcon
                      sx={{ fontSize: 14, color: `${BRAND_TOKENS.champagneLime} !important` }}
                    />
                  }
                  label={user?.role === 'ADMIN' ? 'Administrator Workspace' : 'Protected Workspace'}
                  size="small"
                  sx={{
                    bgcolor: BRAND_TOKENS.deepPlum,
                    color: BRAND_TOKENS.champagneLime,
                    border: '1px solid rgba(214, 243, 106, 0.35)',
                    fontWeight: 700,
                  }}
                />
              </Stack>
              <Typography
                variant="h4"
                component="h1"
                sx={{ fontWeight: 700, mb: 0.5, color: '#FFFFFF' }}
              >
                Welcome back, {user?.name}
              </Typography>
              <Typography variant="body1" sx={{ color: '#DED6E6' }}>
                Real-time overview of your private documents, active shares, and security audit trail.
              </Typography>
            </Box>

            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
              <Button
                component={RouterLink}
                to="/upload"
                variant="contained"
                color="secondary"
                startIcon={<UploadFileOutlinedIcon />}
              >
                Upload Document
              </Button>
              <Button
                component={RouterLink}
                to="/documents"
                variant="outlined"
                sx={{
                  color: BRAND_TOKENS.warmIvory,
                  borderColor: 'rgba(232, 225, 235, 0.35)',
                  '&:hover': {
                    borderColor: BRAND_TOKENS.champagneLime,
                    bgcolor: BRAND_TOKENS.deepPlum,
                  },
                }}
              >
                My Documents
              </Button>
              {user?.role === 'ADMIN' && (
                <Button
                  component={RouterLink}
                  to="/admin/audit-verification"
                  variant="outlined"
                  startIcon={<VerifiedUserOutlinedIcon />}
                  sx={{
                    color: BRAND_TOKENS.champagneLime,
                    borderColor: 'rgba(214, 243, 106, 0.45)',
                    '&:hover': {
                      borderColor: BRAND_TOKENS.champagneLime,
                      bgcolor: BRAND_TOKENS.deepPlum,
                    },
                  }}
                >
                  Verify Audit Chain
                </Button>
              )}
            </Stack>
          </Stack>
        </Card>

        {error && <Alert severity="error">{error}</Alert>}

        {/* Metric Cards */}
        <Grid container spacing={2.5}>
          {statCards.map((card) => {
            const IconComp = card.icon;
            return (
              <Grid key={card.label} size={{ xs: 12, sm: 6, md: 3 }}>
                <Card
                  component={RouterLink}
                  to={card.to}
                  sx={{
                    height: '100%',
                    display: 'block',
                    textDecoration: 'none',
                    '&:hover': {
                      borderColor: '#C4B5CD',
                      boxShadow: '0 8px 20px rgba(36, 21, 47, 0.08)',
                    },
                  }}
                >
                  <CardContent sx={{ p: 3 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                      <Typography variant="body2" fontWeight={600} color="text.secondary">
                        {card.label}
                      </Typography>
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: 2,
                          bgcolor: card.iconBg,
                          color: card.iconColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <IconComp fontSize="small" aria-hidden="true" />
                      </Box>
                    </Stack>
                    {loading ? (
                      <>
                        <Skeleton variant="text" width={64} height={44} />
                        <Skeleton variant="text" width="70%" height={18} />
                      </>
                    ) : (
                      <>
                        <Typography
                          variant="h3"
                          className="tabular-nums"
                          sx={{ fontWeight: 700, mb: 0.5, color: BRAND_TOKENS.aubergine }}
                        >
                          {card.value}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {card.subtext}
                        </Typography>
                      </>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            );
          })}

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card sx={{ height: '100%', bgcolor: BRAND_TOKENS.ivoryTinted }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Typography variant="body2" fontWeight={600} color="text.secondary">
                    Quick Access
                  </Typography>
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.aubergine,
                      color: BRAND_TOKENS.champagneLime,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <HistoryOutlinedIcon fontSize="small" aria-hidden="true" />
                  </Box>
                </Stack>
                <Stack spacing={1}>
                  <Button
                    component={RouterLink}
                    to="/documents"
                    size="small"
                    variant="outlined"
                    color="primary"
                    endIcon={<ArrowForwardIcon fontSize="small" />}
                    sx={{ justifyContent: 'space-between', bgcolor: '#FFFFFF' }}
                  >
                    My Documents
                  </Button>
                  <Button
                    component={RouterLink}
                    to="/shared-with-me"
                    size="small"
                    variant="outlined"
                    color="primary"
                    endIcon={<ArrowForwardIcon fontSize="small" />}
                    sx={{ justifyContent: 'space-between', bgcolor: '#FFFFFF' }}
                  >
                    Shared With Me
                  </Button>
                  <Button
                    component={RouterLink}
                    to="/audit-logs"
                    size="small"
                    variant="outlined"
                    color="primary"
                    endIcon={<ArrowForwardIcon fontSize="small" />}
                    sx={{ justifyContent: 'space-between', bgcolor: '#FFFFFF' }}
                  >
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
            <Card sx={{ height: '100%' }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                  <Box>
                    <Typography variant="h6" sx={{ color: BRAND_TOKENS.aubergine }}>
                      Recent Document Activity
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Uploads, views, downloads, updates, shares, and revocations
                    </Typography>
                  </Box>
                  <Button
                    component={RouterLink}
                    to="/documents"
                    size="small"
                    sx={{ color: BRAND_TOKENS.orchidDark }}
                  >
                    Documents
                  </Button>
                </Stack>
                {loading ? (
                  <Stack spacing={1.5}>
                    <Skeleton variant="rounded" height={48} />
                    <Skeleton variant="rounded" height={48} />
                    <Skeleton variant="rounded" height={48} />
                  </Stack>
                ) : recentDocs.length === 0 ? (
                  <Box
                    sx={{
                      py: 4,
                      px: 2,
                      textAlign: 'center',
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.ivoryTinted,
                      border: `1px dashed ${BRAND_TOKENS.border}`,
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      No document activity recorded yet.
                    </Typography>
                  </Box>
                ) : (
                  <List dense disablePadding>
                    {recentDocs.map((event, index) => (
                      <ListItem
                        key={event.id}
                        divider={index < recentDocs.length - 1}
                        sx={{ px: 0, py: 1.25 }}
                      >
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{ color: BRAND_TOKENS.aubergine }}
                              >
                                {event.action}
                              </Typography>
                              <Chip
                                label={event.outcome}
                                size="small"
                                sx={getOutcomeBadgeSx(event.outcome)}
                              />
                            </Stack>
                          }
                          secondary={
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              className="tabular-nums"
                            >
                              {event.document?.title ? `${event.document.title} — ` : ''}
                              {formatDateTime(event.timestamp)}
                            </Typography>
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
            <Card sx={{ height: '100%' }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                  <Box>
                    <Typography variant="h6" sx={{ color: BRAND_TOKENS.aubergine }}>
                      Recent Security Activity
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Sessions, sign-ins, and denied access attempts
                    </Typography>
                  </Box>
                  <Button
                    component={RouterLink}
                    to="/audit-logs"
                    size="small"
                    sx={{ color: BRAND_TOKENS.orchidDark }}
                  >
                    View All
                  </Button>
                </Stack>
                {loading ? (
                  <Stack spacing={1.5}>
                    <Skeleton variant="rounded" height={48} />
                    <Skeleton variant="rounded" height={48} />
                    <Skeleton variant="rounded" height={48} />
                  </Stack>
                ) : recentSec.length === 0 ? (
                  <Box
                    sx={{
                      py: 4,
                      px: 2,
                      textAlign: 'center',
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.ivoryTinted,
                      border: `1px dashed ${BRAND_TOKENS.border}`,
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      No security events recorded yet.
                    </Typography>
                  </Box>
                ) : (
                  <List dense disablePadding>
                    {recentSec.map((event, index) => (
                      <ListItem
                        key={event.id}
                        divider={index < recentSec.length - 1}
                        sx={{ px: 0, py: 1.25 }}
                      >
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                sx={{ color: BRAND_TOKENS.aubergine }}
                              >
                                {event.action}
                              </Typography>
                              <Chip
                                label={event.outcome}
                                size="small"
                                sx={getOutcomeBadgeSx(event.outcome)}
                              />
                            </Stack>
                          }
                          secondary={
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              className="tabular-nums"
                            >
                              {event.actor?.email ? `${event.actor.email} — ` : ''}
                              {formatDateTime(event.timestamp)}
                            </Typography>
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
