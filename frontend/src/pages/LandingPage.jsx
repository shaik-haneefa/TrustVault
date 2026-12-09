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
  Grid2 as Grid,
  Stack,
  Typography,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import FlashOnOutlinedIcon from '@mui/icons-material/FlashOnOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { checkBackendHealth } from '../services/healthService';

const SECURITY_PILLARS = [
  {
    icon: LockOutlinedIcon,
    title: 'Zero Public File URLs',
    description:
      'Confidential documents stay in private cloud storage and stream only through authenticated backend authorization checks.',
  },
  {
    icon: FlashOnOutlinedIcon,
    title: 'Immediate Revocation',
    description:
      'Every view and download re-checks live database permissions so revoking access denies subsequent requests immediately.',
  },
  {
    icon: VerifiedUserOutlinedIcon,
    title: 'Strict Permission Enforcement',
    description:
      'VIEW-only recipients cannot invoke download endpoints, and only document owners can share, update, or delete files.',
  },
  {
    icon: HistoryOutlinedIcon,
    title: 'Tamper-Evident Audit Trail',
    description:
      'Security events are recorded atomically with server timestamps and cryptographic hash chaining for integrity verification.',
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
    <Box>
      {/* Hero Section */}
      <Box
        sx={{
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          py: { xs: 7, md: 10 },
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <Container maxWidth="lg">
          <Box sx={{ maxWidth: 760 }}>
            <Chip
              label="Enterprise Document Security"
              size="small"
              sx={{
                mb: 2.5,
                bgcolor: 'rgba(37, 99, 235, 0.25)',
                color: '#BFDBFE',
                fontWeight: 600,
              }}
            />
            <Typography
              variant="h1"
              sx={{
                fontSize: { xs: '2.1rem', sm: '2.75rem', md: '3.25rem' },
                lineHeight: 1.15,
                mb: 2.5,
              }}
            >
              Share Confidential Documents With Verifiable Control
            </Typography>
            <Typography
              variant="body1"
              sx={{
                fontSize: { xs: '1rem', md: '1.15rem' },
                color: '#CBD5E1',
                lineHeight: 1.7,
                mb: 3.5,
              }}
            >
              TrustVault enforces backend-first authorization, granular view and download
              permissions, instant access revocation, and a hash-chained audit trail.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {isAuthenticated ? (
                <Button
                  component={RouterLink}
                  to="/dashboard"
                  variant="contained"
                  color="secondary"
                  size="large"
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
                  >
                    Create Account
                  </Button>
                  <Button
                    component={RouterLink}
                    to="/login"
                    variant="outlined"
                    size="large"
                    sx={{
                      color: '#FFFFFF',
                      borderColor: 'rgba(255, 255, 255, 0.4)',
                      '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255, 255, 255, 0.08)' },
                    }}
                  >
                    Sign In
                  </Button>
                </>
              )}
            </Stack>
          </Box>
        </Container>
      </Box>

      {/* Main Content */}
      <Container maxWidth="lg" sx={{ py: { xs: 5, md: 7 } }}>
        {/* Live System Connectivity Card */}
        <Card
          elevation={0}
          sx={{
            mb: 6,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 2.5,
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
              sx={{ mb: 2 }}
            >
              <Box>
                <Typography variant="h6" component="h2">
                  Backend &amp; Database Connectivity
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Live status from <code>GET /api/health</code>
                </Typography>
              </Box>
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
                <CircularProgress size={20} />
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
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <Chip label={`Server: ${health.server}`} color="primary" variant="outlined" />
                  <Chip
                    label={`Database: ${health.database}`}
                    color={health.database === 'connected' ? 'success' : 'warning'}
                    variant="outlined"
                  />
                  <Chip
                    label={`Status: ${health.status}`}
                    color={health.status === 'healthy' ? 'success' : 'warning'}
                    variant="outlined"
                  />
                </Stack>
              </Stack>
            ) : null}
          </CardContent>
        </Card>

        {/* Security Pillars */}
        <Typography variant="h2" sx={{ fontSize: { xs: '1.5rem', md: '1.9rem' }, mb: 1 }}>
          Core Security Architecture
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
          Every security invariant is enforced on the server, independent of client state.
        </Typography>

        <Grid container spacing={3}>
          {SECURITY_PILLARS.map((pillar) => {
            const IconComponent = pillar.icon;
            return (
              <Grid key={pillar.title} size={{ xs: 12, sm: 6 }}>
                <Card
                  elevation={0}
                  sx={{
                    height: '100%',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 2.5,
                  }}
                >
                  <CardContent sx={{ p: 3 }}>
                    <Box
                      sx={{
                        width: 44,
                        height: 44,
                        borderRadius: 2,
                        bgcolor: 'rgba(37, 99, 235, 0.1)',
                        color: 'secondary.main',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        mb: 2,
                      }}
                    >
                      <IconComponent aria-hidden="true" />
                    </Box>
                    <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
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
