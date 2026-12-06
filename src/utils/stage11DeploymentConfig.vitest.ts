import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function readRepoFile(relativePath: string): string {
  const fullPath = resolve(process.cwd(), relativePath);
  expect(existsSync(fullPath), `Expected ${relativePath} to exist`).toBe(true);
  return readFileSync(fullPath, 'utf-8');
}

describe('Stage 11 — Staging & Production Deployment Configuration', () => {
  it('configures .firebaserc with default, fixia-staging, and fixia-prod projects', () => {
    const raw = readRepoFile('.firebaserc');
    const parsed = JSON.parse(raw) as {
      projects: Record<string, string>;
    };

    expect(parsed.projects.default).toBe('compact-continuity-qcf5x');
    expect(parsed.projects.staging).toBe('fixia-staging');
    expect(parsed.projects.prod).toBe('fixia-prod');
  });

  it('configures firebase.json with rules, indexes, hosting security headers, and asia-south1 API rewrite', () => {
    const raw = readRepoFile('firebase.json');
    const parsed = JSON.parse(raw) as {
      firestore: { database: string; rules: string; indexes: string };
      hosting: {
        public: string;
        ignore: string[];
        headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
        rewrites: Array<{
          source: string;
          destination?: string;
          run?: { serviceId: string; region: string };
        }>;
      };
    };

    expect(parsed.firestore.rules).toBe('firestore.rules');
    expect(parsed.firestore.indexes).toBe('firestore.indexes.json');
    expect(parsed.hosting.public).toBe('dist');
    expect(parsed.hosting.ignore).toContain('**/assets/aistudio/**');

    const globalHeaderEntry = parsed.hosting.headers.find((h) => h.source === '**');
    expect(globalHeaderEntry).toBeDefined();
    const headerKeys = globalHeaderEntry!.headers.map((h) => h.key);
    expect(headerKeys).toContain('Content-Security-Policy');
    expect(headerKeys).toContain('Strict-Transport-Security');
    expect(headerKeys).toContain('X-Frame-Options');

    const apiRewrite = parsed.hosting.rewrites.find((r) => r.source === '/api/**');
    expect(apiRewrite?.run?.region).toBe('asia-south1');
  });

  it('defines valid composite indexes in firestore.indexes.json covering core multi-tenant queries', () => {
    const raw = readRepoFile('firestore.indexes.json');
    const parsed = JSON.parse(raw) as {
      indexes: Array<{
        collectionGroup: string;
        queryScope: string;
        fields: Array<{ fieldPath: string; order?: string }>;
      }>;
    };

    expect(parsed.indexes.length).toBeGreaterThanOrEqual(12);
    const groups = new Set(parsed.indexes.map((i) => i.collectionGroup));
    expect(groups.has('saasPayments')).toBe(true);
    expect(groups.has('workouts')).toBe(true);
    expect(groups.has('classes')).toBe(true);
    expect(groups.has('classWaitlists')).toBe(true);
    expect(groups.has('ownerClaimInvites')).toBe(true);
    expect(groups.has('attendance')).toBe(true);
    expect(groups.has('payments')).toBe(true);
    expect(groups.has('storeOrders')).toBe(true);
    expect(groups.has('auditLogs')).toBe(true);
  });

  it('provides .env.staging.example and .env.production.example without hardcoded secrets or VITE_ secret leaks', () => {
    const stagingEnv = readRepoFile('.env.staging.example');
    const prodEnv = readRepoFile('.env.production.example');
    const forbiddenGeminiClientKey = ['VITE', 'GEMINI', 'API', 'KEY'].join('_');
    const forbiddenServiceAccountClientKey = ['VITE', 'FIREBASE', 'SERVICE', 'ACCOUNT'].join('_');

    expect(stagingEnv).toContain('FIREBASE_PROJECT_ID="fixia-staging"');
    expect(stagingEnv).toContain('CASHFREE_ENV="sandbox"');
    expect(stagingEnv).toContain('SENTRY_ENVIRONMENT="staging"');
    expect(stagingEnv).not.toContain(forbiddenGeminiClientKey);
    expect(stagingEnv).not.toContain(forbiddenServiceAccountClientKey);

    expect(prodEnv).toContain('FIREBASE_PROJECT_ID="fixia-prod"');
    expect(prodEnv).toContain('CASHFREE_ENV="production"');
    expect(prodEnv).toContain('FIREBASE_APP_CHECK_ENFORCE="true"');
    expect(prodEnv).toContain('RATE_LIMIT_FAIL_CLOSED="true"');
    expect(prodEnv).toContain('VITE_ENABLE_SIMULATOR="false"');
    expect(prodEnv).not.toContain(forbiddenGeminiClientKey);
    expect(prodEnv).not.toContain(forbiddenServiceAccountClientKey);
  });

  it('includes PITR backup/budget automation script and DEPLOY.md with rollback instructions', () => {
    const backupScript = readRepoFile('scripts/setup-gcp-backups-and-budget.sh');
    expect(backupScript).toContain('--enable-pitr');
    expect(backupScript).toContain('firestore backups schedules create');
    expect(backupScript).toContain('billing budgets create');

    const deployDoc = readRepoFile('DEPLOY.md');
    expect(deployDoc).toContain('fixia-staging');
    expect(deployDoc).toContain('fixia-prod');
    expect(deployDoc).toContain('asia-south1');
    expect(deployDoc).toContain('firebase deploy --only firestore:rules,firestore:indexes');
    expect(deployDoc).toContain('Emergency Rollback Procedures');
    expect(deployDoc).toContain('vercel rollback');
    expect(deployDoc).toContain('update-traffic');
  });
});
