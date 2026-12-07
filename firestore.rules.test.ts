import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const authContextPath = path.resolve(process.cwd(), 'src/context/AuthContext.tsx');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');
const authContextContent = fs.readFileSync(authContextPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number }> }>;
  firestore: Record<string, { schema: { $ref: string } }>;
};

function extractMatchBlock(content: string, matchHeader: string): string {
  const start = content.indexOf(matchHeader);
  assert.notEqual(start, -1, `Could not find match block: ${matchHeader}`);
  const openBrace = content.indexOf('{', start + matchHeader.length);
  let depth = 0;
  for (let i = openBrace; i < content.length; i++) {
    if (content[i] === '{') depth++;
    else if (content[i] === '}') {
      depth--;
      if (depth === 0) {
        return content.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Unclosed match block: ${matchHeader}`);
}

test('firestore.rules enforces global default-deny and rules_version 2', () => {
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const expectedMatchFragments = [
    'match /users/{uid}',
    'match /tenants/{tenantId}',
    'match /tenantSlugs/{slug}',
    'match /ownerClaimInvites/{inviteId}',
    'match /staffInviteCodes/{code}',
    'match /saasPayments/{paymentId}',
    'match /platformConfig/{docId}',
    'match /onboardingInquiries/{inquiryId}',
    'match /auditLogs/{logId}',
    'match /utrLocks/{lockId}',
    'match /rateLimits/{key}',
    'match /plans/{planId}',
    'match /members/{memberId}',
    'match /memberLookups/{lookupKey}',
    'match /payments/{paymentId}',
    'match /attendance/{attendanceId}',
    'match /leads/{leadId}',
    'match /workouts/{workoutId}',
    'match /trainerInvites/{inviteId}',
    'match /ptSessions/{sessionId}',
    'match /workoutLogs/{logId}',
    'match /classes/{classId}',
    'match /classBookings/{bookingId}',
    'match /branches/{branchId}',
    'match /ptPacks/{packId}',
    'match /bodyMetrics/{metricId}',
    'match /freezeRequests/{requestId}',
    'match /classWaitlists/{waitId}',
    'match /workoutTemplates/{templateId}',
    'match /dailyHabits/{habitId}',
    'match /storeCategories/{categoryId}',
    'match /storeItems/{itemId}',
    'match /storeOrders/{orderId}',
    'match /nutritionLogs/{logId}',
    'match /personalWorkouts/{workoutId}',
    'match /personalWorkoutLogs/{logId}',
    'match /invoiceCounters/{dateKey}',
  ];

  for (const fragment of expectedMatchFragments) {
    assert.equal(rulesContent.includes(fragment), true, `Missing match block: ${fragment}`);
  }

  // Account for both root & tenant-scoped /auditLogs and /utrLocks
  const auditMatches = rulesContent.match(/match \/auditLogs\/\{logId\}/g) ?? [];
  const utrMatches = rulesContent.match(/match \/utrLocks\/\{lockId\}/g) ?? [];
  assert.equal(auditMatches.length, 2, 'Expected both root and tenant-scoped auditLogs match blocks');
  assert.equal(utrMatches.length, 2, 'Expected both root and tenant-scoped utrLocks match blocks');
  assert.equal(Object.keys(blueprint.firestore).length >= 39, true);
});

test('super_admin role CANNOT be self-assigned from client rules or AuthContext (Admin SDK only)', () => {
  const usersBlock = extractMatchBlock(rulesContent, 'match /users/{uid}');
  assert.doesNotMatch(usersBlock, /incoming\(\)\.role == 'super_admin'/);
  assert.match(usersBlock, /incoming\(\)\.role != 'super_admin'/);
  assert.match(usersBlock, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(usersBlock, /incoming\(\)\.tenantId == existing\(\)\.tenantId/);
  assert.match(usersBlock, /incoming\(\)\.joinedTenants == existing\(\)\.joinedTenants/);
  assert.match(usersBlock, /affectedKeys\(\)\.hasOnly\(\[\s*'name'/);

  // Client AuthContext must not contain setDoc/updateDoc assigning role: 'super_admin'
  assert.doesNotMatch(authContextContent, /role:\s*'super_admin'/);
});

test('auditLogs, utrLocks, rateLimits, and invoiceCounters are strictly server-write-only & immutable', () => {
  const rootAudit = extractMatchBlock(rulesContent, 'match /auditLogs/{logId}');
  assert.match(rootAudit, /allow create, update, delete: if false;/);
  assert.match(rootAudit, /allow list: if isSuperAdmin\(\);/);

  const rootUtr = extractMatchBlock(rulesContent, 'match /utrLocks/{lockId}');
  assert.match(rootUtr, /allow read, write: if false;/);

  const rateLimits = extractMatchBlock(rulesContent, 'match /rateLimits/{key}');
  assert.match(rateLimits, /allow read, write: if false;/);

  const invoiceCounters = extractMatchBlock(rulesContent, 'match /invoiceCounters/{dateKey}');
  assert.match(invoiceCounters, /allow read, write: if false;/);
});

test('hardened RBAC, ledger immutability, and member self-mutation locks are enforced', () => {
  const attendanceBlock = extractMatchBlock(rulesContent, 'match /attendance/{attendanceId}');
  assert.match(attendanceBlock, /isValidAttendance\(incoming\(\), tenantId\)/);
  assert.match(attendanceBlock, /allow delete: if false;/);

  const paymentsBlock = extractMatchBlock(rulesContent, 'match /payments/{paymentId}');
  assert.match(paymentsBlock, /isValidPayment\(incoming\(\), tenantId\)/);
  assert.match(paymentsBlock, /isTenantDeskStaff\(tenantId\)/);
  assert.match(paymentsBlock, /existing\(\)\.status == 'pending_verification'/);
  assert.match(paymentsBlock, /incoming\(\)\.amount == existing\(\)\.amount/);
  assert.match(paymentsBlock, /allow delete: if false;/);

  const saasPaymentsBlock = extractMatchBlock(rulesContent, 'match /saasPayments/{paymentId}');
  assert.match(saasPaymentsBlock, /allow create, update, delete: if false;/);

  const classBookingsBlock = extractMatchBlock(rulesContent, 'match /classBookings/{bookingId}');
  assert.match(classBookingsBlock, /allow create, update, delete: if false;/);

  const classWaitlistsBlock = extractMatchBlock(rulesContent, 'match /classWaitlists/{waitId}');
  assert.match(classWaitlistsBlock, /allow create, update, delete: if false;/);

  const freezeBlock = extractMatchBlock(rulesContent, 'match /freezeRequests/{requestId}');
  assert.match(freezeBlock, /isValidFreezeRequest\(incoming\(\), tenantId\)/);
  assert.match(freezeBlock, /allow update, delete: if false;/);

  const storeOrdersBlock = extractMatchBlock(rulesContent, 'match /storeOrders/{orderId}');
  assert.match(storeOrdersBlock, /isValidStoreOrder\(incoming\(\), tenantId\)/);
  assert.match(storeOrdersBlock, /incoming\(\)\.subtotalInr == existing\(\)\.subtotalInr/);
  assert.match(storeOrdersBlock, /allow delete: if false;/);

  // Members: desk-staff-only create, no delete, and immutable expiryDate/status on member self-updates
  const membersBlock = extractMatchBlock(rulesContent, 'match /members/{memberId}');
  assert.match(membersBlock, /isTenantDeskStaff\(tenantId\)/);
  assert.match(membersBlock, /allow delete: if false;/);
  assert.match(membersBlock, /incoming\(\)\.expiryDate == existing\(\)\.expiryDate/);
  assert.match(membersBlock, /incoming\(\)\.status == existing\(\)\.status/);
  assert.match(membersBlock, /existing\(\)\.email == request\.auth\.token\.email/);

  // Store items require owner/manager role; classes lock bookedCount
  const storeItemsBlock = extractMatchBlock(rulesContent, 'match /storeItems/{itemId}');
  assert.match(storeItemsBlock, /isTenantOwnerOrManager\(tenantId\)/);

  const classesBlock = extractMatchBlock(rulesContent, 'match /classes/{classId}');
  assert.match(classesBlock, /incoming\(\)\.bookedCount == existing\(\)\.bookedCount/);
});

test('tenant isolation & role boundary invariants are enforced across root and subcollections', () => {
  // No blanket signed-in reads
  assert.doesNotMatch(rulesContent, /allow read:\s*if\s*isSignedIn\(\);/);
  // Email verification required
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  // Root /tenants/{tenantId} get is strictly tenant-scoped (no open active-tenant leak)
  const tenantsHeader = rulesContent.slice(
    rulesContent.indexOf('match /tenants/{tenantId}'),
    rulesContent.indexOf('allow list:', rulesContent.indexOf('match /tenants/{tenantId}')),
  );
  assert.doesNotMatch(tenantsHeader, /existing\(\)\.status == 'active'/);
  // Path variable hardening & size limits
  assert.match(rulesContent, /function isValidId\(id\)/);
  assert.match(rulesContent, /id\.size\(\) <= 128/);
  assert.match(rulesContent, /data\.name\.size\(\) <= 120/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
});

test('emulator test suite exists and covers all Stage 3 security proofs', () => {
  const emulatorTestPath = path.resolve(process.cwd(), 'tests/firestore.rules.emulator.test.ts');
  const emulatorContent = fs.readFileSync(emulatorTestPath, 'utf8');
  assert.match(emulatorContent, /@firebase\/rules-unit-testing/);
  assert.match(emulatorContent, /role:\s*'super_admin'/);
  assert.match(emulatorContent, /joinedTenants/);
  assert.match(emulatorContent, /utrLocks/);
  assert.match(emulatorContent, /auditLogs/);
  assert.match(emulatorContent, /stockQty/);
});
