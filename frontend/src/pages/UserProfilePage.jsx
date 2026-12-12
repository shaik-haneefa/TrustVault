import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  Grid2 as Grid,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/formatters';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function UserProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, color: '#101828', mb: 0.5 }}>
            User Profile
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Account details loaded directly from your server-side session (
            <code>GET /api/auth/me</code>).
          </Typography>
        </Box>

        <Card elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 3, bgcolor: '#FFFFFF' }}>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
              sx={{ mb: 3 }}
            >
              <Stack direction="row" spacing={2} alignItems="center">
                <Avatar
                  sx={{
                    width: 56,
                    height: 56,
                    bgcolor: '#101828',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '1.1rem',
                  }}
                >
                  {getInitials(user?.name, user?.email)}
                </Avatar>
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: '#101828' }}>
                    {user?.name || 'Authenticated User'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {user?.email}
                  </Typography>
                </Box>
              </Stack>

              <Stack direction="row" spacing={1}>
                <Chip
                  icon={<VerifiedUserOutlinedIcon sx={{ fontSize: 15 }} />}
                  label={user?.role}
                  size="small"
                  sx={{
                    fontWeight: 600,
                    bgcolor: user?.role === 'ADMIN' ? '#EFF6FF' : '#F8FAFC',
                    color: user?.role === 'ADMIN' ? '#2563EB' : '#334155',
                    border: '1px solid',
                    borderColor: user?.role === 'ADMIN' ? '#BFDBFE' : '#E2E8F0',
                  }}
                />
                <Chip
                  label={user?.isActive ? 'Active' : 'Inactive'}
                  size="small"
                  sx={{
                    fontWeight: 600,
                    bgcolor: user?.isActive ? '#ECFDF5' : '#FEF2F2',
                    color: user?.isActive ? '#059669' : '#DC2626',
                    border: '1px solid',
                    borderColor: user?.isActive ? '#A7F3D0' : '#FECACA',
                  }}
                />
              </Stack>
            </Stack>

            <Divider sx={{ mb: 3 }} />

            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#101828', mb: 2 }}>
              Account Identity
            </Typography>

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Paper
                  elevation={0}
                  sx={{ p: 1.75, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Full Name
                  </Typography>
                  <Typography variant="body1" fontWeight={600} sx={{ color: '#101828', mt: 0.25 }}>
                    {user?.name}
                  </Typography>
                </Paper>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Paper
                  elevation={0}
                  sx={{ p: 1.75, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Email Address
                  </Typography>
                  <Typography variant="body1" fontWeight={600} sx={{ color: '#101828', mt: 0.25 }}>
                    {user?.email}
                  </Typography>
                </Paper>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Paper
                  elevation={0}
                  sx={{ p: 1.75, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Assigned Role
                  </Typography>
                  <Box sx={{ mt: 0.5 }}>
                    <Chip
                      label={user?.role}
                      color={user?.role === 'ADMIN' ? 'secondary' : 'primary'}
                      size="small"
                      variant="outlined"
                    />
                  </Box>
                </Paper>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Paper
                  elevation={0}
                  sx={{ p: 1.75, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Member Since
                  </Typography>
                  <Typography
                    variant="body2"
                    fontWeight={600}
                    className="tabular-nums"
                    sx={{ color: '#101828', mt: 0.5 }}
                  >
                    {formatDateTime(user?.createdAt)}
                  </Typography>
                </Paper>
              </Grid>
            </Grid>

            <Divider sx={{ my: 3 }} />

            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.5 }}>
              <SecurityOutlinedIcon sx={{ color: '#2563EB' }} />
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#101828' }}>
                Session Security
              </Typography>
            </Stack>
            <Alert severity="info" sx={{ mb: 2.5 }}>
              Authentication uses a server-side SQLite-backed session (<code>HttpOnly</code> cookie)
              paired with an in-memory CSRF token. No credentials or tokens are stored in{' '}
              <code>localStorage</code>.
            </Alert>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button
                component={RouterLink}
                to="/audit-logs"
                variant="outlined"
                startIcon={<HistoryOutlinedIcon />}
              >
                View My Audit Activity
              </Button>
              <Button
                onClick={handleLogout}
                variant="contained"
                color="error"
                startIcon={<LogoutOutlinedIcon />}
              >
                Sign Out Everywhere (Current Session)
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </Container>
  );
}
