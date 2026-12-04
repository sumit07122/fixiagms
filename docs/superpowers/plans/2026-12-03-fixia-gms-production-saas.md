# FIXIA GMS Production SaaS & Gympify Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform `fixiagms` into a production-ready **Fixia GMS (Gym Management System)** SaaS with a Gympify-inspired UI/copy overhaul, flat ₹4,999 onboarding + ₹999/mo (no-GST) subscriptions, dual Manual UPI (`Escape` pattern) + Cashfree PG payment rails (zero Razorpay), Member UPI self-checkout, Group Class bookings, Trainer PT splits, and hardened Firebase Admin security.

**Architecture:** The React 19 + Vite frontend shares canonical schema/billing/security helpers with a dual-runtime backend (`src/server/` mounted on both Express `server.ts` and Vercel `api/`). Privileged operations (Cashfree webhooks, UPI UTR verification/approvals, Member plan activations, Class booking capacity transactions, Trainer Invite consumption, and authenticated AI generation) run through `firebase-admin` targeting the named `firestoreDatabaseId` from `firebase-applet-config.json`, while client reads/writes stay strictly isolated behind updated `firestore.rules`.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Frontend (FIXIA GMS — Lexend + #82cb15 / #0a0c10)"
        M[Marketing & KYC Pages] --> Auth[Auth & 14-Day Trial Onboarding]
        Auth --> Owner[Owner Console + Subscription + Member UPI Approvals]
        Auth --> Trainer[Trainer App: Clients, AI Coach, PT Splits]
        Auth --> Member[Member App: QR Pass, Classes, UPI Pay, Workouts]
        Auth --> Admin[Super Admin: Tenants, UPI Approvals, Platform Billing]
    end

    subgraph "Dual Backend Layer (Express server.ts + Vercel api/)"
        Sec[verifyFirebaseIdToken + SlidingWindowRateLimiter]
        UPI[Manual UPI Engine: QR + Deep Links + 12-Digit UTR + Webhook]
        CF[Cashfree PG Orders Adapter + HMAC-SHA256 Webhook]
        Ops[Class Booking / Trainer Invite / Member UPI / AI Handler]
        FA[firebase-admin -> Named Firestore DB]
        UPI --> FA
        CF --> FA
        Ops --> FA
        Sec --> Ops
        Sec --> UPI
        Sec --> CF
    end

    Owner --> UPI
    Owner --> CF
    Member --> Ops
    Trainer --> Sec
    Admin --> FA
```

**Tech Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Firebase Auth & Cloud Firestore, `firebase-admin`, `qrcode`, `@google/genai`, Express 4, Vercel Node Serverless (`@vercel/node`), `node:test`.

**Spec:** [2026-12-03-fixia-gms-production-saas-design.md](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/docs/superpowers/specs/2026-12-03-fixia-gms-production-saas-design.md)

## Global Constraints

- **Zero Razorpay:** Remove all Razorpay placeholders from `.env.example`, `src/types/schema.ts`, and `src/utils/securityHelpers.ts`; zero Razorpay packages, routes, or UI strings anywhere.
- **No GST on SaaS Billing:** Flat ₹4,999 one-time onboarding fee (includes 30 days) and ₹999/month renewal price; no GST calculation on SaaS checkout or SaaS invoices.
- **Named Firestore Database:** `firebase-admin` must explicitly connect to `firestoreDatabaseId` from `firebase-applet-config.json` (never `(default)`).
- **Dual Runtime Parity:** Every `/api/*` endpoint must share logic in `src/server/` and be exposed via both `server.ts` and `api/**/*.ts`.
- **No Unverified UTR Auto-Activation:** Both SaaS Manual UPI and Member Manual UPI UTR submissions enter `pending_verification` and activate only upon Super Admin / Gym Owner approval or a cryptographically verified webhook.
- **Zero Technical Jargon in User Copy:** Never render `PWA`, `Cloud Firestore`, `Firestore`, `database`, `4 Portals`, `multi-tenant`, `tenantId`, `slug`, `RBAC`, `RLS`, `Workbox`, `Airplane Mode`, `auto-seed`, `Gemini API`, or `Supabase` in user-facing UI; brand everywhere as **FIXIA GMS** (`support@fixia.in`).
- **Admin Ban vs. Billing Expiry:** Keep `status: 'active' | 'suspended'` strictly for Super Admin moderation holds; billing expiry uses `subscriptionStatus` / `trialEndsAt` / `currentPeriodEnd`. Manually banned gyms cannot self-reactivate by paying.

## Review Focus

1. **Duplicate UTR Replay Across Orders/Tenants:** Submitting an already-used 12-digit UTR for a different SaaS order or member payment must fail with `409 Conflict` and never confirm two orders.
2. **Manually Banned Gym Paying to Unban Itself:** A tenant with `status === 'suspended'` must be blocked from creating Cashfree/UPI orders and rejected on webhook/verify rather than flipping `status` back to `'active'`.
3. **Trial Expiry Spoofing on Onboarding:** Client-side tenant creation with `onboardingFeePaid: true` or `trialEndsAt > request.time + 15d` must be rejected by `firestore.rules`.
4. **Open Trainer Join Regression:** Calling onboarding/user creation with `role: 'trainer'` without a valid active `TrainerInvite` must return `PERMISSION_DENIED` / `403`.
5. **Concurrent Class Overbooking & Double Booking:** Booking the last seat in a class or double-booking the same member for the same class must reject cleanly inside an atomic transaction without exceeding `capacity`.

---

### Task 1: Repo Hygiene, Dependencies & Razorpay Removal

**Files:**
- Modify: [package.json](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/package.json), [.env.example](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/.env.example), [metadata.json](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/metadata.json), [index.html](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/index.html), [public/manifest.json](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/public/manifest.json), [vite.config.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/vite.config.ts)
- Modify: [src/utils/securityHelpers.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/utils/securityHelpers.ts#L139-L157)
- Create: [firestore.indexes.json](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/firestore.indexes.json)
- Test: [src/utils/securityHelpers.test.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/utils/securityHelpers.test.ts)

**Interfaces:**
- Produces in `src/utils/securityHelpers.ts`:
  - `verifyHmacSha256Hex(payload: string, expectedSignature: string, secret: string): boolean`
  - `verifyCashfreeWebhookSignature(timestamp: string, rawBody: string, signatureBase64: string, secret: string): boolean`
  - Preserves `verifyFirebaseIdToken`, `extractBearerToken`, `SlidingWindowRateLimiter`, and `readFirestoreRest*`.

- [ ] **Step 1: Write failing test in `src/utils/securityHelpers.test.ts`**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  extractBearerToken,
  SlidingWindowRateLimiter,
  verifyCashfreeWebhookSignature,
  verifyHmacSha256Hex,
} from './securityHelpers.ts';

test('verifyHmacSha256Hex validates hex HMAC signatures in constant time', () => {
  const sig = crypto.createHmac('sha256', 'sec_1').update('{"ok":true}').digest('hex');
  assert.equal(verifyHmacSha256Hex('{"ok":true}', sig, 'sec_1'), true);
  assert.equal(verifyHmacSha256Hex('{"ok":false}', sig, 'sec_1'), false);
});

test('verifyCashfreeWebhookSignature validates base64(HMAC-SHA256(timestamp + rawBody))', () => {
  const ts = '1733220000';
  const raw = '{"type":"PAYMENT_SUCCESS_WEBHOOK"}';
  const sig = crypto.createHmac('sha256', 'cf_secret').update(`${ts}${raw}`).digest('base64');
  assert.equal(verifyCashfreeWebhookSignature(ts, raw, sig, 'cf_secret'), true);
  assert.equal(verifyCashfreeWebhookSignature(ts, raw, 'bad', 'cf_secret'), false);
});

test('zero Razorpay references remain in securityHelpers or .env.example', () => {
  assert.doesNotMatch(fs.readFileSync('.env.example', 'utf8'), /razorpay/i);
  assert.doesNotMatch(fs.readFileSync('src/utils/securityHelpers.ts', 'utf8'), /razorpay/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/utils/securityHelpers.test.ts`  
Expected: FAIL (`verifyHmacSha256Hex` / `verifyCashfreeWebhookSignature` not exported and Razorpay present).

- [ ] **Step 3: Install packages and update hygiene files**

1. Install dependencies: `npm.cmd install` then `npm.cmd uninstall @supabase/supabase-js` and `npm.cmd install firebase-admin qrcode` and `npm.cmd install -D @types/qrcode`. Also untrack `dev-dist/` (`git rm -r --cached dev-dist` if tracked, verify `.gitignore` has `dev-dist` and `dist`).
2. Update `.env.example`:
```diff
 GEMINI_API_KEY=""
 APP_URL=""
-
-# Razorpay Payment Gateway (optional until online checkout & webhooks are activated)
-RAZORPAY_KEY_ID=""
-RAZORPAY_KEY_SECRET=""
-RAZORPAY_WEBHOOK_SECRET=""
+FIREBASE_SERVICE_ACCOUNT_JSON=""
+DEFAULT_UPI_VPA="fixiagms@nyes"
+DEFAULT_UPI_PAYEE_NAME="Fixia GMS"
+UPI_GATEWAY_API_KEY=""
+UPI_GATEWAY_SECRET=""
+CASHFREE_APP_ID=""
+CASHFREE_SECRET_KEY=""
+CASHFREE_ENV="sandbox"
```
3. Replace `verifyRazorpayHmacSignature` in `src/utils/securityHelpers.ts` with `verifyHmacSha256Hex` and `verifyCashfreeWebhookSignature`.
4. Update `metadata.json`, `index.html`, `public/manifest.json`, and `vite.config.ts` to rebrand to `FIXIA GMS` with `Lexend` + `DM Sans` + `IBM Plex Mono` fonts and zero Supabase/PWA jargon.
5. Create `firestore.indexes.json` for composite queries (`saasPayments` by `tenantId + createdAt`, `workouts` by `memberId + isActive`, `classes` by `dateIso + startTime`).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test src/utils/securityHelpers.test.ts`  
Expected: PASS (all assertions green).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json .env.example .gitignore metadata.json index.html public/manifest.json vite.config.ts firestore.indexes.json src/utils/securityHelpers.ts src/utils/securityHelpers.test.ts
git commit -m "chore: remove Razorpay/Supabase leftovers, add firebase-admin/qrcode, and rebrand FIXIA GMS"
```

---

### Task 2: Canonical Schema, Flat ₹4,999 + ₹999 Pricing & Billing Math

**Files:**
- Modify: [src/types/schema.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/types/schema.ts)
- Modify: [src/utils/tenant.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/utils/tenant.ts)
- Test: [src/utils/tenant.test.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/utils/tenant.test.ts)

**Interfaces:**
- Produces in `src/types/schema.ts`:
  - `SaasPlan = 'all_in_one' | 'starter' | 'pro'` (default `'all_in_one'`)
  - `SubscriptionStatus = 'trialing' | 'active' | 'expired'`
  - `PaymentStatus = 'paid' | 'pending' | 'pending_verification' | 'failed' | 'rejected'`
  - `PaymentMethod` without `'Razorpay'` (`'UPI' | 'Cash' | 'Card' | 'upi' | 'card' | 'cash' | 'bank_transfer'`)
  - `SAAS_FLAT_PRICING_INR = { onboardingFeeInr: 4999, monthlyFeeInr: 999, trialDays: 14 }`
  - Extended `Tenant` (`subscriptionStatus`, `onboardingFeePaid`, `onboardingFeeInr`, `monthlyRateInr`, `trialEndsAt`, `currentPeriodEnd`, `lastPaymentAt`, `gymUpiVpa`, `gymPayeeName`)
  - Extended `PtSession` (`sessionFee?: number`, `trainerSplitPct?: number`)
  - New interfaces: `SaasPayment`, `PlatformBillingConfig`, `GymClass`, `ClassBooking`
- Produces in `src/utils/tenant.ts`:
  - `computeSubscriptionCheckoutAmount(tenant: Pick<Tenant, 'onboardingFeePaid' | 'onboardingFeeInr' | 'monthlyRateInr'>): { amountInr: number; paymentType: 'onboarding_and_month_1' | 'monthly_renewal' }`
  - `isTenantBillingExpired(tenant: Partial<Tenant> | null | undefined, now?: Date): boolean`
  - `isTenantAccessBlocked(tenant: Partial<Tenant> | null | undefined, now?: Date): { blocked: boolean; reason: 'admin_suspended' | 'trial_expired' | 'subscription_expired' | null }`
  - `calculateSubscriptionPeriodEnd(existingEnd: unknown, daysToAdd?: number, now?: Date): Date`
  - `calculatePtSplitAmounts(sessionFee: number, trainerSplitPct?: number): { trainerShare: number; gymShare: number }`

- [ ] **Step 1: Write failing tests in `src/utils/tenant.test.ts`**

Add tests asserting:
- `computeSubscriptionCheckoutAmount` returns `{ amountInr: 4999, paymentType: 'onboarding_and_month_1' }` when `onboardingFeePaid === false` and `{ amountInr: 999, paymentType: 'monthly_renewal' }` when `onboardingFeePaid === true` (zero GST added).
- `isTenantAccessBlocked` separates `status === 'suspended'` (`reason: 'admin_suspended'`) from expired trial (`reason: 'trial_expired'`) and expired paid period (`reason: 'subscription_expired'`), while grandfathering legacy tenants lacking billing fields.
- `calculateSubscriptionPeriodEnd` stacks +30 days onto `max(now, existingEnd)` so early renewals never lose days.
- `calculatePtSplitAmounts(1000, 60)` returns `{ trainerShare: 600, gymShare: 400 }`.
- `src/types/schema.ts` contains zero `'Razorpay'` references.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/utils/tenant.test.ts`  
Expected: FAIL (`computeSubscriptionCheckoutAmount` and `isTenantAccessBlocked` undefined).

- [ ] **Step 3: Update `src/types/schema.ts` and `src/utils/tenant.ts`**

- Update `src/types/schema.ts` with the flat ₹4,999 + ₹999 schema, removing `'Razorpay'`, adding `SaasPayment`, `PlatformBillingConfig`, `GymClass`, `ClassBooking`, and extending `Tenant` & `PtSession`.
- Update `src/utils/tenant.ts`: implement the exported billing/trial/access/PT-split functions; update `calculatePlatformMetrics` to count active onboarding/monthly MRR using ₹999 default; ensure `canAddActiveMember` and `canCreateAiWorkoutPlan` block only when `isTenantAccessBlocked(tenant).blocked` is true (all features unlocked on the unified ₹999 plan).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test src/utils/tenant.test.ts src/utils/billing.test.ts src/utils/gymOperations.test.ts src/utils/aiCoach.test.ts`  
Expected: PASS across all 4 test files.

- [ ] **Step 5: Commit**

```bash
git add src/types/schema.ts src/utils/tenant.ts src/utils/tenant.test.ts
git commit -m "feat: add flat ₹4,999 + ₹999 SaaS billing schema, class/PT types, and quota helpers"
```

---

### Task 3: Firestore Blueprint, Security Rules & Rules Tests

**Files:**
- Modify: [firebase-blueprint.json](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/firebase-blueprint.json)
- Modify: [firestore.rules](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/firestore.rules)
- Modify: [firestore.rules.test.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/firestore.rules.test.ts)

**Interfaces:**
- Synchronizes every collection in `firebase-blueprint.json` with `firestore.rules`:
  - `/users/{uid}`, `/tenants/{tenantId}`, `/tenantSlugs/{slug}`
  - `/saasPayments/{paymentId}`, `/platformConfig/{docId}`, `/onboardingInquiries/{inquiryId}`
  - `/tenants/{tenantId}/plans|members|memberLookups|payments|attendance|leads|workouts|trainerInvites|ptSessions|workoutLogs|classes|classBookings`

- [ ] **Step 1: Add failing assertions to `firestore.rules.test.ts`**

Add tests pinning Review Focus items #3 & #4 and new collections:
- Every collection in `firebase-blueprint.json` has a matching `match` block in `firestore.rules`.
- `firestore.rules` removes open client-side `incoming().role == 'trainer'` creation on `/users/{uid}`.
- `firestore.rules` rejects client-created tenants where `onboardingFeePaid != false`, `subscriptionStatus != 'trialing'`, or `trialEndsAt > request.time + duration.value(15, 'd')`.
- `firestore.rules` protects `/saasPayments`, `/platformConfig`, `/onboardingInquiries`, `trainerInvites`, `ptSessions`, `workoutLogs`, `classes`, and `classBookings`, and allows `pending_verification` / `rejected` payment updates while keeping `paid` terminal.

- [ ] **Step 2: Run `firestore.rules.test.ts` to verify it fails**

Run: `node --experimental-strip-types --test firestore.rules.test.ts`  
Expected: FAIL on missing match blocks and open trainer creation.

- [ ] **Step 3: Update `firebase-blueprint.json` and `firestore.rules`**

- Update `firebase-blueprint.json` entity definitions and collection paths.
- Update `firestore.rules`:
  - Keep all 12 Dirty Dozen invariants.
  - Tighten `/users/{uid}` create so only `super_admin` (bootstrap email), `owner` (creating own tenant), or `member` (joining active tenant) can self-create client-side; trainers join exclusively via `POST /api/onboarding/join-trainer` (`firebase-admin`).
  - Tighten `/tenants/{tenantId}` create to enforce `onboardingFeePaid == false`, `subscriptionStatus == 'trialing'`, `status == 'active'`, `trialEndsAt is timestamp`, and `trialEndsAt <= request.time + duration.value(15, 'd')`; allow owner settings updates to include `gymUpiVpa` and `gymPayeeName` while locking `saasPlan`, `subscriptionStatus`, `status`, `onboardingFeePaid`, `trialEndsAt`, `currentPeriodEnd`, `onboardingFeeInr`, `monthlyRateInr`.
  - Add rules for `saasPayments` (owner read own tenant, super_admin read, writes Admin SDK only), `platformConfig` (signed-in get `billing`, super_admin write), `onboardingInquiries` (super_admin read/update), `trainerInvites` (owner CRUD), `ptSessions` (staff create/read/update, member read own), `workoutLogs` (member read/write own, staff read), `classes` (staff CRUD, member read), `classBookings` (member read own, staff read, writes Admin SDK only).

- [ ] **Step 4: Run `firestore.rules.test.ts` to verify it passes**

Run: `node --experimental-strip-types --test firestore.rules.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add firebase-blueprint.json firestore.rules firestore.rules.test.ts
git commit -m "security: harden trainer invites, trial onboarding bounds, and add SaaS/class rules"
```

---

### Task 4: Server Core — Firebase Admin, Authenticated AI Coach & Payment Adapters

**Files:**
- Create: [src/server/firebaseAdmin.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/firebaseAdmin.ts)
- Create: [src/server/payments/upiGateway.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/payments/upiGateway.ts)
- Create: [src/server/payments/cashfreeGateway.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/payments/cashfreeGateway.ts)
- Create: [src/server/payments/activateSubscription.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/payments/activateSubscription.ts)
- Create: [src/server/aiHandler.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/aiHandler.ts)
- Modify: [server.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/server.ts) and [api/ai/generate-plan.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/api/ai/generate-plan.ts)
- Test: [src/server/payments/gateways.test.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/payments/gateways.test.ts)

**Interfaces:**
- `getAdminDb(): Firestore` (explicitly bound to `firebaseConfig.firestoreDatabaseId`)
- `authenticateRequest(authHeader: string | string[] | undefined): Promise<{ uid: string; email: string; emailVerified: boolean; role: UserRole; tenantId: string | null }>`
- `generateUpiPayload(params)`, `generateUpiQrCode(upiString)`, `verifyUtrFormat(utr)`, `verifyUpiWebhookSignature(rawBody, signature, secret)`
- `createCashfreeOrder(params)`, `fetchCashfreeOrder(orderId)`
- `activateTenantSubscription(params: { db: Firestore; orderId: string; gatewayPaymentRef: string; verifiedBy: string }): Promise<{ alreadyPaid: boolean; tenantId: string }>`

- [ ] **Step 1: Write failing tests in `src/server/payments/gateways.test.ts`**

Test:
- `generateUpiPayload` creates valid NPCI `upi://pay?...&cu=INR` and `gpay/phonepe/paytm/bhim` intents with `am=4999` or `am=999`.
- `verifyUtrFormat` accepts exact 12-digit numeric strings and rejects 11-digit, 13-digit, or alphanumeric strings.
- `verifyUpiWebhookSignature` matches `Escape`'s hex HMAC-SHA256 contract (`x-gateway-signature`).
- `activateTenantSubscription` (using an in-memory mock Firestore store/transaction) is idempotent on already-paid orders, sets `onboardingFeePaid: true` on `onboarding_and_month_1`, stacks +30 days, and **throws / refuses** if `tenant.status === 'suspended'` (Review Focus #2).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/server/payments/gateways.test.ts`  
Expected: FAIL (modules not created yet).

- [ ] **Step 3: Implement `firebaseAdmin.ts`, `upiGateway.ts`, `cashfreeGateway.ts`, `activateSubscription.ts`, and `aiHandler.ts`**

- Implement `firebaseAdmin.ts` parsing `FIREBASE_SERVICE_ACCOUNT_JSON` (or ADC) and calling `getFirestore(app, firebaseConfig.firestoreDatabaseId)`.
- Port `upiGateway.ts` from `sumit07122/Escape`, removing any Razorpay naming and using `qrcode.toDataURL`.
- Implement `cashfreeGateway.ts` calling Cashfree PG `/pg/orders` (`x-api-version: 2023-08-01`).
- Implement `activateSubscription.ts` with idempotent Firestore transaction and explicit rejection when `tenant.status === 'suspended'`.
- Implement `aiHandler.ts` authenticating via `verifyFirebaseIdToken`, checking role (`owner | trainer | super_admin`) & `!isTenantAccessBlocked(tenant).blocked`, rate-limiting per `uid`, and calling `@google/genai`; wire both `server.ts` and `api/ai/generate-plan.ts` to use `aiHandler.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test src/server/payments/gateways.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/ server.ts api/ai/generate-plan.ts
git commit -m "feat: add Firebase Admin, Manual UPI & Cashfree adapters, and auth-gated AI handler"
```

---

### Task 5: SaaS Billing, Manual UPI, Cashfree & Contact API Endpoints (Express + Vercel)

**Files:**
- Create: [src/server/routes/billingRoutes.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/routes/billingRoutes.ts)
- Create: Vercel endpoints under `api/billing/` (`upi/create-order.ts`, `upi/verify-utr.ts`, `status.ts`, `cashfree/create-order.ts`, `cashfree/verify.ts`), `api/webhooks/` (`upi.ts`, `cashfree.ts`), `api/admin/billing/review-utr.ts`, `api/public/contact.ts`
- Modify: [server.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/server.ts)
- Test: [src/server/routes/billingRoutes.test.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/routes/billingRoutes.test.ts)

**Interfaces:**
- Produces pure controller functions in `src/server/routes/billingRoutes.ts`:
  - `handleCreateUpiOrder`, `handleVerifyUpiUtr`, `handleUpiWebhook`, `handleBillingStatus`, `handleCreateCashfreeOrder`, `handleCashfreeVerify`, `handleCashfreeWebhook`, `handleSuperAdminReviewUtr`, `handlePublicContactSubmit`

- [ ] **Step 1: Write failing tests in `src/server/routes/billingRoutes.test.ts`**

Test:
- Duplicate 12-digit UTR submitted across two different `saasPayments` orders returns `409 Conflict` (Review Focus #1).
- Creating a SaaS order for a manually banned gym (`status === 'suspended'`) returns `403 Forbidden` (Review Focus #2), whereas a billing-expired gym (`status === 'active'`, `trialEndsAt < now`) is **allowed** to pay and reactivate.
- Server ignores any client-passed amount and strictly computes `4999` (if `!onboardingFeePaid`) or `999` (if `onboardingFeePaid`), with 0 GST.
- `handleCashfreeWebhook` rejects invalid HMAC signature (`401`) and amount mismatch (`400`), and calls `activateTenantSubscription` on valid `PAID`.
- `handleVerifyUpiUtr` transitions status to `'pending_verification'` (never `'paid'`), and `handleSuperAdminReviewUtr` approves/rejects only for `super_admin`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/server/routes/billingRoutes.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement `billingRoutes.ts` and mount in `server.ts` & `api/`**

- Note: In `server.ts`, capture `rawBody` on `/api/webhooks/*` (`express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } })`) so HMAC verification uses the exact raw bytes!
- Mount all 9 endpoints cleanly in `server.ts` and thin Vercel wrappers in `api/`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test src/server/routes/billingRoutes.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/routes/billingRoutes.ts server.ts api/
git commit -m "feat: implement SaaS Manual UPI, Cashfree PG, webhook, and admin approval endpoints"
```

---

### Task 6: Member UPI Self-Checkout, Class Bookings & Trainer Invite Endpoints

**Files:**
- Create: [src/server/routes/operationsRoutes.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/routes/operationsRoutes.ts)
- Create Vercel wrappers: `api/member-payments/upi/create-order.ts`, `api/member-payments/upi/verify-utr.ts`, `api/owner/member-payments/review.ts`, `api/classes/book.ts`, `api/classes/cancel.ts`, `api/onboarding/join-trainer.ts`
- Modify: [server.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/server.ts)
- Test: [src/server/routes/operationsRoutes.test.ts](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/server/routes/operationsRoutes.test.ts)

**Interfaces:**
- `handleMemberUpiCreateOrder`, `handleMemberUpiVerifyUtr`, `handleOwnerReviewMemberPayment`
- `handleBookClass`, `handleCancelClassBooking`
- `handleJoinTrainerWithInvite`

- [ ] **Step 1: Write failing tests in `src/server/routes/operationsRoutes.test.ts`**

Test:
- Member UPI verify-utr validates 12-digit UTR, blocks duplicate UTR replay within the tenant (`409`), and creates a `pending_verification` payment without extending `expiryDate` until Owner approves.
- Owner approving a member UPI payment atomically sets payment `status: 'paid'` and extends member `expiryDate` via `calculateRenewalExpiryDate`.
- `handleBookClass` rejects when `bookedCount >= capacity` (`409`) or when member already holds an active booking for that `classId` (`409`) (Review Focus #5).
- `handleJoinTrainerWithInvite` rejects invalid/inactive/wrong-email `TrainerInvite` (`403`) and atomically consumes a valid invite + creates `/users/{uid}` with `role: 'trainer'` (Review Focus #4).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/server/routes/operationsRoutes.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement `operationsRoutes.ts` and mount in `server.ts` & `api/`**

- Wire all 6 handlers in `server.ts` and thin Vercel wrappers under `api/`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test src/server/routes/operationsRoutes.test.ts`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/routes/operationsRoutes.ts server.ts api/
git commit -m "feat: add Member UPI checkout, atomic Class Bookings, and Trainer Invite endpoints"
```

---

### Task 7: Gympify-Style Redesign — Visual Tokens, Hero Asset, Marketing & Legal Pages, Copy Purge

**Files:**
- Modify: [src/index.css](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/index.css)
- Create: custom Gympify-style multi-device hero/product showcase asset in `src/assets/images/` via `generate_image`
- Modify: [src/components/marketing/MarketingLayout.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/marketing/MarketingLayout.tsx), [src/pages/marketing/HomePage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/HomePage.tsx), [src/pages/marketing/FeaturesPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/FeaturesPage.tsx), [src/pages/marketing/PortalsPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/PortalsPage.tsx), [src/pages/marketing/PricingPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/PricingPage.tsx), [src/pages/marketing/FaqPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/FaqPage.tsx), [src/pages/marketing/ContactPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/ContactPage.tsx)
- Create: [src/pages/marketing/LegalPages.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/marketing/LegalPages.tsx) (`/terms`, `/privacy`, `/refund-policy`)
- Modify: [src/App.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/App.tsx), [src/components/EmptyStateCard.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/EmptyStateCard.tsx), [src/components/PWAInstallButton.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/PWAInstallButton.tsx), [src/components/ErrorBoundary.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/ErrorBoundary.tsx), [src/components/auth/AuthCard.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/auth/AuthCard.tsx)

**Interfaces:**
- Routes added in `src/App.tsx`: `/for-gyms` (with `/portals` redirect), `/terms`, `/privacy`, `/refund-policy`.
- `ContactPage` POSTs to `/api/public/contact` and shows confirmation + WhatsApp demo shortcut.

- [ ] **Step 1: Generate Gympify-style Hero & Product Showcase imagery**

Use `generate_image` to create a crisp obsidian-and-lime (`#0a0c10` & `#82cb15`) multi-device software showcase image (`src/assets/images/hero_fixia_gms_showcase.png`) depicting a sleek desktop gym owner dashboard alongside a smartphone showing a member QR pass and UPI payment confirmation, matching the style of `gympify.com`.

- [ ] **Step 2: Update `src/index.css` and shared UI components**

- Set `--font-display: "Lexend"`, `--font-sans: "DM Sans"`, `--font-mono: "IBM Plex Mono"`, and electric lime (`#82cb15`) + `#0a0c10` / `#12151c` surface utilities.
- Purge all tech jargon from `EmptyStateCard.tsx`, `PWAInstallButton.tsx`, `ErrorBoundary.tsx`, and `AuthCard.tsx` (`FIXIA GMS`, plain gym-owner copy).

- [ ] **Step 3: Redesign Marketing & Legal pages in Gympify style**

- Redesign `MarketingLayout.tsx`, `HomePage.tsx`, `FeaturesPage.tsx`, `PortalsPage.tsx` ("For Gyms"), `PricingPage.tsx` (single flat plan: **₹4,999 one-time onboarding + ₹999/month, no GST, 14-day free trial**), `FaqPage.tsx`, `ContactPage.tsx` (wired to `/api/public/contact`), and `LegalPages.tsx` (`/terms`, `/privacy`, `/refund-policy` with `Fixia GMS (Gym Management System)` & `support@fixia.in`).
- Add a verification check ensuring zero occurrences of `Gympify`, `PWA`, `Firestore`, `4 Portals`, `tenantId`, `RBAC`, or `Razorpay` in `src/pages/marketing/` & shared components.

- [ ] **Step 4: Run typecheck & jargon scan**

Run: `npx tsc --noEmit`  
Expected: 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/index.css src/assets/ src/components/ src/pages/marketing/ src/App.tsx
git commit -m "feat: redesign FIXIA GMS marketing site, hero showcase, legal pages, and purge tech jargon"
```

---

### Task 8: Auth, 14-Day Trial & Invite Onboarding, and Self-Serve Lockout

**Files:**
- Modify: [src/context/AuthContext.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/context/AuthContext.tsx)
- Modify: [src/pages/onboarding/OnboardingPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/onboarding/OnboardingPage.tsx)
- Create: [src/components/billing/SaasCheckoutModal.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/billing/SaasCheckoutModal.tsx)
- Modify: [src/components/SuspendedScreen.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/SuspendedScreen.tsx)
- Modify: [src/App.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/App.tsx)

**Interfaces:**
- `SaasCheckoutModal` props: `{ open: boolean; tenant: Tenant; onClose: () => void; onSuccess: () => void }`
  - Tabs: **Pay via UPI (Zero Fee)** (calls `/api/billing/upi/create-order`, renders QR + GPay/PhonePe/Paytm buttons + 10-min countdown + 12-digit UTR input -> `/api/billing/upi/verify-utr` + polls `/api/billing/status`) and **Pay via Cashfree (Cards / UPI)** (calls `/api/billing/cashfree/create-order`, redirects & verifies on return).

- [ ] **Step 1: Build `SaasCheckoutModal.tsx`**

Implement dual Manual UPI QR+UTR + Cashfree PG checkout modal displaying exact ₹4,999 (first activation) or ₹999 (monthly renewal) with zero GST.

- [ ] **Step 2: Update `AuthContext.tsx`, `OnboardingPage.tsx`, `SuspendedScreen.tsx`, and `App.tsx`**

- `registerNewGym`: sets `saasPlan: 'all_in_one'`, `subscriptionStatus: 'trialing'`, `onboardingFeePaid: false`, `onboardingFeeInr: 4999`, `monthlyRateInr: 999`, `trialEndsAt: Timestamp.fromMillis(Date.now() + 14 * 86400 * 1000)`, `status: 'active'`.
- `joinExistingGym` for `trainer`: requires `inviteCode` in `OnboardingPage.tsx` and calls authenticated `POST /api/onboarding/join-trainer`.
- Update `App.tsx` & `SuspendedScreen.tsx` using `isTenantAccessBlocked(tenant)`: if `reason === 'trial_expired' | 'subscription_expired'` and `realRole === 'owner'`, render self-serve **Activate (₹4,999)** / **Renew (₹999/mo)** button opening `SaasCheckoutModal`; if `reason === 'admin_suspended'`, display support hold without payment button.
- Purge all jargon (`isolated Firestore tenant`, `slug or tenant ID`, `auto-seed`, `FIXIA GymOS`).

- [ ] **Step 3: Run typecheck & tests**

Run: `npx tsc --noEmit`  
Expected: 0 TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add src/context/AuthContext.tsx src/pages/onboarding/OnboardingPage.tsx src/components/billing/SaasCheckoutModal.tsx src/components/SuspendedScreen.tsx src/App.tsx
git commit -m "feat: add 14-day trial onboarding, invite-gated trainer join, and self-serve SaaS checkout"
```

---

### Task 9: Owner Console Redesign, Subscription Hub, CSV Import, Member UPI Approvals & Classes

**Files:**
- Modify: [src/layouts/DesktopShell.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/layouts/DesktopShell.tsx), [src/pages/owner/OwnerLayout.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/OwnerLayout.tsx)
- Create: [src/pages/owner/SubscriptionPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/SubscriptionPage.tsx), [src/pages/owner/ClassesPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/ClassesPage.tsx), [src/components/owner/CsvImportModal.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/components/owner/CsvImportModal.tsx)
- Modify: [src/pages/owner/DashboardPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/DashboardPage.tsx), [src/pages/owner/MembersPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/MembersPage.tsx), [src/pages/owner/PlansPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/PlansPage.tsx), [src/pages/owner/AttendancePage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/AttendancePage.tsx), [src/pages/owner/PaymentsPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/PaymentsPage.tsx), [src/pages/owner/LeadsPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/LeadsPage.tsx), [src/pages/owner/SettingsPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/owner/SettingsPage.tsx), [src/App.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/App.tsx)

**Interfaces:**
- Owner nav items: `Dashboard`, `Members`, `Classes`, `Plans`, `Attendance`, `Payments`, `Leads`, `Subscription`, `Settings`.
- `OwnerLayout` subscribes to `saasPayments`, `classes`, `trainerInvites`, and exposes `saveClass`, `cancelClass`, `createTrainerInvite`, `revokeTrainerInvite`, `importMembersCsv`, and `reviewMemberUpiPayment`.

- [ ] **Step 1: Update `DesktopShell.tsx` & `OwnerLayout.tsx` with Gympify dark/lime styling and new streams**

- Add trial countdown banner if `subscriptionStatus === 'trialing'` linking to `/owner/subscription`.
- Wire `buildPaymentTaxSnapshot` into `addMember`, `renewMember`, and `recordManualPayment`.

- [ ] **Step 2: Build `SubscriptionPage.tsx`, `ClassesPage.tsx`, and `CsvImportModal.tsx`**

- `SubscriptionPage.tsx`: Shows flat ₹4,999 onboarding status + ₹999/month renewal date, triggers `SaasCheckoutModal`, handles Cashfree `?order_id=` return verification (`/api/billing/cashfree/verify`), and lists `saasPayments` with printable FIXIA GMS receipt.
- `ClassesPage.tsx`: Create/cancel classes (`title`, `category`, `instructorName`, `dateIso`, `startTime`, `durationMin`, `capacity`) and inspect booked members.
- `CsvImportModal.tsx`: Uses `parseMembersCsv` & `SAMPLE_MEMBERS_CSV` from `src/utils/csvImport.ts` to preview valid/invalid rows and batch-create members in `/owner/members`.

- [ ] **Step 3: Update `PaymentsPage.tsx` & `SettingsPage.tsx` & remaining Owner pages**

- `PaymentsPage.tsx`: Add **Pending Member UPI Approvals** queue showing member-submitted UTRs with **Approve & Activate** / **Reject** calling `/api/owner/member-payments/review`.
- `SettingsPage.tsx`: Add **Gym Online UPI Collection** (`gymUpiVpa`, `gymPayeeName`) and **Trainer Invite Codes** generator/list (`trainerInvites`).
- Restyle `DashboardPage`, `MembersPage`, `PlansPage`, `AttendancePage`, `LeadsPage` in the clean `#82cb15` / `#0a0c10` FIXIA GMS theme with zero jargon.

- [ ] **Step 4: Run typecheck**

Run: `npx tsc --noEmit`  
Expected: 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/layouts/DesktopShell.tsx src/pages/owner/ src/components/owner/ src/App.tsx
git commit -m "feat: redesign Owner Console with Subscription hub, CSV import, Classes, and Member UPI approvals"
```

---

### Task 10: Trainer & Member App Redesign (PT Splits, Class Bookings, Member UPI Checkout & Synced WorkoutLogs)

**Files:**
- Modify: [src/layouts/MobileShell.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/layouts/MobileShell.tsx)
- Modify: [src/pages/trainer/TrainerLayout.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/trainer/TrainerLayout.tsx), [src/pages/trainer/ClientsPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/trainer/ClientsPage.tsx), [src/pages/trainer/AICoachPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/trainer/AICoachPage.tsx), [src/pages/trainer/TrainerPages.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/trainer/TrainerPages.tsx)
- Modify: [src/pages/member/MemberLayout.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/member/MemberLayout.tsx), [src/pages/member/MemberPages.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/member/MemberPages.tsx), [src/pages/member/WorkoutsPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/member/WorkoutsPage.tsx)
- Create: [src/pages/member/MemberClassesPage.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/member/MemberClassesPage.tsx)
- Modify: [src/App.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/App.tsx)

**Interfaces:**
- Member tabs (`MobileShell`): `Pass` (`/member/pass`), `Classes` (`/member/classes`), `Workouts` (`/member/workouts`), `Profile` (`/member/profile`), with **"View Plans & Pay"** on `Pass` linking to `/member/plans`.
- `AICoachPage` sends `Authorization: Bearer <await firebaseUser.getIdToken()>` to `/api/ai/generate-plan`.

- [ ] **Step 1: Update `TrainerLayout.tsx`, `AICoachPage.tsx`, `ClientsPage.tsx`, and `TrainerPages.tsx`**

- Pass Firebase Auth ID token in `AICoachPage.tsx` `fetch('/api/ai/generate-plan')`.
- Implement real Firestore `ptSessions` CRUD in `TrainerLayout.tsx` & `TrainerPages.tsx` (`Sessions` tab): schedule PT session (`memberId`, `sessionDate`, `startTime`, `durationMin`, `focus`, `sessionFee`, `trainerSplitPct`), mark `Completed` / `Cancelled`, and display Today's Sessions + Trainer Earnings (`calculatePtSplitAmounts`).

- [ ] **Step 2: Update `MemberLayout.tsx`, `MemberPages.tsx`, `WorkoutsPage.tsx`, and create `MemberClassesPage.tsx`**

- `MemberPages.tsx`:
  - `MemberPassPage`: Add **"View Plans & Renew"** CTA linking to `/member/plans`; remove "Offline local cache..." technical phrasing in favor of *"Your entry pass stays available even with weak gym Wi-Fi"*.
  - `MemberPlansPage`: When `tenant.gymUpiVpa` is set, add **"Pay via UPI"** modal per plan (calls `/api/member-payments/upi/create-order`, shows QR + app links + 12-digit UTR submission -> `/api/member-payments/upi/verify-utr`, displays `Pending Owner Verification` badge).
- `MemberClassesPage.tsx`: Lists upcoming `classes` with remaining spots and 1-tap **Book Spot** (`/api/classes/book`) / **Cancel Booking** (`/api/classes/cancel`).
- `WorkoutsPage.tsx`: Persist checked exercises to `/tenants/{tenantId}/workoutLogs` (`WorkoutLog`) alongside localStorage fallback.

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`  
Expected: 0 TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add src/layouts/MobileShell.tsx src/pages/trainer/ src/pages/member/ src/App.tsx
git commit -m "feat: add Trainer PT Splits, Member UPI Checkout, Class Bookings, and synced WorkoutLogs"
```

---

### Task 11: Super Admin Billing Approvals, Inquiries, Unified Settings & Full Verification

**Files:**
- Modify: [src/pages/super-admin/SuperAdminLayout.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/super-admin/SuperAdminLayout.tsx), [src/pages/super-admin/SuperAdminOverview.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/super-admin/SuperAdminOverview.tsx), [src/pages/super-admin/SuperAdminTenants.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/super-admin/SuperAdminTenants.tsx), [src/pages/super-admin/SuperAdminSettings.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/super-admin/SuperAdminSettings.tsx)
- Create: [src/pages/super-admin/SuperAdminBilling.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/pages/super-admin/SuperAdminBilling.tsx)
- Modify: [src/App.tsx](file:///c:/Users/hp/OneDrive/Desktop/antigravity%20workspace/fixia%20gym/src/App.tsx)

**Interfaces:**
- Super Admin nav: `Overview`, `Tenants`, `Billing & Approvals`, `Platform Settings`.

- [ ] **Step 1: Build `SuperAdminBilling.tsx` and update `SuperAdminLayout.tsx`**

- Subscribe to `saasPayments`, `onboardingInquiries`, and `platformConfig/billing`.
- Render **Pending UPI Approvals Queue** (`Approve & Activate` / `Reject` via `POST /api/admin/billing/review-utr`), full **SaaS Revenue Ledger**, and **Onboarding Demo Inquiries** table (`mark contacted / onboarded`).

- [ ] **Step 2: Update `SuperAdminOverview.tsx`, `SuperAdminTenants.tsx`, and `SuperAdminSettings.tsx`**

- `SuperAdminOverview.tsx`: Show Active Subscriptions, Trialing Gyms, Monthly Recurring Revenue (`₹999/mo`), and Pending UPI Verifications count.
- `SuperAdminTenants.tsx`: Show `Onboarding Paid` badge (`₹4,999 Paid` vs `Trial`), `Trial / Renewal Date`, and `Suspend (Admin Hold)` vs `Activate` toggle.
- `SuperAdminSettings.tsx`: Replace stale `₹2,999 / ₹6,999` text with canonical **₹4,999 Onboarding + ₹999/month (No GST)** config + editable Platform UPI VPA, Payee Name, Cashfree/Manual UPI toggles, and KYC business address/phone saved to `/platformConfig/billing`.

- [ ] **Step 3: Full Verification Suite**

Run all checks after final edit:
1. `npx tsc --noEmit` → Expected: 0 errors.
2. Run all tests: `node --experimental-strip-types --test src/utils/tenant.test.ts src/utils/billing.test.ts src/utils/gymOperations.test.ts src/utils/aiCoach.test.ts src/utils/securityHelpers.test.ts src/server/payments/gateways.test.ts src/server/routes/billingRoutes.test.ts src/server/routes/operationsRoutes.test.ts firestore.rules.test.ts` → Expected: all tests PASS.
3. `npm.cmd run build` → Expected: clean Vite production bundle with 0 errors.
4. Search workspace for `razorpay` (case-insensitive) → Expected: 0 matches outside `docs/`.

- [ ] **Step 4: Commit**

```bash
git add src/pages/super-admin/ src/App.tsx
git commit -m "feat: add Super Admin UPI approval queue, inquiries view, and unified platform billing settings"
```
