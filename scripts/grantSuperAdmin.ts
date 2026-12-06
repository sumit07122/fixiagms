/**
 * Admin-SDK-only CLI utility to grant `role: 'super_admin'` to a verified Firebase Auth user.
 *
 * Security invariant:
 * - No client code, Firestore rule, or HTTP API route may ever grant `super_admin`.
 * - Run manually by an infrastructure operator with Firebase Admin credentials:
 *     npx tsx scripts/grantSuperAdmin.ts <email>
 */
import 'dotenv/config';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminApp, getAdminDb } from '../src/server/firebaseAdmin.js';

async function main() {
  const emailArg = process.argv[2]?.trim().toLowerCase();
  if (!emailArg || !emailArg.includes('@')) {
    console.error('Usage: npx tsx scripts/grantSuperAdmin.ts <verified-user-email>');
    process.exit(1);
  }

  const auth = getAuth(getAdminApp());
  const db = getAdminDb();

  const userRecord = await auth.getUserByEmail(emailArg);
  if (!userRecord.emailVerified) {
    console.error(`Refusing to grant super_admin: email ${emailArg} is not verified.`);
    process.exit(1);
  }

  const userRef = db.collection('users').doc(userRecord.uid);
  const existing = await userRef.get();
  const now = Timestamp.now();

  if (existing.exists) {
    await userRef.update({
      role: 'super_admin',
      tenantId: null,
      memberId: null,
    });
  } else {
    await userRef.set({
      uid: userRecord.uid,
      name: userRecord.displayName || emailArg.split('@')[0] || 'Platform Admin',
      email: userRecord.email || emailArg,
      role: 'super_admin',
      tenantId: null,
      createdAt: now,
    });
  }

  await db.collection('auditLogs').add({
    actorUid: 'admin-sdk-cli',
    actorEmail: null,
    actorRole: 'super_admin',
    action: 'GRANT_SUPER_ADMIN_CLI',
    targetTenantId: null,
    targetEntityId: userRecord.uid,
    details: { email: emailArg },
    createdAt: now,
  });

  console.log(`Granted super_admin to ${emailArg} (uid=${userRecord.uid}).`);
}

main().catch((err) => {
  console.error('Failed to grant super_admin:', err);
  process.exit(1);
});
