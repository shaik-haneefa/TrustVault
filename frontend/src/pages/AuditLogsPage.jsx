import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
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
  'DOCUMENT_UPDATE',
  'DOCUMENT_DELETE',
  'DOCUMENT_SHARE',
  'PERMISSION_UPDATED',
  'ACCESS_REVOKED',
  'UNAUTHORIZED_ACCESS_ATTEMPT',
  'UNAUTHORIZED_DOWNLOAD_ATTEMPT',
  'UNAUTHORIZED_EDIT_ATTEMPT',
  'UNAUTHORIZED_PERMISSION_CHANGE',
];

function getOutcomeBadgeStyle(outcome) {
  if (outcome === 'SUCCESS') {
    return { bgcolor: '#ECFDF5', color: '#059669', borderColor: '#A7F3D0' };
  }
  if (outcome === 'DENIED') {
    return { bgcolor: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA' };
  }
  return { bgcolor: '#FFFBEB', color: '#D97706', borderColor: '#FDE68A' };
}

function getActionBadgeStyle(action) {
  if (action?.startsWith('UNAUTHORIZED') || action === 'LOGIN_FAILURE') {
    return { bgcolor: '#FEF2F2', color: '#B91C1C', borderColor: '#FECACA' };
  }
  if (action === 'DOCUMENT_UPDATE') {
    return { bgcolor: '#EEF2FF', color: '#4338CA', borderColor: '#C7D2FE' };
  }
  if (action === 'ACCESS_REVOKED' || action === 'DOCUMENT_DELETE') {
    return { bgcolor: '#FFF7ED', color: '#C2410C', borderColor: '#FED7AA' };
  }
  return { bgcolor: '#F8FAFC', color: '#334155', borderColor: '#E2E8F0' };
}

function formatHashPreview(hash) {
  if (!hash || typeof hash !== 'string') return '—';
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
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

  const hasFilters = Boolean(search || actionFilter || fromDate || toDate);

  function handleResetFilters() {
    setSearch('');
    setActionFilter('');
    setFromDate('');
    setToDate('');
    setPagination((p) => ({ ...p, page: 1 }));
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Box>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.5 }}>
              <Typography variant="h4" component="h1" sx={{ fontWeight: 700, color: '#101828' }}>
                {documentId ? `Audit History${docTitle ? `: ${docTitle}` : ''}` : 'Audit Logs'}
              </Typography>
              {!loading && (
                <Chip
                  label={`${pagination.total} ${pagination.total === 1 ? 'event' : 'events'}`}
                  size="small"
                  className="tabular-nums"
                  sx={{
                    bgcolor: '#EFF6FF',
                    color: '#2563EB',
                    border: '1px solid #BFDBFE',
                    fontWeight: 600,
                  }}
                />
              )}
            </Stack>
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
        <Card elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 3, bgcolor: '#FFFFFF' }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
            >
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 2,
                    bgcolor: '#EFF6FF',
                    color: '#2563EB',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ShieldOutlinedIcon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 700, color: '#101828' }}>
                    Hash-Chain Integrity Verification
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {user?.role === 'ADMIN'
                      ? 'Recalculates HMAC-SHA256 hashes and verifies sequence continuity across all audit logs.'
                      : 'Full system-wide hash-chain verification is restricted to administrators.'}
                  </Typography>
                </Box>
              </Stack>
              {user?.role === 'ADMIN' && (
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<VerifiedOutlinedIcon />}
                  onClick={handleVerifyIntegrity}
                  disabled={verifying}
                  sx={{ flexShrink: 0 }}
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
        <Card elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 3, bgcolor: '#FFFFFF' }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
              <TextField
                label="Search Event ID / Action"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPagination((p) => ({ ...p, page: 1 }));
                }}
                size="small"
                fullWidth
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlinedIcon fontSize="small" sx={{ color: '#64748B' }} />
                    </InputAdornment>
                  ),
                }}
              />
              <FormControl size="small" sx={{ minWidth: { xs: '100%', md: 230 } }}>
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
                sx={{ minWidth: { xs: '100%', md: 155 } }}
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
                sx={{ minWidth: { xs: '100%', md: 155 } }}
              />
              {hasFilters && (
                <Button
                  variant="text"
                  size="small"
                  startIcon={<FilterAltOffOutlinedIcon />}
                  onClick={handleResetFilters}
                  sx={{ flexShrink: 0, color: '#475569' }}
                >
                  Reset
                </Button>
              )}
            </Stack>
          </CardContent>
        </Card>

        {/* Table */}
        {loading ? (
          <Paper
            elevation={0}
            sx={{ p: 3, border: '1px solid #E2E8F0', borderRadius: 3, bgcolor: '#FFFFFF' }}
          >
            <Stack spacing={2} aria-label="Loading audit logs">
              {[0, 1, 2, 3].map((idx) => (
                <Stack key={idx} direction="row" spacing={2} alignItems="center">
                  <Skeleton variant="text" width={36} height={24} />
                  <Skeleton variant="rounded" width={150} height={24} />
                  <Box sx={{ flexGrow: 1 }}>
                    <Skeleton variant="text" width="45%" height={20} />
                  </Box>
                  <Skeleton variant="rounded" width={78} height={24} />
                </Stack>
              ))}
            </Stack>
          </Paper>
        ) : logs.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: { xs: 4, md: 6 },
              textAlign: 'center',
              border: '1px solid #E2E8F0',
              borderRadius: 3,
              bgcolor: '#FFFFFF',
            }}
          >
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: 2.5,
                bgcolor: '#F1F5F9',
                color: '#475569',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <HistoryOutlinedIcon sx={{ fontSize: 28 }} />
            </Box>
            <Typography variant="h6" sx={{ fontWeight: 700, color: '#101828', mb: 1 }}>
              No audit records match your filters
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mx: 'auto' }}>
              Security events are recorded automatically as you sign in, upload, share, or access
              documents.
            </Typography>
            {hasFilters && (
              <Button variant="outlined" size="small" onClick={handleResetFilters} sx={{ mt: 2 }}>
                Clear Filters
              </Button>
            )}
          </Paper>
        ) : (
          <Paper
            elevation={0}
            sx={{ border: '1px solid #E2E8F0', borderRadius: 3, bgcolor: '#FFFFFF', overflow: 'hidden' }}
          >
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ minWidth: 920 }}>
                <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Seq</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Action</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Actor</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Document</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Target User</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Hash Preview</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Outcome</TableCell>
                    <TableCell sx={{ fontWeight: 600, color: '#475569' }}>Timestamp</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, color: '#475569' }}>
                      Details
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((entry) => {
                    const outcomeStyle = getOutcomeBadgeStyle(entry.outcome);
                    const actionStyle = getActionBadgeStyle(entry.action);

                    return (
                      <TableRow key={entry.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell className="tabular-nums" sx={{ fontWeight: 600, color: '#475569' }}>
                          #{entry.sequenceNumber}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={entry.action}
                            size="small"
                            sx={{
                              ...actionStyle,
                              border: '1px solid',
                              fontWeight: 600,
                              fontSize: '0.72rem',
                              mb: 0.35,
                            }}
                          />
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontFamily: 'monospace', display: 'block' }}
                          >
                            {entry.eventId.slice(0, 8)}...
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {entry.actor ? (
                            <>
                              <Typography variant="body2" fontWeight={600} sx={{ color: '#101828' }}>
                                {entry.actor.name || 'User'}
                              </Typography>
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
                              sx={{
                                color: '#2563EB',
                                fontWeight: 500,
                                textDecoration: 'none',
                                '&:hover': { textDecoration: 'underline' },
                              }}
                            >
                              {entry.document.title || entry.document.id}
                            </Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              —
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {entry.targetUser ? (
                            <Typography variant="body2" sx={{ color: '#334155' }}>
                              {entry.targetUser.email || entry.targetUser.id}
                            </Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              —
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Tooltip title={entry.currentHash || 'Hash unavailable'}>
                            <Typography
                              variant="caption"
                              sx={{
                                fontFamily: 'monospace',
                                bgcolor: '#F8FAFC',
                                border: '1px solid #E2E8F0',
                                px: 0.85,
                                py: 0.3,
                                borderRadius: 1,
                                color: '#334155',
                                display: 'inline-block',
                              }}
                            >
                              {formatHashPreview(entry.currentHash)}
                            </Typography>
                          </Tooltip>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={entry.outcome}
                            size="small"
                            sx={{
                              ...outcomeStyle,
                              border: '1px solid',
                              fontWeight: 600,
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            className="tabular-nums"
                          >
                            {formatDateTime(entry.timestamp)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<InfoOutlinedIcon />}
                            onClick={() => setSelectedEvent(entry)}
                            sx={{ borderColor: '#E2E8F0', color: '#334155' }}
                          >
                            Inspect
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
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
        slotProps={{
          paper: {
            sx: { borderRadius: 3, border: '1px solid #E2E8F0' },
          },
        }}
      >
        <DialogTitle sx={{ pb: 1.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Stack direction="row" spacing={1.25} alignItems="center">
              <Typography variant="h6" component="span" sx={{ fontWeight: 700, color: '#101828' }}>
                Audit Event #{selectedEvent?.sequenceNumber}
              </Typography>
              {selectedEvent && (
                <Chip
                  label={selectedEvent.outcome}
                  size="small"
                  sx={{
                    ...getOutcomeBadgeStyle(selectedEvent.outcome),
                    border: '1px solid',
                    fontWeight: 600,
                  }}
                />
              )}
            </Stack>
            <IconButton size="small" onClick={() => setSelectedEvent(null)} aria-label="Close modal">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          {selectedEvent && (
            <Stack spacing={2}>
              <Stack spacing={1}>
                <Typography variant="body2">
                  <strong>Event ID:</strong> <code>{selectedEvent.eventId}</code>
                </Typography>
                <Typography variant="body2">
                  <strong>Action:</strong> {selectedEvent.action} ({selectedEvent.outcome})
                </Typography>
                <Typography variant="body2" className="tabular-nums">
                  <strong>Timestamp:</strong> {formatDateTime(selectedEvent.timestamp)}
                </Typography>
              </Stack>

              <Divider />

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Previous Hash
                </Typography>
                <Paper
                  elevation={0}
                  sx={{
                    mt: 0.5,
                    p: 1.25,
                    bgcolor: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 1.5,
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{ fontFamily: 'monospace', wordBreak: 'break-all', color: '#0F172A' }}
                  >
                    {selectedEvent.previousHash}
                  </Typography>
                </Paper>
              </Box>

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Current Hash
                </Typography>
                <Paper
                  elevation={0}
                  sx={{
                    mt: 0.5,
                    p: 1.25,
                    bgcolor: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 1.5,
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{ fontFamily: 'monospace', wordBreak: 'break-all', color: '#0F172A' }}
                  >
                    {selectedEvent.currentHash}
                  </Typography>
                </Paper>
              </Box>

              <Divider />

              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>
                  Safe Context Metadata
                </Typography>
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    p: 1.5,
                    bgcolor: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 1.5,
                    fontSize: '0.8rem',
                    overflowX: 'auto',
                  }}
                >
                  {JSON.stringify(selectedEvent.metadata || {}, null, 2)}
                </Box>
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setSelectedEvent(null)} variant="outlined" color="inherit">
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
