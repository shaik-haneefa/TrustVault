import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';

export default function RevokeConfirmDialog({ open, recipientEmail, revoking, onCancel, onConfirm }) {
  return (
    <Dialog open={open} onClose={revoking ? undefined : onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Revoke Document Access</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Immediately revoke access for <strong>{recipientEmail || 'this user'}</strong>? They will
          lose view and download access on their very next request, while historical sharing
          records remain preserved.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onCancel} disabled={revoking} color="inherit">
          Cancel
        </Button>
        <Button onClick={onConfirm} disabled={revoking} color="error" variant="contained">
          {revoking ? 'Revoking...' : 'Revoke Access'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
