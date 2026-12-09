# TrustVault — Development Prompt & Decision Log

This log tracks key architectural prompts, generated outputs, issues discovered during implementation, and how they were resolved.

---

## Entry 1 — 2026-12-06 — Phase 1: Architecture, Schema Design & Threat Modeling
- **Goal:** Establish a complete security-first architecture before writing application code.
- **What Was Designed:**
  - Three-tier architecture: React + MUI frontend (Vercel), Express REST API (Render), MongoDB Atlas (replica set for transactions), and private S3-compatible object storage (Cloudflare R2 / AWS S3).
  - Server-side session auth (`express-session` + `connect-mongo`) with `HttpOnly` cookies and a session-bound Synchronizer CSRF token (`X-CSRF-Token`) instead of deprecated `csurf`.
  - Backend-proxied streaming for `/view` and `/download` with `Cache-Control: no-store` so revocation takes effect immediately without lingering signed URLs.
  - Transactional HMAC-SHA256 hash-chained `AuditLogs` serialized via an `AuditChainState` singleton document.
- **Design Risks Caught Early:**
  - Cross-origin production cookies between `vercel.app` and `onrender.com` require `trust proxy: 1`, `sameSite: 'none'`, and `secure: true`.
  - Failed authorization (`403`) audit events must commit in an independent transaction so they are not rolled back with rejected actions.
  - Concurrent audit log writes must serialize on `AuditChainState` to prevent hash-chain forks.

## Entry 2 — 2026-12-06 — Phase 2: Project Initialization & Connectivity Baseline
- **Goal:** Initialize `frontend/` (React + Vite + MUI) and `backend/` (Express + Mongoose), configure environment templates, implement `GET /api/health`, and verify frontend-backend communication.
- **Decisions & Corrections Made:**
  - Chose CommonJS (`require`/`module.exports`) for `backend/` so Jest + Supertest run cleanly without experimental ESM flags in later phases.
  - Chose React `^18.3.1` with `@mui/material` v6 and `react-router-dom` v6 on `frontend/` to avoid peer-dependency friction with React Testing Library.
  - Separated `backend/src/app.js` from `backend/src/server.js` so tests can mount the Express app without binding a live network port.
  - Encountered Windows PowerShell `ExecutionPolicy` blocking `npm.ps1`; documented and used `npm.cmd` in PowerShell commands.
  - Checked for `git` in the local environment and noted it is not yet installed on this machine; documented exact installation and initial-commit instructions rather than assuming Git was available.
- **Git Commit:** *(Pending — awaiting local Git installation and user verification of `.env` + commit)*

## Entry 3 — 2026-12-06 — Phase 3: Authentication & Secure Session Management
- **Goal:** Implement `User` model, `bcrypt` hashing, MongoDB-backed `express-session` + `connect-mongo`, CSRF protection, login rate limiting, `requireAuth`/`requireGuest`/`requireAdmin` middleware, React auth context/pages, and Jest + Supertest security tests.
- **Decisions & Corrections Made:**
  - Configured `MONGOMS_DOWNLOAD_DIR` inside `backend/.cache/mongodb-binaries` (ignored in `.gitignore`) after discovering `mongodb-memory-server` failed in sandbox when writing to `%USERPROFILE%\.cache`.
  - Normalized email addresses with `.trim().toLowerCase()` rather than `validator.normalizeEmail()` default dot-stripping so addresses like `first.last@example.com` are preserved predictably while still preventing case/whitespace duplicates.
  - Bound a fresh `csrfToken` inside `authController.login` immediately after `req.session.regenerate()` because regenerating the session clears pre-login session properties.
  - Verified that `npm` `allowScripts` warning on `bcrypt` did not prevent runtime execution (`bcrypt.hash` verified working on Node v26.14.0).
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 4 — 2026-12-06 — Phase 4: Secure Document Management & Private File Storage
- **Goal:** Implement `Document` model, private S3-compatible / local-dev storage service, signature-validated upload, owner-only listing, details, inline streaming preview, deletion consistency, frontend document management pages, and automated security tests.
- **Decisions & Corrections Made:**
  - Implemented a zero-dependency magic-byte signature validator (`backend/src/utils/fileValidation.js`) instead of ESM-only `file-type` v17+ so CommonJS Jest tests run cleanly.
  - Ordered `requireAuth` **before** `multer` on `POST /api/documents/upload` so unauthenticated callers are rejected with `401` before buffering up to 10 MB into memory.
  - Explicitly unset `Content-Type` (`{ 'Content-Type': undefined }`) on Axios `FormData` upload calls in `documentService.js` so `apiClient`'s default `application/json` header does not break `multipart/form-data` boundaries.
  - Added two-phase deletion consistency (`deleteObject` first, then `status: 'DELETED'` in MongoDB) and upload failure orphan cleanup (`deleteObject` in `catch`), verified by fault-injection unit tests.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 5 — 2026-12-06 — Phase 5: Document Sharing & Permission Management
- **Goal:** Implement `DocumentPermission` model, `GET /api/users/search`, document sharing (`POST /api/documents/:id/share`), `GET /api/documents/shared`, permission listing/updates, unified `requireDocumentAccess` enforcement (`OWNER`, `VIEW`, `DOWNLOAD`), `GET /api/documents/:id/download`, frontend sharing UI, and security tests.
- **Decisions & Corrections Made:**
  - Used a **partial unique index** (`{ documentId: 1, sharedWithUserId: 1 }`, `partialFilterExpression: { isActive: true }`) on `DocumentPermission` so duplicate active shares are prevented at the database level while preserving historical inactive/revoked records for Phase 6.
  - Replaced `requireDocumentOwner` on `GET /:id` and `GET /:id/view` with `requireDocumentAccess('VIEW')`, while keeping `requireDocumentOwner` strictly on `/share`, `/permissions`, and `DELETE /:id` so `DOWNLOAD` recipients cannot re-share or delete documents.
  - Updated `GET /api/documents/:id` response shape to return `{ document, access, owner }` and updated `DocumentDetailsPage.jsx` and `DocumentPreviewPage.jsx` accordingly so existing Phase 4 behavior remains intact while dynamically showing/hiding Download and Share controls.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 6 — 2026-12-06 — Phase 6: Immediate Access Revocation
- **Goal:** Implement `DELETE /api/documents/:id/permissions/:permissionId`, atomic revocation with history preservation, non-destructive re-sharing, active stream abort registry, frontend revocation + history + re-share UI, and revocation/concurrency security tests.
- **Mistake Discovered & Corrected:**
  - In Phase 5, `sharingService.shareDocument` had a reactivation branch that mutated an existing inactive `DocumentPermission` record (`revokedAt = null`, `isActive = true`), which would have erased historical revocation timestamps upon re-sharing. Replaced it with creating a brand-new `DocumentPermission` record whenever no active grant exists (backed by the partial unique index `{ isActive: true }`), preserving all prior `revokedAt`/`revokedBy` history.
  - Switched `updateDocumentPermission` and `revokeDocumentPermission` to atomic conditional `findOneAndUpdate({ ..., isActive: true }, ...)` operations so a concurrent `PATCH` can never overwrite a concurrent `DELETE` revocation.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 7 — 2026-12-06 — Phase 7: Tamper-Evident Audit Logging
- **Goal:** Implement `AuditLog` + `AuditChainState` models, deterministic canonical HMAC-SHA256 hash chaining, transactional audit integration across all 13 security events, `verifyAuditChain` integrity checker, scoped `/api/audit` endpoints, frontend `AuditLogsPage`, and `MongoMemoryReplSet` tamper/concurrency tests.
- **Decisions & Corrections Made:**
  - Replaced `MongoMemoryServer` with `MongoMemoryReplSet` in `backend/tests/audit.test.js` so real MongoDB ACID transactions (`runWithAuditTransaction`) are exercised, proving that a simulated `AuditLog.create` failure rolls back `shareDocument` cleanly.
  - Added `AuditChainState` tail-verification inside `verifyAuditChain` so deleting even the **final** record in `auditlogs` (which leaves no sequence gap in `1..N-1`) is still detected as a tail mismatch.
  - Checked `GET /api/documents/:id/audit` against `Document.findById` (including `DELETED` documents) rather than `status: 'ACTIVE'` so document owners can still inspect the full audit trail—including `DOCUMENT_DELETE`—after deleting a document.
  - Explicitly documented that application-level HMAC hash chaining detects DB-only edits without `AUDIT_INTEGRITY_SECRET`, but cannot stop a DBA who also compromises the server's `AUDIT_INTEGRITY_SECRET`.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 8 — 2026-12-06 — Phase 8: Complete Frontend Integration & Professional UI
- **Goal:** Inspect the entire codebase for UI/API gaps, implement missing pages (`ManagePermissionsPage`, `UserProfilePage`, `AdminAuditVerifyPage`), build a responsive enterprise Sidebar Drawer layout (`MainLayout.jsx`), add `GET /api/dashboard` and `GET /api/documents/recent`, fix mobile navbar overflow and stale CSRF token edge cases, and add React Testing Library + dashboard tests.
- **Gaps & Bugs Found and Fixed:**
  - `MyDocumentsPage`, `DocumentDetailsPage`, `AuditLogsPage` existed, but dedicated `ManagePermissionsPage` (`/documents/:id/permissions`), `UserProfilePage` (`/profile`), and `AdminAuditVerifyPage` (`/admin/audit-verification` with `AdminRoute`) were missing.
  - Replaced single-row top `Navbar` links (which crowded mobile viewports) with a responsive MUI `Drawer` sidebar (`permanent` on `md+` desktop/laptop, `temporary` toggle drawer on `xs/sm` tablet/mobile).
  - Added `GET /api/dashboard` and `GET /api/documents/recent` backed by real MongoDB aggregations (`AuditLog`, `Document`, `DocumentPermission`) and ensured revoked documents immediately disappear from Recently Accessed Documents.
  - Added automatic single-retry CSRF token refresh in `apiClient.js` on `403 CSRF_INVALID`.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 9 — 2026-12-06 — Phase 9: Complete Security Testing, Bug Fixing & Final Validation
- **Goal:** Perform full security audit, run `npm audit`, add edge-case/injection/production-readiness/stream-abort tests, expand frontend tests, and fix confirmed issues.
- **Defects Discovered & Fixed:**
  - `errorHandler.js`: `entity.parse.failed` JSON syntax errors now return clean `400 INVALID_JSON` without leaking parser internals, and `err.status` fallback is handled.
  - `authValidators.js` & `documentValidators.js`: Added `.isString()` before `.trim()` and length limits on login email/password to prevent NoSQL operator object injection and oversized inputs.
  - `documentController.js`: Added `[\r\n"]` stripping on `Content-Disposition` filename header as defense-in-depth.
  - `app.js`: Changed disallowed CORS origin error from generic `Error` (`500`) to `AppError(..., 403, 'CORS_FORBIDDEN')`.
  - `LoginPage.jsx`: Hardened `location.state.from` redirect validation (`startsWith('/') && !startsWith('//') && !startsWith('/\\')`) to block open redirects.
  - Added `backend/tests/securityValidation.test.js` (including real HTTP socket `PassThrough` stream interruption test) and expanded `frontend/tests/appSecurity.test.jsx` to 10 tests.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 10 — 2026-12-06 — Phase 10: Production Deployment Configuration & Readiness
- **Goal:** Prepare TrustVault for production deployment on Vercel, Render, MongoDB Atlas, and Cloudflare R2 / AWS S3 without fabricating live URLs or credentials.
- **Changes Made:**
  - Hardened `env.js` to normalize `FRONTEND_URL` via `new URL(rawFrontendUrl).origin` (preventing trailing-slash CORS mismatches) and enforce `https://` in `NODE_ENV=production`.
  - Updated `server.js` to fail fast in production if MongoDB Atlas connection fails, run `ensureIndexes()` across all models on startup, and handle `SIGTERM`/`SIGINT` gracefully.
  - Added `render.yaml`, `frontend/vercel.json` (SPA routing + security headers), `engines` in `backend/package.json`, and `docs/DEPLOYMENT.md` covering MongoDB Atlas, private R2/S3 bucket setup, env var checklist, monitoring, backups, rollback, and 11-step live verification.
  - Verified no deployment CLIs (`vercel`, `render`, `gh`, `git`) or personal cloud credentials exist locally; documented exact manual steps for the user to deploy and verify live URLs.
- **Git Commit:** *(Pending — awaiting local Git installation)*

## Entry 11 — 2026-12-06 — Phase 11: Final Submission Preparation
- **Goal:** Perform final code/config inspection, finalize `README.md`, `THREATS.md`, and `PROMPTS.md`, create `INTERVIEW_NOTES.md` and `docs/DEMO_PLAN.md`, and run final regression tests.
- **Corrections & Quality Checks Made:**
  - Fixed a stale Phase 4 placeholder description on `GET /api/documents/shared` in `README.md`, added `GET /api/dashboard`, `GET /api/documents/recent`, `GET /api/health`, database design overview, problem statement, key features, and honest placeholders for screenshots and live URLs.
  - Created `INTERVIEW_NOTES.md` and `docs/DEMO_PLAN.md` referencing exact verified file paths, middleware, and API endpoints.
  - Verified `.gitignore` excludes `node_modules/`, `.env`, `.env.*`, `dist/`, `.cache/`, and `backend/.private-storage/`, and verified only `.env.example` placeholder files exist.
- **Git Commit:** *(Pending — awaiting user's local Git installation & private GitHub push)*
