# TrustVault — Secure Document Sharing System

TrustVault is a security-first, full-stack document-sharing application built with React, Node.js, Express, and SQLite. It enables users to upload confidential documents into private storage, share them with registered users under strict `VIEW` or `DOWNLOAD` permissions, revoke access immediately, and audit every security-relevant event through an append-only, tamper-evident hash chain.

---

## Problem Statement

Conventional file-sharing tools frequently rely on public or long-lived signed URLs, client-side UI visibility checks, or cached authorization tokens. If an unauthorized user alters a document ID, calls a backend endpoint directly, or replays a previously saved sharing link after access is revoked, confidential files can leak. TrustVault eliminates these risks by enforcing **authentication, ownership verification, permission checks, private file streaming, immediate revocation, and cryptographic audit logging entirely on the backend** against live SQLite database state.

---

## Main Features

- **Stateful Server-Side Authentication:** User registration, login, logout, `bcrypt` password hashing (cost 12), SQLite-backed Express sessions (`SqliteSessionStore`), `HttpOnly` cookies, session ID regeneration on login, and session-bound `X-CSRF-Token` validation.
- **Private Document Storage & Upload Validation:** Signature-validated multipart uploads (`10 MB` cap, MIME/extension/magic-byte verification, path-traversal filename sanitization, SHA-256 checksums, UUID storage keys, and orphan storage cleanup on database failure).
- **Document Sharing (`VIEW` vs `DOWNLOAD`):** Registered user search (minimum 2 characters, excluding self), owner-only sharing, duplicate/self-share prevention, `Shared With Me` listing, and server-side blocking of downloads for `VIEW` recipients (`403 DOWNLOAD_NOT_ALLOWED`).
- **Immediate Permission Revocation:** Atomic revocation (`is_active = 0`, `revoked_at`, `revoked_by`) that preserves full permission history, supports safe re-sharing, denies saved document URLs on the very next request, and aborts active local download/view streams via `activeStreamRegistry`.
- **Tamper-Evident Audit Logging:** Append-only SQLite `audit_logs` table with deterministic canonicalization, `HMAC-SHA256` hash chaining, sequence continuity tracking (`audit_chain_state`), atomic `BEGIN IMMEDIATE` transactions, and an Admin-only integrity verifier (`/api/audit/verify`).
- **Responsive Enterprise UI:** Material UI workspace featuring Landing, Register, Login, Dashboard, Upload Document, My Documents, Shared With Me, Document Details, Secure Preview, Manage Permissions, Audit Logs, User Profile, and Admin Integrity Verification pages.

---

## Technology Stack

- **Frontend:** React 18, Vite 6, JavaScript, Material UI (MUI v6), React Router v6, Axios
- **Backend:** Node.js, Express.js (CommonJS), `express-session`, `bcrypt`, `multer`, `helmet`, `cors`, `express-rate-limit`, `express-validator`
- **Database & Sessions:** SQLite via `better-sqlite3` (WAL mode, `FOREIGN KEY` constraints, ACID `BEGIN IMMEDIATE` transactions) + custom [sqliteSessionStore.js](backend/src/config/sqliteSessionStore.js)
- **Private File Storage:** `@aws-sdk/client-s3` (Cloudflare R2 / AWS S3 private bucket in production; non-public `backend/.private-storage/` adapter in local development)
- **Automated Testing:** Jest, Supertest, Vitest, React Testing Library

---

## Architecture Overview

```text
[ React + MUI SPA (Vite / Vercel) ]
        │  HTTPS + HttpOnly Cookie (trustvault.sid) + X-CSRF-Token
        ▼
[ Express.js REST API (Node.js) ]
   ├── Helmet + Strict CORS + Rate Limiting + Session + CSRF Middleware
   ├── Live SQLite Auth & Permission Middleware (OWNER / DOWNLOAD / VIEW)
   ├── Serialized Transactional Audit Service (HMAC-SHA256 Hash Chain)
   └── Backend Streaming Proxy (no-store, nosniff, sandbox CSP)
        │                                      │
        ▼                                      ▼
[ SQLite Database (WAL Mode) ]       [ Private File Storage ]
  backend/data/trustvault.sqlite       R2/S3 Private Bucket (prod) or
  (users, documents, permissions,      backend/.private-storage (local dev;
   audit_logs, sessions)               zero public URLs)
```

---

## SQLite Database Design

Database schema and migrations live in [schema.sql](backend/src/db/schema.sql) and [migrate.js](backend/src/db/migrate.js), initialized automatically at `backend/data/trustvault.sqlite` with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.

| Table | Purpose | Key Columns, Constraints & Indexes |
|---|---|---|
| `users` | Registered accounts | `id` (UUID PK), `name`, `email` (`UNIQUE COLLATE NOCASE`), `password_hash`, `role` (`USER`\|`ADMIN`), `is_active`, `created_at`, `updated_at` |
| `documents` | Private document metadata | `id` (UUID PK), `owner_id` (FK → `users.id`), `title`, `description`, `original_name`, `stored_name`, `mime_type` (whitelisted), `file_size` (`1`–`10 MB`), `storage_path` (`UNIQUE`), `checksum`, `status` (`ACTIVE`\|`DELETED`), timestamps |
| `document_permissions` | Active & historical share grants | `id` (UUID PK), `document_id` (FK), `owner_id` (FK), `shared_with_user_id` (FK), `permission_type` (`VIEW`\|`DOWNLOAD`), `is_active`, `revoked_at`, `revoked_by`, timestamps; partial unique index on `(document_id, shared_with_user_id) WHERE is_active = 1` |
| `audit_logs` | Append-only security trail | `id` (UUID PK), `event_id` (`UNIQUE`), `sequence_number` (`UNIQUE`), `actor_id`, `document_id`, `target_user_id`, `action`, `outcome`, `details` (JSON), `previous_hash`, `current_hash`, `created_at` |
| `audit_chain_state` | Chain head state | `id` (`'global'`), `last_sequence`, `last_hash` (detects tail deletions) |
| `sessions` | Persistent Express sessions | `sid` (PK), `sess` (JSON), `expire` (indexed Unix epoch ms) |
| `schema_migrations` | Applied migration tracker | `id`, `name` (`UNIQUE`), `applied_at` |

All SQL queries use parameterized `?` statements; `LIKE` searches escape `%`, `_`, and `\` to neutralize wildcard injection.

---

## Authentication and Authorization

- **Authentication:** `register` forces `role = 'USER'` (ignoring client-supplied roles) and hashes passwords with `bcrypt` (12 salt rounds). `login` regenerates the Express session ID to prevent session fixation, sets an `HttpOnly` `trustvault.sid` cookie (`SameSite=Lax` locally; `SameSite=None; Secure` in production), and issues an in-memory `csrfToken` bound to the session.
- **Session Persistence:** Sessions are stored in the SQLite `sessions` table via `SqliteSessionStore`, surviving backend server restarts without falling back to `MemoryStore`.
- **Authorization Rules (`backend/src/middleware/documentAuth.js`):**
  - `OWNER`: View, download, manage shares/permissions, revoke access, view document audit logs, delete document.
  - `DOWNLOAD`: View inline (`GET /api/documents/:id/view`) and download (`GET /api/documents/:id/download`). Cannot share, modify permissions, or delete.
  - `VIEW`: View inline only. Downloads return `403 DOWNLOAD_NOT_ALLOWED`.
  - **Unauthorized / Revoked:** Every document request re-queries SQLite; deleted/revoked/unrelated requests are rejected (`403`/`404`) and logged as `UNAUTHORIZED_*` audit events.

---

## Document Sharing Workflow

1. Owner uploads a document via `POST /api/documents/upload` (private binary stored separately from SQLite metadata).
2. Owner searches active recipients via `GET /api/users/search?q=<term>` (excludes current user; returns safe `{ id, name, email }` fields only).
3. Owner grants access via `POST /api/documents/:id/share` with `{ email, permission: 'VIEW' | 'DOWNLOAD' }`.
4. Recipient sees active grants on `GET /api/documents/shared` (**Shared With Me**) and opens `/documents/:id` or `/documents/:id/view`.
5. Owner can inspect active grants & past revocations (`GET /api/documents/:id/permissions`) and upgrade or downgrade active grants (`PATCH /api/documents/:id/permissions/:permissionId`).

---

## Immediate Permission Revocation

- Owners (or authorized `ADMIN` users) revoke active grants via `DELETE /api/documents/:id/permissions/:permissionId`.
- Rather than deleting the row, SQLite atomically sets `is_active = 0`, `revoked_at`, and `revoked_by`, preserving the complete revocation trail.
- Re-sharing with the same user later inserts a **new** permission row (allowed by the partial unique index `WHERE is_active = 1`), leaving old revocation history intact.
- Any active local download/view stream for that `(documentId, userId)` is destroyed immediately by `activeStreamRegistry`, and every future request using saved URLs or document IDs fails live authorization checks with `403 ACCESS_DENIED`.

---

## Tamper-Evident Audit Logging

- **Recorded Events (`13` actions):** `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `LOGOUT`, `DOCUMENT_UPLOAD`, `DOCUMENT_VIEW`, `DOCUMENT_DOWNLOAD`, `DOCUMENT_DELETE`, `DOCUMENT_SHARE`, `PERMISSION_UPDATED`, `ACCESS_REVOKED`, `UNAUTHORIZED_ACCESS_ATTEMPT`, `UNAUTHORIZED_DOWNLOAD_ATTEMPT`, and `UNAUTHORIZED_PERMISSION_CHANGE`.
- **Hash Chain:** Each entry is serialized deterministically ([auditHash.js](backend/src/utils/auditHash.js)), chained from `GENESIS_HASH` (`64` zeros) via `previous_hash`, and signed with `HMAC-SHA256` using `AUDIT_INTEGRITY_SECRET`.
- **Transactional Integrity:** Sensitive mutations (upload, share, permission change, revocation, document deletion) run inside SQLite `BEGIN IMMEDIATE` transactions (`auditService.runWithAuditTransaction`), rolling back automatically if audit persistence fails.
- **Verification:** Authorized administrators run `GET /api/audit/verify` ([auditVerificationService.js](backend/src/services/auditVerificationService.js)) to detect modified fields, altered hashes, broken chain links, reordered sequences, or middle/tail deletions.

---

## Installation & Environment Setup

### 1. Prerequisites
- Node.js v18+ (`npm.cmd` in Windows PowerShell if `.ps1` script execution is restricted)
- No external database server required locally — SQLite initializes automatically at `backend/data/trustvault.sqlite`.

### 2. Install Dependencies
```powershell
Set-Location D:\TrustVault_Project\backend
npm.cmd install

Set-Location D:\TrustVault_Project\frontend
npm.cmd install
```

### 3. Configure Environment Variables (`.env.example`)
Copy the template files and replace placeholder secrets before running:
```powershell
Copy-Item D:\TrustVault_Project\backend\.env.example D:\TrustVault_Project\backend\.env
Copy-Item D:\TrustVault_Project\frontend\.env.example D:\TrustVault_Project\frontend\.env
```

Generate two separate strong random secrets (at least 32 characters each) for `SESSION_SECRET` and `AUDIT_INTEGRITY_SECRET` in `backend\.env`:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | File | Purpose |
|---|---|---|
| `PORT` | `backend/.env` | Express server port (`5000` local, `10000` Render) |
| `NODE_ENV` | `backend/.env` | `development`, `test`, or `production` |
| `SQLITE_DB_PATH` | `backend/.env` | SQLite database file path (`./data/trustvault.sqlite` locally; persistent disk path in production) |
| `SESSION_SECRET` | `backend/.env` | Secret key for signing Express session cookies |
| `AUDIT_INTEGRITY_SECRET` | `backend/.env` | Separate HMAC-SHA256 secret key for audit log chaining |
| `FRONTEND_URL` | `backend/.env` | Allowed frontend origin for strict CORS (`http://localhost:5173` locally; `https://...` in production) |
| `PRIVATE_STORAGE_PROVIDER` | `backend/.env` | Cloud storage provider (`r2` or `s3`) |
| `PRIVATE_STORAGE_CREDENTIALS` | `backend/.env` | JSON credentials `{ bucket, region, endpoint, accessKeyId, secretAccessKey }` (required in production; falls back to `backend/.private-storage/` in dev) |
| `VITE_API_URL` | `frontend/.env` | Backend API base (`/api` locally via Vite proxy; `https://<backend>/api` in production) |

*(Never commit `.env`, `*.sqlite*`, `backend/data/`, or `backend/.private-storage/`.)*

---

## Local Development Instructions

Open two PowerShell terminals:

```powershell
# Terminal 1 — Backend API (http://localhost:5000)
Set-Location D:\TrustVault_Project\backend
npm.cmd run dev
```

```powershell
# Terminal 2 — Frontend UI (http://localhost:5173)
Set-Location D:\TrustVault_Project\frontend
npm.cmd run dev
```

Open `http://localhost:5173/` in your browser. Vite automatically proxies `/api/*` requests to `http://localhost:5000`.

---

## Testing Instructions

```powershell
# Backend Jest + Supertest Security & Integration Suite (7 suites, 54 tests)
Set-Location D:\TrustVault_Project\backend
npm.cmd test

# Frontend Vitest + React Testing Library Suite (1 file, 12 tests)
Set-Location D:\TrustVault_Project\frontend
npm.cmd test

# Frontend Production Build Check
Set-Location D:\TrustVault_Project\frontend
npm.cmd run build
```

---

## Screenshots

> *Add screenshots here after running the application locally or deploying:*
>
> - `[Placeholder]` Landing Page & Live SQLite Health Status
> - `[Placeholder]` User Dashboard & Recent Activity
> - `[Placeholder]` Document Upload, Preview & Download Permissions (`VIEW` vs `DOWNLOAD`)
> - `[Placeholder]` Manage Permissions & Immediate Revocation History
> - `[Placeholder]` Tamper-Evident Audit Logs & Admin Integrity Verification (`VALID`)

---

## Additional Documentation

- **Production Deployment & Persistent SQLite Guide:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Threat Model & Mitigations:** [THREATS.md](THREATS.md)
- **Development Prompt & Architecture Log:** [PROMPTS.md](PROMPTS.md)
- **Interview Technical Walkthrough:** [INTERVIEW_NOTES.md](INTERVIEW_NOTES.md)
- **5–7 Minute Demo Plan:** [docs/DEMO_PLAN.md](docs/DEMO_PLAN.md)

---

## Future Improvements

- **External WORM Audit Anchor:** Periodically mirror the latest audit chain root hash to immutable external storage (e.g., S3 Object Lock) to protect against a compromised host administrator.
- **Malware Scanning:** Integrate ClamAV or an external scanner before accepting uploaded binaries into private storage.
- **Multi-Instance Stream Revocation:** Add Redis pub/sub coordination if scaling past single-instance SQLite to a clustered database in the future.
- **Account Management Features:** Add password reset / email verification workflows and admin user deactivation UI controls.
