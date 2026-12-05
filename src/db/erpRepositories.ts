import { and, desc, eq, sql } from 'drizzle-orm';
import { getSqlDb } from './index.js';
import {
  equipmentTickets,
  expenses,
  installmentSchedules,
  lockerRentals,
  platformAuditLogs,
  posProducts,
  posSales,
  trainerPayoutSettlements,
  walletTransactions,
} from './schema.js';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// --- Audit Logs ---
export async function insertAuditLog(input: {
  actorUid: string;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetTenantId?: string | null;
  targetEntityId?: string | null;
  details?: Record<string, unknown> | null;
}) {
  const db = getSqlDb();
  const [row] = await db
    .insert(platformAuditLogs)
    .values({
      actorUid: input.actorUid,
      actorEmail: input.actorEmail ?? null,
      actorRole: input.actorRole,
      action: input.action,
      targetTenantId: input.targetTenantId ?? null,
      targetEntityId: input.targetEntityId ?? null,
      detailsJson: input.details ? JSON.stringify(input.details) : null,
    })
    .returning();
  return row;
}

export async function listAuditLogs(targetTenantId?: string, limit = 50) {
  const db = getSqlDb();
  const safeLimit = Math.max(1, Math.min(200, limit));
  if (targetTenantId) {
    return db
      .select()
      .from(platformAuditLogs)
      .where(eq(platformAuditLogs.targetTenantId, targetTenantId))
      .orderBy(desc(platformAuditLogs.createdAt))
      .limit(safeLimit);
  }
  return db
    .select()
    .from(platformAuditLogs)
    .orderBy(desc(platformAuditLogs.createdAt))
    .limit(safeLimit);
}

// --- Expenses & P&L ---
export async function listExpenses(tenantId: string, branchId?: string) {
  const db = getSqlDb();
  const cond = branchId
    ? and(eq(expenses.tenantId, tenantId), eq(expenses.branchId, branchId))
    : eq(expenses.tenantId, tenantId);
  return db.select().from(expenses).where(cond).orderBy(desc(expenses.expenseDate), desc(expenses.createdAt));
}

export async function createExpense(input: {
  tenantId: string;
  branchId?: string | null;
  category: string;
  title: string;
  vendor?: string | null;
  amountInr: number;
  expenseDate: string;
  notes?: string | null;
  createdByUid: string;
}) {
  const db = getSqlDb();
  const [row] = await db
    .insert(expenses)
    .values({
      id: makeId('exp'),
      tenantId: input.tenantId,
      branchId: input.branchId ?? null,
      category: input.category,
      title: input.title,
      vendor: input.vendor ?? null,
      amountInr: input.amountInr,
      expenseDate: input.expenseDate,
      notes: input.notes ?? null,
      createdByUid: input.createdByUid,
    })
    .returning();
  return row;
}

export async function deleteExpense(tenantId: string, expenseId: string) {
  const db = getSqlDb();
  const deleted = await db
    .delete(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.tenantId, tenantId)))
    .returning();
  return deleted.length > 0;
}

// --- Trainer PT Payout Settlements ---
export async function listPtSettlements(tenantId: string) {
  const db = getSqlDb();
  return db
    .select()
    .from(trainerPayoutSettlements)
    .where(eq(trainerPayoutSettlements.tenantId, tenantId))
    .orderBy(desc(trainerPayoutSettlements.periodMonth), desc(trainerPayoutSettlements.createdAt));
}

export async function recordPtSettlement(input: {
  tenantId: string;
  trainerUid: string;
  trainerName: string;
  periodMonth: string;
  totalSessions: number;
  grossRevenueInr: number;
  trainerShareInr: number;
  status?: 'pending' | 'settled';
  referenceNote?: string | null;
  createdByUid: string;
}) {
  const db = getSqlDb();
  const status = input.status ?? 'settled';
  const [row] = await db
    .insert(trainerPayoutSettlements)
    .values({
      id: makeId('ptset'),
      tenantId: input.tenantId,
      trainerUid: input.trainerUid,
      trainerName: input.trainerName,
      periodMonth: input.periodMonth,
      totalSessions: input.totalSessions,
      grossRevenueInr: input.grossRevenueInr,
      trainerShareInr: input.trainerShareInr,
      status,
      settledAt: status === 'settled' ? new Date() : null,
      referenceNote: input.referenceNote ?? null,
      createdByUid: input.createdByUid,
    })
    .returning();
  return row;
}

// --- Installment Schedules (EMI / Part-Payments) ---
export async function listInstallments(tenantId: string) {
  const db = getSqlDb();
  return db
    .select()
    .from(installmentSchedules)
    .where(eq(installmentSchedules.tenantId, tenantId))
    .orderBy(installmentSchedules.dueDate);
}

export async function createInstallmentSchedule(input: {
  tenantId: string;
  memberId: string;
  memberName: string;
  planName: string;
  items: Array<{ installmentNo: number; amountInr: number; dueDate: string }>;
  notes?: string | null;
  createdByUid: string;
}) {
  const db = getSqlDb();
  const total = input.items.length;
  const rows = await db
    .insert(installmentSchedules)
    .values(
      input.items.map((item) => ({
        id: makeId('emi'),
        tenantId: input.tenantId,
        memberId: input.memberId,
        memberName: input.memberName,
        planName: input.planName,
        installmentNo: item.installmentNo,
        totalInstallments: total,
        amountInr: item.amountInr,
        dueDate: item.dueDate,
        status: 'due',
        notes: input.notes ?? null,
        createdByUid: input.createdByUid,
      })),
    )
    .returning();
  return rows;
}

export async function markInstallmentPaid(input: {
  tenantId: string;
  installmentId: string;
  paymentMethod: string;
}) {
  const db = getSqlDb();
  const [row] = await db
    .update(installmentSchedules)
    .set({
      status: 'paid',
      paidAt: new Date().toISOString().slice(0, 10),
      paymentMethod: input.paymentMethod,
    })
    .where(and(eq(installmentSchedules.id, input.installmentId), eq(installmentSchedules.tenantId, input.tenantId)))
    .returning();
  return row ?? null;
}

// --- POS Products & Sales ---
export async function listPosProducts(tenantId: string) {
  const db = getSqlDb();
  return db
    .select()
    .from(posProducts)
    .where(eq(posProducts.tenantId, tenantId))
    .orderBy(posProducts.name);
}

export async function listPosSales(tenantId: string) {
  const db = getSqlDb();
  return db
    .select()
    .from(posSales)
    .where(eq(posSales.tenantId, tenantId))
    .orderBy(desc(posSales.soldAt))
    .limit(100);
}

export async function upsertPosProduct(input: {
  id?: string;
  tenantId: string;
  branchId?: string | null;
  sku?: string | null;
  name: string;
  category: string;
  priceInr: number;
  stockQty: number;
  lowStockThreshold?: number;
}) {
  const db = getSqlDb();
  if (input.id) {
    const [updated] = await db
      .update(posProducts)
      .set({
        branchId: input.branchId ?? null,
        sku: input.sku ?? null,
        name: input.name,
        category: input.category,
        priceInr: input.priceInr,
        stockQty: input.stockQty,
        lowStockThreshold: input.lowStockThreshold ?? 5,
      })
      .where(and(eq(posProducts.id, input.id), eq(posProducts.tenantId, input.tenantId)))
      .returning();
    return updated ?? null;
  }
  const [created] = await db
    .insert(posProducts)
    .values({
      id: makeId('prod'),
      tenantId: input.tenantId,
      branchId: input.branchId ?? null,
      sku: input.sku ?? null,
      name: input.name,
      category: input.category,
      priceInr: input.priceInr,
      stockQty: input.stockQty,
      lowStockThreshold: input.lowStockThreshold ?? 5,
      isActive: true,
    })
    .returning();
  return created;
}

export async function recordPosSaleWithStockUpdate(input: {
  tenantId: string;
  branchId?: string | null;
  productId: string;
  memberId?: string | null;
  memberName?: string | null;
  qty: number;
  paymentMethod: string;
  soldByUid: string;
}) {
  const db = getSqlDb();
  return db.transaction(async (tx) => {
    const [product] = await tx
      .select()
      .from(posProducts)
      .where(and(eq(posProducts.id, input.productId), eq(posProducts.tenantId, input.tenantId)));
    if (!product) {
      throw Object.assign(new Error('Product not found in club catalog.'), { statusCode: 404 });
    }
    if (product.stockQty < input.qty) {
      throw Object.assign(new Error(`Insufficient stock (${product.stockQty} left).`), {
        statusCode: 400,
      });
    }

    const totalInr = Number((product.priceInr * input.qty).toFixed(2));

    if (input.paymentMethod === 'Wallet') {
      if (!input.memberId) {
        throw Object.assign(new Error('Select a member to charge their store wallet.'), {
          statusCode: 400,
        });
      }
      const balanceRows = await tx
        .select({
          balance: sql<number>`coalesce(sum(case when ${walletTransactions.txType} = 'credit' then ${walletTransactions.amountInr} else -${walletTransactions.amountInr} end), 0)`,
        })
        .from(walletTransactions)
        .where(
          and(
            eq(walletTransactions.tenantId, input.tenantId),
            eq(walletTransactions.memberId, input.memberId),
          ),
        );
      const currentBalance = Number(balanceRows[0]?.balance ?? 0);
      if (currentBalance < totalInr) {
        throw Object.assign(
          new Error(`Member wallet balance (₹${currentBalance}) is lower than ₹${totalInr}.`),
          { statusCode: 400 },
        );
      }
      await tx.insert(walletTransactions).values({
        id: makeId('wtx'),
        tenantId: input.tenantId,
        memberId: input.memberId,
        memberName: input.memberName || 'Member',
        txType: 'debit',
        amountInr: totalInr,
        reason: `POS purchase: ${product.name} x${input.qty}`,
        referenceId: product.id,
        createdByUid: input.soldByUid,
      });
    }

    await tx
      .update(posProducts)
      .set({ stockQty: product.stockQty - input.qty })
      .where(and(eq(posProducts.id, product.id), eq(posProducts.tenantId, input.tenantId)));

    const [sale] = await tx
      .insert(posSales)
      .values({
        id: makeId('sale'),
        tenantId: input.tenantId,
        branchId: input.branchId ?? null,
        productId: product.id,
        productName: product.name,
        memberId: input.memberId ?? null,
        memberName: input.memberName ?? null,
        qty: input.qty,
        unitPriceInr: product.priceInr,
        totalInr,
        paymentMethod: input.paymentMethod,
        soldByUid: input.soldByUid,
      })
      .returning();

    return sale;
  });
}

// --- Member Wallet ---
export async function listWalletTransactions(tenantId: string, memberId?: string) {
  const db = getSqlDb();
  const cond = memberId
    ? and(eq(walletTransactions.tenantId, tenantId), eq(walletTransactions.memberId, memberId))
    : eq(walletTransactions.tenantId, tenantId);
  return db.select().from(walletTransactions).where(cond).orderBy(desc(walletTransactions.createdAt)).limit(150);
}

export async function addWalletTransaction(input: {
  tenantId: string;
  memberId: string;
  memberName: string;
  txType: 'credit' | 'debit';
  amountInr: number;
  reason: string;
  referenceId?: string | null;
  createdByUid: string;
}) {
  const db = getSqlDb();
  const [row] = await db
    .insert(walletTransactions)
    .values({
      id: makeId('wtx'),
      tenantId: input.tenantId,
      memberId: input.memberId,
      memberName: input.memberName,
      txType: input.txType,
      amountInr: input.amountInr,
      reason: input.reason,
      referenceId: input.referenceId ?? null,
      createdByUid: input.createdByUid,
    })
    .returning();
  return row;
}

// --- Lockers ---
export async function listLockers(tenantId: string) {
  const db = getSqlDb();
  return db
    .select()
    .from(lockerRentals)
    .where(eq(lockerRentals.tenantId, tenantId))
    .orderBy(lockerRentals.lockerNumber);
}

export async function upsertLocker(input: {
  id?: string;
  tenantId: string;
  branchId?: string | null;
  lockerNumber: string;
  memberId?: string | null;
  memberName?: string | null;
  monthlyFeeInr: number;
  startDate?: string | null;
  endDate?: string | null;
  status: 'available' | 'occupied' | 'maintenance';
  notes?: string | null;
}) {
  const db = getSqlDb();
  if (input.id) {
    const [row] = await db
      .update(lockerRentals)
      .set({
        branchId: input.branchId ?? null,
        lockerNumber: input.lockerNumber,
        memberId: input.memberId ?? null,
        memberName: input.memberName ?? null,
        monthlyFeeInr: input.monthlyFeeInr,
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
        status: input.status,
        notes: input.notes ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(lockerRentals.id, input.id), eq(lockerRentals.tenantId, input.tenantId)))
      .returning();
    return row ?? null;
  }
  const [row] = await db
    .insert(lockerRentals)
    .values({
      id: makeId('lock'),
      tenantId: input.tenantId,
      branchId: input.branchId ?? null,
      lockerNumber: input.lockerNumber,
      memberId: input.memberId ?? null,
      memberName: input.memberName ?? null,
      monthlyFeeInr: input.monthlyFeeInr,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      status: input.status,
      notes: input.notes ?? null,
    })
    .returning();
  return row;
}

// --- Equipment Maintenance Tickets ---
export async function listEquipmentTickets(tenantId: string) {
  const db = getSqlDb();
  return db
    .select()
    .from(equipmentTickets)
    .where(eq(equipmentTickets.tenantId, tenantId))
    .orderBy(desc(equipmentTickets.createdAt));
}

export async function createEquipmentTicket(input: {
  tenantId: string;
  branchId?: string | null;
  equipmentName: string;
  assetCode?: string | null;
  issueSummary: string;
  priority: 'low' | 'medium' | 'high';
  reportedByUid: string;
  reportedByName?: string | null;
}) {
  const db = getSqlDb();
  const [row] = await db
    .insert(equipmentTickets)
    .values({
      id: makeId('eqt'),
      tenantId: input.tenantId,
      branchId: input.branchId ?? null,
      equipmentName: input.equipmentName,
      assetCode: input.assetCode ?? null,
      issueSummary: input.issueSummary,
      priority: input.priority,
      status: 'open',
      reportedByUid: input.reportedByUid,
      reportedByName: input.reportedByName ?? null,
    })
    .returning();
  return row;
}

export async function updateEquipmentTicketStatus(input: {
  tenantId: string;
  ticketId: string;
  status: 'open' | 'in_progress' | 'resolved';
  resolutionNotes?: string | null;
}) {
  const db = getSqlDb();
  const [row] = await db
    .update(equipmentTickets)
    .set({
      status: input.status,
      resolvedAt: input.status === 'resolved' ? new Date() : null,
      ...(input.resolutionNotes !== undefined ? { resolutionNotes: input.resolutionNotes } : {}),
    })
    .where(and(eq(equipmentTickets.id, input.ticketId), eq(equipmentTickets.tenantId, input.tenantId)))
    .returning();
  return row ?? null;
}
