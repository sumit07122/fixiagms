import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPaymentTaxSnapshot,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  calculateTaxBreakdown,
  getExpiringAndOverdueMembers,
  isRemindedToday,
  normalizeLeadStage,
  sanitizeWhatsAppPhone,
  summarizePayments,
} from './billing.ts';
import type { Member, Payment } from '../types/schema.ts';

test('sanitizeWhatsAppPhone handles 10-digit Indian numbers, 0-prefix, and +91 formats', () => {
  assert.equal(sanitizeWhatsAppPhone('9876543210'), '919876543210');
  assert.equal(sanitizeWhatsAppPhone('09876543210'), '919876543210');
  assert.equal(sanitizeWhatsAppPhone('+91 98765 43210'), '919876543210');
  assert.equal(sanitizeWhatsAppPhone('+1 (415) 555-2671'), '14155552671');
  assert.equal(sanitizeWhatsAppPhone(''), '');
});

test('buildWhatsAppMessage and buildWhatsAppUrl interpolate placeholders and encode URL', () => {
  const message = buildWhatsAppMessage(
    'Hey {name}, your {plan} at {gym} ends {expiry}.',
    {
      name: 'Neha',
      gym: 'IronForge',
      plan: 'Monthly',
      expiry: '2026-12-05',
    },
  );
  assert.equal(message, 'Hey Neha, your Monthly at IronForge ends 2026-12-05.');
  const url = buildWhatsAppUrl('9123456789', message);
  assert.ok(url?.startsWith('https://wa.me/919123456789?text='));
  assert.equal(buildWhatsAppUrl('', message), null);
});

test('calculateTaxBreakdown computes tax-inclusive GST split accurately', () => {
  const zeroTax = calculateTaxBreakdown(2499, 0);
  assert.deepEqual(zeroTax, {
    subtotal: 2499,
    taxAmount: 0,
    grandTotal: 2499,
    taxRate: 0,
  });

  const gst18 = calculateTaxBreakdown(1180, 18);
  assert.equal(gst18.subtotal, 1000);
  assert.equal(gst18.taxAmount, 180);
  assert.equal(gst18.grandTotal, 1180);
});

test('buildPaymentTaxSnapshot freezes tenant GST metadata cleanly onto invoice records', () => {
  const snap = buildPaymentTaxSnapshot(2360, {
    taxLabel: 'GST',
    taxNumber: '29AABCI1234F1Z5',
    taxRate: 18,
  });
  assert.deepEqual(snap, {
    taxLabel: 'GST',
    taxNumber: '29AABCI1234F1Z5',
    taxRate: 18,
    subtotal: 2000,
    taxAmount: 360,
  });
});

test('getExpiringAndOverdueMembers filters members within +/- 7 days and sorts soonest first', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0); // 2026-12-01
  const baseMember: Omit<Member, 'id' | 'name' | 'expiryDate' | 'status'> = {
    tenantId: 't1',
    email: 'test@example.com',
    createdAt: '2026-11-01T00:00:00.000Z',
  };

  const members: Member[] = [
    { ...baseMember, id: 'm1', name: 'Far Future', expiryDate: '2026-12-25', status: 'active' },
    { ...baseMember, id: 'm2', name: 'Due In 3d', expiryDate: '2026-12-04', status: 'expiring' },
    { ...baseMember, id: 'm3', name: 'Overdue 2d', expiryDate: '2026-11-29', status: 'expired' },
    { ...baseMember, id: 'm4', name: 'Old Expired', expiryDate: '2026-11-10', status: 'expired' },
    { ...baseMember, id: 'm5', name: 'Paused Member', expiryDate: '2026-12-02', status: 'paused' },
  ];

  const alerts = getExpiringAndOverdueMembers(members, now);
  assert.deepEqual(
    alerts.map((a) => ({ id: a.member.id, daysDelta: a.daysDelta, isOverdue: a.isOverdue })),
    [
      { id: 'm3', daysDelta: -2, isOverdue: true },
      { id: 'm2', daysDelta: 3, isOverdue: false },
    ],
  );
});

test('isRemindedToday checks local date equality cleanly', () => {
  const now = new Date(2026, 11, 1, 14, 0, 0);
  assert.equal(isRemindedToday('2026-12-01T09:00:00', now), true);
  assert.equal(isRemindedToday('2026-12-01', now), true);
  assert.equal(isRemindedToday('2026-11-30T21:00:00', now), false);
  assert.equal(isRemindedToday(null, now), false);
});

test('summarizePayments aggregates monthly revenue, transaction count, and mode split', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0);
  const payments: Payment[] = [
    {
      id: 'p1',
      tenantId: 't1',
      memberId: 'm1',
      memberName: 'Rohan',
      amount: 5000,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      paidAt: '2026-12-01T08:00:00.000Z',
      createdAt: '2026-12-01T08:00:00.000Z',
    },
    {
      id: 'p2',
      tenantId: 't1',
      memberId: 'm2',
      memberName: 'Neha',
      amount: 2500,
      currency: 'INR',
      method: 'Cash',
      status: 'paid',
      paidAt: '2026-12-01T09:00:00.000Z',
      createdAt: '2026-12-01T09:00:00.000Z',
    },
    {
      id: 'p3',
      tenantId: 't1',
      memberId: 'm3',
      memberName: 'Vikram',
      amount: 3000,
      currency: 'INR',
      method: 'Card',
      status: 'failed',
      paidAt: '2026-12-01T09:30:00.000Z',
      createdAt: '2026-12-01T09:30:00.000Z',
    },
  ];

  const summary = summarizePayments(payments, now);
  assert.equal(summary.monthlyRevenue, 7500);
  assert.equal(summary.totalTransactions, 2);
  assert.equal(summary.modeTotals.UPI, 5000);
  assert.equal(summary.modeTotals.Cash, 2500);
  assert.equal(summary.modeTotals.Card, 0);
});

test('normalizeLeadStage maps legacy and canonical stages cleanly', () => {
  assert.equal(normalizeLeadStage('new'), 'New Inquiry');
  assert.equal(normalizeLeadStage('trial'), 'Trial Scheduled');
  assert.equal(normalizeLeadStage('contacted'), 'Follow-Up');
  assert.equal(normalizeLeadStage('converted'), 'Converted');
  assert.equal(normalizeLeadStage('Trial Scheduled'), 'Trial Scheduled');
});
