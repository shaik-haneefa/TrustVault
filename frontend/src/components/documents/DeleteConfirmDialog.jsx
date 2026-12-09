import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';

export default function DeleteConfirmDialog({ open, documentTitle, deleting, onCancel, onConfirm }) {
  return (
    <Dialog open={open} onClose={deleting ? undefined : onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Delete Document</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Are you sure you want to permanently delete{' '}
          <strong>{documentTitle || 'this document'}</strong>? Its private file object will be
          removed from storage and this action cannot be undone.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onCancel} disabled={deleting} color="inherit">
          Cancel
        </Button>
        <Button onClick={onConfirm} disabled={deleting} color="error" variant="contained">
          {deleting ? 'Deleting...' : 'Delete'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
