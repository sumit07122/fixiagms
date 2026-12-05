import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCheckInNotificationMessage,
  buildCheckOutConfirmationMessage,
  calculateDistanceMeters,
  clampGeofenceRadius,
  computeSessionDurationMinutes,
  evaluateGeofenceTransition,
  isLocationStale,
  isMapsQuotaError,
} from './geofenceAttendance.js';

const GYM = { lat: 12.9716, lng: 77.5946 };

test('calculateDistanceMeters computes accurate distance in meters', () => {
  assert.equal(calculateDistanceMeters(GYM, GYM), 0);
  // ~0.001 deg lat is ~111m
  const nearby = { lat: 12.9725, lng: 77.5946 };
  const d = calculateDistanceMeters(GYM, nearby);
  assert.ok(d > 90 && d < 115, `Expected ~100m, got ${d}`);
});

test('clampGeofenceRadius bounds values cleanly between 50m and 500m', () => {
  assert.equal(clampGeofenceRadius(null), 100);
  assert.equal(clampGeofenceRadius(10), 50);
  assert.equal(clampGeofenceRadius(150), 150);
  assert.equal(clampGeofenceRadius(9999), 500);
});

test('evaluateGeofenceTransition handles auto check-in, hysteresis stay, and auto check-out', () => {
  // Inside 100m -> auto check-in
  const enter = evaluateGeofenceTransition({
    memberCoords: { lat: 12.9719, lng: 77.5946 }, // ~33m
    gymCoords: GYM,
    radiusMeters: 100,
    activeSession: null,
    todaysCompletedOrActiveCount: 0,
  });
  assert.equal(enter.action, 'check_in');
  assert.ok((enter.distanceM ?? 999) <= 100);

  // Within hysteresis buffer (115m > 100m, <= 135m) while checked_in -> inside_stay
  const activeSession = {
    id: 'att_1',
    memberId: 'mem_1',
    memberName: 'Rohan Sharma',
    status: 'checked_in' as const,
    checkInTime: '2026-12-05T07:00:00.000Z',
  };
  const buffer = evaluateGeofenceTransition({
    memberCoords: { lat: 12.97265, lng: 77.5946 }, // ~116m
    gymCoords: GYM,
    radiusMeters: 100,
    activeSession,
    todaysCompletedOrActiveCount: 1,
  });
  assert.equal(buffer.action, 'inside_stay');

  // Outside hysteresis (180m > 135m) while checked_in -> check_out
  const exit = evaluateGeofenceTransition({
    memberCoords: { lat: 12.9735, lng: 77.5946 }, // ~211m
    gymCoords: GYM,
    radiusMeters: 100,
    activeSession,
    todaysCompletedOrActiveCount: 1,
  });
  assert.equal(exit.action, 'check_out');

  // Daily check-in limit enforced
  const limited = evaluateGeofenceTransition({
    memberCoords: GYM,
    gymCoords: GYM,
    radiusMeters: 100,
    activeSession: null,
    todaysCompletedOrActiveCount: 4,
    dailyCheckInLimit: 4,
  });
  assert.equal(limited.action, 'limit_reached');
});

test('notification message builders format check-in welcome and check-out confirmation prompts', () => {
  const checkInMsg = buildCheckInNotificationMessage({
    memberName: 'Rohan Sharma',
    gymName: 'IronForge Fitness',
    distanceM: 22.4,
  });
  assert.match(checkInMsg, /Rohan/);
  assert.match(checkInMsg, /IronForge Fitness/);
  assert.match(checkInMsg, /22m/);

  const checkOutMsg = buildCheckOutConfirmationMessage({
    memberName: 'Rohan Sharma',
    gymName: 'IronForge Fitness',
    distanceM: 185,
    durationMinutes: 54,
  });
  assert.match(checkOutMsg, /IronForge Fitness/);
  assert.match(checkOutMsg, /185m/);
  assert.match(checkOutMsg, /54 min/);
  assert.match(checkOutMsg, /Still at Gym/i);
});

test('computeSessionDurationMinutes, isLocationStale, and isMapsQuotaError work accurately', () => {
  assert.equal(
    computeSessionDurationMinutes('2026-12-05T07:00:00.000Z', '2026-12-05T07:45:00.000Z'),
    45,
  );
  assert.equal(
    computeSessionDurationMinutes('2026-12-05T07:00:00.000Z', '2026-12-05T07:00:10.000Z'),
    1,
  );

  const now = Date.UTC(2026, 11, 5);
  assert.equal(isLocationStale(new Date(now - 31 * 86400000).toISOString(), now), true);
  assert.equal(isLocationStale(new Date(now - 10 * 86400000).toISOString(), now), false);

  assert.equal(isMapsQuotaError(new Error('Google Maps JavaScript API error: OverQuotaMapError')), true);
  assert.equal(isMapsQuotaError('RESOURCE_EXHAUSTED 429'), true);
  assert.equal(isMapsQuotaError(new Error('ZERO_RESULTS')), false);
});
