import type { Plan } from '../types/schema.js';
import { addDaysToIsoDate, formatLocalDateIso, normalizeEmail } from './gymOperations.js';
import { sanitizePlainText } from './securityHelpers.js';

export interface ParsedCsvMemberRow {
  rowNumber: number;
  name: string;
  phone: string;
  email: string;
  planName: string;
  planId: string | null;
  matchedPlanId: string | null;
  startDate: string;
  expiryDate: string;
  amountPaid: number;
  paymentMethod: 'UPI' | 'Cash' | 'Card';
  errors: string[];
}

export interface CsvParseResult {
  validRows: ParsedCsvMemberRow[];
  invalidRows: ParsedCsvMemberRow[];
  headers: string[];
}

export const SAMPLE_MEMBERS_CSV = [
  'name,phone,email,plan,start_date,expiry_date,amount,payment_method',
  'Aarav Verma,+91 98765 43210,aarav@example.com,Monthly Membership,2026-12-01,2026-12-31,2499,UPI',
  'Priya Nair,+91 98201 11223,priya@example.com,Quarterly Membership,2026-12-01,2027-03-01,6499,Card',
  'Kabir Joshi,9739099881,kabir@example.com,Monthly Membership,2026-12-02,,,Cash',
].join('\n');

/**
 * RFC-4180 compliant CSV line splitter supporting quoted cells and escaped quotes.
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeCsvDate(raw: string | undefined): string | null {
  const cleaned = (raw ?? '').trim();
  if (!cleaned) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }
  const slashMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(cleaned);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    // Treat DD/MM/YYYY when first > 12 (common in Indian gym spreadsheets)
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

function normalizePaymentMethod(raw: string | undefined): 'UPI' | 'Cash' | 'Card' {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'cash') return 'Cash';
  if (lower === 'card') return 'Card';
  return 'UPI';
}

export function parseMembersCsv(
  csvText: string,
  plans: Plan[],
  defaultPlan: Plan | null = null,
  todayIso: string = formatLocalDateIso(),
): CsvParseResult {
  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return { validRows: [], invalidRows: [], headers: [] };
  }

  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return {
      validRows: [],
      invalidRows: [],
      headers: lines.length === 1 ? parseCsvLine(lines[0]) : [],
    };
  }

  const headers = parseCsvLine(lines[0]);
  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => colIndex.set(normalizeHeaderKey(h), idx));

  const getCell = (cells: string[], aliases: string[]): string => {
    for (const alias of aliases) {
      const idx = colIndex.get(alias);
      if (idx !== undefined && idx < cells.length) {
        return (cells[idx] ?? '').trim();
      }
    }
    return '';
  };

  const validRows: ParsedCsvMemberRow[] = [];
  const invalidRows: ParsedCsvMemberRow[] = [];
  const fallbackPlan = defaultPlan ?? plans.find((p) => p.isActive) ?? plans[0] ?? null;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const name = sanitizePlainText(
      getCell(cells, ['name', 'fullname', 'membername', 'member']).replace(/^[=+\-@]+/, ''),
      120,
    );
    const phone = sanitizePlainText(
      getCell(cells, ['phone', 'mobile', 'phonenumber', 'whatsapp', 'contact']),
      30,
    );
    const email = normalizeEmail(
      getCell(cells, ['email', 'emailaddress', 'mail']),
    ).slice(0, 254);
    const rawPlan = sanitizePlainText(
      getCell(cells, ['plan', 'planname', 'membership', 'package']),
      100,
    );
    const rawStart = getCell(cells, ['startdate', 'joined', 'joiningdate', 'start']);
    const rawExpiry = getCell(cells, ['expirydate', 'expiry', 'enddate', 'validuntil']);
    const rawAmount = getCell(cells, ['amount', 'amountpaid', 'fee', 'price', 'paid']);
    const rawMethod = getCell(cells, ['paymentmethod', 'method', 'mode', 'paymentmode']);

    const errors: string[] = [];
    if (!name) {
      errors.push('Missing member name');
    }
    if (!phone && !email) {
      errors.push('Phone or email is required');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Invalid email format');
    }

    const matchedPlan =
      (rawPlan
        ? plans.find(
            (p) =>
              p.name.trim().toLowerCase() === rawPlan.toLowerCase() ||
              p.id.toLowerCase() === rawPlan.toLowerCase(),
          )
        : null) ?? fallbackPlan;

    if (!matchedPlan) {
      errors.push('No matching membership plan');
    }

    const startDate = normalizeCsvDate(rawStart) ?? todayIso;
    let expiryDate = normalizeCsvDate(rawExpiry);
    if (!expiryDate) {
      expiryDate = addDaysToIsoDate(startDate, matchedPlan?.durationDays ?? 30);
    }

    const numericAmount = rawAmount ? Number(rawAmount.replace(/[^\d.]/g, '')) : NaN;
    const amountPaid =
      Number.isFinite(numericAmount) && numericAmount >= 0
        ? numericAmount
        : (matchedPlan?.price ?? 0);

    const parsedRow: ParsedCsvMemberRow = {
      rowNumber: i + 1,
      name,
      phone,
      email,
      planName: matchedPlan?.name ?? (rawPlan || 'Membership'),
      planId: matchedPlan?.id ?? null,
      matchedPlanId: matchedPlan?.id ?? null,
      startDate,
      expiryDate,
      amountPaid,
      paymentMethod: normalizePaymentMethod(rawMethod),
      errors,
    };

    if (errors.length === 0) {
      validRows.push(parsedRow);
    } else {
      invalidRows.push(parsedRow);
    }
  }

  return { validRows, invalidRows, headers };
}
