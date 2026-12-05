import { getSqlDb } from './index.js';
import { users } from './schema.js';

export async function getOrCreateUser(input: {
  uid: string;
  email: string;
  displayName?: string | null;
  role?: string;
  tenantId?: string | null;
}) {
  const db = getSqlDb();
  const safeEmail = (input.email || `${input.uid}@fixia.in`).trim().toLowerCase().slice(0, 254);
  const safeName = (input.displayName || '').trim().slice(0, 120) || null;
  const safeRole = (input.role || 'member').slice(0, 40);
  const safeTenantId = input.tenantId ?? null;

  const rows = await db
    .insert(users)
    .values({
      id: input.uid,
      email: safeEmail,
      displayName: safeName,
      role: safeRole,
      tenantId: safeTenantId,
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        email: safeEmail,
        ...(safeName ? { displayName: safeName } : {}),
        role: safeRole,
        tenantId: safeTenantId,
        updatedAt: new Date(),
      },
    })
    .returning();

  return rows[0];
}
