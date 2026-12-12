import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Chip, Container, Paper, Stack, Typography } from '@mui/material';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useAuth } from '../context/AuthContext';
import { BRAND_TOKENS } from '../utils/badgeStyles';

export default function NotFoundPage() {
  const { isAuthenticated } = useAuth();

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 } }}>
      <Paper
        elevation={0}
        sx={{
          p: { xs: 4, sm: 5 },
          textAlign: 'center',
          border: `1px solid ${BRAND_TOKENS.border}`,
          borderRadius: 3.5,
          bgcolor: '#FFFFFF',
          boxShadow: '0 12px 32px -12px rgba(36, 21, 47, 0.12)',
        }}
      >
        <Box
          sx={{
            width: 58,
            height: 58,
            borderRadius: 2.5,
            bgcolor: BRAND_TOKENS.aubergine,
            color: BRAND_TOKENS.champagneLime,
            border: `1px solid ${BRAND_TOKENS.deepPlum}`,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            mb: 2,
          }}
        >
          <ShieldOutlinedIcon sx={{ fontSize: 28 }} aria-hidden="true" />
        </Box>
        <Box sx={{ mb: 1.5 }}>
          <Chip
            label="Error 404"
            size="small"
            sx={{
              bgcolor: BRAND_TOKENS.orchidSoft,
              color: BRAND_TOKENS.orchidDark,
              fontWeight: 700,
              border: '1px solid #D8B4FE',
            }}
          />
        </Box>
        <Typography
          variant="h3"
          component="h1"
          sx={{ fontWeight: 800, color: BRAND_TOKENS.aubergine, mb: 1 }}
        >
          Page Not Found
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 3.5, lineHeight: 1.65 }}>
          The page you requested does not exist, may have moved, or requires a different route.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="center">
          <Button
            component={RouterLink}
            to="/"
            variant="contained"
            color="secondary"
            startIcon={<ArrowBackIcon />}
          >
            Return Home
          </Button>
          <Button
            component={RouterLink}
            to={isAuthenticated ? '/dashboard' : '/login'}
            variant="outlined"
            color="primary"
          >
            {isAuthenticated ? 'Open Dashboard' : 'Sign In'}
          </Button>
        </Stack>
      </Paper>
    </Container>
  );
}
