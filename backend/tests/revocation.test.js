const request = require('supertest');
const crypto = require('crypto');

const { createApp } = require('../src/app');
const User = require('../src/models/User');
const { DocumentPermission } = require('../src/models/DocumentPermission');
const { InMemoryTestStorageAdapter } = require('../src/services/storageService');
const { setupTestDatabase, teardownTestDatabase, clearDatabaseTables } = require('./testDbHelper');

let dbPath;
let storageService;
let app;

const PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

function buildTestConfig(customStorage) {
  return {
    port: 5000,
    nodeEnv: 'test',
    frontendUrl: 'http://localhost:5173',
    sqliteDbPath: dbPath,
    sessionSecret: 'test_session_secret_at_least_32_characters_long',
    auditIntegritySecret: 'test_audit_integrity_secret_at_least_32_characters',
    sessionSecretConfigured: true,
    storageProvider: 'r2',
    storageService: customStorage,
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

async function uploadSampleDoc(userCtx, title = 'Sensitive Spec') {
  const res = await userCtx.agent
    .post('/api/documents/upload')
    .set('X-CSRF-Token', userCtx.csrfToken)
    .field('title', title)
    .field('description', 'Phase 6 revocation test document')
    .attach('file', PDF_BUFFER, { filename: 'spec.pdf', contentType: 'application/pdf' })
    .expect(201);

  return res.body.data.document;
}

beforeAll(async () => {
  dbPath = await setupTestDatabase('revocation');
  storageService = new InMemoryTestStorageAdapter();
  app = createApp(buildTestConfig(storageService));
});

afterEach(() => {
  storageService.objects.clear();
  clearDatabaseTables();
});

afterAll(() => {
  teardownTestDatabase(dbPath);
});

describe('Phase 6 — Immediate Access Revocation (SQLite)', () => {
  describe('BASIC REVOCATION', () => {
    test('owner can revoke active permission; already revoked, unknown, and cross-doc IDs are rejected', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const docA = await uploadSampleDoc(alice, 'Doc A');
      const docB = await uploadSampleDoc(alice, 'Doc B');

      const shareRes = await alice.agent
        .post(`/api/documents/${docA.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);

      const permId = shareRes.body.data.permission.id;

      // Cross-document permission ID rejected
      await alice.agent
        .delete(`/api/documents/${docB.id}/permissions/${permId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(404);

      // Unknown permission ID rejected
      const randomPermId = crypto.randomUUID();
      await alice.agent
        .delete(`/api/documents/${docA.id}/permissions/${randomPermId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(404);

      // Owner revokes successfully
      const revokeRes = await alice.agent
        .delete(`/api/documents/${docA.id}/permissions/${permId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      expect(revokeRes.body.data.permission.isActive).toBe(false);
      expect(revokeRes.body.data.permission.revokedAt).toBeTruthy();
      expect(revokeRes.body.data.permission.revokedBy).toBe(alice.user.id);

      // Revoking an already-revoked permission returns 409 safely
      const repeatRes = await alice.agent
        .delete(`/api/documents/${docA.id}/permissions/${permId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(409);

      expect(repeatRes.body.error.code).toBe('PERMISSION_ALREADY_REVOKED');
    });

    test('non-owners (shared or unrelated) cannot revoke, while an authorized ADMIN can revoke', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const eve = await createUserAgent('Eve', 'eve@example.com');
      const admin = await createUserAgent('Admin', 'admin@example.com');
      User.updateRoleById(admin.user.id, 'ADMIN');

      const doc = await uploadSampleDoc(alice);
      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'DOWNLOAD' })
        .expect(201);

      const permId = shareRes.body.data.permission.id;

      // Bob cannot revoke his own or others' permissions
      await bob.agent
        .delete(`/api/documents/${doc.id}/permissions/${permId}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .expect(403);

      // Unrelated Eve cannot revoke
      await eve.agent
        .delete(`/api/documents/${doc.id}/permissions/${permId}`)
        .set('X-CSRF-Token', eve.csrfToken)
        .expect(403);

      // Authorized ADMIN can revoke
      const adminRevoke = await admin.agent
        .delete(`/api/documents/${doc.id}/permissions/${permId}`)
        .set('X-CSRF-Token', admin.csrfToken)
        .expect(200);

      expect(adminRevoke.body.data.permission.isActive).toBe(false);
      expect(adminRevoke.body.data.permission.revokedBy).toBe(admin.user.id);
    });
  });

  describe('IMMEDIATE REVOCATION & LINK BYPASS PREVENTION', () => {
    test('revoked VIEW and DOWNLOAD users lose access immediately on all endpoints and saved URLs', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const charlie = await createUserAgent('Charlie', 'charlie@example.com');
      const doc = await uploadSampleDoc(alice);

      const bobShare = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);

      const charlieShare = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: charlie.user.email, permission: 'DOWNLOAD' })
        .expect(201);

      // Both initially have access using the document ID & endpoints
      const savedViewUrl = `/api/documents/${doc.id}/view`;
      const savedDownloadUrl = `/api/documents/${doc.id}/download`;

      await bob.agent.get(savedViewUrl).expect(200);
      await charlie.agent.get(savedViewUrl).expect(200);
      await charlie.agent.get(savedDownloadUrl).expect(200);

      // Owner revokes both
      await alice.agent
        .delete(`/api/documents/${doc.id}/permissions/${bobShare.body.data.permission.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      await alice.agent
        .delete(`/api/documents/${doc.id}/permissions/${charlieShare.body.data.permission.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      // Previously obtained IDs and URLs are immediately denied
      await bob.agent.get(`/api/documents/${doc.id}`).expect(403);
      await bob.agent.get(savedViewUrl).expect(403);
      await bob.agent.get(savedDownloadUrl).expect(403);

      await charlie.agent.get(`/api/documents/${doc.id}`).expect(403);
      await charlie.agent.get(savedViewUrl).expect(403);
      await charlie.agent.get(savedDownloadUrl).expect(403);

      // Shared With Me lists exclude the revoked document immediately
      const bobShared = await bob.agent.get('/api/documents/shared').expect(200);
      const charlieShared = await charlie.agent.get('/api/documents/shared').expect(200);
      expect(bobShared.body.data.documents).toEqual([]);
      expect(charlieShared.body.data.documents).toEqual([]);

      // Old permission ID cannot be reactivated via PATCH
      await alice.agent
        .patch(`/api/documents/${doc.id}/permissions/${charlieShare.body.data.permission.id}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(404);
    });
  });

  describe('RE-SHARING & HISTORY PRESERVATION', () => {
    test('re-sharing creates a new active permission while preserving historical revocation records', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice);

      // 1. Share with VIEW
      const firstShare = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);
      const firstPermId = firstShare.body.data.permission.id;

      // 2. Revoke
      await alice.agent
        .delete(`/api/documents/${doc.id}/permissions/${firstPermId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      await bob.agent.get(`/api/documents/${doc.id}/view`).expect(403);

      // 3. Re-share with DOWNLOAD
      const secondShare = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'DOWNLOAD' })
        .expect(201);
      const secondPermId = secondShare.body.data.permission.id;

      expect(secondPermId).not.toBe(firstPermId);
      expect(secondShare.body.data.permission.isActive).toBe(true);
      expect(secondShare.body.data.permission.revokedAt).toBeNull();

      // 4. Verify historical record stays preserved and distinct from active grant
      const permList = await alice.agent.get(`/api/documents/${doc.id}/permissions`).expect(200);
      expect(permList.body.data.permissions).toHaveLength(1);
      expect(permList.body.data.permissions[0].id).toBe(secondPermId);
      expect(permList.body.data.history).toHaveLength(1);
      expect(permList.body.data.history[0].id).toBe(firstPermId);
      expect(permList.body.data.history[0].isActive).toBe(false);
      expect(permList.body.data.history[0].permission).toBe('VIEW');
      expect(permList.body.data.history[0].revokedAt).toBeTruthy();

      // 5. Bob now has DOWNLOAD access under the new grant
      await bob.agent.get(`/api/documents/${doc.id}/download`).expect(200);
    });
  });

  describe('CONCURRENCY', () => {
    test('concurrent revocations, concurrent shares, and concurrent update-vs-revoke stay consistent', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice);

      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);
      const permId = shareRes.body.data.permission.id;

      // Concurrent duplicate revocations: one succeeds (200), one gets 409
      const [rev1, rev2] = await Promise.all([
        alice.agent
          .delete(`/api/documents/${doc.id}/permissions/${permId}`)
          .set('X-CSRF-Token', alice.csrfToken),
        alice.agent
          .delete(`/api/documents/${doc.id}/permissions/${permId}`)
          .set('X-CSRF-Token', alice.csrfToken),
      ]);
      const revokeStatuses = [rev1.status, rev2.status].sort();
      expect(revokeStatuses).toEqual([200, 409]);

      // Concurrent re-shares: partial unique index ensures only one succeeds (201), one fails (409)
      const [re1, re2] = await Promise.all([
        alice.agent
          .post(`/api/documents/${doc.id}/share`)
          .set('X-CSRF-Token', alice.csrfToken)
          .send({ email: bob.user.email, permission: 'VIEW' }),
        alice.agent
          .post(`/api/documents/${doc.id}/share`)
          .set('X-CSRF-Token', alice.csrfToken)
          .send({ email: bob.user.email, permission: 'DOWNLOAD' }),
      ]);
      const reshareStatuses = [re1.status, re2.status].sort();
      expect(reshareStatuses).toEqual([201, 409]);

      const activePerm = DocumentPermission.findActive({
        documentId: doc.id,
        sharedWithUserId: bob.user.id,
      });
      expect(activePerm).toBeTruthy();
      const activeId = activePerm.id;

      // Concurrent view, permission update, and revocation: after settling, access MUST be revoked
      await Promise.all([
        bob.agent.get(`/api/documents/${doc.id}/view`),
        alice.agent
          .patch(`/api/documents/${doc.id}/permissions/${activeId}`)
          .set('X-CSRF-Token', alice.csrfToken)
          .send({ permission: 'DOWNLOAD' }),
        alice.agent
          .delete(`/api/documents/${doc.id}/permissions/${activeId}`)
          .set('X-CSRF-Token', alice.csrfToken),
      ]);

      // Regardless of race order between PATCH and DELETE, revocation must win and never leave active access
      await bob.agent.get(`/api/documents/${doc.id}/view`).expect(403);
      await bob.agent.get(`/api/documents/${doc.id}/download`).expect(403);
    });
  });
});
