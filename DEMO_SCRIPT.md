# TrustVault — Live Evaluator Demonstration Script (5–7 Minutes)

This script guides you step-by-step through a confident 5–7 minute live evaluation demo, including exact expected results and fallback procedures if a live cloud service is temporarily slow or unavailable.

---

## Pre-Demo Preparation (5 Minutes Before Call)

1. **Wake up Render free tier (if deployed):** Open `https://<your-backend>.onrender.com/api/health` in a browser tab so any cold start finishes *before* the evaluator joins.
2. **Prepare two browser windows:**
   - **Window 1 (Normal Chrome):** Logged out on Landing Page (`/`), ready for **User A (Owner)** (`owner-demo@example.com`).
   - **Window 2 (Incognito/Private Chrome):** Ready for **User B (Recipient)** (`recipient-demo@example.com`).
3. **Prepare one harmless sample file:** e.g., `demo-report.pdf` (never use real personal/confidential documents).
4. **Have one PowerShell terminal ready** (for optional `curl.exe` direct-API proof or local fallback).

---

## Live Demonstration Sequence

### Step 1: Project Introduction & Problem Statement (0:00 – 0:45)
- **What to say:**
  > "TrustVault is a security-first document-sharing platform. Normal file-sharing apps often expose public or long-lived signed URLs, or hide buttons only in the UI—so anyone who guesses an ID or replays an old link can bypass access control. TrustVault enforces every security rule on the backend against live database state."
- **What to show:** Landing Page (`/`) showing the live **Backend & Database Connectivity** card (`status: healthy`, `database: connected`).

### Step 2: Technology Stack (0:45 – 1:15)
- **What to say:**
  > "Frontend is React, Vite, Material UI, React Router, and Axios. Backend is Node.js and Express with server-side MongoDB sessions (`express-session` + `connect-mongo`), `HttpOnly` cookies, and session-bound CSRF tokens. Files live in a private S3-compatible bucket with zero public URLs."

### Step 3: Login & Session Restoration (1:15 – 2:00)
- **Action (Window 1):** Sign in as **User A (Owner)** on `/login`.
- **Expected Result:** Redirects to `/dashboard`, showing real counts (`Documents I Own`, `Shared With Me`, `Shared With Others`) and activity feeds.
- **Highlight:** Open DevTools -> Application -> `localStorage` (point out it is **empty** — no JWTs!), then press `F5` (Refresh) to prove the session restores seamlessly via `GET /api/auth/me` and the `HttpOnly` `trustvault.sid` cookie.

### Step 4: Document Upload (2:00 – 2:45)
- **Action (Window 1):** Navigate to **Upload Document** (`/upload`), drag/select `demo-report.pdf`, enter Title `"Q4 Demo Report"`, and click **Upload Document**.
- **Expected Result:** Progress bar completes -> Success banner -> click **View Details** (`/documents/:id`) showing original filename, `10 MB` validation, SHA-256 checksum, and zero exposed storage paths/URLs.

### Step 5: Document Sharing With `VIEW` Permission (2:45 – 3:30)
- **Action (Window 1):** Click **Share**, type 2+ characters of User B's name/email to demonstrate `GET /api/users/search`, select User B, choose **`VIEW`**, and click **Confirm Share**.
- **Expected Result:** User B appears in **Shared Users & Permissions** with `VIEW` and `Active` status.

### Step 6: Permission Enforcement (`VIEW` Cannot Download) (3:30 – 4:25)
- **Action (Window 2 — Incognito):** Log in as **User B**, open **Shared With Me** (`/shared-with-me`), and click **Preview** (`/documents/:id/view`).
- **Expected Result:** PDF renders inline; notice there is **no Download button**.
- **Backend Proof (crucial!):** Copy the document ID from the URL bar and try navigating to or fetching `/api/documents/<id>/download` directly (or via DevTools `fetch('/api/documents/<id>/download', { credentials: 'include' })` / backend URL).
- **Expected Result:** Backend returns **`HTTP 403`** (`DOWNLOAD_NOT_ALLOWED`: *"Your current permission (VIEW) does not allow downloading this document."*).
- **Action (Window 1):** Back as User A on **Manage Permissions** (`/documents/:id/permissions`), change User B from `VIEW` to `DOWNLOAD`.
- **Action (Window 2):** Refresh User B's page -> **Download** now appears and downloads `demo-report.pdf` (`HTTP 200`, `Content-Disposition: attachment`).

### Step 7: Immediate Access Revocation (4:25 – 5:15)
- **Action (Window 1):** On **Manage Permissions**, click **Revoke Access** for User B and confirm the dialog.
- **Expected Result:** User B moves to **Permission History (Revoked)** with `Revoked` badge and `revokedAt` timestamp.
- **Action (Window 2):** Immediately reload User B's open preview/details tab AND re-run the saved `/api/documents/<id>/download` or `/view` URL.
- **Expected Result:** Every request immediately returns **`403 ACCESS_DENIED`**, and **Shared With Me** is now empty.

### Step 8: Audit Logs & Integrity Verification (5:15 – 6:15)
- **Action (Window 1):** Open **Audit Logs** (`/audit-logs`) to show `DOCUMENT_UPLOAD`, `DOCUMENT_SHARE`, `PERMISSION_UPDATED`, `ACCESS_REVOKED`, and User B's `UNAUTHORIZED_DOWNLOAD_ATTEMPT`. Click **Inspect** on one row to show `sequenceNumber`, `previousHash`, and `currentHash`.
- **Action (Admin tab/login):** Log in as `ADMIN`, open **Integrity Verify** (`/admin/audit-verification`), and click **Run Full Verification**.
- **Expected Result:** Displays **`Verification Status: VALID`** with exact verified record count and timestamp.

### Step 9: Security Architecture Wrap-Up (6:15 – 6:45)
- Summarize:
  - Backend-only authorization (never trusting UI state or client IDs).
  - Magic-byte file signature checks + UUID storage keys + `no-store` streaming.
  - `HMAC-SHA256` hash chaining + ACID transactions, while honestly noting limitations (completed downloads cannot be recalled; external WORM storage is needed against a compromised DBA holding `AUDIT_INTEGRITY_SECRET`).

---

## Fallback Plan If a Live Service Is Unavailable

| Failure Scenario | Immediate Fallback Action |
|---|---|
| **Render Backend Cold Start (30–60s)** | Keep `/api/health` open beforehand; if spinning up, explain Render Free Tier spin-down while showing `PROJECT_EXPLANATION.md` architecture diagram, then refresh `/api/health`. |
| **Safari / Strict Browser Blocks Cross-Site Cookies** | Switch to standard Chrome/Edge (configured with `SameSite=None; Secure`) or fall back immediately to local dev (`http://localhost:5173`), where Vite's `/api` proxy makes cookies first-party! |
| **Live Cloud Hosting / Internet Outage** | Run both servers locally in two PowerShell terminals (`backend`: `npm.cmd run dev`, `frontend`: `npm.cmd run dev` on `http://localhost:5173`) — all 13 pages, sessions, local private storage adapter, sharing, revocation, and audit hash verification work identically offline with MongoDB. |
| **MongoDB Atlas Unreachable During Demo** | Show the automated Jest + Supertest & Vitest suites running live in PowerShell (`npm.cmd test` in `backend/` and `frontend/`) against `mongodb-memory-server` (`MongoMemoryReplSet`) proving all 53 backend tests and 10 frontend tests pass deterministically. |
