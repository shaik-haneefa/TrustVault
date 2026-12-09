const request = require('supertest');
const crypto = require('crypto');

const { createApp } = require('../src/app');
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

async function uploadSampleDoc(userCtx, title = 'Confidential Plan') {
  const res = await userCtx.agent
    .post('/api/documents/upload')
    .set('X-CSRF-Token', userCtx.csrfToken)
    .field('title', title)
    .field('description', 'Phase 5 sharing test document')
    .attach('file', PDF_BUFFER, { filename: 'plan.pdf', contentType: 'application/pdf' })
    .expect(201);

  return res.body.data.document;
}

beforeAll(async () => {
  dbPath = await setupTestDatabase('sharing');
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

describe('Phase 5 — Document Sharing & Permission Management (SQLite)', () => {
  describe('USER SEARCH', () => {
    test('authenticated user can search registered users excluding self and never sees sensitive fields', async () => {
      const alice = await createUserAgent('Alice Owner', 'alice@example.com');
      await createUserAgent('Bob Viewer', 'bob@example.com');
      await createUserAgent('Charlie Downloader', 'charlie@example.com');

      // Unauthenticated search is rejected
      await request(app).get('/api/users/search?q=bob').expect(401);

      // Too short query returns empty list to prevent full directory dump
      const shortRes = await alice.agent.get('/api/users/search?q=a').expect(200);
      expect(shortRes.body.data.users).toEqual([]);

      // Searching 'alice' excludes Alice herself
      const selfRes = await alice.agent.get('/api/users/search?q=alice').expect(200);
      expect(selfRes.body.data.users).toEqual([]);

      // Searching 'bob' returns only safe fields
      const bobRes = await alice.agent.get('/api/users/search?q=bob').expect(200);
      expect(bobRes.body.data.users).toHaveLength(1);
      expect(bobRes.body.data.users[0]).toEqual({
        id: expect.any(String),
        name: 'Bob Viewer',
        email: 'bob@example.com',
      });
      expect(bobRes.body.data.users[0].passwordHash).toBeUndefined();
      expect(bobRes.body.data.users[0].role).toBeUndefined();
    });
  });

  describe('SHARING', () => {
    test('owner can share document; invalid email, unknown recipient, self-share, invalid permission, and duplicates are rejected', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice);

      // Invalid email rejected
      await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: 'bad-email', permission: 'VIEW' })
        .expect(400);

      // Invalid permission (e.g., ADMIN) rejected
      await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'ADMIN' })
        .expect(400);

      // Unknown recipient rejected
      await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: 'unknown@example.com', permission: 'VIEW' })
        .expect(404);

      // Self-share rejected
      await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: alice.user.email, permission: 'VIEW' })
        .expect(400);

      // Valid share succeeds
      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW', ownerId: bob.user.id })
        .expect(201);

      expect(shareRes.body.data.permission.permission).toBe('VIEW');
      expect(shareRes.body.data.permission.ownerId).toBe(alice.user.id);
      expect(shareRes.body.data.permission.sharedWithUser.email).toBe('bob@example.com');

      // Duplicate active share prevented
      const dupRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'DOWNLOAD' })
        .expect(409);

      expect(dupRes.body.error.code).toBe('PERMISSION_ALREADY_EXISTS');
    });

    test('non-owner cannot share a document', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const charlie = await createUserAgent('Charlie', 'charlie@example.com');
      const doc = await uploadSampleDoc(alice);

      // Share with Bob with DOWNLOAD permission
      await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'DOWNLOAD' })
        .expect(201);

      // Bob (even with DOWNLOAD) cannot share Alice's document with Charlie
      await bob.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', bob.csrfToken)
        .send({ email: charlie.user.email, permission: 'VIEW' })
        .expect(403);
    });
  });

  describe('VIEW & DOWNLOAD PERMISSION ENFORCEMENT', () => {
    test('VIEW user can view and see Shared With Me, cannot download, and cannot manage permissions', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice);

      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);

      const permissionId = shareRes.body.data.permission.id;

      // Appears in Bob's Shared With Me without storageKey
      const sharedList = await bob.agent.get('/api/documents/shared').expect(200);
      expect(sharedList.body.data.documents).toHaveLength(1);
      expect(sharedList.body.data.documents[0].permission).toBe('VIEW');
      expect(sharedList.body.data.documents[0].storageKey).toBeUndefined();

      // Bob can read details and view inline
      const detailsRes = await bob.agent.get(`/api/documents/${doc.id}`).expect(200);
      expect(detailsRes.body.data.access.canView).toBe(true);
      expect(detailsRes.body.data.access.canDownload).toBe(false);

      const viewRes = await bob.agent.get(`/api/documents/${doc.id}/view`).expect(200);
      expect(Buffer.compare(viewRes.body, PDF_BUFFER)).toBe(0);

      // Bob CANNOT download
      const downloadRes = await bob.agent.get(`/api/documents/${doc.id}/download`).expect(403);
      expect(downloadRes.body.error.code).toBe('DOWNLOAD_NOT_ALLOWED');

      // Bob CANNOT view permission list, escalate his permission, or delete
      await bob.agent.get(`/api/documents/${doc.id}/permissions`).expect(403);
      await bob.agent
        .patch(`/api/documents/${doc.id}/permissions/${permissionId}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(403);
      await bob.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .expect(403);
    });

    test('DOWNLOAD user can view and download, cannot manage permissions or delete', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const charlie = await createUserAgent('Charlie', 'charlie@example.com');
      const doc = await uploadSampleDoc(alice);

      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: charlie.user.email, permission: 'DOWNLOAD' })
        .expect(201);

      const permissionId = shareRes.body.data.permission.id;

      // Charlie can view inline and download attachment
      await charlie.agent.get(`/api/documents/${doc.id}/view`).expect(200);

      const downloadRes = await charlie.agent.get(`/api/documents/${doc.id}/download`).expect(200);
      expect(downloadRes.headers['content-disposition']).toContain('attachment;');
      expect(downloadRes.headers['cache-control']).toContain('no-store');
      expect(Buffer.compare(downloadRes.body, PDF_BUFFER)).toBe(0);

      // Charlie cannot manage permissions or delete
      await charlie.agent.get(`/api/documents/${doc.id}/permissions`).expect(403);
      await charlie.agent
        .patch(`/api/documents/${doc.id}/permissions/${permissionId}`)
        .set('X-CSRF-Token', charlie.csrfToken)
        .send({ permission: 'VIEW' })
        .expect(403);
      await charlie.agent
        .delete(`/api/documents/${doc.id}`)
        .set('X-CSRF-Token', charlie.csrfToken)
        .expect(403);
    });
  });

  describe('OWNER CONTROLS & UNAUTHORIZED ACCESS', () => {
    test('owner can list and update permissions; permission change takes effect immediately on backend', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const doc = await uploadSampleDoc(alice);
      const otherDoc = await uploadSampleDoc(alice, 'Other Doc');

      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'VIEW' })
        .expect(201);

      const permissionId = shareRes.body.data.permission.id;

      // Owner can list shared users
      const listRes = await alice.agent.get(`/api/documents/${doc.id}/permissions`).expect(200);
      expect(listRes.body.data.permissions).toHaveLength(1);
      expect(listRes.body.data.permissions[0].permission).toBe('VIEW');

      // Cross-document permission IDOR rejected
      await alice.agent
        .patch(`/api/documents/${otherDoc.id}/permissions/${permissionId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(404);

      // Owner upgrades Bob to DOWNLOAD -> immediately works
      await alice.agent
        .patch(`/api/documents/${doc.id}/permissions/${permissionId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(200);

      await bob.agent.get(`/api/documents/${doc.id}/download`).expect(200);

      // Owner downgrades Bob back to VIEW -> immediately blocked
      await alice.agent
        .patch(`/api/documents/${doc.id}/permissions/${permissionId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ permission: 'VIEW' })
        .expect(200);

      await bob.agent.get(`/api/documents/${doc.id}/download`).expect(403);

      // Owner retains full view & download access
      await alice.agent.get(`/api/documents/${doc.id}/view`).expect(200);
      await alice.agent.get(`/api/documents/${doc.id}/download`).expect(200);
    });

    test('unrelated user cannot view, download, or modify permissions, and manipulated IDs fail', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      const bob = await createUserAgent('Bob', 'bob@example.com');
      const eve = await createUserAgent('Eve', 'eve@example.com');
      const doc = await uploadSampleDoc(alice);

      const shareRes = await alice.agent
        .post(`/api/documents/${doc.id}/share`)
        .set('X-CSRF-Token', alice.csrfToken)
        .send({ email: bob.user.email, permission: 'DOWNLOAD' })
        .expect(201);

      const permissionId = shareRes.body.data.permission.id;

      await eve.agent.get(`/api/documents/${doc.id}`).expect(403);
      await eve.agent.get(`/api/documents/${doc.id}/view`).expect(403);
      await eve.agent.get(`/api/documents/${doc.id}/download`).expect(403);
      await eve.agent
        .patch(`/api/documents/${doc.id}/permissions/${permissionId}`)
        .set('X-CSRF-Token', eve.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(403);

      // Manipulated document IDs
      const randomDocId = crypto.randomUUID();
      await eve.agent.get(`/api/documents/${randomDocId}/download`).expect(404);
      await eve.agent.get('/api/documents/invalid-id/download').expect(400);
    });
  });
});
