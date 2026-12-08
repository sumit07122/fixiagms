import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  LogOut,
  Plus,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { GeneratedWorkoutPlan, GymClass } from '../../types/schema';
import { formatLocalDateIso } from '../../utils/gymOperations';
import { calculatePtSplitAmounts, formatCurrency, resolveRolePermissions } from '../../utils/tenant';
import type { TrainerOutletContext } from './TrainerLayout';
import {
  Badge,
  Dialog,
  GlassCard,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

export function TrainerSessionsPage() {
  const { profile, tenant } = useAuth();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    members,
    workouts,
    ptSessions,
    gymClasses,
    classBookings,
    workoutTemplates,
    rolePermissions: contextPermissions,
    createPtSession,
    updatePtSessionStatus,
    saveWorkoutTemplate,
    assignWorkoutPlan,
    recordClassCheckIn,
  } = useOutletContext<TrainerOutletContext>();

  const currency = tenant?.currency ?? 'INR';
  const todayIso = formatLocalDateIso();
  const defaultSplitPct = tenant?.defaultPtSplitPct ?? 60;
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canSchedulePt = rolePermissions.trainer.canBookPtSessions;
  const canViewPayouts = rolePermissions.trainer.canViewOwnPayouts;

  const [sectionTab, setSectionTab] = useState<'pt' | 'classes' | 'templates'>('pt');
  const [modalOpen, setModalOpen] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [sessionDate, setSessionDate] = useState(todayIso);
  const [startTime, setStartTime] = useState('18:00');
  const [durationMin, setDurationMin] = useState(60);
  const [focus, setFocus] = useState('Strength & Conditioning');
  const [sessionFee, setSessionFee] = useState('1000');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Class Roster Modal State
  const [rosterClass, setRosterClass] = useState<GymClass | null>(null);
  const [checkedInMemberIds, setCheckedInMemberIds] = useState<Record<string, boolean>>({});

  // Workout Template Save / Assign State
  const [templateTitle, setTemplateTitle] = useState('');
  const [templateTargetMemberId, setTemplateTargetMemberId] = useState('');

  useEffect(() => {
    if (searchParams.get('action') === 'schedule') {
      if (!memberId && members.length > 0) setMemberId(members[0]!.id);
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, memberId, members]);

  const todaysSessions = useMemo(
    () => ptSessions.filter((s) => s.sessionDate === todayIso && s.status !== 'cancelled'),
    [ptSessions, todayIso],
  );

  const completedMonthlyEarnings = useMemo(() => {
    const monthPrefix = todayIso.slice(0, 7);
    let trainerTotal = 0;
    let scheduledTotal = 0;
    let completedCount = 0;
    let scheduledCount = 0;
    for (const s of ptSessions) {
      if (!(s.sessionDate || '').startsWith(monthPrefix)) continue;
      const split = calculatePtSplitAmounts(s.sessionFee ?? 0, s.trainerSplitPct ?? defaultSplitPct);
      if (s.status === 'completed') {
        trainerTotal += split.trainerShare;
        completedCount += 1;
      } else if (s.status === 'scheduled') {
        scheduledTotal += split.trainerShare;
        scheduledCount += 1;
      }
    }
    return {
      trainerTotal,
      scheduledTotal,
      projectedTotal: trainerTotal + scheduledTotal,
      completedCount,
      scheduledCount,
    };
  }, [ptSessions, todayIso, defaultSplitPct]);

  const sortedSessions = useMemo(
    () =>
      [...ptSessions].sort((a, b) =>
        `${b.sessionDate} ${b.startTime}`.localeCompare(`${a.sessionDate} ${a.startTime}`),
      ),
    [ptSessions],
  );

  const openModal = () => {
    if (!memberId && members.length > 0) {
      setMemberId(members[0]!.id);
    }
    setError(null);
    setModalOpen(true);
  };

  const handleSchedule = async (e: FormEvent) => {
    e.preventDefault();
    const targetMember = members.find((m) => m.id === memberId);
    if (!targetMember) {
      setError('Please select a gym member first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createPtSession({
        memberId: targetMember.id,
        memberName: targetMember.name,
        sessionDate,
        startTime,
        durationMin,
        focus,
        sessionFee: Number(sessionFee) || 0,
        trainerSplitPct: defaultSplitPct,
      });
      setModalOpen(false);
      pushToast({
        tone: 'success',
        title: 'PT session scheduled',
        detail: `${targetMember.name} · ${sessionDate} at ${startTime}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule session.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (sessionId: string, status: 'completed' | 'cancelled') => {
    setActionError(null);
    try {
      await updatePtSessionStatus(sessionId, status);
      pushToast({
        tone: status === 'completed' ? 'success' : 'info',
        title: status === 'completed' ? 'PT session completed' : 'PT session cancelled',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update PT session.');
    }
  };

  const handleCreateTemplateFromActive = async (e: FormEvent) => {
    e.preventDefault();
    const sourcePlan = workouts[0];
    if (!sourcePlan || !templateTitle.trim()) return;
    try {
      await saveWorkoutTemplate({
        title: templateTitle.trim(),
        goal: sourcePlan.goal || 'Body Recomp',
        daysPerWeek: sourcePlan.workoutDays.length,
        summary: `${sourcePlan.dailyCalories} kcal · ${sourcePlan.macros.proteinG}g protein`,
        planPayload: {
          planTitle: templateTitle.trim(),
          dailyCalories: sourcePlan.dailyCalories,
          macros: sourcePlan.macros,
          workoutDays: sourcePlan.workoutDays,
          dietMeals: sourcePlan.dietMeals,
          coachTips: sourcePlan.coachTips,
        },
      });
      setTemplateTitle('');
      pushToast({ tone: 'success', title: 'Reusable workout template saved' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save workout template.');
    }
  };

  const handleAssignTemplate = async (planJson: string) => {
    const target = members.find((m) => m.id === (templateTargetMemberId || members[0]?.id));
    if (!target) return;
    try {
      const parsed = JSON.parse(planJson) as GeneratedWorkoutPlan;
      await assignWorkoutPlan({
        member: target,
        plan: parsed,
        meta: {
          goal: 'Body Recomp',
          experienceLevel: 'Intermediate',
          daysPerWeek: parsed.workoutDays.length || 4,
          dietPreference: 'Indian Non-Vegetarian',
        },
      });
      pushToast({
        tone: 'success',
        title: 'Template assigned',
        detail: `Assigned "${parsed.planTitle}" to ${target.name}.`,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to assign template.');
    }
  };

  const rosterBookings = useMemo(() => {
    if (!rosterClass) return [];
    return classBookings.filter(
      (b) => b.classId === rosterClass.id && b.status !== 'cancelled',
    );
  }, [classBookings, rosterClass]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tenant?.name || 'Personal Training'}
        title={`Welcome, ${profile?.name?.split(' ')[0] || 'Coach'}`}
        description="Manage 1-on-1 PT schedules, commission payouts, group class rosters, and reusable splits."
        actions={
          canSchedulePt ? (
            <button
              type="button"
              onClick={openModal}
              className="h-9 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm shadow-[#82CB15]/25 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Schedule PT
            </button>
          ) : undefined
        }
      />

      {/* Liquid Glass Hero Earnings & Session Summary */}
      <GlassCard strong glow padding="lg" className="space-y-4">
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              Today&apos;s PT
            </p>
            <p className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
              {todaysSessions.length}
            </p>
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              {completedMonthlyEarnings.completedCount} done this mo
            </p>
          </div>
          <div className="border-l border-black/10 dark:border-white/10 pl-3 sm:pl-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] flex items-center gap-1">
              <IndianRupee className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              {canViewPayouts ? `Earned (${defaultSplitPct}%)` : 'PT Payouts'}
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums">
              {canViewPayouts
                ? formatCurrency(completedMonthlyEarnings.trainerTotal, currency)
                : 'Hidden'}
            </p>
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              {canViewPayouts ? 'Completed sessions' : 'Managed by gym owner'}
            </p>
          </div>
          <div className="border-l border-black/10 dark:border-white/10 pl-3 sm:pl-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
              {canViewPayouts ? 'Projected Mo' : 'Monthly Sessions'}
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-[#20D477]">
              {canViewPayouts
                ? formatCurrency(completedMonthlyEarnings.projectedTotal, currency)
                : `${completedMonthlyEarnings.completedCount + completedMonthlyEarnings.scheduledCount}`}
            </p>
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              +{completedMonthlyEarnings.scheduledCount} booked
            </p>
          </div>
        </div>

        <Link
          to="/trainer/ai-coach"
          className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-sm shadow-[#82CB15]/25"
        >
          <Bot className="h-4 w-4" aria-hidden="true" />
          <span>Open AI Workout &amp; Diet Builder</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </GlassCard>

      {/* Glass Segmented Section Switcher */}
      <div
        role="tablist"
        aria-label="Trainer session sections"
        className="grid grid-cols-3 gap-1 glass-chrome rounded-2xl p-1"
      >
        {(
          [
            { id: 'pt', label: `PT Log (${ptSessions.length})` },
            { id: 'classes', label: `Rosters (${gymClasses.length})` },
            { id: 'templates', label: `Templates (${workoutTemplates.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={sectionTab === tab.id}
            onClick={() => setSectionTab(tab.id)}
            className={[
              'h-9 rounded-xl text-xs font-bold cursor-pointer transition-all',
              sectionTab === tab.id
                ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
                : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
            ].join(' ')}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {actionError}
        </div>
      )}

      {sectionTab === 'pt' && (
        <div className="space-y-3">
          {sortedSessions.length === 0 ? (
            <SolidPanel padding="lg" className="text-center space-y-2">
              <Calendar className="h-7 w-7 mx-auto text-[#82CB15]" />
              <p className="text-sm font-bold">No PT sessions scheduled yet</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Tap &ldquo;Schedule PT&rdquo; above to log a personal training session with automatic commission tracking.
              </p>
            </SolidPanel>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sortedSessions.map((session) => {
                const split = calculatePtSplitAmounts(
                  session.sessionFee ?? 0,
                  session.trainerSplitPct ?? defaultSplitPct,
                );

                return (
                  <SolidPanel key={session.id} padding="md" className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm">{session.memberName}</p>
                        <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">{session.focus}</p>
                      </div>
                      <Badge
                        tone={
                          session.status === 'completed'
                            ? 'lime'
                            : session.status === 'cancelled'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {session.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">
                      <span>
                        {session.sessionDate} · {session.startTime} ({session.durationMin}m)
                      </span>
                      <span>
                        Fee {formatCurrency(session.sessionFee ?? 0, currency)} · Coach{' '}
                        <strong className="text-[#0A0C10] dark:text-[#F5F7F5]">
                          {formatCurrency(split.trainerShare, currency)}
                        </strong>
                      </span>
                    </div>

                    {session.status === 'scheduled' && (
                      <div className="flex items-center gap-2 pt-2 border-t border-black/8 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => void handleStatusUpdate(session.id, 'completed')}
                          className="flex-1 h-9 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStatusUpdate(session.id, 'cancelled')}
                          className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/12 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    )}
                  </SolidPanel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'classes' && (
        <div className="space-y-3">
          {gymClasses.length === 0 ? (
            <SolidPanel padding="lg" className="text-center text-xs text-[#525E56] dark:text-[#9AA39C]">
              No group classes scheduled by the club yet.
            </SolidPanel>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {gymClasses.map((cls) => (
                <SolidPanel key={cls.id} padding="md" className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{cls.title}</p>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] font-mono">
                      {cls.dateIso} · {cls.startTime} · {cls.bookedCount}/{cls.capacity} booked
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRosterClass(cls)}
                    className="h-9 px-3 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Check-Off
                  </button>
                </SolidPanel>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'templates' && (
        <div className="space-y-4">
          {workouts.length > 0 && (
            <SolidPanel padding="md">
              <form onSubmit={(e) => void handleCreateTemplateFromActive(e)} className="space-y-2.5">
                <label className="text-xs font-bold flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                  Save Latest Plan as Reusable Template
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={templateTitle}
                    onChange={(e) => setTemplateTitle(e.target.value)}
                    placeholder="e.g. 4-Day Fat Loss Split"
                    className="flex-1 h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            </SolidPanel>
          )}

          {members.length > 0 && workoutTemplates.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#525E56] dark:text-[#9AA39C]">
                Target Member for Quick-Assign
              </label>
              <select
                value={templateTargetMemberId || members[0]!.id}
                onChange={(e) => setTemplateTargetMemberId(e.target.value)}
                className="w-full h-10 rounded-xl solid-surface px-3 text-xs font-medium"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {workoutTemplates.map((tpl) => (
              <SolidPanel key={tpl.id} padding="md" className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{tpl.title}</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
                    {tpl.goal} · {tpl.daysPerWeek}-Day · {tpl.summary}
                  </p>
                </div>
                {members.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleAssignTemplate(tpl.planPayloadJson)}
                    className="h-9 px-3.5 rounded-xl border border-[#82CB15]/60 text-[#4D7C0F] dark:text-[#82CB15] text-xs font-bold cursor-pointer shrink-0 hover:bg-[#82CB15]/10"
                  >
                    Assign
                  </button>
                )}
              </SolidPanel>
            ))}
          </div>
        </div>
      )}

      {/* Group Class Roster Dialog */}
      <Dialog
        open={Boolean(rosterClass)}
        onClose={() => setRosterClass(null)}
        title={rosterClass?.title || 'Class Roster'}
        subtitle={rosterClass ? `${rosterClass.dateIso} · ${rosterClass.startTime}` : undefined}
      >
        {rosterBookings.length === 0 ? (
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C] py-6 text-center">
            No members booked yet.
          </p>
        ) : (
          <div className="divide-y divide-black/8 dark:divide-white/10">
            {rosterBookings.map((booking) => {
              const isAttended =
                booking.status === 'attended' || checkedInMemberIds[booking.memberId];
              return (
                <div
                  key={booking.id}
                  className="py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-bold">{booking.memberName}</span>
                  {isAttended ? (
                    <Badge tone="lime">Checked In</Badge>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await recordClassCheckIn({
                            memberId: booking.memberId,
                            memberName: booking.memberName,
                          });
                          setCheckedInMemberIds((prev) => ({
                            ...prev,
                            [booking.memberId]: true,
                          }));
                          pushToast({
                            tone: 'success',
                            title: `${booking.memberName} checked in`,
                          });
                        } catch (err) {
                          setActionError(
                            err instanceof Error ? err.message : 'Unable to check in member.',
                          );
                        }
                      }}
                      className="h-8 px-3 rounded-lg bg-[#82CB15] text-[#0A0C10] font-bold cursor-pointer"
                    >
                      Check In
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Dialog>

      {/* Schedule PT Dialog */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule PT Session"
        subtitle={`Automatic ${defaultSplitPct}% coach commission split`}
      >
        <div className="space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleSchedule(e)} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Member</label>
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Date</label>
                <input
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Start Time</label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Fee ({currency})</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={sessionFee}
                  onChange={(e) => setSessionFee(e.target.value)}
                  className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Duration (min)</label>
                <input
                  type="number"
                  min={15}
                  max={180}
                  required
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Session Focus</label>
              <input
                type="text"
                required
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="Upper Body Strength & Core"
                className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm PT Session'}
            </button>
          </form>
        </div>
      </Dialog>
    </div>
  );
}

export function TrainerProfilePage() {
  const { profile, tenant, tenantId, switchGymWorkspace, joinExistingGym, logout } = useAuth();
  const { pushToast } = useToast();

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [switchingGymId, setSwitchingGymId] = useState<string | null>(null);
  const [joiningBusy, setJoiningBusy] = useState(false);

  const joinedClubs = useMemo(() => {
    const list = profile?.joinedTenants ?? [];
    if (list.length > 0) return list;
    if (tenantId) {
      return [
        {
          tenantId,
          gymName: tenant?.name || tenantId,
          gymSlug: tenant?.slug || tenantId,
          role: profile?.role || ('trainer' as const),
          memberId: null,
        },
      ];
    }
    return [];
  }, [profile?.joinedTenants, profile?.role, tenantId, tenant?.name, tenant?.slug]);

  const handleSwitchClub = async (targetTenantId: string, gymLabel: string) => {
    if (targetTenantId === tenantId) return;
    setSwitchingGymId(targetTenantId);
    try {
      await switchGymWorkspace(targetTenantId);
      pushToast({
        tone: 'success',
        title: `Switched to ${gymLabel}`,
        detail: 'Your PT sessions, class roster, and member assignments now reflect this club.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to switch club.',
      });
    } finally {
      setSwitchingGymId(null);
    }
  };

  const handleJoinAnotherGym = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setJoiningBusy(true);
    try {
      const joined = await joinExistingGym({
        gymCode: inviteCode.trim(),
        role: 'trainer',
        inviteCode: inviteCode.trim(),
      });
      setShowJoinModal(false);
      setInviteCode('');
      pushToast({
        tone: 'success',
        title: `Joined ${joined.name} as Trainer`,
        detail: 'Added to your multi-gym switcher and set as active club.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to join club.',
      });
    } finally {
      setJoiningBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Coach Account"
        title="Trainer Profile"
        description="Account details, multi-gym club switcher, and PT commission split."
      />

      <SolidPanel padding="none" className="divide-y divide-black/8 dark:divide-white/10 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Name</span>
          <span className="font-bold truncate">{profile?.name || 'Trainer'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Email</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Active Gym</span>
          <span className="font-bold truncate">{tenant?.name || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Gym Code</span>
          <span className="font-mono text-xs">{tenant?.slug || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">PT Commission Split</span>
          <Badge tone="lime">{tenant?.defaultPtSplitPct ?? 60}% Coach</Badge>
        </div>
      </SolidPanel>

      <GlassCard padding="md">
        <div data-testid="trainer-multi-gym-panel" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                My Clubs &amp; Multi-Gym Switcher
              </h3>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                Coach across multiple studios and switch active rosters in one tap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJoinModal(true)}
              data-testid="trainer-open-join-gym-btn"
              className="h-8 px-3 rounded-xl bg-[#82CB15] text-[#0A0C10] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Join Club
            </button>
          </div>

          <div className="divide-y divide-black/8 dark:divide-white/10">
            {joinedClubs.map((club) => {
              const isCurrent = club.tenantId === tenantId;
              return (
                <div
                  key={club.tenantId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{club.gymName || club.tenantId}</p>
                    <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] truncate">
                      Code: {club.gymSlug || club.tenantId}
                    </p>
                  </div>
                  {isCurrent ? (
                    <Badge tone="lime">Active Studio</Badge>
                  ) : (
                    <button
                      type="button"
                      disabled={switchingGymId === club.tenantId}
                      onClick={() =>
                        void handleSwitchClub(club.tenantId, club.gymName || club.tenantId)
                      }
                      className="h-8 px-3 rounded-xl border border-black/12 dark:border-white/15 hover:border-[#82CB15]/60 text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      {switchingGymId === club.tenantId ? 'Switching...' : 'Switch'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </GlassCard>

      <Dialog
        open={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        title="Join Another Gym as Trainer"
        subtitle="Enter the Trainer Invite Code generated by the gym owner."
      >
        <form onSubmit={(e) => void handleJoinAnotherGym(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Trainer Invite Code</label>
            <input
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g. TRAIN-IF92"
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={joiningBusy}
            className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold cursor-pointer"
          >
            {joiningBusy ? 'Linking Studio...' : 'Link & Switch Studio'}
          </button>
        </form>
      </Dialog>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-rose-500/30 bg-rose-500/8 text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign Out
      </button>
    </div>
  );
}
