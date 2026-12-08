import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { isCloudSqlConfigured, sanitizeSqlError } from '../../db/index.js';
import {
  addWalletTransaction,
  createEquipmentTicket,
  createExpense,
  createInstallmentSchedule,
  deleteExpense,
  listEquipmentTickets,
  listExpenses,
  listInstallments,
  listLockers,
  listPosProducts,
  listPosSales,
  listPtSettlements,
  listWalletTransactions,
  markInstallmentPaid,
  recordPosSaleWithStockUpdate,
  recordPtSettlement,
  updateEquipmentTicketStatus,
  upsertLocker,
  upsertPosProduct,
} from '../../db/erpRepositories.js';
import { getOrCreateUser } from '../../db/users.js';
import type { Tenant } from '../../types/schema.js';
import {
  getTenantWorkspaceMode,
  hasProFeatureAccess,
  isTenantAccessBlocked,
  type ProFeatureKey,
} from '../../utils/tenant.js';
import { authenticateRequest, getAdminDb, type AuthenticatedUser } from '../firebaseAdmin.js';
import { assertNotInspectReadOnly } from '../inspectGuard.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface ErpRouteDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  now?: () => Date;
}

function isStaffOrOwner(role: string): boolean {
  return (
    role === 'super_admin' ||
    role === 'owner' ||
    role === 'manager' ||
    role === 'receptionist'
  );
}

function isOwnerOrManager(role: string): boolean {
  return role === 'super_admin' || role === 'owner' || role === 'manager';
}

function tryResolveDb(deps?: ErpRouteDeps): Firestore | null {
  if (deps?.db) return deps.db;
  try {
    return getAdminDb();
  } catch {
    return null;
  }
}

async function checkErpTenantGuard(
  tenantId: string,
  options: {
    deps?: ErpRouteDeps;
    requiredFeature?: ProFeatureKey;
    allowReadOnlyTrial?: boolean;
  },
): Promise<RouteResult | null> {
  const db = tryResolveDb(options.deps);
  if (!db) return null;
  const now = (options.deps?.now ?? (() => new Date()))();
  const snap = await db.collection('tenants').doc(tenantId).get();
  if (!snap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = snap.data() as Tenant;
  const mode = getTenantWorkspaceMode(tenant, now);
  if (mode === 'suspended' || mode === 'subscription_blocked') {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!options.allowReadOnlyTrial && isTenantAccessBlocked(tenant, now).blocked) {
    return {
      status: 403,
      body: {
        error:
          'Your 14-day free trial has ended. Workspace is in read-only mode — upgrade your plan to make changes.',
      },
    };
  }
  if (options.requiredFeature && !hasProFeatureAccess(tenant, options.requiredFeature)) {
    return {
      status: 403,
      body: {
        error: 'This module requires the Fixia GymOS Pro plan or an enabled feature override.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: options.requiredFeature,
      },
    };
  }
  return null;
}

async function resolveErpActor(
  authHeader: string | string[] | undefined,
  requestedTenantId?: string | null,
  deps?: ErpRouteDeps,
): Promise<{ actor?: AuthenticatedUser; tenantId?: string; error?: RouteResult }> {
  try {
    const fn = deps?.authenticate ?? authenticateRequest;
    const actor = await fn(authHeader);
    const tenantId =
      actor.role === 'super_admin' && requestedTenantId
        ? requestedTenantId
        : actor.tenantId;
    if (!tenantId) {
      return { error: { status: 403, body: { error: 'Active gym workspace required.' } } };
    }
    return { actor, tenantId };
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return {
      error: {
        status,
        body: { error: err instanceof Error ? err.message : 'Authentication required.' },
      },
    };
  }
}

export async function handleGetErpOverview(
  ctx: RouteContext & { query?: Record<string, string | string[] | undefined> },
  deps?: ErpRouteDeps,
): Promise<RouteResult> {
  const reqTenantId =
    typeof ctx.query?.tenantId === 'string' ? ctx.query.tenantId.trim() : undefined;
  const { actor, tenantId, error } = await resolveErpActor(ctx.authHeader, reqTenantId, deps);
  if (error || !actor || !tenantId) return error!;

  const tenantGuard = await checkErpTenantGuard(tenantId, {
    deps,
    allowReadOnlyTrial: true,
  });
  if (tenantGuard) return tenantGuard;

  if (!isCloudSqlConfigured()) {
    return {
      status: 200,
      body: {
        expenses: [],
        ptSettlements: [],
        installments: [],
        posProducts: [],
        posSales: [],
        walletTransactions: [],
        lockers: [],
        equipmentTickets: [],
      },
    };
  }

  try {
    if (actor.role === 'member') {
      const [walletTransactions, installments] = await Promise.all([
        listWalletTransactions(tenantId, actor.memberId || actor.uid),
        listInstallments(tenantId),
      ]);
      const memberId = actor.memberId || actor.uid;
      return {
        status: 200,
        body: {
          walletTransactions,
          installments: installments.filter((i) => i.memberId === memberId),
        },
      };
    }

    const [
      expenses,
      ptSettlements,
      installments,
      posProducts,
      posSales,
      walletTransactions,
      lockers,
      equipmentTickets,
    ] = await Promise.all([
      listExpenses(tenantId),
      listPtSettlements(tenantId),
      listInstallments(tenantId),
      listPosProducts(tenantId),
      listPosSales(tenantId),
      listWalletTransactions(tenantId),
      listLockers(tenantId),
      listEquipmentTickets(tenantId),
    ]);

    return {
      status: 200,
      body: {
        expenses,
        ptSettlements,
        installments,
        posProducts,
        posSales,
        walletTransactions,
        lockers,
        equipmentTickets,
      },
    };
  } catch (err) {
    const mapped = sanitizeSqlError(err);
    return { status: mapped.status, body: { error: mapped.message } };
  }
}

const ExpenseMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    tenantId: z.string().trim().max(128).optional(),
    branchId: z.string().trim().max(128).nullable().optional(),
    category: z.string().trim().min(2).max(60),
    title: z.string().trim().min(2).max(160),
    vendor: z.string().trim().max(120).nullable().optional(),
    amountInr: z.number().positive().max(10000000),
    expenseDate: z.string().trim().min(8).max(20),
    notes: z.string().trim().max(400).nullable().optional(),
  }),
  z.object({
    action: z.literal('delete'),
    tenantId: z.string().trim().max(128).optional(),
    expenseId: z.string().trim().min(2).max(128),
  }),
]);

export async function handleErpExpenses(ctx: RouteContext, deps?: ErpRouteDeps): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const parsed = ExpenseMutationSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message || 'Invalid expense request.' } };
  }

  const { actor, tenantId, error } = await resolveErpActor(
    ctx.authHeader,
    parsed.data.tenantId,
    deps,
  );
  if (error || !actor || !tenantId) return error!;
  if (!isOwnerOrManager(actor.role)) {
    return { status: 403, body: { error: 'Owner or manager permission required for expenses.' } };
  }

  const tenantGuard = await checkErpTenantGuard(tenantId, {
    deps,
    requiredFeature: 'erpFinance',
  });
  if (tenantGuard) return tenantGuard;

  try {
    await getOrCreateUser({
      uid: actor.uid,
      email: actor.email,
      displayName: actor.name,
      role: actor.role,
      tenantId,
    });

    if (parsed.data.action === 'delete') {
      const deleted = await deleteExpense(tenantId, parsed.data.expenseId);
      return deleted
        ? { status: 200, body: { ok: true } }
        : { status: 404, body: { error: 'Expense entry not found.' } };
    }

    const row = await createExpense({
      tenantId,
      branchId: parsed.data.branchId ?? null,
      category: parsed.data.category,
      title: parsed.data.title,
      vendor: parsed.data.vendor ?? null,
      amountInr: parsed.data.amountInr,
      expenseDate: parsed.data.expenseDate,
      notes: parsed.data.notes ?? null,
      createdByUid: actor.uid,
    });
    return { status: 201, body: { ok: true, expense: row } };
  } catch (err) {
    const mapped = sanitizeSqlError(err);
    return { status: mapped.status, body: { error: mapped.message } };
  }
}

const PtSettlementSchema = z.object({
  tenantId: z.string().trim().max(128).optional(),
  trainerUid: z.string().trim().min(1).max(128),
  trainerName: z.string().trim().min(1).max(120),
  periodMonth: z.string().trim().regex(/^\d{4}-\d{2}$/),
  totalSessions: z.number().int().min(0).max(5000),
  grossRevenueInr: z.number().min(0).max(10000000),
  trainerShareInr: z.number().min(0).max(10000000),
  referenceNote: z.string().trim().max(300).nullable().optional(),
});

export async function handleErpPtSettlements(
  ctx: RouteContext,
  deps?: ErpRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const parsed = PtSettlementSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid trainer payout settlement data.' } };
  }

  const { actor, tenantId, error } = await resolveErpActor(
    ctx.authHeader,
    parsed.data.tenantId,
    deps,
  );
  if (error || !actor || !tenantId) return error!;
  if (!isOwnerOrManager(actor.role)) {
    return { status: 403, body: { error: 'Owner or manager permission required to settle payouts.' } };
  }

  const tenantGuard = await checkErpTenantGuard(tenantId, {
    deps,
    requiredFeature: 'erpFinance',
  });
  if (tenantGuard) return tenantGuard;

  try {
    await getOrCreateUser({
      uid: actor.uid,
      email: actor.email,
      displayName: actor.name,
      role: actor.role,
      tenantId,
    });
    const settlement = await recordPtSettlement({
      tenantId,
      trainerUid: parsed.data.trainerUid,
      trainerName: parsed.data.trainerName,
      periodMonth: parsed.data.periodMonth,
      totalSessions: parsed.data.totalSessions,
      grossRevenueInr: parsed.data.grossRevenueInr,
      trainerShareInr: parsed.data.trainerShareInr,
      status: 'settled',
      referenceNote: parsed.data.referenceNote ?? null,
      createdByUid: actor.uid,
    });
    return { status: 201, body: { ok: true, settlement } };
  } catch (err) {
    const mapped = sanitizeSqlError(err);
    return { status: mapped.status, body: { error: mapped.message } };
  }
}

const InstallmentMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_schedule'),
    tenantId: z.string().trim().max(128).optional(),
    memberId: z.string().trim().min(1).max(128),
    memberName: z.string().trim().min(1).max(120),
    planName: z.string().trim().min(1).max(120),
    items: z
      .array(
        z.object({
          installmentNo: z.number().int().min(1).max(24),
          amountInr: z.number().positive().max(1000000),
          dueDate: z.string().trim().min(8).max(20),
        }),
      )
      .min(1)
      .max(24),
    notes: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({
    action: z.literal('mark_paid'),
    tenantId: z.string().trim().max(128).optional(),
    installmentId: z.string().trim().min(2).max(128),
    paymentMethod: z.enum(['UPI', 'Cash', 'Card']).default('UPI'),
  }),
]);

export async function handleErpInstallments(
  ctx: RouteContext,
  deps?: ErpRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const parsed = InstallmentMutationSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid installment schedule request.' } };
  }

  const { actor, tenantId, error } = await resolveErpActor(
    ctx.authHeader,
    parsed.data.tenantId,
    deps,
  );
  if (error || !actor || !tenantId) return error!;
  if (!isStaffOrOwner(actor.role)) {
    return { status: 403, body: { error: 'Staff access required for installments.' } };
  }

  const tenantGuard = await checkErpTenantGuard(tenantId, {
    deps,
    requiredFeature: 'erpFinance',
  });
  if (tenantGuard) return tenantGuard;

  try {
    await getOrCreateUser({
      uid: actor.uid,
      email: actor.email,
      displayName: actor.name,
      role: actor.role,
      tenantId,
    });

    if (parsed.data.action === 'mark_paid') {
      const updated = await markInstallmentPaid({
        tenantId,
        installmentId: parsed.data.installmentId,
        paymentMethod: parsed.data.paymentMethod,
      });
      return updated
        ? { status: 200, body: { ok: true, installment: updated } }
        : { status: 404, body: { error: 'Installment record not found.' } };
    }

    const rows = await createInstallmentSchedule({
      tenantId,
      memberId: parsed.data.memberId,
      memberName: parsed.data.memberName,
      planName: parsed.data.planName,
      items: parsed.data.items,
      notes: parsed.data.notes ?? null,
      createdByUid: actor.uid,
    });
    return { status: 201, body: { ok: true, installments: rows } };
  } catch (err) {
    const mapped = sanitizeSqlError(err);
    return { status: mapped.status, body: { error: mapped.message } };
  }
}

const PosMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('upsert_product'),
    tenantId: z.string().trim().max(128).optional(),
    id: z.string().trim().max(128).optional(),
    sku: z.string().trim().max(60).nullable().optional(),
    name: z.string().trim().min(2).max(120),
    category: z.string().trim().min(2).max(60),
    priceInr: z.number().min(0).max(500000),
    stockQty: z.number().int().min(0).max(100000),
    lowStockThreshold: z.number().int().min(0).max(1000).default(5),
  }),
  z.object({
    action: z.literal('record_sale'),
    tenantId: z.string().trim().max(128).optional(),
    productId: z.string().trim().min(2).max(128),
    memberId: z.string().trim().max(128).nullable().optional(),
    memberName: z.string().trim().max(120).nullable().optional(),
    qty: z.number().int().min(1).max(100),
    paymentMethod: z.enum(['UPI', 'Cash', 'Card', 'Wallet']),
  }),
  z.object({
    action: z.literal('wallet_tx'),
    tenantId: z.string().trim().max(128).optional(),
    memberId: z.string().trim().min(1).max(128),
    memberName: z.string().trim().min(1).max(120),
    txType: z.enum(['credit', 'debit']),
    amountInr: z.number().positive().max(500000),
    reason: z.string().trim().min(2).max(200),
  }),
]);

export async function handleErpPos(ctx: RouteContext, deps?: ErpRouteDeps): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const parsed = PosMutationSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message || 'Invalid POS request.' } };
  }

  const { actor, tenantId, error } = await resolveErpActor(
    ctx.authHeader,
    parsed.data.tenantId,
    deps,
  );
  if (error || !actor || !tenantId) return error!;
  if (!isStaffOrOwner(actor.role)) {
    return { status: 403, body: { error: 'Staff access required for POS & Wallet.' } };
  }
  if (parsed.data.action === 'upsert_product' && !isOwnerOrManager(actor.role)) {
    return { status: 403, body: { error: 'Only owners and managers can manage POS products.' } };
  }

  const tenantGuard = await checkErpTenantGuard(tenantId, {
    deps,
    requiredFeature: 'posStore',
  });
  if (tenantGuard) return tenantGuard;

  try {
    await getOrCreateUser({
      uid: actor.uid,
      email: actor.email,
      displayName: actor.name,
      role: actor.role,
      tenantId,
    });

    if (parsed.data.action === 'upsert_product') {
      const product = await upsertPosProduct({
        id: parsed.data.id,
        tenantId,
        sku: parsed.data.sku ?? null,
        name: parsed.data.name,
        category: parsed.data.category,
        priceInr: parsed.data.priceInr,
        stockQty: parsed.data.stockQty,
        lowStockThreshold: parsed.data.lowStockThreshold,
      });
      return { status: 201, body: { ok: true, product } };
    }

    if (parsed.data.action === 'record_sale') {
      const sale = await recordPosSaleWithStockUpdate({
        tenantId,
        productId: parsed.data.productId,
        memberId: parsed.data.memberId ?? null,
        memberName: parsed.data.memberName ?? null,
        qty: parsed.data.qty,
        paymentMethod: parsed.data.paymentMethod,
        soldByUid: actor.uid,
      });
      return { status: 201, body: { ok: true, sale } };
    }

    const tx = await addWalletTransaction({
      tenantId,
      memberId: parsed.data.memberId,
      memberName: parsed.data.memberName,
      txType: parsed.data.txType,
      amountInr: parsed.data.amountInr,
      reason: parsed.data.reason,
      createdByUid: actor.uid,
    });
    return { status: 201, body: { ok: true, walletTx: tx } };
  } catch (err) {
    const statusCode = (err as Error & { statusCode?: number }).statusCode;
    if (statusCode && statusCode < 500) {
      return { status: statusCode, body: { error: (err as Error).message } };
    }
    const mapped = sanitizeSqlError(err);
    return { status: mapped.status, body: { error: mapped.message } };
  }
}

const OperationsErpMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('upsert_locker'),
    tenantId: z.string().trim().max(128).optional(),
    id: z.string().trim().max(128).optional(),
    lockerNumber: z.string().trim().min(1).max(30),
    memberId: z.string().trim().max(128).nullable().optional(),
    memberName: z.string().trim().max(120).nullable().optional(),
    monthlyFeeInr: z.number().min(0).max(50000).default(500),
    startDate: z.string().trim().max(20).nullable().optional(),
    endDate: z.string().trim().max(20).nullable().optional(),
    status: z.enum(['available', 'occupied', 'maintenance']),
    notes: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({
    action: z.literal('create_ticket'),
    tenantId: z.string().trim().max(128).optional(),
    equipmentName: z.string().trim().min(2).max(120),
    assetCode: z.string().trim().max(60).nullable().optional(),
    issueSummary: z.string().trim().min(3).max(400),
    priority: z.enum(['low', 'medium', 'high']).default('medium'),
  }),
  z.object({
    action: z.literal('update_ticket'),
    tenantId: z.string().trim().max(128).optional(),
    ticketId: z.string().trim().min(2).max(128),
    status: z.enum(['open', 'in_progress', 'resolved']),
    resolutionNotes: z.string().trim().max(400).nullable().optional(),
  }),
]);

export async function handleErpOperations(
  ctx: RouteContext,
  deps?: ErpRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const parsed = OperationsErpMutationSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid locker or equipment request.' } };
  }

  const { actor, tenantId, error } = await resolveErpActor(
    ctx.authHeader,
    parsed.data.tenantId,
    deps,
  );
  if (error || !actor || !tenantId) return error!;

  const tenantGuard = await checkErpTenantGuard(tenantId, { deps });
  if (tenantGuard) return tenantGuard;

  try {
    await getOrCreateUser({
      uid: actor.uid,
      email: actor.email,
      displayName: actor.name,
      role: actor.role,
      tenantId,
    });

    if (parsed.data.action === 'create_ticket') {
      const ticket = await createEquipmentTicket({
        tenantId,
        equipmentName: parsed.data.equipmentName,
        assetCode: parsed.data.assetCode ?? null,
        issueSummary: parsed.data.issueSummary,
        priority: parsed.data.priority,
        reportedByUid: actor.uid,
        reportedByName: actor.name ?? actor.email,
      });
      return { status: 201, body: { ok: true, ticket } };
    }

    if (!isStaffOrOwner(actor.role)) {
      return { status: 403, body: { error: 'Staff permission required.' } };
    }

    if (parsed.data.action === 'upsert_locker') {
      const locker = await upsertLocker({
        id: parsed.data.id,
        tenantId,
        lockerNumber: parsed.data.lockerNumber,
        memberId: parsed.data.memberId ?? null,
        memberName: parsed.data.memberName ?? null,
        monthlyFeeInr: parsed.data.monthlyFeeInr,
        startDate: parsed.data.startDate ?? null,
        endDate: parsed.data.endDate ?? null,
        status: parsed.data.status,
        notes: parsed.data.notes ?? null,
      });
      return { status: 201, body: { ok: true, locker } };
    }

    const updated = await updateEquipmentTicketStatus({
      tenantId,
      ticketId: parsed.data.ticketId,
      status: parsed.data.status,
      resolutionNotes: parsed.data.resolutionNotes ?? null,
    });
    return updated
      ? { status: 200, body: { ok: true, ticket: updated } }
      : { status: 404, body: { error: 'Maintenance ticket not found.' } };
  } catch (err) {
    const mapped = sanitizeSqlError(err);
    return { status: mapped.status, body: { error: mapped.message } };
  }
}
