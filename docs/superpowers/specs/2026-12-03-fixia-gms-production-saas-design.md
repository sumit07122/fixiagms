# FIXIA GMS — Production SaaS & Gympify-Style Redesign Specification

**Date:** 2026-12-03  
**Repository:** `sumit07122/fixiagms`  
**Selected Approach:** Approach 2 — Full FIXIA GMS Production Suite (Gympify Redesign + Single-Tier SaaS Billing + Member Online Payments + Class Bookings)  
**Status:** Ready for Final Approval

---

## 1. Intent & Why

FIXIA GMS currently has a multi-tenant gym operations foundation (Member directory, QR pass check-in, receipts, WhatsApp reminders, Leads CRM, and AI Workout & Diet Coach) built on React 19, Vite 8, Tailwind CSS v4, Firebase Auth, Cloud Firestore, and Express/Vercel serverless endpoints. To launch commercially and onboard paying gyms immediately, we need to:

1. **Redesign the entire platform like [gympify.com](https://gympify.com/) under the `FIXIA GMS` brand** — adopting its `Lexend` + `#82cb15` / `#0a0c10` visual system, multi-device Hero UI showcase, feature showcase cards, and plain fitness-business language (zero developer jargon like `PWA`, `Firestore`, `4 Portals`, `tenantId`, or `RBAC`).
2. **Launch a simple, transparent single-plan SaaS pricing model (No GST):** **₹4,999 one-time onboarding & setup fee**, followed by **₹999/month** every month with all features unlocked.
3. **Replace Razorpay (zero Razorpay anywhere) with dual payment rails:**
   - **Manual UPI Gateway (ported from `sumit07122/Escape`):** Dynamic NPCI UPI QR + GPay/PhonePe/Paytm/BHIM deep links + 12-digit UTR format & duplicate-UTR replay protection + optional micro-gateway webhook + **Super Admin 1-click Approve/Reject queue**.
   - **Cashfree Payments Adapter:** Automated UPI, Cards, and Netbanking checkout + HMAC-SHA256 webhook verification.
4. **Ship Full Approach 2 Operations:** Complete Trainer PT Sessions & 60/40 commission splits, **Member Online Fee Payments** (members pay their gym via the gym's own UPI QR + 12-digit UTR, approved by the Gym Owner), and **Group Class & Slot Bookings** (Yoga, HIIT, CrossFit, Zumba).
5. **Harden Production Security:** Firebase Admin SDK backend verification, authenticated & rate/quota-safe AI Coach endpoint, owner-controlled Trainer invite codes (closing open trainer self-join), separate manual admin ban from billing expiry, and gateway-KYC compliance pages (`/terms`, `/privacy`, `/refund-policy`).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Complete Gympify-Style Redesign (`FIXIA GMS`):** Cohesive `Lexend` + `#82cb15` / `#0a0c10` / `#ffffff` visual design across Marketing (`/`, `/features`, `/for-gyms`, `/pricing`, `/faq`, `/contact`, `/terms`, `/privacy`, `/refund-policy`), Auth/Onboarding, Owner Console, Trainer App, Member App, and Super Admin Console.
- **Plain Gym-Owner Language Everywhere:** Purge all technical jargon (`PWA`, `Cloud Firestore`, `Firestore`, `database`, `4 Portals`, `multi-tenant`, `tenantId`, `slug`, `RBAC`, `RLS`, `Workbox`, `Airplane Mode`, `auto-seed`, `Gemini API`, `Supabase`).
- **Simple Single-Price SaaS Billing (No GST):**
  - **₹4,999 one-time onboarding fee** (paid once on gym activation; includes setup + first 30 days active).
  - **₹999/month** for every subsequent month (flat all-inclusive price, **no GST added**, no multi-tier feature locks).
  - Optional **14-day free trial** on new gym registration so owners can configure plans and test the floor before paying ₹4,999.
- **Dual SaaS Gateways (Zero Razorpay):** Manual UPI Gateway (`Escape` pattern) + Cashfree Payments adapter, powering `/owner/subscription`, self-serve renewal on `SuspendedScreen`, and Super Admin `/super-admin/billing`.
- **Member Online Fee Payments:** Gym owners can configure their own gym UPI VPA (`gymUpiVpa`, `gymPayeeName`) in Owner Settings so gym members can pay/renew plans directly inside `/member/plans` via dynamic UPI QR + 12-digit UTR (approved by the Gym Owner in `/owner/payments`).
- **Group Class & Slot Bookings:** Owners & Trainers create recurring/dated class slots with seat limits; Members browse and book/cancel spots in `/member/classes`.
- **PT Sessions & Splits:** Trainers & Owners schedule 1-on-1 PT sessions with session fees and 60/40 split tracking in `/trainer/sessions`.
- **Security Hardening:** Firebase Admin SDK server layer, auth-gated `/api/ai/generate-plan`, owner-generated Trainer Invite Codes, and updated `firestore.rules` + `firestore.rules.test.ts`.

### Non-Goals
- Biometric/ZKTeco/eSSL hardware turnstile SDK bridges (QR pass + webcam scanner handles floor check-in).
- White-label iOS App Store / Google Play binary compilation.
- Multi-branch corporate parent/child rollup accounting.
- E-commerce physical supplement inventory / shipping.

### Anti-Goals
- **No Razorpay:** Remove all Razorpay placeholders introduced in commit `e0a211c` (`.env.example` `RAZORPAY_*`, `'Razorpay'` in `src/types/schema.ts`, `verifyRazorpayHmacSignature` in `src/utils/securityHelpers.ts`) and keep zero Razorpay SDKs, keys, routes, or UI references.
- **No GST Complexity on SaaS Checkout:** Prices are flat ₹4,999 onboarding + ₹999/month with no GST calculation or tax-number gate on SaaS billing. (Existing optional gym-level receipt label/address fields remain optional for gyms that want clean member payment receipts, without pushing "18% GST" as a SaaS checkout charge.)
- **No Unverified UTR Auto-Activation:** Neither FIXIA GMS SaaS subscriptions nor Gym Member plan renewals may auto-activate on an unverified 12-digit UTR string; UTR submissions enter `pending_verification` until approved by Super Admin (for SaaS) or Gym Owner (for Member fee payments), or confirmed by a signed webhook.
- **No Fake Claims:** Marketing copy must not display fabricated gym counts or fake G2/review badges.

---

## 3. Constraints

1. **Dual Runtime Parity (Express + Vercel):** Backend logic lives in `src/server/` and is exposed identically through `server.ts` (Express) and `api/**/*.ts` (Vercel Serverless Functions).
2. **Named Firestore Database:** `firebase-applet-config.json` specifies `firestoreDatabaseId` (`ai-studio-fixiagymos-...`). `firebase-admin` must explicitly target this database ID rather than `(default)`.
3. **Immutable Privileged Tenant Fields:** Clients can never write `saasPlan`, `subscriptionStatus`, `status` (ban flag), `onboardingFeePaid`, `trialEndsAt`, or `currentPeriodEnd` directly on `/tenants/{tenantId}`. All SaaS subscription mutations go through `firebase-admin` APIs or Super Admin rules.
4. **Gateway KYC Readiness:** Public `/pricing`, `/contact`, `/terms`, `/privacy`, and `/refund-policy` routes must be live and clearly display **Fixia GMS (Gym Management System)**, the ₹4,999 onboarding + ₹999/mo pricing, `support@fixia.in`, and configurable registered address/phone fields (stored in `platformConfig/billing` / env so real address/phone can be plugged in before Cashfree live KYC submission).

---

## 4. System Architecture & Design

### 4.1 Brand, Visual System & Copy Overhaul ("FIXIA GMS")

#### Visual Tokens (`index.html` & `src/index.css`)
- **Brand:** `FIXIA GMS` across `<title>`, `public/manifest.json`, headers, footers, invoices, auth screens, and install prompts.
- **Fonts:** `Lexend` (display headings), `DM Sans` (body UI), `IBM Plex Mono` (numbers, currency, dates, invoice IDs, UTRs).
- **Palette:**
  - Primary Accent: `#82cb15` (Electric Lime) on dark surfaces; `#4d7c0f` / `#15803d` (accessible high-contrast green) on light surfaces.
  - Dark Surfaces: `#0a0c10` (canvas), `#12151c` (cards/sidebar), `#1a1f28` (elevated surfaces/borders).
  - Light Surfaces: `#f8fafc` (canvas), `#ffffff` (cards), `#e1e7ef` (borders).
  - WhatsApp Green: `#25d366`.

#### Marketing Pages Redesign (Gympify-Style)
1. **Header (`MarketingLayout.tsx`):** `FIXIA GMS` logo | `Features`, `For Gyms`, `Pricing`, `FAQ`, `Contact` | Theme toggle + `Log In` + `Start Free Trial` (`#82cb15` primary button).
2. **Hero Section (`HomePage.tsx`):**
   - Eyebrow: `Built for Indian Gyms & Fitness Studios`
   - H1: `The Modern Operating System for Your Gym & Fitness Studio`
   - Subcopy: `Stop fee leakage, speed up front-desk QR check-ins, manage class bookings, and automate WhatsApp renewals — all from one simple system.`
   - CTAs: `Start 14-Day Free Trial` + `Book a Demo` (WhatsApp / `/contact`).
   - Trust Strip: `✓ 14-Day Free Trial` · `✓ ₹4,999 One-Time Setup, ₹999/mo After` · `✓ Owner, Trainer & Member Apps`.
   - **Hero Visual:** Custom multi-device product showcase mockup (created via `generate_image` / clean composite UI cards) displaying the FIXIA GMS Desktop Owner Console alongside the Member QR Pass & UPI Payment Success screen — matching `gympify.com`'s product-showcase visual style instead of generic stock photography.
3. **3-Step Launch Section:**
   - `1. Create Your Gym Account` → `2. Set Plans, UPI & QR Desk` → `3. Go Live & Collect Fees`
4. **Alternating Feature Showcases (`HomePage.tsx` & `FeaturesPage.tsx`):**
   - Visual UI cards (no stock photos or technical buzzwords) highlighting:
     1. *QR Check-In & Expiry Guard*
     2. *Member UPI Payments & Digital Receipts*
     3. *Group Class & Batch Slot Bookings*
     4. *WhatsApp Renewal Alerts & Walk-In Leads CRM*
     5. *AI Workout & Indian Diet Coach*
     6. *Trainer PT Sessions & 60/40 Splits*
5. **For Gyms (`PortalsPage.tsx` → `/for-gyms`, keeping `/portals` redirect):**
   - Training styles grid (**Strength Gyms**, **Personal Training Studios**, **CrossFit & Functional Boxes**, **Yoga, Pilates & Zumba**, **MMA & Martial Arts**) + plain-English walkthrough of the **Owner Desk**, **Trainer App**, and **Member App**.
6. **Pricing (`PricingPage.tsx`):**
   - Single flat **FIXIA GMS All-Inclusive Plan** card (plus optional "Multi-Branch / Custom" contact link):
     - **One-Time Onboarding Fee:** `₹4,999` (setup + 1st month included)
     - **Monthly Subscription:** `₹999 / month` (every month after, flat pricing, no GST)
     - **14-Day Free Trial** before onboarding payment
     - Full checklist of all included capabilities (Unlimited or full operational access to QR Check-In, Class Bookings, Member Online UPI Payments, AI Coach, PT Splits, Leads CRM, WhatsApp Reminders, and Digital Receipts).
7. **Compliance & Support Pages:** `/faq`, `/contact` (persists to `/contactLeads`), `/terms`, `/privacy`, `/refund-policy`. Consistent email: `support@fixia.in`.

#### Jargon Removal Across All Portals
Replace developer words across `src/`:
- `PWA` / `Mobile PWA` → `Mobile App` / `Install App`
- `Cloud Firestore` / `Firestore` / `database` / `collections` → `your gym account` / `live sync` / `your records`
- `Multi-tenant` / `tenantId` / `tenant` → `gym workspace` / `gym account`
- `Slug or Tenant ID` → `Gym Code`
- `4 Portals` → `Owner, Trainer & Member Apps`
- `Auto-seed` → `Pre-loaded starter plans`
- `Airplane Mode` / `Workbox` → `Works even with weak gym Wi-Fi`
- `Gemini AI` / `Server-side Gemini API` → `FIXIA AI Coach`
- Clean `package.json` (remove unused `@supabase/supabase-js`) and `metadata.json`.

---

### 4.2 Single-Plan SaaS Billing, 14-Day Trial & Onboarding Fee (`₹4,999` + `₹999/mo`)

#### Tenant Schema Extensions (`Tenant` in `src/types/schema.ts` & `firebase-blueprint.json`)
- `saasPlan`: `'all_in_one'` (keep `'starter' | 'pro'` backward-compatible in types/rules for any existing docs, treating `'all_in_one'` as the canonical single plan with all features unlocked).
- `subscriptionStatus`: `'trialing' | 'active' | 'expired'`
- `status`: `'active' | 'suspended'` — **Reserved strictly for manual Super Admin moderation/ban holds.** Billing expiry uses `subscriptionStatus` / `trialEndsAt` / `currentPeriodEnd`, so a banned gym can never self-reactivate by paying.
- `onboardingFeePaid`: `boolean` (default `false` during 14-day trial; becomes `true` once the ₹4,999 one-time payment clears).
- `onboardingFeeInr`: `number` (default `4999`, configurable per tenant by Super Admin if needed).
- `monthlyRateInr`: `number` (default `999`, configurable per tenant by Super Admin if needed).
- `trialEndsAt`: Firestore `Timestamp` (set at onboarding to `request.time + 14 days`).
- `currentPeriodEnd`: Firestore `Timestamp | null` (set on payment activation).
- `lastPaymentAt`: Firestore `Timestamp | null`.
- `gymUpiVpa`: `string | null` (optional gym owner's own UPI ID for collecting member fees online).
- `gymPayeeName`: `string | null` (optional payee display name on member UPI QR).

#### Pricing & Checkout Rules (Exact Math — No GST)
- **During Onboarding (`OnboardingPage.tsx`):**
  - Owner creates gym workspace → starts immediately with a **14-Day Free Trial** (`subscriptionStatus: 'trialing'`, `onboardingFeePaid: false`, `trialEndsAt: now + 14 days`, `status: 'active'`).
  - `firestore.rules` validates on tenant creation: `subscriptionStatus == 'trialing'`, `status == 'active'`, `onboardingFeePaid == false`, and `trialEndsAt <= request.time + duration.value(15, 'd')` (preventing client-side trial spoofing).
- **First Payment (Activation):**
  - While `onboardingFeePaid === false`, checkout charges **₹4,999** (`paymentType: 'onboarding_and_month_1'`).
  - On verification, `onboardingFeePaid` becomes `true`, `subscriptionStatus` becomes `'active'`, and `currentPeriodEnd` is set to `max(now, trialEndsAt if still valid? -> Call: now + 30 days)` — **Our Call:** Paying ₹4,999 activates 30 full days from payment confirmation (or stacks 30 days onto remaining trial days if paid during trial). Let's stack onto `max(now, trialEndsAt)` so early payers never lose trial days!
- **Monthly Renewal Payments:**
  - Once `onboardingFeePaid === true`, every renewal checkout charges **₹999** (`paymentType: 'monthly_renewal'`).
  - On verification, `subscriptionStatus` becomes `'active'` and `currentPeriodEnd` extends by `+30 days` from `max(now, currentPeriodEnd)`.
- **Expiry & Lockout:**
  - A workspace is **billing-expired** if `status === 'active'` AND `onboardingFeePaid === false` AND `now > trialEndsAt`, OR `onboardingFeePaid === true` AND `currentPeriodEnd != null` AND `now > currentPeriodEnd` (with a **3-day grace banner** before hard lockout, or immediate lockout on expiry — **Our Call:** 0-day hard expiry cleanly synced between client guard, `firestore.rules` helper / Admin SDK endpoints, and `SuspendedScreen`, with a clear renewal countdown banner 7 days prior).
  - On billing expiry, `SuspendedScreen` shows:
    - For **Owner**: `"Your trial / monthly subscription has ended"` + **Pay ₹4,999 to Activate** (if `onboardingFeePaid === false`) or **Renew for ₹999/month** (if `onboardingFeePaid === true`) opening the SaaS Checkout Modal directly!
    - For **Admin Ban (`status === 'suspended'`)**: Shows `"Account Suspended — Contact FIXIA Support (support@fixia.in)"` with **no** self-serve payment button.
  - **Legacy Tenant Migration:** Existing tenants created before this update (lacking `onboardingFeePaid` / `subscriptionStatus`) are treated gracefully as active/grandfathered in client UI until Super Admin assigns/updates their billing state.

#### Owner Subscription Page (`/owner/subscription`)
- Displays current status (`14-Day Free Trial — X days left` or `Active — Renews on DD MMM YYYY`), clear pricing breakdown (`₹4,999 One-Time Setup` status + `₹999/month`), live gym summary (Active Members, Trainers, Classes, AI Plans), **"Activate / Renew Now"** button, and **SaaS Payment History** with printable **FIXIA GMS Payment Receipt** (clean receipt, no GST clutter).

---

### 4.3 Dual Payment Gateway Architecture (Zero Razorpay)

#### A. Manual UPI Gateway (Ported from `sumit07122/Escape`)
- **Core Module (`src/server/payments/upiGateway.ts`):**
  - Generates NPCI UPI URL (`upi://pay?pa=...&pn=...&am=...&cu=INR&tr=...&tn=...`), base64 QR code via `qrcode`, and native app intents (`gpay`, `phonepe`, `paytm`, `bhim`), plus 10-minute checkout timer.
  - Validates 12-digit numeric UTR (`^\d{12}$`).
  - Verifies optional external micro-gateway webhook HMAC-SHA256 signature using the exact `Escape` contract (`x-gateway-signature` header or `payload.signature`, `HMAC-SHA256(rawBody, UPI_GATEWAY_SECRET)` hex digest via `timingSafeEqual`).
- **SaaS Billing Endpoints (Express + Vercel):**
  - `POST /api/billing/upi/create-order` (Authenticated Owner): Computes exact server amount (`4999` if `!onboardingFeePaid`, else `999`), creates `saasPayments/{orderId}` (`gateway: 'manual_upi'`, `status: 'pending_payment'`), returns QR + deep links + 10-min expiry.
  - `POST /api/billing/upi/verify-utr` (Authenticated Owner): Validates 12-digit UTR, checks `saasPayments` & `memberPayments` UTR uniqueness to block replay attacks (`409`), and sets `status: 'pending_verification'` with `utr`, `submittedAt`, `submittedByUid`.
  - `POST /api/webhooks/upi`: Optional micro-gateway webhook (matching `Escape`'s contract: checks `x-gateway-signature`, parses `status | txStatus | data.status` in `['SUCCESS', 'COMPLETED', 'PAID']`, `order_id | client_txn_id | orderId | data.order_id`, `utr | bank_ref_num | txn_id | data.utr`, and `Math.abs(amount - expectedAmount) <= 1`) to auto-approve idempotently.
  - `GET /api/billing/status?orderId=...` (Authenticated Owner): Polls order status.

#### B. Cashfree Payments Adapter (New Razorpay Alternative)
- **Core Module (`src/server/payments/cashfreeGateway.ts`):**
  - Implements `PaymentGatewayAdapter` using Cashfree PG Orders REST API (`2023-08-01`) with `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`. (Launches with PG Orders for clean ₹4,999 onboarding + ₹999 monthly renewals; adapter design allows adding Cashfree Subscriptions UPI AutoPay later without UI changes.)
- **Endpoints:**
  - `POST /api/billing/cashfree/create-order` (Authenticated Owner): Creates server-priced order (`4999` or `999`), saves `saasPayments` record (`gateway: 'cashfree'`, `status: 'pending_payment'`), returns Cashfree `paymentSessionId` & `checkoutUrl`.
  - `POST /api/webhooks/cashfree`: Verifies `x-webhook-signature` (`HMAC-SHA256(timestamp + rawBody, CASHFREE_SECRET_KEY)`), handles `PAYMENT_SUCCESS_WEBHOOK` (`order_status === 'PAID'` & exact amount → idempotent activation) and refund webhooks (`status: 'refunded'` → optional rollback).
  - `POST /api/billing/cashfree/verify` (Authenticated Owner): Fallback server-to-server order status check on redirect back to `/owner/subscription`.

#### C. Super Admin Billing & Approval Console (`/super-admin/billing` & `/super-admin/settings`)
- **Pending UPI Approvals Queue:** Lists all `saasPayments` with `status === 'pending_verification'`, displaying Gym Name, Owner Email, Type (`₹4,999 Onboarding` vs `₹999 Renewal`), 12-digit UTR, and **Approve & Activate** / **Reject** buttons (`POST /api/admin/billing/review-utr`).
- **Platform SaaS Ledger:** All `saasPayments` across gyms with MRR + Onboarding Fee totals.
- **Platform Settings (`/super-admin/settings`):** Removes stale `₹2,999 / ₹6,999` text; lets Super Admin configure Platform UPI VPA, Payee Name, and enabled gateways (`/platformConfig/billing`).

---

### 4.4 Approach 2 Modules: Member Online Fee Payments & Group Class Bookings

#### A. Member Online Fee Payments (`/member/plans` + `/owner/payments` + `/owner/settings`)
- **Gym UPI Configuration (`/owner/settings`):** Gym Owner optionally enters their own `gymUpiVpa` (e.g., `ironforge@okicici`) and `gymPayeeName`.
- **Member Self-Checkout (`/member/plans`):**
  - If the gym has configured `gymUpiVpa`, each plan card shows a **"Pay & Renew via UPI"** button.
  - Clicking it calls `POST /api/member-payments/upi/create-order` (authenticated Member belonging to that `tenantId`), generating a dynamic UPI QR + GPay/PhonePe/Paytm deep links for `plan.price` paid directly to the **gym's VPA**.
  - Member pays on their UPI app and submits their 12-digit UTR (`POST /api/member-payments/upi/verify-utr`).
  - Validates UTR uniqueness within the tenant (and rejects replay), then creates/updates `/tenants/{tenantId}/payments/{paymentId}` with `status: 'pending_verification'`, `utr`, `planId`, `memberId`, `method: 'UPI'`.
- **Gym Owner Verification (`/owner/payments`):**
  - Payments Ledger displays a **"Pending UPI Approvals"** banner/tab for member-submitted UTRs.
  - Owner clicks **Verify & Activate Plan** (or **Reject**) → atomically marks payment `paid`, updates the member's `planId`, `planName`, `startDate`, `expiryDate`, and `status: 'active'`, and generates the receipt!

#### B. Group Class & Slot Bookings (`/owner/classes`, `/trainer/classes` or `/trainer/sessions`, `/member/classes`)
- **Data Model (`/tenants/{tenantId}/classes/{classId}` & `/tenants/{tenantId}/classBookings/{bookingId}`):**
  - `GymClass`: `tenantId`, `title` (e.g., `"Morning HIIT"`, `"Power Yoga"`), `category` (`Strength | HIIT | Yoga | CrossFit | MMA | Cardio`), `instructorName`, `instructorUid`, `dateIso` (`YYYY-MM-DD`), `startTime` (`07:00`), `durationMin` (`60`), `capacity` (`20`), `bookedCount` (`number`), `status` (`scheduled | cancelled`).
  - `ClassBooking`: `tenantId`, `classId`, `memberId`, `memberUid`, `memberName`, `status` (`booked | cancelled`), `createdAt`.
- **Workflows:**
  - **Owner & Trainer:** Create/cancel group classes and view booked member rosters.
  - **Member App (`/member/classes`):** Replaces or sits alongside Workouts/Plans in the 4-tab or 5-tab mobile nav (`Pass`, `Classes`, `Workouts`, `Plans`, `Profile` — clean 5-icon compact bar or combining `Plans` into `Pass/Membership` so bottom nav stays clean at 4 tabs: `Pass`, `Classes`, `Workouts`, `Profile` with `Plans & Pay` accessible from Pass & header! **Our Call:** Keep mobile bottom nav crisp at 4 tabs: `Pass` (with "Renew / Plans" action), `Classes`, `Workouts`, `Profile` — or 5 clean tabs if space permits; 4 tabs with "Plans & Pay" link on Pass is cleanest for 375px phones, plus direct `/member/plans` route!).
  - **Booking Atomicity:** Member books/cancels via `POST /api/classes/book` & `POST /api/classes/cancel` (Admin SDK transaction checking active membership, capacity `bookedCount < capacity`, and preventing duplicate booking per member per class!).

#### C. Trainer PT Sessions & 60/40 Commission Splits (`/trainer/sessions`)
- Replace the placeholder `EmptyStateCard` in `TrainerPages.tsx` with real `/tenants/{tenantId}/ptSessions/{sessionId}` CRUD:
  - Fields: `tenantId`, `memberId`, `memberName`, `trainerUid`, `trainerName`, `scheduledDate`, `scheduledTime`, `focus`, `sessionFee`, `trainerSplitPct` (default `60`), `status` (`scheduled | completed | cancelled`), `createdAt`.
  - **Our Call on Ledger Separation:** Marking a PT session `completed` updates `Trainer Earnings (60%)` and `Gym Share (40%)` in the Trainer Sessions view and Owner visibility without letting trainers directly create cash `payments` documents in `firestore.rules` (owners continue recording front-desk PT payments in `/owner/payments`).

---

### 4.5 Security Hardening & Backend APIs

1. **Firebase Admin SDK (`src/server/firebaseAdmin.ts`):**
   - Connects using `FIREBASE_SERVICE_ACCOUNT_JSON` (or ADC) explicitly to `firebaseConfig.firestoreDatabaseId`.
   - `requireVerifiedUser(req)` verifies Firebase ID token + `email_verified === true`.
2. **Authenticated AI Coach (`POST /api/ai/generate-plan`):**
   - Verifies Firebase ID token, confirms caller is `owner | trainer | super_admin` of an active (non-expired, non-suspended) gym, and enforces basic per-tenant rate protection before calling Gemini.
   - Aligns Gemini candidate models identically in `server.ts` and `api/ai/generate-plan.ts`.
3. **Staff / Trainer Invite Codes (Closing Open Trainer Join):**
   - Uses `TrainerInvite` from `src/types/schema.ts` (`/tenants/{tenantId}/trainerInvites/{inviteId}` with `code`, `label`, `allowedEmail`, `isActive`, `usedByUid`, `usedAt`, `createdByUid`): Owners generate & revoke 1-time invite codes in `/owner/settings`.
   - `OnboardingPage.tsx` (`Join Existing Gym` → `Trainer`) requires **Gym Code + Trainer Invite Code** and calls `POST /api/onboarding/join-trainer` (Admin SDK verifies active invite + optional `allowedEmail`, marks `isActive: false` + `usedByUid`, and creates `/users/{uid}` with `role: 'trainer'`).
   - `firestore.rules` removes open client-side `role == 'trainer'` creation on `/users/{uid}` so uninvited strangers can no longer join any gym as a trainer.
4. **Adoption of New Repo Utilities (`e0a211c`) & Hygiene:**
   - **Token Verification & Rate Limiting (`src/utils/securityHelpers.ts`):** Reuse `verifyFirebaseIdToken`, `extractBearerToken`, and `SlidingWindowRateLimiter` on backend API routes; replace `verifyRazorpayHmacSignature` with generic `verifyHmacSha256Hex` and `verifyCashfreeWebhookSignature`.
   - **CSV Member Import (`src/utils/csvImport.ts`):** Wire `parseMembersCsv` + `SAMPLE_MEMBERS_CSV` into an **Import CSV** modal on `/owner/members` so newly onboarded gyms can bulk-upload existing spreadsheets.
   - **Synced Workout Progress (`WorkoutLog` in `src/types/schema.ts`):** Persist member exercise checkmarks to `/tenants/{tenantId}/workoutLogs` (with localStorage offline fallback).
   - **Contact Inquiries (`OnboardingInquiry` in `src/types/schema.ts`):** Persist `/contact` submissions to `/onboardingInquiries` via `POST /api/public/contact` and display them in Super Admin.
   - **Rules, Blueprint & Cleanup:** Update `firebase-blueprint.json`, `firestore.rules`, `firestore.rules.test.ts`, and add `firestore.indexes.json`. Update `Payment` rules to support `pending_verification`, `rejected`, `gateway`, `gatewayOrderId`, `gatewayPaymentId`, and tax snapshot fields while keeping paid payments immutable. Remove `@supabase/supabase-js` from `package.json`, remove `dev-dist/` from git tracking, fix `metadata.json`, and update `.env.example`.

---

## 5. Calls Made (For Your Review)

1. **Onboarding Fee Timing:** Paying the **₹4,999** one-time onboarding fee activates the workspace and includes **30 days** of service (stacking onto any remaining days if paid during the 14-day free trial); subsequent renewals are **₹999/month**.
2. **Hard Billing Lockout vs. Admin Ban:** Separated `subscriptionStatus` (`trialing | active | expired`) from Super Admin `status` (`active | suspended`), so a manually banned gym cannot pay to unban itself, while an expired gym can self-renew immediately on `SuspendedScreen`.
3. **Member Self-Checkout & Class Atomicity via Server Endpoints:** Member UPI UTR submissions, Class booking capacity checks, and Trainer Invite redemption run through authenticated `firebase-admin` endpoints (`/api/...`) to keep `firestore.rules` tamper-proof.
4. **Mobile Bottom Tab Layout:** Kept Member bottom navigation at 4 clean thumb-friendly tabs (`Pass`, `Classes`, `Workouts`, `Profile`) with a prominent **"View Plans & Pay"** button directly on the `Pass` card (linking to `/member/plans`).
5. **PT Session Split Tracking:** PT Sessions track trainer 60/40 commission earnings internally without granting trainers write access to the owner's cash `payments` ledger.
6. **Cashfree PG Orders at Launch:** Cashfree uses PG Orders (`/pg/orders`) for clean ₹4,999 one-time setup + ₹999 monthly renewals (with 7-day renewal banner and 1-click checkout on `/owner/subscription` & `SuspendedScreen`), avoiding complex mandate setup for v1 while keeping the adapter ready for Subscriptions UPI AutoPay later.
7. **KYC Merchant Identity & Refund Rules:** Legal pages (`/terms`, `/privacy`, `/refund-policy`, `/contact`) display **Fixia GMS (Gym Management System)** and `support@fixia.in`, reading registered address/phone from configurable platform settings (`platformConfig/billing`). Policy sets the ₹4,999 onboarding fee as non-refundable after activation (since gyms get a 14-day free trial upfront), and supports cancellation anytime + Super Admin / Cashfree-verified refunds on duplicate/disputed ₹999 charges (`saasPayments.status = 'refunded'`).

---

## 6. What's Left to the Builder

- Exact Tailwind utility classes, responsive layouts, and custom generated Hero + feature UI visuals (`generate_image`).
- Unit tests (`node --test`) for ₹4,999 + ₹999 billing math, UPI QR/UTR replay validation, Cashfree HMAC verification, PT split math, and updated `firestore.rules.test.ts` assertions.
- Sequenced implementation task breakdown in `superpowers:writing-plans` upon approval of this specification.
