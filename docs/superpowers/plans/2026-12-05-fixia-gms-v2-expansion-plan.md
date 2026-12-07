# Fixia GMS — Master Competitive Benchmark & V2 SaaS Expansion Plan

> **Production Architecture Guardrails (Non-Negotiable):**
> 1. **Pricing Baseline (`src/types/schema.ts`):** Preserve `SAAS_FLAT_PRICING_INR` (`₹4,999` one-time setup + `₹999/month`, 14-day free trial, 0% GST), with optional Super Admin custom/multi-branch overrides.
> 2. **Vercel 12-Function Limit:** Do **not** add standalone files under `api/`. Register all new backend handlers inside `src/server/vercelRouter.ts` (routed through `api/index.ts`), preserving `api/webhooks/cashfree.ts` and `api/webhooks/upi.ts` (3 functions total).
> 3. **Node 26 ESM Imports:** All relative imports across `api/`, `src/server/`, and `src/utils/` MUST use explicit `.js` extensions.
> 4. **Enterprise Firestore Indexes:** Add required composite indexes to `firestore.indexes.json` `"indexes"` array only — keep `"fieldOverrides": []` (Enterprise Edition rejects field overrides).
> 5. **Responsive Portals:** Preserve the all-screen adaptive layouts in `src/layouts/MobileShell.tsx`, `src/pages/member/*`, and `src/pages/trainer/*`.

---

## 1. Competitive Benchmark Matrix (India + Global SaaS)

| Dimension | Gympify (India / Global) | GymOwl & OkieDokie (India) | PushPress, GymMaster, Glofox, Wodify (Global) | Fixia GMS (Live Today) | Fixia GMS V2 (Target Master Plan) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pricing Model** | Free ($0 / 50 members) → Basic ($15 / 250) → Pro ($37 / 3 locs) → Enterprise ($75 / 10 locs) | GymOwl custom (~₹18k–25k/yr); OkFit ~₹500/mo + GST + add-ons | `$89–$255+/mo` + FX fees + Stripe fees + `$97/mo` branded app add-on | Flat **₹4,999 Setup + ₹999/mo** (14-day trial, 0% GST) via Cashfree & Direct UPI QR | Keep flat **₹4,999 + ₹999/mo** single-club hero + Super Admin custom **Multi-Branch / Enterprise** overrides |
| **Gym Onboarding** | 14-day free trial + Member QR app onboarding | Phone/WhatsApp account managers + 24-hr Excel import | PushPress white-glove CSV migration + drip wizards | Self-serve Owner onboarding; `/contact` inquiries tracked manually | **Hybrid Self-Serve + Super Admin Manual Provisioning Wizard** (`OwnerClaimInvite` + `/onboarding?claim=` + Assisted CSV + 1-Click Inquiry Conversion) |
| **Anti-Proxy & Hardware Access** | Dynamic rotating QR pass + ZKTeco/eSSL turnstiles | Biometric + QR/pin desk | Native door hardware (GymMaster) / Kisi & Brivo (PushPress) | Scannable static QR pass + front-desk camera/manual check-in | **Owner Toggle: Static QR vs Auto-Rotating 60s Anti-Proxy QR** + Optional Biometric Webhook Bridge (eSSL / ZKTeco / Mantra) |
| **Billing, Tax & POS** | CGST/SGST/IGST + thermal receipts + Supplement POS + Member Club Wallet | Digital GST invoices + basic expense ledger | Automated Stripe retries + retail POS | GST-ready invoices (`taxLabel`/`taxRate`) + Direct UPI UTR + Cashfree | **CGST/SGST vs IGST split + 80mm Thermal Print + GSTR-1 CA CSV Export + Expenses/P&L + Mini POS & Member Wallet** |
| **WhatsApp & CRM** | Automated Meta WhatsApp API + Hinglish templates | Manual + paid WhatsApp packs + lead pipeline | PushPress Grow SMS/email CRM + retention triggers | Leads pipeline + 1-tap WhatsApp reminder link (`wa.me`) | **English + Hinglish Templates**, At-Risk Churn Radar (7/14-day inactive), 1-tap Bulk Reminder Queue + Optional Meta Cloud API bridge |
| **Trainer & Member Experience** | PT slot booking, body transformation tracking, community feed, wallet, referrals | PT commissions, workout/diet views | FIFO Waitlists, WOD/PR leaderboards (Wodify), self-freeze | Offline QR pass, Class booking, Workout checklist + AI Indian Diet Coach, PT 60/40 splits | **FIFO Class Waitlists + Auto-Promote, Self-Freeze Requests, Body Composition & 1RM PR Charts, Check-In Streaks & Club Leaderboard, Member PT Booking + Saved Workout Templates, Referral QR Loops** |

---

## 2. Portal-by-Portal Feature & Settings Master Blueprint

### A. Super Admin Portal — Manual Gym Onboarding & Platform Governance
1. **Manual Gym Onboarding Wizard ("Provision New Gym")** (`/super-admin/tenants` + 1-click from `/super-admin/settings` Inquiries):
   - Fields: Gym Name, Auto/Custom Gym Code (`slug`), City, Currency, Owner Full Name, Owner Email & Phone, GSTIN/Tax Rate, Gym Receiving UPI ID, Initial Billing Mode (`14-Day Trial`, `Custom Trial Days`, `Pre-Paid ₹4,999 Offline/NEFT`, or `Complimentary / Partner Rate`), and Custom Monthly Rate (`customMonthlyRateInr`).
   - **Assisted CSV Pre-Load:** Optional CSV member import during creation so the gym already has its live members & starter plans before the owner logs in.
   - **Zero-Password Claim Flow (`OwnerClaimInvite`):** Generates a single-use claim token & shareable link (`https://gms.fixia.in/onboarding?claim=TOKEN`) + 1-click WhatsApp welcome button. When the real owner signs up/in with that email (verified), `users/{uid}` is transactionally bound as `owner` of that workspace.
2. **Tenant Lifecycle & Support Controls:**
   - Trial/Cycle extension actions (`+7d Trial`, `+30d Active`, `Record Offline Cash/Bank SaaS Payment`).
   - **Read-Only Support View ("Inspect as Owner"):** Audit-logged read-only preview banner so Super Admin can troubleshoot any gym's setup without modifying credentials.
   - **Platform Audit Log (`platformAuditLogs`) & SaaS Analytics:** Immutable trail of admin actions + Trial-to-Paid conversion %, MRR growth, and expiring trials list.
3. **Super Admin Platform Settings (`/super-admin/settings`):**
   - Platform UPI VPA/Payee & Cashfree toggles + default trial duration & base pricing config.
   - Global Maintenance / Release Banner (optional top notice across portals).
   - **Global & Per-Tenant Feature Flags:** Toggle AI Coach, Classes, POS/Wallet, Biometric Bridge, Dynamic QR, and Multi-Branch per gym.

### B. Owner Portal — Full Club ERP, Retention, RBAC & Settings
1. **Member Lifecycle, Freeze & Churn Radar (`MembersPage` & `DashboardPage`):**
   - Edit member contact/notes, Delete/Archive member, **Membership Freeze / Hold** (pauses pass, blocks QR check-in, auto-shifts `expiryDate` on resume), and mid-cycle Plan Upgrade with prorated balance.
   - **At-Risk Inactive Member Radar:** Highlights active members with `0` check-ins in 7+ / 14+ days + Today's Birthdays + 1-tap WhatsApp check-in nudge & Bulk Expiring Queue.
2. **Staff & Front-Desk RBAC Sub-Accounts (`SettingsPage`):**
   - Scoped invites for `receptionist` / `manager` alongside `trainer`:
     - `receptionist`: Check-In Desk, Add/Renew Member, Leads CRM, POS Sales (blocked from SaaS Billing, Expenses P&L, Tax Settings, and Staff Invites).
     - `manager`: Club operations + Expense entry (blocked from deleting tenant or SaaS Billing).
3. **Financial ERP: Expenses, PT Packs, Wallet & GSTR-1 (`PaymentsPage`):**
   - **Expenses & Net Profit Ledger:** Track Rent, Electricity, Equipment Maintenance, Marketing, and **Trainer PT Commission Payouts** (`Settled` vs `Pending`) -> live `Collected Revenue − Expenses = Net Monthly Profit`.
   - **PT Session Packs:** Sell 10/12/20-session PT packs linked to a trainer with remaining-credit deduction.
   - **Mini Retail POS & Member Club Wallet:** Sell supplements, water, guest passes, lockers via Cash/UPI or deduct from prepaid Member Wallet.
   - **India Tax Upgrades:** Intra-state (`CGST + SGST`) vs Inter-state (`IGST`), **80mm Thermal Receipt Print** view alongside A4 invoice, and **GSTR-1 / CA CSV Export**.
4. **Expanded Owner Gym Settings (`/owner/settings`):**
   - **Branding & Club Profile:** Gym name, logo/initials, accent color (`primaryColor`), address, phone, operating hours (`05:30 – 22:30`), and **Club Notice Board** (pinned announcements to Member/Trainer portals).
   - **Access & Class Policy Rules:** Toggle **Static QR vs Anti-Proxy Dynamic QR (60s rotation)**, QR expiry grace period (`0–7 days`), max check-ins/day, class cancellation cutoff (`2h`), self-freeze monthly cap (`freezePolicyDays`), and Biometric Device Bridge token (eSSL / ZKTeco / Mantra).
   - **Billing & Multi-Language WhatsApp Templates:** English + **Hinglish** presets for Welcome, Renewal Reminder (7d/3d/Expired), Payment Receipt, Freeze Confirmation, and Missed-Workout Nudge.
   - **Trainer Split & Privacy Controls:** Default PT split `%` (`60/40`, `50/50`, etc.) and toggle whether trainers see member phone numbers.
   - **Multi-Branch Switcher (Enterprise Add-On):** Branch selector + optional cross-branch roaming pass toggle.

### C. Trainer Portal — Coaching Execution, PT Packs & Progress
1. **Body Composition & Lift PR Tracker (`ClientsPage`):**
   - Log Weight, Body Fat %, Skeletal Muscle, Waist/Chest/Arms, and Squat/Bench/Deadlift/5K 1RM PRs with timeline delta cards.
2. **Member PT Slot Availability & Pack Deduction (`TrainerPages`):**
   - Trainers publish weekly open 1-on-1 PT slots; members can request/book directly; marking a session `Completed` deducts `1` credit from the member's `PtPack` and credits the trainer's payout ledger.
3. **Group Class Roster Attendance Mode:**
   - View enrolled members per scheduled class and tap `Present` / `No-Show` directly on mobile.
4. **Reusable Workout & Indian Diet Templates (`AICoachPage`):**
   - Save generated AI splits (`4-Day Veg Fat Loss`, `Beginner PPL`) into a club template library for 1-click client assignment with **zero** extra AI API cost.

### D. Member Portal — Habit Loops, Waitlists & Self-Service
1. **Upgraded Check-In & Engagement (`MemberPassPage`):**
   - Supports Owner's **Anti-Proxy Dynamic QR** mode (with offline fallback notice) + **Weekly Check-In Streak (`🔥`)**, monthly visit count, Club Notice Board, and **Check-In Leaderboard** (opt-in anonymous/first-name rankings).
2. **FIFO Class Waitlists & 1-on-1 PT Booking (`MemberClassesPage`):**
   - Full classes show `Join Waitlist (#2)`; cancelling auto-promotes waitlist `#1` transactionally inside Firestore + `.ics` calendar download + book open PT trainer slots.
3. **Self-Service Freeze, Digital GST Receipts & Club Wallet (`MemberPages`):**
   - Request a membership freeze within gym policy, view **Payment History + Download GST/Thermal Receipts**, and view Club Wallet balance.
4. **My Transformation & Referral Loop (`WorkoutsPage` & `MemberProfilePage`):**
   - Body weight/measurement & PR progress cards synced from Trainer logs + unique **Member Referral QR / Code** (`REF-...`) that creates a tracked `Referral` lead and awards bonus validity days upon conversion.

---

## 3. Recommended Phased Execution Roadmap

| Phase | Scope | Impact | Prerequisite |
| :--- | :--- | :--- | :--- |
| **Phase 1 (Build Next)** | **Super Admin Manual Gym Onboarding** (`OwnerClaimInvite`, `/onboarding?claim=`, Assisted CSV, Inquiry-to-Tenant 1-click convert, Trial/Comp/Custom rate overrides, Audit Log) | Lets founders onboard paying gyms in 2 mins on a phone call | Set `FIREBASE_SERVICE_ACCOUNT_JSON` in Vercel so Admin API endpoints execute cleanly |
| **Phase 2** | **Owner ERP & Retention Settings** (Freeze/Pause, At-Risk Churn Radar, Hinglish/English WhatsApp templates, Static vs Dynamic 60s QR toggle, Scoped Receptionist/Manager roles, Club Notice Board) | Cuts gym member churn & eliminates front-desk fraud | Phase 1 schema & rules foundation |
| **Phase 3** | **Finance, POS & Trainer Progress** (Expenses & Net Profit P&L, PT Packs & Settlement, Mini POS + Wallet, CGST/SGST + 80mm Print + GSTR-1 Export, Body Metrics & PRs, Saved Workout Templates) | Replaces Tally/Excel registers completely | Phase 2 RBAC rules |
| **Phase 4** | **Member Stickiness & Hardware/API Scale** (FIFO Class Waitlists, Member PT Booking, Check-In Streaks & Leaderboard, Referral QR Loops, Multi-Branch Switcher, eSSL/ZKTeco Webhook & Meta WhatsApp Cloud API) | Enterprise & multi-location scale | Third-party hardware/Meta approvals where enabled |

---

## 4. Technical Blueprint: Schema, API Endpoints & Security Rules

### 4.1 New Firestore Collections & Document Extensions
- **Root Collections:**
  - `ownerClaimInvites/{token}`: `tenantId`, `email` (lowercased), `gymName`, `token`, `billingOverride` (`trialDays`, `onboardingFeePaid`, `customMonthlyRateInr`, `compMonths`), `inquiryId`, `status` (`pending` | `claimed` | `revoked`), `createdByUid`, `createdAt`, `claimedByUid`, `claimedAt`.
  - `platformAuditLogs/{logId}`: `actorUid`, `actorEmail`, `action`, `targetTenantId`, `details`, `createdAt`.
  - `platformConfig/features`: `enableAiCoach`, `enableClasses`, `enablePosWallet`, `enableBiometricBridge`, `enableDynamicQr`, `enableMultiBranch`, `maintenanceBanner`.
- **Extended Existing Models (`src/types/schema.ts`):**
  - `UserRole`: Add `'receptionist' | 'manager'` (staff scoped sub-roles).
  - `Tenant`: Add `featureFlags`, `customMonthlyRateInr`, `qrMode` (`'static' | 'dynamic_60s'`), `qrGraceDays`, `freezePolicyDays`, `maxDailyCheckins`, `classCancelCutoffHours`, `operatingHours`, `clubNotice`, `whatsappTemplates` (`welcome`, `renewal7d`, `renewal3d`, `expired`, `receipt`, `freeze`, `inactiveNudge`), `defaultPtSplitPct`, `allowTrainersViewPhone`, `biometricConfig`, `parentChainId`.
  - `Member`: Add `frozenUntil`, `freezeDaysUsed`, `walletBalanceInr`, `referralCode`, `referredByMemberId`.
- **New Per-Tenant Subcollections (`tenants/{tenantId}/...`):**
  - `staffInvites/{inviteId}` (`role: 'receptionist' | 'manager'`, `code`, `allowedEmail`, `isActive`).
  - `expenses/{expenseId}` (`category`, `amount`, `vendor`, `notes`, `paidAt`, `trainerUid`, `createdByUid`).
  - `ptPacks/{packId}` (`memberId`, `trainerUid`, `title`, `totalSessions`, `remainingSessions`, `amountPaid`, `status`).
  - `posProducts/{productId}` & `posSales/{saleId}` (supplement/guest-pass inventory & wallet/Cash/UPI sales).
  - `bodyMetrics/{metricId}` (`memberId`, `weightKg`, `bodyFatPct`, `chestCm`, `waistCm`, `armsCm`, `prBenchKg`, `prSquatKg`, `prDeadliftKg`, `notes`, `recordedAt`).
  - `freezeRequests/{requestId}` (`memberId`, `requestedDays`, `reason`, `status`).
  - `classWaitlists/{waitlistId}` (`classId`, `memberId`, `memberUid`, `position`, `status`: `'waiting' | 'promoted' | 'cancelled'`).
  - `workoutTemplates/{templateId}` (`title`, `goal`, `dietPreference`, `workoutDays`, `dietMeals`, `coachTips`).

### 4.2 Backend API Routes (Registered in `src/server/vercelRouter.ts`)
> Keep all routes inside `src/server/vercelRouter.ts` -> `api/index.ts` so Vercel stays at 3 serverless functions total.

- `POST /api/admin/tenants/provision` (`super_admin` only): Transactionally creates `tenants/{tenantId}`, `tenantSlugs/{slug}`, default `plans`, optional pre-loaded CSV `members` + `memberLookups`, `ownerClaimInvites/{token}`, optional offline `saasPayments` record, `platformAuditLogs` entry, and marks linked `onboardingInquiries/{id}` as `onboarded`.
- `POST /api/admin/tenants/extend` (`super_admin` only): Extends trial/period dates, applies custom pricing overrides, and logs to `platformAuditLogs`.
- `POST /api/onboarding/claim-owner` (verified Firebase user): Validates matching email + active `ownerClaimInvites/{token}`, binds `users/{uid}` as `owner` of pre-seeded workspace, marks invite `claimed`.
- `POST /api/classes/waitlist/join` & `POST /api/classes/waitlist/leave` (member): FIFO waitlist management; cancelling an active `classBooking` auto-promotes `#1` waiting member transactionally.
- `POST /api/members/freeze` (owner/manager or self-service request approval): Sets `status: 'paused'`, `frozenUntil`, extends `expiryDate` by frozen days.
- `POST /api/biometric/checkin` (API-token authenticated local agent webhook): Validates `biometricConfig.apiToken`, verifies member active/not paused/within grace period, logs `attendance`.

### 4.3 Security Rules & Composite Index Checklist
- **`firestore.rules`:**
  - `ownerClaimInvites`: Read/write restricted to `super_admin` (`get` allowed for matching verified email or claim via backend API).
  - `expenses`, `posProducts`, `posSales`, `staffInvites`: Blocked from `member` and `trainer`; `receptionist` limited to `members`, `attendance`, `leads`, `posSales` (no `saasPayments`, `expenses`, or `staffInvites`).
  - `bodyMetrics` & `workoutTemplates`: Readable/writable by `owner`, `manager`, `trainer`; member can `get`/`list` only their own `memberId` / `memberUid`.
- **`firestore.indexes.json`:**
  - Add composite indexes under `"indexes"` only (keep `"fieldOverrides": []`).

### 4.4 Verification Plan (After Each Phase)
1. `npm.cmd run lint` (`tsc --noEmit` — 0 errors)
2. `.\node_modules\.bin\tsx.cmd --test src/**/*.test.ts api/**/*.test.ts` (all suites passing, including new unit tests for provisioning, claim validation, freeze date math, and waitlist promotion)
3. `npm.cmd run build` (`vite build` + PWA precache)
4. `npx.cmd -y firebase-tools@latest deploy --only firestore` (rules + Enterprise-compatible indexes)
5. Commit & push to `main` -> verify `https://gms.fixia.in` live endpoints (`GET /api/health` + 401 checks on new endpoints).

---

## 5. High-Margin SaaS Add-Ons & Competitive Moat Modules

### 5.1 Platform Monetization Add-Ons (Extra MRR for Fixia GMS)
1. **Public Gym Microsite & Free Trial Pass Funnel (`/club/:slug`):**
   - Auto-generated public storefront per gym showing plans, trainer bios, class timetable, gallery, Google Maps pin, and a **"Book Free 1-Day Trial" / "Buy Day Pass via UPI"** form that feeds straight into the gym's `Leads` CRM with zero extra marketing tool needed.
2. **White-Label Custom Domain & Branded PWA Add-On (`₹499/mo`):**
   - Dynamic manifest/icon/theme injection so large gyms get `app.theirgym.in` with their own app icon, brand colors, and splash screen without Play Store / App Store maintenance.
3. **Multi-Branch Franchise HQ Add-On (`₹499/branch/mo`):**
   - Consolidated chain dashboard comparing branch MRR, check-in volume, and churn + cross-branch **"All-Access VIP Pass"** roaming toggle.
4. **Automated WhatsApp Cloud API Pack:**
   - Pre-approved Meta / Interakt / AiSensy templates for automatic zero-click receipts, birthday wishes, 7d/3d expiry alerts, and automated installment reminders.
5. **Turnstile & Biometric Cloud Bridge Add-On:**
   - Lightweight local LAN bridge script (Windows / Raspberry Pi) syncing eSSL / ZKTeco / Hikvision turnstiles against `POST /api/biometric/checkin`, auto-blocking expired, paused, or installment-overdue members at the physical gate.

### 5.2 India-First Club Operations Add-Ons (Owner Retention)
6. **Installment / Split-Payment / EMI Tracker (`PaymentsPage`):**
   - Essential for Indian annual/6-month packages paid in parts (e.g., `₹5,000 upfront + ₹5,000 in 30 days`). Tracks partial balance due, installment due dates, auto-WhatsApp payment QR reminders, and optional QR gate lock if installment #2 is overdue.
7. **Digital Liability Waiver, PAR-Q & Emergency Contact (`Onboarding / MemberPass`):**
   - First-login health questionnaire (injuries, heart/BP conditions), emergency contact, and typed/drawn digital waiver signature with timestamp—gives gym owners real legal protection.
8. **Locker Rentals & Equipment Maintenance Tickets (`Owner`):**
   - Locker inventory (`#01–#100`) with monthly rental + refundable deposit tracking.
   - Printable equipment QR stickers ("Report Treadmill Issue") that log maintenance tickets (`Open` / `In Repair` / `Resolved`) directly into Owner Ops.
9. **Family, Couple & Corporate Membership Bundles:**
   - Link 2–4 members under one primary billing contact (single GST invoice, individual scannable QR entry passes).
10. **Cashfree Subscriptions / UPI AutoPay Mandates:**
    - Optional recurring eMandate / UPI AutoPay for both Fixia GMS SaaS renewals and member monthly subscriptions to eliminate manual UTR chasing.

### 5.3 AI & Member Habit Add-Ons
11. **AI Receptionist & Churn Copilot (Gemini-Powered):**
    - Generate 1-tap personalized Hinglish/English win-back messages for inactive members, forecast next-month churn risk, and summarize monthly revenue/expense insights for the owner.
12. **6-Week Transformation Challenges & Daily Habit Tracker (`Member`):**
    - Track daily **Water Intake, Step Goal, & Protein Hit** alongside workout exercises, plus club-wide monthly attendance challenges & transformation milestones.

