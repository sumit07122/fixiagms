import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { getAdminDb } from './firebaseAdmin.js';

export interface AuditLogInput {
  actorUid: string;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetTenantId?: string | null;
  targetEntityId?: string | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
}

export interface AuditLogEntry extends AuditLogInput {
  id: string;
  createdAt: string;
}

/**
 * Appends an immutable audit trail entry to the server-write-only Firestore `auditLogs` collection.
 */
export async function writeAuditLog(
  input: AuditLogInput,
  options?: { db?: Firestore; now?: Date },
): Promise<string | null> {
  try {
    const db = options?.db ?? getAdminDb();
    const now = options?.now ?? new Date();
    const ref = db.collection('auditLogs').doc();
    await ref.set({
      actorUid: input.actorUid,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: input.action,
      targetTenantId: input.targetTenantId ?? null,
      targetEntityId: input.targetEntityId ?? null,
      details: input.details ?? {},
      ip: input.ip ?? null,
      createdAtIso: now.toISOString(),
      createdAt: Timestamp.fromDate(now),
    });
    return ref.id;
  } catch (err) {
    console.warn(
      'Non-blocking Firestore audit log skipped:',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

/**
 * Lists recent audit logs from Firestore `auditLogs` (optionally scoped to a tenantId).
 */
export async function listFirestoreAuditLogs(
  options?: { db?: Firestore; tenantId?: string; limit?: number },
): Promise<AuditLogEntry[]> {
  const db = options?.db ?? getAdminDb();
  const maxItems = Math.max(1, Math.min(200, options?.limit ?? 60));
  const col = db.collection('auditLogs');

  const snap = options?.tenantId
    ? await col.where('targetTenantId', '==', options.tenantId).get()
    : await col.limit(maxItems * 2).get();

  const entries: AuditLogEntry[] = snap.docs.map((doc) => {
    const data = doc.data() as Record<string, unknown>;
    const rawCreatedAt = data.createdAtIso ?? data.createdAt;
    let createdAtStr = '';
    if (typeof rawCreatedAt === 'string') {
      createdAtStr = rawCreatedAt;
    } else if (
      rawCreatedAt &&
      typeof rawCreatedAt === 'object' &&
      'toDate' in rawCreatedAt &&
      typeof (rawCreatedAt as { toDate: () => Date }).toDate === 'function'
    ) {
      createdAtStr = (rawCreatedAt as { toDate: () => Date }).toDate().toISOString();
    }
    return {
      id: doc.id,
      actorUid: String(data.actorUid ?? ''),
      actorEmail: String(data.actorEmail ?? ''),
      actorRole: String(data.actorRole ?? ''),
      action: String(data.action ?? ''),
      targetTenantId: typeof data.targetTenantId === 'string' ? data.targetTenantId : null,
      targetEntityId: typeof data.targetEntityId === 'string' ? data.targetEntityId : null,
      details:
        data.details && typeof data.details === 'object'
          ? (data.details as Record<string, unknown>)
          : {},
      ip: typeof data.ip === 'string' ? data.ip : null,
      createdAt: createdAtStr,
    };
  });

  return entries
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, maxItems);
}
