export const DEFAULT_GEOFENCE_RADIUS_METERS = 100;
export const MIN_GEOFENCE_RADIUS_METERS = 50;
export const MAX_GEOFENCE_RADIUS_METERS = 500;
export const GEOFENCE_EXIT_HYSTERESIS_METERS = 35;
export const LOCATION_STALE_DAYS = 30;

export const DEFAULT_CHECKOUT_PROMPT_TEMPLATE =
  'You left {gym} ({distance}m away) after a {duration} min session. Please confirm your check-out or tap "Still at Gym" if GPS drifted.';

export interface GeoCoords {
  lat: number;
  lng: number;
}

export interface ActiveAttendanceLike {
  id: string;
  memberId: string;
  memberName: string;
  status?: 'checked_in' | 'checked_out';
  checkInTime?: string | null;
  checkedInAt?: unknown;
  dateIso?: string | null;
}

export type GeofenceTransitionAction =
  | 'check_in'
  | 'check_out'
  | 'inside_stay'
  | 'outside_idle'
  | 'limit_reached'
  | 'no_gym_location';

export interface GeofenceTransitionResult {
  action: GeofenceTransitionAction;
  distanceM: number | null;
  effectiveRadiusM: number;
  exitThresholdM: number;
}

/**
 * Pure Haversine distance between two WGS-84 coordinates in meters (rounded to 1 decimal).
 */
export function calculateDistanceMeters(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(R * c * 10) / 10;
}

export function clampGeofenceRadius(radius?: number | null): number {
  if (typeof radius !== 'number' || !Number.isFinite(radius)) {
    return DEFAULT_GEOFENCE_RADIUS_METERS;
  }
  return Math.max(
    MIN_GEOFENCE_RADIUS_METERS,
    Math.min(MAX_GEOFENCE_RADIUS_METERS, Math.round(radius)),
  );
}

/**
 * Evaluates whether a live member coordinate should auto-check-in, auto-check-out,
 * or stay idle using hysteresis to prevent boundary GPS jitter.
 */
export function evaluateGeofenceTransition(input: {
  memberCoords: GeoCoords;
  gymCoords: GeoCoords | null;
  radiusMeters?: number | null;
  activeSession: ActiveAttendanceLike | null;
  todaysCompletedOrActiveCount: number;
  dailyCheckInLimit?: number | null;
}): GeofenceTransitionResult {
  const effectiveRadiusM = clampGeofenceRadius(input.radiusMeters);
  const exitThresholdM = effectiveRadiusM + GEOFENCE_EXIT_HYSTERESIS_METERS;

  if (
    !input.gymCoords ||
    !Number.isFinite(input.gymCoords.lat) ||
    !Number.isFinite(input.gymCoords.lng)
  ) {
    return {
      action: 'no_gym_location',
      distanceM: null,
      effectiveRadiusM,
      exitThresholdM,
    };
  }

  const distanceM = calculateDistanceMeters(input.memberCoords, input.gymCoords);
  const hasActiveSession = Boolean(
    input.activeSession && input.activeSession.status !== 'checked_out',
  );

  if (!hasActiveSession) {
    if (distanceM <= effectiveRadiusM) {
      const limit =
        typeof input.dailyCheckInLimit === 'number' && input.dailyCheckInLimit > 0
          ? Math.round(input.dailyCheckInLimit)
          : 4;
      if (input.todaysCompletedOrActiveCount >= limit) {
        return {
          action: 'limit_reached',
          distanceM,
          effectiveRadiusM,
          exitThresholdM,
        };
      }
      return {
        action: 'check_in',
        distanceM,
        effectiveRadiusM,
        exitThresholdM,
      };
    }
    return {
      action: 'outside_idle',
      distanceM,
      effectiveRadiusM,
      exitThresholdM,
    };
  }

  if (distanceM > exitThresholdM) {
    return {
      action: 'check_out',
      distanceM,
      effectiveRadiusM,
      exitThresholdM,
    };
  }

  return {
    action: 'inside_stay',
    distanceM,
    effectiveRadiusM,
    exitThresholdM,
  };
}

export function computeSessionDurationMinutes(
  checkInIso: string,
  checkOutIso: string,
): number {
  const start = new Date(checkInIso).getTime();
  const end = new Date(checkOutIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 1;
  }
  return Math.max(1, Math.round((end - start) / 60000));
}

export function buildCheckInNotificationMessage(input: {
  memberName: string;
  gymName: string;
  distanceM: number;
}): string {
  const firstName = input.memberName.trim().split(/\s+/)[0] || 'Member';
  return `Welcome ${firstName}! You entered ${input.gymName} (${Math.round(input.distanceM)}m from club pin). Your attendance is recorded automatically.`;
}

export function buildCheckOutConfirmationMessage(input: {
  memberName: string;
  gymName: string;
  distanceM: number;
  durationMinutes: number;
  template?: string | null;
}): string {
  const firstName = input.memberName.trim().split(/\s+/)[0] || 'Member';
  const rawTemplate =
    input.template && input.template.trim()
      ? input.template.trim()
      : DEFAULT_CHECKOUT_PROMPT_TEMPLATE;

  return rawTemplate
    .replaceAll('{name}', firstName)
    .replaceAll('{gym}', input.gymName || 'your gym')
    .replaceAll('{distance}', String(Math.round(input.distanceM)))
    .replaceAll('{duration}', String(Math.max(1, Math.round(input.durationMinutes))));
}

/**
 * Checks whether a cached geocoded location is older than 30 days (Maps ToS refresh window).
 */
export function isLocationStale(
  locationUpdatedAt?: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (!locationUpdatedAt) return true;
  const parsed = new Date(locationUpdatedAt).getTime();
  if (!Number.isFinite(parsed)) return true;
  const maxAgeMs = LOCATION_STALE_DAYS * 24 * 60 * 60 * 1000;
  return nowMs - parsed > maxAgeMs;
}

/**
 * Classifies Maps / Routes / Places quota exhaustion without false positives on 0 results.
 */
export function isMapsQuotaError(error: unknown): boolean {
  if (!error) return false;
  const msg =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null
        ? `${String((error as { name?: unknown }).name ?? '')} ${String((error as { message?: unknown }).message ?? '')} ${String((error as { status?: unknown }).status ?? '')} ${String((error as { code?: unknown }).code ?? '')}`
        : String(error);

  return /(OverQuotaMapError|QuotaExceededError|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|\b429\b|quota exceeded)/i.test(
    msg,
  );
}
