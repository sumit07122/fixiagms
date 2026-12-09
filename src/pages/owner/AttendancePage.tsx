import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  CalendarCheck2,
  Clock,
  Crosshair,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  Settings,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Attendance, Member } from '../../types/schema';
import type { OwnerOutletContext } from './OwnerLayout';
import { resolveRolePermissions } from '../../utils/tenant';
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
import { clampGeofenceRadius } from '../../utils/geofenceAttendance';
import {
  computeMemberValidity,
  formatLocalDateIso,
  getAttendanceDate,
} from '../../utils/gymOperations';

function formatGpsVerificationBadge(entry: Attendance): string {
  if (typeof entry.checkInDistanceM === 'number') {
    return `GPS · ${Math.round(entry.checkInDistanceM)}m`;
  }
  if (entry.method === 'Geofence') {
    return 'GPS Verified';
  }
  if (entry.method === 'Pass') {
    return 'QR Pass Verified';
  }
  return 'Front-Desk Check-In';
}

export function AttendancePage() {
  const { tenant, role, realRole } = useAuth();
  const toast = useToast();
  const {
    members,
    attendance,
    loading,
    rolePermissions: contextPermissions,
    recordCheckIn,
    checkOutAttendance,
  } = useOutletContext<OwnerOutletContext>();

  const [deskSearch, setDeskSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<'today' | 'all'>('today');

  const todayIso = formatLocalDateIso();
  const gymPulse = useMemo(() => buildGymPulse(attendance), [attendance]);
  const effectiveActorRole = role ?? realRole ?? 'owner';
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canViewPhones =
    effectiveActorRole !== 'receptionist' || rolePermissions.receptionist.canViewMemberPhones;
  const canExportAttendance =
    effectiveActorRole === 'owner' ||
    effectiveActorRole === 'super_admin' ||
    (effectiveActorRole === 'manager'
      ? rolePermissions.manager.canExportData
      : false);
  const gpsEnabled = tenant?.featureFlags?.geofenceAttendance !== false;
  const qrMode = tenant?.qrMode ?? 'static';
  const clubHasGpsPin = typeof tenant?.lat === 'number' && typeof tenant?.lng === 'number';
  const geofenceRadiusM = clampGeofenceRadius(tenant?.geofenceRadiusMeters);
  const dailyLimit = tenant?.dailyCheckInLimit ?? 4;
  const autoCheckInEnabled = Boolean(tenant?.autoCheckInEnabled);
  const autoCheckOutEnabled = tenant?.autoCheckOutEnabled !== false;
  const autoCheckOutAfterMinutes = tenant?.autoCheckOutAfterMinutes ?? 120;

  const staleActiveSessions = useMemo(() => {
    const cutoffMs = autoCheckOutAfterMinutes * 60_000;
    const nowMs = Date.now();
    return attendance.filter((entry) => {
      if (entry.status !== 'checked_in' || entry.checkOutTime) return false;
      const dt = getAttendanceDate(entry);
      return dt ? nowMs - dt.getTime() >= cutoffMs : false;
    });
  }, [attendance, autoCheckOutAfterMinutes]);

  const handleAutoCloseStale = async () => {
    if (staleActiveSessions.length === 0) {
      toast.info('No stale active sessions found.');
      return;
    }
    setBusyId('auto-close');
    try {
      for (const s of staleActiveSessions) {
        await checkOutAttendance(s.id);
      }
      toast.success(`Auto-checked out ${staleActiveSessions.length} stale floor session(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to auto-close sessions.');
    } finally {
      setBusyId(null);
    }
  };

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
            (canViewPhones && (m.phone ?? '').toLowerCase().includes(needle)) ||
            (m.email ?? '').toLowerCase().includes(needle) ||
            m.id.toLowerCase().includes(needle),
        )
      : members;
    return list.slice(0, 8);
  }, [members, deskSearch, canViewPhones]);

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

  const handleFrontDeskGpsOverride = async (member: Member) => {
    setBusyId(member.id);
    try {
      await recordCheckIn(member, 'Manual');
      toast.success(`Logged front-desk check-in for ${member.name}.`);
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

  const handleQrPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = qrInput.trim();
    if (!raw) return;

    const parts = raw.startsWith('FIXIA-PASS:') ? raw.split(':') : [];
    if (tenant?.qrMode === 'dynamic_60s') {
      if (parts.length < 4 || !/^\d{10,13}$/.test(parts[3] ?? '')) {
        toast.error('Dynamic 60s QR Pass required. Ask the member to show their live app QR.');
        return;
      }
      const tokenTs = Number(parts[3]);
      const tokenMs = tokenTs < 1e12 ? tokenTs * 1000 : tokenTs;
      if (Math.abs(Date.now() - tokenMs) > 75_000) {
        toast.error('Dynamic QR Pass expired (>60s). Ask the member to refresh their QR.');
        return;
      }
    }
    const lookupToken = (parts.length >= 3 ? parts[2] : raw).trim().toLowerCase();
    const match = members.find(
      (m) =>
        m.id.toLowerCase() === lookupToken ||
        m.id.slice(-8).toLowerCase() === lookupToken ||
        m.id.slice(-6).toLowerCase() === lookupToken ||
        (m.phone ?? '').replace(/\s+/g, '').toLowerCase() === lookupToken.replace(/\s+/g, '') ||
        (m.email ?? '').toLowerCase() === lookupToken ||
        m.name.toLowerCase() === lookupToken,
    );

    if (!match) {
      toast.error('No member matched that QR code or Pass ID.');
      return;
    }

    const active = activeSessionByMemberId.get(match.id);
    setBusyId(match.id);
    try {
      if (active) {
        await checkOutAttendance(active.id);
        toast.success(`QR Pass Check-Out logged for ${match.name}.`);
      } else {
        await recordCheckIn(match, 'Manual');
        toast.success(`QR Pass verified & checked in ${match.name}.`);
      }
      setQrInput('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to verify QR Pass.');
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const csv = buildCsvDocument(
      ['Member', 'Date', 'Check-In Time', 'GPS Verification', 'Distance (m)', 'Status', 'Duration (min)'],
      filteredAttendance.map((a) => {
        const dt = getAttendanceDate(a);
        return [
          a.memberName,
          dt ? formatLocalDateIso(dt) : a.dateIso ?? '',
          dt ? dt.toLocaleTimeString('en-IN') : '',
          formatGpsVerificationBadge(a),
          typeof a.checkInDistanceM === 'number' ? Math.round(a.checkInDistanceM) : 0,
          a.status === 'checked_out' ? 'Checked Out' : 'Checked In',
          a.durationMinutes ?? '',
        ];
      }),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fixia-gps-attendance-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredAttendance.length} GPS attendance logs.`);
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
      header: 'GPS Geofence Proof',
      sortBy: (a) => a.checkInDistanceM ?? 0,
      render: (a) => (
        <StatusBadge
          label={formatGpsVerificationBadge(a)}
          tone={typeof a.checkInDistanceM === 'number' ? 'lime' : 'neutral'}
        />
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
        <PageHeader title="GPS Geofence Attendance" subtitle="Loading GPS check-in logs..." />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={gpsEnabled ? 'Optional GPS Geofence + Front-Desk Attendance' : 'Front-Desk & Digital Pass Attendance'}
        title="Attendance & Live Floor Pulse"
        subtitle={
          gpsEnabled
            ? `Members verify live GPS within ${geofenceRadiusM}m of your club pin (100m GPS accuracy limit) or check in cleanly at reception.`
            : 'GPS location verification is turned off — members check in via Digital Pass or reception desk with zero location tracking.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {autoCheckOutEnabled && staleActiveSessions.length > 0 && (
              <ActionButton
                variant="secondary"
                size="sm"
                icon={LogOut}
                disabled={busyId === 'auto-close'}
                onClick={() => void handleAutoCloseStale()}
              >
                Auto-Close Stale ({staleActiveSessions.length})
              </ActionButton>
            )}
            <Link
              to="/owner/settings"
              className="h-9 px-3.5 rounded-lg border border-black/10 dark:border-white/12 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#82CB15]/50 transition-colors"
            >
              <Settings className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              <span>
                {gpsEnabled ? `GPS (${geofenceRadiusM}m)` : 'GPS Off'}
                {autoCheckInEnabled ? ' · Auto In' : ''}
                {autoCheckOutEnabled ? ` · Auto Out ${autoCheckOutAfterMinutes}m` : ''}
              </span>
            </Link>
          </div>
        }
      />

      {/* Gym Pulse KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Today’s GPS Check-Ins"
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
              ? 'Paired GPS check-in/out active'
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
          hint="Based on GPS visits"
          icon={Clock}
        />
      </div>

      {/* GPS Geofence Zone Status + Reception Desk Override + Peak Hours Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
        <div className="xl:col-span-6">
          <SolidPanel className="p-4 sm:p-5 space-y-4 h-full">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Front-Desk Check-In &amp; Walk-In Desk
                </h3>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                  Search by name or mobile to log a manual floor session when a member prefers front-desk check-in.
                </p>
              </div>
              <StatusBadge
                label={gpsEnabled ? `${geofenceRadiusM}m GPS` : 'GPS Optional'}
                tone={gpsEnabled ? 'lime' : 'neutral'}
              />
            </div>

            <form
              onSubmit={(e) => void handleQrPassSubmit(e)}
              className="flex flex-col sm:flex-row gap-2 rounded-xl border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-2.5"
            >
              <div className="relative flex-1">
                <QrCode className="h-4 w-4 text-[#82CB15] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Scan QR or enter Member Pass ID..."
                  aria-label="Scan QR or enter Member Pass ID"
                  className="w-full h-9 rounded-lg bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 pl-9 pr-3 text-xs font-mono focus:outline-none focus:border-[#82CB15]"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusBadge
                  label={qrMode === 'dynamic_60s' ? '60s QR' : 'Static QR'}
                  tone="lime"
                />
                <ActionButton type="submit" variant="primary" size="sm" disabled={!qrInput.trim()}>
                  Verify QR
                </ActionButton>
              </div>
            </form>

            <SearchField
              value={deskSearch}
              onChange={setDeskSearch}
              placeholder="Type member name or phone number..."
              ariaLabel="Search member for front-desk check-in"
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
                          {canViewPhones ? m.phone || m.email || 'Member' : m.email || 'Phone masked'} · {m.planName || 'Plan'}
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
                          onClick={() => void handleFrontDeskGpsOverride(m)}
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
            subtitle="Hourly GPS visit volume across recorded gym sessions"
          >
            <AnimatedBarChart
              data={gymPulse.hourlyDistribution}
              emptyMessage="Log member GPS check-ins to visualize peak floor hours."
            />
          </ChartPanel>

          <GlassCard className="p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                  <Crosshair className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                    Active Club GPS Geofence Configuration
                  </p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5 truncate">
                    {clubHasGpsPin
                      ? tenant?.formattedAddress || tenant?.address || 'Club entrance coordinates pinned'
                      : 'No club GPS pin configured yet — pin your gym entrance in Settings.'}
                  </p>
                </div>
              </div>
              <StatusBadge
                label={!gpsEnabled ? 'GPS Off (Optional)' : clubHasGpsPin ? 'GPS Active' : 'Pin Needed'}
                tone={!gpsEnabled ? 'neutral' : clubHasGpsPin ? 'lime' : 'amber'}
              />
            </div>

            <div className="grid grid-cols-3 divide-x divide-black/8 dark:divide-white/10 border-y border-black/8 dark:border-white/10 py-2.5 text-xs">
              <div className="pr-3">
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Geofence Radius</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums">
                  {geofenceRadiusM}m (Exit {geofenceRadiusM + 25}m)
                </p>
              </div>
              <div className="px-3">
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Club Coordinates</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums truncate">
                  {clubHasGpsPin && typeof tenant?.lat === 'number' && typeof tenant?.lng === 'number'
                    ? `${tenant.lat.toFixed(4)}, ${tenant.lng.toFixed(4)}`
                    : 'Unpinned'}
                </p>
              </div>
              <div className="pl-3">
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Daily Cap</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums">{dailyLimit} visits / day</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#525E56] dark:text-[#9AA39C] inline-flex items-center gap-1.5">
                <Navigation className="h-3.5 w-3.5 text-[#82CB15]" />
                Haversine distance verification + 25m drift hysteresis active
              </span>
              <Link
                to="/owner/settings"
                className="font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline whitespace-nowrap inline-flex items-center gap-1"
              >
                <MapPin className="h-3.5 w-3.5" />
                Edit Pin →
              </Link>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Attendance Log Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">GPS Attendance Stream</h3>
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
          onExportCsv={canExportAttendance ? exportCsv : undefined}
          exportLabel="Export Attendance CSV"
          emptyState={
            <EmptyState
              icon={CalendarCheck2}
              title={
                dateFilter === 'today' ? 'No GPS check-ins recorded today yet' : 'No attendance history yet'
              }
              description="Members tap Verify GPS & Check In inside the Member App when they arrive within your club's geofence radius."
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
                    · {formatGpsVerificationBadge(a)}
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
