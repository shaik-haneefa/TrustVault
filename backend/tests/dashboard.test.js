const request = require('supertest');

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

beforeAll(async () => {
  dbPath = await setupTestDatabase('dashboard');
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

describe('Phase 8 — Dashboard Summary & Recently Accessed Documents (SQLite)', () => {
  test('dashboard returns real scoped stats and recent documents excludes revoked items', async () => {
    await request(app).get('/api/dashboard').expect(401);
    await request(app).get('/api/documents/recent').expect(401);

    const alice = await createUserAgent('Alice', 'alice@example.com');
    const bob = await createUserAgent('Bob', 'bob@example.com');

    const uploadRes = await alice.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', alice.csrfToken)
      .field('title', 'Board Deck')
      .attach('file', PDF_BUFFER, { filename: 'deck.pdf', contentType: 'application/pdf' })
      .expect(201);
    const docId = uploadRes.body.data.document.id;

    const shareRes = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.user.email, permission: 'VIEW' })
      .expect(201);
    const permId = shareRes.body.data.permission.id;

    // Bob views the shared document
    await bob.agent.get(`/api/documents/${docId}/view`).expect(200);

    // Check Alice's dashboard
    const aliceDash = await alice.agent.get('/api/dashboard').expect(200);
    expect(aliceDash.body.data.stats).toEqual({
      totalOwnedDocuments: 1,
      sharedWithMeCount: 0,
      sharedByMeCount: 1,
      activeSharesGranted: 1,
    });
    expect(aliceDash.body.data.recentDocumentActivity.length).toBeGreaterThanOrEqual(2);

    // Check Bob's dashboard & recent documents
    const bobDash = await bob.agent.get('/api/dashboard').expect(200);
    expect(bobDash.body.data.stats).toEqual({
      totalOwnedDocuments: 0,
      sharedWithMeCount: 1,
      sharedByMeCount: 0,
      activeSharesGranted: 0,
    });

    const bobRecentBefore = await bob.agent.get('/api/documents/recent').expect(200);
    expect(bobRecentBefore.body.data.documents).toHaveLength(1);
    expect(bobRecentBefore.body.data.documents[0].id).toBe(docId);

    // Alice revokes Bob -> recent documents must immediately exclude the revoked doc
    await alice.agent
      .delete(`/api/documents/${docId}/permissions/${permId}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .expect(200);

    const bobRecentAfter = await bob.agent.get('/api/documents/recent').expect(200);
    expect(bobRecentAfter.body.data.documents).toEqual([]);
  });
});
