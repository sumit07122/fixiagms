#!/usr/bin/env bash
# ==============================================================================
# Fixia GymOS — Automated Firestore PITR, Daily Scheduled Backups & Budget Alert
# Usage:
#   BILLING_ACCOUNT_ID="012345-6789AB-CDEF01" bash scripts/setup-gcp-backups-and-budget.sh fixia-prod
#   BILLING_ACCOUNT_ID="012345-6789AB-CDEF01" bash scripts/setup-gcp-backups-and-budget.sh fixia-staging
# ==============================================================================
set -euo pipefail

PROJECT_ID="${1:-fixia-prod}"
REGION="${REGION:-asia-south1}"
DATABASE_ID="${DATABASE_ID:-(default)}"
BACKUP_BUCKET="gs://${PROJECT_ID}-firestore-backups"
RETENTION_SECONDS="${RETENTION_SECONDS:-1209600}" # 14 days (14 * 86400)
BUDGET_AMOUNT_INR="${BUDGET_AMOUNT_INR:-2000}"

echo "==> [1/4] Enabling Point-in-Time Recovery (PITR) on ${PROJECT_ID} (${DATABASE_ID})..."
gcloud firestore databases update \
  --project="${PROJECT_ID}" \
  --database="${DATABASE_ID}" \
  --enable-pitr

echo "==> [2/4] Creating daily managed backup schedule (14-day retention) in ${REGION}..."
gcloud firestore backups schedules create \
  --project="${PROJECT_ID}" \
  --database="${DATABASE_ID}" \
  --recurrence=daily \
  --retention="${RETENTION_SECONDS}s" || echo "Daily backup schedule already exists."

echo "==> [3/4] Provisioning regional Cloud Storage archive bucket (${BACKUP_BUCKET}) in ${REGION}..."
gcloud storage buckets create "${BACKUP_BUCKET}" \
  --project="${PROJECT_ID}" \
  --location="${REGION}" \
  --uniform-bucket-level-access || echo "Bucket ${BACKUP_BUCKET} already exists."

if [[ -n "${BILLING_ACCOUNT_ID:-}" ]]; then
  echo "==> [4/4] Creating ₹${BUDGET_AMOUNT_INR}/month GCP Budget Alert (50%, 80%, 100% thresholds)..."
  gcloud billing budgets create \
    --billing-account="${BILLING_ACCOUNT_ID}" \
    --display-name="${PROJECT_ID}-monthly-inr-${BUDGET_AMOUNT_INR}-guard" \
    --budget-amount="${BUDGET_AMOUNT_INR}INR" \
    --filter-projects="projects/${PROJECT_ID}" \
    --threshold-rule=percent=0.5 \
    --threshold-rule=percent=0.8 \
    --threshold-rule=percent=1.0
else
  echo "==> [4/4] Skipping budget creation (set BILLING_ACCOUNT_ID=XXXXXX-XXXXXX-XXXXXX to run)."
fi

echo "==> Completed PITR, backup schedule, and budget setup for ${PROJECT_ID}."
