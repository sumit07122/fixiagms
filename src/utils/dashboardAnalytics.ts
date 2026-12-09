import type {
  Attendance,
  GymClass,
  Lead,
  Member,
  OnboardingInquiry,
  Payment,
  Plan,
  SaasPayment,
  Tenant,
} from '../types/schema.js';
import {
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  getAttendanceDate,
} from './gymOperations.js';
import { sanitizeCsvFormulaCell } from './securityHelpers.js';

export interface RenewalRadarItem {
  member: Member;
  daysRemaining: number;
  bucket: 'today' | 'within_3_days' | 'within_7_days' | 'overdue';
  expiryDate: string;
}

export interface RenewalRadarSummary {
  expiringToday: RenewalRadarItem[];
  within3Days: RenewalRadarItem[];
  within7Days: RenewalRadarItem[];
  overdue: RenewalRadarItem[];
  totalUrgent: number;
}

export function buildRenewalRadar(
  members: Member[],
  referenceDate: Date = new Date(),
): RenewalRadarSummary {
  const expiringToday: RenewalRadarItem[] = [];
  const within3Days: RenewalRadarItem[] = [];
  const within7Days: RenewalRadarItem[] = [];
  const overdue: RenewalRadarItem[] = [];

  for (const member of members) {
    if (member.status === 'paused' || member.status === 'pending' || !member.expiryDate) {
      continue;
    }
    const validity = computeMemberValidity(member.expiryDate, member.status, referenceDate);
    if (validity.isExpired) {
      overdue.push({
        member,
        daysRemaining: -validity.daysOverdue,
        bucket: 'overdue',
        expiryDate: member.expiryDate,
      });
    } else if (validity.daysRemaining === 0) {
      expiringToday.push({
        member,
        daysRemaining: 0,
        bucket: 'today',
        expiryDate: member.expiryDate,
      });
    } else if (validity.daysRemaining > 0 && validity.daysRemaining <= 3) {
      within3Days.push({
        member,
        daysRemaining: validity.daysRemaining,
        bucket: 'within_3_days',
        expiryDate: member.expiryDate,
      });
    } else if (validity.daysRemaining > 3 && validity.daysRemaining <= 7) {
      within7Days.push({
        member,
        daysRemaining: validity.daysRemaining,
        bucket: 'within_7_days',
        expiryDate: member.expiryDate,
      });
    }
  }

  const byDaysAsc = (a: RenewalRadarItem, b: RenewalRadarItem) => a.daysRemaining - b.daysRemaining;
  within3Days.sort(byDaysAsc);
  within7Days.sort(byDaysAsc);
  overdue.sort((a, b) => b.daysRemaining - a.daysRemaining); // Most recently expired first

  return {
    expiringToday,
    within3Days,
    within7Days,
    overdue,
    totalUrgent: expiringToday.length + within3Days.length + within7Days.length + overdue.length,
  };
}

export interface HourlyBucket {
  hour: number;
  label: string;
  count: number;
}

export interface DailySeriesPoint {
  isoDate: string;
  label: string;
  value: number;
  count: number;
}

export interface GymPulseSnapshot {
  todayCheckIns: number;
  checkedOutToday: number;
  reliableOccupancyCount: number | null;
  hasReliableOccupancy: boolean;
  peakHourLabel: string | null;
  hourlyDistribution: HourlyBucket[];
  sevenDayCheckIns: DailySeriesPoint[];
  recentActivity: Attendance[];
}

function shiftDateDays(base: Date, deltaDays: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + deltaDays);
  return next;
}

function formatShortDayLabel(date: Date): string {
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function buildGymPulse(
  attendance: Attendance[],
  referenceDate: Date = new Date(),
): GymPulseSnapshot {
  const todayIso = formatLocalDateIso(referenceDate);
  const todayEntries: Attendance[] = [];
  const hourCounts = new Map<number, number>();
  const dayCounts = new Map<string, number>();

  for (let h = 5; h <= 22; h += 1) {
    hourCounts.set(h, 0);
  }

  for (const entry of attendance) {
    const dt = getAttendanceDate(entry);
    if (!dt) continue;
    const iso = formatLocalDateIso(dt);
    dayCounts.set(iso, (dayCounts.get(iso) ?? 0) + 1);
    if (iso === todayIso) {
      todayEntries.push(entry);
    }
    const hour = dt.getHours();
    if (hour >= 5 && hour <= 22) {
      hourCounts.set(hour, (hourCounts.get(hour) ?? 0) + 1);
    }
  }

  // Only surface live occupancy when sessions track check-in/check-out status reliably
  const trackedEntries = todayEntries.filter(
    (entry) => entry.status === 'checked_in' || entry.status === 'checked_out' || Boolean(entry.checkOutTime),
  );
  const checkedOutToday = trackedEntries.filter(
    (entry) => entry.status === 'checked_out' || Boolean(entry.checkOutTime),
  ).length;
  const activeCheckedIn = trackedEntries.filter(
    (entry) => entry.status === 'checked_in' && !entry.checkOutTime,
  ).length;

  const hasReliableOccupancy = trackedEntries.length > 0;
  const reliableOccupancyCount = hasReliableOccupancy ? activeCheckedIn : null;

  const hourlyDistribution: HourlyBucket[] = [];
  let peakHour: number | null = null;
  let peakCount = 0;

  for (let h = 5; h <= 22; h += 1) {
    const count = hourCounts.get(h) ?? 0;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    hourlyDistribution.push({ hour: h, label: `${hour12}${suffix}`, count });
    if (count > peakCount) {
      peakCount = count;
      peakHour = h;
    }
  }

  const peakHourLabel =
    peakHour !== null && peakCount > 0
      ? `${peakHour % 12 === 0 ? 12 : peakHour % 12}:00 ${peakHour >= 12 ? 'PM' : 'AM'}`
      : null;

  const sevenDayCheckIns: DailySeriesPoint[] = [];
  for (let i = -6; i <= 0; i += 1) {
    const d = shiftDateDays(referenceDate, i);
    const iso = formatLocalDateIso(d);
    const count = dayCounts.get(iso) ?? 0;
    sevenDayCheckIns.push({
      isoDate: iso,
      label: formatShortDayLabel(d),
      value: count,
      count,
    });
  }

  const recentActivity = [...attendance]
    .sort((a, b) => {
      const da = getAttendanceDate(a)?.getTime() ?? 0;
      const db = getAttendanceDate(b)?.getTime() ?? 0;
      return db - da;
    })
    .slice(0, 8);

  return {
    todayCheckIns: todayEntries.length,
    checkedOutToday,
    reliableOccupancyCount,
    hasReliableOccupancy,
    peakHourLabel,
    hourlyDistribution,
    sevenDayCheckIns,
    recentActivity,
  };
}

export function buildRevenueTrendSeries(
  payments: Payment[],
  days: 7 | 30 | 90 = 30,
  referenceDate: Date = new Date(),
): DailySeriesPoint[] {
  const paidPayments = payments.filter((p) => p.status === 'paid');
  const totalsByDay = new Map<string, { amount: number; count: number }>();

  for (const payment of paidPayments) {
    const dt = extractTimestampDate(payment.paidAt ?? payment.createdAt);
    if (!dt) continue;
    const iso = formatLocalDateIso(dt);
    const prev = totalsByDay.get(iso) ?? { amount: 0, count: 0 };
    totalsByDay.set(iso, {
      amount: prev.amount + (Number(payment.amount) || 0),
      count: prev.count + 1,
    });
  }

  if (days <= 30) {
    const points: DailySeriesPoint[] = [];
    for (let i = -(days - 1); i <= 0; i += 1) {
      const d = shiftDateDays(referenceDate, i);
      const iso = formatLocalDateIso(d);
      const bucket = totalsByDay.get(iso);
      points.push({
        isoDate: iso,
        label: formatShortDayLabel(d),
        value: bucket?.amount ?? 0,
        count: bucket?.count ?? 0,
      });
    }
    return points;
  }

  // Group 90 days into 15 readable 6-day buckets
  const points: DailySeriesPoint[] = [];
  const step = 6;
  for (let startOffset = -(days - 1); startOffset <= 0; startOffset += step) {
    const bucketStart = shiftDateDays(referenceDate, startOffset);
    let sum = 0;
    let count = 0;
    for (let offset = 0; offset < step && startOffset + offset <= 0; offset += 1) {
      const d = shiftDateDays(referenceDate, startOffset + offset);
      const bucket = totalsByDay.get(formatLocalDateIso(d));
      if (bucket) {
        sum += bucket.amount;
        count += bucket.count;
      }
    }
    points.push({
      isoDate: formatLocalDateIso(bucketStart),
      label: formatShortDayLabel(bucketStart),
      value: sum,
      count,
    });
  }
  return points;
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export function buildPaymentMethodMix(payments: Payment[]): DonutSlice[] {
  const paid = payments.filter((p) => p.status === 'paid');
  const totals: Record<string, number> = { UPI: 0, Cash: 0, Card: 0, Other: 0 };

  for (const p of paid) {
    const method = String(p.method || '').toLowerCase();
    const amount = Number(p.amount) || 0;
    if (method.includes('upi')) totals.UPI += amount;
    else if (method.includes('cash')) totals.Cash += amount;
    else if (method.includes('card')) totals.Card += amount;
    else totals.Other += amount;
  }

  const slices: DonutSlice[] = [
    { id: 'upi', label: 'UPI', value: totals.UPI, color: '#82CB15' },
    { id: 'cash', label: 'Cash', value: totals.Cash, color: '#20D477' },
    { id: 'card', label: 'Card', value: totals.Card, color: '#38BDF8' },
    { id: 'other', label: 'Wallet / Bank', value: totals.Other, color: '#A78BFA' },
  ];
  return slices.filter((s) => s.value > 0);
}

export function buildMemberStatusMix(
  members: Member[],
  referenceDate: Date = new Date(),
): DonutSlice[] {
  let active = 0;
  let expiring = 0;
  let expired = 0;
  let paused = 0;

  for (const m of members) {
    const v = computeMemberValidity(m.expiryDate, m.status, referenceDate);
    if (v.category === 'active') active += 1;
    else if (v.category === 'expiring') expiring += 1;
    else if (v.category === 'expired') expired += 1;
    else paused += 1;
  }

  return [
    { id: 'active', label: 'Active', value: active, color: '#82CB15' },
    { id: 'expiring', label: 'Expiring ≤7d', value: expiring, color: '#F59E0B' },
    { id: 'expired', label: 'Overdue', value: expired, color: '#EF4444' },
    { id: 'paused', label: 'Paused / Pending', value: paused, color: '#64748B' },
  ].filter((s) => s.value > 0);
}

export type NotificationCategory = 'renewals' | 'payments' | 'attendance' | 'operations';
export type NotificationSeverity = 'info' | 'warning' | 'urgent';

export interface AppNotificationItem {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  description: string;
  to: string;
  timestampLabel?: string;
}

export function buildOwnerNotifications(input: {
  members: Member[];
  payments: Payment[];
  leads: Lead[];
  attendance: Attendance[];
  referenceDate?: Date;
}): AppNotificationItem[] {
  const { members, payments, leads, attendance, referenceDate = new Date() } = input;
  const items: AppNotificationItem[] = [];

  const radar = buildRenewalRadar(members, referenceDate);
  if (radar.expiringToday.length > 0) {
    items.push({
      id: 'notif-expiring-today',
      category: 'renewals',
      severity: 'urgent',
      title: `${radar.expiringToday.length} membership${radar.expiringToday.length === 1 ? '' : 's'} expiring today`,
      description: radar.expiringToday
        .slice(0, 2)
        .map((r) => r.member.name)
        .join(', '),
      to: '/owner/members?filter=expiring',
    });
  }
  if (radar.within3Days.length > 0) {
    items.push({
      id: 'notif-expiring-3d',
      category: 'renewals',
      severity: 'warning',
      title: `${radar.within3Days.length} renewal${radar.within3Days.length === 1 ? '' : 's'} due within 3 days`,
      description: 'Send 1-tap WhatsApp reminders from Renewal Radar.',
      to: '/owner/members?filter=expiring',
    });
  }
  if (radar.overdue.length > 0) {
    items.push({
      id: 'notif-overdue',
      category: 'renewals',
      severity: 'warning',
      title: `${radar.overdue.length} overdue member${radar.overdue.length === 1 ? '' : 's'}`,
      description: 'Review expired passes and follow up for renewal.',
      to: '/owner/members?filter=expired',
    });
  }

  const pendingVerification = payments.filter((p) => p.status === 'pending_verification');
  if (pendingVerification.length > 0) {
    items.push({
      id: 'notif-pending-utr',
      category: 'payments',
      severity: 'urgent',
      title: `${pendingVerification.length} UPI payment${pendingVerification.length === 1 ? '' : 's'} awaiting UTR verification`,
      description: 'Verify member UTR references to activate memberships.',
      to: '/owner/payments',
    });
  }

  const pendingPayments = payments.filter((p) => p.status === 'pending');
  if (pendingPayments.length > 0) {
    items.push({
      id: 'notif-pending-fees',
      category: 'payments',
      severity: 'warning',
      title: `${pendingPayments.length} pending fee invoice${pendingPayments.length === 1 ? '' : 's'}`,
      description: 'Collect outstanding balances in Payments.',
      to: '/owner/payments',
    });
  }

  const newLeads = leads.filter((l) => l.status === 'New Inquiry');
  if (newLeads.length > 0) {
    items.push({
      id: 'notif-new-leads',
      category: 'operations',
      severity: 'info',
      title: `${newLeads.length} new walk-in / enquiry lead${newLeads.length === 1 ? '' : 's'}`,
      description: 'Schedule trials and convert leads to active members.',
      to: '/owner/leads',
    });
  }

  const pulse = buildGymPulse(attendance, referenceDate);
  if (pulse.todayCheckIns > 0) {
    items.push({
      id: 'notif-today-attendance',
      category: 'attendance',
      severity: 'info',
      title: `${pulse.todayCheckIns} member check-in${pulse.todayCheckIns === 1 ? '' : 's'} recorded today`,
      description: pulse.hasReliableOccupancy
        ? `${pulse.reliableOccupancyCount} currently checked in on floor.`
        : 'View front-desk check-in log and peak hours.',
      to: '/owner/attendance',
    });
  }

  return items;
}

export function buildSuperAdminNotifications(input: {
  tenants: Tenant[];
  saasPayments: SaasPayment[];
  inquiries: OnboardingInquiry[];
}): AppNotificationItem[] {
  const { tenants, saasPayments, inquiries } = input;
  const items: AppNotificationItem[] = [];

  const pendingUtrs = saasPayments.filter((p) => p.status === 'pending_verification');
  if (pendingUtrs.length > 0) {
    items.push({
      id: 'sa-pending-utr',
      category: 'payments',
      severity: 'urgent',
      title: `${pendingUtrs.length} SaaS UTR payment${pendingUtrs.length === 1 ? '' : 's'} pending review`,
      description: 'Approve or reject gym subscription proofs in Billing.',
      to: '/super-admin/billing',
    });
  }

  const newInquiries = inquiries.filter((i) => i.status === 'new');
  if (newInquiries.length > 0) {
    items.push({
      id: 'sa-new-inquiries',
      category: 'operations',
      severity: 'info',
      title: `${newInquiries.length} new gym demo inquiry${newInquiries.length === 1 ? '' : 'ies'}`,
      description: 'Provision gyms or follow up from Overview.',
      to: '/super-admin/overview',
    });
  }

  const suspended = tenants.filter((t) => t.status === 'suspended');
  if (suspended.length > 0) {
    items.push({
      id: 'sa-suspended',
      category: 'renewals',
      severity: 'warning',
      title: `${suspended.length} suspended gym account${suspended.length === 1 ? '' : 's'}`,
      description: 'Inspect gym subscription status in Tenants.',
      to: '/super-admin/tenants',
    });
  }

  return items;
}

export interface CommandPaletteEntry {
  id: string;
  group: 'Navigation' | 'Members' | 'Payments' | 'Plans' | 'Leads' | 'Classes' | 'Gyms' | 'Quick Actions';
  title: string;
  subtitle?: string;
  keywords?: string;
  to?: string;
  actionId?: string;
  badge?: string;
}

export function searchCommandPalette(
  query: string,
  entries: CommandPaletteEntry[],
  maxResults = 24,
): CommandPaletteEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return entries.slice(0, maxResults);
  }

  const scored: Array<{ entry: CommandPaletteEntry; score: number }> = [];
  for (const entry of entries) {
    const title = entry.title.toLowerCase();
    const subtitle = (entry.subtitle ?? '').toLowerCase();
    const keywords = (entry.keywords ?? '').toLowerCase();
    const group = entry.group.toLowerCase();

    let score = 0;
    if (title === needle) score = 100;
    else if (title.startsWith(needle)) score = 80;
    else if (title.includes(needle)) score = 60;
    else if (subtitle.includes(needle)) score = 40;
    else if (keywords.includes(needle) || group.includes(needle)) score = 25;

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return scored.slice(0, maxResults).map((s) => s.entry);
}

export function buildOwnerCommandEntries(input: {
  members: Member[];
  payments: Payment[];
  plans: Plan[];
  leads: Lead[];
  classes: GymClass[];
  role?: string | null;
}): CommandPaletteEntry[] {
  const isReceptionist = input.role === 'receptionist';
  const isManager = input.role === 'manager';

  const navEntries: CommandPaletteEntry[] = [
    { id: 'nav-dash', group: 'Navigation', title: 'Owner Dashboard', subtitle: 'Gym Pulse, Renewal Radar & KPIs', to: '/owner/dashboard' },
    { id: 'nav-members', group: 'Navigation', title: 'Members Directory', subtitle: 'Search members, Member 360 & Renewal Radar', to: '/owner/members' },
    { id: 'nav-attendance', group: 'Navigation', title: 'Attendance & Check-In', subtitle: 'Front-desk check-in/out & peak hours', to: '/owner/attendance' },
    ...(!isReceptionist
      ? [{ id: 'nav-payments', group: 'Navigation' as const, title: 'Payments & Fee Collection', subtitle: 'UPI UTR approvals & invoices', to: '/owner/payments' }]
      : []),
    { id: 'nav-plans', group: 'Navigation', title: 'Membership Plans', subtitle: 'Manage plan pricing & durations', to: '/owner/plans' },
    { id: 'nav-classes', group: 'Navigation', title: 'Group Classes & Schedules', subtitle: 'Class rosters & waitlists', to: '/owner/classes' },
    { id: 'nav-leads', group: 'Navigation', title: 'Leads & Enquiries CRM', subtitle: 'Walk-ins & trial conversions', to: '/owner/leads' },
    ...(!isReceptionist
      ? [{ id: 'nav-finance', group: 'Navigation' as const, title: 'Finance, POS & Reports', subtitle: 'POS store, EMIs, payroll & GST', to: '/owner/finance' }]
      : []),
    { id: 'nav-ops', group: 'Navigation', title: 'Operations & Equipment', subtitle: 'Branches, lockers & maintenance', to: '/owner/operations' },
    ...(!isReceptionist && !isManager
      ? [{ id: 'nav-sub', group: 'Navigation' as const, title: 'Fixia Subscription', subtitle: 'Manage your Fixia GymOS plan', to: '/owner/subscription' }]
      : []),
    ...(!isReceptionist
      ? [{ id: 'nav-settings', group: 'Navigation' as const, title: 'Gym Settings & Staff', subtitle: 'UPI, Club Map, GST & Staff invites', to: '/owner/settings' }]
      : []),
  ];

  const entries: CommandPaletteEntry[] = [
    { id: 'qa-add-member', group: 'Quick Actions', title: 'Add New Member', subtitle: 'Enroll a member and record initial payment', to: '/owner/members?action=add', badge: 'Action' },
    { id: 'qa-check-in', group: 'Quick Actions', title: 'Front-Desk Check-In', subtitle: 'Log member arrival or check-out', to: '/owner/attendance', badge: 'Action' },
    ...(!isReceptionist
      ? [{ id: 'qa-collect-payment', group: 'Quick Actions' as const, title: 'Collect Payment', subtitle: 'Record cash, card, or UPI fee', to: '/owner/payments?action=add', badge: 'Action' }]
      : []),
    { id: 'qa-add-lead', group: 'Quick Actions', title: 'Log Walk-In Lead', subtitle: 'Add trial inquiry to pipeline', to: '/owner/leads?action=add', badge: 'Action' },
    ...navEntries,
  ];

  for (const m of input.members.slice(0, 80)) {
    entries.push({
      id: `member-${m.id}`,
      group: 'Members',
      title: m.name,
      subtitle: `${m.planName || 'No Plan'} • ${m.phone || m.email}`,
      keywords: `${m.email} ${m.phone ?? ''} ${m.planName ?? ''} ${m.status}`,
      to: `/owner/members?member=${encodeURIComponent(m.id)}`,
      badge: m.status,
    });
  }

  if (!isReceptionist) {
    for (const p of input.payments.slice(0, 40)) {
      entries.push({
        id: `payment-${p.id}`,
        group: 'Payments',
        title: `${p.memberName} — ${p.invoiceNo || p.id.slice(0, 8)}`,
        subtitle: `${p.method} • ${p.status} • ${p.gatewayPaymentId ? `UTR ${p.gatewayPaymentId}` : p.planName || ''}`,
        keywords: `${p.gatewayPaymentId ?? ''} ${p.invoiceNo ?? ''} ${p.memberName} ${p.method}`,
        to: '/owner/payments',
        badge: p.status,
      });
    }
  }

  for (const plan of input.plans.slice(0, 20)) {
    entries.push({
      id: `plan-${plan.id}`,
      group: 'Plans',
      title: plan.name,
      subtitle: `${plan.durationDays} days • ${plan.price}`,
      keywords: `${plan.description}`,
      to: '/owner/plans',
    });
  }

  for (const lead of input.leads.slice(0, 30)) {
    entries.push({
      id: `lead-${lead.id}`,
      group: 'Leads',
      title: lead.name,
      subtitle: `${lead.status || 'New Inquiry'} • ${lead.phone || lead.email || ''}`,
      keywords: `${lead.source ?? ''} ${lead.phone ?? ''}`,
      to: '/owner/leads',
    });
  }

  for (const cls of input.classes.slice(0, 20)) {
    entries.push({
      id: `class-${cls.id}`,
      group: 'Classes',
      title: cls.title,
      subtitle: `${cls.category} • ${cls.instructorName || 'Staff'}`,
      to: '/owner/classes',
    });
  }

  return entries;
}

export function escapeCsvCell(value: unknown): string {
  const str = sanitizeCsvFormulaCell(value as string | number | null | undefined);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n');
}
