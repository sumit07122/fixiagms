# Fixia GymOS — Production Stages, Deployment & Launch Playbook

Rule for AI Studio: **one stage at a time. After each stage, test it yourself, commit to GitHub, then move on.** Never paste two stages together.

---

# PART A — STAGED PROMPTS (after you click Proceed on the revised plan)

## Stage 0 — Safety net (before anything else)
"Connect this project to GitHub and keep commits small. Add `.env.example` listing every env var (no real values). Make sure no secret (Firebase Admin key, GEMINI_API_KEY, platform UPI settings) is in client code. Add a `README` with setup steps."

## Stage 1 — UI upgrade (the plan you already got)
Click Proceed. Then verify: all 4 role portals open, `/dev/kit` works, light/dark works, mobile layout of `/member/*` looks right at 390px.

## Stage 2 — Server is the source of truth
"Move every sensitive action to server routes that verify the Firebase ID token, `email_verified`, role and tenant. The client must never write these directly: check-in/out, payment approval/rejection, expiry extension, invoice numbers, stock deduction, UTR locks, class booking, plan-limit checks, role changes, audit logs. Block them in Firestore rules so a hacked client cannot do them. List every route with its auth rule in `docs/API.md`."

## Stage 3 — Firestore Security Rules + tests
"Write `firestore.rules` and a test suite using the Firebase Emulator. Tests must prove: a user of tenant A cannot read or write tenant B; member cannot read other members; receptionist cannot change settings or billing; trainer sees only assigned clients; `utrLocks` and `auditLogs` are server-write-only and immutable; users cannot edit their own `role` or `joinedTenants`. All tests must pass."

## Stage 4 — Money logic hardening
"Harden the UPI/UTR flow: (1) UTR must be exactly 12 digits; (2) lock inside a Firestore transaction together with the payment status change; (3) store amount, submitted time, approver, approval time; (4) invoice numbers sequential per tenant per day using a transaction counter; (5) approving twice must be idempotent; (6) rate limit UTR submissions per user and per IP; (7) reject UTRs older than a configurable window if the owner enables it; (8) show owners the warning 'Verify this UTR in your bank app before approving'. Write unit tests for double-approve, same UTR on two tenants, concurrent approvals."

## Stage 5 — Attendance integrity
"Server computes the Haversine distance from lat/lng sent by the client and ignores any client-sent distance. Enforce daily check-in limit, minimum interval between check-in and check-out, accuracy threshold (reject if GPS accuracy > 100m), and flag impossible jumps. The distance simulator slider must exist only when `import.meta.env.DEV` or a `VITE_ENABLE_SIMULATOR=true` flag is on, and must be completely absent in production builds. Add owner override: manual check-out and 'void check-in' with reason."

## Stage 6 — Plans, limits, trials, billing
"Enforce server-side: Starter max 75 active members, 2 AI plans/month; Pro features gated (store, GST export, RBAC, unlimited AI). Trial expiry locks writes after 14 days (read-only + upgrade banner). Add scheduled job that marks trials expired, sends reminders at day 10 and 13, and flags overdue SaaS renewals. Super-admin inspect mode: read/assist only, 30-minute session, every start/stop in audit log."

## Stage 7 — Identity, claim & privacy
"Member claim: verified email match or 6-digit code; code expires in 10 minutes, max 5 attempts, then lock for 1 hour. DPDP: consent checkbox + timestamp at signup (location, health/body data), Privacy Policy and Terms links, data export, account deletion that anonymizes personal fields but **retains GST invoices and payment records** (legal retention) with the name replaced by 'Deleted member'. Add `/terms`, `/privacy`, `/refund-policy`, `/contact` pages (use my text, placeholders marked clearly)."

## Stage 8 — Reliability & observability
"Add Sentry (client + server), structured logging, health endpoint, error boundaries per route, offline banner, retry with backoff on network calls, Firebase App Check, security headers (CSP, HSTS, X-Frame-Options), CORS allow-list, input validation with zod on every API route."

## Stage 9 — Automated tests
"Add Vitest unit tests (haversine, GST split, INR formatting, UTR validation, expiry math) and Playwright E2E: signup→onboarding→add member→record payment; member in-range/out-of-range check-in; duplicate UTR rejection; role route guarding; trial expiry lock; mobile screenshots. CI via GitHub Actions must run lint + tests on every push."

## Stage 10 — Performance & PWA
"Lazy-load per role, compress images, add manifest + service worker (cache app shell only, never cache API money responses), install prompt, Lighthouse ≥ 90 PWA, ≥ 85 performance on mid-range Android. Add Hindi translation for member app strings."

## Stage 11 — Deployment config
"Prepare deployment for staging and production: separate Firebase projects (`fixia-staging`, `fixia-prod`), env files per environment, Firestore indexes file, `firebase.json`, scheduled backups/PITR, budget alerts, and a `DEPLOY.md` with exact commands and a rollback procedure."

---

# PART B — DEPLOYMENT (simple path for a non-developer)

1. **Accounts:** GitHub, Firebase (Google Cloud), a domain (e.g. `fixia.in` from GoDaddy/Namecheap, ~₹700–1,200/yr), Sentry (free tier).
2. **Two Firebase projects:** `fixia-staging` and `fixia-prod`. Set Firestore region to **asia-south1 (Mumbai)** for speed and data-in-India comfort. Enable the Blaze (pay-as-you-go) plan, and **set a budget alert (e.g. ₹2,000)** immediately.
3. **Auth:** enable Email/Password + Google. Add your domain to authorized domains. Turn on email verification templates with your brand.
4. **Backend:** deploy the API as Cloud Run (or Vercel/Firebase Functions, whichever AI Studio produced). Put `GEMINI_API_KEY` and Firebase Admin key in Secret Manager / host env vars, never in code.
5. **Frontend:** Firebase Hosting or Vercel, with HTTPS (required for GPS and PWA). Point your domain, enable HSTS.
6. **Deploy rules & indexes:** `firebase deploy --only firestore:rules,firestore:indexes` — run the emulator tests first.
7. **Staging first:** run every test on staging with fake gym data. Only then promote to prod.
8. **Backups:** enable Firestore PITR or daily export to a Cloud Storage bucket.
9. **Monitoring:** Sentry alerts to your email/WhatsApp; free uptime monitor (UptimeRobot) on the health endpoint.
10. **Create your Super Admin** by setting the role manually in the console once; never expose a signup path to become super admin.

---

# PART C — GO-LIVE ORDER

| Phase | Time | What | Exit condition |
|---|---|---|---|
| Build | Weeks 1–4 | Stages 0–11 | All tests green on staging |
| Independent review | 1 week | Hire a freelance dev for 2–5 days to review rules, payment code, and run a basic security test | No critical findings open |
| Closed pilot | Weeks 5–8 | 2–3 friendly gyms, **free** or discounted, you visit in person | 4 weeks without data/money bugs |
| Soft launch | Weeks 9–12 | 10 paying gyms in your city | Retention + support load manageable |
| Scale | Month 4+ | City by city | — |

**Before charging money:** register a business (sole proprietorship/LLP/Pvt Ltd — ask a CA), get a business bank account and a business UPI VPA, decide GST registration with the CA, and publish Terms/Privacy/Refund pages.

---

# PART D — HOW YOU EARN

**Revenue model (from your pricing):** ₹4,999 one-time setup + ₹999/month per branch.

| Paying gyms | Monthly recurring (₹999) | One-time setup revenue |
|---|---|---|
| 10 | ₹9,990 | ₹49,990 |
| 50 | ₹49,950 | ₹2,49,950 |
| 100 | ₹99,900 | ₹4,99,900 |
| 300 | ₹2,99,700 | ₹14,99,700 |

*(Before GST, taxes, hosting and support costs. These are arithmetic, not predictions.)* Your main costs: Firebase/Cloud Run (small per gym), Gemini API (cap it), WhatsApp later, your time for onboarding/support.

**How to get your first 10 gyms**
1. Walk into 20 gyms in Mathura/Agra/Delhi-NCR with the demo on your phone. Owners buy from people they've met.
2. Offer the pilot gyms: free setup + 2 months free, in exchange for feedback, a testimonial, and referrals.
3. Pitch in rupees: "No ₹ commission, no turnstile hardware, GPS check-in, WhatsApp renewal reminders. Typical gym loses members at renewal; this chases them for you."
4. Demo the **Renewal Radar** and **Churn-risk** screens — these directly make the owner money.
5. Do the setup for them (3-minute club setup, import their member list from Excel). Onboarding friction is the #1 reason gym software fails.
6. Collect proof: "Gym X recovered ₹Y from expiring members in 30 days."
7. Channels: Instagram reels (owner-facing demos), local gym-owner WhatsApp/Facebook groups, trainers (they influence owners), gym equipment dealers as referral partners (give 1 month free or commission).

**Additional income later:** annual prepay discount (e.g. ₹9,999/yr), onboarding/data-import service, branded gym app/white-label tier, WhatsApp Business API add-on, supplement store partnerships, payment-gateway upsell (optional, for gyms wanting auto-reconciliation).

**Metrics to watch weekly:** trials started, trial→paid %, monthly churn %, check-ins per member, support tickets per gym, payments verified per day.

---

# PART E — HONEST RISKS TO WATCH
- Manual UTR verification creates owner workload and fraud risk; plan a gateway/auto-reconciliation add-on once you have 20+ gyms.
- GPS in a browser is not hardware-grade; position it as "easy attendance", not "tamper-proof".
- Money + health data = trust business. One data leak or wrong payment approval can end it. Prioritise tests and support over new features.
- Don't scale until pilot gyms are happy for a full month.
