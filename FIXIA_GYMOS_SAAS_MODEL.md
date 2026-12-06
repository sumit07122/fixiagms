# Fixia GymOS — Complete Multi-Tenant B2B2C SaaS Model & Architecture Blueprint

## 1. Executive Summary & Core Thesis

**Fixia GymOS** is a multi-tenant, cloud-native Gym Operating System built for independent fitness clubs, strength studios, MMA/CrossFit boxes, and multi-branch gym chains.

Unlike legacy desktop/biometric gym software that charges high payment gateway commissions, requires expensive turnstile hardware, and forces members to carry physical keycards, **Fixia GymOS** runs on three foundational pillars:

1. **Zero-Commission Direct UPI Rails (`0% Platform Cut`)**:
   - Member payments (memberships, personal training, and supplement store orders) go **100% directly into the Gym Owner's bank account** via dynamic UPI QR codes (`upi://pay`) and deep links (GPay, PhonePe, Paytm, BHIM).
   - Every 12-digit UPI UTR reference is atomically locked in Firestore (`tenants/{tenantId}/utrLocks/{utr}`) so a UTR can never be reused across memberships or store orders.
2. **Single Unified Hardware-Free GPS Geofence Attendance**:
   - No QR printouts, no biometric turnstile hardware, and no manual fallback clutter.
   - Members check in and check out through a single **GPS Geofence Digital Pass** that verifies real-time Haversine distance against the gym's pinned coordinates (`50m–300m` configurable radius), applies `+25m` exit hysteresis for automatic check-out, and provides a 1-tap GPS drift recovery prompt (*"Confirm Check-Out"* vs. *"Still at Gym"*).
3. **One Account, Multi-Gym Switching (B2B2C Network Effect)**:
   - A member or trainer uses a single verified login across every Fixia-powered gym they belong to (`profile.joinedTenants[]`), switching active clubs in one tap from their profile.

---

## 2. SaaS Monetization & Pricing Model

### 2.1 B2B Platform Revenue (Gym Owner -> Fixia Super Admin)

| Stage / Tier | Price (INR) | Billing Mechanics & Entitlements |
| :--- | :--- | :--- |
| **14-Day Free Trial** | **₹0** | Instant self-service workspace creation at `/onboarding`. Full access to set up plans, pin club GPS coordinates, and onboard initial staff & members. |
| **Setup + Month 1 Activation** | **₹4,999** *(One-Time)* | Paid via Direct UPI to the Super Admin VPA (or activated via a pre-paid Super Admin Owner Invite Code `OWN-XXXXXX`). Unlocks full production access and marks `onboardingFeePaid = true`. |
| **Ongoing Monthly SaaS** | **₹999 / month** | Flat monthly subscription per gym branch (`+30 days` stacked onto `max(now, currentPeriodEnd)`). Zero GST markup on platform billing; 0% commission on gym collections. |

#### Plan Tier Entitlements (`Starter` vs. `Pro`)
- **Starter Plan**: Up to **75 active members** and **2 AI Coach plans/month** — ideal for boutique studios and new gyms.
- **Pro Plan**: **Unlimited active members**, unlimited AI workout/diet generation, multi-staff RBAC (`owner`, `manager`, `receptionist`, `trainer`), In-App Supplement & Gear Store, and GST/GSTR-1 accounting exports.

### 2.2 B2C Gym Revenue Streams (Member -> Gym Owner)

Fixia GymOS turns every gym into a 4-channel revenue engine:
1. **Recurring Memberships**: Monthly, Quarterly, Half-Yearly, Annual, and Couples/Student packages with automated GST tax split (`CGST + SGST` intra-state or `IGST` inter-state).
2. **In-App Supplement & Gear Store**: Members browse whey protein, creatine, pre-workout, shakers, and apparel right inside the member app, pay via Direct UPI or Pay-at-Desk, and receive automated **Supplement Refill Reminders** 5 days before their tub runs out.
3. **Personal Training (PT) Sessions & Commission Splits**: Automated fee split calculation between the gym and the trainer (e.g., `60% Coach / 40% Club`), tracking sessions completed and trainer payout ledger.
4. **Split-Payment EMIs & Club Wallet Credits**: Support for installment schedules on annual plans and referral/promo wallet credits.

---

## 3. Complete 4-Role Product Architecture

### Role 1: Super Admin Portal (`/super-admin/*`)
*Target User: Platform Founder / SaaS Operator (`super_admin`)*

- **Platform Revenue & MRR Command (`/super-admin/overview`)**: Live platform MRR (`activeSubscribedGyms × ₹999`), total active gyms, trial pipeline, and total members across all tenants.
- **Tenant Lifecycle & Inspection (`/super-admin/tenants`)**:
  - Generate **1-Click Owner Invite Links** (`/signup?claim=OWN-XXXXXX`) with optional pre-verified onboarding fee waiver for offline sales deals.
  - **Inspect Any Gym Workspace**: Step directly into any gym's `/owner/*` portal in read/assist mode (`inspectTenantId`) to help owners configure their club.
  - Extend trials (`+7d`, `+30d`), switch plans (`Starter` <-> `Pro`), or suspend/reactivate delinquent workspaces.
- **SaaS UPI Verification Queue (`/super-admin/billing`)**: Verify 12-digit UTRs submitted by gym owners for their ₹4,999 onboarding or ₹999 monthly renewal in 1 click.
- **Platform Settings (`/super-admin/settings`)**: Configure platform UPI VPA, payee name, and maintenance announcements.

---

### Role 2: Gym Owner & Front-Desk Staff Portal (`/owner/*`)
*Target Users: Gym Owner (`owner`), Club Manager (`manager`), Front-Desk Receptionist (`receptionist`)*

- **Owner Command Center (`/owner/dashboard`)**:
  - Real-time KPIs: Active Members, Monthly Paid Revenue, Today's GPS Check-Ins, Expiring in 7 Days, Pending UPI UTR Verifications, and Store Orders.
  - **Renewal Radar + Batch WhatsApp Queue**: Step through every expiring or overdue member one by one with pre-filled WhatsApp templates (*7-Day Reminder*, *Due Today*, *Overdue Win-Back*).
  - **Churn-Risk & 10-Day Inactivity Detector**: Automatically flags active members who haven't checked in via GPS for 10+ days and generates 1-tap WhatsApp check-in messages.
  - **Supplement Refill Radar**: Alerts staff when a member's protein/creatine purchase is 5 days from running out.
- **Member CRM (`/owner/members`)**:
  - Add walk-in or pre-registered members, assign trainers, record cash/UPI renewals, issue wallet credits, create installment plans, and view full visit/payment timelines.
- **Unified GPS Geofence Attendance (`/owner/attendance`)**:
  - **Active Club GPS Geofence Configuration Card**: Displays pinned club coordinates, geofence radius (`50m–300m`), exit hysteresis (`+25m`), and daily check-in limit (`1–10/day`).
  - Live arrival & check-out stream showing verified GPS distance badges (`GPS Geofence · 12m`), session duration in minutes, and CSV export.
- **Direct UPI Payments & UTR Verification (`/owner/payments`)**:
  - Approve or reject member 12-digit UTR submissions. Approving a membership payment atomically marks the invoice `paid`, generates a sequential GST invoice number (`INV-YYYYMMDD-XXX`), and extends the member's `expiryDate` by the plan's `durationDays`.
- **Finance, Expenses & GST Accounting (`/owner/finance`)**:
  - Track club operating expenses (rent, electricity, equipment servicing, trainer payouts), calculate **Net Profit (`Revenue - Expenses`)**, and export **RFC-4180 GSTR-1 CSV** reports with `CGST`, `SGST`, and `IGST` breakdowns.
- **Gym Store & Inventory (`/owner/store`)**:
  - Manage supplement & gear catalog (servings per tub, nutrition facts, stock quantity, variants). Approving a store UPI order or completing a desk pickup atomically deducts `stockQty` inside a Firestore transaction.
- **Operations, Staff RBAC & Maintenance (`/owner/operations`)**:
  - Generate **Staff Invite Codes** (`TRAIN-XXXXXX`) for Trainers, Managers, and Receptionists; manage staff payroll; broadcast club announcements; resolve member-reported equipment maintenance tickets.
- **Public Club Microsite & Lead Funnel (`/owner/leads` & `/club/:slug`)**:
  - Every gym automatically gets a public SEO landing page at `/club/:slug` showing active plans, club timings, Google Maps location, and a **Free Trial Pass Lead Form** that feeds directly into the owner's `/owner/leads` pipeline.

---

### Role 3: Trainer & Coach Portal (`/trainer/*`)
*Target User: Personal Trainer / Floor Coach (`trainer`)*

- **PT Sessions & Class Rosters (`/trainer/sessions`)**:
  - View scheduled classes, open live class rosters, mark members as attended, and schedule 1-on-1 Personal Training sessions with automatic coach/club commission split tracking.
- **Assigned Clients (`/trainer/clients`)**:
  - View assigned members, inspect their logged workout volume and 1RM PRs, and publish structured multi-day workout routines directly to a member's app.
- **AI Workout & Diet Architect (`/trainer/ai-coach`)**:
  - Server-side Gemini integration (`/api/ai/generate-plan`) that generates periodized strength splits and Indian/global macro meal plans tailored to member goals and equipment availability.
- **Multi-Gym Coach Switcher (`/trainer/profile`)**:
  - Freelance trainers who coach at multiple gyms can enter a second gym's `TRAIN-XXXXXX` invite code and switch active studios in 1 tap.

---

### Role 4: Member Mobile PWA Portal (`/member/*`)
*Target User: Gym Member (`member`)*

- **Unified GPS Geofence Digital Pass (`/member/pass`)**:
  - Single 1-tap **GPS Geofence Check-In & Check-Out** workflow with live Haversine distance verification (`GPS Geofence · 12m`), workout streak counter, active session duration timer, and 1-tap GPS drift recovery (*"Confirm Check-Out"* vs. *"Still at Gym"*).
  - Embedded **Club Location & Directions Map** showing the gym's geofence zone and 1-tap navigation.
- **Workouts & Interactive 3D-Flip Anatomy Muscle Explorer (`/member/workouts` & `/member/muscles`)**:
  - Interactive anterior/posterior SVG anatomy map with 3D Y-axis flip transition covering 20 muscle regions, equipment-aware exercise filtering, Smart Split Generator (Push/Pull/Legs, Upper/Lower, Full Body), and set/rep/weight PR logging.
- **Macro & Hydration Nutrition Tracker (`/member/nutrition`)**:
  - Daily calorie, protein, carb, and fat targets with interactive meal completion toggles and Epley 1RM calculator.
- **Class Booking & FIFO Waitlist (`/member/classes`)**:
  - Book group classes with atomic capacity enforcement, automatic FIFO waitlist promotion when a spot opens, and `.ics` calendar export.
- **Club Supplement & Gear Store (`/member/store`)**:
  - Browse club supplements with per-serving protein/calorie badges, pay via Direct UPI QR + 12-digit UTR or Pay-at-Desk, and track order pickup status (`Ready for Pickup`).
- **Plans, Direct UPI Renewal, Self-Service Freeze & Printable Tax Receipts (`/member/plans`)**:
  - Renew memberships via Direct UPI QR + UTR.
  - **Self-Service Freeze & 1-Tap Early Unfreeze**: Pause membership while traveling (automatically shifting `expiryDate` forward) and auto-resume on `freezeUntil` or resume early anytime in 1 tap.
  - **Printable GST Tax Receipts**: Open and print/save official GST tax invoices for both membership payments and store orders.
- **Profile, Progress & Multi-Gym Club Switcher (`/member/profile`)**:
  - Log daily habits (water, steps, sleep), body weight/fat % sparklines, 1RM records, digital liability waiver, equipment issue reporting, referral WhatsApp sharing, and **1-Tap Multi-Gym Club Switching**.

---

## 4. End-to-End Onboarding & Multi-Gym Login Flows

### 4.1 How a Gym Owner Onboards a New Gym
1. **Self-Service Trial**: Owner signs up at `/signup`, verifies their email, and selects **"Register a New Gym"** at `/onboarding`. Fixia provisions `tenants/{slug}` with a 14-day free trial and seeds starter plans.
2. **Pre-Paid Super Admin Invite Link**: Super Admin generates an invite link (`/signup?claim=OWN-XXXXXX`). When the owner signs in, the invite code automatically links or provisions their gym and activates their subscription.
3. **3-Minute Club Setup**: Owner visits `/owner/settings` to pin their club on Google Maps (setting `lat`, `lng`, and `geofenceRadiusMeters`) and enters their `gymUpiVpa` (`club@okaxis`). The gym is immediately ready to accept members and GPS check-ins.

### 4.2 How a Member Joins & Switches Between Multiple Gyms
1. **First Gym Join**:
   - **Pre-Registered by Front Desk**: Owner adds the member's phone/email in `/owner/members`. When the member signs in and enters the gym code (`ironforge-bengaluru`), Fixia automatically claims their existing `Member` record (`status: 'active'`).
   - **Self-Service Walk-In**: Member scans the gym's QR or visits `/club/ironforge-bengaluru` and joins; their record starts as `pending` until they submit a Direct UPI payment or front desk activates them.
2. **Joining a Second Gym (Multi-Gym)**:
   - From `/member/profile`, the member taps **"Join Club"** in the **My Clubs & Multi-Gym Switcher** card and enters their second gym's code (e.g., `ironforge-koramangala`).
   - Fixia appends the new club to `users/{uid}.joinedTenants[]` while preserving their membership record in both tenants.
3. **1-Tap Switching**:
   - Tapping **"Switch"** next to any club in `/member/profile` updates the active `tenantId` and `memberId`, immediately switching their GPS Digital Pass, workout logs, store catalog, and billing history to that branch.

---

## 5. Multi-Tenant Data Architecture & Security Model

### 5.1 Tenant-Scoped Firestore Hierarchy
Every gym's operational data is strictly isolated under `tenants/{tenantId}/...`:
- `tenants/{tenantId}` — Club profile, GPS coordinates (`lat`, `lng`, `geofenceRadiusMeters`, `dailyCheckInLimit`), UPI VPA (`gymUpiVpa`), GST settings (`taxNumber`, `taxRate`, `stateCode`), and SaaS subscription state.
- `tenants/{tenantId}/members/{memberId}` — Member profile, plan validity (`expiryDate`, `status`), freeze state (`freezeUntil`, `freezeDaysUsed`), and referral code.
- `tenants/{tenantId}/attendance/{attendanceId}` — Unified GPS Geofence check-in/out logs (`method: 'Geofence'`, `checkInLat`, `checkInLng`, `checkInDistanceM`, `checkOutTime`, `durationMinutes`, `checkOutConfirmationStatus`).
- `tenants/{tenantId}/payments/{paymentId}` — Membership UPI orders and GST invoices.
- `tenants/{tenantId}/storeItems/{itemId}` & `storeOrders/{orderId}` — Supplement inventory and atomic pickup orders.
- `tenants/{tenantId}/utrLocks/{utr}` — Atomic 12-digit UTR lock registry preventing UTR replay across membership and store payments.
- `users/{uid}` — Global user identity with active `tenantId`, `role`, `memberId`, and `joinedTenants[]` for multi-gym switching.

### 5.2 Defense-in-Depth Security Controls
- **Zero Client-Exposed Secrets**: Firebase Admin credentials, Gemini API keys (`GEMINI_API_KEY`), and Super Admin UPI settings remain strictly server-side in environment variables.
- **Server-Side Token & Role Verification**: All `/api/*` write routes verify Firebase ID tokens (`verifyIdToken`), require `email_verified === true`, and enforce tenant and role boundaries (`owner`, `manager`, `receptionist`, `trainer`, `member`, `super_admin`).
- **Atomic Transactions & Rate Limiting**: Sliding-window rate limiters protect UTR submission, onboarding claims, lead capture, and AI generation, while Firestore transactions prevent class overbooking, store stock underflow, and UTR reuse.
