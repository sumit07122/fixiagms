import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Dumbbell,
  Loader2,
  MessageCircle,
  PackageCheck,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import type { Member } from '../../types/schema';
import { buildWorkoutWhatsAppSummary, getActiveWorkoutForMember } from '../../utils/aiCoach';
import { buildWhatsAppUrl } from '../../utils/billing';
import { computeMemberValidity, formatLocalDateIso } from '../../utils/gymOperations';
import { resolveRolePermissions } from '../../utils/tenant';
import type { TrainerOutletContext } from './TrainerLayout';
import {
  Badge,
  Dialog,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { MiniSparkline } from '../../components/ui/AnimatedCharts';
import { useToast } from '../../components/ui/ToastProvider';

export function ClientsPage() {
  const navigate = useNavigate();
  const { tenant } = useAuth();
  const { pushToast } = useToast();
  const {
    members,
    workouts,
    workoutLogs,
    bodyMetrics,
    ptPacks,
    loading,
    rolePermissions: contextPermissions,
    logBodyMetric,
    createPtPack,
    deductPtPackSession,
  } = useOutletContext<TrainerOutletContext>();

  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canViewPhones = rolePermissions.trainer.canViewMemberPhones && !tenant?.hideTrainerPhone;
  const canAssignWorkouts = rolePermissions.trainer.canAssignWorkouts;
  const canLogBodyMetrics = rolePermissions.trainer.canLogBodyMetrics;
  const canManagePtPacks = rolePermissions.trainer.canBookPtSessions;

  const [searchQuery, setSearchQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'at_risk' | 'low_pt' | 'no_plan'>('all');
  const todayIso = formatLocalDateIso();

  // Body Metrics & 1RM Modal State
  const [metricsMember, setMetricsMember] = useState<Member | null>(null);
  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [squat1RmKg, setSquat1RmKg] = useState('');
  const [bench1RmKg, setBench1RmKg] = useState('');
  const [deadlift1RmKg, setDeadlift1RmKg] = useState('');
  const [metricNotes, setMetricNotes] = useState('');
  const [savingMetric, setSavingMetric] = useState(false);

  // PT Pack Modal State
  const [packMember, setPackMember] = useState<Member | null>(null);
  const [packName, setPackName] = useState('12-Session PT Pack');
  const [totalSessions, setTotalSessions] = useState(12);
  const [priceInr, setPriceInr] = useState(9600);
  const [savingPack, setSavingPack] = useState(false);

  const atRiskQueue = useMemo(() => {
    const items: Array<{
      member: Member;
      reason: string;
      severity: 'warning' | 'danger';
      nudgeText: string;
    }> = [];
    for (const m of members) {
      const validity = computeMemberValidity(m.expiryDate, m.status);
      const lowPack = ptPacks.find(
        (p) => p.memberId === m.id && p.status === 'active' && p.remainingSessions > 0 && p.remainingSessions <= 2,
      );
      const hasPlan = Boolean(getActiveWorkoutForMember(workouts, m.id));
      if (validity.isExpired || validity.isExpiringSoon) {
        items.push({
          member: m,
          reason: validity.isExpired
            ? 'Membership expired'
            : `Membership expires in ${Math.max(0, validity.daysRemaining)}d`,
          severity: validity.isExpired ? 'danger' : 'warning',
          nudgeText: `Hi ${m.name}, quick coach check-in from ${tenant?.name || 'the gym'}! Your membership is ${validity.isExpired ? 'expired' : 'expiring soon'} — let's keep your training streak going this week!`,
        });
      } else if (lowPack) {
        items.push({
          member: m,
          reason: `Only ${lowPack.remainingSessions} PT session${lowPack.remainingSessions === 1 ? '' : 's'} left`,
          severity: 'warning',
          nudgeText: `Hi ${m.name}, you have ${lowPack.remainingSessions} PT session(s) left in your ${lowPack.packName}. Let's schedule your next session and plan your renewal pack!`,
        });
      } else if (!hasPlan) {
        items.push({
          member: m,
          reason: 'No active workout & meal plan assigned',
          severity: 'warning',
          nudgeText: `Hi ${m.name}, let's build your personalized workout & Indian nutrition plan at ${tenant?.name || 'the club'} today!`,
        });
      }
    }
    return items;
  }, [members, ptPacks, workouts, tenant?.name]);

  const atRiskIds = useMemo(() => new Set(atRiskQueue.map((i) => i.member.id)), [atRiskQueue]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => a.name.localeCompare(b.name));
    return sorted.filter((m) => {
      if (rosterFilter === 'at_risk' && !atRiskIds.has(m.id)) return false;
      if (
        rosterFilter === 'low_pt' &&
        !ptPacks.some(
          (p) => p.memberId === m.id && p.status === 'active' && p.remainingSessions <= 2,
        )
      ) {
        return false;
      }
      if (rosterFilter === 'no_plan' && Boolean(getActiveWorkoutForMember(workouts, m.id))) {
        return false;
      }
      if (!q) return true;
      const hay = `${m.name} ${m.email} ${m.phone ?? ''} ${m.planName ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [members, searchQuery, rosterFilter, atRiskIds, ptPacks, workouts]);

  const activeAssignedCount = useMemo(
    () => members.filter((m) => Boolean(getActiveWorkoutForMember(workouts, m.id))).length,
    [members, workouts],
  );

  const activePtPacksCount = useMemo(
    () => ptPacks.filter((p) => p.status === 'active' && p.remainingSessions > 0).length,
    [ptPacks],
  );

  const openMetricsModal = (member: Member) => {
    setMetricsMember(member);
    setWeightKg('');
    setBodyFatPct('');
    setWaistCm('');
    setSquat1RmKg('');
    setBench1RmKg('');
    setDeadlift1RmKg('');
    setMetricNotes('');
  };

  const handleSaveMetrics = async (e: FormEvent) => {
    e.preventDefault();
    if (!metricsMember) return;
    setSavingMetric(true);
    try {
      await logBodyMetric({
        memberId: metricsMember.id,
        memberName: metricsMember.name,
        weightKg: weightKg ? Number(weightKg) : null,
        bodyFatPct: bodyFatPct ? Number(bodyFatPct) : null,
        waistCm: waistCm ? Number(waistCm) : null,
        squat1RmKg: squat1RmKg ? Number(squat1RmKg) : null,
        bench1RmKg: bench1RmKg ? Number(bench1RmKg) : null,
        deadlift1RmKg: deadlift1RmKg ? Number(deadlift1RmKg) : null,
        notes: metricNotes.trim() || undefined,
      });
      setWeightKg('');
      setBodyFatPct('');
      setWaistCm('');
      setSquat1RmKg('');
      setBench1RmKg('');
      setDeadlift1RmKg('');
      setMetricNotes('');
      pushToast({
        tone: 'success',
        title: 'Client metrics logged',
        detail: `Saved check-in stats for ${metricsMember.name}.`,
      });
    } finally {
      setSavingMetric(false);
    }
  };

  const handleSavePack = async (e: FormEvent) => {
    e.preventDefault();
    if (!packMember) return;
    setSavingPack(true);
    try {
      await createPtPack({
        memberId: packMember.id,
        memberName: packMember.name,
        packName,
        totalSessions,
        priceInr,
      });
      pushToast({
        tone: 'success',
        title: 'PT pack assigned',
        detail: `${totalSessions} sessions added for ${packMember.name}.`,
      });
    } finally {
      setSavingPack(false);
    }
  };

  const selectedMemberMetrics = useMemo(() => {
    if (!metricsMember) return [];
    return bodyMetrics
      .filter((bm) => bm.memberId === metricsMember.id)
      .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
  }, [bodyMetrics, metricsMember]);

  const weightSparkline = useMemo(
    () =>
      [...selectedMemberMetrics]
        .reverse()
        .map((m) => m.weightKg)
        .filter((v): v is number => typeof v === 'number' && v > 0),
    [selectedMemberMetrics],
  );

  const selectedMemberPacks = useMemo(() => {
    if (!packMember) return [];
    return ptPacks.filter((p) => p.memberId === packMember.id);
  }, [ptPacks, packMember]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Coaching Roster"
        title="Clients"
        description="Track client AI workouts, body composition & 1RM PRs, and PT session pack credits."
        actions={
          <Link
            to="/trainer/ai-coach"
            className="h-9 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shadow-[#82CB15]/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Builder
          </Link>
        }
      />

      {/* Trainer KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard label="Total Clients" value={members.length} icon={Users} />
        <MetricCard
          label="Active AI Plans"
          value={activeAssignedCount}
          icon={Bot}
          accent="lime"
        />
        <MetricCard label="Active PT Packs" value={activePtPacksCount} icon={PackageCheck} />
        <MetricCard label="Metric Logs" value={bodyMetrics.length} icon={Activity} />
      </div>

      {/* Coach At-Risk Action Queue */}
      {atRiskQueue.length > 0 && (
        <SolidPanel padding="md" className="space-y-3 border-amber-500/25">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              <h2 className="text-xs font-bold uppercase tracking-wider">
                Coach Action Queue ({atRiskQueue.length})
              </h2>
            </div>
            <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              Expiring passes, low PT credits &amp; unassigned plans
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {atRiskQueue.slice(0, 4).map(({ member, reason, severity, nudgeText }) => {
              const nudgeUrl = canViewPhones
                ? buildWhatsAppUrl(member.phone, nudgeText)
                : null;
              return (
                <div
                  key={member.id}
                  className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{member.name}</p>
                    <p
                      className={[
                        'text-[11px] truncate',
                        severity === 'danger'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-300',
                      ].join(' ')}
                    >
                      {reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      to={`/trainer/ai-coach?memberId=${encodeURIComponent(member.id)}`}
                      className="h-8 px-2.5 rounded-lg bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] text-[11px] font-bold inline-flex items-center"
                    >
                      Plan
                    </Link>
                    {nudgeUrl && (
                      <a
                        href={nudgeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        Nudge
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SolidPanel>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search client by name, phone, or plan..."
            aria-label="Search clients"
            className="w-full h-11 pl-10 pr-3.5 rounded-xl solid-surface text-sm placeholder:text-[#525E56] dark:placeholder:text-[#9AA39C] focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: `All (${members.length})` },
              { id: 'at_risk', label: `Needs Attention (${atRiskQueue.length})` },
              { id: 'low_pt', label: 'Low PT' },
              { id: 'no_plan', label: 'No Plan' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRosterFilter(f.id)}
              className={[
                'h-11 px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors',
                rosterFilter === f.id
                  ? 'bg-[#82CB15] text-[#0A0C10]'
                  : 'solid-surface text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
              ].join(' ')}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : filteredMembers.length === 0 ? (
        <EmptyStateCard
          icon={Users}
          title={members.length === 0 ? 'No gym members added yet' : 'No matching clients'}
          description={
            members.length === 0
              ? 'Once the gym owner adds members or members join using the gym code, you can build AI training & diet plans for them here.'
              : 'Try adjusting your search query to find the member.'
          }
          actionLabel={members.length === 0 ? 'Open AI Coach' : 'Clear Search'}
          onAction={() => {
            if (members.length === 0) {
              navigate('/trainer/ai-coach');
            } else {
              setSearchQuery('');
            }
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredMembers.map((member) => {
            const activePlan = getActiveWorkoutForMember(workouts, member.id);
            const validity = computeMemberValidity(member.expiryDate, member.status);
            const completedKeys = activePlan
              ? (
                  workoutLogs.find(
                    (l) =>
                      l.memberId === member.id &&
                      l.workoutId === activePlan.id &&
                      l.dateIso === todayIso,
                  )?.completedExerciseKeys ?? []
                )
              : [];
            const totalExercises = activePlan
              ? activePlan.workoutDays.reduce((sum, day) => sum + day.exercises.length, 0)
              : 0;
            const memberMetrics = bodyMetrics
              .filter((bm) => bm.memberId === member.id)
              .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
            const latestMetric = memberMetrics[0];
            const activePack = ptPacks.find(
              (p) => p.memberId === member.id && p.status === 'active' && p.remainingSessions > 0,
            );
            const waUrl = activePlan
              ? buildWhatsAppUrl(
                  member.phone,
                  buildWorkoutWhatsAppSummary(
                    activePlan,
                    member.name,
                    tenant?.name || 'Fixia GMS',
                  ),
                )
              : null;

            return (
              <SolidPanel
                key={member.id}
                padding="md"
                className="space-y-3.5 flex flex-col justify-between"
              >
                <div data-testid={`trainer-client-${member.id}`} className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold truncate">{member.name}</h3>
                        <Badge
                          tone={
                            validity.isExpired
                              ? 'danger'
                              : validity.isExpiringSoon
                                ? 'warning'
                                : 'lime'
                          }
                        >
                          {validity.isExpired
                            ? 'Expired'
                            : validity.isExpiringSoon
                              ? 'Expiring'
                              : 'Active'}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5 truncate">
                        {member.planName || 'Gym Member'}
                        {canViewPhones && member.phone ? ` · ${member.phone}` : ''}
                      </p>
                    </div>

                    {activePlan ? (
                      <CheckCircle2
                        className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] shrink-0 mt-0.5"
                        aria-label="Active AI plan assigned"
                      />
                    ) : (
                      <Dumbbell
                        className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] shrink-0 mt-0.5"
                        aria-label="No AI plan assigned"
                      />
                    )}
                  </div>

                  {/* Metrics + PT Pack Progress */}
                  {(latestMetric || activePack) && (
                    <div className="space-y-2">
                      {latestMetric && (
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                          {latestMetric.weightKg && (
                            <span className="px-2 py-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06]">
                              {latestMetric.weightKg} kg
                            </span>
                          )}
                          {latestMetric.bodyFatPct && (
                            <span className="px-2 py-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06]">
                              {latestMetric.bodyFatPct}% BF
                            </span>
                          )}
                          {latestMetric.squat1RmKg && (
                            <span className="px-2 py-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06]">
                              SQ {latestMetric.squat1RmKg}kg
                            </span>
                          )}
                        </div>
                      )}
                      {activePack && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="text-[#4D7C0F] dark:text-[#82CB15] font-semibold">
                              {activePack.packName}
                            </span>
                            <span className="font-bold">
                              {activePack.remainingSessions}/{activePack.totalSessions} left
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#82CB15] transition-all"
                              style={{
                                width: `${Math.round(
                                  (activePack.remainingSessions / Math.max(1, activePack.totalSessions)) *
                                    100,
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Active Plan Status Strip */}
                  <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/6 dark:border-white/8 px-3 py-2.5">
                    {activePlan ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold truncate">{activePlan.planTitle}</p>
                          {totalExercises > 0 && (
                            <span className="text-[11px] font-mono tabular-nums font-bold text-[#4D7C0F] dark:text-[#82CB15] shrink-0">
                              Today {completedKeys.length}/{totalExercises}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                          <span className="whitespace-nowrap">
                            {activePlan.dailyCalories} kcal · {activePlan.workoutDays.length}-Day
                          </span>
                          <span className="whitespace-nowrap">
                            P {activePlan.macros.proteinG}g / C {activePlan.macros.carbsG}g / F{' '}
                            {activePlan.macros.fatsG}g
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                        No active workout &amp; diet plan assigned yet.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {(canLogBodyMetrics || canManagePtPacks) && (
                    <div className="grid grid-cols-2 gap-2">
                      {canLogBodyMetrics && (
                        <button
                          type="button"
                          onClick={() => openMetricsModal(member)}
                          className="h-9 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/6 cursor-pointer"
                        >
                          <Activity className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                          <span>Metrics &amp; 1RM</span>
                        </button>
                      )}
                      {canManagePtPacks && (
                        <button
                          type="button"
                          onClick={() => setPackMember(member)}
                          className="h-9 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/6 cursor-pointer"
                        >
                          <PackageCheck className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                          <span>PT Pack</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {canAssignWorkouts && (
                      <Link
                        to={`/trainer/ai-coach?memberId=${encodeURIComponent(member.id)}`}
                        className={[
                          'flex-1 h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 px-3 transition-colors',
                          activePlan
                            ? 'border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.07] dark:hover:bg-white/10'
                            : 'bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25',
                        ].join(' ')}
                      >
                        {activePlan ? (
                          <>
                            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Update Plan</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Create Plan</span>
                          </>
                        )}
                      </Link>
                    )}

                    {waUrl && canViewPhones && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Send ${member.name}'s plan via WhatsApp`}
                        className="h-10 px-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              </SolidPanel>
            );
          })}
        </div>
      )}

      {/* Body Composition & 1RM Dialog */}
      <Dialog
        open={Boolean(metricsMember)}
        onClose={() => setMetricsMember(null)}
        title="Body Metrics & 1RM PRs"
        subtitle={metricsMember?.name}
      >
        <div className="space-y-4">
          {weightSparkline.length >= 2 && (
            <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.05] p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  Weight Trend
                </p>
                <p className="text-sm font-mono font-bold mt-0.5">
                  {weightSparkline[0]}kg → {weightSparkline[weightSparkline.length - 1]}kg
                </p>
              </div>
              <MiniSparkline values={weightSparkline} width={112} height={32} />
            </div>
          )}

          <form onSubmit={(e) => void handleSaveMetrics(e)} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Weight (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="75.5"
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Body Fat %</label>
                <input
                  type="number"
                  step="0.1"
                  value={bodyFatPct}
                  onChange={(e) => setBodyFatPct(e.target.value)}
                  placeholder="17.5"
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Waist (cm)</label>
                <input
                  type="number"
                  step="0.5"
                  value={waistCm}
                  onChange={(e) => setWaistCm(e.target.value)}
                  placeholder="82"
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Squat 1RM</label>
                <input
                  type="number"
                  step="0.5"
                  value={squat1RmKg}
                  onChange={(e) => setSquat1RmKg(e.target.value)}
                  placeholder="120"
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Bench 1RM</label>
                <input
                  type="number"
                  step="0.5"
                  value={bench1RmKg}
                  onChange={(e) => setBench1RmKg(e.target.value)}
                  placeholder="85"
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Deadlift 1RM</label>
                <input
                  type="number"
                  step="0.5"
                  value={deadlift1RmKg}
                  onChange={(e) => setDeadlift1RmKg(e.target.value)}
                  placeholder="150"
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
            </div>
            <input
              type="text"
              value={metricNotes}
              onChange={(e) => setMetricNotes(e.target.value)}
              placeholder="Coach assessment note..."
              className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
            />
            <button
              type="submit"
              disabled={savingMetric}
              className="w-full h-10 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {savingMetric ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save Check-In Metrics'}
            </button>
          </form>

          {selectedMemberMetrics.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-black/8 dark:border-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                Logged History
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {selectedMemberMetrics.map((bm) => (
                  <div
                    key={bm.id}
                    className="rounded-xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#151A18] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-mono font-semibold">
                      <span>{bm.recordedAt}</span>
                      <span>
                        {bm.weightKg ? `${bm.weightKg}kg` : ''}{' '}
                        {bm.bodyFatPct ? `(${bm.bodyFatPct}% BF)` : ''}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                      SQ {bm.squat1RmKg ?? '—'} · BP {bm.bench1RmKg ?? '—'} · DL{' '}
                      {bm.deadlift1RmKg ?? '—'} kg
                    </p>
                    {bm.notes && <p className="text-[#525E56] dark:text-[#9AA39C]">{bm.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Dialog>

      {/* PT Session Pack Credits Dialog */}
      <Dialog
        open={Boolean(packMember)}
        onClose={() => setPackMember(null)}
        title="PT Session Packs"
        subtitle={packMember?.name}
      >
        <div className="space-y-4">
          {selectedMemberPacks.length > 0 && (
            <div className="space-y-2">
              {selectedMemberPacks.map((pack) => (
                <div
                  key={pack.id}
                  className="rounded-xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#151A18] p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold">{pack.packName}</p>
                    <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                      {pack.remainingSessions} / {pack.totalSessions} left · ₹
                      {pack.priceInr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  {pack.status === 'active' && pack.remainingSessions > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        void deductPtPackSession(pack.id);
                        pushToast({
                          tone: 'success',
                          title: 'Session credit deducted',
                          detail: `${pack.remainingSessions - 1} sessions remaining.`,
                        });
                      }}
                      className="h-8 px-3 rounded-lg bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer"
                    >
                      -1 Session
                    </button>
                  ) : (
                    <Badge tone="neutral">{pack.status}</Badge>
                  )}
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => void handleSavePack(e)}
            className="space-y-3 pt-3 border-t border-black/8 dark:border-white/10"
          >
            <p className="text-xs font-bold">Assign New PT Pack</p>
            <input
              type="text"
              required
              value={packName}
              onChange={(e) => setPackName(e.target.value)}
              placeholder="12-Session Hypertrophy Pack"
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Sessions</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={totalSessions}
                  onChange={(e) => setTotalSessions(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={priceInr}
                  onChange={(e) => setPriceInr(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingPack}
              className="w-full h-10 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-white dark:text-[#0A0C10] text-xs font-bold cursor-pointer"
            >
              {savingPack ? 'Assigning...' : 'Create PT Pack'}
            </button>
          </form>
        </div>
      </Dialog>
    </div>
  );
}
