const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const request = require('supertest');
const bcrypt = require('bcrypt');

const { createApp } = require('../src/app');
const { connectDatabase, closeDatabase, getDatabase } = require('../src/config/db');
const User = require('../src/models/User');
const { requireAuth, requireAdmin } = require('../src/middleware/auth');
const { setupTestDatabase, teardownTestDatabase, clearDatabaseTables } = require('./testDbHelper');

let dbPath;
let app;

function buildTestConfig(overrides = {}) {
  return {
    port: 5000,
    nodeEnv: 'test',
    frontendUrl: 'http://localhost:5173',
    sqliteDbPath: dbPath,
    sessionSecret: 'test_session_secret_at_least_32_characters_long',
    auditIntegritySecret: 'test_audit_integrity_secret_at_least_32_characters',
    sessionSecretConfigured: true,
    storageProvider: 'r2',
    loginRateLimitMax: 100,
    registerRateLimitMax: 100,
    ...overrides,
  };
}

function attachTestProtectedRoutes() {
  const express = require('express');
  const router = express.Router();
  router.get('/protected', requireAuth, (req, res) => {
    res.status(200).json({ success: true, data: { user: req.user, bodyUserId: req.body?.userId || null } });
  });
  router.post('/protected-mutation', requireAuth, (req, res) => {
    res.status(200).json({ success: true, data: { actorId: req.user.id } });
  });
  router.get('/admin-only', requireAuth, requireAdmin, (_req, res) => {
    res.status(200).json({ success: true, data: { ok: true } });
  });
  return router;
}

function extractSessionCookie(setCookieHeader) {
  if (!Array.isArray(setCookieHeader)) return null;
  const sidCookie = setCookieHeader.find((c) => c.startsWith('trustvault.sid='));
  return sidCookie || null;
}

function extractSessionIdValue(setCookieHeader) {
  const cookie = extractSessionCookie(setCookieHeader);
  if (!cookie) return null;
  return cookie.split(';')[0].split('=')[1];
}

async function getCsrfAndAgent(targetApp = app) {
  const agent = request.agent(targetApp);
  const csrfRes = await agent.get('/api/auth/csrf-token').expect(200);
  return {
    agent,
    csrfToken: csrfRes.body.data.csrfToken,
    initialSetCookie: csrfRes.headers['set-cookie'],
  };
}

beforeAll(async () => {
  dbPath = await setupTestDatabase('auth');
  app = createApp(buildTestConfig());
});

afterEach(() => {
  clearDatabaseTables();
});

afterAll(() => {
  teardownTestDatabase(dbPath);
});

describe('Phase 3 — Authentication & Session Security (SQLite)', () => {
  const validUser = {
    name: 'Alice Johnson',
    email: 'Alice.Johnson@Example.com',
    password: 'StrongPassword!2026',
  };

  describe('SQLITE DATABASE & HEALTH', () => {
    test('creates SQLite file with WAL mode, foreign keys, and healthy /api/health endpoint', async () => {
      expect(fs.existsSync(dbPath)).toBe(true);
      const db = getDatabase();
      const fk = db.pragma('foreign_keys', { simple: true });
      const jm = db.pragma('journal_mode', { simple: true });
      expect(fk).toBe(1);
      expect(String(jm).toLowerCase()).toBe('wal');

      const healthRes = await request(app).get('/api/health').expect(200);
      expect(healthRes.body.success).toBe(true);
      expect(healthRes.body.data.database).toBe('connected');
      expect(healthRes.body.data.status).toBe('healthy');
    });
  });

  describe('REGISTRATION', () => {
    test('valid registration succeeds and returns safe user fields', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      const res = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('alice.johnson@example.com');
      expect(res.body.data.user.role).toBe('USER');
      expect(res.body.data.user.isActive).toBe(true);
      expect(res.body.data.user.passwordHash).toBeUndefined();
    });

    test('duplicate email (case-insensitive) is rejected with 409', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const dupRes = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send({ ...validUser, email: 'alice.johnson@example.com' })
        .expect(409);

      expect(dupRes.body.success).toBe(false);
      expect(dupRes.body.error.code).toBe('EMAIL_EXISTS');
    });

    test('invalid email is rejected with 400', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      const res = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send({ ...validUser, email: 'not-an-email' })
        .expect(400);

      expect(res.body.success).toBe(false);
    });

    test('weak password is rejected according to password policy', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      const res = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send({ ...validUser, password: 'password123' })
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('role escalation and mass assignment are prevented on registration', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      const res = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send({
          ...validUser,
          role: 'ADMIN',
          isActive: false,
          passwordHash: 'fake_hash',
        })
        .expect(201);

      expect(res.body.data.user.role).toBe('USER');
      expect(res.body.data.user.isActive).toBe(true);

      const dbUser = User.findByEmail('alice.johnson@example.com', { includePasswordHash: true });
      expect(dbUser.role).toBe('USER');
      expect(dbUser.passwordHash).not.toBe('fake_hash');
    });

    test('password is stored as a bcrypt hash and never plaintext', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const dbUser = User.findByEmail('alice.johnson@example.com', { includePasswordHash: true });
      expect(dbUser.passwordHash).toBeDefined();
      expect(dbUser.passwordHash).not.toBe(validUser.password);
      expect(await bcrypt.compare(validUser.password, dbUser.passwordHash)).toBe(true);
    });
  });

  describe('LOGIN & SESSION FIXATION', () => {
    test('valid login succeeds, regenerates session ID, and sets secure cookie attributes', async () => {
      const { agent, csrfToken, initialSetCookie } = await getCsrfAndAgent();
      const initialSid = extractSessionIdValue(initialSetCookie);

      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const loginRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: validUser.email, password: validUser.password })
        .expect(200);

      expect(loginRes.body.success).toBe(true);
      expect(loginRes.body.data.user.email).toBe('alice.johnson@example.com');
      expect(loginRes.body.data.user.passwordHash).toBeUndefined();
      expect(loginRes.body.data.csrfToken).toBeDefined();

      const loginCookie = extractSessionCookie(loginRes.headers['set-cookie']);
      const postLoginSid = extractSessionIdValue(loginRes.headers['set-cookie']);
      expect(loginCookie).toContain('HttpOnly');
      expect(loginCookie).toContain('SameSite=Lax');
      expect(postLoginSid).toBeTruthy();
      expect(postLoginSid).not.toBe(initialSid);
    });

    test('invalid password and unknown account return identical generic 401 errors', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const wrongPassRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: validUser.email, password: 'WrongPassword!999' })
        .expect(401);

      const unknownRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: 'nobody@example.com', password: validUser.password })
        .expect(401);

      expect(wrongPassRes.body.error.message).toBe('Invalid email or password.');
      expect(unknownRes.body.error.message).toBe('Invalid email or password.');
    });

    test('inactive account is rejected with 403', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      const regRes = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      User.updateActiveById(regRes.body.data.user.id, false);

      const res = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: validUser.email, password: validUser.password })
        .expect(403);

      expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    });
  });

  describe('SESSION & ACCESS CONTROL', () => {
    test('unauthenticated requests to /api/auth/me receive 401', async () => {
      await request(app).get('/api/auth/me').expect(401);
    });

    test('authenticated user can access /api/auth/me and session survives backend restart in SQLite', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const loginRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: validUser.email, password: validUser.password })
        .expect(200);

      const activeCookie = extractSessionCookie(loginRes.headers['set-cookie']).split(';')[0];

      // Simulates page refresh sending only the HttpOnly cookie
      const meRes = await agent.get('/api/auth/me').expect(200);
      expect(meRes.body.data.user.email).toBe('alice.johnson@example.com');
      expect(meRes.body.data.user.passwordHash).toBeUndefined();

      // Simulate full backend restart: close SQLite connection, reopen it, and rebuild Express app
      closeDatabase();
      const reconnected = await connectDatabase(dbPath);
      expect(reconnected).toBe(true);
      const restartedApp = createApp(buildTestConfig());

      const afterRestartRes = await request(restartedApp)
        .get('/api/auth/me')
        .set('Cookie', activeCookie)
        .expect(200);

      expect(afterRestartRes.body.data.user.email).toBe('alice.johnson@example.com');
    });

    test('logout invalidates the session in SQLite and old session cookie cannot be reused', async () => {
      const { agent, csrfToken } = await getCsrfAndAgent();

      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const loginRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: validUser.email, password: validUser.password })
        .expect(200);

      const activeCookie = extractSessionCookie(loginRes.headers['set-cookie']).split(';')[0];
      const postLoginCsrf = loginRes.body.data.csrfToken;

      await agent
        .post('/api/auth/logout')
        .set('X-CSRF-Token', postLoginCsrf)
        .expect(200);

      // Replaying the old session cookie manually must be rejected
      await request(app).get('/api/auth/me').set('Cookie', activeCookie).expect(401);
    });

    test('requireAdmin blocks USER role and allows ADMIN role; body userId cannot spoof identity', async () => {
      const express = require('express');
      const { createSessionMiddleware } = require('../src/config/session');
      const { requireCsrf } = require('../src/middleware/csrf');
      const { createAuthRouter } = require('../src/routes/authRoutes');
      const { errorHandler, notFoundHandler } = require('../src/middleware/errorHandler');

      const testApp = express();
      testApp.use(express.json());
      testApp.use(createSessionMiddleware(buildTestConfig()));
      testApp.use('/api', requireCsrf);
      testApp.use('/api/auth', createAuthRouter(buildTestConfig()));
      testApp.use('/api/test', attachTestProtectedRoutes());
      testApp.use(notFoundHandler);
      testApp.use(errorHandler);

      const { agent, csrfToken } = await getCsrfAndAgent(testApp);
      await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send(validUser)
        .expect(201);

      const loginRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: validUser.email, password: validUser.password })
        .expect(200);

      const sessionCsrf = loginRes.body.data.csrfToken;

      // Normal USER is denied admin route
      await agent.get('/api/test/admin-only').expect(403);

      // Attempting to spoof another userId in request body does not change req.user.id
      const fakeId = crypto.randomUUID();
      const mutateRes = await agent
        .post('/api/test/protected-mutation')
        .set('X-CSRF-Token', sessionCsrf)
        .send({ userId: fakeId })
        .expect(200);

      expect(mutateRes.body.data.actorId).toBe(loginRes.body.data.user.id);
      expect(mutateRes.body.data.actorId).not.toBe(fakeId);

      // Promote user to ADMIN directly in DB to verify requireAdmin
      User.updateRoleById(loginRes.body.data.user.id, 'ADMIN');
      await agent.get('/api/test/admin-only').expect(200);
    });
  });

  describe('CSRF, COOKIES & RATE LIMITING', () => {
    test('state-changing requests without valid CSRF token are rejected with 403', async () => {
      const { agent } = await getCsrfAndAgent();

      const missingRes = await agent.post('/api/auth/register').send(validUser).expect(403);
      expect(missingRes.body.error.code).toBe('CSRF_INVALID');

      const wrongRes = await agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', 'invalid-token')
        .send(validUser)
        .expect(403);
      expect(wrongRes.body.error.code).toBe('CSRF_INVALID');
    });

    test('login rate limiting returns 429 after exceeding max attempts', async () => {
      const limitedApp = createApp(buildTestConfig({ loginRateLimitMax: 3 }));
      const { agent, csrfToken } = await getCsrfAndAgent(limitedApp);

      for (let i = 0; i < 3; i += 1) {
        await agent
          .post('/api/auth/login')
          .set('X-CSRF-Token', csrfToken)
          .send({ email: 'missing@example.com', password: 'WrongPassword!1' })
          .expect(401);
      }

      const blockedRes = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: 'missing@example.com', password: 'WrongPassword!1' })
        .expect(429);

      expect(blockedRes.body.error.code).toBe('TOO_MANY_REQUESTS');
    });

    test('production session middleware enforces secure, httpOnly, sameSite=none cookies', () => {
      const express = require('express');
      const { createSessionMiddleware } = require('../src/config/session');
      const prodApp = express();
      prodApp.set('trust proxy', 1);
      prodApp.use(createSessionMiddleware(buildTestConfig({ nodeEnv: 'production' })));
      prodApp.get('/set', (req, res) => {
        req.session.csrfToken = 'abc';
        res.json({ ok: true });
      });

      return request(prodApp)
        .get('/set')
        .set('X-Forwarded-Proto', 'https')
        .expect(200)
        .then((res) => {
          const cookie = extractSessionCookie(res.headers['set-cookie']);
          expect(cookie).toContain('HttpOnly');
          expect(cookie).toContain('Secure');
          expect(cookie).toContain('SameSite=None');
        });
    });
  });
});
