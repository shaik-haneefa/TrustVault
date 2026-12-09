# TrustVault — Production Deployment, SQLite Persistence & Recovery Guide

This guide covers deploying **TrustVault** safely with **Vercel** (React + Vite frontend), a **single-instance backend with persistent SSD disk** (e.g., **Render Starter + Persistent Disk**, **Railway Volume**, **Fly.io Volume**, or a **single-node Linux VPS**), **SQLite (WAL mode)** for relational data & Express sessions, and **Cloudflare R2 / AWS S3** for private uploaded document storage.

---

## 1. Production Architecture

```mermaid
flowchart LR
  User["User Browser (HTTPS)"] -->|"SPA Static Assets"| Vercel["Vercel (React + Vite dist/)"]
  User -->|"API + Credentials + X-CSRF-Token"| Backend["Node.js + Express (Single Instance, HTTPS)"]
  Backend -->|"better-sqlite3 (WAL, FKs)"| Disk["Persistent SSD Volume (/var/data/trustvault.sqlite)"]
  Backend -->|"PutObject / GetObject / DeleteObject (Private ACL)"| R2["Cloudflare R2 or AWS S3 Private Bucket"]
```

### Why Ephemeral Free Tiers Are Unsuitable for SQLite
- **Render Free Web Services** (and Heroku dynos / serverless functions) run on an **ephemeral filesystem**: every redeploy, container restart, or 15-minute idle spin-down wipes the container disk, destroying `trustvault.sqlite`, `sessions`, `users`, `document_permissions`, and `audit_logs`.
- Free tiers also do **not** attach Persistent Disks.
- **Required hosting rules for SQLite:**
  1. **Persistent local block/SSD volume** mounted at a fixed path (e.g., `/var/data`), **never** ephemeral container storage and **never** multi-host NFS/SMB network mounts (which break SQLite file locking / WAL shared memory `-shm`).
  2. **Single backend instance (`numInstances: 1`)** so only one OS kernel manages SQLite WAL (`trustvault.sqlite`, `trustvault.sqlite-wal`, `trustvault.sqlite-shm`).
  3. **Private object storage (`Cloudflare R2` or `AWS S3`)** for uploaded document binaries (`NODE_ENV=production` rejects local disk storage and requires `PRIVATE_STORAGE_CREDENTIALS`).
- **Recommended compatible platforms:**
  - **Render Starter (`plan: starter`) + Render Persistent Disk** (configured in [render.yaml](../render.yaml)): mounts SSD disk at `/var/data` with `SQLITE_DB_PATH=/var/data/trustvault.sqlite` and single instance (`numInstances: 1`). *(Note: Render persistent-disk services briefly restart rather than overlapping two containers during deploy, which protects SQLite from dual-writer lock contention.)*
  - **Alternatives:** **Railway** (single replica + attached Volume at `/var/data`), **Fly.io** (1 Machine + Fly Volume), or **Single-Node VPS** (Ubuntu + systemd + Nginx/Caddy TLS + automated encrypted backups).
- **Cross-origin cookie note:** If the frontend (`*.vercel.app`) and backend (`*.onrender.com`) use different domains, HTTPS is mandatory (`SameSite=None; Secure; HttpOnly`, `trust proxy = 1`). Using subdomains under one apex domain (e.g., `app.yourdomain.com` + `api.yourdomain.com`) avoids third-party cookie restrictions in Safari/strict browsers.

---

## 2. Production Environment Variables Checklist (Names & Purposes Only)

### Backend Environment Variables (Configure in Host Secret Settings)
| Variable Name | Purpose | Secret? | Example Format |
|---|---|---|---|
| `NODE_ENV` | Enables HTTPS-only `Secure`/`SameSite=None` cookies, `trust proxy`, strict startup guards, and sanitized 500 errors | No | `production` |
| `PORT` | HTTP port bound by Express | No | `10000` |
| `SQLITE_DB_PATH` | Path on persistent disk for SQLite database (must NOT be `:memory:` or ephemeral dir) | No | `/var/data/trustvault.sqlite` |
| `SESSION_SECRET` | Signs `trustvault.sid` session cookies (minimum 32 random chars) | **Yes** | 64+ char random hex |
| `AUDIT_INTEGRITY_SECRET` | Separate HMAC-SHA256 key for audit hash chaining (minimum 32 random chars, must differ from `SESSION_SECRET`) | **Yes** | 64+ char random hex |
| `FRONTEND_URL` | Exact `https://` origin allowed by CORS (trailing slash normalized) | No | `https://your-trustvault.vercel.app` |
| `PRIVATE_STORAGE_PROVIDER` | Object storage provider label (`r2` or `s3`) | No | `r2` |
| `PRIVATE_STORAGE_CREDENTIALS` | JSON credentials for private bucket (`bucket`, `region`, `endpoint`, `accessKeyId`, `secretAccessKey`) | **Yes** | JSON string |
| `LOGIN_RATE_LIMIT_MAX` | Optional per-15-min login rate limit override (defaults to `10`) | No | `10` |

### Frontend Environment Variables (Configure in Vercel Project Settings)
| Variable Name | Purpose | Secret? | Example Format |
|---|---|---|---|
| `VITE_API_URL` | Public HTTPS base URL of deployed backend `/api` routes (never `localhost`) | No | `https://trustvault-api.onrender.com/api` |

*(Never store secrets in `VITE_*` variables — Vite embeds them into client-side JavaScript.)*

---

## 3. Step-by-Step Deployment & Database Initialization

### Step A — Private Cloud Storage Setup (Cloudflare R2 or AWS S3)
1. Create a private bucket (e.g., `trustvault-prod-private`).
2. Confirm **Public Access is Blocked** (no public bucket policy, no public `r2.dev` subdomain).
3. Create a scoped API token / IAM credential restricted to `PutObject`, `GetObject`, and `DeleteObject` on that bucket only.
4. Enable **Object Versioning** on the bucket to protect against accidental deletions.

### Step B — Backend Deployment with Persistent Disk (Render Blueprint)
1. Push your **private** Git repository containing `render.yaml` (`plan: starter`, `numInstances: 1`, `disk.mountPath: /var/data`, `SQLITE_DB_PATH=/var/data/trustvault.sqlite`).
2. In Render: **New + -> Blueprint** (or create a Web Service on **Starter+** with a **1 GB+ Persistent Disk** mounted at `/var/data`).
3. Configure all secret environment variables (`SESSION_SECRET`, `AUDIT_INTEGRITY_SECRET`, `FRONTEND_URL`, `PRIVATE_STORAGE_CREDENTIALS`) in Render's Environment tab.
4. **Database initialization:** On first boot, [db.js](../backend/src/config/db.js) automatically creates `/var/data` if needed, opens `/var/data/trustvault.sqlite` with `WAL` + `foreign_keys = ON`, and runs idempotent SQL migrations in [migrate.js](../backend/src/db/migrate.js) (`schema_migrations`, `users`, `documents`, `document_permissions`, `audit_chain_state`, `audit_logs`, `sessions`).
5. Verify `GET https://<backend-host>/api/health` returns `HTTP 200` with `"database": "connected"` and `"status": "healthy"`.

### Step C — Frontend Deployment (Vercel)
1. Import the private repository in Vercel with **Root Directory** = `frontend` (`npm run build`, output `dist`).
2. `frontend/vercel.json` provides SPA rewrites (`/(.*) -> /index.html`) and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
3. Set `VITE_API_URL=https://<backend-host>/api`.
4. Deploy and copy the exact `https://...vercel.app` origin into backend `FRONTEND_URL`.

---

## 4. SQLite WAL Handling, Backup, Restore & Rollback

### Safe Online SQLite Backup Procedure
Because TrustVault runs SQLite in **WAL mode**, **never** copy only `trustvault.sqlite` with `cp` while the server is writing (you could miss committed pages sitting in `trustvault.sqlite-wal` or corrupt the snapshot). Use SQLite's online backup API (`better-sqlite3`'s `.backup()` or `sqlite3 .backup`):

```bash
# Run via scheduled Render Cron / SSH shell against the mounted persistent disk:
node -e "
const Database = require('better-sqlite3');
const db = new Database('/var/data/trustvault.sqlite', { readonly: true });
db.backup('/var/data/backups/trustvault-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite')
  .then(() => console.log('SQLite online backup complete.'))
  .catch((e) => { console.error(e); process.exit(1); });
"
```
Copy completed backup files off-host (e.g., to an encrypted private S3/R2 backup bucket) and enable disk snapshots on your hosting provider + Object Versioning on your R2/S3 document bucket.

### Safe Restore Procedure
1. **Stop the backend process** so no open connection is writing to SQLite or holding `-wal` / `-shm` locks.
2. Remove stale sidecar files matching the old DB: `/var/data/trustvault.sqlite-wal` and `/var/data/trustvault.sqlite-shm`.
3. Copy the verified backup file to `/var/data/trustvault.sqlite` (`chmod 600` owned by the app user).
4. Keep the matching R2/S3 bucket objects intact (restore deleted object versions from bucket versioning if restoring an older database snapshot).
5. Start the backend process, confirm `GET /api/health` returns `200`, and sign in as `ADMIN` to run `GET /api/audit/verify`.

### Rollback Procedure
- **Frontend (Vercel):** Deployments -> choose previous verified build -> **Instant Rollback**.
- **Backend (Render / host):** Redeploy the previous healthy Git commit/image. If a future schema migration modified tables incompatibly, restore the matching pre-deploy SQLite backup using the restore steps above before starting the older backend release.
