import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import GppBadOutlinedIcon from '@mui/icons-material/GppBadOutlined';
import { BRAND_TOKENS } from '../../utils/badgeStyles';

export default function RevokeConfirmDialog({ open, recipientEmail, revoking, onCancel, onConfirm }) {
  return (
    <Dialog
      open={open}
      onClose={revoking ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby="revoke-dialog-title"
      aria-describedby="revoke-dialog-description"
      slotProps={{
        paper: {
          sx: {
            borderRadius: 3,
            border: `1px solid ${BRAND_TOKENS.border}`,
            bgcolor: BRAND_TOKENS.softWhite,
          },
        },
      }}
    >
      <DialogTitle id="revoke-dialog-title" sx={{ pb: 1.5 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box
            sx={{
              width: 42,
              height: 42,
              borderRadius: 2.25,
              bgcolor: '#FEF2F2',
              color: '#B91C1C',
              border: '1px solid #FECACA',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <GppBadOutlinedIcon fontSize="small" />
          </Box>
          <Box>
            <Typography
              variant="h6"
              component="span"
              sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, display: 'block' }}
            >
              Revoke Document Access
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Immediate permission termination
            </Typography>
          </Box>
        </Stack>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ pt: 2.5 }}>
        <Box
          id="revoke-dialog-description"
          sx={{
            p: 2,
            borderRadius: 2.25,
            bgcolor: '#FEF2F2',
            border: '1px solid #FECACA',
          }}
        >
          <Typography variant="body2" sx={{ color: '#7F1D1D', lineHeight: 1.65 }}>
            Immediately revoke access for <strong>{recipientEmail || 'this user'}</strong>? They
            will lose view, download, and edit access on their very next request, while historical
            sharing records remain preserved.
          </Typography>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2.5, pt: 1, gap: 1 }}>
        <Button
          onClick={onCancel}
          disabled={revoking}
          color="inherit"
          variant="outlined"
          sx={{ borderColor: BRAND_TOKENS.border, color: BRAND_TOKENS.slateText }}
        >
          Cancel
        </Button>
        <Button onClick={onConfirm} disabled={revoking} color="error" variant="contained">
          {revoking ? 'Revoking...' : 'Revoke Access'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
