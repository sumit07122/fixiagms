export type PerformanceModePreference = 'auto' | 'lite' | 'full';
export type EffectivePerformanceMode = 'lite' | 'full';

export interface DeviceCapabilities {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  saveData?: boolean;
  effectiveType?: string;
  prefersReducedMotion?: boolean;
  prefersReducedTransparency?: boolean;
  userAgent?: string;
}

export const PERF_MODE_STORAGE_KEY = 'fixia_perf_mode';

const SLOW_NETWORK_TYPES = new Set(['slow-2g', '2g', '3g']);

export function detectLowEndAndroidDevice(caps: DeviceCapabilities): boolean {
  if (caps.saveData) return true;
  if (caps.prefersReducedTransparency) return true;
  if (caps.effectiveType && SLOW_NETWORK_TYPES.has(caps.effectiveType.toLowerCase())) {
    return true;
  }
  if (typeof caps.deviceMemory === 'number' && caps.deviceMemory > 0 && caps.deviceMemory <= 4) {
    return true;
  }
  const isAndroid = /android/i.test(caps.userAgent ?? '');
  if (
    isAndroid &&
    typeof caps.hardwareConcurrency === 'number' &&
    caps.hardwareConcurrency > 0 &&
    caps.hardwareConcurrency <= 4
  ) {
    return true;
  }
  return false;
}

export function resolvePerformanceMode(
  preference: PerformanceModePreference,
  caps: DeviceCapabilities,
): EffectivePerformanceMode {
  if (preference === 'lite') return 'lite';
  if (preference === 'full') return 'full';
  return detectLowEndAndroidDevice(caps) ? 'lite' : 'full';
}

export function readBrowserDeviceCapabilities(): DeviceCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {};
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const match = (q: string) =>
    typeof window.matchMedia === 'function' ? window.matchMedia(q).matches : false;

  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    saveData: nav.connection?.saveData,
    effectiveType: nav.connection?.effectiveType,
    prefersReducedMotion: match('(prefers-reduced-motion: reduce)'),
    prefersReducedTransparency: match('(prefers-reduced-transparency: reduce)'),
    userAgent: nav.userAgent,
  };
}

export function readStoredPerformancePref(): PerformanceModePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(PERF_MODE_STORAGE_KEY);
    if (raw === 'lite' || raw === 'full' || raw === 'auto') return raw;
  } catch {
    // Ignore storage restrictions
  }
  return 'auto';
}

export function writeStoredPerformancePref(pref: PerformanceModePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PERF_MODE_STORAGE_KEY, pref);
  } catch {
    // Ignore storage restrictions
  }
}

export function applyPerformanceModeToDocument(mode: EffectivePerformanceMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.perf = mode;
}

/**
 * Pure policy verifier mirroring vite.config.ts Workbox rules:
 * App-shell static assets may be cached; API money/auth/attendance routes and
 * Firestore RPC endpoints MUST NEVER be cached in Service Worker Cache Storage.
 */
export function isServiceWorkerCacheAllowed(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'https://gms.fixia.in');
  } catch {
    return false;
  }

  const pathname = parsed.pathname.toLowerCase();
  const host = parsed.hostname.toLowerCase();

  // Strictly block all backend API routes (payments, billing, UTR, attendance, store, admin)
  if (pathname.startsWith('/api/') || pathname === '/api' || pathname.startsWith('/__/')) {
    return false;
  }

  // Strictly block live Firebase Auth & Firestore RPC hosts
  if (
    host === 'firestore.googleapis.com' ||
    host === 'identitytoolkit.googleapis.com' ||
    host === 'securetoken.googleapis.com'
  ) {
    return false;
  }

  // Never cache internal reference assets
  if (pathname.includes('/assets/aistudio/')) {
    return false;
  }

  // Allow Google Fonts stylesheets/woff2
  if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') {
    return true;
  }

  // Allow same-origin App Shell files
  if (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/manifest.json' ||
    /\.(?:js|css|html|ico|png|svg|webp|woff2)$/.test(pathname)
  ) {
    return true;
  }

  return false;
}
