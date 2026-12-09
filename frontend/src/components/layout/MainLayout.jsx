import { useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { useAuth } from '../../context/AuthContext';

const DRAWER_WIDTH = 248;

export default function MainLayout({ children }) {
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const navItems = [
    { label: 'Dashboard', to: '/dashboard', icon: DashboardOutlinedIcon },
    { label: 'Upload Document', to: '/upload', icon: UploadFileOutlinedIcon },
    { label: 'My Documents', to: '/documents', icon: FolderOutlinedIcon },
    { label: 'Shared With Me', to: '/shared-with-me', icon: FolderSharedOutlinedIcon },
    { label: 'Audit Logs', to: '/audit-logs', icon: HistoryOutlinedIcon },
    { label: 'User Profile', to: '/profile', icon: PersonOutlineIcon },
  ];

  if (user?.role === 'ADMIN') {
    navItems.push({
      label: 'Integrity Verify',
      to: '/admin/audit-verification',
      icon: VerifiedUserOutlinedIcon,
    });
  }

  const drawerContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: '#0F172A', color: '#F8FAFC' }}>
      <Toolbar sx={{ gap: 1.25, px: 2.5, minHeight: 68 }}>
        <ShieldOutlinedIcon sx={{ fontSize: 28, color: '#60A5FA' }} aria-hidden="true" />
        <Typography variant="h6" sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
          TrustVault
        </Typography>
      </Toolbar>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />
      <List sx={{ px: 1.5, py: 2, flex: 1 }}>
        {navItems.map((item) => {
          const IconComponent = item.icon;
          const active =
            location.pathname === item.to ||
            (item.to === '/documents' &&
              location.pathname.startsWith('/documents/') &&
              !location.pathname.startsWith('/shared'));
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={active}
              onClick={() => setMobileOpen(false)}
              sx={{
                borderRadius: 2,
                mb: 0.5,
                color: active ? '#FFFFFF' : '#CBD5E1',
                bgcolor: active ? 'rgba(37, 99, 235, 0.28)' : 'transparent',
                '&.Mui-selected': {
                  bgcolor: 'rgba(37, 99, 235, 0.32)',
                },
                '&.Mui-selected:hover': {
                  bgcolor: 'rgba(37, 99, 235, 0.42)',
                },
                '&:hover': {
                  bgcolor: 'rgba(255, 255, 255, 0.08)',
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 38, color: active ? '#60A5FA' : '#94A3B8' }}>
                <IconComponent fontSize="small" aria-hidden="true" />
              </ListItemIcon>
              <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: '0.92rem', fontWeight: active ? 600 : 500 }} />
            </ListItemButton>
          );
        })}
      </List>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />
      <Box sx={{ p: 2 }}>
        <Typography variant="caption" sx={{ color: '#94A3B8', display: 'block' }}>
          Signed in as
        </Typography>
        <Typography variant="body2" fontWeight={600} noWrap>
          {user?.name}
        </Typography>
        <Typography variant="caption" sx={{ color: '#CBD5E1', display: 'block' }} noWrap>
          {user?.email}
        </Typography>
      </Box>
    </Box>
  );

  if (!isAuthenticated) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <AppBar
          position="static"
          elevation={0}
          sx={{ bgcolor: 'primary.main', borderBottom: '1px solid rgba(255, 255, 255, 0.12)' }}
        >
          <Container maxWidth="lg">
            <Toolbar disableGutters sx={{ justifyContent: 'space-between', minHeight: 68 }}>
              <Box
                component={RouterLink}
                to="/"
                sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: 'primary.contrastText' }}
              >
                <ShieldOutlinedIcon sx={{ fontSize: 28, color: '#60A5FA' }} aria-hidden="true" />
                <Typography variant="h6" component="span" sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
                  TrustVault
                </Typography>
              </Box>
              <Stack direction="row" spacing={1.25} alignItems="center">
                <Button component={RouterLink} to="/login" color="inherit" size="small">
                  Sign In
                </Button>
                <Button component={RouterLink} to="/register" variant="contained" color="secondary" size="small">
                  Register
                </Button>
              </Stack>
            </Toolbar>
          </Container>
        </AppBar>
        <Box component="main" sx={{ flex: 1 }}>
          {children}
        </Box>
        <Box component="footer" sx={{ py: 3, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Container maxWidth="lg">
            <Typography variant="body2" color="text.secondary" align="center">
              TrustVault — Secure Document Sharing &amp; Tamper-Evident Audit Platform
            </Typography>
          </Container>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          bgcolor: '#FFFFFF',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Toolbar sx={{ justifyContent: 'space-between', minHeight: 68 }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <IconButton
              color="inherit"
              edge="start"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Open navigation menu"
              sx={{ display: { md: 'none' } }}
            >
              <MenuIcon />
            </IconButton>
            <Typography variant="subtitle1" fontWeight={600} sx={{ display: { xs: 'none', sm: 'block' } }}>
              Secure Document Workspace
            </Typography>
          </Stack>

          <Stack direction="row" spacing={1.5} alignItems="center">
            <Chip
              label={`${user?.name} (${user?.role})`}
              size="small"
              color={user?.role === 'ADMIN' ? 'secondary' : 'primary'}
              variant="outlined"
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            />
            <Button onClick={handleLogout} variant="outlined" color="primary" size="small">
              Logout
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }} aria-label="Primary navigation">
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH, borderRight: 0 },
          }}
        >
          {drawerContent}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH, borderRight: 0 },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Toolbar sx={{ minHeight: 68 }} />
        <Box component="main" sx={{ flex: 1 }}>
          {children}
        </Box>
        <Box component="footer" sx={{ py: 2.5, px: 3, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="body2" color="text.secondary" align="center">
            TrustVault — Secure Document Sharing &amp; Tamper-Evident Audit Platform
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
