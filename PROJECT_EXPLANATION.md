# TrustVault — Complete Project Explanation & Code Walkthrough

This guide explains how **TrustVault** works from end to end in plain, beginner-friendly language while staying 100% accurate to the real codebase.

---

## 1. Overall Application Architecture

TrustVault uses a **three-tier, backend-enforced security architecture**. Think of the React frontend as a helpful storefront display, while the Express backend is the security guard standing in front of both the database (MongoDB Atlas) and the locked vault (private S3/R2 storage). Even if someone bypasses the storefront and calls the API directly with `curl` or Postman, the security guard checks every request against the database before returning a single byte.

```mermaid
flowchart TD
    User["User Browser (React + MUI SPA on Vercel)"]
    API["Express.js REST API (Render)"]
    DB["MongoDB Atlas (Replica Set)"]
    Vault["Private Cloud Storage (R2 / S3 Bucket)"]

    User -->|"HTTPS + HttpOnly Cookie + X-CSRF-Token"| API
    API -->|"Sessions, Users, Docs, Permissions, AuditLogs"| DB
    API -->|"PutObject / GetObject / DeleteObject (Private ACL)"| Vault
```

---

## 2. Important Folders and Files

### Backend (`backend/src/`)
- `server.js` — Entry point (`startServer()`): validates `.env`, connects to MongoDB, verifies indexes (`ensureIndexes()`), starts Express, and handles graceful shutdown.
- `app.js` — `createApp(config)`: wires security middleware (`helmet`, `cors`, `express.json`, `createSessionMiddleware`, `requireCsrf`) and mounts all `/api/*` routers. Kept separate from `server.js` so Supertest tests can import `app` without opening a network port.
- `config/` — `env.js` (`validateEnv`), `db.js` (`connectDatabase`, `getDatabaseStatus`), `session.js` (`createSessionMiddleware` using `connect-mongo`).
- `models/` — `User.js`, `Document.js`, `DocumentPermission.js`, `AuditLog.js`, `AuditChainState.js`.
- `middleware/` — `auth.js` (`requireAuth`, `requireGuest`, `requireAdmin`), `csrf.js` (`getCsrfTokenHandler`, `requireCsrf`), `documentAuth.js` (`validateObjectId`, `makeDocumentAuthMiddleware`), `upload.js` (`uploadSingleDocument`), `rateLimiters.js`, `errorHandler.js`.
- `services/` — `authService.js`, `documentService.js`, `sharingService.js`, `storageService.js`, `userService.js`, `dashboardService.js`, `auditService.js`, `auditVerificationService.js`.
- `controllers/` & `routes/` — Thin HTTP layers translating requests into service calls.
- `utils/` — `AppError.js`, `fileValidation.js`, `auditHash.js`, `activeStreamRegistry.js`.
- `validators/` — `authValidators.js`, `documentValidators.js`.

### Frontend (`frontend/src/`)
- `App.jsx` — Defines all routes using `ProtectedRoute`, `GuestRoute`, and `AdminRoute`.
- `context/AuthContext.jsx` — Restores the logged-in user on page reload via `GET /api/auth/me` and handles login, registration, logout, and `401` session expiration.
- `services/apiClient.js` — Shared Axios instance (`withCredentials: true`), automatic in-memory `X-CSRF-Token` attachment, single-retry CSRF refresh, and `401` session-expiry detection.
- `services/` — `authService.js`, `documentService.js`, `userService.js`, `auditService.js`, `dashboardService.js`, `healthService.js`.
- `components/layout/MainLayout.jsx` — Responsive Enterprise Sidebar Drawer (authenticated) and public top bar (guests).
- `components/documents/` — `ShareDocumentDialog.jsx`, `DeleteConfirmDialog.jsx`, `RevokeConfirmDialog.jsx`.
- `pages/` — `LandingPage.jsx`, `RegisterPage.jsx`, `LoginPage.jsx`, `DashboardPage.jsx`, `UploadDocumentPage.jsx`, `MyDocumentsPage.jsx`, `SharedWithMePage.jsx`, `DocumentDetailsPage.jsx`, `DocumentPreviewPage.jsx`, `ManagePermissionsPage.jsx`, `AuditLogsPage.jsx`, `UserProfilePage.jsx`, `AdminAuditVerifyPage.jsx`, `NotFoundPage.jsx`.

---

## 3. Core Flows Explained

### A. Frontend-to-Backend Communication & API Request Lifecycle
Every HTTP request goes through the same predictable pipeline in `backend/src/app.js`:
1. **`helmet()`** adds security headers (disables `X-Powered-By`, adds `X-Content-Type-Options: nosniff`).
2. **`cors()`** rejects unknown browser origins with `403 CORS_FORBIDDEN` and allows `credentials: true` only for `config.frontendUrl`.
3. **`express.json({ limit: '1mb' })`** parses JSON safely; malformed JSON triggers `400 INVALID_JSON` in `errorHandler.js`.
4. **`createSessionMiddleware(config)`** reads the `trustvault.sid` cookie and loads the user's session from MongoDB (`sessions` collection).
5. **`requireCsrf`** checks that any `POST`, `PUT`, `PATCH`, or `DELETE` request includes an `X-CSRF-Token` header matching `req.session.csrfToken` (using constant-time `crypto.timingSafeEqual`).
6. **Route-specific middleware** (`requireAuth`, validators, `requireDocumentAccess` / `requireDocumentOwner`) validates identity, inputs, and permissions before the controller runs.

### B. Authentication Flow
```mermaid
sequenceDiagram
    participant B as Browser (React)
    participant S as Express API
    participant M as MongoDB (users + sessions)

    B->>S: GET /api/auth/csrf-token
    S-->>B: { csrfToken } + Set-Cookie: trustvault.sid (anon)
    B->>S: POST /api/auth/login (email, password, X-CSRF-Token)
    S->>M: User.findOne({ email }).select('+passwordHash')
    S->>S: bcrypt.compare(password, passwordHash)
    S->>S: req.session.regenerate() (new Session ID!)
    S->>M: Save session { userId, role, csrfToken }
    S->>M: auditService.recordEvent(LOGIN_SUCCESS)
    S-->>B: { user, csrfToken } + Set-Cookie: trustvault.sid (HttpOnly)
```
On page refresh, `AuthContext.jsx` calls `GET /api/auth/me`. `requireAuth` reads `req.session.userId`, queries `User.findById(...)` to make sure the user still exists and `isActive === true`, and restores `user` in React state without ever touching `localStorage`.

### C. Document Upload Flow
1. Frontend `UploadDocumentPage.jsx` sends `multipart/form-data` via `uploadDocument()` in `documentService.js` (`Content-Type: undefined` so Axios sets the multipart boundary).
2. On the backend (`documentRoutes.js`), **`requireAuth` runs BEFORE `uploadSingleDocument` (`multer`)** so unauthenticated users are blocked with `401` before any bytes buffer in RAM.
3. `uploadDocumentValidation` checks `title` and `description`.
4. `createDocument` (`documentService.js`) calls `validateUploadedFile()` (`fileValidation.js`), which verifies MIME type, extension, and **raw magic bytes** (`%PDF-`, PNG header, JPEG header, DOCX ZIP header, UTF-8 text without null bytes) and computes a SHA-256 checksum.
5. `generateStorageKey()` creates `documents/<uuid>` (never using `originalFilename`!).
6. `storageService.putObject()` stores the file privately, then `runWithAuditTransaction` saves the `Document` record and `DOCUMENT_UPLOAD` audit log inside a MongoDB transaction. If DB/audit saving fails, `catch` deletes the uploaded object so no orphan remains.

### D. Sharing, Permission Checking & Immediate Revocation Flow
```mermaid
flowchart LR
    Req["GET /view or /download"] --> Auth["requireAuth (load req.user)"]
    Auth --> Doc["Load ACTIVE Document"]
    Doc --> OwnerCheck{"doc.ownerId == req.user.id?"}
    OwnerCheck -->|Yes| Allow["Grant OWNER access"]
    OwnerCheck -->|No| PermCheck["Query DocumentPermission (isActive: true)"]
    PermCheck -->|Missing / Revoked| Deny403["403 ACCESS_DENIED + Audit UNAUTHORIZED_*"]
    PermCheck -->|VIEW on /download| DenyDL["403 DOWNLOAD_NOT_ALLOWED + Audit"]
    PermCheck -->|Allowed| AuditAndStream["Record AuditLog -> Stream Bytes (no-store)"]
```
- **Sharing (`POST /api/documents/:id/share`):** Owner-only. Rejects self-sharing, unknown emails, invalid permissions, and duplicate active shares (enforced by a partial unique index `{ documentId: 1, sharedWithUserId: 1 }` where `isActive: true`).
- **Revocation (`DELETE /api/documents/:id/permissions/:permissionId`):** Atomically sets `{ isActive: false, revokedAt: new Date(), revokedBy }` via `findOneAndUpdate({ _id, documentId, isActive: true }, ...)` inside an audit transaction, preserves the historical row, and calls `activeStreamRegistry.abortStreams(...)` to destroy any in-flight stream on that server instance.
- **Re-sharing:** Creates a **brand-new** `DocumentPermission` document so the earlier `revokedAt` history stays intact.

### E. Audit Log Generation & Hash-Chain Verification
- Every security event goes through `createAuditService` (`auditService.js`), which serializes appends through an in-process async queue plus atomic conditional updates on `AuditChainState` (`_id: 'global'`).
- `computeAuditHash()` (`auditHash.js`) sorts nested keys alphabetically, converts dates to ISO strings, strips sensitive fields (`sanitizeMetadata`), and calculates `HMAC-SHA256(AUDIT_INTEGRITY_SECRET, canonicalPayload)` including `sequenceNumber` and `previousHash`.
- `verifyAuditChain()` (`auditVerificationService.js`, Admin-only via `GET /api/audit/verify`) loads all logs sorted by `sequenceNumber: 1`, checks continuity `1..N`, checks `previousHash` links back to `GENESIS_HASH` (`'0'.repeat(64)`), recomputes every `HMAC-SHA256`, and compares against `AuditChainState` to detect tail deletions.

---

## 4. Detailed Code Walkthroughs (Actual Files & Functions)

### 1. `backend/src/app.js` (`createApp`)
- **What it does:** Assembles Express middleware (`helmet`, `cors`, `morgan`, `express.json`, `createSessionMiddleware`, `requireCsrf`), wires `storageService` and `auditService`, and mounts `/api/health`, `/api/auth`, `/api/users`, `/api/dashboard`, `/api/documents`, `/api/audit`, plus `notFoundHandler` and `errorHandler`.
- **Why it exists:** Isolates Express setup from `server.js` so Jest + Supertest can test the real app without port conflicts.
- **Security enforced:** `trust proxy: 1` in production, exact origin CORS check returning `403 CORS_FORBIDDEN`, `1mb` JSON limit, global `/api` CSRF protection.
- **Connects to:** `server.js`, all `routes/*.js`, `config/session.js`, `middleware/csrf.js`, `middleware/errorHandler.js`.

### 2. `backend/src/middleware/auth.js` (`requireAuth`, `requireGuest`, `requireAdmin`)
- **What it does:** Guards routes based on server-side session state and fresh MongoDB user records.
- **Important functions:**
  - `requireAuth`: verifies `req.session.userId`, queries `User.findById(...)`, destroys the session and clears `trustvault.sid` if missing or `!user.isActive`, and attaches `req.user = user.toSafeObject()`.
  - `requireGuest`: blocks already-authenticated users from `/register` and `/login`.
  - `requireAdmin`: checks `req.user.role === 'ADMIN'` (used on `/api/audit/verify`).
- **Security enforced:** Identity never comes from `req.body`; deactivated users are kicked out on their very next request.

### 3. `backend/src/middleware/documentAuth.js` (`validateObjectId`, `makeDocumentAuthMiddleware`)
- **What it does:** Centralizes document authorization for ownership, sharing, viewing, and downloading.
- **Important functions:**
  - `validateObjectId(paramName)`: returns `400 INVALID_ID` on malformed MongoDB ObjectIds.
  - `requireDocumentOwner(deniedAction)` & `requireDocumentOwnerOrAdmin(deniedAction)`: checks `doc.ownerId.equals(req.user.id)` (or `ADMIN` for revocation) and logs `UNAUTHORIZED_*` via `logDenied` if denied.
  - `requireDocumentAccess(requiredLevel)`: checks ownership first, then queries `DocumentPermission.findOne({ documentId: doc._id, sharedWithUserId: req.user.id, isActive: true })`. Blocks `VIEW` users on `'DOWNLOAD'` with `403 DOWNLOAD_NOT_ALLOWED` and logs `UNAUTHORIZED_DOWNLOAD_ATTEMPT`.

### 4. `backend/src/services/documentService.js`
- **What it does:** Handles document lifecycle (`createDocument`, `listOwnedDocuments`, `deleteOwnedDocument`, `listRecentlyAccessedDocuments`).
- **Security & consistency:** `createDocument` validates magic bytes, stores under UUID `storageKey`, runs `Document.create` + `DOCUMENT_UPLOAD` audit inside `runWithAuditTransaction`, and cleans up storage on error. `deleteOwnedDocument` removes the private object first, then marks `status: 'DELETED'`, deactivates permissions, and audits `DOCUMENT_DELETE`. `listRecentlyAccessedDocuments` cross-checks live ownership/active permissions so revoked docs disappear immediately.

### 5. `backend/src/services/sharingService.js`
- **What it does:** Implements `shareDocument`, `listSharedWithUser`, `listDocumentPermissions`, `updateDocumentPermission`, and `revokeDocumentPermission`.
- **Security & concurrency:** `shareDocument` always inserts a new `DocumentPermission` record so revoked history is preserved. `updateDocumentPermission` and `revokeDocumentPermission` use atomic conditional `findOneAndUpdate({ _id, documentId, isActive: true }, ...)` inside `auditService.runWithAuditTransaction` so a concurrent update cannot resurrect a revoked permission.

### 6. `backend/src/services/auditService.js` & `auditVerificationService.js`
- **What they do:** `createAuditService` appends tamper-evident logs (`recordEvent`, `runWithAuditTransaction`, `queryAuditLogs`); `verifyAuditChain` independently validates sequence numbers, `previousHash` links, `HMAC-SHA256` hashes, and `AuditChainState` tail state.
- **Connects to:** `AuditLog.js`, `AuditChainState.js`, `utils/auditHash.js`, `controllers/auditController.js`.

### 7. `frontend/src/services/apiClient.js` & `frontend/src/context/AuthContext.jsx`
- **What they do:** `apiClient` attaches `withCredentials: true`, fetches and attaches in-memory `X-CSRF-Token` on mutations, retries once on `403 CSRF_INVALID`, and notifies `AuthContext` on `401` session expiry. `AuthContext` restores user state via `GET /api/auth/me` on startup.

---

## 5. Beginner Learning Sequence (5 Core Concepts)

### Concept 1: Authentication and Sessions
- **Simple Explanation:** Logging in is like showing your ID at a hotel front desk and getting a plain keycard with a random room code (`trustvault.sid`). The hotel computer (`sessions` collection in MongoDB) remembers who owns that code. Your browser sends the `HttpOnly` keycard automatically, and JavaScript cannot read or steal it.
- **Project Example:** `authController.login` calls `req.session.regenerate()` to issue a brand-new keycard after verifying your `bcrypt` password, preventing session fixation.
- **Important Source Files:** `backend/src/config/session.js`, `backend/src/middleware/auth.js`, `backend/src/controllers/authController.js`, `frontend/src/context/AuthContext.jsx`.
- **Practice Exercise:** Trace what happens in `authController.logout` and `requireAuth` if an attacker copies a cookie before logout and replays it after logout.
- **3 Interview Questions:**
  1. Why does `login` call `req.session.regenerate()`?
  2. Why is `passwordHash` marked `select: false` in `User.js`?
  3. Why are session IDs stored in `HttpOnly` cookies instead of `localStorage`?

### Concept 2: MongoDB Data Models & Indexes
- **Simple Explanation:** Schemas define the rules for each collection (required fields, allowed values, field hiding). Indexes act like a book's index—making lookups fast AND enforcing database-level uniqueness rules so duplicate emails or duplicate active shares cannot slip through even under simultaneous requests.
- **Project Example:** `DocumentPermission.js` uses a **partial unique index** (`{ documentId: 1, sharedWithUserId: 1 }` where `isActive: true`) so a user can only have one *active* share per document, while old revoked rows (`isActive: false`) stay safely in history.
- **Important Source Files:** `backend/src/models/User.js`, `backend/src/models/Document.js`, `backend/src/models/DocumentPermission.js`, `backend/src/models/AuditLog.js`.
- **Practice Exercise:** Look at `DocumentPermission.js` and explain why a normal `{ documentId: 1, sharedWithUserId: 1 }` unique index (without `partialFilterExpression`) would break re-sharing after revocation.
- **3 Interview Questions:**
  1. What is a partial unique index and where does TrustVault use one?
  2. Why does `Document.js` store `storageKey` with `select: false`?
  3. How does `AuditLog.js` enforce append-only rules at the Mongoose layer?

### Concept 3: Document Permissions
- **Simple Explanation:** Hiding a "Download" button in React is polite UI, not security—anyone can open DevTools or `curl` and call `/download` directly. Therefore, the backend checks the database on every request to verify whether you are the `OWNER`, have `DOWNLOAD`, or only have `VIEW`.
- **Project Example:** `GET /api/documents/:id/download` runs `requireDocumentAccess('DOWNLOAD')` in `documentAuth.js`, returning `403 DOWNLOAD_NOT_ALLOWED` for `VIEW` users and logging `UNAUTHORIZED_DOWNLOAD_ATTEMPT`.
- **Important Source Files:** `backend/src/middleware/documentAuth.js`, `backend/src/services/sharingService.js`, `backend/src/routes/documentRoutes.js`.
- **Practice Exercise:** Check `documentRoutes.js` and list which middleware runs on `GET /:id/view`, `GET /:id/download`, and `POST /:id/share`.
- **3 Interview Questions:**
  1. What is the difference between `requireDocumentOwner` and `requireDocumentAccess`?
  2. Can a `DOWNLOAD` user share a document with someone else in TrustVault? Why or why not?
  3. How does `updateDocumentPermission` prevent cross-document IDOR?

### Concept 4: Secure Private File Storage
- **Simple Explanation:** Confidential files should never sit in a public folder with guessable names. TrustVault renames every file to a random UUID (`documents/<uuid>`), verifies the file's real magic bytes (not just its `.pdf` extension), stores it in a private bucket, and streams bytes through Express only after checking permissions.
- **Project Example:** `fileValidation.js` checks `%PDF-` at the start of a PDF buffer so an `.html` script renamed to `evil.pdf` is rejected before storage, and `viewDocument` sets `Cache-Control: no-store` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Important Source Files:** `backend/src/utils/fileValidation.js`, `backend/src/middleware/upload.js`, `backend/src/services/storageService.js`, `backend/src/controllers/documentController.js`.
- **Practice Exercise:** Explain why `requireAuth` is placed *before* `uploadSingleDocument` in `documentRoutes.js`.
- **3 Interview Questions:**
  1. Why aren't long-lived presigned S3 URLs used for document viewing/downloading?
  2. How do you clean up if storage upload succeeds but MongoDB `Document.create` fails?
  3. Why does `/view` set `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`?

### Concept 5: Audit Hash Chains
- **Simple Explanation:** Think of a paper ledger where every new line includes a mathematical fingerprint (`HMAC-SHA256`) calculated from its own text **plus** the fingerprint of the line right above it. If anyone changes or deletes an older line, every fingerprint after it stops matching—exposing the tampering immediately.
- **Project Example:** `auditHash.js` canonicalizes each event (sorting keys so JSON order never fluctuates) and computes `HMAC-SHA256(AUDIT_INTEGRITY_SECRET, payload)`. `auditVerificationService.js` walks sequence `1..N` and also compares against `AuditChainState` to catch tail deletions.
- **Important Source Files:** `backend/src/utils/auditHash.js`, `backend/src/services/auditService.js`, `backend/src/services/auditVerificationService.js`, `backend/src/models/AuditChainState.js`.
- **Practice Exercise:** Trace `verifyAuditChain()` in `auditVerificationService.js` when sequence #2 is deleted directly from MongoDB.
- **3 Interview Questions:**
  1. Why do we canonicalize (sort keys of) metadata before computing `currentHash`?
  2. How does `AuditChainState` prevent two concurrent requests from creating two records with `sequenceNumber: 5`?
  3. What can `HMAC-SHA256` chaining detect, and what can it **not** prevent if a rogue DBA has both MongoDB root access and `AUDIT_INTEGRITY_SECRET`?

---

## 6. Final Preparation Checklist (Before Your Evaluation)

- [ ] **Git & Private Repo:** Installed Git, committed all verified code, and pushed to a **Private** GitHub repository (never committing `.env`).
- [ ] **Deployment & Application Availability:** Deployed Render backend (`/api/health` returning `200` + `"database": "connected"`), Vercel frontend, MongoDB Atlas (`trustvault_prod`), and private R2/S3 bucket.
- [ ] **Test Accounts Ready:** Pre-created non-confidential `User A` (Owner), `User B` (Recipient), and `ADMIN` test accounts (plus a harmless sample `.pdf` file and `.png`/`.txt` file).
- [ ] **Live Demo Rehearsed:** Practiced the 5–7 minute flow in `DEMO_SCRIPT.md` using an Incognito window for User B.
- [ ] **Documentation Verified:** Confirmed `README.md` has live URLs and real screenshots after deployment, and reviewed `PROMPTS.md`, `THREATS.md`, `INTERVIEW_NOTES.md`, and `PROJECT_EXPLANATION.md`.
- [ ] **Known Limitations Memorized:** Ready to state honestly that completed downloads cannot be undone, single-instance `activeStreamRegistry` requires pub/sub across multiple servers, and DBA dual-compromise requires external WORM storage.
