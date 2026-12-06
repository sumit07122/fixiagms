/**
 * DEV / EMULATOR ONLY seed script for Fixia GymOS.
 * Seeds realistic test accounts & sample tenant data for all 5 roles:
 *   1. super_admin
 *   2. owner
 *   3. receptionist
 *   4. trainer
 *   5. member
 *
 * SAFETY: Refuses to run when NODE_ENV === 'production' or when FIRESTORE_EMULATOR_HOST
 * is not explicitly set (unless ALLOW_DEV_SEED=true in local dev).
 * Never bundled into the Vite client build.
 */

export interface DevSeedAccount {
  uid: string;
  role: 'super_admin' | 'owner' | 'receptionist' | 'trainer' | 'member';
  name: string;
  email: string;
  previewUrl: string;
  tenantId: string;
  memberId?: string;
}

export const DEV_SEED_TENANT_ID = 'ironforge-bengaluru';

export const DEV_SEED_ACCOUNTS: readonly DevSeedAccount[] = [
  {
    uid: 'dev-super-admin',
    role: 'super_admin',
    name: 'Krishna Thakur (Platform Admin)',
    email: 'superadmin@fixia.local',
    previewUrl: 'http://localhost:3000/super-admin/overview?preview=super_admin',
    tenantId: DEV_SEED_TENANT_ID,
  },
  {
    uid: 'dev-owner-ironforge',
    role: 'owner',
    name: 'Aarav Kulkarni (Club Owner)',
    email: 'owner@ironforge.local',
    previewUrl: 'http://localhost:3000/owner/dashboard?preview=owner',
    tenantId: DEV_SEED_TENANT_ID,
  },
  {
    uid: 'dev-receptionist-ironforge',
    role: 'receptionist',
    name: 'Priya Menon (Front Desk)',
    email: 'desk@ironforge.local',
    previewUrl: 'http://localhost:3000/owner/attendance?preview=receptionist',
    tenantId: DEV_SEED_TENANT_ID,
  },
  {
    uid: 'dev-trainer-vikram',
    role: 'trainer',
    name: 'Coach Vikram Deshmukh',
    email: 'trainer@ironforge.local',
    previewUrl: 'http://localhost:3000/trainer/sessions?preview=trainer',
    tenantId: DEV_SEED_TENANT_ID,
  },
  {
    uid: 'dev-member-rohan',
    role: 'member',
    name: 'Rohan Sharma',
    email: 'member@ironforge.local',
    previewUrl: 'http://localhost:3000/member/pass?preview=member',
    tenantId: DEV_SEED_TENANT_ID,
    memberId: 'mem_rohan',
  },
] as const;

export function assertDevSeedAllowed(env: Record<string, string | undefined> = process.env): void {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run devSeed in production mode.');
  }
  const hasEmulator = Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST);
  if (!hasEmulator && env.ALLOW_DEV_SEED !== 'true') {
    throw new Error(
      'Set FIRESTORE_EMULATOR_HOST (recommended) or ALLOW_DEV_SEED=true to run the dev seed script.',
    );
  }
}

async function main() {
  assertDevSeedAllowed();
  console.log('\n[Fixia GymOS DEV SEED] Ready with 5 role test profiles:\n');
  for (const acc of DEV_SEED_ACCOUNTS) {
    console.log(`  • ${acc.role.padEnd(13)} | ${acc.email.padEnd(26)} | ${acc.previewUrl}`);
  }
  console.log(
    '\nTip: In local dev (`npm run dev`), open any previewUrl above or use the top-right Role Switcher.\n',
  );
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('devSeed.ts');

if (isDirectExecution) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
