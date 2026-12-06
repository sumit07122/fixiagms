import type {
  LeadSource,
  LeadStage,
  LeadStatus,
  Member,
  Payment,
} from '../types/schema.js';
import {
  computeCurrentMonthRevenue,
  diffCalendarDays,
  extractTimestampDate,
  formatLocalDateIso,
} from './gymOperations.js';

export const DEFAULT_WHATSAPP_TEMPLATE =
  'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Reply here or visit the front desk to renew and stay consistent!';

export const LEAD_STAGES: readonly LeadStage[] = [
  'New Inquiry',
  'Follow-Up',
  'Trial Scheduled',
  'Visited',
  'Converted',
  'Lost',
] as const;

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  'New Inquiry': 'New',
  'Follow-Up': 'Contacted',
  'Trial Scheduled': 'Trial Booked',
  Visited: 'Visited',
  Converted: 'Converted',
  Lost: 'Lost',
};

export const LEAD_SOURCES: readonly LeadSource[] = [
  'Walk-in',
  'Instagram',
  'Referral',
  'Google',
] as const;

export interface WhatsAppTemplateVars {
  name: string;
  gym: string;
  plan: string;
  expiry: string;
}

export interface TaxBreakdown {
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  taxRate: number;
}

export interface RenewalAlertItem {
  member: Member;
  daysDelta: number;
  isOverdue: boolean;
}

export type CanonicalPaymentMethod = 'UPI' | 'Cash' | 'Card';

export interface PaymentSummary {
  monthlyRevenue: number;
  totalTransactions: number;
  modeCounts: Record<CanonicalPaymentMethod, number>;
  modeTotals: Record<CanonicalPaymentMethod, number>;
}

/**
 * Normalizes a member or lead phone number for wa.me links.
 * Automatically prepends India's country code `91` when a 10-digit number
 * (or 11-digit `0XXXXXXXXXX` number) is provided without a country code.
 */
export function sanitizeWhatsAppPhone(rawPhone?: string | null): string {
  let digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';

  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits.length >= 7 ? digits : '';
}

export function buildWhatsAppMessage(
  template: string | null | undefined,
  vars: WhatsAppTemplateVars,
): string {
  const source = template && template.trim() ? template : DEFAULT_WHATSAPP_TEMPLATE;
  return source
    .replaceAll('{name}', vars.name || 'Member')
    .replaceAll('{gym}', vars.gym || 'our gym')
    .replaceAll('{plan}', vars.plan || 'Membership')
    .replaceAll('{expiry}', vars.expiry || 'soon');
}

export const renderWhatsAppMessage = buildWhatsAppMessage;

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  const cleanPhone = sanitizeWhatsAppPhone(phone);
  if (!cleanPhone) return null;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Computes tax-inclusive invoice breakdown so Subtotal + Tax === Grand Total.
 */
export function calculateTaxBreakdown(
  grandTotal: number,
  taxRate?: number | null,
): TaxBreakdown {
  const safeTotal =
    Number.isFinite(grandTotal) && grandTotal > 0 ? Math.round(grandTotal * 100) / 100 : 0;
  const safeRate =
    typeof taxRate === 'number' && Number.isFinite(taxRate) && taxRate > 0
      ? Math.min(100, taxRate)
      : 0;

  if (safeRate <= 0) {
    return {
      subtotal: safeTotal,
      taxAmount: 0,
      grandTotal: safeTotal,
      taxRate: 0,
    };
  }

  const subtotal = Math.round((safeTotal / (1 + safeRate / 100)) * 100) / 100;
  const taxAmount = Math.round((safeTotal - subtotal) * 100) / 100;

  return {
    subtotal,
    taxAmount,
    grandTotal: safeTotal,
    taxRate: safeRate,
  };
}

export interface PaymentTaxSnapshot {
  taxLabel: string;
  taxNumber: string | null;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
}

/**
 * Snapshots the tenant's active tax configuration onto a payment document so
 * historical invoices remain immutable if the gym later updates its tax settings.
 */
export function buildPaymentTaxSnapshot(
  amount: number,
  tenant: {
    taxLabel?: string | null;
    taxNumber?: string | null;
    taxRate?: number | null;
  } | null | undefined,
): PaymentTaxSnapshot {
  const taxLabel = (tenant?.taxLabel?.trim() || 'GST').slice(0, 20);
  const taxNumber = tenant?.taxNumber?.trim().slice(0, 40) || null;
  const breakdown = calculateTaxBreakdown(amount, tenant?.taxRate ?? 0);
  return {
    taxLabel,
    taxNumber,
    taxRate: breakdown.taxRate,
    subtotal: breakdown.subtotal,
    taxAmount: breakdown.taxAmount,
  };
}

export function isRemindedToday(
  lastReminderSentAt?: string | null,
  now: Date = new Date(),
): boolean {
  if (!lastReminderSentAt) return false;
  const todayIso = formatLocalDateIso(now);
  if (/^\d{4}-\d{2}-\d{2}$/.test(lastReminderSentAt.trim())) {
    return lastReminderSentAt.trim() === todayIso;
  }
  const parsed = extractTimestampDate(lastReminderSentAt);
  if (!parsed) return false;
  return formatLocalDateIso(parsed) === todayIso;
}

/**
 * Lists members expiring within the next 7 days (0..7) or expired within the past 7 days (-7..-1).
 */
export function getExpiringAndOverdueMembers(
  members: Member[],
  now: Date = new Date(),
): RenewalAlertItem[] {
  const todayIso = formatLocalDateIso(now);
  const items: RenewalAlertItem[] = [];

  for (const member of members) {
    if (member.status === 'paused') continue;
    const daysDelta = diffCalendarDays(todayIso, member.expiryDate);
    if (daysDelta >= -7 && daysDelta <= 7) {
      items.push({
        member,
        daysDelta,
        isOverdue: daysDelta < 0,
      });
    }
  }

  return items.sort((a, b) => a.daysDelta - b.daysDelta);
}

export function normalizePaymentMethodLabel(
  method: Payment['method'] | string,
): CanonicalPaymentMethod {
  const lower = String(method || '').trim().toLowerCase();
  if (lower === 'cash') return 'Cash';
  if (lower === 'card') return 'Card';
  return 'UPI';
}

export function summarizePayments(
  payments: Payment[],
  now: Date = new Date(),
): PaymentSummary {
  const modeCounts: Record<CanonicalPaymentMethod, number> = {
    UPI: 0,
    Cash: 0,
    Card: 0,
  };
  const modeTotals: Record<CanonicalPaymentMethod, number> = {
    UPI: 0,
    Cash: 0,
    Card: 0,
  };

  let totalTransactions = 0;

  for (const payment of payments) {
    if (payment.status !== 'paid') continue;
    totalTransactions += 1;
    const mode = normalizePaymentMethodLabel(payment.method);
    modeCounts[mode] += 1;
    if (Number.isFinite(payment.amount)) {
      modeTotals[mode] += payment.amount;
    }
  }

  return {
    monthlyRevenue: computeCurrentMonthRevenue(payments, now),
    totalTransactions,
    modeCounts,
    modeTotals,
  };
}

export function normalizeLeadStage(status?: LeadStatus | string | null): LeadStage {
  switch (status) {
    case 'Trial Scheduled':
    case 'trial':
    case 'trial_booked':
      return 'Trial Scheduled';
    case 'Follow-Up':
    case 'contacted':
      return 'Follow-Up';
    case 'Visited':
    case 'visited':
      return 'Visited';
    case 'Converted':
    case 'converted':
      return 'Converted';
    case 'Lost':
    case 'lost':
      return 'Lost';
    case 'New Inquiry':
    case 'new':
    default:
      return 'New Inquiry';
  }
}

export function buildLeadFollowUpWhatsAppUrl(
  phone: string | null | undefined,
  leadName: string,
  gymName: string,
  interestPlanName?: string | null,
): string | null {
  const planSegment = interestPlanName ? `${interestPlanName} ` : '';
  const msg = `Hi ${leadName || 'there'}, thanks for visiting ${gymName}! Would you like to schedule your trial or get started with our ${planSegment}membership?`;
  return buildWhatsAppUrl(phone, msg);
}
