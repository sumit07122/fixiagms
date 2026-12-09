import fs from 'node:fs';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

/**
 * One-time production reset script to clear all existing demo gyms, tenant
 * subcollections, onboarding inquiries, claim invites, and non-super-admin users.
 *
 * Usage:
 *   FIREBASE_SERVICE_ACCOUNT_JSON='{"project_id":...}' node scripts/wipe-demo-gyms.mjs --confirm
 */

if (!process.argv.includes('--confirm')) {
  console.error('Refusing to run destructive wipe without --confirm flag.');
  process.exit(1);
}

const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (!rawSa && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS first.');
  process.exit(1);
}

if (!getApps().length) {
  if (rawSa) {
    initializeApp({ credential: cert(JSON.parse(rawSa)) });
  } else {
    initializeApp();
  }
}

const app = getApps()[0];
const appletCfg = JSON.parse(
  fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'),
);
const db = appletCfg.firestoreDatabaseId
  ? getFirestore(app, appletCfg.firestoreDatabaseId)
  : getFirestore(app);

async function clearCollection(colName, filterFn) {
  const snap = await db.collection(colName).get();
  let deleted = 0;
  for (const docSnap of snap.docs) {
    if (filterFn && !filterFn(docSnap)) continue;
    await db.recursiveDelete(docSnap.ref);
    deleted += 1;
  }
  console.log(`${colName}: deleted ${deleted} doc(s)`);
}

async function main() {
  await clearCollection('tenants');
  await clearCollection('tenantSlugs');
  await clearCollection('staffInviteCodes');
  await clearCollection('utrLocks');
  await clearCollection('rateLimits');
  await clearCollection('saasPayments');
  await clearCollection('onboardingInquiries');
  await clearCollection('ownerClaimInvites');
  await clearCollection('auditLogs');
  await clearCollection('inspectSessions');
  await clearCollection('users', (docSnap) => docSnap.data()?.role !== 'super_admin');
  console.log('Firestore cleanup complete. Super Admin user & platformConfig preserved.');
}

main().catch((err) => {
  console.error('Wipe failed:', err);
  process.exit(1);
});
