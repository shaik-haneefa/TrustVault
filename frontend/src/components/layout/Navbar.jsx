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
        bgcolor: '#24152F',
        borderBottom: '1px solid #352040',
      }}
    >
      <Container maxWidth="lg">
        <Toolbar
          disableGutters
          sx={{
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            minHeight: 70,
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
              color: '#FFFFFF',
              textDecoration: 'none',
            }}
          >
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 2,
                bgcolor: '#352040',
                border: '1px solid rgba(214, 243, 106, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldOutlinedIcon sx={{ fontSize: 20, color: '#D6F36A' }} aria-hidden="true" />
            </Box>
            <Typography variant="h6" component="span" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
              TRUSTVAULT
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
                  icon={<PersonOutlineIcon sx={{ color: '#24152F !important', fontSize: 16 }} />}
                  label={user?.name || 'Profile'}
                  size="small"
                  aria-label="Open User Profile"
                  sx={{
                    bgcolor: '#D6F36A',
                    color: '#24152F',
                    fontWeight: 700,
                    textDecoration: 'none',
                    '&:hover': { bgcolor: '#C8E857' },
                  }}
                />
                <Button
                  component={RouterLink}
                  to="/dashboard"
                  size="small"
                  sx={{ color: '#F7F3EA', '&:hover': { bgcolor: '#352040', color: '#FFFFFF' } }}
                >
                  Dashboard
                </Button>
                <Button
                  component={RouterLink}
                  to="/documents"
                  size="small"
                  sx={{ color: '#F7F3EA', '&:hover': { bgcolor: '#352040', color: '#FFFFFF' } }}
                >
                  My Documents
                </Button>
                <Button
                  component={RouterLink}
                  to="/shared-with-me"
                  size="small"
                  sx={{ color: '#F7F3EA', '&:hover': { bgcolor: '#352040', color: '#FFFFFF' } }}
                >
                  Shared With Me
                </Button>
                <Button
                  component={RouterLink}
                  to="/audit-logs"
                  size="small"
                  sx={{ color: '#F7F3EA', '&:hover': { bgcolor: '#352040', color: '#FFFFFF' } }}
                >
                  Audit Logs
                </Button>
                {user?.role === 'ADMIN' && (
                  <Button
                    component={RouterLink}
                    to="/admin/audit-verification"
                    size="small"
                    sx={{ color: '#D6F36A', '&:hover': { bgcolor: '#352040' } }}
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
                    color: '#F7F3EA',
                    borderColor: 'rgba(232, 225, 235, 0.35)',
                    '&:hover': { borderColor: '#D6F36A', bgcolor: '#352040' },
                  }}
                >
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Button
                  component={RouterLink}
                  to="/login"
                  size="small"
                  sx={{ color: '#F7F3EA', '&:hover': { bgcolor: '#352040', color: '#FFFFFF' } }}
                >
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
