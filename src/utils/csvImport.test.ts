import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvLine, parseMembersCsv, SAMPLE_MEMBERS_CSV } from './csvImport';
import type { Plan } from '../types/schema';

const SAMPLE_PLANS: Plan[] = [
  {
    id: 'plan_monthly',
    tenantId: 'tenant_1',
    name: 'Monthly Membership',
    durationDays: 30,
    price: 1500,
    currency: 'INR',
    description: '30 day access',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'plan_quarterly',
    tenantId: 'tenant_1',
    name: 'Quarterly Membership',
    durationDays: 90,
    price: 4000,
    currency: 'INR',
    description: '90 day access',
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

test('parseCsvLine handles quoted fields with commas and escaped quotes', () => {
  const row = parseCsvLine('"Sharma, Rohan","9876543210","rohan@gym.in","Monthly ""Pro"" Plan"');
  assert.deepEqual(row, [
    'Sharma, Rohan',
    '9876543210',
    'rohan@gym.in',
    'Monthly "Pro" Plan',
  ]);
});

test('parseMembersCsv parses sample CSV and auto-computes missing expiryDate from plan duration', () => {
  const result = parseMembersCsv(
    SAMPLE_MEMBERS_CSV,
    SAMPLE_PLANS,
    SAMPLE_PLANS[0],
    '2026-12-01',
  );
  assert.equal(result.invalidRows.length, 0);
  assert.equal(result.validRows.length, 3);
  assert.equal(result.validRows[0].name, 'Aarav Verma');
  assert.equal(result.validRows[0].matchedPlanId, 'plan_monthly');
  assert.equal(result.validRows[1].matchedPlanId, 'plan_quarterly');
  // Kabir had empty expiryDate & Monthly plan (30 days) from 2026-12-02 -> 2027-01-01
  assert.equal(result.validRows[2].expiryDate, '2027-01-01');
  assert.equal(result.validRows[2].paymentMethod, 'Cash');
});

test('parseMembersCsv flags missing name, missing contact, and bad email cleanly', () => {
  const csv = [
    'name,phone,email,plan',
    ',9876543210,noname@gym.in,Monthly Membership',
    'No Contact,,,Monthly Membership',
    'Bad Email,9876543210,not-an-email,Monthly Membership',
  ].join('\n');

  const result = parseMembersCsv(csv, SAMPLE_PLANS, SAMPLE_PLANS[0], '2026-12-01');
  assert.equal(result.validRows.length, 0);
  assert.equal(result.invalidRows.length, 3);
  assert.ok(result.invalidRows[0].errors.includes('Missing member name'));
  assert.ok(result.invalidRows[1].errors.includes('Phone or email is required'));
  assert.ok(result.invalidRows[2].errors.includes('Invalid email format'));
});
