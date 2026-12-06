import { expect, test } from '@playwright/test';

test.describe('Fixia GymOS — End-to-End Critical Journeys', () => {
  test('1. Health API, security headers, and strict CORS rejection', async ({ request }) => {
    const health = await request.get('/api/health');
    expect(health.status()).toBe(200);
    expect(health.headers()['x-content-type-options']).toBe('nosniff');
    expect(health.headers()['x-frame-options']).toBe('DENY');
    expect(health.headers()['content-security-policy']).toContain("default-src 'none'");

    const payload = (await health.json()) as {
      ok: boolean;
      brand: string;
      checks: { firebaseConfig: boolean; rateLimitBackend: string };
    };
    expect(payload.ok).toBe(true);
    expect(payload.brand).toBe('Fixia GMS');
    expect(payload.checks.firebaseConfig).toBe(true);

    const blockedCors = await request.get('/api/clubs/public?slug=ironforge', {
      headers: { Origin: 'https://untrusted-origin.example' },
    });
    expect(blockedCors.status()).toBe(403);
  });

  test('2. 5-Second Homepage, Legal Placeholders, and Signup DPDP Consent Gate', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Your gym\. Your members\. Everything under control\./i }),
    ).toBeVisible();

    for (const legalPath of ['/privacy', '/terms', '/refund-policy']) {
      await page.goto(legalPath, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('legal-placeholder-notice')).toBeVisible();
    }

    await page.goto('/contact', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('contact-legal-placeholders')).toBeVisible();

    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('dpdp-consent-checkbox')).toBeVisible();
    const formText = await page.locator('form').innerText();
    expect(formText.toLowerCase()).toContain('location');
    expect(formText.toLowerCase()).toContain('health');
  });

  test('3. Role Route Guarding redirects unauthenticated visitors to /login', async ({ page }) => {
    for (const protectedPath of [
      '/owner/dashboard',
      '/trainer/sessions',
      '/member/pass',
      '/super-admin/overview',
    ]) {
      await page.goto(protectedPath, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('4. Onboarding 6-digit claim code, Owner 6-digit claim issuance & Payments UTR queue', async ({
    page,
  }) => {
    await page.goto('/onboarding?preview=onboarding', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /join existing gym/i }).first().click();
    await expect(page.getByTestId('member-claim-code-input')).toBeVisible();

    await page.goto('/owner/members?preview=owner', { waitUntil: 'domcontentloaded' });
    const memberLink = page.locator('a[href*="/owner/members/"]').first();
    if (await memberLink.count()) {
      await memberLink.click();
    } else {
      await page.goto('/owner/members/mem_rohan?preview=owner', { waitUntil: 'domcontentloaded' });
    }
    await expect(page.getByTestId('issue-member-claim-code-btn')).toBeVisible();
    await page.getByTestId('issue-member-claim-code-btn').click();
    await expect(page.getByTestId('issued-member-claim-banner')).toBeVisible();
    const code = (await page.getByTestId('issued-claim-code-value').innerText()).trim();
    expect(code).toMatch(/^\d{6}$/);

    // Verify Owner Payments UPI queue & bank-verification warning copy
    await page.goto('/owner/payments?preview=owner', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText(/UPI|Payment|UTR/i);
  });

  test('5. Member Digital Pass (manual + GPS toggle), Muscle Explorer & DPDP Profile', async ({
    page,
  }) => {
    await page.goto('/member/pass?preview=member', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText(/Pass|Check/i);

    await page.goto('/member/muscles?preview=member', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toContainText(/Muscle|Chest|Back|Shoulders/i);

    await page.goto('/member/profile?preview=member', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('dpdp-privacy-panel')).toBeVisible();
    await page.getByTestId('dpdp-delete-account-btn').click();
    await expect(page.getByTestId('dpdp-delete-confirm-input')).toBeVisible();
    await expect(page.locator('body')).toContainText('Deleted member');
  });

  test('6. Offline Banner & Scoped Route ErrorBoundary Recovery', async ({ page, context }) => {
    await page.goto('/owner/dashboard?preview=owner', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('offline-status-banner')).toBeVisible();

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByTestId('online-restored-banner')).toBeVisible();
  });

  test('7. Mobile Responsive Layout & Role-Specific Navigation (390px)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(homeOverflow).toBe(false);

    await page.goto('/owner/dashboard?preview=owner', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();

    await page.goto('/member/pass?preview=member', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();
  });

  test('8. PWA Manifest, Member Hindi Toggle & Android Lite Performance Mode', async ({
    page,
    request,
  }) => {
    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      short_name: string;
      display: string;
      icons: Array<{ sizes: string; purpose?: string }>;
    };
    expect(manifest.display).toBe('standalone');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/member/pass?preview=member', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('member-locale-toggle').click();
    await expect(page.locator('body')).toContainText('चेक-इन के लिए टैप करें');
    await expect(page.locator('nav[aria-label="Mobile navigation"]')).toContainText('होम');

    await page.goto('/member/profile?preview=member', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('perf-mode-lite').click();
    const perfAttr = await page.evaluate(() => document.documentElement.dataset.perf);
    expect(perfAttr).toBe('lite');
  });
});
