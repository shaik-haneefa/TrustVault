# TrustVault — Evaluator Demonstration Plan (5–7 Minutes)

This script demonstrates all verified TrustVault workflows end-to-end using two non-confidential test accounts (`User A` Owner and `User B` Recipient) plus an `ADMIN` account.

---

### 0:00 – 1:00 | Introduction & Architecture Overview
- State the problem: standard sharing apps often rely on public/signed URLs or client-side checks, leaving documents vulnerable to IDOR and stale links after revocation.
- Briefly show the architecture: React + MUI SPA -> Express REST API (SQLite-backed sessions, CSRF, live SQLite authorization, streaming proxy) -> SQLite (`better-sqlite3` WAL mode + ACID transactions + hash-chained audit logs) + private storage (R2/S3 in prod, `.private-storage` locally).

### 1:00 – 2:00 | Owner Registration, Login & Upload
- Register or log in as **User A (Owner)**.
- Highlight `HttpOnly` session cookie + no tokens in `localStorage` + refresh page (`F5`) to show session restoration via `GET /api/auth/me`.
- Open **Upload Document** (`/upload`), upload a sample harmless PDF (`sample.pdf`), and show the SHA-256 checksum & metadata on **Document Details** (`/documents/:id`).

### 2:00 – 3:15 | Sharing With `VIEW` Permission & Server Enforcement
- Click **Share** on User A's document, search for **User B** (`GET /api/users/search`), and share with **`VIEW`** permission.
- Switch to an **Incognito/Private window** logged in as **User B**:
  - Open **Shared With Me** (`/shared-with-me`) and preview the PDF inline (`/documents/:id/view`).
  - Point out that **Download** is absent in the UI, and verify directly (e.g., calling `GET /api/documents/:id/download` in DevTools/PowerShell with User B's cookie) that the backend rejects it with **`403 DOWNLOAD_NOT_ALLOWED`**.

### 3:15 – 4:15 | Permission Update (`VIEW` -> `DOWNLOAD`)
- As **User A**, open **Manage Permissions** (`/documents/:id/permissions`), change User B's permission to **`DOWNLOAD`**.
- As **User B**, refresh and download the file successfully (`GET /api/documents/:id/download` -> `200`, `Content-Disposition: attachment`).

### 4:15 – 5:15 | Immediate Revocation & Re-Sharing History
- As **User A**, click **Revoke Access** on User B and confirm the dialog.
- Immediately as **User B**, retry the saved `/documents/:id`, `/api/documents/:id/view`, and `/api/documents/:id/download` URLs -> all return **`403 ACCESS_DENIED`**, and the document vanishes from **Shared With Me**.
- Show **Permission History (Revoked)** on User A's Manage Permissions page (with `revokedAt` preserved and optional **Re-share**).

### 5:15 – 6:30 | Audit Trail, Integrity Verification & Honest Limitations
- Open **Audit Logs** (`/audit-logs`) as User A to show `DOCUMENT_UPLOAD`, `DOCUMENT_SHARE`, `PERMISSION_UPDATED`, `ACCESS_REVOKED`, and User B's `UNAUTHORIZED_DOWNLOAD_ATTEMPT`.
- Log in as **`ADMIN`** and run **Integrity Verify** (`/admin/audit-verification` -> `GET /api/audit/verify`) showing **`VALID`** status across all sequence-numbered `HMAC-SHA256` records.
- Summarize security guarantees and honest limitations (no clawback of completed downloads; application-level hash chaining detects DB-only edits without `AUDIT_INTEGRITY_SECRET`, whereas external WORM storage is needed against a compromised DBA holding the secret).
