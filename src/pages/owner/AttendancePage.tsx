import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Activity,
  CalendarCheck2,
  Clock,
  Cpu,
  LogIn,
  LogOut,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Attendance, Member } from '../../types/schema';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  ActionButton,
  EmptyState,
  GlassCard,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  SearchField,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { AnimatedBarChart, ChartPanel } from '../../components/ui/AnimatedCharts';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';
import { buildCsvDocument, buildGymPulse } from '../../utils/dashboardAnalytics';
import { formatAttendanceMethodLabel } from '../../utils/gstReports';
import {
  computeMemberValidity,
  formatLocalDateIso,
  getAttendanceDate,
} from '../../utils/gymOperations';

export function AttendancePage() {
  const { tenant } = useAuth();
  const toast = useToast();
  const {
    members,
    attendance,
    loading,
    recordCheckIn,
    checkOutAttendance,
  } = useOutletContext<OwnerOutletContext>();

  const [deskSearch, setDeskSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<'today' | 'all'>('today');

  const todayIso = formatLocalDateIso();
  const gymPulse = useMemo(() => buildGymPulse(attendance), [attendance]);

  const activeSessionByMemberId = useMemo(() => {
    const map = new Map<string, Attendance>();
    for (const entry of attendance) {
      const dt = getAttendanceDate(entry);
      if (!dt || formatLocalDateIso(dt) !== todayIso) continue;
      if (entry.status === 'checked_in' && !entry.checkOutTime) {
        map.set(entry.memberId, entry);
      }
    }
    return map;
  }, [attendance, todayIso]);

  const matchedDeskMembers = useMemo(() => {
    const needle = deskSearch.trim().toLowerCase();
    const list = needle
      ? members.filter(
          (m) =>
            m.name.toLowerCase().includes(needle) ||
            (m.phone ?? '').toLowerCase().includes(needle) ||
            (m.email ?? '').toLowerCase().includes(needle),
        )
      : members;
    return list.slice(0, 8);
  }, [members, deskSearch]);

  const filteredAttendance = useMemo(() => {
    return [...attendance]
      .filter((entry) => {
        if (dateFilter === 'all') return true;
        const dt = getAttendanceDate(entry);
        return dt ? formatLocalDateIso(dt) === todayIso : entry.dateIso === todayIso;
      })
      .sort((a, b) => {
        const da = getAttendanceDate(a)?.getTime() ?? 0;
        const db = getAttendanceDate(b)?.getTime() ?? 0;
        return db - da;
      });
  }, [attendance, dateFilter, todayIso]);

  const handleFrontDeskCheckIn = async (member: Member) => {
    setBusyId(member.id);
    try {
      await recordCheckIn(member, 'Manual');
      toast.success(`Checked in ${member.name} at front desk.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record check-in.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckOut = async (entry: Attendance) => {
    setBusyId(entry.id);
    try {
      await checkOutAttendance(entry.id);
      toast.success(`Checked out ${entry.memberName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record check-out.');
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const csv = buildCsvDocument(
      ['Member', 'Date', 'Check-In Time', 'Method', 'Status', 'Duration (min)'],
      filteredAttendance.map((a) => {
        const dt = getAttendanceDate(a);
        return [
          a.memberName,
          dt ? formatLocalDateIso(dt) : a.dateIso ?? '',
          dt ? dt.toLocaleTimeString('en-IN') : '',
          formatAttendanceMethodLabel(a.method),
          a.status === 'checked_out' ? 'Checked Out' : 'Checked In',
          a.durationMinutes ?? '',
        ];
      }),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fixia-attendance-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredAttendance.length} attendance logs.`);
  };

  const columns: DataTableColumn<Attendance>[] = [
    {
      key: 'member',
      header: 'Member',
      sortBy: (a) => a.memberName,
      render: (a) => <span className="font-bold">{a.memberName}</span>,
    },
    {
      key: 'time',
      header: 'Check-In Time',
      sortBy: (a) => getAttendanceDate(a)?.getTime() ?? 0,
      render: (a) => {
        const dt = getAttendanceDate(a);
        return (
          <span className="font-mono text-xs tabular-nums">
            {dt
              ? dt.toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : a.dateIso || '—'}
          </span>
        );
      },
    },
    {
      key: 'method',
      header: 'Check-In Mode',
      sortBy: (a) => formatAttendanceMethodLabel(a.method),
      render: (a) => (
        <StatusBadge label={formatAttendanceMethodLabel(a.method)} tone="neutral" />
      ),
    },
    {
      key: 'status',
      header: 'Session',
      sortBy: (a) => a.status ?? '',
      render: (a) => (
        <div className="flex items-center gap-2">
          <StatusBadge
            label={a.status === 'checked_out' ? 'Checked Out' : 'On Floor'}
            tone={a.status === 'checked_out' ? 'neutral' : 'lime'}
            dot
          />
          {typeof a.durationMinutes === 'number' && a.durationMinutes > 0 && (
            <span className="font-mono text-xs text-[#525E56] dark:text-[#9AA39C]">
              {a.durationMinutes}m
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (a) =>
        a.status !== 'checked_out' && !a.checkOutTime ? (
          <ActionButton
            variant="secondary"
            size="sm"
            icon={LogOut}
            disabled={busyId === a.id}
            onClick={() => void handleCheckOut(a)}
          >
            Check Out
          </ActionButton>
        ) : (
          <span className="text-xs text-[#525E56] dark:text-[#9AA39C]">Completed</span>
        ),
    },
  ];

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Attendance & Gym Pulse" subtitle="Loading check-in logs..." />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Privacy-First Attendance"
        title="Gym Pulse & Front-Desk Check-In"
        subtitle="Record member arrivals via Front-Desk Search, Member Digital Pass, or Biometric Turnstile Webhook — no background GPS tracking."
      />

      {/* Gym Pulse KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Today’s Check-Ins"
          value={gymPulse.todayCheckIns}
          hint={todayIso}
          icon={CalendarCheck2}
          accent
        />
        <MetricCard
          label="Active Floor Sessions"
          value={gymPulse.hasReliableOccupancy ? (gymPulse.reliableOccupancyCount ?? 0) : '—'}
          hint={
            gymPulse.hasReliableOccupancy
              ? 'Paired check-in/out active'
              : 'Log check-ins & check-outs'
          }
          icon={Users}
        />
        <MetricCard
          label="Checked Out Today"
          value={gymPulse.checkedOutToday}
          hint="Completed workouts"
          icon={Activity}
        />
        <MetricCard
          label="Peak Club Hour"
          value={gymPulse.peakHourLabel ?? '—'}
          hint="Based on recorded visits"
          icon={Clock}
        />
      </div>

      {/* Front-Desk Fast Check-In + Peak Hours Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <div className="xl:col-span-6">
          <SolidPanel className="p-4 sm:p-5 space-y-4 h-full">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Front-Desk Fast Check-In / Out
                </h3>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                  Search by name or phone to log arrival or check-out in one tap.
                </p>
              </div>
              <StatusBadge label="Front Desk" tone="lime" />
            </div>

            <SearchField
              value={deskSearch}
              onChange={setDeskSearch}
              placeholder="Type member name or phone number..."
              ariaLabel="Search member to check in"
            />

            <div className="divide-y divide-black/6 dark:divide-white/6 rounded-xl border border-black/8 dark:border-white/8 overflow-hidden">
              {matchedDeskMembers.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#525E56] dark:text-[#9AA39C]">
                  No matching members found.
                </p>
              ) : (
                matchedDeskMembers.map((m) => {
                  const activeSession = activeSessionByMemberId.get(m.id);
                  const validity = computeMemberValidity(m.expiryDate, m.status);
                  return (
                    <div
                      key={m.id}
                      className="p-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold truncate">{m.name}</span>
                          {validity.isExpired && <StatusBadge label="Expired" tone="rose" />}
                        </div>
                        <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] font-mono truncate">
                          {m.phone || m.email || 'Member'} · {m.planName || 'Plan'}
                        </p>
                      </div>
                      {activeSession ? (
                        <ActionButton
                          variant="secondary"
                          size="sm"
                          icon={LogOut}
                          disabled={busyId === activeSession.id}
                          onClick={() => void handleCheckOut(activeSession)}
                        >
                          Check Out
                        </ActionButton>
                      ) : (
                        <ActionButton
                          variant="primary"
                          size="sm"
                          icon={LogIn}
                          disabled={busyId === m.id}
                          onClick={() => void handleFrontDeskCheckIn(m)}
                        >
                          Check In
                        </ActionButton>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </SolidPanel>
        </div>

        <div className="xl:col-span-6 space-y-4">
          <ChartPanel
            title="Peak Club Hours"
            subtitle="Hourly visit volume across recorded gym sessions"
          >
            <AnimatedBarChart
              data={gymPulse.hourlyDistribution}
              emptyMessage="Log member check-ins to visualize peak floor hours."
            />
          </ChartPanel>

          <GlassCard className="p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
              <Cpu className="h-4 w-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs sm:text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                Biometric Turnstile & Digital Pass Ready
              </p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                Members can tap Check-In / Check-Out from their Digital Pass, or connect ESSL /
                ZKTeco biometric gates via{' '}
                <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-black/6 dark:bg-white/10">
                  POST /api/attendance/biometric-webhook
                </code>{' '}
                for club <strong className="font-mono">{tenant?.slug || tenant?.id}</strong>.
              </p>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Attendance Log Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">Attendance Stream</h3>
          <div className="inline-flex items-center rounded-xl bg-black/5 dark:bg-white/6 p-0.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'all', label: 'All Logs' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateFilter(opt.id)}
                className={[
                  'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors',
                  dateFilter === opt.id
                    ? 'bg-[#82CB15] text-[#0A0C10]'
                    : 'text-[#525E56] dark:text-[#9AA39C]',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          rows={filteredAttendance}
          columns={columns}
          pageSize={12}
          onExportCsv={exportCsv}
          exportLabel="Export Attendance CSV"
          emptyState={
            <EmptyState
              icon={CalendarCheck2}
              title={dateFilter === 'today' ? 'No check-ins recorded today yet' : 'No attendance history yet'}
              description="Use the Front-Desk Fast Check-In search above or let members tap Check-In from their Digital Pass."
            />
          }
          renderMobileCard={(a) => {
            const dt = getAttendanceDate(a);
            return (
              <SolidPanel className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{a.memberName}</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] font-mono mt-0.5">
                    {dt
                      ? dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                      : a.dateIso}{' '}
                    · {formatAttendanceMethodLabel(a.method)}
                    {a.durationMinutes ? ` · ${a.durationMinutes}m` : ''}
                  </p>
                </div>
                {a.status !== 'checked_out' && !a.checkOutTime ? (
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={LogOut}
                    disabled={busyId === a.id}
                    onClick={() => void handleCheckOut(a)}
                  >
                    Out
                  </ActionButton>
                ) : (
                  <StatusBadge label="Completed" tone="neutral" />
                )}
              </SolidPanel>
            );
          }}
        />
      </div>
    </div>
  );
}
