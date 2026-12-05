import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Calculator,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Utensils,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import type { MemberOutletContext } from './MemberLayout';
import {
  getWorkoutChecklistStorageKey,
  makeExerciseCompletionKey,
  parseCompletedKeys,
  toggleExerciseCompletionKey,
} from '../../utils/aiCoach';
import { formatLocalDateIso } from '../../utils/gymOperations';
import { computeOneRepMaxKg } from '../../utils/storeNutrition';
import {
  GlassCard,
  LoadingSkeleton,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { RadialProgressRing } from '../../components/ui/AnimatedCharts';

type MemberWorkoutTab = 'workout' | 'diet';

export function WorkoutsPage() {
  const { firebaseUser, tenantId, isDevPreviewSession } = useAuth();
  const { memberRecord, activeWorkout, isPreviewFallbackMember, loading, workoutsLoading } =
    useOutletContext<MemberOutletContext>();

  const [viewMode, setViewMode] = useState<MemberWorkoutTab>('workout');
  const [expandedDayIndex, setExpandedDayIndex] = useState<number>(0);
  const [completedKeys, setCompletedKeys] = useState<string[]>([]);
  const existingCreatedAtRef = useRef<unknown>(null);

  // Live Set Rest Timer state
  const [restPresetSec, setRestPresetSec] = useState(60);
  const [restRemainingSec, setRestRemainingSec] = useState(60);
  const [restRunning, setRestRunning] = useState(false);

  // 1RM Strength Estimator state
  const [liftWeightKg, setLiftWeightKg] = useState('80');
  const [liftReps, setLiftReps] = useState('6');

  useEffect(() => {
    if (!restRunning) return;
    if (restRemainingSec <= 0) {
      setRestRunning(false);
      return;
    }
    const timer = window.setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restRunning, restRemainingSec]);

  const estimatedOneRm = useMemo(
    () => computeOneRepMaxKg(Number(liftWeightKg) || 0, Number(liftReps) || 0),
    [liftWeightKg, liftReps],
  );

  const todayIso = formatLocalDateIso();
  const storageKey = useMemo(() => {
    if (!tenantId || !memberRecord?.id || !activeWorkout?.id) return null;
    return getWorkoutChecklistStorageKey(
      tenantId,
      memberRecord.id,
      activeWorkout.id,
      todayIso,
    );
  }, [tenantId, memberRecord?.id, activeWorkout?.id, todayIso]);

  const workoutLogId = useMemo(() => {
    if (!activeWorkout?.id || !memberRecord?.id) return null;
    return `${activeWorkout.id}_${todayIso}_${memberRecord.id}`;
  }, [activeWorkout?.id, todayIso, memberRecord?.id]);

  useEffect(() => {
    if (!storageKey) {
      setCompletedKeys([]);
      return;
    }
    try {
      setCompletedKeys(parseCompletedKeys(localStorage.getItem(storageKey)));
    } catch {
      setCompletedKeys([]);
    }
  }, [storageKey]);

  useEffect(() => {
    if (
      isDevPreviewSession ||
      isPreviewFallbackMember ||
      !firebaseUser ||
      !tenantId ||
      !workoutLogId
    ) {
      return;
    }

    existingCreatedAtRef.current = null;
    const logRef = doc(db, 'tenants', tenantId, 'workoutLogs', workoutLogId);
    const unsub = onSnapshot(
      logRef,
      (snap) => {
        if (!snap.exists()) {
          existingCreatedAtRef.current = null;
          return;
        }
        const data = snap.data() as { completedKeys?: unknown; createdAt?: unknown };
        existingCreatedAtRef.current = data.createdAt ?? null;
        if (Array.isArray(data.completedKeys)) {
          const synced = data.completedKeys.filter((k): k is string => typeof k === 'string');
          setCompletedKeys(synced);
          if (storageKey) {
            try {
              localStorage.setItem(storageKey, JSON.stringify(synced));
            } catch {
              // Ignore localStorage quota limits
            }
          }
        }
      },
      () => {},
    );
    return () => unsub();
  }, [isDevPreviewSession, isPreviewFallbackMember, firebaseUser, tenantId, workoutLogId, storageKey]);

  const totalExerciseCount = activeWorkout
    ? activeWorkout.workoutDays.reduce((sum, day) => sum + day.exercises.length, 0)
    : 0;

  const handleToggleExercise = (dayIdx: number, exIdx: number) => {
    const key = makeExerciseCompletionKey(dayIdx, exIdx);
    const next = toggleExerciseCompletionKey(completedKeys, key);
    setCompletedKeys(next);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues in restricted browser contexts.
      }
    }

    if (
      !isDevPreviewSession &&
      !isPreviewFallbackMember &&
      firebaseUser &&
      tenantId &&
      memberRecord?.id &&
      activeWorkout?.id &&
      workoutLogId
    ) {
      const logRef = doc(db, 'tenants', tenantId, 'workoutLogs', workoutLogId);
      const payload: Record<string, unknown> = {
        tenantId,
        memberId: memberRecord.id,
        memberUid: firebaseUser.uid,
        workoutId: activeWorkout.id,
        dateIso: todayIso,
        completedKeys: next,
        totalExercises: totalExerciseCount,
        updatedAt: serverTimestamp(),
      };
      if (existingCreatedAtRef.current === null) {
        payload.createdAt = serverTimestamp();
      }
      void setDoc(logRef, payload, { merge: true }).catch(() => {});
    }
  };

  if (loading || workoutsLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Training Program"
          title="Workouts & Diet"
          description="Loading your assigned training split and nutrition targets..."
        />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!activeWorkout) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Training Program"
          title="Workouts & Diet"
          description="Assigned training splits, sets, reps, and daily nutrition guide."
        />
        <EmptyStateCard
          icon={Dumbbell}
          title="No workout plan assigned yet"
          description="Ask your trainer to build your custom weekly workout split and meal plan so you can track exercises and meals here."
          actionLabel="Request Plan from Trainer"
          nextStepHint="Your trainer can assign a tailored workout & meal plan from their coaching workspace in seconds."
        />
      </div>
    );
  }

  const totalExercises = activeWorkout.workoutDays.reduce(
    (sum, day) => sum + day.exercises.length,
    0,
  );
  const completionPct =
    totalExercises > 0 ? Math.round((completedKeys.length / totalExercises) * 100) : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Coaching Program"
        title="Workouts & Training"
        description={
          memberRecord ? `Assigned for ${memberRecord.name}` : 'Your active coaching program'
        }
        actions={
          <Link
            to="/member/classes"
            className="h-9 px-3.5 rounded-xl glass-chrome text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CalendarClock className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
            Group Classes
          </Link>
        }
      />

      {/* Liquid Glass Program Summary Card */}
      <GlassCard
        strong
        glow
        padding="lg"
        className="space-y-4"
      >
        <div data-testid="member-workout-summary" className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
              {activeWorkout.goal || 'Active Program'}
              {activeWorkout.dietPreference ? ` · ${activeWorkout.dietPreference}` : ''}
            </p>
            <h3 className="font-display text-lg font-bold tracking-tight mt-0.5">
              {activeWorkout.planTitle}
            </h3>
            <p className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C] mt-1">
              {completedKeys.length} of {totalExercises} exercises checked today
            </p>
          </div>

          <RadialProgressRing
            value={completionPct}
            size={76}
            stroke={7}
            label={`${completionPct}%`}
            sublabel="today"
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C] flex items-center justify-center gap-1">
              <Flame className="h-3 w-3 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
              Kcal
            </p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
              {Math.round(activeWorkout.dailyCalories)}
            </p>
          </div>
          <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Protein</p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums">
              {Math.round(activeWorkout.macros.proteinG)}g
            </p>
          </div>
          <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Carbs</p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums">
              {Math.round(activeWorkout.macros.carbsG)}g
            </p>
          </div>
          <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
            <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Fats</p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums">
              {Math.round(activeWorkout.macros.fatsG)}g
            </p>
          </div>
        </div>
      </GlassCard>

      {isPreviewFallbackMember && (
        <div className="rounded-2xl border border-[#82CB15]/40 bg-[#82CB15]/10 p-3 text-xs">
          Previewing active workout &amp; diet plan for{' '}
          <span className="font-bold">{memberRecord?.name}</span>.
        </div>
      )}

      {/* Glass Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Workout and diet views"
        className="grid grid-cols-2 gap-1 glass-chrome rounded-2xl p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'workout'}
          onClick={() => setViewMode('workout')}
          className={[
            'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
            viewMode === 'workout'
              ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
              : 'text-[#525E56] dark:text-[#9AA39C]',
          ].join(' ')}
        >
          <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Workout Routine</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'diet'}
          onClick={() => setViewMode('diet')}
          className={[
            'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
            viewMode === 'diet'
              ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
              : 'text-[#525E56] dark:text-[#9AA39C]',
          ].join(' ')}
        >
          <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Diet Plan</span>
        </button>
      </div>

      {/* Live Set Rest Timer & 1RM Strength Estimator */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SolidPanel padding="md" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
              Set Rest Timer
            </p>
            <span className="font-mono text-xl font-extrabold tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
              {Math.floor(restRemainingSec / 60)}:
              {String(restRemainingSec % 60).padStart(2, '0')}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {[30, 60, 90, 120].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  setRestPresetSec(sec);
                  setRestRemainingSec(sec);
                  setRestRunning(true);
                }}
                className={[
                  'flex-1 h-8 rounded-lg text-xs font-mono font-bold cursor-pointer border transition-colors',
                  restPresetSec === sec
                    ? 'bg-[#82CB15]/15 border-[#82CB15]/50 text-[#4D7C0F] dark:text-[#82CB15]'
                    : 'border-black/10 dark:border-white/12',
                ].join(' ')}
              >
                {sec}s
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (restRemainingSec === 0) setRestRemainingSec(restPresetSec);
                setRestRunning((r) => !r);
              }}
              className="flex-1 h-9 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {restRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {restRunning ? 'Pause' : 'Start Rest'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRestRunning(false);
                setRestRemainingSec(restPresetSec);
              }}
              aria-label="Reset rest timer"
              className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/12 inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </SolidPanel>

        <SolidPanel padding="md" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Calculator className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
              1RM Strength Estimator
            </p>
            <span className="font-mono text-lg font-extrabold tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
              {estimatedOneRm > 0 ? `${estimatedOneRm} kg` : '—'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Weight (kg)</label>
              <input
                type="number"
                min={1}
                step="2.5"
                value={liftWeightKg}
                onChange={(e) => setLiftWeightKg(e.target.value)}
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Reps</label>
              <input
                type="number"
                min={1}
                max={30}
                value={liftReps}
                onChange={(e) => setLiftReps(e.target.value)}
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
              />
            </div>
          </div>
          <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
            Epley estimate · Working hypertrophy load (80%):{' '}
            <strong className="font-mono text-[#0A0C10] dark:text-[#F5F7F5]">
              {Math.round(estimatedOneRm * 0.8)} kg
            </strong>
          </p>
        </SolidPanel>
      </div>

      {/* Workout Routine View */}
      {viewMode === 'workout' && (
        <div className="space-y-3">
          {activeWorkout.workoutDays.map((day, dayIdx) => {
            const isExpanded = expandedDayIndex === dayIdx;
            const dayDoneCount = day.exercises.filter((_, exIdx) =>
              completedKeys.includes(makeExerciseCompletionKey(dayIdx, exIdx)),
            ).length;

            return (
              <SolidPanel key={`${day.dayLabel}-${dayIdx}`} padding="none" className="overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedDayIndex(isExpanded ? -1 : dayIdx)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                      {day.dayLabel}
                    </p>
                    <h4 className="text-sm font-bold truncate mt-0.5">{day.focus}</h4>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                      {dayDoneCount}/{day.exercises.length}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C]" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-black/8 dark:border-white/10 divide-y divide-black/6 dark:divide-white/8">
                    {day.exercises.map((ex, exIdx) => {
                      const key = makeExerciseCompletionKey(dayIdx, exIdx);
                      const isDone = completedKeys.includes(key);

                      return (
                        <button
                          key={`${ex.name}-${exIdx}`}
                          type="button"
                          role="checkbox"
                          aria-checked={isDone}
                          onClick={() => handleToggleExercise(dayIdx, exIdx)}
                          className="w-full px-4 py-3.5 flex items-start gap-3 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          <span
                            className={[
                              'mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                              isDone
                                ? 'bg-[#82CB15] border-[#82CB15] text-[#0A0C10]'
                                : 'border-black/20 dark:border-white/20 bg-white dark:bg-[#0A0C10]',
                            ].join(' ')}
                          >
                            {isDone && <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={[
                                  'text-sm font-semibold transition-colors',
                                  isDone
                                    ? 'line-through text-[#525E56]/60 dark:text-[#9AA39C]/60'
                                    : '',
                                ].join(' ')}
                              >
                                {ex.name}
                              </p>
                              <span className="text-xs font-mono tabular-nums font-bold text-[#4D7C0F] dark:text-[#82CB15] shrink-0">
                                {ex.sets} × {ex.reps}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                              Rest: <span className="font-mono">{ex.rest}</span>
                              {ex.notes ? ` · ${ex.notes}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </SolidPanel>
            );
          })}
        </div>
      )}

      {/* Diet Plan View */}
      {viewMode === 'diet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeWorkout.dietMeals.map((meal, idx) => (
              <SolidPanel key={`${meal.mealTime}-${idx}`} padding="md" className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                      {meal.mealTime}
                    </p>
                    <h4 className="text-sm font-bold mt-0.5">{meal.title}</h4>
                  </div>
                  <span className="text-xs font-mono font-bold tabular-nums shrink-0">
                    {Math.round(meal.calories)} kcal
                  </span>
                </div>
                <ul className="space-y-1 text-xs text-[#525E56] dark:text-[#9AA39C]">
                  {meal.items.map((food, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-2">
                      <span className="text-[#4D7C0F] dark:text-[#82CB15] font-bold">•</span>
                      <span>{food}</span>
                    </li>
                  ))}
                </ul>
              </SolidPanel>
            ))}
          </div>

          {activeWorkout.coachTips.length > 0 && (
            <SolidPanel padding="md" className="space-y-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
                <h4 className="text-sm font-bold">Coach Tips</h4>
              </div>
              <ul className="space-y-2 text-xs text-[#525E56] dark:text-[#9AA39C]">
                {activeWorkout.coachTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                      {idx + 1}.
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </SolidPanel>
          )}
        </div>
      )}
    </div>
  );
}
