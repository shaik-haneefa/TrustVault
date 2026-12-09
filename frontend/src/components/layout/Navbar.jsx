import { AppBar, Box, Button, Chip, Container, Stack, Toolbar, Typography } from '@mui/material';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AppBar
      position="static"
      elevation={0}
      sx={{
        bgcolor: 'primary.main',
        borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
      }}
    >
      <Container maxWidth="lg">
        <Toolbar
          disableGutters
          sx={{
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            minHeight: 68,
            py: { xs: 1, md: 0.5 },
            gap: 1.5,
          }}
        >
          <Box
            component={RouterLink}
            to="/"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              color: 'primary.contrastText',
              textDecoration: 'none',
            }}
          >
            <ShieldOutlinedIcon sx={{ fontSize: 28, color: '#60A5FA' }} aria-hidden="true" />
            <Typography variant="h6" component="span" sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
              TrustVault
            </Typography>
          </Box>

          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            useFlexGap
            sx={{ flexWrap: 'wrap', justifyContent: { xs: 'flex-start', md: 'flex-end' } }}
          >
            {isAuthenticated ? (
              <>
                <Chip
                  component={RouterLink}
                  to="/profile"
                  clickable
                  icon={<PersonOutlineIcon sx={{ color: '#DBEAFE !important', fontSize: 16 }} />}
                  label={user?.name || 'Profile'}
                  size="small"
                  aria-label="Open User Profile"
                  sx={{
                    bgcolor: 'rgba(96, 165, 250, 0.16)',
                    color: '#DBEAFE',
                    fontWeight: 600,
                    textDecoration: 'none',
                    '&:hover': { bgcolor: 'rgba(96, 165, 250, 0.28)' },
                  }}
                />
                <Button component={RouterLink} to="/dashboard" color="inherit" size="small">
                  Dashboard
                </Button>
                <Button component={RouterLink} to="/documents" color="inherit" size="small">
                  My Documents
                </Button>
                <Button component={RouterLink} to="/shared-with-me" color="inherit" size="small">
                  Shared With Me
                </Button>
                <Button component={RouterLink} to="/audit-logs" color="inherit" size="small">
                  Audit Logs
                </Button>
                {user?.role === 'ADMIN' && (
                  <Button
                    component={RouterLink}
                    to="/admin/audit-verification"
                    color="inherit"
                    size="small"
                  >
                    Verify Chain
                  </Button>
                )}
                <Button
                  component={RouterLink}
                  to="/upload"
                  variant="contained"
                  color="secondary"
                  size="small"
                >
                  Upload
                </Button>
                <Button
                  onClick={handleLogout}
                  variant="outlined"
                  size="small"
                  sx={{
                    color: '#FFFFFF',
                    borderColor: 'rgba(255, 255, 255, 0.35)',
                    '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.08)' },
                  }}
                >
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Button component={RouterLink} to="/login" color="inherit" size="small">
                  Sign In
                </Button>
                <Button
                  component={RouterLink}
                  to="/register"
                  variant="contained"
                  color="secondary"
                  size="small"
                >
                  Register
                </Button>
              </>
            )}
          </Stack>
        </Toolbar>
      </Container>
    </AppBar>
  );
}
