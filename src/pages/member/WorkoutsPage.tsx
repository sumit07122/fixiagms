import { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
  Lightbulb,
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

type MemberWorkoutTab = 'workout' | 'diet';

export function WorkoutsPage() {
  const { firebaseUser, tenantId, isDevPreviewSession } = useAuth();
  const { memberRecord, activeWorkout, isPreviewFallbackMember, loading, workoutsLoading } =
    useOutletContext<MemberOutletContext>();

  const [viewMode, setViewMode] = useState<MemberWorkoutTab>('workout');
  const [expandedDayIndex, setExpandedDayIndex] = useState<number>(0);
  const [completedKeys, setCompletedKeys] = useState<string[]>([]);
  const existingCreatedAtRef = useRef<unknown>(null);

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
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Workouts &amp; Diet</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Loading your assigned training split and nutrition targets...
          </p>
        </div>
        <div className="h-40 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
        <div className="h-28 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
      </div>
    );
  }

  if (!activeWorkout) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Workouts &amp; Diet</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Assigned training splits, sets, reps, and daily nutrition guide.
          </p>
        </div>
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

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Workouts &amp; Diet</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          {memberRecord ? `Assigned for ${memberRecord.name}` : 'Your active coaching program'}
        </p>
      </div>

      {/* Summary Banner */}
      <section
        data-testid="member-workout-summary"
        className="rounded-2xl bg-zinc-950 text-zinc-50 border border-zinc-800 p-4 space-y-4"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-lime-400">
              {activeWorkout.goal || 'Active Program'}
              {activeWorkout.dietPreference ? ` · ${activeWorkout.dietPreference}` : ''}
            </p>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400">
              {completedKeys.length}/{totalExercises} done today
            </span>
          </div>
          <h3 className="text-lg font-bold tracking-tight mt-0.5">
            {activeWorkout.planTitle}
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
            <p className="text-[10px] text-zinc-400 flex items-center justify-center gap-1">
              <Flame className="h-3 w-3 text-lime-400" aria-hidden="true" />
              Calories
            </p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums text-lime-400">
              {Math.round(activeWorkout.dailyCalories)}
            </p>
          </div>
          <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
            <p className="text-[10px] text-zinc-400">Protein</p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums">
              {Math.round(activeWorkout.macros.proteinG)}g
            </p>
          </div>
          <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
            <p className="text-[10px] text-zinc-400">Carbs</p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums">
              {Math.round(activeWorkout.macros.carbsG)}g
            </p>
          </div>
          <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
            <p className="text-[10px] text-zinc-400">Fats</p>
            <p className="mt-1 text-sm font-bold font-mono tabular-nums">
              {Math.round(activeWorkout.macros.fatsG)}g
            </p>
          </div>
        </div>
      </section>

      {isPreviewFallbackMember && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200">
          Previewing active workout &amp; diet plan for{' '}
          <span className="font-semibold">{memberRecord?.name}</span>.
        </div>
      )}

      {/* Toggle: Workout Routine | Diet Plan */}
      <div
        role="tablist"
        aria-label="Workout and diet views"
        className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 p-1 border border-zinc-200 dark:border-zinc-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'workout'}
          onClick={() => setViewMode('workout')}
          className={[
            'h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
            viewMode === 'workout'
              ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400',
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
            'h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
            viewMode === 'diet'
              ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400',
          ].join(' ')}
        >
          <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Diet Plan</span>
        </button>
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
              <div
                key={`${day.dayLabel}-${dayIdx}`}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedDayIndex(isExpanded ? -1 : dayIdx)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-lime-400">
                      {day.dayLabel}
                    </p>
                    <h4 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate mt-0.5">
                      {day.focus}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {dayDoneCount}/{day.exercises.length}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-zinc-100 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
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
                          className="w-full px-4 py-3.5 flex items-start gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                        >
                          <span
                            className={[
                              'mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                              isDone
                                ? 'bg-emerald-600 dark:bg-lime-400 border-emerald-600 dark:border-lime-400 text-white dark:text-zinc-950'
                                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950',
                            ].join(' ')}
                          >
                            {isDone && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={[
                                  'text-sm font-semibold transition-colors',
                                  isDone
                                    ? 'line-through text-zinc-400 dark:text-zinc-500'
                                    : 'text-zinc-900 dark:text-zinc-100',
                                ].join(' ')}
                              >
                                {ex.name}
                              </p>
                              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-lime-400 shrink-0">
                                {ex.sets} x {ex.reps}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                              Rest: <span className="font-mono">{ex.rest}</span>
                              {ex.notes ? ` · ${ex.notes}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Diet Plan View */}
      {viewMode === 'diet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {activeWorkout.dietMeals.map((meal, idx) => (
              <div
                key={`${meal.mealTime}-${idx}`}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-lime-400">
                      {meal.mealTime}
                    </p>
                    <h4 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                      {meal.title}
                    </h4>
                  </div>
                  <span className="text-xs font-mono font-bold tabular-nums text-zinc-700 dark:text-zinc-200 shrink-0">
                    {Math.round(meal.calories)} kcal
                  </span>
                </div>
                <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                  {meal.items.map((food, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-2">
                      <span className="text-emerald-600 dark:text-lime-400 font-bold">•</span>
                      <span>{food}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {activeWorkout.coachTips.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Lightbulb
                  className="h-4 w-4 text-emerald-600 dark:text-lime-400"
                  aria-hidden="true"
                />
                <h4 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Coach Tips
                </h4>
              </div>
              <ul className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                {activeWorkout.coachTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="font-mono font-bold text-emerald-700 dark:text-lime-400">
                      {idx + 1}.
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
