import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClassIcsContent,
  computeCheckInStreak,
  computeChurnRiskMembers,
  computeGstTaxSplit,
  formatAttendanceMethodLabel,
  formatGpsVerificationBadge,
  generateGstr1Csv,
  shiftExpiryByFreezeDays,
  shouldAutoResumeFrozenMember,
} from './gstReports.js';
import type { Attendance, Member, Payment } from '../types/schema.js';

test('computeGstTaxSplit separates CGST+SGST for intra-state and IGST for inter-state', () => {
  const intra = computeGstTaxSplit({
    amount: 1180,
    taxRate: 18,
    clubStateCode: 'KA',
    recipientStateCode: 'KA',
  });
  assert.equal(intra.supplyType, 'intra_state');
  assert.equal(intra.subtotal, 1000);
  assert.equal(intra.cgst, 90);
  assert.equal(intra.sgst, 90);
  assert.equal(intra.igst, 0);

  const inter = computeGstTaxSplit({
    amount: 1180,
    taxRate: 18,
    clubStateCode: 'KA',
    recipientStateCode: 'MH',
  });
  assert.equal(inter.supplyType, 'inter_state');
  assert.equal(inter.cgst, 0);
  assert.equal(inter.sgst, 0);
  assert.equal(inter.igst, 180);
});

test('generateGstr1Csv outputs RFC-4180 CSV rows for paid invoices only', () => {
  const payments: Payment[] = [
    {
      id: 'p1',
      tenantId: 't1',
      memberId: 'm1',
      memberName: 'Rohan, Jr.',
      planName: 'Monthly Plan',
      amount: 1180,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      paidAt: '2026-12-05T10:00:00.000Z',
      invoiceNo: 'INV-20261205-001',
      taxRate: 18,
      createdAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'p2',
      tenantId: 't1',
      memberId: 'm2',
      memberName: 'Pending User',
      amount: 999,
      currency: 'INR',
      method: 'UPI',
      status: 'pending_verification',
      createdAt: '2026-12-05T10:00:00.000Z',
    },
  ];

  const csv = generateGstr1Csv(payments, {
    name: 'IronForge',
    taxNumber: '29ABCDE1234F1Z5',
    taxRate: 18,
    stateCode: 'KA',
  });
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[1], /"Rohan, Jr\."/);
  assert.match(lines[1], /1000\.00,90\.00,90\.00,0\.00,1180\.00/);
});

test('shiftExpiryByFreezeDays extends future expiry dates and protects expired baselines', () => {
  const now = new Date(2026, 11, 5, 10, 0, 0);
  assert.equal(shiftExpiryByFreezeDays('2026-12-20', 10, now), '2026-12-30');
  assert.equal(shiftExpiryByFreezeDays('2026-11-25', 10, now), '2026-12-15');
});

test('computeChurnRiskMembers prioritizes inactive + expiring members', () => {
  const now = new Date(2026, 11, 15, 10, 0, 0);
  const members: Member[] = [
    {
      id: 'm1',
      tenantId: 't1',
      name: 'High Risk',
      email: 'high@gym.in',
      status: 'active',
      expiryDate: '2026-12-18',
      createdAt: '2026-10-01T00:00:00.000Z',
    },
    {
      id: 'm2',
      tenantId: 't1',
      name: 'Healthy Regular',
      email: 'ok@gym.in',
      status: 'active',
      expiryDate: '2027-01-20',
      createdAt: '2026-10-01T00:00:00.000Z',
    },
  ];
  const attendance: Attendance[] = [
    {
      id: 'a1',
      tenantId: 't1',
      memberId: 'm2',
      memberName: 'Healthy Regular',
      method: 'Geofence',
      checkInTime: '2026-12-14T08:00:00.000Z',
      checkedInAt: '2026-12-14T08:00:00.000Z',
      createdAt: '2026-12-14T08:00:00.000Z',
    },
  ];
  const risks = computeChurnRiskMembers(members, attendance, now);
  assert.equal(risks.length, 1);
  assert.equal(risks[0].member.id, 'm1');
  assert.equal(risks[0].riskLevel, 'high');
});

test('formatAttendanceMethodLabel, buildClassIcsContent, and computeCheckInStreak work accurately', () => {
  assert.equal(formatAttendanceMethodLabel('Geofence'), 'Digital Pass');
  assert.equal(formatAttendanceMethodLabel('Manual'), 'Front Desk');
  assert.equal(formatGpsVerificationBadge({ checkInDistanceM: 12 }), 'GPS Geofence · 12m');
  assert.equal(formatGpsVerificationBadge({}), 'GPS Geofence Pass');

  assert.equal(
    shouldAutoResumeFrozenMember({ status: 'paused', freezeUntil: '2026-12-05' }, '2026-12-05'),
    true,
  );
  assert.equal(
    shouldAutoResumeFrozenMember({ status: 'paused', freezeUntil: '2026-12-10' }, '2026-12-05'),
    false,
  );
  assert.equal(
    shouldAutoResumeFrozenMember({ status: 'active', freezeUntil: '2026-12-01' }, '2026-12-05'),
    false,
  );

  const ics = buildClassIcsContent(
    {
      id: 'cls_1',
      title: 'Kettlebell HIIT',
      dateIso: '2026-12-06',
      startTime: '07:00',
      durationMin: 45,
      instructorName: 'Vikram',
    },
    'IronForge',
    'Indiranagar, Bengaluru',
  );
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /SUMMARY:Kettlebell HIIT — IronForge/);

  const now = new Date(2026, 11, 5, 10, 0, 0);
  const streak = computeCheckInStreak(
    [
      {
        id: '1',
        tenantId: 't1',
        memberId: 'm1',
        memberName: 'A',
        method: 'Geofence',
        checkInTime: new Date(2026, 11, 5, 7, 0, 0).toISOString(),
        checkedInAt: new Date(2026, 11, 5, 7, 0, 0).toISOString(),
        createdAt: new Date(2026, 11, 5, 7, 0, 0).toISOString(),
      },
      {
        id: '2',
        tenantId: 't1',
        memberId: 'm1',
        memberName: 'A',
        method: 'Geofence',
        checkInTime: new Date(2026, 11, 4, 7, 0, 0).toISOString(),
        checkedInAt: new Date(2026, 11, 4, 7, 0, 0).toISOString(),
        createdAt: new Date(2026, 11, 4, 7, 0, 0).toISOString(),
      },
    ],
    now,
  );
  assert.equal(streak, 2);
});
