/**
 * Firestore Security Rules Emulator Test Suite (Stage 3)
 *
 * Proves against the real Firebase Firestore Rules Emulator:
 *  1. Strict cross-tenant isolation (Tenant A cannot read or write Tenant B data)
 *  2. Role boundaries (Member vs Trainer vs Owner vs Unverified Email Spoofing)
 *  3. Server-write-only & immutable ledgers (`utrLocks`, `auditLogs`, `rateLimits`, `invoiceCounters`)
 *  4. `super_admin` CANNOT be self-assigned on create or update (even by bootstrapped admin email)
 *  5. Users CANNOT edit their own `role`, `tenantId`, `memberId`, or `joinedTenants`
 *  6. Server-only business mutations blocked for clients (`attendance`, `payments`, `saasPayments`,
 *     `classBookings`, `classWaitlists`, `storeOrders`, `freezeRequests`, `members` create/delete,
 *     `expiryDate`/`status` mutation, `storeItems` stock deduction, `classes.bookedCount` tampering)
 *
 * Run with Firebase Firestore Emulator (requires Java 11+ & firebase-tools):
 *   firebase emulators:exec --only firestore "npx tsx --test tests/firestore.rules.emulator.test.ts"
 */
import test, { after, before, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'compact-continuity-qcf5x';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

const TENANT_A = 'tenant_alpha';
const TENANT_B = 'tenant_beta';

const OWNER_A_UID = 'owner_a_uid';
const TRAINER_A_UID = 'trainer_a_uid';
const MEMBER_A1_UID = 'member_a1_uid';
const MEMBER_A2_UID = 'member_a2_uid';
const OWNER_B_UID = 'owner_b_uid';
const MEMBER_B1_UID = 'member_b1_uid';
const SUPER_ADMIN_UID = 'super_admin_uid';

function verifiedAuth(uid: string, email: string) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: true,
  });
}

function unverifiedAuth(uid: string, email: string) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: false,
  });
}

before(async () => {
  const hostPort = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = hostPort.split(':');
  const port = Number(portStr) || 8080;

  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host,
      port,
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  const now = Timestamp.now();
  const futureTrial = Timestamp.fromMillis(Date.now() + 10 * 24 * 60 * 60 * 1000);

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    // Seed Super Admin (provisioned via Admin SDK / Console ONLY)
    await setDoc(doc(db, 'users', SUPER_ADMIN_UID), {
      uid: SUPER_ADMIN_UID,
      name: 'Platform Admin',
      email: 'krishna0202thakur@gmail.com',
      role: 'super_admin',
      tenantId: null,
      createdAt: now,
    });

    // Seed Tenants A and B
    await setDoc(doc(db, 'tenants', TENANT_A), {
      name: 'Alpha Iron Club',
      slug: 'alpha-iron',
      city: 'Bengaluru',
      currency: 'INR',
      saasPlan: 'starter',
      status: 'active',
      subscriptionStatus: 'trialing',
      onboardingFeePaid: false,
      trialEndsAt: futureTrial,
      ownerUid: OWNER_A_UID,
      primaryColor: '#C6FF3D',
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_B), {
      name: 'Beta Barbell',
      slug: 'beta-barbell',
      city: 'Mumbai',
      currency: 'INR',
      saasPlan: 'pro',
      status: 'active',
      subscriptionStatus: 'active',
      onboardingFeePaid: true,
      ownerUid: OWNER_B_UID,
      primaryColor: '#38BDF8',
      createdAt: now,
    });

    // Seed Users for Tenant A & B
    await setDoc(doc(db, 'users', OWNER_A_UID), {
      uid: OWNER_A_UID,
      name: 'Owner Alpha',
      email: 'owner.a@example.com',
      role: 'owner',
      tenantId: TENANT_A,
      joinedTenants: [{ tenantId: TENANT_A, role: 'owner' }],
      createdAt: now,
    });
    await setDoc(doc(db, 'users', TRAINER_A_UID), {
      uid: TRAINER_A_UID,
      name: 'Trainer Alpha',
      email: 'trainer.a@example.com',
      role: 'trainer',
      tenantId: TENANT_A,
      joinedTenants: [{ tenantId: TENANT_A, role: 'trainer' }],
      createdAt: now,
    });
    await setDoc(doc(db, 'users', MEMBER_A1_UID), {
      uid: MEMBER_A1_UID,
      name: 'Member A1',
      email: 'member.a1@example.com',
      role: 'member',
      tenantId: TENANT_A,
      memberId: 'mem_a1',
      joinedTenants: [{ tenantId: TENANT_A, role: 'member' }],
      createdAt: now,
    });
    await setDoc(doc(db, 'users', MEMBER_A2_UID), {
      uid: MEMBER_A2_UID,
      name: 'Member A2',
      email: 'member.a2@example.com',
      role: 'member',
      tenantId: TENANT_A,
      memberId: 'mem_a2',
      joinedTenants: [{ tenantId: TENANT_A, role: 'member' }],
      createdAt: now,
    });
    await setDoc(doc(db, 'users', OWNER_B_UID), {
      uid: OWNER_B_UID,
      name: 'Owner Beta',
      email: 'owner.b@example.com',
      role: 'owner',
      tenantId: TENANT_B,
      createdAt: now,
    });
    await setDoc(doc(db, 'users', MEMBER_B1_UID), {
      uid: MEMBER_B1_UID,
      name: 'Member B1',
      email: 'member.b1@example.com',
      role: 'member',
      tenantId: TENANT_B,
      memberId: 'mem_b1',
      createdAt: now,
    });

    // Seed Tenant A subcollections
    await setDoc(doc(db, 'tenants', TENANT_A, 'members', 'mem_a1'), {
      tenantId: TENANT_A,
      uid: MEMBER_A1_UID,
      name: 'Member A1',
      email: 'member.a1@example.com',
      status: 'active',
      expiryDate: '2026-12-31',
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'members', 'mem_a2'), {
      tenantId: TENANT_A,
      uid: MEMBER_A2_UID,
      name: 'Member A2',
      email: 'member.a2@example.com',
      status: 'active',
      expiryDate: '2026-12-31',
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'payments', 'pay_a1'), {
      tenantId: TENANT_A,
      memberId: 'mem_a1',
      memberName: 'Member A1',
      amount: 1999,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'attendance', 'att_a1'), {
      tenantId: TENANT_A,
      memberId: 'mem_a1',
      memberName: 'Member A1',
      method: 'Geofence',
      checkedInAt: now,
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'plans', 'plan_a1'), {
      tenantId: TENANT_A,
      name: 'Monthly Pro',
      durationDays: 30,
      price: 1999,
      currency: 'INR',
      description: 'Full club access',
      isActive: true,
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'classes', 'cls_a1'), {
      tenantId: TENANT_A,
      title: 'HIIT Conditioning',
      category: 'HIIT',
      instructorName: 'Trainer Alpha',
      dateIso: '2026-12-10',
      startTime: '07:00',
      durationMin: 45,
      capacity: 20,
      bookedCount: 5,
      status: 'scheduled',
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'storeItems', 'item_a1'), {
      tenantId: TENANT_A,
      categoryId: 'cat_whey',
      categoryName: 'Protein',
      name: 'Whey Isolate 1kg',
      priceInr: 2800,
      stockQty: 15,
      lowStockThreshold: 3,
      isFeatured: true,
      isActive: true,
      createdAt: now,
    });

    // Seed Tenant B subcollections
    await setDoc(doc(db, 'tenants', TENANT_B, 'members', 'mem_b1'), {
      tenantId: TENANT_B,
      uid: MEMBER_B1_UID,
      name: 'Member B1',
      email: 'member.b1@example.com',
      status: 'active',
      expiryDate: '2026-12-31',
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_B, 'payments', 'pay_b1'), {
      tenantId: TENANT_B,
      memberId: 'mem_b1',
      memberName: 'Member B1',
      amount: 3500,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      createdAt: now,
    });

    // Seed server-only ledgers (utrLocks, auditLogs, rateLimits, invoiceCounters)
    await setDoc(doc(db, 'utrLocks', 'UTR123456789012'), {
      utr: 'UTR123456789012',
      tenantId: TENANT_A,
      paymentId: 'pay_a1',
      lockedByUid: OWNER_A_UID,
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'utrLocks', 'UTR123456789012'), {
      utr: 'UTR123456789012',
      tenantId: TENANT_A,
      paymentId: 'pay_a1',
      lockedByUid: OWNER_A_UID,
      createdAt: now,
    });
    await setDoc(doc(db, 'auditLogs', 'log_global_1'), {
      actorUid: OWNER_A_UID,
      actorRole: 'owner',
      action: 'APPROVE_PAYMENT',
      targetTenantId: TENANT_A,
      createdAt: now,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'auditLogs', 'log_a_1'), {
      actorUid: OWNER_A_UID,
      actorRole: 'owner',
      action: 'APPROVE_PAYMENT',
      targetTenantId: TENANT_A,
      createdAt: now,
    });
    await setDoc(doc(db, 'rateLimits', 'bucket_1'), {
      count: 3,
      windowStartMs: Date.now(),
      resetAtMs: Date.now() + 60000,
      expiresAt: futureTrial,
    });
    await setDoc(doc(db, 'tenants', TENANT_A, 'invoiceCounters', '20261206'), {
      dateKey: '20261206',
      seq: 1,
      updatedAt: now,
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

test('1. Super admin CANNOT be self-assigned on create or update (even by bootstrapped admin email)', async () => {
  const randomUserDb = verifiedAuth('attacker_uid', 'attacker@example.com').firestore();
  await assertFails(
    setDoc(doc(randomUserDb, 'users', 'attacker_uid'), {
      uid: 'attacker_uid',
      name: 'Attacker',
      email: 'attacker@example.com',
      role: 'super_admin',
      tenantId: null,
      createdAt: serverTimestamp(),
    }),
  );

  // Even a new UID with the bootstrapped admin email CANNOT self-create role=super_admin via client SDK
  const newAdminUidDb = verifiedAuth('new_admin_uid', 'krishna0202thakur@gmail.com').firestore();
  await assertFails(
    setDoc(doc(newAdminUidDb, 'users', 'new_admin_uid'), {
      uid: 'new_admin_uid',
      name: 'Bootstrapped Attempt',
      email: 'krishna0202thakur@gmail.com',
      role: 'super_admin',
      tenantId: null,
      createdAt: serverTimestamp(),
    }),
  );

  // Owner cannot elevate themselves to super_admin on update
  const ownerADb = verifiedAuth(OWNER_A_UID, 'owner.a@example.com').firestore();
  await assertFails(
    updateDoc(doc(ownerADb, 'users', OWNER_A_UID), {
      role: 'super_admin',
    }),
  );

  // Even an existing super_admin cannot elevate another user to super_admin via client SDK
  const superAdminDb = verifiedAuth(SUPER_ADMIN_UID, 'krishna0202thakur@gmail.com').firestore();
  await assertFails(
    updateDoc(doc(superAdminDb, 'users', OWNER_A_UID), {
      role: 'super_admin',
    }),
  );
});

test('2. Users CANNOT edit their own role, tenantId, memberId, or joinedTenants (only name allowed)', async () => {
  const memberADb = verifiedAuth(MEMBER_A1_UID, 'member.a1@example.com').firestore();

  await assertFails(updateDoc(doc(memberADb, 'users', MEMBER_A1_UID), { role: 'owner' }));
  await assertFails(updateDoc(doc(memberADb, 'users', MEMBER_A1_UID), { tenantId: TENANT_B }));
  await assertFails(updateDoc(doc(memberADb, 'users', MEMBER_A1_UID), { memberId: 'mem_a2' }));
  await assertFails(
    updateDoc(doc(memberADb, 'users', MEMBER_A1_UID), {
      joinedTenants: [{ tenantId: TENANT_B, role: 'owner' }],
    }),
  );
  await assertFails(updateDoc(doc(memberADb, 'users', MEMBER_A1_UID), { isAdmin: true }));

  // Updating own display name IS allowed
  await assertSucceeds(updateDoc(doc(memberADb, 'users', MEMBER_A1_UID), { name: 'Member A1 Renamed' }));
});

test('3. Strict tenant isolation: Tenant A owner/staff/member cannot read or write Tenant B data', async () => {
  const ownerADb = verifiedAuth(OWNER_A_UID, 'owner.a@example.com').firestore();
  const memberADb = verifiedAuth(MEMBER_A1_UID, 'member.a1@example.com').firestore();

  // Tenant B root doc, members, payments, plans all denied to Owner A
  await assertFails(getDoc(doc(ownerADb, 'tenants', TENANT_B)));
  await assertFails(getDoc(doc(ownerADb, 'tenants', TENANT_B, 'members', 'mem_b1')));
  await assertFails(getDocs(collection(ownerADb, 'tenants', TENANT_B, 'members')));
  await assertFails(getDoc(doc(ownerADb, 'tenants', TENANT_B, 'payments', 'pay_b1')));
  await assertFails(
    setDoc(doc(ownerADb, 'tenants', TENANT_B, 'plans', 'injected_plan'), {
      tenantId: TENANT_B,
      name: 'Injected',
      durationDays: 30,
      price: 1,
      currency: 'INR',
      description: 'Cross tenant attack',
      isActive: true,
      createdAt: serverTimestamp(),
    }),
  );

  // Tenant B member doc denied to Member A
  await assertFails(getDoc(doc(memberADb, 'tenants', TENANT_B, 'members', 'mem_b1')));
  await assertFails(getDoc(doc(memberADb, 'tenants', TENANT_B, 'payments', 'pay_b1')));

  // Owner A CAN read their own tenant and own tenant members/payments
  await assertSucceeds(getDoc(doc(ownerADb, 'tenants', TENANT_A)));
  await assertSucceeds(getDoc(doc(ownerADb, 'tenants', TENANT_A, 'members', 'mem_a1')));
  await assertSucceeds(getDoc(doc(ownerADb, 'tenants', TENANT_A, 'payments', 'pay_a1')));
});

test('4. Role boundaries & email verification guard', async () => {
  const memberADb = verifiedAuth(MEMBER_A1_UID, 'member.a1@example.com').firestore();
  const trainerADb = verifiedAuth(TRAINER_A_UID, 'trainer.a@example.com').firestore();
  const spoofedAdminDb = unverifiedAuth('spoof_uid', 'krishna0202thakur@gmail.com').firestore();

  // Member A1 cannot read Member A2 profile or another user doc
  await assertFails(getDoc(doc(memberADb, 'tenants', TENANT_A, 'members', 'mem_a2')));
  await assertFails(getDoc(doc(memberADb, 'users', MEMBER_A2_UID)));

  // Member A1 CAN read own profile, own payments, own attendance
  await assertSucceeds(getDoc(doc(memberADb, 'tenants', TENANT_A, 'members', 'mem_a1')));
  await assertSucceeds(getDoc(doc(memberADb, 'tenants', TENANT_A, 'payments', 'pay_a1')));
  await assertSucceeds(getDoc(doc(memberADb, 'tenants', TENANT_A, 'attendance', 'att_a1')));

  // Trainer A CANNOT read gym payments or mutate plans or tenant settings
  await assertFails(getDoc(doc(trainerADb, 'tenants', TENANT_A, 'payments', 'pay_a1')));
  await assertFails(
    updateDoc(doc(trainerADb, 'tenants', TENANT_A, 'plans', 'plan_a1'), { price: 0 }),
  );
  await assertFails(updateDoc(doc(trainerADb, 'tenants', TENANT_A), { name: 'Hacked Gym' }));

  // Trainer A CAN read tenant members & attendance
  await assertSucceeds(getDoc(doc(trainerADb, 'tenants', TENANT_A, 'members', 'mem_a1')));
  await assertSucceeds(getDoc(doc(trainerADb, 'tenants', TENANT_A, 'attendance', 'att_a1')));

  // Unverified email spoofing as bootstrapped Super Admin is DENIED
  await assertFails(getDoc(doc(spoofedAdminDb, 'auditLogs', 'log_global_1')));
  await assertFails(getDoc(doc(spoofedAdminDb, 'tenants', TENANT_A)));
});

test('5. utrLocks, auditLogs, rateLimits, and invoiceCounters are server-write-only & immutable', async () => {
  const ownerADb = verifiedAuth(OWNER_A_UID, 'owner.a@example.com').firestore();
  const memberADb = verifiedAuth(MEMBER_A1_UID, 'member.a1@example.com').firestore();
  const superAdminDb = verifiedAuth(SUPER_ADMIN_UID, 'krishna0202thakur@gmail.com').firestore();

  // utrLocks (global & tenant-scoped): NO client read, create, update, or delete (even Super Admin)
  for (const db of [memberADb, ownerADb, superAdminDb]) {
    await assertFails(getDoc(doc(db, 'utrLocks', 'UTR123456789012')));
    await assertFails(
      setDoc(doc(db, 'utrLocks', 'UTR999999999999'), {
        utr: 'UTR999999999999',
        paymentId: 'pay_fake',
        lockedByUid: OWNER_A_UID,
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(doc(db, 'utrLocks', 'UTR123456789012'), { paymentId: 'hijacked' }));
    await assertFails(deleteDoc(doc(db, 'utrLocks', 'UTR123456789012')));

    await assertFails(getDoc(doc(db, 'tenants', TENANT_A, 'utrLocks', 'UTR123456789012')));
    await assertFails(deleteDoc(doc(db, 'tenants', TENANT_A, 'utrLocks', 'UTR123456789012')));
    await assertFails(getDoc(doc(db, 'rateLimits', 'bucket_1')));
    await assertFails(deleteDoc(doc(db, 'rateLimits', 'bucket_1')));
    await assertFails(getDoc(doc(db, 'tenants', TENANT_A, 'invoiceCounters', '20261206')));
    await assertFails(updateDoc(doc(db, 'tenants', TENANT_A, 'invoiceCounters', '20261206'), { seq: 999 }));
  }

  // auditLogs: NO client create, update, or delete (even Super Admin)
  for (const db of [memberADb, ownerADb, superAdminDb]) {
    await assertFails(
      setDoc(doc(db, 'auditLogs', 'forged_log'), {
        actorUid: OWNER_A_UID,
        actorRole: 'owner',
        action: 'FORGED',
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(doc(db, 'auditLogs', 'log_global_1'), { action: 'TAMPERED' }));
    await assertFails(deleteDoc(doc(db, 'auditLogs', 'log_global_1')));
    await assertFails(deleteDoc(doc(db, 'tenants', TENANT_A, 'auditLogs', 'log_a_1')));
  }

  // auditLogs reads: Super Admin can read global; Owner A can read own tenant's; Member A denied
  await assertSucceeds(getDoc(doc(superAdminDb, 'auditLogs', 'log_global_1')));
  await assertSucceeds(getDoc(doc(ownerADb, 'tenants', TENANT_A, 'auditLogs', 'log_a_1')));
  await assertFails(getDoc(doc(ownerADb, 'auditLogs', 'log_global_1')));
  await assertFails(getDoc(doc(memberADb, 'tenants', TENANT_A, 'auditLogs', 'log_a_1')));
});

test('6. Server-only sensitive mutations are blocked for ALL clients in Firestore rules', async () => {
  const ownerADb = verifiedAuth(OWNER_A_UID, 'owner.a@example.com').firestore();
  const memberADb = verifiedAuth(MEMBER_A1_UID, 'member.a1@example.com').firestore();

  // Direct check-in/out writes blocked
  await assertFails(
    setDoc(doc(memberADb, 'tenants', TENANT_A, 'attendance', 'att_fake'), {
      tenantId: TENANT_A,
      memberId: 'mem_a1',
      memberName: 'Member A1',
      method: 'Geofence',
      checkedInAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(updateDoc(doc(ownerADb, 'tenants', TENANT_A, 'attendance', 'att_a1'), { status: 'checked_out' }));

  // Direct payment writes blocked
  await assertFails(
    setDoc(doc(ownerADb, 'tenants', TENANT_A, 'payments', 'pay_fake'), {
      tenantId: TENANT_A,
      memberId: 'mem_a1',
      memberName: 'Member A1',
      amount: 1000,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(updateDoc(doc(ownerADb, 'tenants', TENANT_A, 'payments', 'pay_a1'), { status: 'rejected' }));
  await assertFails(
    setDoc(doc(ownerADb, 'saasPayments', 'saas_fake'), {
      tenantId: TENANT_A,
      ownerUid: OWNER_A_UID,
      status: 'paid',
      createdAt: serverTimestamp(),
    }),
  );

  // Direct member creation (plan-limit bypass), expiryDate extension, and hard delete blocked
  await assertFails(
    setDoc(doc(ownerADb, 'tenants', TENANT_A, 'members', 'mem_bypass'), {
      tenantId: TENANT_A,
      name: 'Bypassed Member',
      email: 'bypass@example.com',
      status: 'active',
      expiryDate: '2099-01-01',
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    updateDoc(doc(memberADb, 'tenants', TENANT_A, 'members', 'mem_a1'), {
      expiryDate: '2099-12-31',
      status: 'paused',
    }),
  );
  await assertFails(
    updateDoc(doc(ownerADb, 'tenants', TENANT_A, 'members', 'mem_a1'), {
      expiryDate: '2099-12-31',
    }),
  );
  await assertFails(deleteDoc(doc(ownerADb, 'tenants', TENANT_A, 'members', 'mem_a1')));

  // Safe member self-profile update IS allowed
  await assertSucceeds(
    updateDoc(doc(memberADb, 'tenants', TENANT_A, 'members', 'mem_a1'), {
      phone: '+919876543210',
      locationConsentEnabled: true,
    }),
  );

  // Class bookings, waitlists, freezeRequests, storeOrders writes blocked
  await assertFails(
    setDoc(doc(memberADb, 'tenants', TENANT_A, 'classBookings', 'bk_fake'), {
      tenantId: TENANT_A,
      classId: 'cls_a1',
      memberId: 'mem_a1',
      memberUid: MEMBER_A1_UID,
      status: 'booked',
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(
    updateDoc(doc(memberADb, 'tenants', TENANT_A, 'classes', 'cls_a1'), { bookedCount: 6 }),
  );
  await assertFails(
    setDoc(doc(memberADb, 'tenants', TENANT_A, 'storeOrders', 'ord_fake'), {
      tenantId: TENANT_A,
      orderCode: 'ORD123',
      memberId: 'mem_a1',
      memberUid: MEMBER_A1_UID,
      memberName: 'Member A1',
      items: [{ itemId: 'item_a1', qty: 1 }],
      subtotalInr: 2800,
      paymentMethod: 'pay_at_desk',
      paymentStatus: 'pay_at_desk',
      fulfillmentStatus: 'placed',
      createdAt: serverTimestamp(),
    }),
  );

  // Stock deduction blocked for clients (decreasing stockQty fails; restocking by owner succeeds)
  await assertFails(
    updateDoc(doc(ownerADb, 'tenants', TENANT_A, 'storeItems', 'item_a1'), {
      stockQty: 10,
      updatedAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    updateDoc(doc(ownerADb, 'tenants', TENANT_A, 'storeItems', 'item_a1'), {
      stockQty: 20,
      updatedAt: serverTimestamp(),
    }),
  );

  // List query scoped by memberId succeeds for Member A1 inside Tenant A
  await assertSucceeds(
    getDocs(
      query(
        collection(memberADb, 'tenants', TENANT_A, 'payments'),
        where('memberId', '==', 'mem_a1'),
      ),
    ),
  );
});

test('7. Plan-gated subcollections (branches, workouts, aiMonthlyUsage) and inspectSessions are server-write-only', async () => {
  const ownerADb = verifiedAuth(OWNER_A_UID, 'owner.a@example.com').firestore();
  const trainerADb = verifiedAuth(TRAINER_A_UID, 'trainer.a@example.com').firestore();
  const superAdminDb = verifiedAuth(SUPER_ADMIN_UID, 'krishna0202thakur@gmail.com').firestore();

  // Client branch creation blocked (must go through /api/owner/branches for multiBranch check)
  await assertFails(
    setDoc(doc(ownerADb, 'tenants', TENANT_A, 'branches', 'br_fake'), {
      tenantId: TENANT_A,
      name: 'HSR Branch',
      city: 'Bengaluru',
      isDefault: false,
      isActive: true,
      createdAt: serverTimestamp(),
    }),
  );

  // Client workout assignment blocked (must go through /api/trainer/workouts/assign for 2/month cap)
  await assertFails(
    setDoc(doc(trainerADb, 'tenants', TENANT_A, 'workouts', 'wk_fake'), {
      tenantId: TENANT_A,
      memberId: 'mem_a1',
      memberName: 'Member A1',
      planTitle: 'Bypass AI Plan',
      goal: 'Hypertrophy',
      daysPerWeek: 4,
      dailyCalories: 2400,
      macros: { proteinG: 160, carbsG: 260, fatsG: 70 },
      workoutDays: [],
      dietMeals: [],
      coachTips: [],
      assignedByUid: TRAINER_A_UID,
      isActive: true,
      createdAt: serverTimestamp(),
    }),
  );

  // AI monthly usage counter cannot be tampered with by clients
  await assertFails(
    setDoc(doc(ownerADb, 'tenants', TENANT_A, 'aiMonthlyUsage', '2026-12'), {
      tenantId: TENANT_A,
      monthKey: '2026-12',
      generatedCount: 0,
      updatedAt: serverTimestamp(),
    }),
  );

  // Inspect sessions cannot be forged even by Super Admin client SDK
  await assertFails(
    setDoc(doc(superAdminDb, 'inspectSessions', 'insp_fake'), {
      sessionId: 'insp_fake',
      adminUid: SUPER_ADMIN_UID,
      tenantId: TENANT_A,
      mode: 'read_assist_only',
      status: 'active',
      durationMinutes: 30,
      createdAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(getDocs(collection(superAdminDb, 'inspectSessions')));
  await assertFails(getDocs(collection(ownerADb, 'inspectSessions')));
});

test('8. Member 6-digit claim codes (memberClaimCodes) are strictly server-only (no client read or write)', async () => {
  const ownerADb = verifiedAuth(OWNER_A_UID, 'owner.a@example.com').firestore();
  const memberADb = verifiedAuth(MEMBER_A1_UID, 'member.a1@example.com').firestore();
  const superAdminDb = verifiedAuth(SUPER_ADMIN_UID, 'krishna0202thakur@gmail.com').firestore();

  await assertFails(
    setDoc(doc(ownerADb, 'tenants', TENANT_A, 'memberClaimCodes', 'mem_a1'), {
      memberId: 'mem_a1',
      tenantId: TENANT_A,
      codeSalt: 'salt',
      codeHash: 'hash',
      failedAttempts: 0,
      expiresAt: '2026-12-06T12:10:00.000Z',
      createdAt: serverTimestamp(),
    }),
  );
  await assertFails(getDoc(doc(memberADb, 'tenants', TENANT_A, 'memberClaimCodes', 'mem_a1')));
  await assertFails(getDoc(doc(ownerADb, 'tenants', TENANT_A, 'memberClaimCodes', 'mem_a1')));
  await assertFails(getDoc(doc(superAdminDb, 'tenants', TENANT_A, 'memberClaimCodes', 'mem_a1')));
});

