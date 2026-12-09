# TrustVault — Technical Interview Questions & Answers (60 Q&As)

Every answer below is written in clear, beginner-friendly language and grounded in the actual TrustVault codebase.

---

## Part 1: Difficult Evaluator Questions (Core Architecture & Security)

**1. Why did you choose this architecture (React SPA + Express REST API + SQLite WAL + Private S3/R2)?**
TrustVault needs strict backend authorization, immediate revocation, ACID transactions for audit consistency, and durable private file storage. Separating the React/MUI UI (Vercel) from the single-instance Express API keeps all security checks on the server; SQLite (`better-sqlite3` in WAL mode) provides fast zero-hop relational queries, foreign keys, `BEGIN IMMEDIATE` ACID transactions, and persistent `SqliteSessionStore` sessions on a mounted SSD disk; and private S3/R2 keeps confidential files off server disks in production.

**2. How do you prevent unauthorized document access?**
Every document endpoint (`/api/documents/:id`, `/view`, `/download`, `/share`, `/permissions`) runs `requireAuth` (verifying the SQLite session and `user.isActive`) followed by `requireDocumentAccess` or `requireDocumentOwner` (`backend/src/middleware/documentAuth.js`), which checks live ownership or an active row in `document_permissions` (`is_active = 1`) in SQLite. UI hiding is never treated as security.

**3. How do you prevent IDOR (Insecure Direct Object Reference)?**
First, `validateId` checks strict UUID v4 format and rejects malformed IDs (`400 INVALID_ID`). Second, `requireDocumentAccess` and `requireDocumentOwner` ignore any client-sent `ownerId` or `userId`, use `req.user.id` from the server session, and check `doc.ownerId === req.user.id` or `document_permissions` on every single request. Third, `updateActivePermission` and `revokeActivePermission` filter by `WHERE id = ? AND document_id = ? AND is_active = 1` so a `permissionId` from Document A cannot alter Document B.

**4. Why use server-side sessions instead of `localStorage` JWT tokens?**
Any JavaScript running on a page (such as an XSS payload) can read `localStorage`, exposing a JWT until it expires. TrustVault stores only an opaque session ID inside an **`HttpOnly` cookie (`trustvault.sid`)** backed by SQLite (`sessions` table). Moreover, JWTs cannot be revoked instantly without a server blocklist, whereas destroying sessions or revoking permissions in SQLite takes effect immediately on the next request.

**5. How does immediate access revocation work?**
`DELETE /api/documents/:id/permissions/:permissionId` calls `revokeDocumentPermission` (`backend/src/services/sharingService.js`), which runs an atomic SQLite `UPDATE document_permissions SET is_active = 0, revoked_at = ?, revoked_by = ?, updated_at = ? WHERE id = ? AND document_id = ? AND is_active = 1` inside a `BEGIN IMMEDIATE` audit transaction. Every subsequent request queries SQLite for `is_active = 1` and immediately fails with `403`, while `activeStreamRegistry.abortStreams` terminates any in-flight stream on that Express instance.

**6. Can a revoked user access an old link or saved document ID?**
No. TrustVault never issues public storage URLs or long-lived presigned S3 URLs. All `/view` and `/download` links route through Express, which re-checks live SQLite permissions on every request and sets `Cache-Control: no-store, no-cache, must-revalidate, private` so browsers cannot serve cached copies. (Honest caveat: bytes from an *already-completed* download on the user's disk cannot be remotely deleted.)

**7. How do you prevent file upload attacks?**
`requireAuth` runs **before** `multer` so unauthenticated callers cannot buffer files in RAM. `uploadSingleDocument` (`backend/src/middleware/upload.js`) caps uploads at `10 MB`. `validateUploadedFile` (`backend/src/utils/fileValidation.js`) checks MIME type, extension, and **raw magic-byte file signatures** (blocking `.html` or executables renamed to `.pdf`). Filenames are sanitized for display only (`sanitizeFilename`), `storageKey` is a random UUID (`documents/<uuid>`), and `/view` sets `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.

**8. How does the audit hash chain work?**
Each `AuditLog` entry receives a `sequenceNumber` (`1, 2, 3...`), server-generated `timestamp`, `eventId`, and `previousHash` (starting from `GENESIS_HASH = '0'.repeat(64)`). `computeAuditHash` (`backend/src/utils/auditHash.js`) deterministically sorts all nested keys (`canonicalizeValue`) and computes `HMAC-SHA256(AUDIT_INTEGRITY_SECRET, payload)`. Modifying, deleting, or reordering any record breaks sequence continuity, `previousHash` linkage, or the recalculated HMAC in `verifyAuditChain` (`backend/src/services/auditVerificationService.js`).

**9. Can a database or host administrator alter the audit records?**
Honestly: **yes, if they hold full authority.** Application-level guards block `.updateOne()` / `.deleteOne()` in app code, and `HMAC-SHA256` detects direct SQLite edits made by someone who does *not* know `AUDIT_INTEGRITY_SECRET`. However, a host/DBA administrator who has file access to `trustvault.sqlite` **and** compromises the server's `AUDIT_INTEGRITY_SECRET` could rewrite the table. True administrator-proof immutability requires shipping logs in real time to external WORM storage (e.g., AWS S3 Object Lock).

**10. What happens if SQLite initialization fails or the database closes?**
`server.js` aborts startup if `connectDatabase` fails, and `createSessionMiddleware` refuses to fall back to `MemoryStore` when SQLite is disconnected. If a database call fails mid-operation, `errorHandler.js` returns generic `500` JSON in production without leaking file paths, while `GET /api/health` reports `database: 'disconnected'` with HTTP `503`.

**11. What happens if private file storage fails?**
On upload (`documentService.js`), if `storageService.putObject` fails, SQLite metadata is never written. If `putObject` succeeds but `Document.create` or audit persistence fails, the `catch` block calls `storageService.deleteObject(storageKey)` to prevent orphaned files. On deletion (`deleteOwnedDocument`), TrustVault deletes from private storage *first*; if storage deletion throws, it aborts before marking the SQLite row `DELETED` so metadata remains consistent and retryable.

**12. What would you improve with more time?**
1) Ship audit events to external WORM storage (S3 Object Lock / SIEM) for DBA-proof immutability; 2) Add Redis pub/sub for cross-instance `activeStreamRegistry` stream interruption; 3) Integrate ClamAV malware scanning for uploaded files; 4) Upgrade `react-router-dom` from v6 to `>=7.18.7` to clear package audit advisories; 5) Add MFA (TOTP) and per-account lockout alongside IP rate limiting.

---

## Part 2: React & Frontend

**13. How does `AuthContext.jsx` restore a user's session when they refresh the browser?**
On mount (`useEffect`), `AuthContext.jsx` calls `restoreSession()`, which calls `getCurrentUser()` (`GET /api/auth/me`) and `fetchCsrfToken()`. While `isLoading` is `true`, `ProtectedRoute` and `GuestRoute` show a `CircularProgress` spinner instead of prematurely redirecting.

**14. How does `ProtectedRoute` differ from `AdminRoute`?**
`ProtectedRoute.jsx` checks `isAuthenticated` and redirects guests to `/login` (saving `location.pathname` in `state.from`). `AdminRoute.jsx` additionally checks `user?.role === 'ADMIN'`, showing an Access Denied alert to ordinary `USER` accounts—while the backend `requireAdmin` middleware enforces the real gate on `/api/audit/verify`.

**15. How does the frontend preview PDFs and images without a public storage URL?**
`DocumentPreviewPage.jsx` calls `fetchDocumentViewBlob(id)` (`GET /api/documents/:id/view` with `responseType: 'blob'`), converts the authenticated binary response into a temporary in-memory `URL.createObjectURL(blob)`, renders it inside an `<iframe>` or `<img>`, and calls `URL.revokeObjectURL` in the `useEffect` cleanup to avoid memory leaks.

**16. Why does `documentService.js` set `headers: { 'Content-Type': undefined }` when uploading?**
`apiClient.js` sets `'Content-Type': 'application/json'` by default. When sending a `FormData` payload to `/documents/upload`, unsetting `Content-Type` lets the browser automatically generate `multipart/form-data; boundary=...` so `multer` on the backend can parse the file and fields properly.

**17. How do you prevent open-redirect vulnerabilities on `LoginPage.jsx`?**
`LoginPage.jsx` inspects `location.state?.from` and only navigates there if it is a string starting with `/` and **not** starting with `//` or `/\`, otherwise falling back to `/dashboard`.

---

## Part 3: JavaScript, Node.js & Express

**18. Why does TrustVault's backend separate `app.js` from `server.js`?**
`app.js` exports `createApp(config)` without calling `app.listen()`. This allows Jest + Supertest (`tests/*.test.js`) to pass `app` directly to `request(app)` without binding duplicate TCP ports across test files.

**19. Why did you use CommonJS (`require`/`module.exports`) in the backend and ES Modules in the frontend?**
Vite + React natively uses ES Modules. On the Node.js backend, CommonJS avoids experimental Jest ESM flags (`--experimental-vm-modules`) and ensures seamless compatibility with `better-sqlite3`, `express-session`, and Supertest.

**20. How does Express centralized error handling work in `errorHandler.js`?**
Controllers pass errors to `next(err)`. `errorHandler` catches malformed JSON (`err.type === 'entity.parse.failed'` -> `400 INVALID_JSON`), uses `err.statusCode || err.status || 500`, suppresses internal error messages when `NODE_ENV === 'production'` on `500+` errors, and never sends `err.stack` in responses.

**21. Why use `crypto.timingSafeEqual` in `csrf.js` instead of `===`?**
Standard `===` stops comparing at the first mismatched character, leaking timing hints. `crypto.timingSafeEqual` compares equal-length buffers in constant time to prevent timing side-channel attacks.

**22. How does `auditService.js` serialize concurrent writes in Node.js?**
It chains every write onto an in-process promise queue (`enqueueWrite`) combined with SQLite `BEGIN IMMEDIATE` write transactions (`db.transaction(...).immediate()`), ensuring strict sequential ordering on `audit_chain_state` and `audit_logs`.

---

## Part 4: REST APIs & Validation

**23. Why do `POST /api/documents/upload`, `/share`, `/permissions`, and `/logout` all require `X-CSRF-Token`?**
`requireCsrf` is mounted globally on `/api` for all mutating HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`). Safe read methods (`GET`, `HEAD`, `OPTIONS`) pass through.

**24. How does `apiClient.js` handle a stale CSRF token if a session resets?**
In the Axios response interceptor (`frontend/src/services/apiClient.js`), if a request gets `403` with `error.code === 'CSRF_INVALID'` and hasn't retried yet (`!originalConfig._csrfRetried`), it fetches a fresh token from `GET /api/auth/csrf-token` and retries once.

**25. Why does `documentRoutes.js` register `GET /shared` and `GET /recent` BEFORE `GET /:id`?**
Express matches routes top-to-bottom. If `GET /:id` came first, Express would treat `"shared"` or `"recent"` as `:id`, causing `validateId('id')` to return `400 INVALID_ID`.

**26. What HTTP status codes does TrustVault return for authentication vs authorization failures?**
`401` (`AUTHENTICATION_REQUIRED` / `INVALID_CREDENTIALS`) when the caller is not logged in or credentials fail; `403` (`ACCESS_DENIED` / `DOWNLOAD_NOT_ALLOWED` / `ADMIN_REQUIRED` / `CSRF_INVALID`) when authenticated but lacking permission; `404` when a resource does not exist; `409` on duplicate email, duplicate share, or double revocation.

---

## Part 5: SQLite & Relational Schema (`better-sqlite3`)

**27. Why enable WAL mode and `PRAGMA foreign_keys = ON` in `backend/src/config/db.js`?**
SQLite disables foreign key checks per connection unless `PRAGMA foreign_keys = ON` is executed; enabling it enforces referential integrity across `users`, `documents`, `document_permissions`, and `audit_logs`. Enabling Write-Ahead Logging (`journal_mode = WAL`) allows concurrent reads alongside writes and delivers reliable atomic `BEGIN IMMEDIATE` transactions.

**28. Explain the partial unique index on `document_permissions`.**
`CREATE UNIQUE INDEX idx_doc_perm_unique_active ON document_permissions(document_id, shared_with_user_id) WHERE is_active = 1` enforces uniqueness **only among active shares**. This prevents duplicate active permissions while allowing multiple historical revoked rows (`is_active = 0`) for the same user and document.

**29. Why do `User.js` and `Document.js` keep `password_hash` and `storage_path` out of safe DTOs?**
`toSafeUser()` and `toSafeDocument()` explicitly whitelist only non-sensitive columns returned to API controllers, preventing accidental leakage in JSON responses. Only internal functions (`findByEmail(..., { includePasswordHash: true })` and `findActiveById(..., { includeStorage: true })`) read those columns inside auth/streaming logic.

**30. How does `AuditLog.js` enforce append-only behavior in application code?**
`AuditLog.js` exposes only insert/query methods and explicitly defines `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, and `findOneAndDelete` to throw `"AuditLog records are append-only and cannot be updated or deleted."`

**31. How do you prevent SQL injection and object injection in queries and bodies?**
Every SQLite query in `models/*.js` and `sqliteSessionStore.js` uses `?` parameterized statements — user input is never concatenated into SQL strings. `LIKE` filters escape `\`, `%`, and `_`, and `express-validator` `.isString()` rejects objects/arrays with `400`.

---

## Part 6: Authentication, Cookies, Sessions & Password Hashing

**32. Why use `bcrypt` with 12 salt rounds instead of SHA-256 for passwords?**
SHA-256 is designed to be ultra-fast (billions of hashes/sec on GPUs), making brute-forcing easy. `bcrypt` is intentionally slow (key-stretching via cost factor `2^12`) and embeds a unique per-password salt so identical passwords produce different hashes.

**33. What is session fixation and how does `authController.login` stop it?**
Session fixation occurs if an attacker forces a victim to use a known pre-login session ID and then hijacks it after login. `authController.login` calls `req.session.regenerate()` right after verifying the password, generating a brand-new `trustvault.sid` and a fresh `csrfToken`.

**34. Explain the cookie attributes used in `backend/src/config/session.js`.**
- `httpOnly: true`: blocks `document.cookie` JS access (XSS defense).
- `secure: true` (in production): sends the cookie only over HTTPS.
- `sameSite: 'none'` (in production) / `'lax'` (dev): allows cross-origin Vercel -> Render requests over HTTPS while keeping local dev working on HTTP.
- `maxAge`: `24 hours`.

**35. Why is `app.set('trust proxy', 1)` required when deploying the backend to Render?**
Render terminates HTTPS at its load balancer and forwards plain HTTP internally to Node with `X-Forwarded-Proto: https`. Without `trust proxy: 1`, `express-session` thinks the request is plain HTTP and refuses to set `Secure` cookies.

**36. How does TrustVault prevent account enumeration on login?**
`authenticateUser` (`authService.js`) throws the exact same `401` `"Invalid email or password."` for both non-existent emails and wrong passwords.

**37. How is mass assignment prevented on user registration?**
`authController.register` extracts only `{ name, email, password }`, and `registerUser` hardcodes `role: 'USER'` and `isActive: true`. Sending `{ role: 'ADMIN' }` in JSON is ignored.

---

## Part 7: File Uploads, Access Control & Security Vulnerabilities

**38. Why use `multer.memoryStorage()` capped at 10 MB instead of saving uploads to disk first?**
Writing unvalidated files to disk risks path traversal, filename collisions, or leaving malicious files on Render's ephemeral disk. Buffering up to 10 MB in memory lets `validateUploadedFile` inspect magic bytes before anything is sent to private S3/R2 storage.

**39. What happens if someone renames `malware.exe` or `xss.html` to `report.pdf` and uploads it?**
`matchesFileSignature` in `fileValidation.js` checks the first bytes of the buffer (`%PDF-` for PDF). Since HTML/EXE headers do not match `%PDF-`, the upload is rejected with `400 INVALID_FILE`.

**40. Why does `viewDocument` set `Content-Security-Policy: default-src 'none'; sandbox`?**
It adds browser-level defense-in-depth so even if a file were rendered inline, active scripts or external fetches cannot execute in the API origin.

**41. What is the difference between `VIEW` and `DOWNLOAD` permissions in TrustVault?**
`VIEW` allows `GET /api/documents/:id` and `GET /api/documents/:id/view` (`Content-Disposition: inline`), while `GET /api/documents/:id/download` returns `403 DOWNLOAD_NOT_ALLOWED`. `DOWNLOAD` allows both `/view` and `/download` (`Content-Disposition: attachment`). Neither grants `/share`, `/permissions`, or `DELETE`.

**42. How does TrustVault limit user directory enumeration in `GET /api/users/search`?**
`userService.js` requires authentication (`requireAuth`), ignores queries shorter than 2 characters, excludes the current user, caps results at 10 per page, returns only `{ id, name, email }`, and `userRoutes.js` applies a `30 requests/minute` rate limiter.

**43. What happens during a race condition where an owner upgrades a user to `DOWNLOAD` at the exact same millisecond another request revokes access?**
Both `updateActivePermission` and `revokeActivePermission` use atomic SQLite `UPDATE ... WHERE id = ? AND document_id = ? AND is_active = 1` inside serialized `BEGIN IMMEDIATE` transactions. If revocation runs first, `is_active` becomes `0` and the update fails with `404`. If update runs first, revocation still sets `is_active = 0` right after. Revocation can never be overwritten back to active.

**44. Why does `shareDocument` create a new record after revocation instead of reusing the old row?**
Reusing the old row by clearing `revokedAt` would erase when and by whom access was previously revoked. Creating a new record keeps the historical `isActive: false` row intact for accountability.

---

## Part 8: Audit Logging & SHA-256 / HMAC

**45. What is the difference between `AuditLog` and `AuditChainState`?**
`AuditLog` stores every individual security event (`LOGIN_SUCCESS`, `DOCUMENT_SHARE`, etc.). `AuditChainState` is a single-document checkpoint (`_id: 'global'`) storing `{ lastSequence, lastHash }` to serialize concurrent appends and detect tail deletions.

**46. Why use `HMAC-SHA256` with `AUDIT_INTEGRITY_SECRET` instead of plain `SHA-256`?**
With plain `SHA-256`, anyone who edits a row in `trustvault.sqlite` could trivially recompute a valid `SHA-256` chain. With `HMAC-SHA256`, an attacker who only obtains write access to the SQLite file (without the server's `AUDIT_INTEGRITY_SECRET` env var) cannot forge valid hashes.

**47. Why is deterministic canonicalization (`canonicalizeValue`) critical before hashing?**
In JavaScript, `{ a: 1, b: 2 }` and `{ b: 2, a: 1 }` mean the same thing, but `JSON.stringify` produces different strings—and therefore completely different HMAC hashes! Sorting keys recursively guarantees the exact same hash during both recording and verification.

**48. What happens if someone deletes the very last audit record in SQLite?**
Since deleting the last row leaves sequences `1..N-1` continuous, sequence-gap checking alone wouldn't notice. `verifyAuditChain` checks `audit_chain_state.last_sequence` and `last_hash` against the last log found, flagging a `"Tail mismatch with chain state"`.

**49. What happens if recording an audit log fails during `POST /api/documents/:id/share`?**
Because `shareDocument` runs inside `auditService.runWithAuditTransaction` (`db.transaction(...).immediate()`), SQLite aborts and rolls back the `document_permissions` insert—so a share can never succeed silently without its audit log.

**50. Who is allowed to view audit logs and run `/api/audit/verify`?**
`GET /api/audit` scopes ordinary users to documents they own plus their own auth logs (`documentId: null`). `GET /api/documents/:id/audit` requires document ownership or `ADMIN`. `GET /api/audit/verify` enforces `requireAdmin` (`403` for ordinary users).

---

## Part 9: Testing, Git & Deployment

**51. How do Jest backend tests stay fast and isolated with SQLite?**
`backend/tests/testDbHelper.js` creates an isolated temporary `.sqlite` file in `os.tmpdir()` per test suite (enabling real WAL mode, foreign keys, and `BEGIN IMMEDIATE` ACID transactions, plus testing session survival across DB close/reopen), clears tables between tests, and deletes the temp files on teardown.

**52. How do backend tests test storage failures without touching real Cloudflare R2 or AWS S3?**
`storageService.js` provides `InMemoryTestStorageAdapter` in `NODE_ENV=test`, and `documents.test.js` uses `jest.spyOn(storageService, 'deleteObject').mockRejectedValueOnce(...)` to verify metadata consistency on storage outages.

**53. Why do backend tests verify `errorHandler` and `validateEnv` in `NODE_ENV=production`?**
To prove before deploying that missing secrets fail fast on startup, `FRONTEND_URL` requires `https://`, `MemoryStore` and local disk storage are refused, and `500` responses hide internal error messages and stack traces.

**54. What do the frontend Vitest + React Testing Library tests verify?**
`frontend/tests/appSecurity.test.jsx` verifies `ProtectedRoute` redirect, session restoration, `AdminRoute` blocking ordinary users, `AdminAuditVerifyPage` rendering real backend results, `DocumentDetailsPage` & `SharedWithMePage` permission-aware buttons, `LoginPage` open-redirect defense, `RegisterPage` validation, `AuditLogsPage` rendering, and `UploadDocumentPage` file validation.

**55. Why is `frontend/vercel.json` needed when deploying a React Router app to Vercel?**
Without a rewrite rule sending `/(.*)` to `/index.html`, refreshing a nested client route like `/documents/123` or `/audit-logs` on Vercel causes the static server to return `404`.

**56. Why should `FRONTEND_URL` never have a trailing slash, and how did you prevent that mistake?**
Browsers send `Origin: https://app.vercel.app` (no trailing slash). A mismatch breaks CORS. `env.js` normalizes `FRONTEND_URL` using `new URL(rawFrontendUrl).origin`, stripping any accidental trailing slash or path.

**57. Why shouldn't TrustVault use an ephemeral free-tier disk (like Render Free) with SQLite, and what hosting works safely?**
Render Free wipes its container filesystem on restarts/deploys, which would erase `trustvault.sqlite`. Instead, TrustVault's `render.yaml` specifies a single-instance service (`numInstances: 1`) with an attached **Persistent SSD Disk** mounted at `/var/data` (`SQLITE_DB_PATH=/var/data/trustvault.sqlite`) and private S3/R2 storage for uploaded binaries.

**58. Why should `.env` files never be committed to Git, and what do you commit instead?**
`.env` contains `SESSION_SECRET`, `AUDIT_INTEGRITY_SECRET`, and `PRIVATE_STORAGE_CREDENTIALS`. `.gitignore` ignores `.env`, `.env.*`, `backend/data/`, and `*.sqlite*` while keeping `!.env.example` with safe placeholders so collaborators know which variables are required.

**59. Why should the challenge GitHub repository remain Private until the deadline?**
Keeping the repository private protects your original hiring assessment work from unauthorized copying and ensures secrets or evaluation artifacts aren't exposed publicly before review.

**60. How would you explain TrustVault's biggest security trade-off in one sentence?**
TrustVault trades public-CDN/presigned-URL convenience for backend-proxied streaming so that every view and download re-checks live database permissions—making `VIEW`-only enforcement and immediate access revocation reliable at the cost of backend streaming bandwidth.
