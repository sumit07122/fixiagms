import crypto from 'node:crypto';
import type {
  AuditLogRecord,
  EquipmentTicketRecord,
  ExpenseRecord,
  InstallmentRecord,
  LockerRecord,
  Member,
  PosProductRecord,
  PosSaleRecord,
  PtSettlementRecord,
  WalletTxRecord,
} from '../types/schema.js';
import { getAdminDb } from '../server/firebaseAdmin.js';

function tenantCol(tenantId: string, name: string) {
  return getAdminDb().collection('tenants').doc(tenantId).collection(name);
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export async function insertAuditLog(_input: {
  actorUid: string;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetTenantId?: string | null;
  targetEntityId?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  // Audit logs are already persisted to Firestore platformAuditLogs by writeAuditLog.
}

export async function listAuditLogs(
  _tenantId?: string | null,
  _limit = 60,
): Promise<AuditLogRecord[]> {
  return [];
}

export async function listExpenses(tenantId: string): Promise<ExpenseRecord[]> {
  const snap = await tenantCol(tenantId, 'expenses').orderBy('expenseDate', 'desc').limit(200).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<ExpenseRecord, 'id'>), id: d.id }));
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
  createdByUid?: string;
}): Promise<ExpenseRecord> {
  const id = newId('exp');
  const record: ExpenseRecord = {
    id,
    tenantId: input.tenantId,
    branchId: input.branchId ?? null,
    category: input.category,
    title: input.title,
    vendor: input.vendor ?? null,
    amountInr: input.amountInr,
    expenseDate: input.expenseDate,
    notes: input.notes ?? null,
    createdAt: new Date().toISOString(),
  };
  await tenantCol(input.tenantId, 'expenses').doc(id).set(record);
  return record;
}

export async function deleteExpense(tenantId: string, expenseId: string): Promise<boolean> {
  const ref = tenantCol(tenantId, 'expenses').doc(expenseId);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.delete();
  return true;
}

export async function listPtSettlements(tenantId: string): Promise<PtSettlementRecord[]> {
  const snap = await tenantCol(tenantId, 'ptSettlements').orderBy('settledAt', 'desc').limit(150).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<PtSettlementRecord, 'id'>), id: d.id }));
}

export async function recordPtSettlement(input: {
  tenantId: string;
  trainerUid: string;
  trainerName: string;
  periodMonth: string;
  totalSessions: number;
  grossRevenueInr: number;
  trainerShareInr: number;
  status: 'pending' | 'settled';
  referenceNote?: string | null;
  createdByUid?: string;
}): Promise<PtSettlementRecord> {
  const id = newId('pts');
  const record: PtSettlementRecord = {
    id,
    tenantId: input.tenantId,
    trainerUid: input.trainerUid,
    trainerName: input.trainerName,
    periodMonth: input.periodMonth,
    totalSessions: input.totalSessions,
    grossRevenueInr: input.grossRevenueInr,
    trainerShareInr: input.trainerShareInr,
    status: input.status,
    referenceNote: input.referenceNote ?? null,
    settledAt: new Date().toISOString(),
  };
  await tenantCol(input.tenantId, 'ptSettlements').doc(id).set(record);
  return record;
}

export async function listInstallments(tenantId: string): Promise<InstallmentRecord[]> {
  const snap = await tenantCol(tenantId, 'installments').orderBy('dueDate', 'asc').limit(250).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<InstallmentRecord, 'id'>), id: d.id }));
}

export async function createInstallmentSchedule(input: {
  tenantId: string;
  memberId: string;
  memberName: string;
  planName: string;
  items: Array<{ installmentNo: number; amountInr: number; dueDate: string }>;
  notes?: string | null;
  createdByUid?: string;
}): Promise<InstallmentRecord[]> {
  const db = getAdminDb();
  const batch = db.batch();
  const totalInstallments = input.items.length;
  const rows: InstallmentRecord[] = input.items.map((item) => {
    const id = newId('emi');
    const row: InstallmentRecord = {
      id,
      tenantId: input.tenantId,
      memberId: input.memberId,
      memberName: input.memberName,
      planName: input.planName,
      installmentNo: item.installmentNo,
      totalInstallments,
      amountInr: item.amountInr,
      dueDate: item.dueDate,
      status: 'due',
      paidAt: null,
      paymentMethod: null,
    };
    batch.set(tenantCol(input.tenantId, 'installments').doc(id), row);
    return row;
  });
  await batch.commit();
  return rows;
}

export async function markInstallmentPaid(input: {
  tenantId: string;
  installmentId: string;
  paymentMethod: string;
}): Promise<InstallmentRecord | null> {
  const ref = tenantCol(input.tenantId, 'installments').doc(input.installmentId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const paidAt = new Date().toISOString();
  await ref.update({
    status: 'paid',
    paidAt,
    paymentMethod: input.paymentMethod,
  });
  return {
    ...(snap.data() as Omit<InstallmentRecord, 'id'>),
    id: snap.id,
    status: 'paid',
    paidAt,
    paymentMethod: input.paymentMethod,
  };
}

export async function listPosProducts(tenantId: string): Promise<PosProductRecord[]> {
  const snap = await tenantCol(tenantId, 'posProducts').orderBy('name', 'asc').limit(200).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<PosProductRecord, 'id'>), id: d.id }));
}

export async function upsertPosProduct(input: {
  id?: string;
  tenantId: string;
  sku?: string | null;
  name: string;
  category: string;
  priceInr: number;
  stockQty: number;
  lowStockThreshold: number;
}): Promise<PosProductRecord> {
  const id = input.id?.trim() || newId('pos');
  const record: PosProductRecord = {
    id,
    tenantId: input.tenantId,
    sku: input.sku ?? null,
    name: input.name,
    category: input.category,
    priceInr: input.priceInr,
    stockQty: input.stockQty,
    lowStockThreshold: input.lowStockThreshold,
    isActive: true,
  };
  await tenantCol(input.tenantId, 'posProducts').doc(id).set(record, { merge: true });
  return record;
}

export async function listPosSales(tenantId: string): Promise<PosSaleRecord[]> {
  const snap = await tenantCol(tenantId, 'posSales').orderBy('soldAt', 'desc').limit(200).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<PosSaleRecord, 'id'>), id: d.id }));
}

export async function recordPosSaleWithStockUpdate(input: {
  tenantId: string;
  productId: string;
  memberId?: string | null;
  memberName?: string | null;
  qty: number;
  paymentMethod: string;
  soldByUid?: string;
}): Promise<PosSaleRecord> {
  const db = getAdminDb();
  const prodRef = tenantCol(input.tenantId, 'posProducts').doc(input.productId);
  const saleId = newId('sale');
  const saleRef = tenantCol(input.tenantId, 'posSales').doc(saleId);
  const soldAt = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const prodSnap = await tx.get(prodRef);
    if (!prodSnap.exists) {
      const err = new Error('Product not found.');
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }
    const prod = prodSnap.data() as PosProductRecord;
    if (prod.stockQty < input.qty) {
      const err = new Error(`Only ${prod.stockQty} units left in stock.`);
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    const totalInr = Math.round(prod.priceInr * input.qty * 100) / 100;

    if (input.paymentMethod === 'Wallet') {
      if (!input.memberId) {
        const err = new Error('Select a member to debit their club wallet.');
        (err as Error & { statusCode?: number }).statusCode = 400;
        throw err;
      }
      const memberRef = tenantCol(input.tenantId, 'members').doc(input.memberId);
      const memberSnap = await tx.get(memberRef);
      const member = memberSnap.exists ? (memberSnap.data() as Partial<Member>) : null;
      const balance = Number(member?.walletBalance ?? 0);
      if (!member || balance < totalInr) {
        const err = new Error('Insufficient club wallet balance for this sale.');
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }
      tx.update(memberRef, { walletBalance: Math.round((balance - totalInr) * 100) / 100 });
      const wtxId = newId('wtx');
      const wtx: WalletTxRecord = {
        id: wtxId,
        tenantId: input.tenantId,
        memberId: input.memberId,
        memberName: input.memberName || member.name || 'Member',
        txType: 'debit',
        amountInr: totalInr,
        reason: `POS: ${prod.name} x${input.qty}`,
        createdAt: soldAt,
      };
      tx.set(tenantCol(input.tenantId, 'walletTransactions').doc(wtxId), wtx);
    }

    tx.update(prodRef, { stockQty: prod.stockQty - input.qty });
    const sale: PosSaleRecord = {
      id: saleId,
      tenantId: input.tenantId,
      productId: input.productId,
      productName: prod.name,
      memberId: input.memberId ?? null,
      memberName: input.memberName ?? null,
      qty: input.qty,
      unitPriceInr: prod.priceInr,
      totalInr,
      paymentMethod: input.paymentMethod,
      soldAt,
    };
    tx.set(saleRef, sale);
    return sale;
  });
}

export async function listWalletTransactions(
  tenantId: string,
  memberId?: string,
): Promise<WalletTxRecord[]> {
  const base = tenantCol(tenantId, 'walletTransactions');
  const q = memberId
    ? base.where('memberId', '==', memberId).limit(100)
    : base.orderBy('createdAt', 'desc').limit(200);
  const snap = await q.get();
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<WalletTxRecord, 'id'>), id: d.id }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function addWalletTransaction(input: {
  tenantId: string;
  memberId: string;
  memberName: string;
  txType: 'credit' | 'debit';
  amountInr: number;
  reason: string;
  createdByUid?: string;
}): Promise<WalletTxRecord> {
  const db = getAdminDb();
  const memberRef = tenantCol(input.tenantId, 'members').doc(input.memberId);
  const wtxId = newId('wtx');
  const createdAt = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const memberSnap = await tx.get(memberRef);
    const currentBalance = memberSnap.exists
      ? Number((memberSnap.data() as Partial<Member>).walletBalance ?? 0)
      : 0;
    const delta = input.txType === 'credit' ? input.amountInr : -input.amountInr;
    const nextBalance = Math.round((currentBalance + delta) * 100) / 100;
    if (nextBalance < 0) {
      const err = new Error('Wallet balance cannot go below zero.');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    if (memberSnap.exists) {
      tx.update(memberRef, { walletBalance: nextBalance });
    }
    const record: WalletTxRecord = {
      id: wtxId,
      tenantId: input.tenantId,
      memberId: input.memberId,
      memberName: input.memberName,
      txType: input.txType,
      amountInr: input.amountInr,
      reason: input.reason,
      createdAt,
    };
    tx.set(tenantCol(input.tenantId, 'walletTransactions').doc(wtxId), record);
    return record;
  });
}

export async function listLockers(tenantId: string): Promise<LockerRecord[]> {
  const snap = await tenantCol(tenantId, 'lockers').orderBy('lockerNumber', 'asc').limit(300).get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<LockerRecord, 'id'>), id: d.id }));
}

export async function upsertLocker(input: {
  id?: string;
  tenantId: string;
  lockerNumber: string;
  memberId?: string | null;
  memberName?: string | null;
  monthlyFeeInr: number;
  startDate?: string | null;
  endDate?: string | null;
  status: 'available' | 'occupied' | 'maintenance';
  notes?: string | null;
}): Promise<LockerRecord> {
  const id = input.id?.trim() || newId('loc');
  const record: LockerRecord = {
    id,
    tenantId: input.tenantId,
    lockerNumber: input.lockerNumber,
    memberId: input.memberId ?? null,
    memberName: input.memberName ?? null,
    monthlyFeeInr: input.monthlyFeeInr,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    status: input.status,
    notes: input.notes ?? null,
  };
  await tenantCol(input.tenantId, 'lockers').doc(id).set(record, { merge: true });
  return record;
}

export async function listEquipmentTickets(tenantId: string): Promise<EquipmentTicketRecord[]> {
  const snap = await tenantCol(tenantId, 'equipmentTickets')
    .orderBy('createdAt', 'desc')
    .limit(200)
    .get();
  return snap.docs.map((d) => ({ ...(d.data() as Omit<EquipmentTicketRecord, 'id'>), id: d.id }));
}

export async function createEquipmentTicket(input: {
  tenantId: string;
  equipmentName: string;
  assetCode?: string | null;
  issueSummary: string;
  priority: 'low' | 'medium' | 'high';
  reportedByUid?: string;
  reportedByName?: string | null;
}): Promise<EquipmentTicketRecord> {
  const id = newId('tkt');
  const record: EquipmentTicketRecord = {
    id,
    tenantId: input.tenantId,
    equipmentName: input.equipmentName,
    assetCode: input.assetCode ?? null,
    issueSummary: input.issueSummary,
    priority: input.priority,
    status: 'open',
    reportedByName: input.reportedByName ?? null,
    createdAt: new Date().toISOString(),
  };
  await tenantCol(input.tenantId, 'equipmentTickets').doc(id).set(record);
  return record;
}

export async function updateEquipmentTicketStatus(input: {
  tenantId: string;
  ticketId: string;
  status: 'open' | 'in_progress' | 'resolved';
  resolutionNotes?: string | null;
}): Promise<EquipmentTicketRecord | null> {
  const ref = tenantCol(input.tenantId, 'equipmentTickets').doc(input.ticketId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  await ref.update({
    status: input.status,
    resolutionNotes: input.resolutionNotes ?? null,
  });
  return {
    ...(snap.data() as Omit<EquipmentTicketRecord, 'id'>),
    id: snap.id,
    status: input.status,
    resolutionNotes: input.resolutionNotes ?? null,
  };
}
