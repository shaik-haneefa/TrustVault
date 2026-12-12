import { Link as RouterLink } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Grid2 as Grid,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import FlashOnOutlinedIcon from '@mui/icons-material/FlashOnOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import DnsOutlinedIcon from '@mui/icons-material/DnsOutlined';
import { checkBackendHealth } from '../services/healthService';
import { BRAND_TOKENS, getStatusBadgeSx } from '../utils/badgeStyles';

const SECURITY_PILLARS = [
  {
    icon: LockOutlinedIcon,
    title: 'Zero Public Storage URLs',
    description:
      'Confidential files stay in private storage and stream solely through authenticated backend authorization paths.',
  },
  {
    icon: VerifiedUserOutlinedIcon,
    title: 'Granular VIEW, DOWNLOAD & EDIT',
    description:
      'Assign least-privilege roles per recipient. EDIT adds safe version uploads without granting share or delete authority.',
  },
  {
    icon: LayersOutlinedIcon,
    title: 'Immutable Version History',
    description:
      'Every replacement upload preserves prior versions with uploader identity, SHA-256 checksums, and conflict protection.',
  },
  {
    icon: FlashOnOutlinedIcon,
    title: 'Instant Revocation & Audit Chain',
    description:
      'Live SQLite permission checks revoke access immediately, backed by an HMAC-SHA256 chained audit trail.',
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await checkBackendHealth();
      setHealth(result);
    } catch (err) {
      setHealth(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  return (
    <Box sx={{ bgcolor: BRAND_TOKENS.warmIvory, minHeight: '100%' }}>
      {/* Hero Section */}
      <Box
        sx={{
          bgcolor: BRAND_TOKENS.aubergine,
          color: '#FFFFFF',
          py: { xs: 7, md: 9.5 },
          borderBottom: `1px solid ${BRAND_TOKENS.deepPlum}`,
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 5 }} alignItems="center">
            <Grid size={{ xs: 12, md: 7 }}>
              <Chip
                icon={
                  <ShieldOutlinedIcon
                    sx={{ fontSize: 16, color: `${BRAND_TOKENS.champagneLime} !important` }}
                  />
                }
                label="Enterprise Document Security"
                size="small"
                sx={{
                  mb: 2.5,
                  bgcolor: BRAND_TOKENS.deepPlum,
                  color: BRAND_TOKENS.champagneLime,
                  border: '1px solid rgba(214, 243, 106, 0.32)',
                  fontWeight: 700,
                }}
              />
              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '2.1rem', sm: '2.85rem', md: '3.25rem' },
                  lineHeight: 1.14,
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  color: '#FFFFFF',
                  mb: 2.5,
                }}
              >
                Share Confidential Documents With Verifiable Control
              </Typography>
              <Typography
                variant="body1"
                sx={{
                  fontSize: { xs: '1rem', md: '1.12rem' },
                  color: '#E2DAE8',
                  lineHeight: 1.7,
                  mb: 4,
                  maxWidth: 620,
                }}
              >
                TrustVault enforces backend-first authorization, granular VIEW, DOWNLOAD, and EDIT
                permissions, immutable version history, instant revocation, and tamper-evident
                audit logs.
              </Typography>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                {isAuthenticated ? (
                  <Button
                    component={RouterLink}
                    to="/dashboard"
                    variant="contained"
                    color="secondary"
                    size="large"
                    endIcon={<ArrowForwardIcon />}
                    sx={{ px: 3.25, py: 1.3 }}
                  >
                    Open Dashboard
                  </Button>
                ) : (
                  <>
                    <Button
                      component={RouterLink}
                      to="/register"
                      variant="contained"
                      color="secondary"
                      size="large"
                      endIcon={<ArrowForwardIcon />}
                      sx={{ px: 3.25, py: 1.3 }}
                    >
                      Create Account
                    </Button>
                    <Button
                      component={RouterLink}
                      to="/login"
                      variant="outlined"
                      size="large"
                      sx={{
                        px: 3.25,
                        py: 1.3,
                        color: BRAND_TOKENS.warmIvory,
                        borderColor: 'rgba(232, 225, 235, 0.35)',
                        '&:hover': {
                          borderColor: BRAND_TOKENS.champagneLime,
                          bgcolor: BRAND_TOKENS.deepPlum,
                        },
                      }}
                    >
                      Sign In
                    </Button>
                  </>
                )}
              </Stack>
            </Grid>

            <Grid size={{ xs: 12, md: 5 }}>
              <Paper
                elevation={0}
                sx={{
                  p: { xs: 3, sm: 3.5 },
                  bgcolor: BRAND_TOKENS.deepPlum,
                  color: '#FFFFFF',
                  borderRadius: 3,
                  border: '1px solid rgba(168, 85, 247, 0.28)',
                }}
              >
                <Typography
                  variant="overline"
                  sx={{
                    color: BRAND_TOKENS.champagneLime,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    display: 'block',
                    mb: 1,
                  }}
                >
                  SECURITY MODEL
                </Typography>
                <Typography variant="h6" sx={{ color: '#FFFFFF', mb: 2 }}>
                  Defense-in-Depth Workspace
                </Typography>

                <Stack spacing={1.75}>
                  <Box
                    sx={{
                      p: 1.75,
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.aubergine,
                      border: '1px solid rgba(232, 225, 235, 0.12)',
                    }}
                  >
                    <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF', mb: 0.75 }}>
                      Role &amp; Permission Hierarchy
                    </Typography>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                      <Chip
                        label="VIEW"
                        size="small"
                        sx={{ bgcolor: '#352040', color: '#E2DAE8', border: '1px solid #533663' }}
                      />
                      <Chip
                        label="DOWNLOAD"
                        size="small"
                        sx={{ bgcolor: '#14532D', color: '#DCFCE7', border: '1px solid #166534' }}
                      />
                      <Chip
                        label="EDIT"
                        size="small"
                        sx={{ bgcolor: '#581C87', color: '#F3E8FF', border: '1px solid #7E22CE' }}
                      />
                      <Chip
                        label="OWNER"
                        size="small"
                        sx={{
                          bgcolor: BRAND_TOKENS.champagneLime,
                          color: BRAND_TOKENS.aubergine,
                          fontWeight: 700,
                        }}
                      />
                    </Stack>
                  </Box>

                  <Divider sx={{ borderColor: 'rgba(232, 225, 235, 0.14)' }} />

                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <HistoryOutlinedIcon
                      fontSize="small"
                      sx={{ color: BRAND_TOKENS.champagneLime }}
                      aria-hidden="true"
                    />
                    <Box>
                      <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF' }}>
                        HMAC-SHA256 Audit Verification
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#C7BED0' }}>
                        Append-only event chain detects tampering, gaps, or reordering.
                      </Typography>
                    </Box>
                  </Stack>

                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <LockOutlinedIcon
                      fontSize="small"
                      sx={{ color: '#C084FC' }}
                      aria-hidden="true"
                    />
                    <Box>
                      <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF' }}>
                        HttpOnly Session &amp; CSRF Protection
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#C7BED0' }}>
                        Zero browser localStorage tokens; persistent SQLite session store.
                      </Typography>
                    </Box>
                  </Stack>
                </Stack>
              </Paper>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Main Content */}
      <Container maxWidth="lg" sx={{ py: { xs: 5, md: 7 } }}>
        {/* Live System Connectivity Card */}
        <Card sx={{ mb: 6 }}>
          <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
              sx={{ mb: 2 }}
            >
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 42,
                    height: 42,
                    borderRadius: 2,
                    bgcolor: BRAND_TOKENS.orchidSoft,
                    color: BRAND_TOKENS.orchidCta,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <DnsOutlinedIcon fontSize="small" aria-hidden="true" />
                </Box>
                <Box>
                  <Typography
                    variant="h6"
                    component="h2"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}
                  >
                    Backend &amp; Database Connectivity
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Live status from <code>GET /api/health</code>
                  </Typography>
                </Box>
              </Stack>
              <Button
                variant="outlined"
                color="primary"
                size="small"
                startIcon={<RefreshIcon />}
                onClick={loadHealth}
                disabled={loading}
              >
                Refresh Status
              </Button>
            </Stack>

            {loading ? (
              <Stack direction="row" alignItems="center" spacing={1.5} sx={{ py: 1 }}>
                <CircularProgress size={20} color="secondary" />
                <Typography variant="body2" color="text.secondary">
                  Checking backend connectivity...
                </Typography>
              </Stack>
            ) : error ? (
              <Alert severity="error">{error}</Alert>
            ) : health ? (
              <Stack spacing={1.5}>
                <Alert severity={health.database === 'connected' ? 'success' : 'warning'}>
                  {health.database === 'connected'
                    ? 'Backend server and SQLite database are connected and healthy.'
                    : `Backend server is running, but database status is "${health.database}". Check SQLITE_DB_PATH in backend/.env.`}
                </Alert>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} flexWrap="wrap" useFlexGap>
                  <Chip
                    label={`Server: ${health.server}`}
                    sx={{
                      bgcolor: BRAND_TOKENS.ivoryTinted,
                      color: BRAND_TOKENS.aubergine,
                      border: `1px solid ${BRAND_TOKENS.border}`,
                      fontWeight: 600,
                    }}
                  />
                  <Chip
                    label={`Database: ${health.database}`}
                    sx={getStatusBadgeSx(health.database === 'connected' ? 'ACTIVE' : 'WARNING')}
                  />
                  <Chip
                    label={`Status: ${health.status}`}
                    sx={getStatusBadgeSx(health.status === 'healthy' ? 'ACTIVE' : 'WARNING')}
                  />
                </Stack>
              </Stack>
            ) : null}
          </CardContent>
        </Card>

        {/* Security Pillars */}
        <Box sx={{ mb: 4 }}>
          <Typography
            variant="h2"
            sx={{
              fontSize: { xs: '1.55rem', md: '1.95rem' },
              fontWeight: 700,
              color: BRAND_TOKENS.aubergine,
              mb: 1,
            }}
          >
            Core Security Architecture
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Every permission rule, version update, revocation, and audit record is enforced on the
            server.
          </Typography>
        </Box>

        <Grid container spacing={3}>
          {SECURITY_PILLARS.map((pillar) => {
            const IconComponent = pillar.icon;
            return (
              <Grid key={pillar.title} size={{ xs: 12, sm: 6 }}>
                <Card
                  sx={{
                    height: '100%',
                    '&:hover': {
                      borderColor: '#C4B5CD',
                      boxShadow: '0 8px 22px rgba(36, 21, 47, 0.08)',
                    },
                  }}
                >
                  <CardContent sx={{ p: 3.25 }}>
                    <Box
                      sx={{
                        width: 44,
                        height: 44,
                        borderRadius: 2,
                        bgcolor: BRAND_TOKENS.aubergine,
                        color: BRAND_TOKENS.champagneLime,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        mb: 2,
                      }}
                    >
                      <IconComponent aria-hidden="true" />
                    </Box>
                    <Typography
                      variant="h6"
                      component="h3"
                      sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, mb: 1 }}
                    >
                      {pillar.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                      {pillar.description}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      </Container>
    </Box>
  );
}
