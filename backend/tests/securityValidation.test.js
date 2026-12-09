const request = require('supertest');
const { PassThrough } = require('stream');

const { createApp } = require('../src/app');
const { connectDatabase, closeDatabase, getDatabase } = require('../src/config/db');
const { validateEnv } = require('../src/config/env');
const { createSessionMiddleware } = require('../src/config/session');
const { createStorageService, InMemoryTestStorageAdapter } = require('../src/services/storageService');
const User = require('../src/models/User');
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
  dbPath = await setupTestDatabase('security');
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

describe('Phase 9 — Comprehensive Security Validation & Edge Cases (SQLite)', () => {
  describe('INPUT VALIDATION, INJECTION & CORS', () => {
    test('malformed JSON returns clean 400 INVALID_JSON without stack trace', async () => {
      const agent = request.agent(app);
      const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);

      const res = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfRes.body.data.csrfToken)
        .set('Content-Type', 'application/json')
        .send('{"email": "bad"')
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_JSON');
      expect(res.body.error.stack).toBeUndefined();
    });

    test('object injection, SQL injection attempts, and oversized inputs are rejected or neutralized safely', async () => {
      const agent = request.agent(app);
      const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);
      const csrfToken = csrfRes.body.data.csrfToken;

      // Object injection on login
      const objInjectRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: { $gt: '' }, password: { $ne: '' } })
        .expect(400);
      expect(objInjectRes.body.error.code).toBe('VALIDATION_ERROR');

      // Classic SQL injection payload on search / email does not bypass queries or drop tables
      const userA = await createUserAgent('Safe User', 'safe@example.com');
      const sqliSearch = await userA.agent
        .get('/api/users/search?q=' + encodeURIComponent("' OR 1=1 --"))
        .expect(200);
      expect(sqliSearch.body.data.users).toEqual([]);

      // Excessively long name (>80 chars) on register
      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send({
          name: 'A'.repeat(120),
          email: 'longname@example.com',
          password: 'StrongPassword!2026',
        })
        .expect(400);

      // Excessively long password (>128 chars) on login
      await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({
          email: 'user@example.com',
          password: 'P'.repeat(200),
        })
        .expect(400);
    });

    test('disallowed CORS origin returns 403 CORS_FORBIDDEN without Access-Control-Allow-Origin', async () => {
      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'https://evil-attacker.example.com')
        .expect(403);

      expect(res.body.error.code).toBe('CORS_FORBIDDEN');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('SESSION EXPIRATION & MID-SESSION DEACTIVATION', () => {
    test('expired SQLite session and deactivated account immediately lose access', async () => {
      const alice = await createUserAgent('Alice', 'alice@example.com');
      await alice.agent.get('/api/auth/me').expect(200);

      // Simulate session deletion/expiration in SQLite
      getDatabase().prepare('DELETE FROM sessions').run();
      await alice.agent.get('/api/auth/me').expect(401);

      // Re-login then deactivate user mid-session
      const alice2 = await createUserAgent('Alice Two', 'alice2@example.com');
      await alice2.agent.get('/api/auth/me').expect(200);
      User.updateActiveById(alice2.user.id, false);
      const deactRes = await alice2.agent.get('/api/auth/me').expect(403);
      expect(deactRes.body.error.code).toBe('ACCOUNT_INACTIVE');
    });
  });

  describe('10-STEP USER A / USER B LIFECYCLE & ACTIVE STREAM ABORT', () => {
    test('verifies full 10-step upload, share, VIEW->DOWNLOAD upgrade, revocation, and owner retention', async () => {
      const userA = await createUserAgent('User A', 'usera@example.com');
      const userB = await createUserAgent('User B', 'userb@example.com');

      // 1. User A uploads document
      const uploadRes = await userA.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', userA.csrfToken)
        .field('title', 'Phase 9 Contract')
        .attach('file', PDF_BUFFER, { filename: 'contract.pdf', contentType: 'application/pdf' })
        .expect(201);
      const docId = uploadRes.body.data.document.id;

      // 2. User A shares with User B (VIEW)
      const shareRes = await userA.agent
        .post(`/api/documents/${docId}/share`)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ email: userB.user.email, permission: 'VIEW' })
        .expect(201);
      const permId = shareRes.body.data.permission.id;

      // 3. User B can view, cannot download
      await userB.agent.get(`/api/documents/${docId}/view`).expect(200);
      await userB.agent.get(`/api/documents/${docId}/download`).expect(403);

      // 4. User A upgrades User B to DOWNLOAD
      await userA.agent
        .patch(`/api/documents/${docId}/permissions/${permId}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(200);

      // 5. User B can now download
      await userB.agent.get(`/api/documents/${docId}/download`).expect(200);

      // 6. User A revokes access
      await userA.agent
        .delete(`/api/documents/${docId}/permissions/${permId}`)
        .set('X-CSRF-Token', userA.csrfToken)
        .expect(200);

      // 7-9. User B loses view, download, old URL, and cannot update/revoke
      await userB.agent.get(`/api/documents/${docId}/view`).expect(403);
      await userB.agent.get(`/api/documents/${docId}/download`).expect(403);
      await userB.agent
        .patch(`/api/documents/${docId}/permissions/${permId}`)
        .set('X-CSRF-Token', userB.csrfToken)
        .send({ permission: 'DOWNLOAD' })
        .expect(403);
      await userB.agent
        .delete(`/api/documents/${docId}/permissions/${permId}`)
        .set('X-CSRF-Token', userB.csrfToken)
        .expect(403);

      // 10. User A retains full owner access
      await userA.agent.get(`/api/documents/${docId}/view`).expect(200);
      await userA.agent.get(`/api/documents/${docId}/download`).expect(200);
    });

    test('activeStreamRegistry destroys an in-flight stream immediately when permission is revoked', async () => {
      const userA = await createUserAgent('Owner', 'owner-stream@example.com');
      const userB = await createUserAgent('Viewer', 'viewer-stream@example.com');

      const uploadRes = await userA.agent
        .post('/api/documents/upload')
        .set('X-CSRF-Token', userA.csrfToken)
        .field('title', 'Large Stream')
        .attach('file', PDF_BUFFER, { filename: 'stream.pdf', contentType: 'application/pdf' })
        .expect(201);
      const docId = uploadRes.body.data.document.id;

      const shareRes = await userA.agent
        .post(`/api/documents/${docId}/share`)
        .set('X-CSRF-Token', userA.csrfToken)
        .send({ email: userB.user.email, permission: 'VIEW' })
        .expect(201);
      const permId = shareRes.body.data.permission.id;

      // Simulate a slow open stream returned by storageService.getObjectStream
      const slowStream = new PassThrough();
      slowStream.write('%PDF-1.4\n');
      jest.spyOn(storageService, 'getObjectStream').mockResolvedValueOnce(slowStream);

      const server = app.listen(0);
      const { port } = server.address();

      try {
        const loginCookie = await userB.agent.jar.getCookie('trustvault.sid', {
          domain: '127.0.0.1',
          path: '/',
          script: false,
          secure: false,
        });
        expect(loginCookie).toBeTruthy();

        const http = require('http');
        let streamClosedUnexpectedly = false;

        await new Promise((resolve) => {
          const req = http.get(
            `http://127.0.0.1:${port}/api/documents/${docId}/view`,
            { headers: { Cookie: `trustvault.sid=${loginCookie.value}` } },
            (res) => {
              res.once('data', async () => {
                // While stream is still open, owner revokes access
                await userA.agent
                  .delete(`/api/documents/${docId}/permissions/${permId}`)
                  .set('X-CSRF-Token', userA.csrfToken)
                  .expect(200);
              });
              res.on('aborted', () => {
                streamClosedUnexpectedly = true;
                resolve();
              });
              res.on('close', () => {
                if (slowStream.destroyed) {
                  streamClosedUnexpectedly = true;
                }
                resolve();
              });
            }
          );
          req.on('error', () => {
            streamClosedUnexpectedly = true;
            resolve();
          });
        });

        expect(slowStream.destroyed).toBe(true);
        expect(streamClosedUnexpectedly).toBe(true);
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    });
  });

  describe('PRODUCTION CONFIGURATION READINESS', () => {
    const savedEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...savedEnv };
    });

    test('production startup rejects missing secrets, missing storage credentials, and disconnected session store', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.SESSION_SECRET;
      delete process.env.AUDIT_INTEGRITY_SECRET;
      delete process.env.PRIVATE_STORAGE_CREDENTIALS;

      expect(() => validateEnv()).toThrow(/Missing or placeholder required production environment variables/);
      expect(() => createStorageService({ nodeEnv: 'production' })).toThrow(/must be configured in production/);

      process.env.SQLITE_DB_PATH = './data/trustvault.sqlite';
      process.env.SESSION_SECRET = 's'.repeat(40);
      process.env.AUDIT_INTEGRITY_SECRET = 'a'.repeat(40);
      process.env.PRIVATE_STORAGE_PROVIDER = 'r2';
      process.env.PRIVATE_STORAGE_CREDENTIALS = JSON.stringify({
        bucket: 'trustvault-prod',
        region: 'auto',
        endpoint: 'https://account.r2.cloudflarestorage.com',
        accessKeyId: 'key',
        secretAccessKey: 'secret',
      });
      process.env.FRONTEND_URL = 'http://insecure.example.com';
      expect(() => validateEnv()).toThrow(/must use https:\/\//);

      process.env.FRONTEND_URL = 'https://trustvault.vercel.app/';
      const validProdConfig = validateEnv();
      expect(validProdConfig.frontendUrl).toBe('https://trustvault.vercel.app');
      expect(validProdConfig.sqliteDbPath).toBe('./data/trustvault.sqlite');

      // Production rejects identical SESSION_SECRET and AUDIT_INTEGRITY_SECRET
      process.env.AUDIT_INTEGRITY_SECRET = process.env.SESSION_SECRET;
      expect(() => validateEnv()).toThrow(/must be separate secrets/);
      process.env.AUDIT_INTEGRITY_SECRET = 'a'.repeat(40);

      // Production rejects ephemeral :memory: SQLite database
      process.env.SQLITE_DB_PATH = ':memory:';
      expect(() => validateEnv()).toThrow(/cannot be used in production/);
    });

    test('production error handler hides internal 500 messages and omits stack traces', async () => {
      const express = require('express');
      const { errorHandler } = require('../src/middleware/errorHandler');
      process.env.NODE_ENV = 'production';

      const miniApp = express();
      miniApp.get('/boom', (_req, _res, next) => {
        next(new Error('Sensitive SQLite path leak'));
      });
      miniApp.use(errorHandler);

      const res = await request(miniApp).get('/boom').expect(500);
      expect(res.body.error.message).toBe('An unexpected server error occurred.');
      expect(res.body.error.message).not.toContain('Sensitive SQLite');
      expect(res.body.error.stack).toBeUndefined();
    });

    test('production session middleware refuses MemoryStore if SQLite DB is disconnected', async () => {
      closeDatabase();
      expect(() =>
        createSessionMiddleware({
          nodeEnv: 'production',
          sessionSecret: 'a'.repeat(40),
        })
      ).toThrow(/without a connected SQLite session store/);
      await connectDatabase(dbPath);
    });
  });
});
