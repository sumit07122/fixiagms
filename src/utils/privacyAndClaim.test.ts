import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  anonymizeMemberRecordForDpdp,
  anonymizePaymentRecordForDpdp,
  anonymizeStoreOrderForDpdp,
  anonymizeUserProfileForDpdp,
  buildDpdpConsentRecord,
  DELETED_MEMBER_LABEL,
  evaluateMemberClaimAttempt,
  isValidSixDigitClaimCode,
  normalizeSixDigitClaimCode,
  validateDpdpSignupConsent,
} from './privacyAndClaim.js';
import { DPDP_CONSENT_VERSION, MEMBER_CLAIM_POLICY } from '../types/schema.js';

describe('privacyAndClaim — 6-digit claim code expiry & lockout state machine', () => {
  const baseNow = Date.parse('2026-12-06T10:00:00.000Z');
  const tenMinLater = baseNow + MEMBER_CLAIM_POLICY.expiryMinutes * 60 * 1000;

  it('normalizes and validates 6-digit claim codes', () => {
    assert.equal(normalizeSixDigitClaimCode(' 482-910 '), '482910');
    assert.equal(isValidSixDigitClaimCode('482910'), true);
    assert.equal(isValidSixDigitClaimCode('48291'), false);
    assert.equal(isValidSixDigitClaimCode('abcdef'), false);
  });

  it('accepts a matching 6-digit code within the 10-minute window', () => {
    const outcome = evaluateMemberClaimAttempt({
      nowMs: baseNow + 9 * 60 * 1000,
      expiresAtMs: tenMinLater,
      failedAttempts: 2,
      lockedUntilMs: null,
      codeMatches: true,
    });
    assert.equal(outcome.status, 'valid');
    if (outcome.status === 'valid') {
      assert.equal(outcome.nextFailedAttempts, 0);
      assert.equal(outcome.nextLockedUntilMs, null);
    }
  });

  it('rejects a code 1 millisecond after the 10-minute expiry', () => {
    const outcome = evaluateMemberClaimAttempt({
      nowMs: tenMinLater + 1,
      expiresAtMs: tenMinLater,
      failedAttempts: 0,
      lockedUntilMs: null,
      codeMatches: true,
    });
    assert.equal(outcome.status, 'expired');
  });

  it('counts down attempts 1..4 and triggers a 1-hour lock on the 5th failed attempt', () => {
    let failed = 0;
    for (let i = 1; i <= 4; i += 1) {
      const res = evaluateMemberClaimAttempt({
        nowMs: baseNow + i * 1000,
        expiresAtMs: tenMinLater,
        failedAttempts: failed,
        lockedUntilMs: null,
        codeMatches: false,
      });
      assert.equal(res.status, 'invalid_code');
      if (res.status === 'invalid_code') {
        assert.equal(res.nextFailedAttempts, i);
        assert.equal(res.attemptsRemaining, 5 - i);
        assert.equal(res.triggeredLockout, false);
        assert.equal(res.nextLockedUntilMs, null);
        failed = res.nextFailedAttempts;
      }
    }

    const fifthNow = baseNow + 5000;
    const fifth = evaluateMemberClaimAttempt({
      nowMs: fifthNow,
      expiresAtMs: tenMinLater,
      failedAttempts: failed,
      lockedUntilMs: null,
      codeMatches: false,
    });
    assert.equal(fifth.status, 'invalid_code');
    if (fifth.status === 'invalid_code') {
      assert.equal(fifth.nextFailedAttempts, 5);
      assert.equal(fifth.attemptsRemaining, 0);
      assert.equal(fifth.triggeredLockout, true);
      assert.equal(
        fifth.nextLockedUntilMs,
        fifthNow + MEMBER_CLAIM_POLICY.lockoutMinutes * 60 * 1000,
      );

      // Even with the correct code, attempts during the 1-hour lock are rejected
      const duringLock = evaluateMemberClaimAttempt({
        nowMs: fifthNow + 30 * 60 * 1000,
        expiresAtMs: fifthNow + 45 * 60 * 1000,
        failedAttempts: 5,
        lockedUntilMs: fifth.nextLockedUntilMs,
        codeMatches: true,
      });
      assert.equal(duringLock.status, 'locked');
      if (duringLock.status === 'locked') {
        assert.equal(duringLock.lockoutMinutesRemaining, 30);
      }
    }
  });

  it('rejects already-redeemed claim codes', () => {
    const outcome = evaluateMemberClaimAttempt({
      nowMs: baseNow + 1000,
      expiresAtMs: tenMinLater,
      failedAttempts: 0,
      lockedUntilMs: null,
      usedAt: '2026-12-06T10:00:00.500Z',
      codeMatches: true,
    });
    assert.equal(outcome.status, 'already_used');
  });
});

describe('privacyAndClaim — DPDP consent and anonymization', () => {
  it('requires explicit DPDP signup consent for location and health/body data', () => {
    assert.ok(validateDpdpSignupConsent({ accepted: false }));
    assert.ok(
      validateDpdpSignupConsent({ accepted: true, locationConsent: false, healthDataConsent: true }),
    );
    assert.equal(
      validateDpdpSignupConsent({ accepted: true, locationConsent: true, healthDataConsent: true }),
      null,
    );

    const record = buildDpdpConsentRecord('2026-12-06T10:00:00.000Z');
    assert.equal(record.dpdpConsentAcceptedAt, '2026-12-06T10:00:00.000Z');
    assert.equal(record.dpdpConsentLocation, true);
    assert.equal(record.dpdpConsentHealthData, true);
    assert.equal(record.dpdpConsentVersion, DPDP_CONSENT_VERSION);
  });

  it('anonymizes member PII while retaining statutory GST invoices and payment totals verbatim', () => {
    const deletedAt = '2026-12-06T12:00:00.000Z';
    const anonMember = anonymizeMemberRecordForDpdp(
      {
        id: 'mem_1',
        tenantId: 'ironforge',
        uid: 'user_1',
        name: 'Rohan Kulkarni',
        email: 'rohan@example.com',
        phone: '+91 9876543210',
        address: 'Indiranagar, Bengaluru',
        emergencyContact: '9876500000',
        status: 'active',
        expiryDate: '2027-01-01',
      },
      deletedAt,
    );
    assert.equal(anonMember.name, DELETED_MEMBER_LABEL);
    assert.equal(anonMember.email, '');
    assert.equal(anonMember.phone, null);
    assert.equal(anonMember.address, null);
    assert.equal(anonMember.emergencyContact, null);
    assert.equal(anonMember.uid, null);
    assert.equal(anonMember.isDeleted, true);
    assert.equal(anonMember.deletedAt, deletedAt);

    const anonPayment = anonymizePaymentRecordForDpdp({
      id: 'pay_1',
      tenantId: 'ironforge',
      memberId: 'mem_1',
      memberName: 'Rohan Kulkarni',
      amount: 3540,
      subtotal: 3000,
      taxAmount: 540,
      cgstAmount: 270,
      sgstAmount: 270,
      taxLabel: 'GST',
      taxNumber: '29AABCI1234F1Z5',
      taxRate: 18,
      invoiceNo: 'INV-2026-0042',
      gatewayPaymentId: 'UTR123456789012',
      paidAt: '2026-11-10',
    });
    assert.equal(anonPayment.memberName, DELETED_MEMBER_LABEL);
    assert.equal(anonPayment.invoiceNo, 'INV-2026-0042');
    assert.equal(anonPayment.amount, 3540);
    assert.equal(anonPayment.subtotal, 3000);
    assert.equal(anonPayment.taxAmount, 540);
    assert.equal(anonPayment.taxNumber, '29AABCI1234F1Z5');
    assert.equal(anonPayment.gatewayPaymentId, 'UTR123456789012');

    const anonOrder = anonymizeStoreOrderForDpdp({
      id: 'ord_1',
      memberName: 'Rohan Kulkarni',
      memberPhone: '+91 9876543210',
      subtotalInr: 2499,
      orderCode: 'ORD-9912',
    });
    assert.equal(anonOrder.memberName, DELETED_MEMBER_LABEL);
    assert.equal(anonOrder.memberPhone, null);
    assert.equal(anonOrder.subtotalInr, 2499);
    assert.equal(anonOrder.orderCode, 'ORD-9912');

    const anonUser = anonymizeUserProfileForDpdp(
      'uid_rohan_123456789',
      {
        uid: 'uid_rohan_123456789',
        name: 'Rohan Kulkarni',
        email: 'rohan@example.com',
        role: 'member',
        tenantId: 'ironforge',
        memberId: 'mem_1',
        dpdpConsentAcceptedAt: '2026-10-01T00:00:00.000Z',
        createdAt: '2026-10-01T00:00:00.000Z',
      },
      deletedAt,
    );
    assert.equal(anonUser.name, DELETED_MEMBER_LABEL);
    assert.equal(anonUser.tenantId, null);
    assert.equal(anonUser.memberId, null);
    assert.deepEqual(anonUser.joinedTenants, []);
    assert.equal(anonUser.isDeleted, true);
    assert.equal(anonUser.dpdpConsentAcceptedAt, '2026-10-01T00:00:00.000Z');
  });
});
