import { useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Avatar,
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
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import { useAuth } from '../../context/AuthContext';

const DRAWER_WIDTH = 260;

function getPageHeaderTitle(pathname) {
  if (pathname === '/dashboard') return 'Security Overview';
  if (pathname === '/upload') return 'Upload Document';
  if (pathname === '/documents') return 'My Documents';
  if (pathname === '/shared-with-me') return 'Shared With Me';
  if (pathname.endsWith('/permissions')) return 'Manage Permissions';
  if (pathname.endsWith('/view')) return 'Secure Document Viewer';
  if (pathname.startsWith('/documents/')) return 'Document Details';
  if (pathname === '/audit-logs') return 'Audit Logs';
  if (pathname === '/profile') return 'Account & Session';
  if (pathname === '/admin/audit-verification') return 'Audit Chain Verification';
  return 'Secure Document Workspace';
}

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function MainLayout({ children }) {
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const workspaceItems = [
    { label: 'Dashboard', to: '/dashboard', icon: DashboardOutlinedIcon },
    { label: 'Upload Document', to: '/upload', icon: UploadFileOutlinedIcon },
    { label: 'My Documents', to: '/documents', icon: FolderOutlinedIcon },
    { label: 'Shared With Me', to: '/shared-with-me', icon: FolderSharedOutlinedIcon },
  ];

  const securityItems = [{ label: 'Audit Logs', to: '/audit-logs', icon: HistoryOutlinedIcon }];

  if (user?.role === 'ADMIN') {
    securityItems.push({
      label: 'Integrity Verify',
      to: '/admin/audit-verification',
      icon: VerifiedUserOutlinedIcon,
    });
  }

  const accountItems = [{ label: 'User Profile', to: '/profile', icon: PersonOutlineIcon }];

  const navSections = [
    { heading: 'Workspace', items: workspaceItems },
    { heading: 'Security & Audit', items: securityItems },
    { heading: 'Account', items: accountItems },
  ];

  const renderNavSection = ({ heading, items }) => (
    <Box key={heading} sx={{ mb: 2.25 }}>
      <Typography
        variant="overline"
        sx={{
          px: 1.5,
          pb: 0.75,
          display: 'block',
          fontSize: '0.68rem',
          fontWeight: 700,
          letterSpacing: '0.09em',
          color: '#A79BB3',
        }}
      >
        {heading}
      </Typography>
      <List disablePadding>
        {items.map((item) => {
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
                py: 0.95,
                px: 1.5,
                color: active ? '#FFFFFF' : '#E2DAE8',
                bgcolor: active ? '#352040' : 'transparent',
                borderLeft: active ? '3px solid #D6F36A' : '3px solid transparent',
                transition: 'background-color 150ms ease, color 150ms ease',
                '&.Mui-selected': {
                  bgcolor: '#352040',
                },
                '&.Mui-selected:hover': {
                  bgcolor: '#41284F',
                },
                '&:hover': {
                  bgcolor: 'rgba(168, 85, 247, 0.14)',
                  color: '#FFFFFF',
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 34, color: active ? '#D6F36A' : '#C2B7CE' }}>
                <IconComponent fontSize="small" aria-hidden="true" />
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{
                  fontSize: '0.885rem',
                  fontWeight: active ? 600 : 500,
                }}
              />
            </ListItemButton>
          );
        })}
      </List>
    </Box>
  );

  const drawerContent = (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: '#24152F',
        color: '#FFFFFF',
        borderRight: '1px solid #352040',
      }}
    >
      <Toolbar sx={{ px: 2.25, minHeight: 70 }}>
        <Box
          component={RouterLink}
          to="/"
          onClick={() => setMobileOpen(false)}
          sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: '#FFFFFF' }}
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
          <Box>
            <Typography
              variant="subtitle1"
              sx={{ fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em' }}
            >
              TRUSTVAULT
            </Typography>
            <Typography variant="caption" sx={{ color: '#C7BED0', fontSize: '0.68rem' }}>
              Zero-Trust Document Vault
            </Typography>
          </Box>
        </Box>
      </Toolbar>
      <Divider sx={{ borderColor: '#352040' }} />

      <Box sx={{ px: 1.25, py: 2.25, flex: 1, overflowY: 'auto' }}>
        {navSections.map(renderNavSection)}
      </Box>

      <Divider sx={{ borderColor: '#352040' }} />
      <Box sx={{ p: 1.5 }}>
        <Box
          component={RouterLink}
          to="/profile"
          onClick={() => setMobileOpen(false)}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            p: 1,
            borderRadius: 2,
            border: '1px solid transparent',
            transition: 'background-color 150ms ease, border-color 150ms ease',
            '&:hover': {
              bgcolor: '#352040',
              borderColor: 'rgba(168, 85, 247, 0.3)',
            },
          }}
        >
          <Avatar
            sx={{
              width: 34,
              height: 34,
              bgcolor: '#9333EA',
              color: '#FFFFFF',
              fontSize: '0.8rem',
              fontWeight: 700,
            }}
          >
            {getInitials(user?.name)}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" fontWeight={600} noWrap sx={{ color: '#FFFFFF' }}>
              {user?.name}
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: '#C7BED0', display: 'block' }}>
              {user?.email}
            </Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );

  if (!isAuthenticated) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          bgcolor: 'background.default',
        }}
      >
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            bgcolor: '#24152F',
            borderBottom: '1px solid #352040',
          }}
        >
          <Container maxWidth="lg">
            <Toolbar disableGutters sx={{ justifyContent: 'space-between', minHeight: 70 }}>
              <Box
                component={RouterLink}
                to="/"
                sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: '#FFFFFF' }}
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
                <Typography
                  variant="h6"
                  component="span"
                  sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}
                >
                  TRUSTVAULT
                </Typography>
              </Box>
              <Stack direction="row" spacing={1.25} alignItems="center">
                <Button
                  component={RouterLink}
                  to="/login"
                  size="small"
                  sx={{
                    color: '#F7F3EA',
                    '&:hover': { bgcolor: '#352040', color: '#FFFFFF' },
                  }}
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
              </Stack>
            </Toolbar>
          </Container>
        </AppBar>
        <Box component="main" sx={{ flex: 1 }}>
          {children}
        </Box>
        <Box
          component="footer"
          sx={{
            py: 3,
            borderTop: '1px solid #E8E1EB',
            bgcolor: '#FFFFFF',
          }}
        >
          <Container maxWidth="lg">
            <Typography variant="body2" sx={{ color: '#5E5466' }} align="center">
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
          bgcolor: 'rgba(247, 243, 234, 0.92)',
          backdropFilter: 'blur(8px)',
          color: '#24152F',
          borderBottom: '1px solid #E8E1EB',
        }}
      >
        <Toolbar sx={{ justifyContent: 'space-between', minHeight: 70, px: { xs: 2, sm: 3 } }}>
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
            <Typography variant="subtitle1" fontWeight={700} sx={{ color: '#24152F' }}>
              {getPageHeaderTitle(location.pathname)}
            </Typography>
          </Stack>

          <Stack direction="row" spacing={1.25} alignItems="center">
            <Button
              component={RouterLink}
              to="/upload"
              variant="contained"
              color="secondary"
              size="small"
              startIcon={<AddOutlinedIcon />}
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              Upload
            </Button>
            <Chip
              component={RouterLink}
              to="/profile"
              clickable
              label={`${user?.name} (${user?.role})`}
              size="small"
              sx={{
                display: { xs: 'none', sm: 'inline-flex' },
                bgcolor: user?.role === 'ADMIN' ? '#24152F' : '#F5EFF7',
                color: user?.role === 'ADMIN' ? '#D6F36A' : '#24152F',
                border: '1px solid',
                borderColor: user?.role === 'ADMIN' ? '#352040' : '#E8E1EB',
                fontWeight: 600,
              }}
            />
            <Button
              onClick={handleLogout}
              variant="outlined"
              color="primary"
              size="small"
              startIcon={<LogoutOutlinedIcon fontSize="small" />}
            >
              Logout
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

      <Box
        component="nav"
        sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}
        aria-label="Primary navigation"
      >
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
        <Toolbar sx={{ minHeight: 70 }} />
        <Box component="main" sx={{ flex: 1 }}>
          {children}
        </Box>
        <Box
          component="footer"
          sx={{
            py: 2.5,
            px: 3,
            borderTop: '1px solid #E8E1EB',
            bgcolor: '#FFFFFF',
          }}
        >
          <Typography variant="body2" sx={{ color: '#5E5466' }} align="center">
            TrustVault — Secure Document Sharing &amp; Tamper-Evident Audit Platform
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
