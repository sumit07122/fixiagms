import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Dumbbell,
  History,
  Play,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  PersonalWorkout,
  PersonalWorkoutExerciseLog,
  PersonalWorkoutLog,
} from '../../types/schema';
import {
  MUSCLE_REGION_MAP,
  computeLoggedVolumeKg,
  extractUniqueMuscleGroups,
  type MuscleRegionId,
} from '../../data/muscleExercises';
import type {
  LogPersonalWorkoutSessionInput,
  SavePersonalWorkoutInput,
} from '../../pages/member/MemberLayout';
import { Badge, SolidPanel } from '../ui/LiquidGlass';

interface PersonalWorkoutsPanelProps {
  mode: 'routines' | 'history';
  personalWorkouts: PersonalWorkout[];
  personalWorkoutLogs: PersonalWorkoutLog[];
  onSavePersonalWorkout: (input: SavePersonalWorkoutInput) => Promise<PersonalWorkout>;
  onDeletePersonalWorkout: (workoutId: string) => Promise<void>;
  onLogPersonalWorkoutSession: (
    input: LogPersonalWorkoutSessionInput,
  ) => Promise<PersonalWorkoutLog>;
  onOpenExplorer: () => void;
  onNotify: (tone: 'success' | 'info', title: string, detail?: string) => void;
}

export function PersonalWorkoutsPanel({
  mode,
  personalWorkouts,
  personalWorkoutLogs,
  onSavePersonalWorkout,
  onDeletePersonalWorkout,
  onLogPersonalWorkoutSession,
  onOpenExplorer,
  onNotify,
}: PersonalWorkoutsPanelProps) {
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  // Active Workout Session Logger state
  const [activeRoutine, setActiveRoutine] = useState<PersonalWorkout | null>(null);
  const [sessionStartMs, setSessionStartMs] = useState<number>(Date.now());
  const [sessionEntries, setSessionEntries] = useState<PersonalWorkoutExerciseLog[]>([]);
  const [savingSession, setSavingSession] = useState(false);

  const sortedLogs = useMemo(
    () =>
      [...personalWorkoutLogs].sort((a, b) =>
        String(b.dateIso || b.createdAt || '').localeCompare(
          String(a.dateIso || a.createdAt || ''),
        ),
      ),
    [personalWorkoutLogs],
  );

  const historySummary = useMemo(() => {
    const totalSessions = sortedLogs.length;
    const totalVolumeKg = sortedLogs.reduce((sum, l) => sum + (l.totalVolumeKg || 0), 0);
    const totalSets = sortedLogs.reduce((sum, l) => sum + (l.completedSets || 0), 0);
    const uniqueMuscles = new Set<string>();
    sortedLogs.forEach((l) => l.musclesTrained.forEach((m) => uniqueMuscles.add(m)));
    return { totalSessions, totalVolumeKg, totalSets, uniqueMuscles: uniqueMuscles.size };
  }, [sortedLogs]);

  const handleCreateEmptyRoutine = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newTitle.trim();
    if (clean.length < 2) return;
    setCreating(true);
    try {
      await onSavePersonalWorkout({
        title: clean,
        focusGroups: [],
        exercises: [],
      });
      setNewTitle('');
      onNotify(
        'success',
        `Created "${clean}"`,
        'Open Muscle Explorer to add exercises to this routine.',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRemoveExercise = async (routine: PersonalWorkout, exerciseIndex: number) => {
    const nextExercises = routine.exercises.filter((_, idx) => idx !== exerciseIndex);
    const nextGroups = extractUniqueMuscleGroups(
      nextExercises.map((ex) => ex.targetMuscle as MuscleRegionId),
    );
    await onSavePersonalWorkout({
      id: routine.id,
      title: routine.title,
      focusGroups: nextGroups,
      exercises: nextExercises,
    });
    onNotify('info', 'Removed exercise from personal routine');
  };

  const startSession = (routine: PersonalWorkout) => {
    if (routine.exercises.length === 0) {
      onNotify('info', 'Add at least one exercise first', 'Tap Add Exercises to open Muscle Explorer.');
      return;
    }
    setActiveRoutine(routine);
    setSessionStartMs(Date.now());
    setSessionEntries(
      routine.exercises.map((ex) => {
        const parsedReps = Number.parseInt(ex.reps, 10);
        const defaultReps = Number.isFinite(parsedReps) && parsedReps > 0 ? parsedReps : 10;
        const setCount = Math.max(1, Math.min(8, ex.sets || 3));
        return {
          exerciseId: ex.exerciseId,
          name: ex.name,
          targetMuscle: ex.targetMuscle,
          sets: Array.from({ length: setCount }, () => ({
            reps: defaultReps,
            weightKg: 20,
            completed: false,
          })),
        };
      }),
    );
  };

  const updateSetField = (
    exIdx: number,
    setIdx: number,
    patch: Partial<{ reps: number; weightKg: number; completed: boolean }>,
  ) => {
    setSessionEntries((prev) =>
      prev.map((entry, idx) =>
        idx !== exIdx
          ? entry
          : {
              ...entry,
              sets: entry.sets.map((s, sIdx) => (sIdx === setIdx ? { ...s, ...patch } : s)),
            },
      ),
    );
  };

  const addExtraSet = (exIdx: number) => {
    setSessionEntries((prev) =>
      prev.map((entry, idx) => {
        if (idx !== exIdx || entry.sets.length >= 10) return entry;
        const last = entry.sets[entry.sets.length - 1] ?? { reps: 10, weightKg: 20, completed: false };
        return {
          ...entry,
          sets: [...entry.sets, { reps: last.reps, weightKg: last.weightKg, completed: false }],
        };
      }),
    );
  };

  const liveMetrics = useMemo(() => computeLoggedVolumeKg(sessionEntries), [sessionEntries]);

  const finishAndSaveSession = async () => {
    if (!activeRoutine) return;
    setSavingSession(true);
    try {
      const elapsedMin = Math.max(1, Math.round((Date.now() - sessionStartMs) / 60000));
      const muscles = Array.from(new Set(sessionEntries.map((e) => e.targetMuscle)));
      await onLogPersonalWorkoutSession({
        personalWorkoutId: activeRoutine.id,
        workoutTitle: activeRoutine.title,
        durationMinutes: elapsedMin,
        totalVolumeKg: liveMetrics.totalVolumeKg,
        completedSets: liveMetrics.completedSets,
        totalSets: liveMetrics.totalSets,
        musclesTrained: muscles,
        entries: sessionEntries,
      });
      setActiveRoutine(null);
      setSessionEntries([]);
      onNotify(
        'success',
        'Personal workout logged!',
        `${liveMetrics.completedSets} sets · ${liveMetrics.totalVolumeKg.toLocaleString()} kg volume saved to History.`,
      );
    } finally {
      setSavingSession(false);
    }
  };

  // --- WORKOUT HISTORY VIEW ---
  if (mode === 'history') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="glass-card rounded-2xl p-3.5">
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Sessions</p>
            <p className="text-2xl font-mono font-extrabold text-[#4D7C0F] dark:text-[#82CB15] mt-1">
              {historySummary.totalSessions}
            </p>
          </div>
          <div className="glass-card rounded-2xl p-3.5">
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Total Volume</p>
            <p className="text-2xl font-mono font-extrabold mt-1">
              {historySummary.totalVolumeKg.toLocaleString()}
              <span className="text-xs font-normal ml-1">kg</span>
            </p>
          </div>
          <div className="glass-card rounded-2xl p-3.5">
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Sets Logged</p>
            <p className="text-2xl font-mono font-extrabold mt-1">{historySummary.totalSets}</p>
          </div>
          <div className="glass-card rounded-2xl p-3.5">
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Muscles Hit</p>
            <p className="text-2xl font-mono font-extrabold mt-1">{historySummary.uniqueMuscles}</p>
          </div>
        </div>

        {sortedLogs.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center space-y-2.5">
            <History className="h-8 w-8 text-[#82CB15] mx-auto" />
            <p className="text-sm font-bold">No completed personal workouts yet</p>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] max-w-sm mx-auto">
              Build a personal routine in Muscle Explorer, log your sets &amp; weights, and track your training volume over time.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedLogs.map((log) => (
              <SolidPanel key={log.id} padding="md" className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold">{log.workoutTitle}</h4>
                    <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5 flex items-center gap-2">
                      <span className="font-mono">{log.dateIso}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {log.durationMinutes} min
                      </span>
                      <span>·</span>
                      <span>
                        {log.completedSets}/{log.totalSets} sets
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-mono font-extrabold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1">
                      <TrendingUp className="h-3.5 w-3.5" />
                      {log.totalVolumeKg.toLocaleString()} kg
                    </p>
                    <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Total Volume</p>
                  </div>
                </div>

                {log.musclesTrained.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {log.musclesTrained.map((mId) => (
                      <Badge key={mId} tone="lime">
                        {MUSCLE_REGION_MAP[mId as MuscleRegionId]?.name ?? mId}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-3 space-y-1.5 text-xs">
                  {log.entries.map((entry, idx) => {
                    const doneSets = entry.sets.filter((s) => s.completed);
                    const bestWeight = doneSets.reduce((max, s) => Math.max(max, s.weightKg), 0);
                    return (
                      <div key={`${entry.exerciseId}-${idx}`} className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{entry.name}</span>
                        <span className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C] shrink-0">
                          {doneSets.length} sets · top {bestWeight} kg
                        </span>
                      </div>
                    );
                  })}
                </div>
              </SolidPanel>
            ))}
          </div>
        )}
      </div>
    );
  }

  // --- ACTIVE PERSONAL WORKOUT SESSION LOGGER ---
  if (activeRoutine) {
    return (
      <div className="space-y-4">
        <div className="glass-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-[#82CB15]/40">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
              Active Personal Session
            </p>
            <h3 className="font-display text-lg font-bold">{activeRoutine.title}</h3>
            <p className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              {liveMetrics.completedSets}/{liveMetrics.totalSets} sets checked ·{' '}
              {liveMetrics.totalVolumeKg.toLocaleString()} kg volume
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveRoutine(null)}
              className="h-10 px-3.5 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingSession}
              onClick={() => void finishAndSaveSession()}
              className="h-10 px-4 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm shadow-[#82CB15]/25"
            >
              <CheckCircle2 className="h-4 w-4" />
              {savingSession ? 'Saving...' : 'Finish & Save'}
            </button>
          </div>
        </div>

        <div className="space-y-3.5">
          {sessionEntries.map((entry, exIdx) => (
            <SolidPanel key={`${entry.exerciseId}-${exIdx}`} padding="md" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold">{entry.name}</h4>
                  <p className="text-[11px] text-[#4D7C0F] dark:text-[#82CB15] font-semibold">
                    {MUSCLE_REGION_MAP[entry.targetMuscle as MuscleRegionId]?.name ?? entry.targetMuscle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addExtraSet(exIdx)}
                  className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/12 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Set
                </button>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] px-1">
                  <span className="col-span-2">Set</span>
                  <span className="col-span-4">Weight (kg)</span>
                  <span className="col-span-4">Reps</span>
                  <span className="col-span-2 text-right">Done</span>
                </div>

                {entry.sets.map((s, setIdx) => (
                  <div
                    key={setIdx}
                    className={[
                      'grid grid-cols-12 gap-2 items-center rounded-xl p-1.5 transition-colors',
                      s.completed
                        ? 'bg-[#82CB15]/12 border border-[#82CB15]/30'
                        : 'bg-black/[0.03] dark:bg-white/[0.04]',
                    ].join(' ')}
                  >
                    <span className="col-span-2 font-mono text-xs font-bold pl-1.5">
                      #{setIdx + 1}
                    </span>
                    <div className="col-span-4">
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step="2.5"
                        aria-label={`Set ${setIdx + 1} weight in kg`}
                        value={s.weightKg}
                        onChange={(e) =>
                          updateSetField(exIdx, setIdx, {
                            weightKg: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full h-9 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-4">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        aria-label={`Set ${setIdx + 1} reps`}
                        value={s.reps}
                        onChange={(e) =>
                          updateSetField(exIdx, setIdx, {
                            reps: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full h-9 rounded-lg border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2 flex justify-end pr-1">
                      <button
                        type="button"
                        aria-label={s.completed ? 'Mark set incomplete' : 'Mark set complete'}
                        onClick={() =>
                          updateSetField(exIdx, setIdx, { completed: !s.completed })
                        }
                        className={[
                          'h-9 w-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors',
                          s.completed
                            ? 'bg-[#82CB15] border-[#82CB15] text-[#0A0C10]'
                            : 'border-black/15 dark:border-white/15 bg-white dark:bg-[#0A0C10]',
                        ].join(' ')}
                      >
                        <Check className="h-4 w-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </SolidPanel>
          ))}
        </div>
      </div>
    );
  }

  // --- PERSONAL ROUTINES BUILDER VIEW ---
  return (
    <div className="space-y-4">
      {/* Create New Routine Form */}
      <form
        onSubmit={(e) => void handleCreateEmptyRoutine(e)}
        className="glass-card rounded-3xl p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          maxLength={80}
          placeholder="New personal routine name (e.g. Push Day, Legs & Core)..."
          aria-label="New personal workout title"
          className="flex-1 h-11 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
        />
        <button
          type="submit"
          disabled={creating || newTitle.trim().length < 2}
          className="h-11 px-5 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-45 text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Create Routine
        </button>
      </form>

      {personalWorkouts.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center space-y-3">
          <Dumbbell className="h-8 w-8 text-[#82CB15] mx-auto" />
          <p className="text-sm font-bold">No personal workouts yet</p>
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C] max-w-sm mx-auto">
            Your personal routines stay separate from your trainer-assigned plan. Explore muscles to build your custom split.
          </p>
          <button
            type="button"
            onClick={onOpenExplorer}
            className="h-10 px-4 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer"
          >
            Open Muscle Explorer
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {personalWorkouts.map((routine) => (
            <div key={routine.id} className="glass-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
                      Personal Workout
                    </p>
                    <h4 className="font-display text-base font-bold mt-0.5">{routine.title}</h4>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${routine.title}`}
                    onClick={() => {
                      void onDeletePersonalWorkout(routine.id);
                      onNotify('info', `Deleted "${routine.title}"`);
                    }}
                    className="h-9 w-9 rounded-xl border border-black/10 dark:border-white/12 inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {routine.focusGroups.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {routine.focusGroups.map((grp) => (
                      <Badge key={grp} tone="lime">
                        {grp}
                      </Badge>
                    ))}
                  </div>
                )}

                {routine.exercises.length === 0 ? (
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] p-3">
                    No exercises added yet. Tap Add Exercises to pick from Muscle Explorer.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {routine.exercises.map((ex, idx) => (
                      <div
                        key={`${ex.exerciseId}-${idx}`}
                        className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{ex.name}</p>
                          <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                            {MUSCLE_REGION_MAP[ex.targetMuscle as MuscleRegionId]?.name ?? ex.targetMuscle} · {ex.sets} × {ex.reps}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${ex.name}`}
                          onClick={() => void handleRemoveExercise(routine, idx)}
                          className="h-7 w-7 rounded-lg hover:bg-rose-500/10 text-[#525E56] dark:text-[#9AA39C] hover:text-rose-500 inline-flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={onOpenExplorer}
                  className="h-10 px-3.5 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Exercises
                </button>
                <button
                  type="button"
                  disabled={routine.exercises.length === 0}
                  onClick={() => startSession(routine)}
                  className="flex-1 h-10 rounded-xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-40 text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start &amp; Log Workout
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
