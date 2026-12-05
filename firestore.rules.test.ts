import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number }> }>;
  firestore: Record<string, { schema: { $ref: string } }>;
};

test('firestore.rules enforces global default-deny and rules_version 2', () => {
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const expectedMatchFragments = [
    'match /users/{uid}',
    'match /tenants/{tenantId}',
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
    'match /ownerClaimInvites/{inviteId}',
    'match /staffInviteCodes/{code}',
    'match /tenantSlugs/{slug}',
    'match /saasPayments/{paymentId}',
    'match /platformConfig/{docId}',
    'match /onboardingInquiries/{inquiryId}',
  ];
  for (const fragment of expectedMatchFragments) {
    assert.equal(rulesContent.includes(fragment), true, `Missing match block: ${fragment}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, expectedMatchFragments.length);
});

test('Dirty Dozen security invariants are encoded in firestore.rules', () => {
  // 1 & 2: No self-escalation to super_admin; role/uid immutable on self-update
  assert.match(rulesContent, /isBootstrappedSuperAdmin\(\) && incoming\(\)\.role == 'super_admin'/);
  assert.match(rulesContent, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(\['name'\]\)/);

  // 3: Email spoofing guard requires email_verified == true
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);

  // 4: PII isolation on /users/{uid} (no blanket isSignedIn() read)
  assert.doesNotMatch(rulesContent, /allow read:\s*if\s*isSignedIn\(\);/);

  // 5 & 6: Cross-tenant & mismatched tenantId guard on subcollections
  assert.match(rulesContent, /data\.tenantId == tenantId/);

  // 7: Tenant ownerUid matches auth.uid on create & immutable on update
  assert.match(rulesContent, /incoming\(\)\.ownerUid == request\.auth\.uid/);
  assert.match(rulesContent, /incoming\(\)\.ownerUid == existing\(\)\.ownerUid/);

  // 8: Owner cannot alter tenant status or saasPlan
  assert.match(rulesContent, /incoming\(\)\.status == existing\(\)\.status/);
  assert.match(rulesContent, /incoming\(\)\.saasPlan == existing\(\)\.saasPlan/);

  // 9 & 10: Path variable hardening & strict blueprint size limits
  assert.match(rulesContent, /function isValidId\(id\)/);
  assert.match(rulesContent, /id\.size\(\) <= 128/);
  assert.match(rulesContent, /data\.name\.size\(\) <= 120/);

  // 11: Temporal integrity (server request.time)
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);

  // 12: Terminal state lock on paid payments
  assert.match(rulesContent, /existing\(\)\.status != 'paid'/);
});

test('billing settings, WhatsApp reminder tracking, and Lead CRM fields are bounded', () => {
  assert.match(rulesContent, /'taxLabel', 'taxNumber', 'taxRate', 'whatsappTemplate'/);
  assert.match(rulesContent, /data\.taxRate >= 0 && data\.taxRate <= 100/);
  assert.match(rulesContent, /'lastReminderSentAt'/);
  assert.match(rulesContent, /'New Inquiry', 'Trial Scheduled', 'Follow-Up', 'Converted'/);
  assert.match(rulesContent, /'convertedMemberId'/);
});

test('AI Coach workout plans enforce array bounds, staff ownership, and member read isolation', () => {
  assert.match(rulesContent, /data\.workoutDays is list && data\.workoutDays\.size\(\) <= 14/);
  assert.match(rulesContent, /data\.dietMeals is list && data\.dietMeals\.size\(\) <= 12/);
  assert.match(rulesContent, /data\.coachTips is list && data\.coachTips\.size\(\) <= 15/);
  assert.match(rulesContent, /incoming\(\)\.assignedByUid == request\.auth\.uid/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(\['isActive'\]\)/);
});

test('member auto-linking, pending profiles, and suspended tenant write lockout are enforced', () => {
  assert.match(rulesContent, /function isTenantActive\(tenantId\)/);
  assert.match(rulesContent, /function hasLinkedMemberId\(memberId\)/);
  assert.match(rulesContent, /'pending'/);
  assert.match(rulesContent, /'memberId'/);
  assert.match(rulesContent, /isTenantActive\(tenantId\)/);
  assert.match(rulesContent, /allow list: if false;/);
});

test('open trainer self-join is blocked and trial onboarding bounds are enforced', () => {
  assert.doesNotMatch(rulesContent, /incoming\(\)\.role == 'trainer'/);
  assert.match(rulesContent, /incoming\(\)\.onboardingFeePaid == false/);
  assert.match(rulesContent, /incoming\(\)\.subscriptionStatus == 'trialing'/);
  assert.match(rulesContent, /duration\.value\(15, 'd'\)/);
  assert.match(rulesContent, /'gymUpiVpa'/);
  assert.match(rulesContent, /'pending_verification'/);
  assert.match(rulesContent, /'rejected'/);
});

test('geofence location attendance replaces QR check-in and supports staff RBAC roles', () => {
  assert.match(rulesContent, /'Geofence', 'Manual', 'Biometric'/);
  assert.doesNotMatch(rulesContent, /method in \['qr'/);
  assert.match(rulesContent, /'manager', 'receptionist'/);
  assert.match(rulesContent, /'checkOutConfirmationStatus'/);
});

test('subcollection allow list rules do not gate on existing().tenantId == tenantId before super_admin/owner checks', () => {
  assert.doesNotMatch(rulesContent, /allow list:\s*if\s*isSignedIn\(\)\s*&&\s*existing\(\)\.tenantId == tenantId/);
  assert.match(rulesContent, /allow list:\s*if\s*isSignedIn\(\)\s*&&\s*isValidId\(tenantId\)/);
});
