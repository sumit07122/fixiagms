import type { Timestamp } from 'firebase/firestore';
import type { Attendance, Member, MemberStatus, Payment } from '../types/schema.js';

export type MemberFilterTab = 'all' | 'active' | 'expiring' | 'expired';

export interface MemberValidity {
  category: MemberStatus;
  isExpired: boolean;
  isExpiringSoon: boolean;
  daysRemaining: number;
  daysOverdue: number;
}

export function formatLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDateParts(
  isoDate: string | undefined | null,
): { year: number; month: number; day: number } | null {
  if (typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return { year, month, day };
}

export function addDaysToIsoDate(startDateIso: string, durationDays: number): string {
  const parts = parseIsoDateParts(startDateIso);
  const safeDays = Number.isFinite(durationDays) ? Math.round(durationDays) : 0;
  if (!parts) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + safeDays);
    return formatLocalDateIso(fallback);
  }
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + safeDays));
  return utc.toISOString().slice(0, 10);
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const fromParts = parseIsoDateParts(fromIso);
  const toParts = parseIsoDateParts(toIso);
  if (!fromParts || !toParts) return 0;

  const fromUtc = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toUtc = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.round((toUtc - fromUtc) / (24 * 60 * 60 * 1000));
}

export function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function normalizePhoneLast10(phone?: string | null): string {
  const digits = (phone ?? '').replace(/\D+/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function buildMemberPhoneLookupKey(phone?: string | null): string | null {
  const normalized = normalizePhoneLast10(phone);
  if (normalized.length < 7) return null;
  return `phone_${normalized}`;
}

export function computeMemberValidity(
  expiryDateIso: string,
  status?: MemberStatus,
  now: Date = new Date(),
): MemberValidity {
  const todayIso = formatLocalDateIso(now);
  const diff = diffCalendarDays(todayIso, expiryDateIso);

  if (status === 'pending') {
    return {
      category: 'pending',
      isExpired: false,
      isExpiringSoon: false,
      daysRemaining: 0,
      daysOverdue: 0,
    };
  }

  if (status === 'paused') {
    return {
      category: 'paused',
      isExpired: false,
      isExpiringSoon: false,
      daysRemaining: Math.max(0, diff),
      daysOverdue: 0,
    };
  }

  const isExpired = diff < 0;
  const isExpiringSoon = !isExpired && diff <= 7;

  return {
    category: isExpired ? 'expired' : isExpiringSoon ? 'expiring' : 'active',
    isExpired,
    isExpiringSoon,
    daysRemaining: Math.max(0, diff),
    daysOverdue: isExpired ? Math.abs(diff) : 0,
  };
}

export function calculateRenewalExpiryDate(
  currentExpiryIso: string,
  durationDays: number,
  now: Date = new Date(),
): string {
  const todayIso = formatLocalDateIso(now);
  const cleanCurrent = currentExpiryIso?.slice(0, 10) || '';
  const baseDate = cleanCurrent >= todayIso ? cleanCurrent : todayIso;
  return addDaysToIsoDate(baseDate, durationDays);
}

export function generateQrCodeToken(tenantId: string, randomSource?: string): string {
  const prefix = (tenantId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'GYM').toUpperCase();
  const rawRandom =
    randomSource ??
    (typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const suffix = rawRandom.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
  return `GYM-${prefix}-${suffix}`;
}

export function generateInvoiceNumber(now: Date = new Date(), randomSuffix?: string): string {
  const compactDate = formatLocalDateIso(now).replace(/-/g, '');
  const code = (
    randomSuffix ?? Math.random().toString(36).slice(2, 6).padEnd(4, '0')
  ).toUpperCase();
  return `INV-${compactDate}-${code}`;
}

export function extractTimestampDate(
  raw: Timestamp | Date | string | { seconds?: number; _seconds?: number } | undefined | null,
): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      return new Date(y!, m! - 1, d!);
    }
    const dt = new Date(trimmed);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  if (typeof raw === 'object' && 'toDate' in raw && typeof raw.toDate === 'function') {
    const dt = raw.toDate();
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  if (typeof raw === 'object' && 'seconds' in raw && typeof raw.seconds === 'number') {
    return new Date(raw.seconds * 1000);
  }
  if (typeof raw === 'object' && '_seconds' in raw && typeof raw._seconds === 'number') {
    return new Date(raw._seconds * 1000);
  }
  return null;
}

export function getAttendanceDate(entry: Pick<Attendance, 'checkInTime' | 'checkedInAt'>): Date | null {
  return extractTimestampDate(entry.checkInTime) ?? extractTimestampDate(entry.checkedInAt);
}

export function findRecentCheckIn(
  attendance: Attendance[],
  memberId: string,
  now: Date = new Date(),
  windowMs: number = 2 * 60 * 60 * 1000,
): Attendance | null {
  let latestMatch: Attendance | null = null;
  let latestMs = -1;

  for (const entry of attendance) {
    if (entry.memberId !== memberId) continue;
    const dt = getAttendanceDate(entry);
    if (!dt) continue;
    const elapsed = now.getTime() - dt.getTime();
    if (elapsed >= 0 && elapsed < windowMs && dt.getTime() > latestMs) {
      latestMs = dt.getTime();
      latestMatch = entry;
    }
  }

  return latestMatch;
}

export function findMemberByScanInput(members: Member[], rawInput: string): Member | null {
  const cleaned = rawInput.trim().toLowerCase();
  if (!cleaned) return null;

  return (
    members.find(
      (m) =>
        (m.qrCodeToken && m.qrCodeToken.trim().toLowerCase() === cleaned) ||
        m.id.trim().toLowerCase() === cleaned,
    ) ?? null
  );
}

export function filterMembersList(
  members: Member[],
  searchQuery: string,
  filter: MemberFilterTab,
  now: Date = new Date(),
): Member[] {
  const query = searchQuery.trim().toLowerCase();

  return members.filter((member) => {
    const validity = computeMemberValidity(member.expiryDate, member.status, now);

    if (
      filter === 'active' &&
      (validity.isExpired || validity.category === 'paused' || validity.category === 'pending')
    ) {
      return false;
    }
    if (filter === 'expiring' && !validity.isExpiringSoon) {
      return false;
    }
    if (filter === 'expired' && !validity.isExpired) {
      return false;
    }

    if (!query) return true;

    const haystack = [
      member.name,
      member.phone ?? '',
      member.email ?? '',
      member.qrCodeToken ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function getTodaysAttendance(
  attendance: Attendance[],
  now: Date = new Date(),
): Attendance[] {
  const todayIso = formatLocalDateIso(now);

  return attendance
    .filter((entry) => {
      const dt = getAttendanceDate(entry);
      return dt ? formatLocalDateIso(dt) === todayIso : false;
    })
    .sort((a, b) => {
      const timeA = getAttendanceDate(a)?.getTime() ?? 0;
      const timeB = getAttendanceDate(b)?.getTime() ?? 0;
      return timeB - timeA;
    });
}

export function computeCurrentMonthRevenue(
  payments: Array<Pick<Payment, 'status' | 'amount' | 'paidAt'> & { createdAt?: Payment['createdAt'] }>,
  now: Date = new Date(),
): number {
  const monthPrefix = formatLocalDateIso(now).slice(0, 7);
  let total = 0;

  for (const payment of payments) {
    if (payment.status !== 'paid' || !Number.isFinite(payment.amount)) continue;
    if (payment.paidAt == null && payment.createdAt == null) {
      total += payment.amount;
      continue;
    }
    const dt =
      extractTimestampDate(payment.paidAt) ?? extractTimestampDate(payment.createdAt);
    if (dt && formatLocalDateIso(dt).slice(0, 7) === monthPrefix) {
      total += payment.amount;
    }
  }

  return total;
}

export function formatTimeShort(
  raw: Timestamp | string | { seconds?: number } | undefined | null,
): string {
  const dt = extractTimestampDate(raw);
  if (!dt) return 'Just now';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
