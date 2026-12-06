import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectLowEndAndroidDevice,
  isServiceWorkerCacheAllowed,
  resolvePerformanceMode,
} from './devicePerformance';
import {
  MEMBER_TRANSLATIONS,
  translateMember,
  type MemberTranslationKey,
} from './memberI18n';

describe('Stage 10 — PWA Manifest & App-Shell-Only Cache Policy', () => {
  it('validates public/manifest.json installability standards', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/manifest.json'), 'utf-8');
    const manifest = JSON.parse(raw) as {
      id: string;
      name: string;
      short_name: string;
      start_url: string;
      scope: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };

    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);

    const has192Any = manifest.icons.some(
      (i) => i.sizes === '192x192' && i.type === 'image/png' && i.purpose === 'any',
    );
    const has512Any = manifest.icons.some(
      (i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'any',
    );
    const has512Maskable = manifest.icons.some(
      (i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'maskable',
    );
    const hasCombinedAnyMaskable = manifest.icons.some((i) => i.purpose === 'any maskable');

    expect(has192Any).toBe(true);
    expect(has512Any).toBe(true);
    expect(has512Maskable).toBe(true);
    expect(hasCombinedAnyMaskable).toBe(false);
  });

  it('never caches /api/* money/attendance routes or Firestore RPC calls in the Service Worker', () => {
    // Money, payment, UTR, billing, attendance, and auth endpoints MUST NOT be cached
    expect(isServiceWorkerCacheAllowed('/api/payments/approve')).toBe(false);
    expect(isServiceWorkerCacheAllowed('/api/payments/submit-utr')).toBe(false);
    expect(isServiceWorkerCacheAllowed('/api/billing/subscription-status')).toBe(false);
    expect(isServiceWorkerCacheAllowed('/api/attendance/geofence')).toBe(false);
    expect(isServiceWorkerCacheAllowed('/api/store/orders')).toBe(false);
    expect(isServiceWorkerCacheAllowed('/api/health')).toBe(false);
    expect(
      isServiceWorkerCacheAllowed('https://firestore.googleapis.com/v1/projects/fixia/databases'),
    ).toBe(false);
    expect(
      isServiceWorkerCacheAllowed('https://identitytoolkit.googleapis.com/v1/accounts:lookup'),
    ).toBe(false);
    expect(isServiceWorkerCacheAllowed('/assets/aistudio/image_c3a62507.png')).toBe(false);

    // App Shell static assets & fonts ARE allowed
    expect(isServiceWorkerCacheAllowed('/')).toBe(true);
    expect(isServiceWorkerCacheAllowed('/index.html')).toBe(true);
    expect(isServiceWorkerCacheAllowed('/manifest.json')).toBe(true);
    expect(isServiceWorkerCacheAllowed('/assets/portal-member-abc123.js')).toBe(true);
    expect(isServiceWorkerCacheAllowed('/assets/store_whey.webp')).toBe(true);
    expect(isServiceWorkerCacheAllowed('/pwa-192x192.png')).toBe(true);
    expect(
      isServiceWorkerCacheAllowed('https://fonts.gstatic.com/s/dmsans/v17/font.woff2'),
    ).toBe(true);
  });
});

describe('Stage 10 — Low-End Android Performance Detection', () => {
  it('activates lite mode automatically on constrained Android hardware or Save-Data', () => {
    expect(
      detectLowEndAndroidDevice({
        deviceMemory: 3,
        hardwareConcurrency: 8,
        userAgent: 'Mozilla/5.0 (Linux; Android 12; Redmi 10)',
      }),
    ).toBe(true);

    expect(
      detectLowEndAndroidDevice({
        deviceMemory: 6,
        hardwareConcurrency: 4,
        userAgent: 'Mozilla/5.0 (Linux; Android 11; Moto G)',
      }),
    ).toBe(true);

    expect(detectLowEndAndroidDevice({ saveData: true })).toBe(true);
    expect(detectLowEndAndroidDevice({ effectiveType: '3g' })).toBe(true);
    expect(detectLowEndAndroidDevice({ prefersReducedTransparency: true })).toBe(true);

    expect(
      detectLowEndAndroidDevice({
        deviceMemory: 8,
        hardwareConcurrency: 8,
        effectiveType: '4g',
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
      }),
    ).toBe(false);
  });

  it('respects explicit user overrides (lite / full) over auto detection', () => {
    const lowEndCaps = { deviceMemory: 2, saveData: true };
    const highEndCaps = { deviceMemory: 8, hardwareConcurrency: 8, effectiveType: '4g' };

    expect(resolvePerformanceMode('auto', lowEndCaps)).toBe('lite');
    expect(resolvePerformanceMode('auto', highEndCaps)).toBe('full');
    expect(resolvePerformanceMode('lite', highEndCaps)).toBe('lite');
    expect(resolvePerformanceMode('full', lowEndCaps)).toBe('full');
  });
});

describe('Stage 10 — Member PWA Hindi (i18n) Parity & Interpolation', () => {
  it('provides a complete Devanagari Hindi translation for every English Member PWA key', () => {
    const enKeys = Object.keys(MEMBER_TRANSLATIONS.en) as MemberTranslationKey[];
    const hiKeys = Object.keys(MEMBER_TRANSLATIONS.hi) as MemberTranslationKey[];

    expect(hiKeys.sort()).toEqual(enKeys.sort());

    const devanagariRegex = /[\u0900-\u097F]/;
    for (const key of enKeys) {
      const enVal = MEMBER_TRANSLATIONS.en[key];
      const hiVal = MEMBER_TRANSLATIONS.hi[key];
      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(hiVal.trim().length).toBeGreaterThan(0);
      expect(devanagariRegex.test(hiVal)).toBe(true);
    }
  });

  it('interpolates dynamic placeholders cleanly in both English and Hindi', () => {
    expect(translateMember('en', 'pass.streak', { days: 12 })).toBe('12d Streak');
    expect(translateMember('hi', 'pass.streak', { days: 12 })).toBe('12 दिन स्ट्रीक');

    expect(
      translateMember('hi', 'pass.moveWithin', { radius: 100, gymName: 'IronForge' }),
    ).toBe('IronForge के 100मी भीतर आएं');

    expect(translateMember('hi', 'tab.home')).toBe('होम');
    expect(translateMember('hi', 'pass.tapToCheckIn')).toBe('चेक-इन के लिए टैप करें');
  });
});
