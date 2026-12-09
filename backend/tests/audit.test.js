const request = require('supertest');

const { createApp } = require('../src/app');
const { getDatabase } = require('../src/config/db');
const User = require('../src/models/User');
const { AuditLog } = require('../src/models/AuditLog');
const { DocumentPermission } = require('../src/models/DocumentPermission');
const { GENESIS_HASH } = require('../src/utils/auditHash');
const { createAuditService } = require('../src/services/auditService');
const { verifyAuditChain } = require('../src/services/auditVerificationService');
const { InMemoryTestStorageAdapter } = require('../src/services/storageService');
const { setupTestDatabase, teardownTestDatabase, clearDatabaseTables } = require('./testDbHelper');

let dbPath;
let storageService;
let auditService;
let app;

const AUDIT_SECRET = 'test_audit_integrity_secret_at_least_32_characters';
const PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

function buildTestConfig(customStorage, customAudit) {
  return {
    port: 5000,
    nodeEnv: 'test',
    frontendUrl: 'http://localhost:5173',
    sqliteDbPath: dbPath,
    sessionSecret: 'test_session_secret_at_least_32_characters_long',
    auditIntegritySecret: AUDIT_SECRET,
    sessionSecretConfigured: true,
    storageProvider: 'r2',
    storageService: customStorage,
    auditService: customAudit,
    loginRateLimitMax: 100,
    registerRateLimitMax: 100,
    userSearchRateLimitMax: 100,
  };
}

async function createUserAgent(name, email, role = 'USER') {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);
  const csrfToken = csrfRes.body.data.csrfToken;

  const regRes = await agent
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send({ name, email, password: 'StrongPassword!2026' })
    .expect(201);

  if (role === 'ADMIN') {
    User.updateRoleById(regRes.body.data.user.id, 'ADMIN');
  }

  const loginRes = await agent
    .post('/api/auth/login')
    .set('X-CSRF-Token', csrfToken)
    .send({ email, password: 'StrongPassword!2026' })
    .expect(200);

  return {
    agent,
    csrfToken: loginRes.body.data.csrfToken,
    user: loginRes.body.data.user,
  };
}

async function uploadSampleDoc(userCtx, title = 'Audited Doc') {
  const res = await userCtx.agent
    .post('/api/documents/upload')
    .set('X-CSRF-Token', userCtx.csrfToken)
    .field('title', title)
    .field('description', 'Phase 7 audit test document')
    .attach('file', PDF_BUFFER, { filename: 'audited.pdf', contentType: 'application/pdf' })
    .expect(201);

  return res.body.data.document;
}

beforeAll(async () => {
  dbPath = await setupTestDatabase('audit');
  storageService = new InMemoryTestStorageAdapter();
  auditService = createAuditService(AUDIT_SECRET);
  app = createApp(buildTestConfig(storageService, auditService));
});

afterEach(() => {
  jest.restoreAllMocks();
  storageService.objects.clear();
  clearDatabaseTables();
});

afterAll(() => {
  teardownTestDatabase(dbPath);
});

describe('Phase 7 — Tamper-Evident Audit Logging (SQLite)', () => {
  describe('EVENT RECORDING', () => {
    test('records all authentication, document, sharing, revocation, and unauthorized events accurately', async () => {
      const admin = await createUserAgent('Admin', 'admin@example.com', 'ADMIN');
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');

      // Failed login attempt (unauthenticated -> actorId: null)
      const guest = request.agent(app);
      const guestCsrf = (await guest.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
      await guest
        .post('/api/auth/login')
        .set('X-CSRF-Token', guestCsrf)
        .send({ email: 'alice@example.com', password: 'WrongPassword!123' })
        .expect(401);

      // Upload, View, Download
      const doc = await uploadSampleDoc(alice, 'Financial Audit Spec');
      await alice.agent.get(`/api/documents/${doc.id}/view`).expect(200);
      await alice.agent.get(`/api/documents/${doc.id}/download`).expect(200);

      // Share with VIEW
      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);
      const permId = shareRes.body.data.permission.id;

      // Bob VIEW user tries unauthorized download -> UNAUTHORIZED_DOWNLOAD_ATTEMPT
      await bob.agent.get(`/api/documents/${doc.id}/download`).expect(403);
      // Bob tries unauthorized permission change -> UNAUTHORIZED_PERMISSION_CHANGE
      await bob.agent
        .patch(`/api/documents/${doc.id}/permissions/${permId}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(403);

      // Alice updates permission -> PERMISSION_UPDATED
      await alice.agent
        .patch(`/api/documents/${doc.id}/permissions/${permId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(200);

      // Alice revokes -> ACCESS_REVOKED
      await alice.agent
        .delete(`/api/documents/${doc.id}/permissions/${permId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      // Bob tries unauthorized view after revocation -> UNAUTHORIZED_ACCESS_ATTEMPT
      await bob.agent.get(`/api/documents/${doc.id}/view`).expect(403);

      // Alice deletes document -> DOCUMENT_DELETE
      await alice.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      // Bob logs out -> LOGOUT
      await bob.agent.post('/api/auth/logout').set('X-CSRF-Token', bob.csrfToken).expect(200);

      // Admin reads system-wide audit logs and verifies all required actions exist
      const auditRes = await admin.agent.get('/api/audit?limit=100').expect(200);
      const actions = auditRes.body.data.logs.map((l) => l.action);

      for (const expectedAction of [
        'LOGIN_SUCCESS',
        'LOGIN_FAILURE',
        'LOGOUT',
        'DOCUMENT_UPLOAD',
        'DOCUMENT_VIEW',
        'DOCUMENT_DOWNLOAD',
        'DOCUMENT_SHARE',
        'PERMISSION_UPDATED',
        'ACCESS_REVOKED',
        'DOCUMENT_DELETE',
        'UNAUTHORIZED_ACCESS_ATTEMPT',
        'UNAUTHORIZED_DOWNLOAD_ATTEMPT',
        'UNAUTHORIZED_PERMISSION_CHANGE',
      ]) {
        expect(actions).toContain(expectedAction);
      }

      // Verify LOGIN_FAILURE has null actor
      const failedLogin = auditRes.body.data.logs.find((l) => l.action === 'LOGIN_FAILURE');
      expect(failedLogin.actor).toBeNull();
      expect(failedLogin.outcome).toBe('FAILURE');
    });
  });

  describe('HASH CHAIN & TAMPER DETECTION', () => {
    test('first record uses GENESIS_HASH, subsequent records chain, and tampering is detected', async () => {
      const admin = await createUserAgent('Admin', 'admin@example.com', 'ADMIN');
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const doc = await uploadSampleDoc(alice, 'Chain Doc');
      await alice.agent.get(`/api/documents/${doc.id}/view`).expect(200);

      const logs = AuditLog.findAllRawAsc();
      expect(logs.length).toBeGreaterThanOrEqual(4);
      expect(logs[0].sequence_number).toBe(1);
      expect(logs[0].previous_hash).toBe(GENESIS_HASH);
      expect(logs[1].sequence_number).toBe(2);
      expect(logs[1].previous_hash).toBe(logs[0].current_hash);

      // Valid chain passes via admin API
      const validRes = await admin.agent.get('/api/audit/verify').expect(200);
      expect(validRes.body.data.verificationStatus).toBe('VALID');
      expect(validRes.body.data.verifiedRecords).toBe(logs.length);

      const db = getDatabase();

      // 1. Modified event data (simulating direct SQLite file edit by an attacker/DBA)
      db.prepare("UPDATE audit_logs SET action = 'DOCUMENT_DELETE' WHERE sequence_number = 2").run();
      let report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('INVALID');
      expect(report.failedRecord.sequenceNumber).toBe(2);
      db.prepare('UPDATE audit_logs SET action = ? WHERE sequence_number = 2').run(logs[1].action);

      // 2. Modified currentHash
      db.prepare('UPDATE audit_logs SET current_hash = ? WHERE sequence_number = 1').run('f'.repeat(64));
      report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('INVALID');
      db.prepare('UPDATE audit_logs SET current_hash = ? WHERE sequence_number = 1').run(logs[0].current_hash);

      // 3. Broken previousHash
      db.prepare('UPDATE audit_logs SET previous_hash = ? WHERE sequence_number = 3').run('a'.repeat(64));
      report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('INVALID');
      expect(report.failedRecord.sequenceNumber).toBe(3);
      db.prepare('UPDATE audit_logs SET previous_hash = ? WHERE sequence_number = 3').run(logs[2].previous_hash);

      // 4. Reordered records (swap sequence numbers of 2 and 3)
      db.prepare('UPDATE audit_logs SET sequence_number = 999 WHERE id = ?').run(logs[1].id);
      db.prepare('UPDATE audit_logs SET sequence_number = 2 WHERE id = ?').run(logs[2].id);
      db.prepare('UPDATE audit_logs SET sequence_number = 3 WHERE id = ?').run(logs[1].id);
      report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('INVALID');
      // Restore ordering
      db.prepare('UPDATE audit_logs SET sequence_number = 999 WHERE id = ?').run(logs[1].id);
      db.prepare('UPDATE audit_logs SET sequence_number = 3 WHERE id = ?').run(logs[2].id);
      db.prepare('UPDATE audit_logs SET sequence_number = 2 WHERE id = ?').run(logs[1].id);

      // 5. Deleted middle record (sequence gap)
      db.prepare('DELETE FROM audit_logs WHERE sequence_number = 2').run();
      report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('INVALID');
      expect(report.failureReason).toMatch(/Sequence continuity broken/);

      // Re-insert #2 and test deleting the LAST record (tail deletion detected via audit_chain_state)
      const row2 = logs[1];
      db.prepare(
        `INSERT INTO audit_logs (
           id, event_id, sequence_number, actor_id, document_id, target_user_id,
           action, outcome, details, previous_hash, current_hash, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        row2.id,
        row2.event_id,
        row2.sequence_number,
        row2.actor_id,
        row2.document_id,
        row2.target_user_id,
        row2.action,
        row2.outcome,
        row2.details,
        row2.previous_hash,
        row2.current_hash,
        row2.created_at
      );
      db.prepare('DELETE FROM audit_logs WHERE sequence_number = ?').run(logs.length);
      report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('INVALID');
      expect(report.failureReason).toMatch(/Tail mismatch/);
    });
  });

  describe('APPEND-ONLY & ACCESS RESTRICTIONS', () => {
    test('records cannot be updated/deleted via API or model methods, and ordinary users cannot read other users logs or verify chain', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice, 'Alice Private Log Doc');

      // No PUT / PATCH / DELETE endpoints exist on /api/audit
      const aliceLogs = await alice.agent.get('/api/audit').expect(200);
      const logId = aliceLogs.body.data.logs[0].id;

      await alice.agent
        .put(`/api/audit/${logId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ outcome: 'DENIED' })
        .expect(404);
      await alice.agent
        .delete(`/api/audit/${logId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(404);

      // Application-level model mutation guards reject updates/deletes
      expect(() => AuditLog.updateOne({ id: logId }, { outcome: 'DENIED' })).toThrow(/append-only/);
      expect(() => AuditLog.deleteOne({ id: logId })).toThrow(/append-only/);

      // Ordinary users cannot run system-wide verification
      await alice.agent.get('/api/audit/verify').expect(403);
      await bob.agent.get('/api/audit/verify').expect(403);

      // Bob cannot see Alice's document audit logs or Alice's login logs
      await bob.agent.get(`/api/documents/${doc.id}/audit`).expect(403);

      const bobAudit = await bob.agent.get('/api/audit').expect(200);
      const bobDocIds = bobAudit.body.data.logs.map((l) => l.document?.id).filter(Boolean);
      const bobActors = bobAudit.body.data.logs.map((l) => l.actor?.id).filter(Boolean);
      expect(bobDocIds).not.toContain(doc.id);
      expect(bobActors).not.toContain(alice.user.id);

      // Alice CAN view her own document's audit trail even after deleting it
      await alice.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      const docAudit = await alice.agent.get(`/api/documents/${doc.id}/audit`).expect(200);
      const docActions = docAudit.body.data.logs.map((l) => l.action);
      expect(docActions).toContain('DOCUMENT_UPLOAD');
      expect(docActions).toContain('DOCUMENT_DELETE');
      expect(docActions).toContain('UNAUTHORIZED_ACCESS_ATTEMPT');
    });
  });

  describe('CONCURRENCY & TRANSACTIONAL FAILURE POLICY', () => {
    test('concurrent audit writes maintain strict sequence ordering and valid hash chain', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');

      await Promise.all(
        Array.from({ length: 10 }, (_, idx) =>
          auditService.recordEvent({
            actorId: alice.user.id,
            action: 'DOCUMENT_VIEW',
            outcome: 'SUCCESS',
            metadata: { batchIndex: idx },
          })
        )
      );

      const logs = AuditLog.findAllRawAsc();
      for (let i = 0; i < logs.length; i += 1) {
        expect(logs[i].sequence_number).toBe(i + 1);
      }

      const report = await verifyAuditChain(AUDIT_SECRET);
      expect(report.verificationStatus).toBe('VALID');
    });

    test('audit persistence failure rolls back protected SQLite transaction so unaudited shares do not persist', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice, 'Transactional Doc');

      jest.spyOn(AuditLog, 'create').mockImplementationOnce(() => {
        throw new Error('Simulated Audit DB error');
      });

      await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(500);

      // Because SQLite transaction rolled back, Bob must NOT have received permission
      const perm = DocumentPermission.findActive({
        documentId: doc.id,
        sharedWithUserId: bob.user.id,
      });
      expect(perm).toBeNull();
      await bob.agent.get(`/api/documents/${doc.id}/view`).expect(403);
    });
  });
});
