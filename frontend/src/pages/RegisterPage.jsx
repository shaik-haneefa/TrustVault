import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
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
  LinearProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/apiClient';
import { BRAND_TOKENS } from '../utils/badgeStyles';

const PASSWORD_RULES = [
  {
    key: 'length',
    label: '8 to 128 characters',
    test: (pw) => pw.length >= 8 && pw.length <= 128,
  },
  {
    key: 'upper',
    label: 'At least one uppercase letter (A–Z)',
    test: (pw) => /[A-Z]/.test(pw),
  },
  {
    key: 'lower',
    label: 'At least one lowercase letter (a–z)',
    test: (pw) => /[a-z]/.test(pw),
  },
  {
    key: 'number',
    label: 'At least one number (0–9)',
    test: (pw) => /\d/.test(pw),
  },
  {
    key: 'special',
    label: 'At least one special character (!@#$...)',
    test: (pw) => /[^A-Za-z0-9]/.test(pw),
  },
];

function getStrengthMeta(passedCount, hasInput) {
  if (!hasInput) return { label: 'Enter password', color: 'primary', value: 0 };
  if (passedCount <= 2) return { label: 'Weak', color: 'error', value: 30 };
  if (passedCount === 3) return { label: 'Fair', color: 'warning', value: 55 };
  if (passedCount === 4) return { label: 'Good', color: 'secondary', value: 80 };
  return { label: 'Strong', color: 'success', value: 100 };
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ruleStatuses = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(form.password) })),
    [form.password]
  );

  const passedCount = ruleStatuses.filter((r) => r.passed).length;
  const strength = getStrengthMeta(passedCount, form.password.length > 0);
  const passwordsMatch =
    form.confirmPassword.length > 0 && form.password === form.confirmPassword;

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setError('Full Name must be between 2 and 80 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(form.password)) {
      setError(
        'Password must be 8-128 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
      });
      navigate('/login', {
        replace: true,
        state: { registeredEmail: form.email.trim().toLowerCase() },
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Registration failed. Please check your inputs.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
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
                label="Security-First Onboarding"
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
                Private Storage Built for Strict Access Control
              </Typography>
              <Typography variant="body2" sx={{ color: '#DED6E6', lineHeight: 1.65 }}>
                Your account credentials are hashed with adaptive bcrypt before storage, and every
                shared file remains protected behind server-side authorization.
              </Typography>
            </Box>

            <Stack spacing={2.25} sx={{ mt: 4 }}>
              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <Box
                  sx={{
                    p: 0.75,
                    borderRadius: 1.5,
                    bgcolor: BRAND_TOKENS.deepPlum,
                    color: BRAND_TOKENS.champagneLime,
                    display: 'flex',
                  }}
                >
                  <LockOutlinedIcon fontSize="small" aria-hidden="true" />
                </Box>
                <Box>
                  <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF' }}>
                    Least-Privilege Default
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#C7BED0' }}>
                    New accounts receive standard USER access with strict role isolation.
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <Box
                  sx={{
                    p: 0.75,
                    borderRadius: 1.5,
                    bgcolor: BRAND_TOKENS.deepPlum,
                    color: BRAND_TOKENS.champagneLime,
                    display: 'flex',
                  }}
                >
                  <VerifiedUserOutlinedIcon fontSize="small" aria-hidden="true" />
                </Box>
                <Box>
                  <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF' }}>
                    Granular Share &amp; Instant Revoke
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#C7BED0' }}>
                    Grant VIEW, DOWNLOAD, or EDIT access and revoke permissions at any moment.
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <Box
                  sx={{
                    p: 0.75,
                    borderRadius: 1.5,
                    bgcolor: BRAND_TOKENS.deepPlum,
                    color: BRAND_TOKENS.champagneLime,
                    display: 'flex',
                  }}
                >
                  <HistoryOutlinedIcon fontSize="small" aria-hidden="true" />
                </Box>
                <Box>
                  <Typography variant="body2" fontWeight={600} sx={{ color: '#FFFFFF' }}>
                    Cryptographic Audit Logs
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#C7BED0' }}>
                    Every sensitive document event is sequenced and chained for verification.
                  </Typography>
                </Box>
              </Stack>
            </Stack>
          </Grid>

          {/* Right Registration Form */}
          <Grid size={{ xs: 12, md: 7 }} sx={{ bgcolor: '#FFFFFF' }}>
            <Box
              sx={{
                p: { xs: 3, sm: 5 },
                maxWidth: 500,
                mx: 'auto',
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
                    <LockOutlinedIcon fontSize="small" aria-hidden="true" />
                  </Box>
                  <Typography
                    variant="h5"
                    component="h1"
                    sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine }}
                  >
                    Create your TrustVault account
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Register to securely manage and share confidential documents.
                </Typography>
              </Stack>

              {error && (
                <Alert severity="error" sx={{ mb: 2.5 }}>
                  {error}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Stack spacing={2.25}>
                  <TextField
                    label="Full Name"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    required
                    fullWidth
                    autoComplete="name"
                  />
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
                    autoComplete="new-password"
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

                  {/* Live Password Policy Checklist & Strength Indicator */}
                  <Box
                    sx={{
                      p: 1.75,
                      borderRadius: 2,
                      bgcolor: BRAND_TOKENS.ivoryTinted,
                      border: `1px solid ${BRAND_TOKENS.border}`,
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 1 }}
                    >
                      <Typography variant="caption" fontWeight={600} color="text.secondary">
                        Password Requirements
                      </Typography>
                      {form.password.length > 0 && (
                        <Typography
                          variant="caption"
                          fontWeight={700}
                          color={
                            strength.color === 'secondary'
                              ? 'secondary.main'
                              : `${strength.color}.main`
                          }
                        >
                          {strength.label}
                        </Typography>
                      )}
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={strength.value}
                      color={strength.color}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                        mb: 1.25,
                        bgcolor: BRAND_TOKENS.border,
                      }}
                    />
                    <Stack spacing={0.5}>
                      {ruleStatuses.map((rule) => (
                        <Stack
                          key={rule.key}
                          direction="row"
                          spacing={0.85}
                          alignItems="center"
                        >
                          {rule.passed ? (
                            <CheckCircleOutlineIcon
                              sx={{ fontSize: 15, color: 'success.main' }}
                              aria-hidden="true"
                            />
                          ) : (
                            <RadioButtonUncheckedIcon
                              sx={{ fontSize: 15, color: BRAND_TOKENS.mutedText }}
                              aria-hidden="true"
                            />
                          )}
                          <Typography
                            variant="caption"
                            sx={{
                              color: rule.passed ? 'success.dark' : 'text.secondary',
                              fontWeight: rule.passed ? 600 : 400,
                            }}
                          >
                            {rule.label}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </Box>

                  <TextField
                    label="Confirm Password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={handleChange}
                    required
                    fullWidth
                    autoComplete="new-password"
                    helperText={
                      form.confirmPassword.length > 0
                        ? passwordsMatch
                          ? 'Confirmation matches.'
                          : 'Must match the password entered above.'
                        : ''
                    }
                    FormHelperTextProps={{
                      sx: {
                        color: passwordsMatch ? 'success.main' : 'error.main',
                        fontWeight: 500,
                      },
                    }}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            edge="end"
                            size="small"
                            aria-label={
                              showConfirmPassword
                                ? 'Hide confirmation characters'
                                : 'Reveal confirmation characters'
                            }
                          >
                            {showConfirmPassword ? (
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
                    {submitting ? 'Creating Account...' : 'Create Account'}
                  </Button>
                </Stack>
              </Box>

              <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 3 }}>
                Already have an account?{' '}
                <Link
                  component={RouterLink}
                  to="/login"
                  underline="hover"
                  fontWeight={600}
                  sx={{ color: BRAND_TOKENS.orchidDark }}
                >
                  Sign in
                </Link>
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Card>
    </Container>
  );
}
