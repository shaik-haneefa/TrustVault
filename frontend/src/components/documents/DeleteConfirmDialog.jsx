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
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { BRAND_TOKENS } from '../../utils/badgeStyles';

export default function DeleteConfirmDialog({ open, documentTitle, deleting, onCancel, onConfirm }) {
  return (
    <Dialog
      open={open}
      onClose={deleting ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-description"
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
      <DialogTitle id="delete-dialog-title" sx={{ pb: 1.5 }}>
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
            <WarningAmberOutlinedIcon fontSize="small" />
          </Box>
          <Box>
            <Typography
              variant="h6"
              component="span"
              sx={{ fontWeight: 700, color: BRAND_TOKENS.aubergine, display: 'block' }}
            >
              Delete Document
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Permanent, irreversible action
            </Typography>
          </Box>
        </Stack>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ pt: 2.5 }}>
        <Box
          id="delete-dialog-description"
          sx={{
            p: 2,
            borderRadius: 2.25,
            bgcolor: '#FEF2F2',
            border: '1px solid #FECACA',
          }}
        >
          <Typography variant="body2" sx={{ color: '#7F1D1D', lineHeight: 1.65 }}>
            Are you sure you want to permanently delete{' '}
            <strong>{documentTitle || 'this document'}</strong>? Its private file objects will be
            removed from storage and this action cannot be undone.
          </Typography>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2.5, pt: 1, gap: 1 }}>
        <Button
          onClick={onCancel}
          disabled={deleting}
          color="inherit"
          variant="outlined"
          sx={{ borderColor: BRAND_TOKENS.border, color: BRAND_TOKENS.slateText }}
        >
          Cancel
        </Button>
        <Button onClick={onConfirm} disabled={deleting} color="error" variant="contained">
          {deleting ? 'Deleting...' : 'Delete'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
