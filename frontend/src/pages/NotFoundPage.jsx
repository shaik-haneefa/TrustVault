import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Container, Typography } from '@mui/material';

export default function NotFoundPage() {
  return (
    <Container maxWidth="sm" sx={{ py: 10, textAlign: 'center' }}>
      <Typography variant="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
        404
      </Typography>
      <Typography variant="h5" sx={{ mb: 1 }}>
        Page Not Found
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        The page you requested does not exist or has moved.
      </Typography>
      <Box>
        <Button component={RouterLink} to="/" variant="contained" color="secondary">
          Return Home
        </Button>
      </Box>
    </Container>
  );
}
