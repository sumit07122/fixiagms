# Fixia GymOS Server API Reference

All sensitive mutations and financial operations are enforced exclusively through server-side routes (`/api/*`) on Express (`server.ts`) and Vercel Serverless (`api/index.ts` -> `src/server/vercelRouter.ts`).

## Security & Authority Model

1. **Authentication & Email Verification**: Every protected route verifies the Firebase ID token (`Authorization: Bearer <token>`), enforces `email_verified === true`, and loads authoritative `role` and `tenantId` from Firestore `users/{uid}` (never trusting client-supplied role or tenant claims).
2. **Input Validation**: Every request body and query parameter is validated with **Zod** (`safeParse`) before touching Firestore or external APIs.
3. **Distributed Serverless Rate Limiting**: Zero in-memory counters are used. All limits run on a shared store — **Upstash Redis REST** (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) when configured, or **Cloud Firestore atomic transactional TTL counters** (`rateLimits/{key}` with `expiresAt` Timestamp for Firestore TTL cleanup). Limits are applied **per user (`uid`) and per IP (`ip`)** and return HTTP `429` with `Retry-After`.
4. **Immutable Audit Trail**: Sensitive actions write append-only records to Firestore `auditLogs` (`actorUid`, `actorEmail`, `actorRole`, `action`, `targetTenantId`, `targetEntityId`, `details`, `ip`, `createdAt`).
5. **Super Admin Protection**: No API route may grant `role: "super_admin"`. Attempting to set `super_admin` via `/api/staff/role` is rejected with `403 Forbidden`.

---

## Distributed Rate-Limit Policies

| Policy Scope | Per-User Limit | Per-IP Limit | Window | Applied Routes |
| --- | --- | --- | --- | --- |
| `api_global` | — | 120 req | 1 min | All `/api/*` routes (except `/api/health`) |
| `utr_submit` | 10 req | 20 req | 10 min | `/api/billing/upi/verify-utr`, `/api/member-payments/upi/verify-utr`, `/api/store/create-order` (UPI) |
| `claim_code` | 5 req | 15 req | 10 min | `/api/onboarding/claim-owner`, `/api/onboarding/join-trainer` |
| `lead_capture` | — | 10 req | 1 hour | `/api/public/contact`, `/api/clubs/trial-lead` |
| `ai_generate` | 10 req | 20 req | 10 min | `/api/ai/generate-plan` |
| `auth_adjacent` | 15 req | 30 req | 10 min | `/api/staff/role` |
| `biometric_checkin` | — | 60 req | 1 min | `/api/biometric/checkin` |
| `sensitive_mutation` | 60 req | 120 req | 1 min | `/api/attendance/checkin`, `/api/members/enroll`, `/api/members/renew` |

---

## Endpoints

### Health & Public Microsite

| Method | Path | Auth | Zod Input | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | — | Liveness check (`{ ok, brand, aiConfigured }`). |
| `GET` | `/api/clubs/public` | Public | `query: { slug }` | Returns public gym profile and active plans. |
| `POST` | `/api/clubs/trial-lead` | Public (IP limited) | `{ slug, name, phone, email?, interestPlanId?, interestPlanName?, notes? }` | Creates a microsite lead in `tenants/{tid}/leads`. |
| `POST` | `/api/public/contact` | Public (IP limited) | `{ ownerName\|name, gymName, city?, phone, email, memberScale?, notes? }` | Creates a gym onboarding inquiry in `onboardingInquiries`. |

### Attendance Integrity

| Method | Path | Auth & Roles | Zod Input | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/attendance/checkin` | Verified token; `member` (self) or `owner`/`manager`/`receptionist`/`trainer` | `{ memberId?, method: "Manual"\|"Pass"\|"Geofence", lat?, lng?, accuracyM?, notes? }` | Server-authoritative check-in. Manual front-desk is default; GPS mode computes Haversine server-side, ignores client distance, and rejects `accuracyM > 100`. |
| `POST` | `/api/attendance/checkout` | Verified token; `member` (own session) or staff | `{ attendanceId?, memberId? }` | Server-computed `durationMinutes` check-out. |
| `POST` | `/api/attendance/geofence` | Verified token; `member` | `{ action, lat?, lng?, accuracyM?, attendanceId? }` | Geofence entry/exit evaluation (server Haversine, rejects `accuracyM > 100`). |
| `POST` | `/api/biometric/checkin` | `X-Biometric-Secret` or staff token | `{ tenantId?, memberId, deviceId? }` | Turnstile/biometric hardware gate check-in. |

### Member Lifecycle & Staff Authority

| Method | Path | Auth & Roles | Zod Input | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/members/enroll` | `owner`, `manager`, `receptionist`, `super_admin` | `{ name, email?, phone, planId, paymentMethod, utrReference?, startDate?, notes?, consentAccepted? }` | Enforces Starter 75-active-member cap, computes GST split, generates atomic sequential daily invoice (`FXG-YYYYMMDD-0001`), locks UTR if UPI, writes `auditLogs`. |
| `POST` | `/api/members/renew` | `owner`, `manager`, `receptionist`, `super_admin` | `{ memberId, planId, paymentMethod, utrReference?, notes? }` | Server-authoritative expiry extension + sequential daily invoice + GST split + UTR lock + `auditLogs`. |
| `POST` | `/api/members/freeze` | `member` (self, capped by policy) or `owner`/`manager`/`super_admin` | `{ memberId?, days: 1..90, reason }` | Freezes membership and shifts expiry by freeze days. |
| `POST` | `/api/members/unfreeze` | `member` (self) or staff | `{ memberId? }` | Resumes a frozen membership. |
| `POST` | `/api/staff/role` | `owner`, `super_admin` | `{ targetUid, role: "manager"\|"receptionist"\|"trainer" }` | Updates staff role within the same tenant. Strictly rejects `super_admin` (`403`) and self-role edits (`403`). Writes `auditLogs`. |

### Payments, UTR & Store

| Method | Path | Auth & Roles | Zod Input | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/billing/status` | `owner`, `super_admin` | `query: { tenantId? }` | Returns SaaS subscription status, flat pricing, UPI config, and recent SaaS payments. |
| `POST` | `/api/billing/upi/create-order` | `owner`, `super_admin` | `{ tenantId? }` | Server computes exact ₹4,999 onboarding or ₹999 monthly order (ignores client amount). |
| `POST` | `/api/billing/upi/verify-utr` | `owner`, `super_admin` | `{ orderId, utr }` | Atomically locks 12-digit UTR in `utrLocks` and sets order to `pending_verification`. |
| `POST` | `/api/billing/cashfree/create-order` | `owner`, `super_admin` | `{ tenantId?, returnUrl?, phone? }` | Creates a Cashfree PG checkout session with server-calculated amount. |
| `POST` | `/api/billing/cashfree/verify` | `owner`, `super_admin` | `{ orderId }` | Verifies Cashfree order status and activates subscription idempotently. |
| `POST` | `/api/webhooks/upi` | HMAC `X-Gateway-Signature` | Raw JSON payload | Signed UPI micro-gateway webhook with amount match verification. |
| `POST` | `/api/webhooks/cashfree` | HMAC `x-webhook-signature` | Raw JSON payload | Signed Cashfree payment & refund webhook. |
| `POST` | `/api/member-payments/upi/create-order` | `member` | `{ planId }` | Creates member direct-UPI order using gym VPA and server plan price. |
| `POST` | `/api/member-payments/upi/verify-utr` | `member` | `{ orderId, utr }` | Atomically locks 12-digit UTR in `tenants/{tid}/utrLocks` and queues owner approval. |
| `POST` | `/api/owner/member-payments/review` | `owner`, `manager`, `super_admin` | `{ paymentId, decision: "approve"\|"reject", rejectionReason? }` | Idempotent transactional approval (extends expiry) or rejection with reason & audit log. |
| `POST` | `/api/store/create-order` | Authenticated member/staff | `{ items[], paymentMethod, utrReference?, notes? }` | Validates stock, locks UPI UTR atomically, creates store order. |
| `POST` | `/api/owner/store/review-order` | `owner`, `manager`, `receptionist`, `super_admin` | `{ orderId, action }` | Approves/fulfills store orders and deducts stock transactionally once. |

### Classes, Onboarding & AI Coach

| Method | Path | Auth & Roles | Zod Input | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/classes/book` | `member` (active plan) | `{ classId }` | Transactional booking enforcing capacity and preventing double-booking. |
| `POST` | `/api/classes/cancel` | Authenticated member/staff | `{ classId }` | Cancels booking and FIFO-promotes first waitlisted member transactionally. |
| `POST` | `/api/classes/waitlist/join` | `member` | `{ classId }` | Adds member to FIFO waitlist for a full class. |
| `POST` | `/api/onboarding/claim-owner` | Verified token | `{ claimCode, ownerName? }` | Claims provisioned gym ownership atomically (rate-limited per user + IP). |
| `POST` | `/api/onboarding/join-trainer` | Verified token | `{ inviteCode, name? }` | Consumes one-time staff invite code (`trainer`/`manager`/`receptionist`). |
| `POST` | `/api/ai/generate-plan` | `owner`, `trainer`, `super_admin` | `GeneratePlanRequestSchema` | Generates workout & nutrition plan via Gemini API; enforces Starter 2 plans/month quota. |

### Super Admin

| Method | Path | Auth & Roles | Zod Input | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/admin/billing/review-utr` | `super_admin` | `{ orderId, decision, rejectionReason? }` | Approves or rejects SaaS UPI UTR and logs to Firestore `auditLogs`. |
| `POST` | `/api/admin/tenants/provision` | `super_admin` | `ProvisionGymSchema` | Provisions a new gym tenant, slug, plans, and owner claim invite. |
| `POST` | `/api/admin/tenants/extend` | `super_admin` | `ExtendTenantSchema` | Extends trial/active subscription or updates tenant overrides. |
| `GET` | `/api/admin/audit-logs` | `super_admin` | `query: { tenantId?, limit? }` | Reads immutable server audit logs from Firestore `auditLogs`. |
