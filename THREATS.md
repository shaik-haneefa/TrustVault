# TrustVault — Security Threat Model

This document records identified threats, attack scenarios, mitigations, automated verification tests, and honest architectural limitations. It is updated as each phase is implemented.

---

## Phase 2 Infrastructure & Baseline Threats

### T1 — Secret Leakage via Version Control or Logs
- **Threat Description:** Database credentials (`MONGODB_URI`), `SESSION_SECRET`, or storage keys could be accidentally committed to Git or printed in console/error logs.
- **Attack Scenario:** A developer commits `.env` to GitHub or an unhandled startup error logs the full connection string.
- **Potential Impact:** Complete compromise of MongoDB Atlas database, session forgery, or unauthorized cloud storage access.
- **Mitigation:**
  - `.gitignore` explicitly excludes `.env` and `.env.*` (while allowing `.env.example`).
  - `backend/src/config/db.js` never logs `MONGODB_URI`.
  - `backend/src/config/env.js` validates environment variables without printing secret values.
  - `backend/src/middleware/errorHandler.js` suppresses internal error messages on 500-level responses in production.
- **Corresponding Automated Test:** To be added in Phase 9 (environment validation & error-redaction tests).
- **Remaining Limitations:** If someone with host access reads `.env` or Render environment variables directly, secrets are accessible to them.

### T2 — Permissive Cross-Origin Resource Sharing (CORS)
- **Threat Description:** Allowing wildcard (`*`) CORS origins with credentials or arbitrary origins lets malicious third-party websites read API responses on behalf of logged-in users.
- **Attack Scenario:** A victim visits an attacker's site while logged into TrustVault, and client-side JavaScript issues credentialed `fetch` requests to the backend.
- **Potential Impact:** Unauthorized data exfiltration and cross-site request abuse.
- **Mitigation:** `backend/src/app.js` enforces an exact origin match against `FRONTEND_URL` when `Origin` is present and enables `credentials: true` strictly for that origin.
- **Corresponding Automated Test:** To be added in Phase 3/9.
- **Remaining Limitations:** CORS is enforced by browsers; non-browser tools (`curl`, Postman) do not send or obey CORS headers, so authentication, CSRF, and authorization checks on the server remain mandatory.

### T3 — Missing Security Headers & Oversized JSON Payloads
- **Threat Description:** Default Express responses leak framework headers (`X-Powered-By`) and allow large request bodies that can cause memory exhaustion.
- **Attack Scenario:** An attacker sends multi-megabyte JSON bodies to crash the Node.js process or exploits missing clickjacking/sniffing headers.
- **Potential Impact:** Denial of service (DoS) or browser-side content-sniffing attacks.
- **Mitigation:** `helmet()` sets hardened security headers (removing `X-Powered-By`, setting `X-Content-Type-Options: nosniff`, etc.), and `express.json({ limit: '1mb' })` caps JSON body size.
- **Corresponding Automated Test:** To be added in Phase 9.
- **Remaining Limitations:** Rate limiting and multipart upload size caps will be added alongside authentication and upload routes in Phases 3 and 4.

### T4 — Infrastructure Information Disclosure via Health Endpoint
- **Threat Description:** Verbose `/health` endpoints often leak MongoDB hostnames, OS versions, memory addresses, or stack traces.
- **Attack Scenario:** An attacker queries `/api/health` to fingerprint internal software versions and database topology.
- **Potential Impact:** Aids targeted exploitation during reconnaissance.
- **Mitigation:** `GET /api/health` returns only high-level status strings (`healthy`/`degraded`, `running`, `connected`/`disconnected`) and an ISO timestamp.
- **Corresponding Automated Test:** Verified manually in Phase 2; automated Supertest check to be added in Phase 9.
- **Remaining Limitations:** Knowing whether the service is temporarily degraded is intentional for uptime monitoring.

---

## Phase 3 Authentication & Session Threats

### T5 — Brute-Force Login & Credential Stuffing
- **Threat Description:** Attackers automate high-volume login requests using leaked email/password pairs or password dictionaries.
- **Attack Scenario:** A script sends hundreds of `POST /api/auth/login` requests against target user accounts.
- **Potential Impact:** Account takeover if weak or reused passwords exist.
- **Mitigation:**
  - Strong password policy enforced on registration (8–128 chars with upper, lower, digit, and special character).
  - `bcrypt` (cost factor 12) slows offline/online password verification.
  - `express-rate-limit` caps `POST /api/auth/login` (10 requests per 15 minutes per IP) and `POST /api/auth/register` (20 requests per hour per IP).
- **Corresponding Automated Test:** `backend/tests/auth.test.js` — *"weak password is rejected"* and *"login rate limiting returns 429 after exceeding max attempts"*.
- **Remaining Limitations:** IP-based rate limiting can be bypassed by distributed botnets rotating IPs; per-account lockout/MFA could be added as future hardening.

### T6 — Account Enumeration
- **Threat Description:** Distinct login error messages ("user not found" vs "wrong password") reveal which emails are registered.
- **Attack Scenario:** An attacker probes `/api/auth/login` to harvest valid user email addresses for phishing or credential stuffing.
- **Potential Impact:** Privacy leak and targeted attacks against registered users.
- **Mitigation:** `authenticateUser` returns the exact same `401` message (`"Invalid email or password."`) for both unknown emails and wrong passwords.
- **Corresponding Automated Test:** `backend/tests/auth.test.js` — *"invalid password and unknown account return identical generic 401 errors"*.
- **Remaining Limitations:** Registration (`POST /api/auth/register`) returns `409 EMAIL_EXISTS` on duplicate signup for usability, which inherently reveals whether an email is already registered on signup.

### T7 — Session Fixation
- **Threat Description:** An attacker tricks a victim into using a known pre-authentication session ID and then hijacks it once the victim logs in.
- **Attack Scenario:** A pre-login cookie (`trustvault.sid`) is reused after authentication if the server keeps the same session ID.
- **Potential Impact:** Full authenticated session takeover.
- **Mitigation:** `authController.login` calls `req.session.regenerate()` immediately upon credential verification, invalidating any pre-login session ID and issuing a new cookie + fresh CSRF token.
- **Corresponding Automated Test:** `backend/tests/auth.test.js` — *"valid login succeeds, regenerates session ID, and sets secure cookie attributes"*.
- **Remaining Limitations:** Relies on `express-session` cryptographic ID generation.

### T8 — Session Hijacking & Stale Session Reuse
- **Threat Description:** Attackers steal session identifiers via XSS (`document.cookie`), insecure HTTP transport, `localStorage` inspection, or replay an old session after logout.
- **Attack Scenario:** Malicious script reads `localStorage` or cookies, or an attacker replays a captured `Cookie` header after the user logs out.
- **Potential Impact:** Unauthorized access to the user's account and documents.
- **Mitigation:**
  - Sessions are never stored in `localStorage`/`sessionStorage`; only an `HttpOnly` cookie carries the opaque session ID.
  - Production sets `Secure=true` and `SameSite=None` over HTTPS.
  - `POST /api/auth/logout` deletes the session from MongoDB and clears the cookie; `requireAuth` checks MongoDB and `user.isActive` on every request.
- **Corresponding Automated Test:** `backend/tests/auth.test.js` — *"logout invalidates the session in MongoDB and old session cookie cannot be reused"* and *"production session middleware enforces secure, httpOnly, sameSite=none cookies"*.
- **Remaining Limitations:** If a device itself is compromised with malware or an attacker intercepts traffic via a rogue browser extension, active session cookies can still be abused until logout or TTL expiration.

### T9 — Cross-Site Request Forgery (CSRF)
- **Threat Description:** A malicious website tricks an authenticated user's browser into sending unintended state-changing requests (`POST`/`DELETE`) using ambient session cookies.
- **Attack Scenario:** A third-party page submits a cross-site request to `/api/auth/logout` or future sharing endpoints while the user is logged into TrustVault.
- **Potential Impact:** Forced logout or unauthorized state modifications.
- **Mitigation:** All state-changing `/api` routes enforce `requireCsrf`, verifying that the custom `X-CSRF-Token` header matches `req.session.csrfToken` using `crypto.timingSafeEqual`. Cross-origin browsers cannot read `/api/auth/csrf-token` (blocked by CORS) or send custom headers without CORS approval.
- **Corresponding Automated Test:** `backend/tests/auth.test.js` — *"state-changing requests without valid CSRF token are rejected with 403"*.
- **Remaining Limitations:** An XSS vulnerability on the TrustVault frontend itself would allow script execution in the same origin to fetch a CSRF token; mitigated via React escaping, `HttpOnly` cookies, and Helmet CSP/headers.

### T10 — Privilege Escalation & Identity Spoofing (Mass Assignment)
- **Threat Description:** Attackers send extra fields like `"role": "ADMIN"`, `"isActive": true`, or `"userId": "<victim>"` in JSON request bodies to gain elevated privileges or impersonate another user.
- **Attack Scenario:** Sending `{ name, email, password, role: "ADMIN" }` to `/api/auth/register` or `{ userId: "<otherUser>" }` to protected endpoints.
- **Potential Impact:** Administrative takeover or unauthorized actions as another user.
- **Mitigation:**
  - `registerUser` explicitly extracts only `{ name, email, password }` and hardcodes `role: 'USER'`.
  - `requireAuth` derives `req.user` strictly from `req.session.userId` in MongoDB, ignoring any client-supplied user IDs.
  - `requireAdmin` enforces `req.user.role === 'ADMIN'` on admin endpoints.
- **Corresponding Automated Test:** `backend/tests/auth.test.js` — *"role escalation and mass assignment are prevented on registration"* and *"requireAdmin blocks USER role and allows ADMIN role; body userId cannot spoof identity"*.
- **Remaining Limitations:** Admin accounts must be provisioned out-of-band directly in the database or by an existing authorized admin workflow.

---

## Phase 4 Document Management & Storage Threats

### T11 — Malicious File Uploads & Disguised Payloads (Stored XSS / Executables)
- **Threat Description:** Attackers upload `.html`, `.svg`, `.js`, or rename an executable/script as `.pdf` to trigger script execution or exploit parsers when viewed inline.
- **Attack Scenario:** Uploading `<script>alert(1)</script>` with `filename="fake.pdf"` and `Content-Type: application/pdf`, then loading `/view`.
- **Potential Impact:** Stored XSS in the API origin or delivery of malicious executables.
- **Mitigation:**
  - Strict allowlist (`PDF`, `PNG`, `JPEG`, `TXT`, `DOCX`) checked against both extension and raw **magic-byte file signatures** (`fileValidation.js`).
  - `/view` sets `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Corresponding Automated Test:** `backend/tests/documents.test.js` — *"invalid file types and forged file signatures are rejected"*.
- **Remaining Limitations:** Complex parser zero-days inside otherwise valid PDF/DOCX files (such as malicious PDF JavaScript or Office macros) are not scanned by an antivirus engine; an external AV scanner (e.g., ClamAV) would be needed for malware-grade inspection.

### T12 — Path Traversal & Filename Injection
- **Threat Description:** Attackers send filenames like `../../etc/passwd` or `..\config\env` hoping the server writes to or deletes arbitrary disk/bucket paths.
- **Attack Scenario:** Multipart upload with `filename="../../secret.png"`.
- **Potential Impact:** Arbitrary file overwrite/read on the server or storage bucket.
- **Mitigation:** `storageKey` is generated strictly via `documents/${crypto.randomUUID()}` and never uses the client filename; `sanitizeFilename()` strips paths/control chars for display only, and `LocalPrivateDevStorageAdapter` verifies `path.resolve` stays inside `.private-storage`.
- **Corresponding Automated Test:** `backend/tests/documents.test.js` — *"path traversal filenames cannot manipulate storage paths and ownerId comes from session"*.
- **Remaining Limitations:** Relies on OS/filesystem isolation for the local dev adapter; production uses object storage keys without filesystem traversal semantics.

### T13 — Insecure Direct Object Reference (IDOR) & Unauthorized Deletion
- **Threat Description:** An authenticated attacker guesses or swaps `:id` in `GET /api/documents/:id`, `GET /api/documents/:id/view`, or `DELETE /api/documents/:id`, or supplies another user's `ownerId` during upload.
- **Attack Scenario:** Bob copies Alice's document ID and requests `/api/documents/<aliceDocId>/view` or sends `DELETE /api/documents/<aliceDocId>`.
- **Potential Impact:** Confidentiality breach or unauthorized destruction of another user's documents.
- **Mitigation:**
  - `createDocument` derives `ownerId` strictly from `req.user.id` (session), ignoring body `ownerId`.
  - `validateObjectId` + `requireDocumentOwner` verify `doc.status === 'ACTIVE'` and `doc.ownerId.equals(req.user.id)` in MongoDB on every detail, view, and delete request.
- **Corresponding Automated Test:** `backend/tests/documents.test.js` — *"owner can view details and stream document... unrelated user is denied"* and *"owner can delete document and storage object; another user cannot delete"*.
- **Remaining Limitations:** Shared-user permissions (`VIEW` vs `DOWNLOAD`) are not yet implemented and will be added in Phase 5.

### T14 — Public Storage Exposure & Unauthenticated Memory Exhaustion
- **Threat Description:** Files placed in public buckets or static folders bypass backend authorization, and unauthenticated large uploads exhaust server memory.
- **Attack Scenario:** Accessing a predictable public URL directly, or flooding `POST /api/documents/upload` with 10 MB payloads without logging in.
- **Potential Impact:** Bypass of all access controls or Denial of Service.
- **Mitigation:**
  - Private bucket ACL (`ACL: 'private'`), `storageKey` hidden with `select: false`, zero static serving, and backend-proxied streaming only.
  - `requireAuth` runs before `multer` so unauthenticated uploads are rejected (`401`) before buffering, and `multer` caps file size at `10 MB` (`413 FILE_TOO_LARGE`).
- **Corresponding Automated Test:** `backend/tests/documents.test.js` — *"unauthenticated upload is rejected with 401"* and *"oversized files (> 10 MB) are rejected with 413"*.
- **Remaining Limitations:** Authenticated users uploading multiple 10 MB files concurrently could still consume server memory because `multer.memoryStorage()` buffers files in RAM; a streaming multipart uploader to S3 could scale further if needed.

### T15 — Storage Failures & Orphaned Objects
- **Threat Description:** A crash or error between object storage upload and MongoDB write leaves an orphaned file in storage, or a storage delete failure leaves broken metadata.
- **Attack Scenario:** MongoDB rejects document creation after `putObject` succeeds, or S3 fails during `DELETE`.
- **Potential Impact:** Unaccounted storage bloat or broken document links.
- **Mitigation:**
  - Upload wraps `Document.create` in a `try/catch` that immediately invokes `storageService.deleteObject(storageKey)` on DB failure.
  - Deletion removes the storage object first and aborts before marking MongoDB `DELETED` if storage deletion fails.
- **Corresponding Automated Test:** `backend/tests/documents.test.js` — *"cleans up orphaned private storage object if database persistence fails"* and *"failed storage deletion preserves document metadata safely"*.
- **Remaining Limitations:** If the Node process itself is killed (`SIGKILL`) between S3 `putObject` and the cleanup `catch`, an out-of-band reconciliation job would be needed to sweep unreferenced keys.

---

## Phase 5 Sharing & Permission Threats

### T16 — Unauthorized Sharing & Permission Escalation
- **Threat Description:** A shared recipient (e.g., `VIEW` or `DOWNLOAD`) tries to re-share a document with others, promote themselves to `DOWNLOAD`, or send `permission: "ADMIN"`.
- **Attack Scenario:** Bob calls `POST /api/documents/:id/share` or `PATCH /api/documents/:id/permissions/:permissionId` with `{ permission: "DOWNLOAD" }`.
- **Potential Impact:** Lateral data leakage to unauthorized third parties or privilege escalation.
- **Mitigation:** All sharing and permission routes use `requireDocumentOwner` (strictly requiring `doc.ownerId.equals(req.user.id)`), and validators enforce `PERMISSION_LEVELS = ['VIEW', 'DOWNLOAD']`.
- **Corresponding Automated Test:** `backend/tests/sharing.test.js` — *"non-owner cannot share a document"* and *"VIEW user... cannot manage permissions"*.
- **Remaining Limitations:** Owner retains full sharing authority; admin overrides are not enabled on document sharing in this phase.

### T17 — Unauthorized Downloads by `VIEW`-Only Users
- **Threat Description:** A user granted `VIEW` permission inspects frontend network calls or calls `GET /api/documents/:id/download` directly with `curl`/Postman.
- **Attack Scenario:** Frontend hides the Download button, so the user calls `/api/documents/:id/download` directly.
- **Potential Impact:** Bulk file download despite `VIEW`-only restriction.
- **Mitigation:** `GET /api/documents/:id/download` enforces `requireDocumentAccess('DOWNLOAD')`, querying MongoDB for `OWNER` or active `DOWNLOAD` permission and rejecting `VIEW` users with `403 DOWNLOAD_NOT_ALLOWED`. No permanent or presigned storage URLs are ever issued.
- **Corresponding Automated Test:** `backend/tests/sharing.test.js` — *"VIEW user can view and see Shared With Me, cannot download"*.
- **Remaining Limitations:** As with any client-rendered content, a `VIEW` user who can render a document on screen could take screenshots or inspect streamed inline bytes in browser DevTools; server controls enforce endpoint boundaries and prevent invoking `/download`.

### T18 — Cross-Document Permission IDOR & Mass Assignment
- **Threat Description:** An owner passes a `permissionId` belonging to Document A in `PATCH /api/documents/:docBId/permissions/:permissionId` or tries to overwrite `ownerId`/`sharedWithUserId` in the request body.
- **Attack Scenario:** Crafting a `PATCH` payload with `{ permission: "DOWNLOAD", ownerId: "<attacker>" }` or swapping `:permissionId`.
- **Potential Impact:** Altering permissions on unrelated documents or hijacking permission ownership.
- **Mitigation:** `updateDocumentPermission` queries `{ _id: permissionId, documentId, isActive: true }` so mismatched document/permission IDs return `404`, and only `record.permission` is updated.
- **Corresponding Automated Test:** `backend/tests/sharing.test.js` — *"Cross-document permission IDOR rejected"* and *"ownerId in body cannot hijack ownership"*.
- **Remaining Limitations:** None known for permission updates.

### T19 — Unrestricted User Enumeration via Search
- **Threat Description:** A logged-in attacker scripts `GET /api/users/search?q=a` or scrapes the entire user directory.
- **Attack Scenario:** Enumerating all registered emails by iterating single-letter queries with large `limit` values.
- **Potential Impact:** Harvesting user email lists for phishing/spam.
- **Mitigation:** `GET /api/users/search` requires authentication, enforces a minimum 2-character query, caps page size at `10`, excludes `passwordHash`/roles/status, and applies per-minute rate limiting (`30 req/min`).
- **Corresponding Automated Test:** `backend/tests/sharing.test.js` — *"authenticated user can search registered users excluding self and never sees sensitive fields"*.
- **Remaining Limitations:** Targeted queries of 2+ characters still return matching `{ name, email }` pairs so legitimate document owners can select recipients.

---

## Phase 6 Immediate Access Revocation Threats

### T20 — Stale Permission State & Reused Sharing Links / Document IDs
- **Threat Description:** A revoked user replays a previously saved `/api/documents/:id`, `/view`, `/download` URL, or frontend link, or relies on cached browser state/responses.
- **Attack Scenario:** Bob copies `/api/documents/<id>/download` while authorized, Alice revokes him, and Bob replays the exact URL immediately after.
- **Potential Impact:** Continued unauthorized access after revocation.
- **Mitigation:**
  - `requireDocumentAccess` queries live MongoDB state (`status: 'ACTIVE'` and `isActive: true`) on every request.
  - Zero public bucket URLs or long-lived signed URLs are ever issued.
  - Streaming responses enforce `Cache-Control: no-store, no-cache, must-revalidate, private`.
- **Corresponding Automated Test:** `backend/tests/revocation.test.js` — *"revoked VIEW and DOWNLOAD users lose access immediately on all endpoints and saved URLs"*.
- **Remaining Limitations:** Bytes already downloaded and saved to the user's device before revocation cannot be remotely deleted.

### T21 — Revocation Race Conditions (Concurrent Access, Update & Revoke)
- **Threat Description:** Two concurrent requests — such as an owner revoking access while simultaneously updating the permission or while duplicate revocations/re-shares occur — could overwrite `isActive: false` back to `true` or create duplicate active permissions.
- **Attack Scenario:** A `PATCH /permissions/:id` (`{ permission: "DOWNLOAD" }`) races with `DELETE /permissions/:id`, or two `POST /share` calls arrive simultaneously.
- **Potential Impact:** Revoked access accidentally restored, or duplicate conflicting permission rows.
- **Mitigation:**
  - Both `updateDocumentPermission` and `revokeDocumentPermission` use atomic conditional `findOneAndUpdate` filters requiring `isActive: true` and updating only the target fields (`$set`). Once `isActive` becomes `false`, a racing `PATCH` fails with `404` and cannot restore access.
  - Partial unique index `{ documentId: 1, sharedWithUserId: 1 }` (`partialFilterExpression: { isActive: true }`) blocks concurrent duplicate active shares at the database engine level.
- **Corresponding Automated Test:** `backend/tests/revocation.test.js` — *"concurrent revocations, concurrent shares, and concurrent update-vs-revoke stay consistent"*.
- **Remaining Limitations:** In-flight streaming responses are aborted via `activeStreamRegistry` on the single backend instance; multi-instance horizontal scaling would require distributed pub/sub to interrupt streams already in flight on other instances, though all new requests fail immediately across all instances.

### T22 — Permission Reactivation & History Erasure Risks
- **Threat Description:** Re-sharing by mutating an old revoked `DocumentPermission` row erases when access was previously revoked and by whom, or lets old permission IDs behave ambiguously.
- **Attack Scenario:** Owner revokes Bob, later re-shares, and audit/history tools lose evidence of the earlier revocation, or an old `permissionId` is misused.
- **Potential Impact:** Loss of accountability and blurred grant/revocation boundaries.
- **Mitigation:** `shareDocument` always creates a brand-new `DocumentPermission` record while leaving all historical `isActive: false` records (`revokedAt`, `revokedBy`, original `permission`) untouched. Old `permissionId`s permanently return `404` on `PATCH` and `409` on `DELETE`.
- **Corresponding Automated Test:** `backend/tests/revocation.test.js` — *"re-sharing creates a new active permission while preserving historical revocation records"*.
- **Remaining Limitations:** Full cryptographic audit event chaining is deferred to Phase 7.

---

## Phase 7 Tamper-Evident Audit Logging Threats

### T23 — Audit Record Modification, Deletion & Reordering
- **Threat Description:** An attacker or rogue process alters an action/outcome, deletes an incriminating row (middle or tail), or swaps sequence numbers to hide unauthorized access.
- **Attack Scenario:** Editing an `UNAUTHORIZED_ACCESS_ATTEMPT` row in MongoDB or deleting a `DOCUMENT_DOWNLOAD` entry.
- **Potential Impact:** Falsified forensic trail and undetected data exfiltration.
- **Mitigation:**
  - Zero `PUT`/`PATCH`/`DELETE` endpoints exist on `/api/audit`.
  - Mongoose pre-hooks reject `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, etc.
  - Deterministic canonical HMAC-SHA256 chaining (`previousHash` + `currentHash` + `sequenceNumber`) and `AuditChainState` tail checking detect modifications, gaps, reordering, and tail deletions via `GET /api/audit/verify`.
- **Corresponding Automated Test:** `backend/tests/audit.test.js` — *"first record uses GENESIS_HASH, subsequent records chain, and tampering is detected"* and *"records cannot be updated/deleted via API or Mongoose"*.
- **Remaining Limitations:** See T27 regarding Database Administrator compromise.

### T24 — Event Forgery & Client Identity/Timestamp Spoofing
- **Threat Description:** A client attempts to forge audit entries or spoof `actorId` / `timestamp` in API payloads.
- **Attack Scenario:** Sending fake `{ actorId: "<victim>", timestamp: "2020-01-01" }` to a document or auth endpoint.
- **Potential Impact:** Framing another user or backdating events.
- **Mitigation:** `auditService` never exposes a public create-audit endpoint; `actorId` is derived strictly from `req.user.id` (or `null` for unauthenticated failed logins), `timestamp` is server-generated (`new Date()`), and `sanitizeMetadata` strips sensitive keys (`password`, `cookie`, `storageKey`, etc.).
- **Corresponding Automated Test:** `backend/tests/audit.test.js` — *"records all authentication, document, sharing, revocation, and unauthorized events accurately"*.
- **Remaining Limitations:** Relies on server clock accuracy (NTP).

### T25 — Concurrent Write Races & Audit Event Omission
- **Threat Description:** Two simultaneous requests fork the hash chain (`previousHash` collision), or a protected action succeeds even though its audit write failed.
- **Attack Scenario:** Concurrent shares/views cause duplicate `sequenceNumber`s, or a transient DB error drops the audit entry after granting permission.
- **Potential Impact:** Broken audit chain or silent unaudited privilege grants.
- **Mitigation:**
  - `auditService` serializes local writes with an async queue AND performs atomic conditional `AuditChainState` updates (`findOneAndUpdate` on `lastSequence`).
  - Protected mutations execute inside MongoDB ACID transactions (`runWithAuditTransaction`) on replica sets so an audit write failure rolls back the mutation; `/view` and `/download` record the audit event before streaming bytes.
- **Corresponding Automated Test:** `backend/tests/audit.test.js` — *"concurrent audit writes maintain strict sequence ordering"* and *"audit persistence failure rolls back protected operation transaction"*.
- **Remaining Limitations:** Standalone (non-replica-set) MongoDB instances do not support multi-document transactions; MongoDB Atlas (replica set) is required in production.

### T26 — Unauthorized Audit Log Access & Information Disclosure
- **Threat Description:** An ordinary user reads another user's document audit history, reads another user's login attempts, or triggers system-wide verification.
- **Attack Scenario:** User B requests `GET /api/documents/<aliceDocId>/audit`, `GET /api/audit`, or `GET /api/audit/verify`.
- **Potential Impact:** Leakage of confidential document titles, user emails, and security posture.
- **Mitigation:** `GET /api/audit` scopes ordinary users strictly to documents they own plus their own auth logs (`documentId: null`); `GET /api/documents/:id/audit` requires document ownership or `ADMIN`; `GET /api/audit/verify` enforces `requireAdmin`.
- **Corresponding Automated Test:** `backend/tests/audit.test.js` — *"ordinary users cannot read other users logs or verify chain"*.
- **Remaining Limitations:** Document owners can view `UNAUTHORIZED_ACCESS_ATTEMPT` actor emails on their own documents, which is intentional for owner accountability.

### T27 — Database Administrator (DBA) Compromise (Honest Limitation)
- **Threat Description:** A malicious DBA with direct root access to MongoDB Atlas **and** access to the backend host's `AUDIT_INTEGRITY_SECRET` environment variable.
- **Attack Scenario:** The DBA drops `auditlogs` and `auditchainstates` or recomputes valid HMAC-SHA256 hashes for a forged history using the stolen secret.
- **Potential Impact:** Application-level hash chaining alone cannot detect or prevent tampering by an adversary holding both DB write privileges and `AUDIT_INTEGRITY_SECRET`.
- **Mitigation:** Separation of duties (DB credentials without access to Render/backend `AUDIT_INTEGRITY_SECRET` stops DB-only tampering).
- **Corresponding Automated Test:** Documented architectural boundary (`audit.test.js` demonstrates DB-only tampering without the secret is detected).
- **Remaining Limitations:** True DBA-proof immutability requires shipping audit events in real time to external append-only WORM storage (e.g., AWS S3 Object Lock in Compliance Mode or an independent SIEM).

---

## Phase 8 Frontend Integration & Client-Side Security Threats

### T28 — Client-Side UI Bypass & Route Guard Manipulation
- **Threat Description:** A user manipulates React state or navigates directly to `/admin/audit-verification` or `/documents/:id/permissions` hoping hidden UI buttons or client-side guards grant privilege.
- **Attack Scenario:** Editing `user.role` in React DevTools or browsing directly to `/admin/audit-verification` as an ordinary `USER`.
- **Potential Impact:** Would leak admin or owner capabilities if security lived only on the frontend.
- **Mitigation:** `ProtectedRoute`, `AdminRoute`, and conditional button rendering (`access?.canDownload`, `access?.canManage`) exist purely for UX; every backend API endpoint independently enforces `requireAuth`, `requireAdmin`, `requireDocumentOwner`, and `requireDocumentAccess` against MongoDB.
- **Corresponding Automated Test:** `frontend/tests/appSecurity.test.jsx` + `backend/tests/audit.test.js` + `backend/tests/sharing.test.js`.
- **Remaining Limitations:** None — backend remains the sole authority.

### T29 — Stale CSRF Token After Session Expiration or Rotation
- **Threat Description:** If a session expires or resets while a browser tab stays open, a cached in-memory CSRF token causes state-changing requests to fail with `403 CSRF_INVALID`, or a `401` session expiration leaves stale UI state.
- **Attack Scenario:** User leaves the dashboard open past session expiration and submits a form.
- **Potential Impact:** Failed mutations or stale authenticated UI state.
- **Mitigation:** `apiClient.js` retries once after refreshing `GET /api/auth/csrf-token` on `403 CSRF_INVALID`, and triggers `onSessionExpiredCallback()` on `401` to clear `AuthContext` user state and redirect cleanly to `/login`.
- **Corresponding Automated Test:** `frontend/tests/appSecurity.test.jsx` — *"redirects unauthenticated users from ProtectedRoute to /login"*.
- **Remaining Limitations:** None known.

---

## Phase 9 Security Audit & Hardening Findings

### T30 — NoSQL Operator / Type Confusion & Malformed JSON Disclosure
- **Threat Description:** Sending JSON objects like `{ "$gt": "" }` for string fields (`email`, `password`, `title`), oversized strings, or malformed JSON to leak parser errors.
- **Attack Scenario:** `POST /api/auth/login` with `{ "email": { "$gt": "" }, "password": { "$ne": "" } }` or truncated JSON `{"email": "bad"`.
- **Potential Impact:** Type confusion in queries or parser error disclosure.
- **Mitigation:** Added explicit `.isString()` checks before `.trim()` and length caps (`max: 254` email, `max: 128` password) in `authValidators.js` and `documentValidators.js`, and explicit `400 INVALID_JSON` handling in `errorHandler.js`.
- **Corresponding Automated Test:** `backend/tests/securityValidation.test.js` — *"malformed JSON returns clean 400 INVALID_JSON"* and *"NoSQL operator injection and oversized inputs are rejected with 400"*.
- **Remaining Limitations:** None known.

### T31 — Client-Side Open Redirect via Router State & `react-router` Advisory
- **Threat Description:** `npm audit` flagged `react-router-dom@6.28.0` (`react-router` <= 7.18.2) for open-redirect via backslash/tab in redirect paths and SSR hydration issues (high/moderate).
- **Attack Scenario:** Manipulated `location.state.from` like `//evil.com` or `/\evil.com` passed to `navigate(redirectTo)`.
- **Potential Impact:** Redirecting a user after login to an external phishing site.
- **Mitigation:** `LoginPage.jsx` strictly validates `state.from` starts with `/` and does NOT start with `//` or `/\`, defaulting safely to `/dashboard`. TrustVault does not use React Router SSR hydration or `redirect()` loaders.
- **Corresponding Automated Test:** `frontend/tests/appSecurity.test.jsx` — *"prevents open-redirect via malicious state.from on LoginPage"*.
- **Remaining Limitations:** Upgrading `react-router-dom` from v6 to `>=7.18.7` (major version upgrade) is recommended post-challenge to clear the package-level `npm audit` advisory cleanly.

### T32 — CORS Rejection Status & Active Stream Interruption
- **Threat Description:** Disallowed CORS origins previously threw a generic `Error` (returning `500`), and in-flight streams lacked an automated interruption test.
- **Attack Scenario:** Cross-origin script probes `/api/health` from an unauthorized domain, or a user keeps a slow stream open while their permission is revoked.
- **Potential Impact:** Confusing `500` error logs on CORS probes or unverified stream abort behavior.
- **Mitigation:** `app.js` now passes `new AppError('Origin not allowed by CORS policy.', 403, 'CORS_FORBIDDEN')`, and `securityValidation.test.js` verifies both `403 CORS_FORBIDDEN` and live `PassThrough` stream destruction via `activeStreamRegistry` upon revocation.
- **Corresponding Automated Test:** `backend/tests/securityValidation.test.js` — *"disallowed CORS origin returns 403"* and *"activeStreamRegistry destroys an in-flight stream immediately when permission is revoked"*.
- **Remaining Limitations:** In-memory stream abort applies to the active Express process; multi-instance deployments require pub/sub signaling.

---

## Phase 10 Production Deployment Threats

### T33 — Cross-Origin Misconfiguration & Trailing-Slash CORS Lockout
- **Threat Description:** Configuring `FRONTEND_URL` with a trailing slash (e.g., `https://app.vercel.app/`) or `http://` in production breaks browser `Origin` matching or prevents `Secure; SameSite=None` cookies from being sent.
- **Attack Scenario:** Production deployment appears online, but login cookies are silently dropped or all browser calls receive `403 CORS_FORBIDDEN`.
- **Potential Impact:** Complete authentication failure in production or accidental pressure to weaken CORS to `*`.
- **Mitigation:** `env.js` parses `FRONTEND_URL` via `new URL()`, enforces `https://` in `NODE_ENV=production`, and normalizes to `.origin` (stripping trailing slashes/paths).
- **Corresponding Automated Test:** `backend/tests/securityValidation.test.js` — *"production startup rejects missing secrets... and normalizes FRONTEND_URL"*.
- **Remaining Limitations:** Strict tracking-prevention browsers (e.g., Safari ITP blocking all third-party cookies) may still block cross-site cookies between `.vercel.app` and `.onrender.com` unless both use subdomains of a single custom domain.

### T34 — Ephemeral Cloud Disk Data Loss & SPA Refresh 404s
- **Threat Description:** Relying on Render's ephemeral local filesystem loses uploaded confidential documents on redeploys/restarts, and deploying a React Router SPA on Vercel without rewrites breaks direct links or page refreshes with 404.
- **Attack Scenario:** Uploading files to local disk in production or refreshing `/documents/:id` on Vercel.
- **Potential Impact:** Permanent file loss or broken deep links.
- **Mitigation:** `createStorageService` refuses to start in `NODE_ENV=production` without valid `PRIVATE_STORAGE_CREDENTIALS`; `frontend/vercel.json` rewrites SPA routes to `/index.html` and enforces `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy`.
- **Corresponding Automated Test:** `backend/tests/securityValidation.test.js` — *"production startup rejects missing secrets, missing storage credentials..."*.
- **Remaining Limitations:** Live cloud deployment against Render/Vercel/Atlas/R2 has not yet been executed because personal hosting accounts and credentials are outside this local workspace.
