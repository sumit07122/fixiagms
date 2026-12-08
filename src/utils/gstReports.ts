import type {
  Attendance,
  GymClass,
  Member,
  Payment,
  Tenant,
} from '../types/schema.js';
import {
  addDaysToIsoDate,
  computeMemberValidity,
  diffCalendarDays,
  extractTimestampDate,
  formatLocalDateIso,
} from './gymOperations.js';
import { sanitizeCsvFormulaCell } from './securityHelpers.js';

export interface GstTaxSplit {
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxAmount: number;
  total: number;
  taxRate: number;
  supplyType: 'intra_state' | 'inter_state';
}

export function computeGstTaxSplit(input: {
  amount: number;
  taxRate?: number | null;
  clubStateCode?: string | null;
  recipientStateCode?: string | null;
  taxSplitMode?: 'cgst_sgst' | 'igst' | null;
}): GstTaxSplit {
  const total =
    Number.isFinite(input.amount) && input.amount > 0
      ? Math.round(input.amount * 100) / 100
      : 0;
  const rate =
    typeof input.taxRate === 'number' && Number.isFinite(input.taxRate) && input.taxRate > 0
      ? Math.min(100, input.taxRate)
      : 0;

  if (rate <= 0) {
    return {
      subtotal: total,
      cgst: 0,
      sgst: 0,
      igst: 0,
      taxAmount: 0,
      total,
      taxRate: 0,
      supplyType: 'intra_state',
    };
  }

  const subtotal = Math.round((total / (1 + rate / 100)) * 100) / 100;
  const taxAmount = Math.round((total - subtotal) * 100) / 100;
  const clubState = (input.clubStateCode || '').trim().toUpperCase();
  const recipientState = (input.recipientStateCode || '').trim().toUpperCase();
  const isInterState =
    input.taxSplitMode === 'igst' ||
    Boolean(clubState && recipientState && clubState !== recipientState);

  if (isInterState) {
    return {
      subtotal,
      cgst: 0,
      sgst: 0,
      igst: taxAmount,
      taxAmount,
      total,
      taxRate: rate,
      supplyType: 'inter_state',
    };
  }

  const cgst = Math.round((taxAmount / 2) * 100) / 100;
  const sgst = Math.round((taxAmount - cgst) * 100) / 100;
  return {
    subtotal,
    cgst,
    sgst,
    igst: 0,
    taxAmount,
    total,
    taxRate: rate,
    supplyType: 'intra_state',
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = sanitizeCsvFormulaCell(value);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replaceAll('"', '""')}"`;
  }
  return raw;
}

export function generateGstr1Csv(
  payments: Payment[],
  tenant:
    | Pick<Tenant, 'name' | 'taxNumber' | 'taxRate' | 'stateCode' | 'taxSplitMode'>
    | null
    | undefined,
): string {
  const header = [
    'Invoice Number',
    'Invoice Date',
    'Member Name',
    'Plan / Item',
    'Payment Method',
    'Supplier GSTIN',
    'Place of Supply',
    'Tax Rate (%)',
    'Taxable Value (INR)',
    'CGST (INR)',
    'SGST (INR)',
    'IGST (INR)',
    'Invoice Total (INR)',
  ].join(',');

  const rows = payments
    .filter((p) => p.status === 'paid')
    .map((p) => {
      const taxRate = typeof p.taxRate === 'number' ? p.taxRate : tenant?.taxRate ?? 0;
      const computed = computeGstTaxSplit({
        amount: p.amount,
        taxRate,
        clubStateCode: tenant?.stateCode,
        taxSplitMode: tenant?.taxSplitMode,
      });
      const hasSnapshottedTax =
        typeof p.cgstAmount === 'number' ||
        typeof p.sgstAmount === 'number' ||
        typeof p.igstAmount === 'number';
      const cgst = hasSnapshottedTax ? (p.cgstAmount ?? 0) : computed.cgst;
      const sgst = hasSnapshottedTax ? (p.sgstAmount ?? 0) : computed.sgst;
      const igst = hasSnapshottedTax ? (p.igstAmount ?? 0) : computed.igst;
      const subtotal = hasSnapshottedTax
        ? Math.max(0, Math.round((p.amount - cgst - sgst - igst) * 100) / 100)
        : computed.subtotal;
      const split = { ...computed, cgst, sgst, igst, subtotal };
      const paidDt = extractTimestampDate(p.paidAt) ?? extractTimestampDate(p.createdAt);
      const paidDate = paidDt ? formatLocalDateIso(paidDt) : formatLocalDateIso();
      return [
        escapeCsvCell(p.invoiceNo || p.id),
        escapeCsvCell(paidDate),
        escapeCsvCell(p.memberName),
        escapeCsvCell(p.planName || 'Membership'),
        escapeCsvCell(p.method),
        escapeCsvCell(p.taxNumber || tenant?.taxNumber || 'UNREGISTERED'),
        escapeCsvCell(tenant?.stateCode || 'LOCAL'),
        escapeCsvCell(split.taxRate),
        escapeCsvCell(split.subtotal.toFixed(2)),
        escapeCsvCell(split.cgst.toFixed(2)),
        escapeCsvCell(split.sgst.toFixed(2)),
        escapeCsvCell(split.igst.toFixed(2)),
        escapeCsvCell(split.total.toFixed(2)),
      ].join(',');
    });

  return [header, ...rows].join('\n');
}

export function shiftExpiryByFreezeDays(
  currentExpiryIso: string,
  freezeDays: number,
  now: Date = new Date(),
): string {
  const safeDays = Math.max(1, Math.min(90, Math.round(freezeDays)));
  const todayIso = formatLocalDateIso(now);
  const base = currentExpiryIso >= todayIso ? currentExpiryIso : todayIso;
  return addDaysToIsoDate(base, safeDays);
}

export interface ChurnRiskItem {
  member: Member;
  daysSinceLastVisit: number | null;
  daysToExpiry: number;
  riskLevel: 'high' | 'medium';
  reason: string;
}

export function computeChurnRiskMembers(
  members: Member[],
  attendance: Attendance[],
  now: Date = new Date(),
): ChurnRiskItem[] {
  const todayIso = formatLocalDateIso(now);
  const lastVisitByMember = new Map<string, number>();

  for (const entry of attendance) {
    const dt =
      extractTimestampDate(entry.checkInTime) ?? extractTimestampDate(entry.checkedInAt);
    if (!dt) continue;
    const prev = lastVisitByMember.get(entry.memberId) ?? 0;
    if (dt.getTime() > prev) {
      lastVisitByMember.set(entry.memberId, dt.getTime());
    }
  }

  const risks: ChurnRiskItem[] = [];
  for (const member of members) {
    const validity = computeMemberValidity(member.expiryDate, member.status, now);
    if (validity.category === 'expired' || validity.category === 'paused' || validity.category === 'pending') {
      continue;
    }

    const daysToExpiry = diffCalendarDays(todayIso, member.expiryDate);
    const lastMs = lastVisitByMember.get(member.id);
    const daysSinceLastVisit = lastMs
      ? Math.max(0, Math.floor((now.getTime() - lastMs) / (24 * 60 * 60 * 1000)))
      : null;

    if ((daysSinceLastVisit === null || daysSinceLastVisit >= 14) && daysToExpiry <= 7) {
      risks.push({
        member,
        daysSinceLastVisit,
        daysToExpiry,
        riskLevel: 'high',
        reason: `Inactive ${daysSinceLastVisit ?? '14+'}d & expires in ${Math.max(0, daysToExpiry)}d`,
      });
    } else if (daysSinceLastVisit === null || daysSinceLastVisit >= 10) {
      risks.push({
        member,
        daysSinceLastVisit,
        daysToExpiry,
        riskLevel: 'medium',
        reason:
          daysSinceLastVisit === null
            ? 'No check-in logged yet'
            : `No gym visit in ${daysSinceLastVisit} days`,
      });
    }
  }

  return risks.sort((a, b) => {
    if (a.riskLevel !== b.riskLevel) return a.riskLevel === 'high' ? -1 : 1;
    return (b.daysSinceLastVisit ?? 999) - (a.daysSinceLastVisit ?? 999);
  });
}

export function formatAttendanceMethodLabel(method?: string | null): string {
  switch ((method || '').toLowerCase()) {
    case 'geofence':
    case 'digital_pass':
    case 'pass':
      return 'Digital Pass';
    case 'biometric':
      return 'Biometric Gate';
    case 'manual':
    case 'staff':
      return 'Front Desk';
    default:
      return 'Check-In';
  }
}

export function buildClassIcsContent(
  gymClass: Pick<GymClass, 'id' | 'title' | 'dateIso' | 'startTime' | 'durationMin' | 'instructorName'>,
  gymName: string,
  address?: string | null,
): string {
  const [hh, mm] = (gymClass.startTime || '07:00').split(':').map((n) => Number(n) || 0);
  const startDt = new Date(`${gymClass.dateIso}T00:00:00`);
  startDt.setHours(hh, mm, 0, 0);
  const endDt = new Date(startDt.getTime() + Math.max(15, gymClass.durationMin) * 60000);

  const fmtUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fixia GMS//Class Booking//EN',
    'BEGIN:VEVENT',
    `UID:${gymClass.id}@fixiagms`,
    `DTSTAMP:${fmtUtc(new Date())}`,
    `DTSTART:${fmtUtc(startDt)}`,
    `DTEND:${fmtUtc(endDt)}`,
    `SUMMARY:${gymClass.title} — ${gymName}`,
    `DESCRIPTION:Coach ${gymClass.instructorName} at ${gymName}`,
    ...(address ? [`LOCATION:${address}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function computeCheckInStreak(attendance: Attendance[], now: Date = new Date()): number {
  const visitDays = new Set<string>();
  for (const entry of attendance) {
    const dt =
      extractTimestampDate(entry.checkInTime) ?? extractTimestampDate(entry.checkedInAt);
    if (dt) visitDays.add(formatLocalDateIso(dt));
  }
  if (visitDays.size === 0) return 0;

  let streak = 0;
  let cursor = formatLocalDateIso(now);
  if (!visitDays.has(cursor)) {
    cursor = addDaysToIsoDate(cursor, -1);
  }
  while (visitDays.has(cursor)) {
    streak += 1;
    cursor = addDaysToIsoDate(cursor, -1);
  }
  return streak;
}

export function shouldAutoResumeFrozenMember(
  member: Pick<Member, 'status' | 'freezeUntil' | 'frozenUntil'> | null | undefined,
  todayIso: string = formatLocalDateIso(),
): boolean {
  if (!member || member.status !== 'paused') return false;
  const untilIso = (member.freezeUntil || member.frozenUntil || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(untilIso)) return false;
  return untilIso <= todayIso;
}

export function formatGpsVerificationBadge(
  entry: Partial<Pick<Attendance, 'method' | 'checkInDistanceM' | 'checkInLat' | 'checkInLng'>>,
): string {
  if (typeof entry.checkInDistanceM === 'number' && Number.isFinite(entry.checkInDistanceM)) {
    return `GPS Geofence · ${Math.round(entry.checkInDistanceM)}m`;
  }
  if (typeof entry.checkInLat === 'number' && typeof entry.checkInLng === 'number') {
    return 'GPS Geofence Verified';
  }
  return 'GPS Geofence Pass';
}

