const request = require('supertest');
const crypto = require('crypto');

const { createApp } = require('../src/app');
const { Document } = require('../src/models/Document');
const { DocumentVersion } = require('../src/models/DocumentVersion');
const { DocumentPermission } = require('../src/models/DocumentPermission');
const { AuditLog } = require('../src/models/AuditLog');
const { createAuditService } = require('../src/services/auditService');
const { verifyAuditChain } = require('../src/services/auditVerificationService');
const { InMemoryTestStorageAdapter } = require('../src/services/storageService');
const { setupTestDatabase, teardownTestDatabase, clearDatabaseTables } = require('./testDbHelper');

let dbPath;
let storageService;
let auditService;
let app;

const AUDIT_SECRET = 'test_audit_integrity_secret_at_least_32_characters';
const PDF_V1 = Buffer.from('%PDF-1.4\n% version 1\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const PDF_V2 = Buffer.from('%PDF-1.4\n% version 2 updated\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const TXT_V3 = Buffer.from('Version 3 plain text replacement content', 'utf8');
const PNG_V4 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x04]);
const DOCX_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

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

async function createUserAgent(name, email) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);
  const csrfToken = csrfRes.body.data.csrfToken;

  await agent
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send({ name, email, password: 'StrongPassword!2026' })
    .expect(201);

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

async function uploadInitialDoc(userCtx, title = 'Controlled Spec', buffer = PDF_V1, filename = 'spec-v1.pdf', contentType = 'application/pdf') {
  const res = await userCtx.agent
    .post('/api/documents/upload')
    .set('X-CSRF-Token', userCtx.csrfToken)
    .field('title', title)
    .field('description', 'Phase 3 versioned test doc')
    .attach('file', buffer, { filename, contentType })
    .expect(201);

  return res.body.data.document;
}

async function shareDoc(ownerCtx, docId, recipientEmail, permission) {
  const res = await ownerCtx.agent
    .post(`/api/documents/${docId}/share`)
    .set('X-CSRF-Token', ownerCtx.csrfToken)
    .send({ email: recipientEmail, permission })
    .expect(201);

  return res.body.data.permission;
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function assertNoStorageSecrets(obj) {
  const serialized = JSON.stringify(obj);
  expect(serialized).not.toContain('storageKey');
  expect(serialized).not.toContain('storage_path');
  expect(serialized).not.toContain('storedName');
  expect(serialized).not.toContain('stored_name');
  expect(serialized).not.toContain('documents/');
}

beforeAll(async () => {
  dbPath = await setupTestDatabase('edit-versions');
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

describe('Phase 3 — EDIT Permission & Document Version History (SQLite)', () => {
  describe('A. EDIT permission authorization', () => {
    test('owner and EDIT recipient can upload replacement versions; EDIT recipient can view and download', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');

      const doc = await uploadInitialDoc(alice);
      await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      // Shared list includes EDIT permission
      const sharedRes = await bob.agent.get('/api/documents/shared').expect(200);
      expect(sharedRes.body.data.documents).toHaveLength(1);
      expect(sharedRes.body.data.documents[0].permission).toBe('EDIT');
      assertNoStorageSecrets(sharedRes.body.data);

      // Details expose view/download/edit capabilities while keeping owner-only controls false
      const detailsRes = await bob.agent.get(`/api/documents/${doc.id}`).expect(200);
      expect(detailsRes.body.data.access).toEqual({
        level: 'EDIT',
        canView: true,
        canDownload: true,
        canEdit: true,
        canManage: false,
        canDelete: false,
      });

      // EDIT recipient can view and download current version
      const viewV1 = await bob.agent.get(`/api/documents/${doc.id}/view`).expect(200);
      expect(Buffer.compare(viewV1.body, PDF_V1)).toBe(0);
      const dlV1 = await bob.agent.get(`/api/documents/${doc.id}/download`).expect(200);
      expect(Buffer.compare(dlV1.body, PDF_V1)).toBe(0);

      // EDIT recipient uploads version 2
      const v2Res = await bob.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', bob.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', PDF_V2, { filename: 'spec-v2.pdf', contentType: 'application/pdf' })
        .expect(201);

      expect(v2Res.body.data.document.currentVersion).toBe(2);
      expect(v2Res.body.data.version.versionNumber).toBe(2);
      expect(v2Res.body.data.version.uploadedBy.id).toBe(bob.user.id);
      assertNoStorageSecrets(v2Res.body.data);

      // Owner uploads version 3
      const v3Res = await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .field('expectedVersion', '2')
        .attach('file', TXT_V3, { filename: 'spec-v3.txt', contentType: 'text/plain' })
        .expect(201);

      expect(v3Res.body.data.document.currentVersion).toBe(3);
      expect(v3Res.body.data.version.versionNumber).toBe(3);
      expect(v3Res.body.data.version.uploadedBy.id).toBe(alice.user.id);
    });

    test('VIEW, DOWNLOAD, revoked EDIT, unshared, and unauthenticated users cannot upload versions', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const viewer = await createUserAgent('Vic Viewer', 'vic@example.com');
      const downloader = await createUserAgent('Dan Downloader', 'dan@example.com');
      const editor = await createUserAgent('Ed Editor', 'ed@example.com');
      const eve = await createUserAgent('Eve Outsider', 'eve@example.com');

      const doc = await uploadInitialDoc(alice);
      await shareDoc(alice, doc.id, viewer.user.email, 'VIEW');
      await shareDoc(alice, doc.id, downloader.user.email, 'DOWNLOAD');
      const editPerm = await shareDoc(alice, doc.id, editor.user.email, 'EDIT');

      // VIEW rejected with 403 EDIT_NOT_ALLOWED
      const viewFail = await viewer.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', viewer.csrfToken)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(403);
      expect(viewFail.body.error.code).toBe('EDIT_NOT_ALLOWED');

      // DOWNLOAD rejected with 403 EDIT_NOT_ALLOWED
      const dlFail = await downloader.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', downloader.csrfToken)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(403);
      expect(dlFail.body.error.code).toBe('EDIT_NOT_ALLOWED');

      // Unshared Eve rejected with 403 ACCESS_DENIED
      const eveFail = await eve.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', eve.csrfToken)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(403);
      expect(eveFail.body.error.code).toBe('ACCESS_DENIED');

      // Revoke editor's EDIT permission -> next update immediately fails with 403
      await alice.agent
        .delete(`/api/documents/${doc.id}/permissions/${editPerm.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      const revokedFail = await editor.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', editor.csrfToken)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(403);
      expect(revokedFail.body.error.code).toBe('ACCESS_DENIED');

      // Unauthenticated caller gets 401; malformed UUID gets 400; missing doc gets 404
      const guest = request.agent(app);
      const guestCsrf = (await guest.get('/api/auth/csrf-token').expect(200)).body.data.csrfToken;
      await guest
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', guestCsrf)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(401);

      await alice.agent
        .post('/api/documents/not-a-valid-uuid/versions')
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(400);

      await alice.agent
        .post(`/api/documents/${crypto.randomUUID()}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(404);

      expect(storageService.objects.size).toBe(1);
    });

    test('EDIT recipient cannot manage sharing, permissions, audit trail, or delete the document', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');
      const charlie = await createUserAgent('Charlie Target', 'charlie@example.com');

      const doc = await uploadInitialDoc(alice);
      const bobPerm = await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      await bob.agent.get(`/api/documents/${doc.id}/permissions`).expect(403);

      await bob.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', bob.csrfToken)
        .send({ email: charlie.user.email, permission: 'VIEW' })
        .expect(403);

      await bob.agent
        .patch(`/api/documents/${doc.id}/permissions/${bobPerm.id}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .send({ permission: 'VIEW' })
        .expect(403);

      await bob.agent
        .delete(`/api/documents/${doc.id}/permissions/${bobPerm.id}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .expect(403);

      await bob.agent.get(`/api/documents/${doc.id}/audit`).expect(403);

      await bob.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .expect(403);

      // Original document and EDIT permission remain intact
      const activeDoc = Document.findActiveById(doc.id);
      expect(activeDoc).not.toBeNull();
      expect(activeDoc.ownerId).toBe(alice.user.id);
    });
  });

  describe('B. Version creation and history', () => {
    test('initial upload creates v1, replacements create v2 and v3 newest-first, preserve old blobs, and omit storage secrets', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');

      const doc = await uploadInitialDoc(alice, 'Annual Report', PDF_V1, 'report-v1.pdf', 'application/pdf');
      expect(doc.currentVersion).toBe(1);
      await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      await bob.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', bob.csrfToken)
        .attach('file', TXT_V3, { filename: 'report-v2.txt', contentType: 'text/plain' })
        .expect(201);

      await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', PNG_V4, { filename: 'report-v3.png', contentType: 'image/png' })
        .expect(201);

      // Active document points to v3
      const detailsRes = await bob.agent.get(`/api/documents/${doc.id}`).expect(200);
      expect(detailsRes.body.data.document.currentVersion).toBe(3);
      expect(detailsRes.body.data.document.originalFilename).toBe('report-v3.png');
      expect(detailsRes.body.data.document.checksum).toBe(sha256(PNG_V4));
      assertNoStorageSecrets(detailsRes.body.data);

      // Version history ordered newest-first [3, 2, 1]
      const versionsRes = await bob.agent.get(`/api/documents/${doc.id}/versions`).expect(200);
      expect(versionsRes.body.data.currentVersion).toBe(3);
      const { versions } = versionsRes.body.data;
      expect(versions).toHaveLength(3);
      expect(versions.map((v) => v.versionNumber)).toEqual([3, 2, 1]);

      expect(versions[0]).toMatchObject({
        versionNumber: 3,
        originalFilename: 'report-v3.png',
        mimeType: 'image/png',
        fileSize: PNG_V4.length,
        checksum: sha256(PNG_V4),
        uploadedBy: { id: alice.user.id, email: alice.user.email },
      });
      expect(versions[1]).toMatchObject({
        versionNumber: 2,
        originalFilename: 'report-v2.txt',
        mimeType: 'text/plain',
        fileSize: TXT_V3.length,
        checksum: sha256(TXT_V3),
        uploadedBy: { id: bob.user.id, email: bob.user.email },
      });
      expect(versions[2]).toMatchObject({
        versionNumber: 1,
        originalFilename: 'report-v1.pdf',
        mimeType: 'application/pdf',
        fileSize: PDF_V1.length,
        checksum: sha256(PDF_V1),
        uploadedBy: { id: alice.user.id, email: alice.user.email },
      });

      assertNoStorageSecrets(versionsRes.body.data);

      // All 3 distinct private objects remain preserved
      expect(storageService.objects.size).toBe(3);
      const keys = DocumentVersion.findAllStorageKeys(doc.id);
      expect(keys).toHaveLength(3);
      expect(new Set(keys).size).toBe(3);
    });
  });

  describe('C. Concurrency and stale versions', () => {
    test('supports expectedVersion matching, rejects stale expectedVersion with 409, and accepts omitted optional expectedVersion', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');

      const doc = await uploadInitialDoc(alice);
      await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      // Matching expectedVersion=1 succeeds -> advances to v2
      await bob.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', bob.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', PDF_V2, { filename: 'v2.pdf', contentType: 'application/pdf' })
        .expect(201);

      // Stale expectedVersion=1 returns 409 VERSION_CONFLICT and cleans up new object
      const staleRes = await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', TXT_V3, { filename: 'stale.txt', contentType: 'text/plain' })
        .expect(409);

      expect(staleRes.body.error.code).toBe('VERSION_CONFLICT');
      expect(Document.findActiveById(doc.id).currentVersion).toBe(2);
      expect(storageService.objects.size).toBe(2);

      // Invalid expectedVersion values are rejected cleanly with 400 VALIDATION_ERROR
      for (const badVer of ['0', '-1', 'abc']) {
        await alice.agent
          .post(`/api/documents/${doc.id}/versions`)
          .set('X-CSRF-Token', alice.csrfToken)
          .field('expectedVersion', badVer)
          .attach('file', TXT_V3, { filename: 'badver.txt', contentType: 'text/plain' })
          .expect(400);
      }

      // Current implementation documents expectedVersion as OPTIONAL: omitting it advances monotonically
      const unpinnedRes = await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', TXT_V3, { filename: 'v3-unpinned.txt', contentType: 'text/plain' })
        .expect(201);
      expect(unpinnedRes.body.data.document.currentVersion).toBe(3);

      // Failed stale update added zero extra DOCUMENT_UPDATE audit entries (v2 + v3 = 2 total)
      const updateLogs = AuditLog.findAllRawAsc().filter(
        (e) => e.document_id === doc.id && e.action === 'DOCUMENT_UPDATE'
      );
      expect(updateLogs).toHaveLength(2);
    });

    test('two competing concurrent uploads with the same expectedVersion allow only one 201 and reject the other with 409', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');

      const doc = await uploadInitialDoc(alice);
      await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      const [resA, resB] = await Promise.all([
        alice.agent
          .post(`/api/documents/${doc.id}/versions`)
          .set('X-CSRF-Token', alice.csrfToken)
          .field('expectedVersion', '1')
          .attach('file', PDF_V2, { filename: 'alice-v2.pdf', contentType: 'application/pdf' }),
        bob.agent
          .post(`/api/documents/${doc.id}/versions`)
          .set('X-CSRF-Token', bob.csrfToken)
          .field('expectedVersion', '1')
          .attach('file', TXT_V3, { filename: 'bob-v2.txt', contentType: 'text/plain' }),
      ]);

      const statuses = [resA.status, resB.status].sort((x, y) => x - y);
      expect(statuses).toEqual([201, 409]);

      expect(Document.findActiveById(doc.id).currentVersion).toBe(2);
      expect(DocumentVersion.listByDocument(doc.id).map((v) => v.versionNumber)).toEqual([2, 1]);
      expect(storageService.objects.size).toBe(2);

      const updateLogs = AuditLog.findAllRawAsc().filter(
        (e) => e.document_id === doc.id && e.action === 'DOCUMENT_UPDATE'
      );
      expect(updateLogs).toHaveLength(1);
    });
  });

  describe('D. Mid-upload revocation', () => {
    test('revoking EDIT permission during storage write rejects with 403, cleans up blob, preserves v1, and logs UNAUTHORIZED_EDIT_ATTEMPT', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');

      const doc = await uploadInitialDoc(alice);
      const editPerm = await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      const origPut = storageService.putObject.bind(storageService);
      jest.spyOn(storageService, 'putObject').mockImplementationOnce(async (args) => {
        await origPut(args);
        // Simulate owner revoking Bob's permission while blob upload is completing
        DocumentPermission.revokeActivePermission({
          permissionId: editPerm.id,
          documentId: doc.id,
          revokedBy: alice.user.id,
        });
      });

      const res = await bob.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', bob.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', PDF_V2, { filename: 'race-v2.pdf', contentType: 'application/pdf' })
        .expect(403);

      expect(res.body.error.code).toBe('ACCESS_DENIED');
      expect(Document.findActiveById(doc.id).currentVersion).toBe(1);
      expect(DocumentVersion.listByDocument(doc.id)).toHaveLength(1);
      expect(storageService.objects.size).toBe(1);

      const logs = AuditLog.findAllRawAsc().filter((e) => e.document_id === doc.id);
      const updateLogs = logs.filter((e) => e.action === 'DOCUMENT_UPDATE');
      const deniedEdits = logs.filter((e) => e.action === 'UNAUTHORIZED_EDIT_ATTEMPT');
      expect(updateLogs).toHaveLength(0);
      expect(deniedEdits).toHaveLength(1);
      expect(deniedEdits[0].outcome).toBe('DENIED');
      expect(JSON.parse(deniedEdits[0].details).reason).toBe('REVOKED_DURING_UPLOAD');
    });

    test('secondary audit failure after mid-upload revocation preserves the 403 error and never leaks details or turns into success', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');

      const doc = await uploadInitialDoc(alice);
      const editPerm = await shareDoc(alice, doc.id, bob.user.email, 'EDIT');

      const origPut = storageService.putObject.bind(storageService);
      jest.spyOn(storageService, 'putObject').mockImplementationOnce(async (args) => {
        await origPut(args);
        DocumentPermission.revokeActivePermission({
          permissionId: editPerm.id,
          documentId: doc.id,
          revokedBy: alice.user.id,
        });
      });
      jest.spyOn(auditService, 'recordEvent').mockRejectedValueOnce(new Error('Simulated secondary audit failure'));

      const res = await bob.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', bob.csrfToken)
        .attach('file', PDF_V2, { filename: 'race-v2.pdf', contentType: 'application/pdf' })
        .expect(403);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('ACCESS_DENIED');
      expect(JSON.stringify(res.body)).not.toContain('Simulated secondary audit failure');
      expect(Document.findActiveById(doc.id).currentVersion).toBe(1);
      expect(storageService.objects.size).toBe(1);
    });
  });

  describe('E. Historical version authorization', () => {
    test('enforces live permissions on historical version listing, viewing, downloading, and rejects invalid version params', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const viewer = await createUserAgent('Vic Viewer', 'vic@example.com');
      const downloader = await createUserAgent('Dan Downloader', 'dan@example.com');
      const editor = await createUserAgent('Ed Editor', 'ed@example.com');
      const revokee = await createUserAgent('Ray Revoked', 'ray@example.com');
      const eve = await createUserAgent('Eve Unshared', 'eve@example.com');

      const doc = await uploadInitialDoc(alice, 'Multi-Version', PDF_V1, 'v1.pdf', 'application/pdf');
      await shareDoc(alice, doc.id, viewer.user.email, 'VIEW');
      await shareDoc(alice, doc.id, downloader.user.email, 'DOWNLOAD');
      await shareDoc(alice, doc.id, editor.user.email, 'EDIT');
      const revokePerm = await shareDoc(alice, doc.id, revokee.user.email, 'DOWNLOAD');

      await editor.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', editor.csrfToken)
        .attach('file', TXT_V3, { filename: 'v2.txt', contentType: 'text/plain' })
        .expect(201);

      // Owner views & downloads historical v1
      const ownerViewV1 = await alice.agent.get(`/api/documents/${doc.id}/view?version=1`).expect(200);
      expect(Buffer.compare(ownerViewV1.body, PDF_V1)).toBe(0);
      const ownerDlV1 = await alice.agent.get(`/api/documents/${doc.id}/download?version=1`).expect(200);
      expect(Buffer.compare(ownerDlV1.body, PDF_V1)).toBe(0);

      // EDIT recipient views & downloads historical v1 while EDIT is active
      const edDlV1 = await editor.agent.get(`/api/documents/${doc.id}/download?version=1`).expect(200);
      expect(Buffer.compare(edDlV1.body, PDF_V1)).toBe(0);

      // VIEW recipient can list & view historical v1, cannot download historical v1
      await viewer.agent.get(`/api/documents/${doc.id}/versions`).expect(200);
      const vicViewV1 = await viewer.agent.get(`/api/documents/${doc.id}/view?version=1`).expect(200);
      expect(Buffer.compare(vicViewV1.body, PDF_V1)).toBe(0);
      await viewer.agent.get(`/api/documents/${doc.id}/download?version=1`).expect(403);

      // DOWNLOAD recipient can view & download historical v1 and v2
      await downloader.agent.get(`/api/documents/${doc.id}/view?version=1`).expect(200);
      const danDlV1 = await downloader.agent.get(`/api/documents/${doc.id}/download?version=1`).expect(200);
      expect(Buffer.compare(danDlV1.body, PDF_V1)).toBe(0);

      // Revoked user loses access to version history and historical streams immediately
      await alice.agent
        .delete(`/api/documents/${doc.id}/permissions/${revokePerm.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);
      await revokee.agent.get(`/api/documents/${doc.id}/versions`).expect(403);
      await revokee.agent.get(`/api/documents/${doc.id}/view?version=1`).expect(403);
      await revokee.agent.get(`/api/documents/${doc.id}/download?version=1`).expect(403);

      // Unshared user cannot access version history or historical streams (even with invalid/nonexistent ?version=)
      await eve.agent.get(`/api/documents/${doc.id}/versions`).expect(403);
      await eve.agent.get(`/api/documents/${doc.id}/view?version=1`).expect(403);
      await eve.agent.get(`/api/documents/${doc.id}/download?version=99`).expect(403);

      // Invalid, zero, negative, non-integer, and nonexistent version parameters rejected for authorized users
      for (const badVer of ['0', '-2', 'abc', '1.5']) {
        const badView = await alice.agent.get(`/api/documents/${doc.id}/view?version=${badVer}`).expect(400);
        expect(badView.body.error.code).toBe('INVALID_VERSION');
        await alice.agent.get(`/api/documents/${doc.id}/download?version=${badVer}`).expect(400);
      }

      const missingView = await alice.agent.get(`/api/documents/${doc.id}/view?version=99`).expect(404);
      expect(missingView.body.error.code).toBe('VERSION_NOT_FOUND');
      const missingDl = await alice.agent.get(`/api/documents/${doc.id}/download?version=99`).expect(404);
      expect(missingDl.body.error.code).toBe('VERSION_NOT_FOUND');
    });
  });

  describe('F. Audit behavior and hash-chain integrity', () => {
    test('records DOCUMENT_UPDATE and UNAUTHORIZED_EDIT_ATTEMPT accurately and keeps audit chain VALID', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const bob = await createUserAgent('Bob Editor', 'bob@example.com');
      const viewer = await createUserAgent('Vic Viewer', 'vic@example.com');

      const doc = await uploadInitialDoc(alice, 'Audited Versioned Doc');
      await shareDoc(alice, doc.id, bob.user.email, 'EDIT');
      await shareDoc(alice, doc.id, viewer.user.email, 'VIEW');

      // Authorized version update -> 1 DOCUMENT_UPDATE event
      await bob.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', bob.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', PDF_V2, { filename: 'audited-v2.pdf', contentType: 'application/pdf' })
        .expect(201);

      // Denied version update -> UNAUTHORIZED_EDIT_ATTEMPT
      await viewer.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', viewer.csrfToken)
        .attach('file', PDF_V2, { filename: 'denied.pdf', contentType: 'application/pdf' })
        .expect(403);

      const allLogs = AuditLog.findAllRawAsc().filter((e) => e.document_id === doc.id);
      const updates = allLogs.filter((e) => e.action === 'DOCUMENT_UPDATE');
      expect(updates).toHaveLength(1);
      expect(updates[0].actor_id).toBe(bob.user.id);
      expect(updates[0].outcome).toBe('SUCCESS');
      expect(JSON.parse(updates[0].details)).toMatchObject({
        title: 'Audited Versioned Doc',
        previousVersion: 1,
        newVersion: 2,
        mimeType: 'application/pdf',
        fileSize: PDF_V2.length,
      });

      const deniedEdits = allLogs.filter((e) => e.action === 'UNAUTHORIZED_EDIT_ATTEMPT');
      expect(deniedEdits).toHaveLength(1);
      expect(deniedEdits[0].actor_id).toBe(viewer.user.id);
      expect(deniedEdits[0].outcome).toBe('DENIED');

      const verification = await verifyAuditChain(AUDIT_SECRET);
      expect(verification.verificationStatus).toBe('VALID');
      expect(verification.failedRecord).toBeNull();
    });
  });

  describe('G. File validation and cleanup', () => {
    test('accepts valid supported types (including DOCX) and rejects invalid MIME, extension, magic bytes, and >10MB files without mutating versions', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const doc = await uploadInitialDoc(alice);

      // Valid DOCX replacement succeeds
      const docxRes = await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', DOCX_MAGIC, { filename: 'policy-v2.docx', contentType: DOCX_MIME })
        .expect(201);
      expect(docxRes.body.data.document.currentVersion).toBe(2);

      // Disallowed HTML MIME
      await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', Buffer.from('<script>alert(1)</script>'), {
          filename: 'bad.html',
          contentType: 'text/html',
        })
        .expect(400);

      // Mismatched extension (.txt with application/pdf)
      await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', PDF_V2, { filename: 'mismatch.txt', contentType: 'application/pdf' })
        .expect(400);

      // Forged magic bytes
      const forgedRes = await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', Buffer.from('<html>evil</html>'), {
          filename: 'forged.pdf',
          contentType: 'application/pdf',
        })
        .expect(400);
      expect(forgedRes.body.error.code).toBe('INVALID_FILE');

      // Oversized (>10 MB) rejected with 413
      const hugeBuffer = Buffer.alloc(10 * 1024 * 1024 + 100, 0x41);
      const hugeRes = await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .attach('file', hugeBuffer, { filename: 'huge.txt', contentType: 'text/plain' })
        .expect(413);
      expect(hugeRes.body.error.code).toBe('FILE_TOO_LARGE');

      // Version remains at 2 and only 2 valid storage objects exist
      expect(Document.findActiveById(doc.id).currentVersion).toBe(2);
      expect(storageService.objects.size).toBe(2);
    });

    test('failed version DB transaction cleans up new storage object, rolls back changes, preserves v1, and keeps audit chain VALID', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      const doc = await uploadInitialDoc(alice, 'Transactional Doc', PDF_V1, 'orig.pdf', 'application/pdf');

      jest.spyOn(Document, 'updateActiveVersion').mockImplementationOnce(() => {
        throw new Error('Simulated document update DB failure');
      });

      await alice.agent
        .post(`/api/documents/${doc.id}/versions`)
        .set('X-CSRF-Token', alice.csrfToken)
        .field('expectedVersion', '1')
        .attach('file', PDF_V2, { filename: 'fail-v2.pdf', contentType: 'application/pdf' })
        .expect(500);

      // Newly uploaded v2 blob was cleaned up; only v1 object remains
      expect(storageService.objects.size).toBe(1);
      expect(Document.findActiveById(doc.id).currentVersion).toBe(1);
      expect(DocumentVersion.listByDocument(doc.id)).toHaveLength(1);

      // v1 remains readable and downloadable
      const viewV1 = await alice.agent.get(`/api/documents/${doc.id}/view`).expect(200);
      expect(Buffer.compare(viewV1.body, PDF_V1)).toBe(0);

      const verification = await verifyAuditChain(AUDIT_SECRET);
      expect(verification.verificationStatus).toBe('VALID');
    });
  });
});
