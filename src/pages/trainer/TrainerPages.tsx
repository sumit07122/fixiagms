import { useMemo, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  LogOut,
  Plus,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatLocalDateIso } from '../../utils/gymOperations';
import { calculatePtSplitAmounts, formatCurrency } from '../../utils/tenant';
import type { TrainerOutletContext } from './TrainerLayout';

export function TrainerSessionsPage() {
  const { profile, tenant } = useAuth();
  const { members, ptSessions, createPtSession, updatePtSessionStatus } =
    useOutletContext<TrainerOutletContext>();

  const currency = tenant?.currency ?? 'INR';
  const todayIso = formatLocalDateIso();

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

  const todaysSessions = useMemo(
    () => ptSessions.filter((s) => s.sessionDate === todayIso && s.status !== 'cancelled'),
    [ptSessions, todayIso],
  );

  const completedMonthlyEarnings = useMemo(() => {
    const monthPrefix = todayIso.slice(0, 7);
    let trainerTotal = 0;
    let completedCount = 0;
    for (const s of ptSessions) {
      if (s.status === 'completed' && s.sessionDate.startsWith(monthPrefix)) {
        const split = calculatePtSplitAmounts(s.sessionFee ?? 0, s.trainerSplitPct ?? 60);
        trainerTotal += split.trainerShare;
        completedCount += 1;
      }
    }
    return { trainerTotal, completedCount };
  }, [ptSessions, todayIso]);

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
        trainerSplitPct: 60,
      });
      setModalOpen(false);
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
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update PT session.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#65a30d] dark:text-[#82cb15]">
            {tenant?.name || 'Personal Training'}
          </p>
          <h2 className="text-xl font-bold tracking-tight mt-0.5">
            Welcome, {profile?.name?.split(' ')[0] || 'Coach'}
          </h2>
        </div>

        <button
          type="button"
          onClick={openModal}
          className="h-9 px-3.5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Schedule PT
        </button>
      </div>

      {/* Summary Hero Card */}
      <section className="rounded-2xl bg-[#0a0c10] border border-zinc-800 text-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-center">
          <div>
            <p className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#82cb15]" />
              Today&apos;s PT Sessions
            </p>
            <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#82cb15]">
              {todaysSessions.length}
            </p>
          </div>
          <div className="sm:border-l sm:border-zinc-800 sm:pl-4">
            <p className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
              <IndianRupee className="h-3.5 w-3.5 text-[#82cb15]" />
              Your Month Earnings (60%)
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-white">
              {formatCurrency(completedMonthlyEarnings.trainerTotal, currency)}
            </p>
          </div>
          <Link
            to="/trainer/ai-coach"
            className="sm:col-span-2 lg:col-span-1 w-full h-10 px-4 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Open Workout &amp; Diet Builder</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* PT Session List */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold">Upcoming &amp; Recent PT Sessions</h3>
        {actionError && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2 text-xs text-red-600 dark:text-red-300">
            {actionError}
          </div>
        )}
        {sortedSessions.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-8 text-center space-y-2">
            <Calendar className="h-7 w-7 mx-auto text-[#82cb15]" />
            <p className="text-sm font-semibold">No PT sessions scheduled yet</p>
            <p className="text-xs text-zinc-500">
              Tap &ldquo;Schedule PT&rdquo; above to log a personal training session with automatic 60/40 commission tracking.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedSessions.map((session) => {
              const split = calculatePtSplitAmounts(
                session.sessionFee ?? 0,
                session.trainerSplitPct ?? 60,
              );

              return (
                <div
                  key={session.id}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate">{session.memberName}</p>
                        <p className="text-xs text-zinc-500 truncate">{session.focus}</p>
                      </div>
                      <span
                        className={[
                          'px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize shrink-0',
                          session.status === 'completed'
                            ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]'
                            : session.status === 'cancelled'
                              ? 'bg-red-500/15 text-red-600'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300',
                        ].join(' ')}
                      >
                        {session.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-mono text-zinc-600 dark:text-zinc-400">
                      <span>
                        {session.sessionDate} · {session.startTime} ({session.durationMin}m)
                      </span>
                      <span>
                        Fee {formatCurrency(session.sessionFee ?? 0, currency)} · Coach{' '}
                        <strong className="text-zinc-950 dark:text-white">
                          {formatCurrency(split.trainerShare, currency)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {session.status === 'scheduled' && (
                    <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => void handleStatusUpdate(session.id, 'completed')}
                        className="flex-1 h-8 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleStatusUpdate(session.id, 'cancelled')}
                        className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-red-500 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Schedule PT Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Schedule PT Session</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-600">
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSchedule(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Member</label>
                <select
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm"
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
                  <label className="text-xs font-medium">Date</label>
                  <input
                    type="date"
                    required
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Fee ({currency})</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={sessionFee}
                    onChange={(e) => setSessionFee(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Duration (min)</label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    required
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Session Focus</label>
                <input
                  type="text"
                  required
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                  placeholder="Upper Body Strength & Core"
                  className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full h-10 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm PT Session'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function TrainerProfilePage() {
  const { profile, tenant, logout } = useAuth();

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Trainer Profile</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Account details and linked gym workspace.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Name</span>
          <span className="font-semibold truncate">{profile?.name || 'Trainer'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Email</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Gym</span>
          <span className="font-semibold truncate">{tenant?.name || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Gym Code</span>
          <span className="font-mono text-xs">{tenant?.slug || '—'}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign Out
      </button>
    </div>
  );
}
