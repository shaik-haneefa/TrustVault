import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Grid2 as Grid,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import GppBadOutlinedIcon from '@mui/icons-material/GppBadOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import { verifyAuditIntegrity } from '../services/auditService';
import { getApiErrorMessage } from '../services/apiClient';
import { formatDateTime } from '../utils/formatters';

export default function AdminAuditVerifyPage() {
  const [verifying, setVerifying] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  async function handleRunVerification() {
    setVerifying(true);
    setError('');
    try {
      const result = await verifyAuditIntegrity();
      setReport(result);
    } catch (err) {
      setReport(null);
      setError(getApiErrorMessage(err, 'Failed to run audit integrity verification.'));
    } finally {
      setVerifying(false);
    }
  }

  const isValid = report?.verificationStatus === 'VALID';

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 4 } }}>
      <Stack spacing={3}>
        <Box>
          <Chip
            icon={<AdminPanelSettingsOutlinedIcon sx={{ fontSize: 15 }} />}
            label="Administrator Only"
            size="small"
            sx={{
              mb: 1.25,
              bgcolor: '#EFF6FF',
              color: '#2563EB',
              border: '1px solid #BFDBFE',
              fontWeight: 600,
            }}
          />
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, color: '#101828', mb: 0.5 }}>
            System Audit Integrity Verification
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Executes server-side HMAC-SHA256 recalculation, sequence continuity checks, and
            hash-chain verification across all audit records via{' '}
            <code>GET /api/audit/verify</code>.
          </Typography>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        <Card elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 3, bgcolor: '#FFFFFF' }}>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700, color: '#101828' }}>
                  Cryptographic Hash-Chain Check
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
                  Detects modified payloads, forged hashes, deleted records, gaps, or reordering.
                </Typography>
              </Box>
              <Button
                variant="contained"
                color="secondary"
                size="large"
                startIcon={<PlayArrowOutlinedIcon />}
                onClick={handleRunVerification}
                disabled={verifying}
                sx={{ flexShrink: 0 }}
              >
                {verifying ? 'Verifying Chain...' : 'Run Full Verification'}
              </Button>
            </Stack>

            {verifying && (
              <Stack
                direction="row"
                spacing={1.5}
                alignItems="center"
                sx={{
                  mt: 3,
                  p: 2,
                  borderRadius: 2,
                  bgcolor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                }}
              >
                <CircularProgress size={20} />
                <Typography variant="body2" color="text.secondary">
                  Recalculating hashes across the audit chain...
                </Typography>
              </Stack>
            )}

            {report && (
              <Box sx={{ mt: 3 }}>
                <Divider sx={{ mb: 2.5 }} />

                <Alert
                  severity={isValid ? 'success' : 'error'}
                  icon={isValid ? <VerifiedUserOutlinedIcon /> : <GppBadOutlinedIcon />}
                  sx={{ mb: 2.5 }}
                >
                  <Typography variant="subtitle2" fontWeight={700}>
                    Verification Status: {report.verificationStatus}
                  </Typography>
                  <Typography variant="body2" className="tabular-nums">
                    Verified Records: {report.verifiedRecords} | Checked At:{' '}
                    {formatDateTime(report.verificationTimestamp)}
                  </Typography>
                  {report.failedRecord && (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      Failed Record: Sequence #{report.failedRecord.sequenceNumber}{' '}
                      {report.failedRecord.eventId ? `(Event ${report.failedRecord.eventId})` : ''}
                    </Typography>
                  )}
                  {report.failureReason && (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      Reason: {report.failureReason}
                    </Typography>
                  )}
                </Alert>

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        bgcolor: isValid ? '#ECFDF5' : '#FEF2F2',
                        border: '1px solid',
                        borderColor: isValid ? '#A7F3D0' : '#FECACA',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        CHAIN STATUS
                      </Typography>
                      <Typography
                        variant="h6"
                        sx={{ fontWeight: 700, color: isValid ? '#059669' : '#DC2626', mt: 0.25 }}
                      >
                        {report.verificationStatus}
                      </Typography>
                    </Paper>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        bgcolor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        RECORDS VERIFIED
                      </Typography>
                      <Typography
                        variant="h6"
                        className="tabular-nums"
                        sx={{ fontWeight: 700, color: '#101828', mt: 0.25 }}
                      >
                        {report.verifiedRecords}
                      </Typography>
                    </Paper>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        bgcolor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        LAST CHECKED
                      </Typography>
                      <Typography
                        variant="body2"
                        className="tabular-nums"
                        sx={{ fontWeight: 600, color: '#101828', mt: 0.5 }}
                      >
                        {formatDateTime(report.verificationTimestamp)}
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>
              </Box>
            )}
          </CardContent>
        </Card>

        <Alert severity="info">
          <strong>Security Scope Note:</strong> Application-level HMAC-SHA256 hash chaining detects
          unauthorized API or DB-only edits made without <code>AUDIT_INTEGRITY_SECRET</code>.
          External WORM storage is required to defend against an adversary holding both root DB
          access and the server integrity secret.
        </Alert>
      </Stack>
    </Container>
  );
}
