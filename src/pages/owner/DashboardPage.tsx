import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Copy,
  IndianRupee,
  MessageCircle,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import { calculateOwnerKpis, formatCurrency } from '../../utils/tenant';
import { formatTimeShort, getTodaysAttendance } from '../../utils/gymOperations';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  getExpiringAndOverdueMembers,
  isRemindedToday,
} from '../../utils/billing';

export function DashboardPage() {
  const { tenant } = useAuth();
  const { plans, members, payments, attendance, loading, markReminderSent } =
    useOutletContext<OwnerOutletContext>();
  const [copied, setCopied] = useState(false);

  const currency = tenant?.currency ?? 'INR';
  const gymName = tenant?.name || 'our gym';
  const kpis = calculateOwnerKpis({ members, payments, attendance });
  const recentCheckIns = getTodaysAttendance(attendance).slice(0, 5);
  const activePlans = plans.filter((p) => p.isActive);

  const renewalAlerts = useMemo(
    () => getExpiringAndOverdueMembers(members),
    [members],
  );

  const handleCopyCode = async () => {
    if (!tenant?.slug) return;
    try {
      await navigator.clipboard.writeText(tenant.slug);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
            {tenant?.city ? `${tenant.city} · ${currency}` : 'Gym Operations'}
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">Owner Dashboard</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Live operational snapshot of memberships, monthly collections, daily check-ins, and upcoming renewals.
          </p>
        </div>

        {tenant?.slug && (
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-2.5 h-10 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition-colors self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            <span className="text-zinc-500 dark:text-zinc-400">Gym Code:</span>
            <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50">
              {tenant.slug}
            </span>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-lime-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-zinc-400" />
            )}
          </button>
        )}
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Active Members</span>
            <Users className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-active-members"
            className="mt-4 text-3xl font-bold font-mono tabular-nums"
          >
            {loading ? '—' : kpis.activeMembers}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Valid memberships today
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Monthly Revenue</span>
            <IndianRupee className="h-4 w-4" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-monthly-revenue"
            className="mt-4 text-3xl font-bold font-mono tabular-nums"
          >
            {loading ? '—' : formatCurrency(kpis.monthlyRevenue, currency)}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Settled fees this month
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Today&apos;s Check-Ins</span>
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-todays-checkins"
            className="mt-4 text-3xl font-bold font-mono tabular-nums"
          >
            {loading ? '—' : kpis.todaysCheckIns}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            QR &amp; manual front-desk entries
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Expiring in 7 Days</span>
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-expiring-soon"
            className="mt-4 text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400"
          >
            {loading ? '—' : kpis.expiringSoon}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Renewals due within 7 days
          </p>
        </div>
      </div>

      {/* Expiring Soon & Overdue Renewals — 1-Click WhatsApp Reminders */}
      <section
        data-testid="renewal-reminders-card"
        className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              Expiring Soon &amp; Overdue Renewals
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Members expiring within 7 days or overdue in the last 7 days — send 1-click WhatsApp reminders.
            </p>
          </div>
          <Link
            to="/owner/members"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-lime-400 hover:underline whitespace-nowrap"
          >
            Open Members Directory
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {renewalAlerts.length === 0 ? (
          <div className="p-6 text-sm text-zinc-500 dark:text-zinc-400">
            All active memberships have more than 7 days remaining.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {renewalAlerts.map(({ member, daysDelta, isOverdue }) => {
              const reminded = isRemindedToday(member.lastReminderSentAt);
              const message = buildWhatsAppMessage(tenant?.whatsappTemplate, {
                name: member.name,
                gym: gymName,
                plan: member.planName || 'Membership',
                expiry: member.expiryDate,
              });
              const waUrl = buildWhatsAppUrl(member.phone, message);

              return (
                <div
                  key={member.id}
                  data-testid={`renewal-row-${member.id}`}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-sm font-semibold truncate">{member.name}</p>
                      <span
                        className={[
                          'text-xs font-semibold whitespace-nowrap',
                          isOverdue
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400',
                        ].join(' ')}
                      >
                        {isOverdue
                          ? `Expired ${Math.abs(daysDelta)}d ago`
                          : daysDelta === 0
                            ? 'Expires today'
                            : `Expires in ${daysDelta}d`}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {member.planName || 'Membership'} · Due{' '}
                      <span className="font-mono tabular-nums">{member.expiryDate}</span>
                      {member.phone ? ` · ${member.phone}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {reminded && (
                      <span
                        data-testid={`reminded-today-${member.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-lime-400 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Reminded today
                      </span>
                    )}

                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void markReminderSent(member.id)}
                        className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Send WhatsApp
                      </a>
                    ) : (
                      <Link
                        to="/owner/members"
                        className="text-xs text-zinc-500 dark:text-zinc-400 hover:underline whitespace-nowrap"
                      >
                        Add phone in Members
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Plans & Recent Check-Ins */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Active Membership Plans</h3>
            <Link
              to="/owner/plans"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-lime-400 hover:underline whitespace-nowrap"
            >
              Manage Plans
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {activePlans.length === 0 ? (
            <div className="p-6 text-sm text-zinc-500 dark:text-zinc-400">
              No active plans configured yet. Visit Plans to add membership tiers.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {activePlans.map((plan) => (
                <div
                  key={plan.id}
                  className="px-6 py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{plan.name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {plan.durationDays} days · {plan.description || 'Standard gym membership'}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                    {formatCurrency(plan.price, plan.currency || currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Today&apos;s Check-Ins</h3>
              <Link
                to="/owner/attendance"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-lime-400 hover:underline whitespace-nowrap"
              >
                Open Scanner
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recentCheckIns.length === 0 ? (
              <div className="p-6 text-sm text-zinc-500 dark:text-zinc-400">
                No member check-ins logged yet today.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {recentCheckIns.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-6 py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{entry.memberName}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {entry.method === 'qr'
                          ? 'QR'
                          : entry.method === 'staff'
                            ? 'Manual'
                            : entry.method}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                      {formatTimeShort(entry.checkInTime ?? entry.checkedInAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 gap-2.5">
            <Link
              to="/owner/payments"
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-xs font-semibold hover:border-emerald-500 dark:hover:border-lime-400 transition-colors flex items-center justify-between"
            >
              <span>Payments</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
            </Link>
            <Link
              to="/owner/leads"
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-xs font-semibold hover:border-emerald-500 dark:hover:border-lime-400 transition-colors flex items-center justify-between"
            >
              <span>Leads CRM</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
