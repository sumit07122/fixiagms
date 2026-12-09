import type {
  Attendance,
  CurrencyCode,
  Lead,
  Member,
  Payment,
  Plan,
  Tenant,
} from '../types/schema';
import {
  addDaysToIsoDate,
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  generateInvoiceNumber,
  getAttendanceDate,
  type MemberValidity,
} from './gymOperations';

export interface TodayDayBookSummary {
  dateIso: string;
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  otherTotal: number;
  totalCollected: number;
  paidCount: number;
  pendingUpiCount: number;
  todayCheckIns: number;
  onFloorNow: number;
}

export interface QuickDeskMemberMatch {
  member: Member;
  validity: MemberValidity;
}

export interface PaymentTaxSnapshot {
  taxLabel: string | null;
  taxNumber: string | null;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
}

export interface OwnerDemoSeedPack {
  plans: Array<Omit<Plan, 'createdAt'>>;
  members: Array<Omit<Member, 'createdAt'>>;
  payments: Array<Omit<Payment, 'createdAt'>>;
  attendance: Array<Omit<Attendance, 'createdAt' | 'checkedInAt'>>;
  leads: Array<Omit<Lead, 'createdAt'>>;
  totalDocs: number;
}

export function buildPhoneLookupKey(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return null;
  const normalized = digits.length > 10 ? digits.slice(-10) : digits;
  return `phone_${normalized}`;
}

export function computePaymentTaxSnapshot(
  amount: number,
  tenant: Pick<Tenant, 'taxLabel' | 'taxNumber' | 'taxRate' | 'taxSplitMode'> | null | undefined,
): PaymentTaxSnapshot {
  const safeAmount = Math.max(0, Number.isFinite(amount) ? Number(amount) : 0);
  const rawRate = Number(tenant?.taxRate ?? 0);
  const taxRate = Number.isFinite(rawRate) ? Math.max(0, Math.min(100, rawRate)) : 0;
  const taxLabel = tenant?.taxLabel?.trim() || (taxRate > 0 ? 'GST' : null);
  const taxNumber = tenant?.taxNumber?.trim() || null;

  if (taxRate <= 0 || safeAmount <= 0) {
    return {
      taxLabel,
      taxNumber,
      taxRate: 0,
      subtotal: Number(safeAmount.toFixed(2)),
      taxAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
    };
  }

  // Tax-inclusive calculation standard for Indian gym memberships
  const subtotal = Number((safeAmount / (1 + taxRate / 100)).toFixed(2));
  const taxAmount = Number((safeAmount - subtotal).toFixed(2));
  if (tenant?.taxSplitMode === 'igst') {
    return {
      taxLabel,
      taxNumber,
      taxRate,
      subtotal,
      taxAmount,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: taxAmount,
    };
  }
  const halfTax = Number((taxAmount / 2).toFixed(2));
  return {
    taxLabel,
    taxNumber,
    taxRate,
    subtotal,
    taxAmount,
    cgstAmount: halfTax,
    sgstAmount: Number((taxAmount - halfTax).toFixed(2)),
    igstAmount: 0,
  };
}

export function computeTodayDayBook(
  payments: Payment[],
  attendance: Attendance[],
  now: Date = new Date(),
): TodayDayBookSummary {
  const dateIso = formatLocalDateIso(now);
  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;
  let otherTotal = 0;
  let paidCount = 0;
  let pendingUpiCount = 0;

  for (const p of payments) {
    if (p.status === 'pending_verification') {
      pendingUpiCount += 1;
      continue;
    }
    if (p.status !== 'paid') continue;

    const dt = extractTimestampDate(p.paidAt ?? p.createdAt);
    if (!dt || formatLocalDateIso(dt) !== dateIso) continue;

    const amt = Number(p.amount) || 0;
    const mode = String(p.method || '').toLowerCase();
    if (mode === 'cash') {
      cashTotal += amt;
    } else if (mode === 'upi') {
      upiTotal += amt;
    } else if (mode === 'card') {
      cardTotal += amt;
    } else {
      otherTotal += amt;
    }
    paidCount += 1;
  }

  let todayCheckIns = 0;
  let onFloorNow = 0;
  for (const a of attendance) {
    const dt = getAttendanceDate(a);
    const entryIso = a.dateIso || (dt ? formatLocalDateIso(dt) : null);
    if (entryIso !== dateIso) continue;
    todayCheckIns += 1;
    if (a.status !== 'checked_out') {
      onFloorNow += 1;
    }
  }

  return {
    dateIso,
    cashTotal,
    upiTotal,
    cardTotal,
    otherTotal,
    totalCollected: Number((cashTotal + upiTotal + cardTotal + otherTotal).toFixed(2)),
    paidCount,
    pendingUpiCount,
    todayCheckIns,
    onFloorNow,
  };
}

export function filterQuickDeskMembers(
  members: Member[],
  query: string,
  now: Date = new Date(),
  limit = 5,
): QuickDeskMemberMatch[] {
  const trimmed = query.trim().toLowerCase();
  const queryDigits = trimmed.replace(/\D/g, '');

  const scored = members
    .filter((m) => !m.isDeleted)
    .filter((m) => {
      if (!trimmed) return true;
      const nameMatch = m.name.toLowerCase().includes(trimmed);
      const emailMatch = (m.email || '').toLowerCase().includes(trimmed);
      const rawPhone = (m.phone || '').toLowerCase();
      const phoneDigits = rawPhone.replace(/\D/g, '');
      const phoneMatch =
        rawPhone.includes(trimmed) || (queryDigits.length >= 3 && phoneDigits.includes(queryDigits));
      return nameMatch || emailMatch || phoneMatch;
    })
    .map((member) => ({
      member,
      validity: computeMemberValidity(member.expiryDate, member.status, now),
    }));

  const priority = (cat: MemberValidity['category']): number => {
    if (cat === 'expiring') return 0;
    if (cat === 'expired') return 1;
    if (cat === 'active') return 2;
    return 3;
  };

  scored.sort((a, b) => {
    if (trimmed) {
      const aStarts = a.member.name.toLowerCase().startsWith(trimmed) ? 0 : 1;
      const bStarts = b.member.name.toLowerCase().startsWith(trimmed) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
    }
    const pDiff = priority(a.validity.category) - priority(b.validity.category);
    if (pDiff !== 0) return pDiff;
    return a.member.name.localeCompare(b.member.name);
  });

  return scored.slice(0, Math.max(1, limit));
}

/**
 * Deterministic, idempotent 10-document starter pack for Owner portal demo exploration.
 * Strictly capped at 10 docs (2 plans, 4 members, 2 payments, 1 attendance, 1 lead)
 * and conforms 100% to firestore.rules validation blueprints.
 */
export function buildOwnerDemoSeedDocs(
  tenantId: string,
  currency: CurrencyCode,
  now: Date = new Date(),
): OwnerDemoSeedPack {
  const todayIso = formatLocalDateIso(now);
  const nowIso = now.toISOString();
  const isInr = currency === 'INR';

  const monthlyPrice = isInr ? 2499 : 49;
  const quarterlyPrice = isInr ? 6499 : 129;

  const plans: Array<Omit<Plan, 'createdAt'>> = [
    {
      id: 'demo_plan_monthly',
      tenantId,
      name: 'Monthly Membership',
      durationDays: 30,
      price: monthlyPrice,
      currency,
      description: 'Full gym floor access, cardio zone, and locker facility.',
      isActive: true,
    },
    {
      id: 'demo_plan_quarterly',
      tenantId,
      name: 'Quarterly Pro',
      durationDays: 90,
      price: quarterlyPrice,
      currency,
      description: '90-day access plus monthly body composition assessment.',
      isActive: true,
    },
  ];

  const members: Array<Omit<Member, 'createdAt'>> = [
    {
      id: 'demo_mem_rohan',
      tenantId,
      uid: null,
      name: 'Rohan Sharma',
      email: 'rohan.demo@fixiagym.in',
      phone: '+91 98765 43210',
      planId: 'demo_plan_quarterly',
      planName: 'Quarterly Pro',
      status: 'active',
      startDate: addDaysToIsoDate(todayIso, -20),
      expiryDate: addDaysToIsoDate(todayIso, 70),
      lastReminderSentAt: null,
    },
    {
      id: 'demo_mem_neha',
      tenantId,
      uid: null,
      name: 'Neha Kapoor',
      email: 'neha.demo@fixiagym.in',
      phone: '+91 91234 56789',
      planId: 'demo_plan_monthly',
      planName: 'Monthly Membership',
      status: 'expiring',
      startDate: addDaysToIsoDate(todayIso, -27),
      expiryDate: addDaysToIsoDate(todayIso, 3),
      lastReminderSentAt: null,
    },
    {
      id: 'demo_mem_vikram',
      tenantId,
      uid: null,
      name: 'Vikram Singh',
      email: 'vikram.demo@fixiagym.in',
      phone: '+91 99887 76655',
      planId: 'demo_plan_monthly',
      planName: 'Monthly Membership',
      status: 'expired',
      startDate: addDaysToIsoDate(todayIso, -32),
      expiryDate: addDaysToIsoDate(todayIso, -2),
      lastReminderSentAt: null,
    },
    {
      id: 'demo_mem_priya',
      tenantId,
      uid: null,
      name: 'Priya Nair',
      email: 'priya.demo@fixiagym.in',
      phone: '+91 98111 22334',
      planId: 'demo_plan_monthly',
      planName: 'Monthly Membership',
      status: 'active',
      startDate: addDaysToIsoDate(todayIso, -5),
      expiryDate: addDaysToIsoDate(todayIso, 25),
      lastReminderSentAt: null,
    },
  ];

  const payments: Array<Omit<Payment, 'createdAt'>> = [
    {
      id: 'demo_pay_rohan',
      tenantId,
      memberId: 'demo_mem_rohan',
      memberName: 'Rohan Sharma',
      planId: 'demo_plan_quarterly',
      planName: 'Quarterly Pro',
      amount: quarterlyPrice,
      currency,
      method: 'UPI',
      status: 'paid',
      paidAt: nowIso,
      invoiceNo: generateInvoiceNumber(now, 'DM01'),
    },
    {
      id: 'demo_pay_neha_upi',
      tenantId,
      memberId: 'demo_mem_neha',
      memberName: 'Neha Kapoor',
      planId: 'demo_plan_monthly',
      planName: 'Monthly Membership',
      amount: monthlyPrice,
      currency,
      method: 'UPI',
      status: 'pending_verification',
      gateway: 'direct_upi',
      gatewayOrderId: 'DEMO_UPI_01',
      gatewayPaymentId: '432198765432',
    },
  ];

  const attendance: Array<Omit<Attendance, 'createdAt' | 'checkedInAt'>> = [
    {
      id: 'demo_att_rohan',
      tenantId,
      memberId: 'demo_mem_rohan',
      memberName: 'Rohan Sharma',
      method: 'Manual',
      status: 'checked_in',
      dateIso: todayIso,
      checkInTime: nowIso,
    },
  ];

  const leads: Array<Omit<Lead, 'createdAt'>> = [
    {
      id: 'demo_lead_ananya',
      tenantId,
      name: 'Ananya Rao',
      phone: '+91 98450 11223',
      email: 'ananya.demo@fixiagym.in',
      source: 'Walk-in',
      status: 'Trial Scheduled',
      interestPlanId: 'demo_plan_quarterly',
      interestPlanName: 'Quarterly Pro',
      followUpDate: addDaysToIsoDate(todayIso, 1),
      notes: 'Booked 6:30 PM evening strength trial.',
      convertedMemberId: null,
    },
  ];

  const totalDocs =
    plans.length + members.length + payments.length + attendance.length + leads.length;

  return { plans, members, payments, attendance, leads, totalDocs };
}
