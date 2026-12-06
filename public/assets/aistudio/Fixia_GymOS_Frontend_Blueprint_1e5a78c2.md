# Fixia GymOS — Complete Frontend Blueprint (for Google AI Studio)

> How to use: paste **Section 0** once as the "system instructions" of your AI Studio build, then feed the **Phase prompts in Section 12** one at a time. Do not ask for everything in one prompt; AI Studio gives much better output phase by phase.

---

## 0. MASTER BUILD BRIEF (paste first)

You are a senior product designer + React engineer building **Fixia GymOS**, a multi-tenant gym SaaS for India.

**Stack:** React 18 + TypeScript + Vite, Tailwind CSS (with CSS variables for tokens), React Router v6, TanStack Query, Zustand (UI state), Firebase Web SDK (Auth + Firestore), Framer Motion, Lucide icons, Recharts, `qrcode.react` (UPI QR), `react-hook-form` + `zod`, `date-fns`. PWA via `vite-plugin-pwa`.

**Rules**
1. Mobile-first for `/member/*` (design at 390px). Desktop-first for `/owner/*`, `/super-admin/*`, `/trainer/*` (design at 1440px, must collapse gracefully to tablet/mobile).
2. All data access goes through a `services/` layer (`api.ts`, `firestore.ts`). Components never call Firebase directly. Use typed hooks (`useMembers`, `usePayments` …).
3. Every screen must have 4 states: **loading (skeleton), empty (illustration + CTA), error (retry), populated.**
4. Never hardcode secrets. Gemini and Super-Admin settings are only called via `/api/*` endpoints.
5. Use the design tokens in Section 2 exactly. No random colours or fonts.
6. Accessibility: WCAG 2.1 AA, visible focus rings, 44px min touch targets, `aria-live` for toasts, reduced-motion support.
7. Currency is INR with Indian grouping (`₹1,24,500`). Dates `DD MMM YYYY`. Timezone `Asia/Kolkata`.
8. Role-gated routing: a `<RoleGuard roles={[…]}>` wrapper; unauthorised users are redirected to their own home.
9. Build with realistic seeded mock data behind a `USE_MOCK=true` flag so every screen works before the backend is wired.

---

## 1. Product Surfaces & Sitemap

| Surface | Base route | Device focus | Roles |
|---|---|---|---|
| Marketing site | `/` | Desktop + mobile | Public |
| Auth & Onboarding | `/login`, `/signup`, `/verify-email`, `/onboarding` | Both | Public |
| Public club microsite | `/club/:slug` | Mobile | Public |
| Super Admin | `/super-admin/*` | Desktop | super_admin |
| Owner / Front desk | `/owner/*` | Desktop + tablet (front desk) | owner, manager, receptionist |
| Trainer | `/trainer/*` | Tablet + mobile | trainer |
| Member PWA | `/member/*` | Mobile | member |

### Full route map
```
/                         Marketing landing
/pricing                  Pricing
/login  /signup           (signup supports ?claim=OWN-XXXXXX)
/verify-email
/onboarding               Choose: Register a gym | Join a gym | Join as trainer (code)
/club/:slug               Public microsite + free-trial lead form

/super-admin/overview | tenants | tenants/:id | billing | settings | audit-log
/owner/dashboard | members | members/:id | attendance | payments | finance | store | operations | leads | classes | settings | billing
/trainer/sessions | clients | clients/:id | ai-coach | profile
/member/pass | workouts | muscles | nutrition | classes | store | plans | profile
```

---

## 2. Design System

### 2.1 Brand personality
**Energetic, trustworthy, no-nonsense.** Feels like a premium fitness app with fintech-grade clarity for money screens. Dark-first for member app; light-first for owner/admin (long hours at the desk) with a dark toggle everywhere.

### 2.2 Colour tokens (CSS variables)
```css
:root {
  /* Brand */
  --brand-500: #C6FF3D;   /* Volt lime – primary CTA on dark */
  --brand-600: #A8E01F;
  --brand-700: #7FB000;   /* primary on light backgrounds (AA contrast with white text: use ink text instead) */
  --ink-950: #0B0F14;     /* app dark bg */
  --ink-900: #11171F;
  --ink-800: #1A222C;     /* cards on dark */
  --ink-700: #26313E;
  --ink-500: #5B6B7C;
  --ink-300: #A7B3C0;
  --ink-100: #E7ECF1;
  --ink-50:  #F5F7FA;     /* app light bg */
  --white:   #FFFFFF;

  /* Role accents (used for sidebar highlight + badges) */
  --role-super: #7C5CFF;  /* violet */
  --role-owner: #C6FF3D;  /* volt */
  --role-trainer: #FF8A3D;/* orange */
  --role-member: #3DD6FF; /* cyan */

  /* Semantic */
  --success: #22C55E; --warning: #F59E0B; --danger: #EF4444; --info: #3B82F6;

  /* Radius / shadow / motion */
  --r-sm: 8px; --r-md: 12px; --r-lg: 16px; --r-xl: 24px; --r-full: 999px;
  --shadow-card: 0 1px 2px rgba(11,15,20,.06), 0 8px 24px rgba(11,15,20,.06);
  --ease: cubic-bezier(.2,.8,.2,1); --dur-fast:120ms; --dur:200ms; --dur-slow:360ms;
}
```
Light theme: bg `--ink-50`, surface `--white`, text `--ink-950`, border `--ink-100`.
Dark theme: bg `--ink-950`, surface `--ink-800`, text `--ink-50`, border `--ink-700`.
Primary button: bg `--brand-500`, text `--ink-950` (always dark text on volt).

### 2.3 Typography
- Display / headings: **Space Grotesk** (600/700)
- Body / UI: **Inter** (400/500/600)
- Numbers, UTR, invoice no., distance badges: **JetBrains Mono** (tabular numerals)

Scale: `12 / 14 / 16 / 18 / 20 / 24 / 30 / 40 / 56`. Body 14 on desktop, 16 on mobile. Line-height 1.5 body, 1.15 display.

### 2.4 Spacing & layout
4px base grid. Desktop content max-width 1280px; page padding 24px (desktop) / 16px (mobile). Card padding 20px. Gap between cards 16px.

### 2.5 Core component library (build these first in `/components/ui`)
Button (primary/secondary/ghost/danger/icon, loading), Input, PasswordInput, PhoneInput (+91), OtpInput, Select, Combobox, DatePicker, Switch, Checkbox, Radio, Slider (geofence radius), Textarea, FileDrop, Badge/StatusPill, Avatar, Card, StatCard (value + delta + sparkline), DataTable (sort, filter, sticky header, row select, bulk actions, pagination, CSV export), Tabs, Modal, Drawer (right sheet), BottomSheet (mobile), Toast, Skeleton, EmptyState, ErrorState, ConfirmDialog, Stepper, Timeline, Tooltip, Dropdown menu, CommandPalette (⌘K), Breadcrumbs, SearchInput, DateRangePicker, ProgressRing, Sparkline, CopyField (copy-to-clipboard), UpiQrCard, WhatsAppButton.

### 2.6 Status colour mapping
Member: `active`=success, `pending`=warning, `expiring`=warning (amber outline), `expired`=danger, `frozen`=info, `suspended`=ink-500.
Payment: `awaiting_verification`=warning, `paid`=success, `rejected`=danger, `refunded`=info.
Tenant: `trial`=info, `active`=success, `past_due`=warning, `suspended`=danger.

---

## 3. App Shells

### 3.1 Owner / Super Admin shell (desktop)
- **Left sidebar (264px, collapsible to 72px icon rail):** logo, tenant switcher (super admin inspect mode shows a violet banner "Inspecting {Gym} — Assist mode"), nav items with icons + badge counters (e.g. Payments `3`), bottom: help, theme toggle, user menu.
- **Top bar (64px):** global search (⌘K), "+ New" quick menu (Add member, Record payment, New class, New announcement), notifications bell, trial countdown chip (`Trial: 9 days left → Activate`), avatar.
- **Mobile/tablet:** sidebar becomes a drawer; primary actions in a floating action button.
- **Trial/billing banner** below top bar when trial ≤ 5 days, past due, or onboarding fee unpaid.

### 3.2 Member shell (mobile PWA)
- **Top:** club name + switcher chevron (opens BottomSheet "My Clubs"), notification bell.
- **Bottom tab bar (5 tabs):** Pass · Workouts · Nutrition · Store · Profile. Classes and Plans reachable from Pass quick tiles and Profile.
- Safe-area insets respected, pull-to-refresh, install-to-home-screen prompt after 2nd visit.

### 3.3 Trainer shell (tablet/mobile)
Bottom tab on mobile / left rail on tablet: Sessions · Clients · AI Coach · Profile. Gym switcher in header.

---

## 4. Public & Auth Screens

### 4.1 Marketing landing (`/`)
Sections in order:
1. **Hero:** headline "Run your gym. Keep 100% of every rupee." Sub: "Zero-commission UPI, GPS check-ins, one app for owners, trainers and members." CTAs: *Start 14-day free trial* (primary), *Watch 60s demo* (ghost). Right: floating phone mockup of the Digital Pass + an owner dashboard card, volt glow behind.
2. **Logo strip / trust row:** "Built for Indian gyms — GST-ready, UPI-native".
3. **3 pillars** (cards with animated icons): Zero-commission UPI · Hardware-free GPS attendance · One account, many gyms.
4. **Role tabs** (Owner / Trainer / Member / Super admin): each tab swaps a screenshot + 4 bullet features.
5. **Revenue engine:** 4 cards — Memberships, Supplement store, PT splits, EMIs & wallet.
6. **Comparison table:** Fixia vs legacy software (commission, hardware, keycards, GST exports).
7. **Pricing** (see 4.2). 8. **FAQ accordion.** 9. **Final CTA band.** 10. **Footer** (Terms, Privacy, Refund policy, Contact, WhatsApp support).

### 4.2 Pricing (`/pricing`)
Three columns: **Free Trial ₹0 / 14 days**, **Starter** (≤75 active members, 2 AI plans/mo), **Pro** (unlimited, RBAC, store, GST exports, unlimited AI). Banner: "₹4,999 one-time setup + first month · then ₹999/month per branch". Monthly/“per branch” explainer tooltip. Note GST applicability text driven by config.

### 4.3 Login / Signup
Split layout: left form, right brand panel with rotating testimonial. Email+password, "Continue with Google", forgot password. `?claim=OWN-XXXXXX` shows a green chip "Owner invite applied — onboarding fee prepaid". After signup → `/verify-email` screen (big envelope animation, resend with 30s cooldown, "I've verified" button).

### 4.4 Onboarding (`/onboarding`) — Stepper wizard
Entry choice cards: **Register a new gym** · **Join as member (club code)** · **Join as trainer (TRAIN-XXXXXX)**.
Gym registration steps: 1) Club name + slug (live availability check, preview URL `fixia.app/club/{slug}`) → 2) City, state (drives GST state code), phone → 3) Plan tier choice (trial default) → 4) Done screen with checklist "Next: pin location, add UPI VPA, create plans".

### 4.5 Public club microsite (`/club/:slug`)
Mobile-first landing: cover image, club name, rating-style badges (timings, women-only hours if set), **Plans** cards (price, duration, "Join"), **Facilities** chips, **Timings** table, **Map** embed + "Get directions", **Trainers** carousel, **Free Trial Pass form** (name, phone, goal select, preferred time → success state with WhatsApp CTA), sticky bottom CTA "Get free trial pass". "Join this club" button opens login → member join flow.

---

## 5. Super Admin Portal

**`/super-admin/overview`** — Row of 5 StatCards: MRR (`activeSubscribedGyms × ₹999`), Active gyms, Trials running, Total members, Pending SaaS verifications. Below: MRR line chart (12 months), Trial→Paid funnel bar, Gyms-by-city list, "Trials ending in 3 days" table with 1-tap Extend / WhatsApp.

**`/super-admin/tenants`** — DataTable: Gym, Owner, City, Plan, Status pill, Members, Trial ends, Last active, Actions (Inspect, Extend ▾ (+7d/+30d), Switch plan, Suspend/Reactivate). Top-right **"Generate owner invite"** → Modal: gym name (optional), prepaid toggle (waive ₹4,999), expiry; outputs CopyField with `/signup?claim=OWN-XXXXXX` + WhatsApp share. **Inspect** enters owner portal with violet assist banner and an "Exit inspection" button.

**`/super-admin/tenants/:id`** — Header with status + actions; tabs: Overview, Subscription history, Members count/usage vs limits, Activity/audit log, Notes.

**`/super-admin/billing`** — Verification queue: cards/table with gym, amount (₹4,999 / ₹999), UTR (mono, copy), screenshot (optional), submitted time, **Approve / Reject (reason)** buttons; keyboard shortcuts (A / R, J / K to navigate). Tabs: Pending, Approved, Rejected.

**`/super-admin/settings`** — Platform UPI VPA, payee name (live UPI QR preview), maintenance announcement composer (severity + schedule), feature flags.

**`/super-admin/audit-log`** — Filterable timeline of impersonation sessions, approvals, plan changes (who/when/what).

---

## 6. Owner / Front-Desk Portal

### 6.1 Dashboard (`/owner/dashboard`)
Greeting + date. **KPI row (6 StatCards):** Active Members · Monthly Paid Revenue · Today's GPS Check-ins · Expiring in 7 days · Pending UTR verifications · Store orders pending. Each is clickable → filtered page.
Grid below:
- **Renewal Radar** (left, large): tabs *Expiring 7d / Due today / Overdue*; list rows with avatar, plan, days left, amount, **WhatsApp** button. A **"Start batch"** button opens full-screen stepper: member card + pre-filled template (editable) + "Send via WhatsApp → Next".
- **Churn-risk** card: members with 10+ days no check-in, "Send check-in nudge".
- **Supplement refill radar** card.
- **Live now** card: members currently checked-in (avatar stack + count).
- **Revenue vs Expenses** mini-chart (30 days).
- **Quick actions** row.
- **Setup checklist** (until complete): pin GPS, add UPI VPA, create plan, invite staff, add first member (progress ring).

### 6.2 Members (`/owner/members`, `/owner/members/:id`)
List: search, filters (status, plan, trainer, expiring), saved views, bulk WhatsApp, CSV import/export. Row: avatar, name, phone, plan, expiry (colour-coded), trainer, last visit, status pill, kebab.
**Add member** = right Drawer, 3 steps: details → plan & trainer → payment (Cash / UPI / Pay later) with live invoice preview.
**Member profile:** header (photo, status, quick actions: Renew, Freeze, WhatsApp, Wallet credit), tabs: **Overview** (plan, expiry, referral code), **Attendance** (heatmap calendar + list), **Payments** (invoices + download), **Installments** (schedule with paid/due), **Wallet**, **Training** (workouts/PRs), **Notes**.

### 6.3 Attendance (`/owner/attendance`)
- **Geofence config card:** interactive map with pin + translucent circle that resizes live as the Slider (50–300m) moves, hysteresis display (+25m), daily limit stepper (1–10), Save.
- **Live stream:** table with real-time rows animating in: member, check-in time, **distance badge** (`GPS Geofence · 12m`, green ≤ radius), check-out, duration, drift-confirmation status. Date range + CSV export. Header shows "Inside now: N".

### 6.4 Payments (`/owner/payments`)
Tabs: **Awaiting verification** (default, badge count) · Paid · Rejected. Verification card: member, plan, amount, UTR (mono, copy, "check in bank app" hint), submitted time, **Approve** (confirms: "Extends expiry to 14 Jan 2027, generates INV-20261206-014") / **Reject** (reason select). Duplicate-UTR attempt shows red "UTR already used on {date}" inline. Also **Record cash/UPI manually** button. Invoice drawer with printable GST invoice.

### 6.5 Finance (`/owner/finance`)
Month picker; StatCards (Revenue, Expenses, Net Profit, GST collected). Expense table with category chips (Rent, Electricity, Equipment, Trainer payout, Other) + "Add expense" modal. Charts: revenue by stream (donut), 6-month trend. **GSTR-1 export** card (month select, CSV preview of first 5 rows with CGST/SGST/IGST columns, Download).

### 6.6 Store (`/owner/store`)
Tabs: **Catalog** (grid with image, stock badge, price, edit), **Orders** (pending UPI verify / ready for pickup / completed), **Inventory** (low stock alerts). Product form: name, category, variants (flavour/size), servings per tub, nutrition facts table, price, GST %, stock, images. Order row actions: Approve UPI, Mark Ready, Complete pickup (stock deducts — show confirmation).

### 6.7 Operations (`/owner/operations`)
Tabs: **Staff** (list + roles + "Generate invite code" modal producing TRAIN-XXXXXX with role select; payroll table), **Announcements** (composer + audience + history), **Maintenance tickets** (kanban: Open / In progress / Resolved), **Trainers** (PT commission split setting per trainer, e.g. 60/40 slider).

### 6.8 Leads (`/owner/leads`)
Kanban pipeline: New → Contacted → Trial booked → Visited → Converted / Lost. Lead card: name, phone, goal, source, WhatsApp/call buttons. "Convert to member" opens Add Member drawer prefilled.

### 6.9 Classes (`/owner/classes`)
Weekly calendar (drag to create), class form (name, trainer, capacity, time, recurrence), roster drawer with waitlist order.

### 6.10 Settings (`/owner/settings`)
Sections (left sub-nav): Club profile · **Location (Google Map pin)** · UPI (`gymUpiVpa` with validator + test QR) · GST (number, rate, state) · Plans (CRUD with duration, price, GST, couples/student flags) · Branding (logo/cover/slug) · Waiver text · Notifications templates (WhatsApp templates editor with variables `{{name}} {{expiry}}`).

### 6.11 Billing (`/owner/billing`)
Current plan card, trial/renewal date, **Pay SaaS fee** panel: UPI QR to platform VPA, amount, UTR input (12-digit validated), status tracker (Submitted → Verifying → Active). Invoice history.

---

## 7. Trainer Portal
- **Sessions:** day/week toggle; class cards with "Open roster" (checkbox list to mark attended); "+ Schedule PT" modal (client, time, fee → shows split preview: "You ₹600 · Club ₹400"). Payout summary strip (this month).
- **Clients:** card grid with adherence ring; client detail: tabs Workouts (volume chart, PR list), Plans (publish routine), Notes. **Routine builder:** multi-day editor, exercise search with muscle filter, sets/reps/rest, drag-reorder, "Publish to member".
- **AI Coach:** form (client, goal, days/week, equipment multi-select, diet preference, calories) → streaming result in tabbed viewer (Workout split / Meal plan) → Edit → Publish. Show remaining AI quota chip for Starter (`1 of 2 left`).
- **Profile:** gym switcher list + "Add another gym with TRAIN code".

---

## 8. Member PWA (hero experience)

### 8.1 Digital Pass (`/member/pass`) — the most important screen
- Greeting + streak flame chip (`🔥 12-day streak`).
- **Giant check-in button** (circular, 220px, volt gradient, pulse ring when inside geofence). States:
  1. *Locating…* (animated radar sweep)
  2. *Out of range* — grey button + "You're 340m away" + mini map
  3. *In range* — volt pulse, label "Check in" and badge `GPS Geofence · 12m`
  4. *Checked in* — turns cyan, shows live **session timer** (HH:MM:SS) and "Check out"
  5. *Drift prompt* (BottomSheet): "Looks like you've left the gym. **Confirm check-out** / **Still at gym**"
  6. *Permission denied* — instructional card with steps to enable location
  7. *Membership expired/frozen* — blocked state with Renew/Unfreeze CTA
- Below: membership card (plan, days left progress bar, expiry), quick tiles (Classes, Plans, Store, Report issue), embedded map with geofence circle + "Directions", this-week attendance dots.
- Honest note in UI: "Keep the app open while at the gym for accurate auto check-out."

### 8.2 Workouts & Muscle Explorer
`/member/workouts`: today's routine card (from trainer), Smart Split Generator (PPL / Upper-Lower / Full Body), exercise list → **logger** (set rows: weight × reps, add set, rest timer, PR confetti). `/member/muscles`: SVG body with **3D Y-axis flip** (anterior ↔ posterior, 600ms, `transform-style: preserve-3d`), 20 tappable regions highlighting on tap; bottom sheet lists exercises for that muscle filtered by equipment; Epley 1RM calculator.

### 8.3 Nutrition
Ring trio (calories, protein, carbs/fat bars), meal list with completion toggles, hydration glasses tracker (tap to fill), trainer/AI plan tab, Epley calculator link.

### 8.4 Classes
Week strip date picker, class cards (time, coach, spots left, **Book** / **Join waitlist #3**), "My bookings" tab, **Add to calendar (.ics)**. Waitlist promotion shows a toast + push.

### 8.5 Store
Category chips, product grid (image, protein/calorie badges, price), product sheet (variants, qty), cart bottom bar → checkout sheet: **Pay by UPI** (QR + "Open GPay / PhonePe / Paytm" deep-link buttons + UTR input) or **Pay at desk**. Order tracking timeline (Placed → Verifying → Ready for pickup → Collected). Refill reminder banner.

### 8.6 Plans
Current plan card; **Renew** plans list; payment sheet identical to store UPI sheet; **Freeze** card (date picker, shows "expiry shifts to X"), **Early unfreeze** button; **Receipts** list → printable GST invoice page with print stylesheet.

### 8.7 Profile
Avatar, stats (streak, visits, PRs). **My Clubs** card (list with active tick, "Switch", "Join Club" input). Sections: habits log (water, steps, sleep), body metrics sparklines, 1RM records, waiver (signature pad + checkbox), report equipment issue (photo + description), refer-a-friend (copy code + WhatsApp share), theme, notifications, logout, delete account.

---

## 9. Key Interaction Patterns
- **UPI payment sheet (shared component):** amount hero → dynamic QR (`upi://pay?pa=&pn=&am=&tn=&cu=INR`) → app buttons → "I've paid" → 12-digit UTR input with mono digits grouped 4-4-4, inline validation, rate-limit message → success "Submitted — usually verified within a few hours".
- **Optimistic UI** for toggles/check-ins with rollback toast.
- **Realtime:** Firestore listeners for attendance stream, payment queue, class capacity.
- **Toasts:** bottom-center on mobile, top-right desktop; undo for destructive actions.
- **Empty states** use simple line illustrations with one clear CTA.
- **Micro-motion:** 200ms ease for hovers, 360ms for sheets, check-in success = ring burst + haptic (`navigator.vibrate`) , respect `prefers-reduced-motion`.

---

## 10. Frontend Architecture

```
src/
  app/            router.tsx, providers.tsx, RoleGuard.tsx
  design/         tokens.css, tailwind.config.ts
  components/ui/  (library from 2.5)
  components/shared/  UpiPaymentSheet, GeofenceMap, StatusPill, InvoiceView, WhatsAppComposer
  features/
    auth/ onboarding/ superadmin/ owner/ trainer/ member/ club/ marketing/
  hooks/          useAuth, useTenant, useGeolocation, useHaversine, useRealtime
  services/       firebase.ts, api.ts, mock/ (seed data)
  lib/            format.ts (INR, dates), upi.ts, haversine.ts, gst.ts, csv.ts, validators.ts
  types/          domain models (Member, Payment, Tenant, Attendance …)
```
State: server state in TanStack Query; auth/tenant/role in a Zustand store; `activeTenantId` persisted. Routes lazy-loaded per role bundle.

**Client-side guards are for UX only** — all permission, UTR-lock, expiry-extension and stock logic must be enforced server-side (Cloud Functions / `/api/*` + Firestore rules).

---

## 11. Accessibility, Performance, i18n
- AA contrast (volt only with dark text), focus-visible rings, labelled inputs, table semantics, keyboard shortcuts documented in a `?` overlay.
- Lighthouse targets: PWA ≥ 90, Performance ≥ 85 on mid-range Android. Code-split by role, image lazy-loading, skeletons not spinners.
- i18n-ready (`react-i18next`): English first, Hindi second; keep WhatsApp templates translatable.
- Offline: cache app shell + last-loaded pass/membership; clear "Offline" banner; check-in disabled offline.

---

## 12. PHASED PROMPTS FOR AI STUDIO (paste one at a time)

**Phase 1 — Foundation**
"Using the master brief, scaffold the project: Vite+React+TS, Tailwind with the tokens from Section 2, fonts, light/dark theme toggle, router with all routes from Section 1 as placeholder pages, `RoleGuard`, mock auth store with a role switcher (dev-only) so I can preview all 4 roles, and the `services/mock` seed layer."

**Phase 2 — UI kit**
"Build every component in Section 2.5 in `components/ui` plus a `/dev/kit` page showing each in all states, in light and dark."

**Phase 3 — Public + auth**
"Build marketing landing, pricing, login, signup (with `?claim=` handling), verify-email, onboarding wizard, and `/club/:slug` microsite per Sections 4.1–4.5."

**Phase 4 — Member PWA**
"Build the member shell and all screens in Section 8. Start with the Digital Pass with every state in 8.1 (simulate geolocation with a dev slider for distance). Then workouts + 3D flip muscle explorer, nutrition, classes, store, plans, profile with club switcher. Add PWA manifest + service worker."

**Phase 5 — Owner portal**
"Build the owner shell and screens 6.1–6.11, including the renewal batch-WhatsApp stepper, geofence config map with live radius circle, UTR verification queue, GSTR-1 export preview, and kanban leads."

**Phase 6 — Trainer + Super Admin**
"Build Section 7 and Section 5, including the routine builder, AI coach form with streaming mock, tenant inspect banner, invite generator, and billing verification queue with keyboard shortcuts."

**Phase 7 — Wire-up & polish**
"Replace mock services with Firebase Auth/Firestore and `/api/*` calls (keep the mock flag). Add realtime listeners, optimistic updates, error boundaries, a11y pass, and Lighthouse fixes."

**Phase 8 — QA**
"Generate Playwright tests for: signup → onboarding → add member → record payment; member check-in in/out-of-range; UTR duplicate rejection; role route guarding; mobile viewport screenshots of each member screen."

---

## 13. Go-Live Readiness Checklist (before real gyms & real money)

**Must-fix (blockers)**
- [ ] **Firestore Security Rules** written and unit-tested with the Emulator (tenant isolation, role matrix, no cross-tenant reads, `utrLocks` write-only via server).
- [ ] **Phone-based member claim needs OTP.** Claiming a pre-registered record by phone/email without verification allows account takeover — require verified email or phone OTP.
- [ ] **UTR is self-reported and not verifiable by the app.** Owners must match it against their bank statement; add a clear UI warning, amount+time cross-check fields, and an audit log of who approved. Consider Razorpay/PhonePe/Cashfree UPI auto-reconciliation as a later upgrade.
- [ ] **GPS limits:** PWAs can't track location in the background, so *automatic* check-out only works while the app is open; mock-location spoofing is possible. Set expectations in UI, add a manual "Check out" and owner override, and consider anomaly flags (impossible jumps, repeated identical coords).
- [ ] **Legal pages:** Terms, Privacy Policy, Refund/Cancellation Policy, consent for location + health/body data (India's DPDP Act 2023), data export & account deletion.
- [ ] **GST/tax:** confirm with a CA whether Fixia must charge GST on its own ₹999/₹4,999 fees (the doc says "zero GST markup") and whether each gym is GST-registered before generating GST invoices.
- [ ] **Payments on personal VPAs:** NPCI/bank policies may flag business collections on personal VPAs; recommend gyms use a business/merchant VPA.
- [ ] **Server-side enforcement** of Starter's 75-member and 2-AI-plan limits, trial expiry, and Pro-only features.
- [ ] **Super-admin impersonation** logged, time-boxed, read/assist only.
- [ ] **Backups/PITR**, error monitoring (Sentry), uptime alerts, rate limiting verified, Gemini cost caps.

**Recommended**
- [ ] Closed pilot with 2–3 friendly gyms for 3–4 weeks before public launch.
- [ ] WhatsApp is manual (wa.me links) — fine for v1; plan WhatsApp Business API later.
- [ ] Load-test attendance peaks (6–9 AM, 6–9 PM).
- [ ] Support channel + status page + onboarding video.
