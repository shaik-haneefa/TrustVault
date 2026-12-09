# TrustVault — Technical Interview Walkthrough Notes

Use these notes to explain **every architectural and security decision** in TrustVault clearly during a technical interview. Every file name, endpoint, and behavior below matches the actual codebase.

---

## 1. How Frontend Communicates With Backend

- The React SPA (`frontend/`) uses a single Axios instance in `frontend/src/services/apiClient.js` configured with `withCredentials: true` so the browser automatically sends and receives `HttpOnly` session cookies.
- Locally (`frontend/vite.config.js`), Vite proxies `/api/*` requests to `http://localhost:5000`. In production on Vercel, `VITE_API_URL` points to the Render backend (`https://<backend>.onrender.com/api`).
- Every state-changing request (`POST`, `PATCH`, `DELETE`) attaches an `X-CSRF-Token` header fetched from `GET /api/auth/csrf-token` and kept strictly in JavaScript memory (never `localStorage`).

---

## 2. How Authentication & Password Hashing Work

- **Registration (`POST /api/auth/register`):** Validated by `backend/src/validators/authValidators.js` (checking string types, email format, and strong password rules). `backend/src/services/authService.js` normalizes the email (`trim().toLowerCase()`), hashes the password with **`bcrypt`** (`12` salt rounds), and hardcodes `role: 'USER'` so a user can never self-register as `ADMIN`.
- **Why hash passwords?** If the database were ever leaked, `bcrypt` (a slow, salted adaptive hash) prevents attackers from reading plaintext passwords or cracking them quickly with rainbow tables. `User.js` only exposes safe DTO fields (`toSafeUser`) and only fetches `password_hash` internally during login (`includePasswordHash: true`).
- **Login (`POST /api/auth/login`):** Uses `bcrypt.compare()` and returns the exact same generic `"Invalid email or password."` (`401`) for unknown emails and wrong passwords so attackers cannot enumerate registered emails.

---

## 3. How Sessions, Cookies & CSRF Protection Work

- TrustVault uses **stateful server-side sessions** (`express-session` + `SqliteSessionStore` in `backend/src/config/sqliteSessionStore.js` and `backend/src/config/session.js`), stored in the SQLite `sessions` table with a 24-hour TTL (`expire` Unix epoch ms).
- On login (`backend/src/controllers/authController.js`), `req.session.regenerate()` creates a **brand-new session ID** to defeat session fixation attacks, then sets `req.session.userId`.
- The browser receives only an opaque session ID inside an **`HttpOnly` cookie (`trustvault.sid`)** (`sameSite: 'lax'` locally; `sameSite: 'none'; secure: true` in production over HTTPS). Because it is `HttpOnly`, malicious JavaScript (`XSS`) cannot read it via `document.cookie`.
- On page refresh, `frontend/src/context/AuthContext.jsx` calls `GET /api/auth/me`, which runs `requireAuth` (`backend/src/middleware/auth.js`) to verify the session and reload the fresh user from SQLite.
- On logout (`POST /api/auth/logout`), `req.session.destroy()` deletes the session row from SQLite immediately—replaying the old cookie returns `401`.
- **CSRF Protection (`backend/src/middleware/csrf.js`):** An attacker's site cannot read `/api/auth/csrf-token` (blocked by strict CORS) and cannot guess `req.session.csrfToken`, which `requireCsrf` checks using constant-time `crypto.timingSafeEqual`.

---

## 4. How SQLite Stores Users, Documents & Permissions

- **`users` (`User.js` / `schema.sql`):** UUID primary key `id`, `email TEXT UNIQUE COLLATE NOCASE`.
- **`documents` (`Document.js`):** Stores metadata (`title`, `description`, `owner_id` FK, `original_name`, `stored_name`, `mime_type`, `file_size`, `checksum`, `status`) and `storage_path` (unique, omitted from `toSafeDocument`).
- **`document_permissions` (`DocumentPermission.js`):** Links `document_id`, `owner_id`, `shared_with_user_id`, `permission_type` (`'VIEW'` or `'DOWNLOAD'`), `is_active`, `revoked_at`, and `revoked_by`. A SQLite **partial unique index** (`ON document_permissions(document_id, shared_with_user_id) WHERE is_active = 1`) guarantees at most one *active* permission per user/document while preserving historical revoked rows (`is_active = 0`).

---

## 5. How Private File Storage Works

- Implemented in `backend/src/services/storageService.js` using `@aws-sdk/client-s3` (`PutObjectCommand`, `GetObjectCommand`, `DeleteObjectCommand`) with `ACL: 'private'`.
- Before storing, `backend/src/middleware/upload.js` (`multer.memoryStorage()`, 10 MB limit) and `backend/src/utils/fileValidation.js` check MIME type, extension, and **raw magic bytes** (e.g., `%PDF-` for PDFs, `89 50 4E 47` for PNGs) so renamed `.html`/`.exe` files are rejected.
- `storageKey` is always `documents/<random-uuid>` — client filenames are sanitized for display only and never used in storage paths.
- If SQLite persistence fails after upload, `createDocument` immediately deletes the uploaded object so no orphaned file remains.
- Users **never** receive a direct storage URL; `GET /api/documents/:id/view` and `/download` stream bytes through Express after checking permissions, setting `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox` on inline views.

---

## 6. How Document Permissions & Access Control Work

- Implemented in `backend/src/middleware/documentAuth.js`:
  - `requireDocumentOwner` / `requireDocumentOwnerOrAdmin`: protects sharing, listing/updating/revoking permissions, and deleting documents.
  - `requireDocumentAccess('VIEW' | 'DOWNLOAD')`: runs on `GET /:id`, `GET /:id/view`, and `GET /:id/download`. It fetches the `ACTIVE` document, grants full access if `doc.ownerId === req.user.id`, and otherwise checks `document_permissions` for `is_active = 1`.
  - If a `VIEW` user calls `GET /api/documents/:id/download` directly with `curl` or Postman, the backend denies it with `403 DOWNLOAD_NOT_ALLOWED` and logs `UNAUTHORIZED_DOWNLOAD_ATTEMPT`.

---

## 7. How Immediate Revocation Works

- `DELETE /api/documents/:id/permissions/:permissionId` calls `revokeDocumentPermission` (`backend/src/services/sharingService.js`), which runs an atomic SQLite `UPDATE document_permissions SET is_active = 0, revoked_at = ?, revoked_by = ?, updated_at = ? WHERE id = ? AND document_id = ? AND is_active = 1`.
- Because every `/view`, `/download`, `/`, `/shared`, and `/recent` request queries SQLite live (no cached claims or long-lived signed URLs) and sets `Cache-Control: no-store`, the revoked user loses access on their very next request.
- `backend/src/utils/activeStreamRegistry.js` also tracks open streams on the Express instance and destroys them upon revocation.
- Re-sharing (`POST /api/documents/:id/share`) creates a **brand-new** `DocumentPermission` record rather than overwriting the old revoked row, preserving full revocation history.

---

## 8. How Audit Hash Chaining Works

- `backend/src/services/auditService.js` records 13 security event types (`LOGIN_SUCCESS`, `DOCUMENT_UPLOAD`, `ACCESS_REVOKED`, `UNAUTHORIZED_ACCESS_ATTEMPT`, etc.) with server-generated timestamps and trusted `req.user.id` actors.
- `backend/src/utils/auditHash.js` deterministically canonicalizes each event (sorted keys, ISO timestamps) and computes:
  `currentHash = HMAC_SHA256(AUDIT_INTEGRITY_SECRET, canonicalPayload + previousHash)`
- Concurrent writes serialize via an in-process queue plus SQLite `BEGIN IMMEDIATE` ACID transactions (`db.transaction(...).immediate()`) updating `audit_chain_state` (`id = 'global'`) and `audit_logs` atomically so unaudited mutations always roll back.
- `verifyAuditChain()` (`backend/src/services/auditVerificationService.js`, exposed to `ADMIN` via `GET /api/audit/verify`) checks sequence continuity (`1..N`), `previous_hash` linkage, recomputed HMAC hashes, and `audit_chain_state` tail consistency.
- **Honest Limitation:** Application-level HMAC chaining catches DB-only edits made without `AUDIT_INTEGRITY_SECRET`, but cannot stop an OS/host administrator who controls both the SQLite file and `AUDIT_INTEGRITY_SECRET` — true DBA-proof immutability requires shipping logs to external WORM storage (e.g., S3 Object Lock).

---

## 9. How Deployment Works

- **Frontend (Vercel):** Hosts the Vite build (`frontend/vercel.json` handles SPA refresh rewrites and security headers), pointing `VITE_API_URL` to the deployed backend.
- **Backend (Render Starter + Persistent Disk):** Blueprint in `render.yaml` starts `node src/server.js` (`backend/package.json`) on a single instance (`numInstances: 1`) with an attached SSD disk mounted at `/var/data` (`SQLITE_DB_PATH=/var/data/trustvault.sqlite`), runs `src/db/migrate.js` on startup, and sets `trust proxy: 1` for HTTPS cookies.
- **Storage:** Private Cloudflare R2 / AWS S3 bucket with public access blocked (`PRIVATE_STORAGE_CREDENTIALS` required in production).
