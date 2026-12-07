import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOwnerDemoSeedDocs,
  buildPhoneLookupKey,
  computePaymentTaxSnapshot,
  computeTodayDayBook,
  filterQuickDeskMembers,
} from './ownerDeskHelpers';
import type { Attendance, Member, Payment } from '../types/schema';

test('computeTodayDayBook segregates Cash, UPI, Card, pending UPIs, and live floor count for today only', () => {
  const now = new Date('2026-12-07T10:30:00');
  const yesterdayIso = '2026-12-06T18:00:00';
  const todayIso = '2026-12-07T09:15:00';

  const payments: Payment[] = [
    {
      id: 'p1',
      tenantId: 't1',
      memberId: 'm1',
      memberName: 'Aarav',
      amount: 2499,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      paidAt: todayIso,
      createdAt: todayIso,
    },
    {
      id: 'p2',
      tenantId: 't1',
      memberId: 'm2',
      memberName: 'Kiran',
      amount: 1500,
      currency: 'INR',
      method: 'Cash',
      status: 'paid',
      paidAt: todayIso,
      createdAt: todayIso,
    },
    {
      id: 'p3',
      tenantId: 't1',
      memberId: 'm3',
      memberName: 'Meera',
      amount: 6499,
      currency: 'INR',
      method: 'Card',
      status: 'paid',
      paidAt: todayIso,
      createdAt: todayIso,
    },
    {
      id: 'p4',
      tenantId: 't1',
      memberId: 'm4',
      memberName: 'Old Payment',
      amount: 9999,
      currency: 'INR',
      method: 'Cash',
      status: 'paid',
      paidAt: yesterdayIso,
      createdAt: yesterdayIso,
    },
    {
      id: 'p5',
      tenantId: 't1',
      memberId: 'm5',
      memberName: 'Pending UPI',
      amount: 2499,
      currency: 'INR',
      method: 'UPI',
      status: 'pending_verification',
      createdAt: todayIso,
    },
  ];

  const attendance: Attendance[] = [
    {
      id: 'a1',
      tenantId: 't1',
      memberId: 'm1',
      memberName: 'Aarav',
      method: 'Manual',
      status: 'checked_in',
      dateIso: '2026-12-07',
      checkedInAt: todayIso,
      createdAt: todayIso,
    },
    {
      id: 'a2',
      tenantId: 't1',
      memberId: 'm2',
      memberName: 'Kiran',
      method: 'Manual',
      status: 'checked_out',
      dateIso: '2026-12-07',
      checkedInAt: todayIso,
      createdAt: todayIso,
    },
    {
      id: 'a3',
      tenantId: 't1',
      memberId: 'm4',
      memberName: 'Old',
      method: 'Manual',
      status: 'checked_in',
      dateIso: '2026-12-06',
      checkedInAt: yesterdayIso,
      createdAt: yesterdayIso,
    },
  ];

  const summary = computeTodayDayBook(payments, attendance, now);
  assert.equal(summary.upiTotal, 2499);
  assert.equal(summary.cashTotal, 1500);
  assert.equal(summary.cardTotal, 6499);
  assert.equal(summary.totalCollected, 10498);
  assert.equal(summary.paidCount, 3);
  assert.equal(summary.pendingUpiCount, 1);
  assert.equal(summary.todayCheckIns, 2);
  assert.equal(summary.onFloorNow, 1);
});

test('filterQuickDeskMembers searches by name, digits-only phone, and prioritizes expiring/expired when blank', () => {
  const now = new Date('2026-12-07T10:00:00');
  const members: Member[] = [
    {
      id: 'm1',
      tenantId: 't1',
      name: 'Rohan Sharma',
      email: 'rohan@gym.in',
      phone: '+91 98765 43210',
      status: 'active',
      expiryDate: '2027-02-01',
      createdAt: '2026-11-01',
    },
    {
      id: 'm2',
      tenantId: 't1',
      name: 'Neha Kapoor',
      email: 'neha@gym.in',
      phone: '+91 91234 56789',
      status: 'expiring',
      expiryDate: '2026-12-10',
      createdAt: '2026-11-10',
    },
    {
      id: 'm3',
      tenantId: 't1',
      name: 'Vikram Singh',
      email: 'vikram@gym.in',
      phone: '+91 99887 76655',
      status: 'expired',
      expiryDate: '2026-12-01',
      createdAt: '2026-10-01',
    },
  ];

  const defaultList = filterQuickDeskMembers(members, '', now, 5);
  assert.equal(defaultList[0].member.id, 'm2'); // expiring first
  assert.equal(defaultList[1].member.id, 'm3'); // expired second
  assert.equal(defaultList[2].member.id, 'm1'); // active third

  const phoneSearch = filterQuickDeskMembers(members, '9876543210', now, 5);
  assert.equal(phoneSearch.length, 1);
  assert.equal(phoneSearch[0].member.id, 'm1');
});

test('buildOwnerDemoSeedDocs is strictly <= 10 docs and uses deterministic IDs', () => {
  const pack = buildOwnerDemoSeedDocs('tenant_abc', 'INR', new Date('2026-12-07T10:00:00'));
  assert.equal(pack.totalDocs, 10);
  assert.equal(pack.totalDocs <= 10, true);
  assert.equal(pack.plans.length, 2);
  assert.equal(pack.members.length, 4);
  assert.equal(pack.payments.length, 2);
  assert.equal(pack.attendance.length, 1);
  assert.equal(pack.leads.length, 1);
  assert.equal(pack.members[0].id, 'demo_mem_rohan');
  assert.equal(pack.members.every((m) => m.tenantId === 'tenant_abc'), true);
});

test('computePaymentTaxSnapshot calculates tax-inclusive CGST/SGST accurately', () => {
  const snap = computePaymentTaxSnapshot(1180, {
    taxLabel: 'GST',
    taxNumber: '29ABCDE1234F1Z5',
    taxRate: 18,
  });
  assert.equal(snap.subtotal, 1000);
  assert.equal(snap.taxAmount, 180);
  assert.equal(snap.cgstAmount, 90);
  assert.equal(snap.sgstAmount, 90);
  assert.equal(snap.taxLabel, 'GST');

  const noTax = computePaymentTaxSnapshot(2499, { taxLabel: '', taxNumber: null, taxRate: 0 });
  assert.equal(noTax.subtotal, 2499);
  assert.equal(noTax.taxAmount, 0);
});

test('buildPhoneLookupKey normalizes Indian numbers cleanly', () => {
  assert.equal(buildPhoneLookupKey('+91 70179-36338'), 'phone_7017936338');
  assert.equal(buildPhoneLookupKey('9876543210'), 'phone_9876543210');
  assert.equal(buildPhoneLookupKey('123'), null);
});
