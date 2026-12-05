import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToIsoDate,
  buildMemberPhoneLookupKey,
  calculateRenewalExpiryDate,
  computeCurrentMonthRevenue,
  computeMemberValidity,
  filterMembersList,
  findMemberByScanInput,
  findRecentCheckIn,
  generateInvoiceNumber,
  generateQrCodeToken,
  getTodaysAttendance,
  normalizeEmail,
  normalizePhoneLast10,
} from './gymOperations';
import type { Attendance, Member } from '../types/schema';

test('addDaysToIsoDate calculates exact calendar expiry date from startDate + durationDays', () => {
  assert.equal(addDaysToIsoDate('2026-12-01', 30), '2026-12-31');
  assert.equal(addDaysToIsoDate('2026-12-01', 90), '2027-03-01');
  assert.equal(addDaysToIsoDate('2026-12-01', -5), '2026-11-26');
});

test('computeMemberValidity detects active, expiring in 7 days, expired, and pending states dynamically', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0); // 2026-12-01 local

  const active = computeMemberValidity('2026-12-25', 'active', now);
  assert.equal(active.category, 'active');
  assert.equal(active.isExpired, false);
  assert.equal(active.isExpiringSoon, false);
  assert.equal(active.daysRemaining, 24);

  const expiringToday = computeMemberValidity('2026-12-01', 'active', now);
  assert.equal(expiringToday.category, 'expiring');
  assert.equal(expiringToday.isExpired, false);
  assert.equal(expiringToday.isExpiringSoon, true);
  assert.equal(expiringToday.daysRemaining, 0);

  const expiringSoon = computeMemberValidity('2026-12-06', 'active', now);
  assert.equal(expiringSoon.category, 'expiring');
  assert.equal(expiringSoon.isExpiringSoon, true);
  assert.equal(expiringSoon.daysRemaining, 5);

  const expired = computeMemberValidity('2026-11-27', 'active', now);
  assert.equal(expired.category, 'expired');
  assert.equal(expired.isExpired, true);
  assert.equal(expired.daysOverdue, 4);

  const pending = computeMemberValidity('2026-12-01', 'pending', now);
  assert.equal(pending.category, 'pending');
  assert.equal(pending.isExpired, false);
  assert.equal(pending.isExpiringSoon, false);
});

test('normalizeEmail, normalizePhoneLast10, and buildMemberPhoneLookupKey standardize member matching keys', () => {
  assert.equal(normalizeEmail('  Rohan.Sharma@Example.COM '), 'rohan.sharma@example.com');
  assert.equal(normalizePhoneLast10('+91 98765 43210'), '9876543210');
  assert.equal(normalizePhoneLast10('09876543210'), '9876543210');
  assert.equal(buildMemberPhoneLookupKey('+91 98765-43210'), 'phone_9876543210');
  assert.equal(buildMemberPhoneLookupKey('12345'), null);
});

test('calculateRenewalExpiryDate extends active passes from expiryDate and expired passes from today', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0); // 2026-12-01
  assert.equal(calculateRenewalExpiryDate('2026-12-10', 30, now), '2027-01-09');
  assert.equal(calculateRenewalExpiryDate('2026-11-15', 30, now), '2026-12-31');
});

test('generateQrCodeToken and generateInvoiceNumber follow structured tenant formats', () => {
  const token = generateQrCodeToken('ironforge-club', '12345678-aaaa-bbbb');
  assert.equal(token, 'GYM-IRON-12345678');

  const invoice = generateInvoiceNumber(new Date(2026, 11, 1, 10, 0, 0), '9a2f');
  assert.equal(invoice, 'INV-20261201-9A2F');
});

test('findRecentCheckIn prevents duplicate check-ins within 2-hour window', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0);
  const recentIso = new Date(2026, 11, 1, 8, 45, 0).toISOString(); // 75m ago
  const oldIso = new Date(2026, 11, 1, 7, 30, 0).toISOString(); // 2.5h ago

  const logs: Attendance[] = [
    {
      id: 'a1',
      tenantId: 'gym1',
      memberId: 'm1',
      memberName: 'Rohan',
      method: 'Geofence',
      checkInTime: recentIso,
      checkedInAt: recentIso,
      createdAt: recentIso,
    },
    {
      id: 'a2',
      tenantId: 'gym1',
      memberId: 'm2',
      memberName: 'Neha',
      method: 'Manual',
      checkInTime: oldIso,
      checkedInAt: oldIso,
      createdAt: oldIso,
    },
  ];

  assert.equal(findRecentCheckIn(logs, 'm1', now)?.id, 'a1');
  assert.equal(findRecentCheckIn(logs, 'm2', now), null);
});

test('filterMembersList and findMemberByScanInput support search, dynamic filters, and member tokens', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0);
  const members: Member[] = [
    {
      id: 'm1',
      tenantId: 't1',
      name: 'Rohan Sharma',
      email: 'rohan@example.com',
      phone: '+91 9876543210',
      status: 'active',
      expiryDate: '2026-12-20',
      qrCodeToken: 'GYM-IRON-AAAA1111',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'm2',
      tenantId: 't1',
      name: 'Neha Kapoor',
      email: 'neha@example.com',
      phone: '+91 9123456789',
      status: 'active',
      expiryDate: '2026-12-04',
      qrCodeToken: 'GYM-IRON-BBBB2222',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'm3',
      tenantId: 't1',
      name: 'Vikram Singh',
      email: 'vikram@example.com',
      phone: '+91 9988776655',
      status: 'active',
      expiryDate: '2026-11-20',
      qrCodeToken: 'GYM-IRON-CCCC3333',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'm4',
      tenantId: 't1',
      name: 'Walk-in Cold',
      email: 'walkin@example.com',
      phone: '+91 9000011111',
      status: 'pending',
      expiryDate: '2026-12-01',
      qrCodeToken: 'GYM-IRON-DDDD4444',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  assert.equal(filterMembersList(members, '', 'all', now).length, 4);
  assert.equal(filterMembersList(members, '', 'active', now).length, 2);
  assert.equal(filterMembersList(members, '', 'expiring', now).map((m) => m.id).join(','), 'm2');
  assert.equal(filterMembersList(members, '', 'expired', now).map((m) => m.id).join(','), 'm3');
  assert.equal(filterMembersList(members, '91234', 'all', now)[0]?.id, 'm2');
  assert.equal(findMemberByScanInput(members, ' gym-iron-bbbb2222 ')?.id, 'm2');
});

test('getTodaysAttendance and computeCurrentMonthRevenue filter to current day and month', () => {
  const now = new Date(2026, 11, 1, 14, 0, 0);
  const todayEarly = new Date(2026, 11, 1, 7, 30, 0).toISOString();
  const todayLate = new Date(2026, 11, 1, 11, 0, 0).toISOString();
  const yesterday = new Date(2026, 10, 30, 18, 0, 0).toISOString();

  const todays = getTodaysAttendance(
    [
      {
        id: '1',
        tenantId: 't1',
        memberId: 'm1',
        memberName: 'A',
        method: 'Geofence',
        checkInTime: todayEarly,
        checkedInAt: todayEarly,
        createdAt: todayEarly,
      },
      {
        id: '2',
        tenantId: 't1',
        memberId: 'm2',
        memberName: 'B',
        method: 'Manual',
        checkInTime: todayLate,
        checkedInAt: todayLate,
        createdAt: todayLate,
      },
      {
        id: '3',
        tenantId: 't1',
        memberId: 'm3',
        memberName: 'C',
        method: 'Geofence',
        checkInTime: yesterday,
        checkedInAt: yesterday,
        createdAt: yesterday,
      },
    ],
    now,
  );
  assert.deepEqual(
    todays.map((t) => t.id),
    ['2', '1'],
  );

  const revenue = computeCurrentMonthRevenue(
    [
      { status: 'paid', amount: 2499, paidAt: todayEarly, createdAt: todayEarly },
      { status: 'paid', amount: 6499, paidAt: yesterday, createdAt: yesterday },
      { status: 'pending', amount: 5000, paidAt: todayLate, createdAt: todayLate },
    ],
    now,
  );
  assert.equal(revenue, 2499);
});
