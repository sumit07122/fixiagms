import type {
  EquipmentTicketRecord,
  ExpenseRecord,
  InstallmentRecord,
  LockerRecord,
  PosProductRecord,
  PosSaleRecord,
  PtSettlementRecord,
  StaffMemberRecord,
  WalletTxRecord,
} from '../types/schema.js';
import { formatLocalDateIso } from './gymOperations.js';

export interface LocalErpSnapshot {
  expenses: ExpenseRecord[];
  ptSettlements: PtSettlementRecord[];
  installments: InstallmentRecord[];
  posProducts: PosProductRecord[];
  posSales: PosSaleRecord[];
  walletTransactions: WalletTxRecord[];
  lockers: LockerRecord[];
  equipmentTickets: EquipmentTicketRecord[];
  staffRoster: StaffMemberRecord[];
}

const STORAGE_PREFIX = 'fixia_erp_store_v1_';

export function buildSeededErpSnapshot(tenantId: string): LocalErpSnapshot {
  const today = formatLocalDateIso();
  const nowIso = new Date().toISOString();

  return {
    expenses: [
      {
        id: 'exp_1',
        tenantId,
        category: 'Rent & Utilities',
        title: 'Monthly Studio Lease',
        vendor: 'Indiranagar Commercial Trust',
        amountInr: 45000,
        expenseDate: today,
        createdAt: nowIso,
      },
      {
        id: 'exp_2',
        tenantId,
        category: 'Equipment & Maintenance',
        title: 'Treadmill Belt Servicing',
        vendor: 'FitCare Tech',
        amountInr: 3800,
        expenseDate: today,
        createdAt: nowIso,
      },
    ],
    ptSettlements: [
      {
        id: 'pts_1',
        tenantId,
        trainerUid: 'coach_vikram',
        trainerName: 'Coach Vikram',
        periodMonth: today.slice(0, 7),
        totalSessions: 18,
        grossRevenueInr: 18000,
        trainerShareInr: 9000,
        status: 'settled',
        settledAt: nowIso,
      },
    ],
    installments: [
      {
        id: 'emi_1',
        tenantId,
        memberId: 'mem_rohan',
        memberName: 'Rohan Sharma',
        planName: 'Annual Transformation',
        installmentNo: 2,
        totalInstallments: 3,
        amountInr: 4000,
        dueDate: today,
        status: 'due',
      },
    ],
    posProducts: [
      {
        id: 'pos_1',
        tenantId,
        name: 'Whey Isolate Shake (30g)',
        category: 'Shake Bar',
        priceInr: 180,
        stockQty: 42,
        lowStockThreshold: 10,
        isActive: true,
      },
      {
        id: 'pos_2',
        tenantId,
        name: 'Lifting Straps Pro',
        category: 'Gear',
        priceInr: 650,
        stockQty: 12,
        lowStockThreshold: 4,
        isActive: true,
      },
    ],
    posSales: [],
    walletTransactions: [
      {
        id: 'wtx_1',
        tenantId,
        memberId: 'mem_rohan',
        memberName: 'Rohan Sharma',
        txType: 'credit',
        amountInr: 1500,
        reason: 'Club wallet advance',
        createdAt: nowIso,
      },
    ],
    lockers: [
      {
        id: 'loc_1',
        tenantId,
        lockerNumber: 'L-01',
        memberId: 'mem_rohan',
        memberName: 'Rohan Sharma',
        monthlyFeeInr: 499,
        status: 'occupied',
      },
      {
        id: 'loc_2',
        tenantId,
        lockerNumber: 'L-02',
        memberId: null,
        memberName: null,
        monthlyFeeInr: 499,
        status: 'available',
      },
    ],
    equipmentTickets: [
      {
        id: 'tkt_1',
        tenantId,
        equipmentName: 'Cable Crossover Pulley #2',
        issueSummary: 'Slight cable fraying near top carabiners',
        priority: 'high',
        status: 'open',
        reportedByName: 'Coach Vikram',
        createdAt: nowIso,
      },
    ],
    staffRoster: [
      {
        uid: 'dev-preview-user',
        name: 'Arjun Malhotra',
        email: 'owner@ironforge.in',
        role: 'owner',
        status: 'active',
        ptSplitPct: 100,
        joinedAt: nowIso,
      },
      {
        uid: 'staff_manager_priya',
        name: 'Priya Nair',
        email: 'priya.manager@ironforge.in',
        role: 'manager',
        status: 'active',
        ptSplitPct: 60,
        joinedAt: nowIso,
      },
      {
        uid: 'staff_desk_aman',
        name: 'Aman Verma',
        email: 'aman.desk@ironforge.in',
        role: 'receptionist',
        status: 'active',
        ptSplitPct: 0,
        joinedAt: nowIso,
      },
      {
        uid: 'coach_vikram',
        name: 'Coach Vikram',
        email: 'vikram.coach@ironforge.in',
        role: 'trainer',
        status: 'active',
        ptSplitPct: 60,
        joinedAt: nowIso,
      },
    ],
  };
}

export function loadLocalErpSnapshot(tenantId: string): LocalErpSnapshot {
  const safeId = tenantId || 'default';
  if (typeof window === 'undefined') {
    return buildSeededErpSnapshot(safeId);
  }
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${safeId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalErpSnapshot>;
      const seed = buildSeededErpSnapshot(safeId);
      return {
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : seed.expenses,
        ptSettlements: Array.isArray(parsed.ptSettlements)
          ? parsed.ptSettlements
          : seed.ptSettlements,
        installments: Array.isArray(parsed.installments) ? parsed.installments : seed.installments,
        posProducts: Array.isArray(parsed.posProducts) ? parsed.posProducts : seed.posProducts,
        posSales: Array.isArray(parsed.posSales) ? parsed.posSales : seed.posSales,
        walletTransactions: Array.isArray(parsed.walletTransactions)
          ? parsed.walletTransactions
          : seed.walletTransactions,
        lockers: Array.isArray(parsed.lockers) ? parsed.lockers : seed.lockers,
        equipmentTickets: Array.isArray(parsed.equipmentTickets)
          ? parsed.equipmentTickets
          : seed.equipmentTickets,
        staffRoster: Array.isArray(parsed.staffRoster)
          ? parsed.staffRoster
          : seed.staffRoster,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  const initial = buildSeededErpSnapshot(safeId);
  saveLocalErpSnapshot(safeId, initial);
  return initial;
}

export function saveLocalErpSnapshot(tenantId: string, snapshot: LocalErpSnapshot): void {
  const safeId = tenantId || 'default';
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${safeId}`, JSON.stringify(snapshot));
  } catch {
    // Ignore storage write errors
  }
}

export function patchLocalErpSnapshot(
  tenantId: string,
  updater: (current: LocalErpSnapshot) => LocalErpSnapshot,
): LocalErpSnapshot {
  const next = updater(loadLocalErpSnapshot(tenantId));
  saveLocalErpSnapshot(tenantId, next);
  return next;
}

export function resetLocalErpSnapshot(tenantId: string): LocalErpSnapshot {
  const fresh = buildSeededErpSnapshot(tenantId || 'default');
  saveLocalErpSnapshot(tenantId, fresh);
  return fresh;
}
