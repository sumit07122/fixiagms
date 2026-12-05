import test from 'node:test';
import assert from 'node:assert/strict';
import type { Attendance, Lead, Member, Payment } from '../types/schema.js';
import {
  buildCsvDocument,
  buildGymPulse,
  buildMemberStatusMix,
  buildOwnerNotifications,
  buildPaymentMethodMix,
  buildRenewalRadar,
  buildRevenueTrendSeries,
  searchCommandPalette,
} from './dashboardAnalytics.js';

const REF_DATE = new Date(2026, 4, 15, 11, 30, 0); // 2026-05-15

function makeMember(id: string, expiryDate: string, status: Member['status'] = 'active'): Member {
  return {
    id,
    tenantId: 'gym-1',
    name: `Member ${id}`,
    email: `${id}@example.com`,
    phone: '9876543210',
    planId: 'p1',
    planName: 'Monthly Pro',
    startDate: '2026-04-15',
    expiryDate,
    status,
    createdAt: '2026-04-15T00:00:00Z',
  };
}

test('buildRenewalRadar categorizes expiring today, within 3 days, within 7 days, and overdue cleanly', () => {
  const members: Member[] = [
    makeMember('today', '2026-05-15'),
    makeMember('d2', '2026-05-17'),
    makeMember('d6', '2026-05-21'),
    makeMember('late', '2026-05-10'),
    makeMember('healthy', '2026-06-20'),
    makeMember('paused', '2026-05-15', 'paused'),
  ];

  const radar = buildRenewalRadar(members, REF_DATE);
  assert.equal(radar.expiringToday.length, 1);
  assert.equal(radar.expiringToday[0].member.id, 'today');
  assert.equal(radar.within3Days.length, 1);
  assert.equal(radar.within3Days[0].member.id, 'd2');
  assert.equal(radar.within7Days.length, 1);
  assert.equal(radar.within7Days[0].member.id, 'd6');
  assert.equal(radar.overdue.length, 1);
  assert.equal(radar.overdue[0].member.id, 'late');
  assert.equal(radar.totalUrgent, 4);
});

test('buildGymPulse only reports live occupancy when check-in/out session state is tracked', () => {
  const legacyOnly: Attendance[] = [
    {
      id: 'a1',
      tenantId: 'gym-1',
      memberId: 'm1',
      memberName: 'Aarav',
      dateIso: '2026-05-15',
      checkInTime: '2026-05-15T07:15:00',
      checkedInAt: '2026-05-15T07:15:00',
      method: 'Manual',
      createdAt: '2026-05-15T07:15:00Z',
    },
  ];
  const pulseLegacy = buildGymPulse(legacyOnly, REF_DATE);
  assert.equal(pulseLegacy.todayCheckIns, 1);
  assert.equal(pulseLegacy.hasReliableOccupancy, false);
  assert.equal(pulseLegacy.reliableOccupancyCount, null);
  assert.equal(pulseLegacy.peakHourLabel, '7:00 AM');

  const tracked: Attendance[] = [
    {
      id: 'a2',
      tenantId: 'gym-1',
      memberId: 'm1',
      memberName: 'Aarav',
      dateIso: '2026-05-15',
      checkInTime: '2026-05-15T07:15:00',
      checkedInAt: '2026-05-15T07:15:00',
      status: 'checked_in',
      method: 'Manual',
      createdAt: '2026-05-15T07:15:00Z',
    },
    {
      id: 'a3',
      tenantId: 'gym-1',
      memberId: 'm2',
      memberName: 'Diya',
      dateIso: '2026-05-15',
      checkInTime: '2026-05-15T07:30:00',
      checkedInAt: '2026-05-15T07:30:00',
      checkOutTime: '2026-05-15T08:45:00',
      status: 'checked_out',
      method: 'Manual',
      createdAt: '2026-05-15T07:30:00Z',
    },
  ];
  const pulseTracked = buildGymPulse(tracked, REF_DATE);
  assert.equal(pulseTracked.hasReliableOccupancy, true);
  assert.equal(pulseTracked.reliableOccupancyCount, 1);
  assert.equal(pulseTracked.checkedOutToday, 1);
  assert.equal(pulseTracked.sevenDayCheckIns.length, 7);
});

test('buildRevenueTrendSeries aggregates paid invoices across 7, 30, and 90 day windows', () => {
  const payments: Payment[] = [
    {
      id: 'p1',
      tenantId: 'gym-1',
      memberId: 'm1',
      memberName: 'Aarav',
      amount: 1500,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      paidAt: '2026-05-15T09:00:00',
      createdAt: '2026-05-15T09:00:00Z',
    },
    {
      id: 'p2',
      tenantId: 'gym-1',
      memberId: 'm2',
      memberName: 'Diya',
      amount: 3000,
      currency: 'INR',
      method: 'Cash',
      status: 'paid',
      paidAt: '2026-05-14T10:00:00',
      createdAt: '2026-05-14T10:00:00Z',
    },
    {
      id: 'p3',
      tenantId: 'gym-1',
      memberId: 'm3',
      memberName: 'Kabir',
      amount: 2000,
      currency: 'INR',
      method: 'UPI',
      status: 'pending_verification',
      paidAt: '2026-05-15T10:00:00',
      createdAt: '2026-05-15T10:00:00Z',
    },
  ];

  const series7 = buildRevenueTrendSeries(payments, 7, REF_DATE);
  assert.equal(series7.length, 7);
  assert.equal(series7[series7.length - 1].value, 1500);
  assert.equal(series7[series7.length - 2].value, 3000);

  const series90 = buildRevenueTrendSeries(payments, 90, REF_DATE);
  assert.equal(series90.length, 15);

  const methodMix = buildPaymentMethodMix(payments);
  assert.equal(methodMix.length, 2);
  assert.equal(methodMix[0].label, 'UPI');
  assert.equal(methodMix[0].value, 1500);
});

test('buildOwnerNotifications and searchCommandPalette return actionable prioritized items', () => {
  const members = [makeMember('today', '2026-05-15')];
  const payments: Payment[] = [
    {
      id: 'p1',
      tenantId: 'gym-1',
      memberId: 'today',
      memberName: 'Member today',
      amount: 999,
      currency: 'INR',
      method: 'UPI',
      status: 'pending_verification',
      paidAt: '2026-05-15T08:00:00',
      createdAt: '2026-05-15T08:00:00Z',
    },
  ];
  const leads: Lead[] = [
    {
      id: 'l1',
      tenantId: 'gym-1',
      name: 'Rohan',
      phone: '9999999999',
      source: 'Walk-in',
      status: 'New Inquiry',
      createdAt: '2026-05-15T08:00:00Z',
    },
  ];

  const notifs = buildOwnerNotifications({
    members,
    payments,
    leads,
    attendance: [],
    referenceDate: REF_DATE,
  });
  assert.ok(notifs.some((n) => n.category === 'renewals'));
  assert.ok(notifs.some((n) => n.category === 'payments'));
  assert.ok(notifs.some((n) => n.category === 'operations'));

  const statusMix = buildMemberStatusMix(members, REF_DATE);
  assert.equal(statusMix[0].label, 'Expiring ≤7d');

  const hits = searchCommandPalette('rohan', [
    { id: '1', group: 'Members', title: 'Aarav Sharma', subtitle: 'Monthly', to: '/owner/members' },
    { id: '2', group: 'Leads', title: 'Rohan Mehta', subtitle: 'Walk-in', to: '/owner/leads' },
  ]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, 'Rohan Mehta');

  const csv = buildCsvDocument(['Name', 'Notes'], [['Aarav', 'Paid, "VIP"']]);
  assert.equal(csv, 'Name,Notes\nAarav,"Paid, ""VIP"""');
});
