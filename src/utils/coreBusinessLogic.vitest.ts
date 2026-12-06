import { describe, expect, it } from 'vitest';
import {
  calculateDistanceMeters,
  clampGeofenceRadius,
  evaluateGeofenceTransition,
} from './geofenceAttendance.js';
import { computeGstTaxSplit, generateGstr1Csv, shiftExpiryByFreezeDays } from './gstReports.js';
import {
  calculateSubscriptionPeriodEnd,
  canAddActiveMember,
  canCreateAiWorkoutPlan,
  formatCurrency,
  getTenantWorkspaceMode,
} from './tenant.js';
import {
  addDaysToIsoDate,
  computeMemberValidity,
  diffCalendarDays,
} from './gymOperations.js';
import { generateUpiPayload, verifyUtrFormat } from '../server/payments/upiGateway.js';
import {
  anonymizeMemberRecordForDpdp,
  anonymizePaymentRecordForDpdp,
  evaluateMemberClaimAttempt,
} from './privacyAndClaim.js';
import { computeBackoffDelayMs } from './networkRetry.js';

describe('Fixia GymOS Core Business Logic (Vitest)', () => {
  describe('Haversine distance & GPS geofence transitions', () => {
    const clubIndiranagar = { lat: 12.9784, lng: 77.6408 };

    it('computes accurate meter distances via Haversine formula', () => {
      expect(calculateDistanceMeters(clubIndiranagar, clubIndiranagar)).toBe(0);

      // ~111m north (0.001 degree latitude ≈ 111.2m)
      const northPoint = { lat: 12.9794, lng: 77.6408 };
      const dist = calculateDistanceMeters(clubIndiranagar, northPoint);
      expect(dist).toBeGreaterThan(105);
      expect(dist).toBeLessThan(118);

      // Clamping geofence radius within [50m, 500m]
      expect(clampGeofenceRadius(10)).toBe(50);
      expect(clampGeofenceRadius(150)).toBe(150);
      expect(clampGeofenceRadius(9999)).toBe(500);
      expect(clampGeofenceRadius(undefined)).toBe(100);
    });

    it('handles check-in, hysteresis stay, check-out, and daily cap cleanly', () => {
      const inside = evaluateGeofenceTransition({
        memberCoords: { lat: 12.9786, lng: 77.6408 },
        gymCoords: clubIndiranagar,
        radiusMeters: 100,
        activeSession: null,
        todaysCompletedOrActiveCount: 0,
      });
      expect(inside.action).toBe('check_in');
      expect(inside.distanceM).toBeLessThan(100);

      const capped = evaluateGeofenceTransition({
        memberCoords: { lat: 12.9785, lng: 77.6408 },
        gymCoords: clubIndiranagar,
        radiusMeters: 100,
        activeSession: null,
        todaysCompletedOrActiveCount: 4,
        dailyCheckInLimit: 4,
      });
      expect(capped.action).toBe('limit_reached');

      // Just outside 100m (111m) but inside 135m hysteresis band stays checked in
      const driftStay = evaluateGeofenceTransition({
        memberCoords: { lat: 12.9794, lng: 77.6408 },
        gymCoords: clubIndiranagar,
        radiusMeters: 100,
        activeSession: { id: 'att_1', memberId: 'm1', memberName: 'Rohan', status: 'checked_in' },
        todaysCompletedOrActiveCount: 1,
      });
      expect(driftStay.action).toBe('inside_stay');

      // ~222m away triggers check-out
      const farOut = evaluateGeofenceTransition({
        memberCoords: { lat: 12.9804, lng: 77.6408 },
        gymCoords: clubIndiranagar,
        radiusMeters: 100,
        activeSession: { id: 'att_1', memberId: 'm1', memberName: 'Rohan', status: 'checked_in' },
        todaysCompletedOrActiveCount: 1,
      });
      expect(farOut.action).toBe('check_out');
    });
  });

  describe('GST tax split & GSTR-1 export safety', () => {
    it('splits 18% intra-state GST evenly into CGST + SGST and preserves total', () => {
      const split = computeGstTaxSplit({
        amount: 1180,
        taxRate: 18,
        clubStateCode: 'KA',
        recipientStateCode: 'KA',
      });
      expect(split.supplyType).toBe('intra_state');
      expect(split.subtotal).toBe(1000);
      expect(split.cgst).toBe(90);
      expect(split.sgst).toBe(90);
      expect(split.igst).toBe(0);
      expect(split.subtotal + split.taxAmount).toBe(split.total);
    });

    it('allocates full tax to IGST for inter-state supply and handles 0% GST', () => {
      const inter = computeGstTaxSplit({
        amount: 2360,
        taxRate: 18,
        clubStateCode: 'KA',
        recipientStateCode: 'MH',
      });
      expect(inter.supplyType).toBe('inter_state');
      expect(inter.subtotal).toBe(2000);
      expect(inter.cgst).toBe(0);
      expect(inter.sgst).toBe(0);
      expect(inter.igst).toBe(360);

      const zero = computeGstTaxSplit({ amount: 999, taxRate: 0 });
      expect(zero.subtotal).toBe(999);
      expect(zero.taxAmount).toBe(0);
    });

    it('exports paid invoices only and neutralizes CSV formula injection cells', () => {
      const csv = generateGstr1Csv(
        [
          {
            id: 'INV-20261206-0001',
            tenantId: 't1',
            memberId: 'm1',
            memberName: '=CMD("calc")',
            amount: 1180,
            method: 'UPI',
            status: 'paid',
            date: '2026-12-06',
          } as any,
          {
            id: 'p2',
            tenantId: 't1',
            memberId: 'm2',
            memberName: 'Pending Member',
            amount: 999,
            method: 'UPI',
            status: 'pending_verification',
            date: '2026-12-06',
          } as any,
        ],
        { name: 'IronForge', taxNumber: '29AABCU9603R1ZM', taxRate: 18, stateCode: 'KA' },
      );

      expect(csv).toContain("'=CMD");
      expect(csv).toContain('INV-20261206-0001');
      expect(csv).not.toContain('Pending Member');
    });
  });

  describe('INR currency formatting', () => {
    it('formats Indian lakh/thousand grouping accurately and supports USD', () => {
      expect(formatCurrency(124500, 'INR')).toBe('₹1,24,500');
      expect(formatCurrency(999, 'INR')).toBe('₹999');
      expect(formatCurrency(4999, 'INR')).toBe('₹4,999');
      expect(formatCurrency(0, 'INR')).toBe('₹0');
      expect(formatCurrency(1200, 'USD')).toBe('$1,200');
    });
  });

  describe('12-digit UTR & Direct UPI payload validation', () => {
    it('accepts strictly 12 numeric digits for UTR and rejects malformed strings', () => {
      expect(verifyUtrFormat('432198765432')).toBe(true);
      expect(verifyUtrFormat(' 432198765432 ')).toBe(true);
      expect(verifyUtrFormat('43219876543')).toBe(false); // 11 digits
      expect(verifyUtrFormat('4321987654321')).toBe(false); // 13 digits
      expect(verifyUtrFormat('43219876ABCD')).toBe(false); // letters
      expect(verifyUtrFormat('')).toBe(false);
    });

    it('builds valid NPCI UPI links and deep links and rejects invalid VPAs', () => {
      const payload = generateUpiPayload({
        vpa: 'ironforge@okicici',
        payeeName: 'IronForge Athletic Club',
        amount: 2499,
        orderId: 'ORD-2026-01',
      });
      expect(payload.upiLink).toContain('upi://pay?');
      expect(payload.upiLink).toContain('pa=ironforge%40okicici');
      expect(payload.upiLink).toContain('am=2499.00');
      expect(payload.deepLinks.gpay).toContain('tez://upi/pay?');
      expect(payload.deepLinks.phonepe).toContain('phonepe://pay?');

      expect(() =>
        generateUpiPayload({
          vpa: 'invalid-vpa',
          payeeName: 'Club',
          amount: 999,
          orderId: 'ORD-2',
        }),
      ).toThrow();
    });
  });

  describe('Membership expiry, freeze extension & SaaS plan limits', () => {
    it('adds days, diffs calendar days, and computes member validity accurately', () => {
      expect(addDaysToIsoDate('2026-12-06', 30)).toBe('2027-01-05');
      expect(diffCalendarDays('2026-12-06', '2026-12-13')).toBe(7);

      const now = new Date('2026-12-06T12:00:00Z');
      const expiring = computeMemberValidity('2026-12-10', 'active', now);
      expect(expiring.isExpiringSoon).toBe(true);
      expect(expiring.isExpired).toBe(false);
      expect(expiring.daysRemaining).toBe(4);

      const expired = computeMemberValidity('2026-12-01', 'active', now);
      expect(expired.isExpired).toBe(true);
      expect(expired.daysOverdue).toBe(5);
    });

    it('shifts expiry on membership freeze and stacks +30 days onto subscription end', () => {
      const shifted = shiftExpiryByFreezeDays('2026-12-20', 7, new Date('2026-12-06T00:00:00Z'));
      expect(shifted).toBe('2026-12-27');

      const now = new Date('2026-12-06T00:00:00Z');
      const existingFuture = '2026-12-16T00:00:00Z';
      const stacked = calculateSubscriptionPeriodEnd(existingFuture, 30, now);
      expect(stacked.toISOString().slice(0, 10)).toBe('2027-01-15');
    });

    it('enforces Starter caps (75 active members / 2 AI plans) and expired trial read-only mode', () => {
      const now = new Date('2026-12-06T00:00:00Z');
      const activeStarterTenant = {
        id: 't1',
        name: 'Starter Club',
        slug: 'starter-club',
        status: 'active',
        saasPlan: 'starter',
        subscriptionStatus: 'active',
        currentPeriodEnd: '2027-01-05T00:00:00Z',
      } as any;

      const makeActiveMembers = (count: number) =>
        Array.from({ length: count }, () => ({
          status: 'active' as const,
          expiryDate: '2027-01-20',
        }));

      expect(canAddActiveMember(activeStarterTenant, makeActiveMembers(74), now).allowed).toBe(true);
      expect(canAddActiveMember(activeStarterTenant, makeActiveMembers(75), now).allowed).toBe(false);

      const onePlan = [{ createdAt: '2026-12-02T10:00:00Z' } as any];
      const twoPlans = [
        { createdAt: '2026-12-02T10:00:00Z' } as any,
        { createdAt: '2026-12-05T10:00:00Z' } as any,
      ];
      expect(canCreateAiWorkoutPlan(activeStarterTenant, onePlan, now).allowed).toBe(true);
      expect(canCreateAiWorkoutPlan(activeStarterTenant, twoPlans, now).allowed).toBe(false);

      const expiredTrialTenant = {
        id: 't2',
        name: 'Expired Trial Club',
        slug: 'expired-trial',
        status: 'active',
        saasPlan: 'starter',
        subscriptionStatus: 'trialing',
        trialEndsAt: '2026-11-01T00:00:00Z',
      } as any;
      expect(getTenantWorkspaceMode(expiredTrialTenant, now)).toBe('trial_readonly');
    });
  });

  describe('Claim lockout, DPDP anonymization & network retry math', () => {
    it('enforces 10-minute claim TTL, 5-attempt 1-hour lock, and GST-preserving anonymization', () => {
      const nowMs = Date.parse('2026-12-06T10:00:00.000Z');
      const fifthFailure = evaluateMemberClaimAttempt({
        codeMatches: false,
        nowMs,
        expiresAtMs: nowMs + 10 * 60_000,
        failedAttempts: 4,
        lockedUntilMs: null,
        usedAt: null,
      });
      expect(fifthFailure.status).toBe('invalid_code');
      if (fifthFailure.status === 'invalid_code') {
        expect(fifthFailure.triggeredLockout).toBe(true);
        expect(fifthFailure.nextLockedUntilMs).toBe(nowMs + 60 * 60_000);
      }

      const blockedDuringLock = evaluateMemberClaimAttempt({
        codeMatches: true,
        nowMs: nowMs + 5 * 60_000,
        expiresAtMs: nowMs + 10 * 60_000,
        failedAttempts: 5,
        lockedUntilMs: nowMs + 60 * 60_000,
        usedAt: null,
      });
      expect(blockedDuringLock.status).toBe('locked');

      const anonMember = anonymizeMemberRecordForDpdp(
        { id: 'mem_1', name: 'Rohan Sharma', email: 'rohan@example.com', phone: '+91 9876543210' },
        '2026-12-06T10:00:00.000Z',
      );
      const anonPayment = anonymizePaymentRecordForDpdp({
        id: 'pay_1',
        amount: 2499,
        invoiceNumber: 'INV-20261206-0001',
        memberName: 'Rohan Sharma',
      } as any);
      expect(anonMember.name).toBe('Deleted member');
      expect(anonPayment.memberName).toBe('Deleted member');
      expect(anonPayment.amount).toBe(2499);
      expect(anonPayment.invoiceNumber).toBe('INV-20261206-0001');

      expect(computeBackoffDelayMs(1, 300, 3000, 0, null, () => 0.5)).toBe(600);
    });
  });
});
