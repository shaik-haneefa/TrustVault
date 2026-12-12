import { useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Container,
  Grid2 as Grid,
  IconButton,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/apiClient';
import { BRAND_TOKENS } from '../utils/badgeStyles';

const SECURITY_HIGHLIGHTS = [
  {
    icon: LockOutlinedIcon,
    title: 'Stateful Server-Side Sessions',
    text: 'HttpOnly cookies backed by SQLite storage with CSRF validation on every mutation.',
  },
  {
    icon: VerifiedUserOutlinedIcon,
    title: 'Live Backend Authorization',
    text: 'Every document view, download, version update, and revocation is enforced dynamically.',
  },
  {
    icon: HistoryOutlinedIcon,
    title: 'Tamper-Evident Audit Chain',
    text: 'Security events are linked with cryptographic HMAC-SHA256 hashes.',
  },
];

export default function LoginPage() {
  const { login, sessionMessage, clearSessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const registeredEmail = location.state?.registeredEmail || '';
  const rawFrom = location.state?.from;
  const redirectTo =
    typeof rawFrom === 'string' &&
    rawFrom.startsWith('/') &&
    !rawFrom.startsWith('//') &&
    !rawFrom.startsWith('/\\')
      ? rawFrom
      : '/dashboard';

  const [form, setForm] = useState({
    email: registeredEmail,
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    clearSessionMessage();
    setSubmitting(true);

    try {
      await login({
        email: form.email,
        password: form.password,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 7 } }}>
      <Card
        sx={{
          overflow: 'hidden',
          borderRadius: 3.5,
          border: `1px solid ${BRAND_TOKENS.border}`,
          boxShadow: '0 16px 38px -14px rgba(36, 21, 47, 0.16)',
        }}
      >
        <Grid container>
          {/* Left Security Showcase Panel (Desktop) */}
          <Grid
            size={{ xs: 12, md: 5 }}
            sx={{
              display: { xs: 'none', md: 'flex' },
              flexDirection: 'column',
              justifyContent: 'space-between',
              bgcolor: BRAND_TOKENS.aubergine,
              color: '#FFFFFF',
              p: 5,
              borderRight: `1px solid ${BRAND_TOKENS.deepPlum}`,
            }}
          >
            <Box>
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 4 }}>
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 2,
                    bgcolor: BRAND_TOKENS.deepPlum,
                    border: '1px solid rgba(214, 243, 106, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ShieldOutlinedIcon
                    sx={{ color: BRAND_TOKENS.champagneLime, fontSize: 22 }}
                    aria-hidden="true"
                  />
                </Box>
                <Typography
                  variant="h6"
                  sx={{ fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.02em' }}
                >
                  TRUSTVAULT
                </Typography>
              </Stack>

              <Chip
                label="Zero-Trust Document Vault"
                size="small"
                sx={{
                  mb: 2,
                  bgcolor: BRAND_TOKENS.deepPlum,
                  color: BRAND_TOKENS.champagneLime,
                  border: '1px solid rgba(214, 243, 106, 0.3)',
                  fontWeight: 700,
                }}
              />
              <Typography
                variant="h4"
                sx={{ fontWeight: 700, mb: 1.5, color: '#FFFFFF', lineHeight: 1.2 }}
              >
                Controlled Access for Confidential Files
              </Typography>
              <Typography variant="body2" sx={{ color: '#DED6E6', lineHeight: 1.65 }}>
                Authenticate into your private workspace to share documents with granular
                permissions, version history, and verifiable audit records.
              </Typography>
            </Box>

            <Stack spacing={2.25} sx={{ mt: 5 }}>
              {SECURITY_HIGHLIGHTS.map((item) => {
                const IconComp = item.icon;
                return (
                  <Stack key={item.title} direction="row" spacing={1.5} alignItems="flex-start">
                    <Box
                      sx={{
                        mt: 0.25,
                        p: 0.8,
                        borderRadius: 1.5,
                        bgcolor: BRAND_TOKENS.deepPlum,
                        color: BRAND_TOKENS.champagneLime,
                        display: 'flex',
                      }}
                    >
                      <IconComp fontSize="small" aria-hidden="true" />
                    </Box>
                    <Box>
                      <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF' }}>
                        {item.title}
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#C7BED0', lineHeight: 1.5 }}>
                        {item.text}
                      </Typography>
                    </Box>
                  </Stack>
                );
              })}
            </Stack>
          </Grid>

          {/* Right Sign-In Form */}
          <Grid size={{ xs: 12, md: 7 }} sx={{ bgcolor: '#FFFFFF' }}>
            <Box
              sx={{
                p: { xs: 3, sm: 5 },
                maxWidth: 480,
                mx: 'auto',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
              }}
            >
              <Stack spacing={1} sx={{ mb: 3 }}>
                <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.5 }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.aubergine,
                      color: BRAND_TOKENS.champagneLime,
                      display: { xs: 'flex', md: 'none' },
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ShieldOutlinedIcon fontSize="small" aria-hidden="true" />
                  </Box>
                  <Typography
                    variant="h5"
                    component="h1"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}
                  >
                    Sign in to TrustVault
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Access is protected by server-side sessions and CSRF verification.
                </Typography>
              </Stack>

              {registeredEmail && (
                <Alert severity="success" sx={{ mb: 2.5 }}>
                  Account created successfully. Please sign in to continue.
                </Alert>
              )}

              {sessionMessage && (
                <Alert severity="warning" sx={{ mb: 2.5 }}>
                  {sessionMessage}
                </Alert>
              )}

              {error && (
                <Alert severity="error" sx={{ mb: 2.5 }}>
                  {error}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Stack spacing={2.25}>
                  <TextField
                    label="Email Address"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    required
                    fullWidth
                    autoComplete="email"
                  />
                  <TextField
                    label="Password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={handleChange}
                    required
                    fullWidth
                    autoComplete="current-password"
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            onClick={() => setShowPassword((prev) => !prev)}
                            edge="end"
                            size="small"
                            aria-label={
                              showPassword ? 'Hide secret characters' : 'Reveal secret characters'
                            }
                          >
                            {showPassword ? (
                              <VisibilityOffOutlinedIcon fontSize="small" />
                            ) : (
                              <VisibilityOutlinedIcon fontSize="small" />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    }}
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    color="secondary"
                    size="large"
                    disabled={submitting}
                    fullWidth
                    sx={{ py: 1.25 }}
                  >
                    {submitting ? 'Signing In...' : 'Sign In'}
                  </Button>
                </Stack>
              </Box>

              <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 3 }}>
                Need an account?{' '}
                <Link
                  component={RouterLink}
                  to="/register"
                  underline="hover"
                  fontWeight={600}
                  sx={{ color: BRAND_TOKENS.orchidDark }}
                >
                  Create one
                </Link>
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Card>
    </Container>
  );
}
