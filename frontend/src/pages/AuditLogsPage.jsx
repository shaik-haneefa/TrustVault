import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { useAuth } from '../context/AuthContext';
import {
  getDocumentAuditLogs,
  listAuditLogs,
  verifyAuditIntegrity,
} from '../services/auditService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime } from '../utils/formatters';

const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILURE',
  'LOGOUT',
  'DOCUMENT_UPLOAD',
  'DOCUMENT_VIEW',
  'DOCUMENT_DOWNLOAD',
  'DOCUMENT_DELETE',
  'DOCUMENT_SHARE',
  'PERMISSION_UPDATED',
  'ACCESS_REVOKED',
  'UNAUTHORIZED_ACCESS_ATTEMPT',
  'UNAUTHORIZED_DOWNLOAD_ATTEMPT',
  'UNAUTHORIZED_PERMISSION_CHANGE',
];

function getOutcomeColor(outcome) {
  if (outcome === 'SUCCESS') return 'success';
  if (outcome === 'DENIED') return 'error';
  return 'warning';
}

export default function AuditLogsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const documentId = searchParams.get('documentId') || '';

  const [logs, setLogs] = useState([]);
  const [docTitle, setDocTitle] = useState('');
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0 });
  const [actionFilter, setActionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyReport, setVerifyReport] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
        action: actionFilter,
        from: fromDate,
        to: toDate,
        q: search,
      };
      const data = documentId
        ? await getDocumentAuditLogs(documentId, params)
        : await listAuditLogs(params);

      setLogs(data.logs || []);
      setDocTitle(data.documentTitle || '');
      setPagination((prev) => ({
        ...prev,
        total: data.pagination?.total || 0,
      }));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load audit records.'));
    } finally {
      setLoading(false);
    }
  }, [documentId, pagination.page, pagination.limit, actionFilter, fromDate, toDate, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  async function handleVerifyIntegrity() {
    setVerifying(true);
    setError('');
    try {
      const report = await verifyAuditIntegrity();
      setVerifyReport(report);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Integrity verification failed.'));
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
              {documentId ? `Audit History${docTitle ? `: ${docTitle}` : ''}` : 'Audit Logs'}
            </Typography>
            <Typography variant="body1" color="text.secondary">
              {user?.role === 'ADMIN'
                ? 'System-wide append-only security audit trail with cryptographic hash-chain verification.'
                : 'Append-only security events for documents you own and your authentication activity.'}
            </Typography>
          </Box>
          {documentId && (
            <Button variant="outlined" onClick={() => setSearchParams({})}>
              View All Authorized Logs
            </Button>
          )}
        </Stack>

        {error && <Alert severity="error">{error}</Alert>}

        {/* Integrity Verification Card */}
        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: 3 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
            >
              <Box>
                <Typography variant="h6">Hash-Chain Integrity Verification</Typography>
                <Typography variant="body2" color="text.secondary">
                  {user?.role === 'ADMIN'
                    ? 'Recalculates HMAC-SHA256 hashes and verifies sequence continuity across all audit logs.'
                    : 'Full system-wide hash-chain verification is restricted to administrators.'}
                </Typography>
              </Box>
              {user?.role === 'ADMIN' && (
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<VerifiedOutlinedIcon />}
                  onClick={handleVerifyIntegrity}
                  disabled={verifying}
                >
                  {verifying ? 'Verifying...' : 'Verify Integrity'}
                </Button>
              )}
            </Stack>

            {verifyReport && (
              <Alert
                severity={verifyReport.verificationStatus === 'VALID' ? 'success' : 'error'}
                sx={{ mt: 2 }}
              >
                <strong>Status: {verifyReport.verificationStatus}</strong> — Verified{' '}
                {verifyReport.verifiedRecords} record(s) at{' '}
                {formatDateTime(verifyReport.verificationTimestamp)}.
                {verifyReport.failureReason ? ` Reason: ${verifyReport.failureReason}` : ''}
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Filters */}
        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
              <TextField
                label="Search Event ID / Action"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
                size="small"
                fullWidth
              />
              <FormControl size="small" sx={{ minWidth: 230 }}>
                <InputLabel id="audit-action-label">Action</InputLabel>
                <Select
                  labelId="audit-action-label"
                  label="Action"
                  value={actionFilter}
                  onChange={(e) => {
                    setActionFilter(e.target.value);
                    setPagination((p) => ({ ...p, page: 1 }));
                  }}
                >
                  <MenuItem value="">All Actions</MenuItem>
                  {AUDIT_ACTIONS.map((act) => (
                    <MenuItem key={act} value={act}>
                      {act}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="From"
                type="date"
                size="small"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
                InputLabelProps={{ shrink: true }}
              />
              <TextField
                label="To"
                type="date"
                size="small"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
                InputLabelProps={{ shrink: true }}
              />
            </Stack>
          </CardContent>
        </Card>

        {/* Table */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress aria-label="Loading audit logs" />
          </Box>
        ) : logs.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: 6,
              textAlign: 'center',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
            }}
          >
            <HistoryOutlinedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1.5 }} />
            <Typography variant="h6" sx={{ mb: 1 }}>
              No audit records match your filters
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Security events are recorded automatically as you sign in, upload, share, or access
              documents.
            </Typography>
          </Paper>
        ) : (
          <Paper elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
            <TableContainer>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Seq</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Action</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Actor</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Document</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Target User</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Outcome</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Timestamp</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      Details
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((entry) => (
                    <TableRow key={entry.id} hover>
                      <TableCell>#{entry.sequenceNumber}</TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {entry.action}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                          {entry.eventId.slice(0, 8)}...
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {entry.actor ? (
                          <>
                            <Typography variant="body2">{entry.actor.name || 'User'}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {entry.actor.email || entry.actor.id}
                            </Typography>
                          </>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Unauthenticated
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {entry.document ? (
                          <Typography
                            variant="body2"
                            component={RouterLink}
                            to={`/documents/${entry.document.id}`}
                            sx={{ color: 'secondary.main', textDecoration: 'underline' }}
                          >
                            {entry.document.title || entry.document.id}
                          </Typography>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        {entry.targetUser ? (
                          <Typography variant="body2">
                            {entry.targetUser.email || entry.targetUser.id}
                          </Typography>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={entry.outcome}
                          size="small"
                          color={getOutcomeColor(entry.outcome)}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {formatDateTime(entry.timestamp)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          startIcon={<InfoOutlinedIcon />}
                          onClick={() => setSelectedEvent(entry)}
                        >
                          Inspect
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={pagination.total}
              page={pagination.page - 1}
              rowsPerPage={pagination.limit}
              rowsPerPageOptions={[15, 25, 50]}
              onPageChange={(_e, newPage) => setPagination((p) => ({ ...p, page: newPage + 1 }))}
              onRowsPerPageChange={(e) =>
                setPagination((p) => ({ ...p, limit: Number(e.target.value), page: 1 }))
              }
            />
          </Paper>
        )}
      </Stack>

      {/* Event Detail Modal */}
      <Dialog
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Audit Event #{selectedEvent?.sequenceNumber}</DialogTitle>
        <DialogContent dividers>
          {selectedEvent && (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                <strong>Event ID:</strong> <code>{selectedEvent.eventId}</code>
              </Typography>
              <Typography variant="body2">
                <strong>Action:</strong> {selectedEvent.action} ({selectedEvent.outcome})
              </Typography>
              <Typography variant="body2">
                <strong>Timestamp:</strong> {formatDateTime(selectedEvent.timestamp)}
              </Typography>
              <Divider />
              <Typography variant="body2">
                <strong>Previous Hash:</strong>
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {selectedEvent.previousHash}
              </Typography>
              <Typography variant="body2">
                <strong>Current Hash:</strong>
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {selectedEvent.currentHash}
              </Typography>
              <Divider />
              <Typography variant="body2">
                <strong>Safe Context Metadata:</strong>
              </Typography>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 1.5,
                  bgcolor: '#F8FAFC',
                  borderRadius: 1,
                  fontSize: '0.8rem',
                  overflowX: 'auto',
                }}
              >
                {JSON.stringify(selectedEvent.metadata || {}, null, 2)}
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedEvent(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
