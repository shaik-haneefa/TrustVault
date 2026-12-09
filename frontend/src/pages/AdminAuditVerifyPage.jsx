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
  Stack,
  Typography,
} from '@mui/material';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import GppBadOutlinedIcon from '@mui/icons-material/GppBadOutlined';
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

  return (
    <Container maxWidth="md" sx={{ py: { xs: 4, md: 5 } }}>
      <Stack spacing={3}>
        <Box>
          <Chip label="Administrator Only" size="small" color="secondary" sx={{ mb: 1 }} />
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
            System Audit Integrity Verification
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Executes server-side HMAC-SHA256 recalculation, sequence continuity checks, and
            hash-chain verification across all audit records via{' '}
            <code>GET /api/audit/verify</code>.
          </Typography>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2.5 }}>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
            >
              <Box>
                <Typography variant="h6">Cryptographic Hash-Chain Check</Typography>
                <Typography variant="body2" color="text.secondary">
                  Detects modified payloads, forged hashes, deleted records, gaps, or reordering.
                </Typography>
              </Box>
              <Button
                variant="contained"
                color="secondary"
                size="large"
                onClick={handleRunVerification}
                disabled={verifying}
              >
                {verifying ? 'Verifying Chain...' : 'Run Full Verification'}
              </Button>
            </Stack>

            {verifying && (
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 3 }}>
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
                  severity={report.verificationStatus === 'VALID' ? 'success' : 'error'}
                  icon={
                    report.verificationStatus === 'VALID' ? (
                      <VerifiedUserOutlinedIcon />
                    ) : (
                      <GppBadOutlinedIcon />
                    )
                  }
                >
                  <Typography variant="subtitle2" fontWeight={700}>
                    Verification Status: {report.verificationStatus}
                  </Typography>
                  <Typography variant="body2">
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
