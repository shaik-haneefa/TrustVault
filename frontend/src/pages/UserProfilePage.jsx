import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  Grid2 as Grid,
  Stack,
  Typography,
} from '@mui/material';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/formatters';

export default function UserProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <Container maxWidth="md" sx={{ py: { xs: 4, md: 5 } }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
            User Profile
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Account details loaded directly from your server-side session (<code>GET /api/auth/me</code>).
          </Typography>
        </Box>

        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2.5 }}>
              <PersonOutlineIcon color="secondary" />
              <Typography variant="h6">Account Identity</Typography>
            </Stack>

            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Full Name
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {user?.name}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Email Address
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {user?.email}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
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
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Account Status
                </Typography>
                <Box sx={{ mt: 0.5 }}>
                  <Chip
                    label={user?.isActive ? 'Active' : 'Inactive'}
                    color={user?.isActive ? 'success' : 'error'}
                    size="small"
                    variant="outlined"
                  />
                </Box>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Member Since
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {formatDateTime(user?.createdAt)}
                </Typography>
              </Grid>
            </Grid>

            <Divider sx={{ my: 3 }} />

            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1.5 }}>
              <SecurityOutlinedIcon color="secondary" />
              <Typography variant="h6">Session Security</Typography>
            </Stack>
            <Alert severity="info" sx={{ mb: 2.5 }}>
              Authentication uses a server-side SQLite-backed session (`HttpOnly` cookie) paired with an
              in-memory CSRF token. No credentials or tokens are stored in <code>localStorage</code>.
            </Alert>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button component={RouterLink} to="/audit-logs" variant="outlined">
                View My Audit Activity
              </Button>
              <Button onClick={handleLogout} variant="contained" color="error">
                Sign Out Everywhere (Current Session)
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </Container>
  );
}
