# Fixia GymOS — Staging & Production Deployment Runbook (`DEPLOY.md`)

This runbook provides the exact commands to provision, verify, deploy, back up, monitor, and roll back **Fixia GymOS** across **`fixia-staging`** and **`fixia-prod`** in **Mumbai (`asia-south1` / `bom1`)**.

---

## 1. Environment & Project Matrix

| Environment | Firebase Project Alias (`.firebaserc`) | Project ID | Region | Domain | Env Template |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **AI Studio Dev** | `default` | `compact-continuity-qcf5x` | `asia-east1` | AI Studio Preview | `.env.example` |
| **Staging** | `staging` | `fixia-staging` | `asia-south1` (Mumbai) | `https://staging.gms.fixia.in` | `.env.staging.example` |
| **Production** | `prod` | `fixia-prod` | `asia-south1` (Mumbai) | `https://gms.fixia.in` | `.env.production.example` |

### Critical Security Rules for Production (`fixia-prod`)
- **Never prefix private secrets with `VITE_`** (`GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `CASHFREE_SECRET_KEY`, `UPI_GATEWAY_SECRET`, `BIOMETRIC_BRIDGE_SECRET`).
- Set `VITE_ENABLE_SIMULATOR="false"` so the GPS distance simulator is completely stripped from production bundles.
- Set `FIREBASE_APP_CHECK_ENFORCE="true"` and `RATE_LIMIT_FAIL_CLOSED="true"`.

---

## 2. One-Time Cloud Setup (Firebase, PITR Backups & ₹2,000 Budget Alert)

### 2.1 Provision Firebase Projects in `asia-south1` (Mumbai)
```bash
# Authenticate CLI tools
firebase login
gcloud auth login

# Verify project aliases in .firebaserc
firebase projects:list
```

1. In the Firebase Console, create **`fixia-staging`** and **`fixia-prod`** on the **Blaze (pay-as-you-go)** plan.
2. Provision Cloud Firestore in **`asia-south1` (Mumbai)**.
3. Enable **Authentication → Email/Password** and **Google Sign-In**, add `staging.gms.fixia.in` and `gms.fixia.in` to Authorized Domains, and enable Email Verification templates.
4. Enable **Firebase App Check (reCAPTCHA v3)** and copy the site key into `VITE_FIREBASE_APP_CHECK_SITE_KEY`.

### 2.2 Enable Point-in-Time Recovery (PITR), Daily Backups & ₹2,000 Budget Alert
Run the included setup script for both projects:
```bash
# Enable 7-day PITR, 14-day daily managed backups, and ₹2,000/month budget alert (50%, 80%, 100%)
BILLING_ACCOUNT_ID="012345-6789AB-CDEF01" bash scripts/setup-gcp-backups-and-budget.sh fixia-staging
BILLING_ACCOUNT_ID="012345-6789AB-CDEF01" bash scripts/setup-gcp-backups-and-budget.sh fixia-prod

# Verify PITR and backup schedule status
gcloud firestore databases describe --project=fixia-prod --database="(default)"
gcloud firestore backups schedules list --project=fixia-prod --database="(default)"
```

### 2.3 Store Secrets in Google Cloud Secret Manager (or Vercel Encrypted Env)
```bash
# Store server-side secrets in GCP Secret Manager for fixia-prod
printf '%s' "${GEMINI_API_KEY}" | gcloud secrets create GEMINI_API_KEY --data-file=- --project=fixia-prod
gcloud secrets create FIREBASE_SERVICE_ACCOUNT_JSON --data-file=./service-account-prod.json --project=fixia-prod
```

---

## 3. Pre-Deployment Verification Gate (Mandatory Before Every Deploy)

Never deploy to staging or production unless all five checks pass with exit code `0`:

```bash
# 1. Install locked dependencies
bun install --frozen-lockfile

# 2. TypeScript & Firestore security rules static check
npm run lint
npm run lint:rules

# 3. Vitest core business logic + Node server authority/security tests
npm run test:unit
npm run test:server

# 4. Production build + bundle hygiene check (verifies zero leaked secrets or dev simulator)
npm run build
! grep -rnE "VITE_GEMINI_API_KEY|FIREBASE_SERVICE_ACCOUNT_JSON|__test_crash|DevSeed" dist/
```

---

## 4. Step-by-Step Deployment Commands

### Step A: Deploy to Staging (`fixia-staging`) First
```bash
# 1. Deploy Firestore Security Rules & Composite Indexes to fixia-staging
firebase use staging
firebase deploy --only firestore:rules,firestore:indexes --project staging

# 2. Deploy Application (Path 1: Vercel Preview in Mumbai bom1)
vercel deploy --env-file .env.staging

# OR (Path 2: Google Cloud Run asia-south1 + Firebase Hosting)
gcloud run deploy fixia-gymos-api \
  --source . \
  --project fixia-staging \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars="NODE_ENV=production,FIREBASE_PROJECT_ID=fixia-staging,PUBLIC_APP_URL=https://staging.gms.fixia.in" \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,FIREBASE_SERVICE_ACCOUNT_JSON=FIREBASE_SERVICE_ACCOUNT_JSON:latest"

firebase deploy --only hosting --project staging

# 3. Smoke-test Staging health endpoint
curl -fsS https://staging.gms.fixia.in/api/health
```

### Step B: Promote to Production (`fixia-prod`)
Only promote after staging E2E flows (signup, 6-digit claim code, GPS check-in, UTR approval, and Hindi PWA toggle) are verified:

```bash
# 1. Tag the release in git for deterministic rollback
git tag -a "v$(date +%Y.%m.%d-%H%M)" -m "Production release"
git push origin --tags

# 2. Deploy Firestore Security Rules & Composite Indexes to fixia-prod
firebase use prod
firebase deploy --only firestore:rules,firestore:indexes --project prod

# 3. Deploy Production Application (Path 1: Vercel Production in Mumbai bom1)
vercel deploy --prod

# OR (Path 2: Google Cloud Run asia-south1 + Firebase Hosting)
gcloud run deploy fixia-gymos-api \
  --source . \
  --project fixia-prod \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars="NODE_ENV=production,FIREBASE_PROJECT_ID=fixia-prod,PUBLIC_APP_URL=https://gms.fixia.in,FIREBASE_APP_CHECK_ENFORCE=true,RATE_LIMIT_FAIL_CLOSED=true" \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,FIREBASE_SERVICE_ACCOUNT_JSON=FIREBASE_SERVICE_ACCOUNT_JSON:latest"

firebase deploy --only hosting --project prod

# 4. Verify Production health endpoint & security headers
curl -fsSI https://gms.fixia.in/api/health
```

---

## 5. Super-Admin Bootstrap (One-Time Console Step)

Never expose a public signup path to become `super_admin`. Bootstrap your Super Admin account once:
1. Sign in at `https://gms.fixia.in/login` with your verified owner email (e.g. `krishna0202thakur@gmail.com`).
2. Open **Firebase Console → `fixia-prod` → Firestore Database → `users/{uid}`**.
3. Set `"role": "super_admin"` on that document.

---

## 6. Emergency Rollback Procedures

If Sentry alerts or uptime checks (`GET /api/health`) report an incident after a release, execute the matching rollback immediately:

### 6.1 Application & API Rollback (< 60 seconds)

**If deployed on Vercel (`bom1`):**
```bash
# List recent production deployments and roll back to the previous healthy deployment ID
vercel list --prod
vercel rollback <PREVIOUS_DEPLOYMENT_URL_OR_ID> --yes
```

**If deployed on Cloud Run + Firebase Hosting (`asia-south1`):**
```bash
# 1. Shift 100% of Cloud Run API traffic back to the previous revision
gcloud run revisions list --service=fixia-gymos-api --region=asia-south1 --project=fixia-prod
gcloud run services update-traffic fixia-gymos-api \
  --region=asia-south1 \
  --project=fixia-prod \
  --to-revisions=<PREVIOUS_REVISION_NAME>=100

# 2. Roll back Firebase Hosting static bundle to the previous release tag
git checkout <PREVIOUS_GIT_TAG>
npm run build
firebase deploy --only hosting --project prod
```

### 6.2 Firestore Security Rules Rollback
```bash
# Check out the last known-good git tag and redeploy firestore.rules immediately
git checkout <PREVIOUS_GIT_TAG> -- firestore.rules firestore.indexes.json
npm run lint:rules
firebase deploy --only firestore:rules,firestore:indexes --project prod
```

### 6.3 Firestore Database Point-in-Time Recovery (PITR) & Backup Restore
If a bad migration or operator error corrupts data, restore from PITR (any timestamp within the last 7 days) or a daily managed backup into a recovery database first:

```bash
# Option A: Restore from a daily managed backup snapshot
gcloud firestore backups list --project=fixia-prod --location=asia-south1
gcloud firestore databases restore \
  --project=fixia-prod \
  --source-backup="projects/fixia-prod/locations/asia-south1/backups/<BACKUP_ID>" \
  --destination-database="fixia-prod-recovery"

# Option B: Export a manual snapshot to Cloud Storage before any major data operation
gcloud firestore export "gs://fixia-prod-firestore-backups/manual-$(date +%Y%m%d-%H%M)" \
  --project=fixia-prod \
  --database="(default)"
```
