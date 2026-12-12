const request = require('supertest');
const crypto = require('crypto');

const { createApp } = require('../src/app');
const { Document } = require('../src/models/Document');
const { InMemoryTestStorageAdapter } = require('../src/services/storageService');
const { setupTestDatabase, teardownTestDatabase, clearDatabaseTables } = require('./testDbHelper');

let dbPath;
let storageService;
let app;

const PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const TXT_BUFFER = Buffer.from('Confidential financial projection Q4', 'utf8');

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
  };
}

async function createAuthenticatedAgent(name, email, targetApp = app) {
  const agent = request.agent(targetApp);
  const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);
  const csrfToken = csrfRes.body.data.csrfToken;

  await agent
    .post('/api/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send({
      name,
      email,
      password: 'StrongPassword!2026',
    })
    .expect(201);

  const loginRes = await agent
    .post('/api/auth/login')
    .set('X-CSRF-Token', csrfToken)
    .send({
      email,
      password: 'StrongPassword!2026',
    })
    .expect(200);

  return {
    agent,
    csrfToken: loginRes.body.data.csrfToken,
    user: loginRes.body.data.user,
  };
}

beforeAll(async () => {
  dbPath = await setupTestDatabase('documents');
  storageService = new InMemoryTestStorageAdapter();
  app = createApp(buildTestConfig(storageService));
});

afterEach(() => {
  jest.restoreAllMocks();
  storageService.objects.clear();
  clearDatabaseTables();
});

afterAll(() => {
  teardownTestDatabase(dbPath);
});

describe('Phase 4 — Secure Document Management & Private Storage (SQLite)', () => {
  describe('UPLOAD', () => {
    test('authenticated user can upload an allowed PDF file into private storage', async () => {
      const { agent, csrfToken, user } = await createAuthenticatedAgent('Alice', 'alice@example.com');

      const res = await agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'Board Report')
        .field('description', 'Q4 confidential report')
        .attach('file', PDF_BUFFER, { filename: 'report.pdf', contentType: 'application/pdf' })
        .expect(201);

      expect(res.body.success).toBe(true);
      const doc = res.body.data.document;
      expect(doc.title).toBe('Board Report');
      expect(doc.ownerId).toBe(user.id);
      expect(doc.originalFilename).toBe('report.pdf');
      expect(doc.mimeType).toBe('application/pdf');
      expect(doc.storageKey).toBeUndefined();
      expect(doc.checksum).toBe(crypto.createHash('sha256').update(PDF_BUFFER).digest('hex'));

      const dbDoc = Document.findById(doc.id, { includeStorage: true });
      expect(dbDoc.storageKey).toMatch(/^documents\/[0-9a-f-]{36}$/);
      expect(storageService.hasObject(dbDoc.storageKey)).toBe(true);
    });

    test('unauthenticated upload is rejected with 401', async () => {
      const guest = request.agent(app);
      const csrfRes = await guest.get('/api/auth/csrf-token').expect(200);

      await guest
        .post('/api/documents/upload')
        .set('X-CSRF-Token', csrfRes.body.data.csrfToken)
        .field('title', 'Unauthorized')
        .attach('file', PDF_BUFFER, { filename: 'report.pdf', contentType: 'application/pdf' })
        .expect(401);
    });

    test('invalid file types and forged file signatures are rejected', async () => {
      const { agent, csrfToken } = await createAuthenticatedAgent('Alice', 'alice@example.com');

      // Disallowed HTML MIME type
      await agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'XSS Attempt')
        .attach('file', Buffer.from('<script>alert(1)</script>'), {
          filename: 'xss.html',
          contentType: 'text/html',
        })
        .expect(400);

      // HTML payload masquerading as application/pdf
      const forgedRes = await agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'Forged PDF')
        .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
          filename: 'fake.pdf',
          contentType: 'application/pdf',
        })
        .expect(400);

      expect(forgedRes.body.error.code).toBe('INVALID_FILE');
      expect(storageService.objects.size).toBe(0);
    });

    test('oversized files (> 10 MB) are rejected with 413', async () => {
      const { agent, csrfToken } = await createAuthenticatedAgent('Alice', 'alice@example.com');
      const hugeBuffer = Buffer.alloc(10 * 1024 * 1024 + 100, 0x41);

      const res = await agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'Too Large')
        .attach('file', hugeBuffer, { filename: 'huge.txt', contentType: 'text/plain' })
        .expect(413);

      expect(res.body.error.code).toBe('FILE_TOO_LARGE');
      expect(storageService.objects.size).toBe(0);
    });

    test('path traversal filenames cannot manipulate storage paths and ownerId comes from session', async () => {
      const alice = await createAuthenticatedAgent('Alice', 'alice@example.com');
      const bob = await createAuthenticatedAgent('Bob', 'bob@example.com');

      const res = await alice.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', alice.csrfToken)
        .field('title', 'Traversal Test')
        .field('ownerId', bob.user.id) // Attempt to spoof ownerId
        .attach('file', PNG_BUFFER, {
          filename: '../../etc/passwd/../../secret.png',
          contentType: 'image/png',
        })
        .expect(201);

      const doc = res.body.data.document;
      expect(doc.ownerId).toBe(alice.user.id);
      expect(doc.ownerId).not.toBe(bob.user.id);
      expect(doc.originalFilename).toBe('secret.png');

      const dbDoc = Document.findById(doc.id, { includeStorage: true });
      expect(dbDoc.storageKey).toMatch(/^documents\/[0-9a-f-]{36}$/);
      expect(dbDoc.storageKey).not.toContain('..');
      expect(dbDoc.storageKey).not.toContain('secret.png');
    });

    test('cleans up orphaned private storage object if database persistence fails', async () => {
      const { agent, csrfToken } = await createAuthenticatedAgent('Alice', 'alice@example.com');

      jest.spyOn(Document, 'create').mockImplementationOnce(() => {
        throw new Error('Simulated DB failure');
      });

      await agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', csrfToken)
        .field('title', 'DB Fail Test')
        .attach('file', TXT_BUFFER, { filename: 'notes.txt', contentType: 'text/plain' })
        .expect(500);

      expect(storageService.objects.size).toBe(0);
    });
  });

  describe('LISTING', () => {
    test('users see only their own documents and empty shared list when nothing is shared', async () => {
      const alice = await createAuthenticatedAgent('Alice', 'alice@example.com');
      const bob = await createAuthenticatedAgent('Bob', 'bob@example.com');

      await alice.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', alice.csrfToken)
        .field('title', 'Alice Secret')
        .attach('file', TXT_BUFFER, { filename: 'alice.txt', contentType: 'text/plain' })
        .expect(201);

      await bob.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', bob.csrfToken)
        .field('title', 'Bob Secret')
        .attach('file', TXT_BUFFER, { filename: 'bob.txt', contentType: 'text/plain' })
        .expect(201);

      const aliceList = await alice.agent.get('/api/documents').expect(200);
      expect(aliceList.body.data.documents).toHaveLength(1);
      expect(aliceList.body.data.documents[0].title).toBe('Alice Secret');

      const bobList = await bob.agent.get('/api/documents').expect(200);
      expect(bobList.body.data.documents).toHaveLength(1);
      expect(bobList.body.data.documents[0].title).toBe('Bob Secret');

      const sharedRes = await alice.agent.get('/api/documents/shared').expect(200);
      expect(sharedRes.body.data.documents).toEqual([]);
      expect(sharedRes.body.data.sharingImplemented).toBe(true);
    });
  });

  describe('DETAILS & SECURE VIEWING (IDOR PREVENTION)', () => {
    test('owner can view details and stream document with secure response headers; unrelated user is denied', async () => {
      const alice = await createAuthenticatedAgent('Alice', 'alice@example.com');
      const bob = await createAuthenticatedAgent('Bob', 'bob@example.com');

      const uploadRes = await alice.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', alice.csrfToken)
        .field('title', 'Private Contract')
        .attach('file', PDF_BUFFER, { filename: 'contract.pdf', contentType: 'application/pdf' })
        .expect(201);

      const docId = uploadRes.body.data.document.id;

      // Owner can read details
      const detailsRes = await alice.agent.get(`/api/documents/${docId}`).expect(200);
      expect(detailsRes.body.data.document.title).toBe('Private Contract');
      expect(detailsRes.body.data.document.storageKey).toBeUndefined();

      // Owner can stream view
      const viewRes = await alice.agent.get(`/api/documents/${docId}/view`).expect(200);
      expect(viewRes.headers['content-type']).toContain('application/pdf');
      expect(viewRes.headers['content-disposition']).toContain('inline;');
      expect(viewRes.headers['cache-control']).toContain('no-store');
      expect(viewRes.headers['x-content-type-options']).toBe('nosniff');
      expect(viewRes.headers['content-security-policy']).toContain('sandbox');
      expect(Buffer.compare(viewRes.body, PDF_BUFFER)).toBe(0);

      // Unrelated user Bob is denied on both details and view (IDOR blocked)
      await bob.agent.get(`/api/documents/${docId}`).expect(403);
      await bob.agent.get(`/api/documents/${docId}/view`).expect(403);

      // Unauthenticated caller is denied with 401
      await request(app).get(`/api/documents/${docId}`).expect(401);
      await request(app).get(`/api/documents/${docId}/view`).expect(401);

      // Manipulated/non-existent IDs do not grant access
      const randomId = crypto.randomUUID();
      await bob.agent.get(`/api/documents/${randomId}`).expect(404);
      await bob.agent.get('/api/documents/not-a-valid-id').expect(400);
    });
  });

  describe('DELETION', () => {
    test('owner can delete document and storage object; another user cannot delete', async () => {
      const alice = await createAuthenticatedAgent('Alice', 'alice@example.com');
      const bob = await createAuthenticatedAgent('Bob', 'bob@example.com');

      const uploadRes = await alice.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', alice.csrfToken)
        .field('title', 'To Delete')
        .attach('file', TXT_BUFFER, { filename: 'delete-me.txt', contentType: 'text/plain' })
        .expect(201);

      const docId = uploadRes.body.data.document.id;
      const dbDoc = Document.findById(docId, { includeStorage: true });

      // Bob cannot delete Alice's document
      await bob.agent
        .delete(`/api/documents/${docId}`)
        .set('X-CSRF-Token', bob.csrfToken)
        .expect(403);
      expect(storageService.hasObject(dbDoc.storageKey)).toBe(true);

      // Alice deletes her document
      await alice.agent
        .delete(`/api/documents/${docId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);

      expect(storageService.hasObject(dbDoc.storageKey)).toBe(false);
      await alice.agent.get(`/api/documents/${docId}`).expect(404);
      await alice.agent.get(`/api/documents/${docId}/view`).expect(404);
    });

    test('failed storage cleanup keeps document deleted and inaccessible, and supports safe owner retry without duplicate audit logs', async () => {
      const alice = await createAuthenticatedAgent('Alice', 'alice@example.com');

      const uploadRes = await alice.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', alice.csrfToken)
        .field('title', 'Storage Failure Doc')
        .attach('file', TXT_BUFFER, { filename: 'keep.txt', contentType: 'text/plain' })
        .expect(201);

      const docId = uploadRes.body.data.document.id;
      const dbDoc = Document.findById(docId, { includeStorage: true });

      jest
        .spyOn(storageService, 'deleteObject')
        .mockRejectedValueOnce(new Error('Storage service unavailable'));

      const firstDel = await alice.agent
        .delete(`/api/documents/${docId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(502);
      expect(firstDel.body.error.code).toBe('STORAGE_CLEANUP_INCOMPLETE');

      // Document metadata is committed DELETED immediately so active access is blocked even when cleanup fails
      await alice.agent.get(`/api/documents/${docId}`).expect(404);
      await alice.agent.get(`/api/documents/${docId}/view`).expect(404);
      expect(storageService.hasObject(dbDoc.storageKey)).toBe(true);

      // Owner can safely retry storage cleanup without duplicating DOCUMENT_DELETE audit records
      const retryDel = await alice.agent
        .delete(`/api/documents/${docId}`)
        .set('X-CSRF-Token', alice.csrfToken)
        .expect(200);
      expect(retryDel.body.data.alreadyDeleted).toBe(true);
      expect(storageService.hasObject(dbDoc.storageKey)).toBe(false);

      const { AuditLog } = require('../src/models/AuditLog');
      const deleteAudits = AuditLog.findAllRawAsc().filter(
        (e) => e.document_id === docId && e.action === 'DOCUMENT_DELETE'
      );
      expect(deleteAudits).toHaveLength(1);
    });
  });
});
