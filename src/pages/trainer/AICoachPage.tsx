import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Dumbbell,
  Flame,
  Lightbulb,
  Loader2,
  MessageCircle,
  Send,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type {
  CoachGender,
  CoachGoal,
  DietPreference,
  ExperienceLevel,
  GeneratedWorkoutPlan,
} from '../../types/schema';
import type { TrainerOutletContext } from './TrainerLayout';
import {
  buildWorkoutWhatsAppSummary,
  COACH_GENDERS,
  COACH_GOALS,
  DAYS_PER_WEEK_OPTIONS,
  DIET_PREFERENCES,
  EXPERIENCE_LEVELS,
  GeneratedWorkoutPlanSchema,
  getActiveWorkoutForMember,
} from '../../utils/aiCoach';
import { buildWhatsAppUrl } from '../../utils/billing';
import { canCreateAiWorkoutPlan } from '../../utils/tenant';

type CoachResultTab = 'workout' | 'diet' | 'tips';

export function AICoachPage() {
  const { tenant, firebaseUser } = useAuth();
  const { members, workouts, loading, assignWorkoutPlan } =
    useOutletContext<TrainerOutletContext>();
  const [searchParams] = useSearchParams();
  const queryMemberId = searchParams.get('memberId') ?? '';

  const [selectedMemberId, setSelectedMemberId] = useState(queryMemberId);
  const [age, setAge] = useState('27');
  const [gender, setGender] = useState<CoachGender>('Male');
  const [weightKg, setWeightKg] = useState('74');
  const [heightCm, setHeightCm] = useState('175');
  const [goal, setGoal] = useState<CoachGoal>('Body Recomp');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Intermediate');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(4);
  const [dietPreference, setDietPreference] = useState<DietPreference>(
    'Indian Non-Vegetarian',
  );
  const [injuriesOrNotes, setInjuriesOrNotes] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedPlan, setGeneratedPlan] = useState<GeneratedWorkoutPlan | null>(null);
  const [activeTab, setActiveTab] = useState<CoachResultTab>('workout');

  const [isAssigning, setIsAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignedMemberName, setAssignedMemberName] = useState<string | null>(null);
  const resultSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (queryMemberId && members.some((m) => m.id === queryMemberId)) {
      setSelectedMemberId(queryMemberId);
      return;
    }
    if (!selectedMemberId && members.length > 0) {
      setSelectedMemberId(members[0].id);
    }
  }, [queryMemberId, members, selectedMemberId]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId],
  );

  const existingMemberPlan = useMemo(
    () => getActiveWorkoutForMember(workouts, selectedMember?.id),
    [workouts, selectedMember?.id],
  );

  const aiQuota = useMemo(
    () => canCreateAiWorkoutPlan(tenant, workouts),
    [tenant, workouts],
  );

  const handleGeneratePlan = async (event: FormEvent) => {
    event.preventDefault();
    if (!aiQuota.allowed) {
      setGenerateError(
        aiQuota.reason ||
          'Starter plan monthly AI Coach limit reached. Upgrade to Pro for unlimited plans.',
      );
      return;
    }
    if (!selectedMember) {
      setGenerateError('Please select a gym member first.');
      return;
    }

    setGenerateError(null);
    setAssignError(null);
    setAssignedMemberName(null);
    setIsGenerating(true);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (firebaseUser) {
        const token = await firebaseUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch('/api/ai/generate-plan', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          memberName: selectedMember.name,
          age: Number(age),
          gender,
          weightKg: Number(weightKg),
          heightCm: Number(heightCm),
          goal,
          experienceLevel,
          daysPerWeek,
          dietPreference,
          injuriesOrNotes: injuriesOrNotes.trim(),
        }),
      });

      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof (payload as { error?: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : `Unable to build plan right now (${response.status}).`;
        throw new Error(message);
      }

      const parsed = GeneratedWorkoutPlanSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error('Server returned an unexpected workout plan format.');
      }

      setGeneratedPlan(parsed.data);
      setActiveTab('workout');
      setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : 'Unable to generate AI plan right now.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAssignPlan = async () => {
    if (!selectedMember || !generatedPlan) return;
    if (!aiQuota.allowed) {
      setAssignError(
        aiQuota.reason ||
          'Starter plan monthly AI Coach limit reached. Upgrade to Pro for unlimited plans.',
      );
      return;
    }
    setIsAssigning(true);
    setAssignError(null);
    try {
      await assignWorkoutPlan({
        member: selectedMember,
        plan: generatedPlan,
        meta: {
          goal,
          experienceLevel,
          daysPerWeek,
          dietPreference,
        },
      });
      setAssignedMemberName(selectedMember.name);
    } catch (err) {
      setAssignError(
        err instanceof Error ? err.message : 'Could not save workout plan right now.',
      );
    } finally {
      setIsAssigning(false);
    }
  };

  const whatsAppUrl = useMemo(() => {
    if (!generatedPlan || !selectedMember) return null;
    const summary = buildWorkoutWhatsAppSummary(
      generatedPlan,
      selectedMember.name,
      tenant?.name || 'Fixia GMS',
    );
    return buildWhatsAppUrl(selectedMember.phone, summary);
  }, [generatedPlan, selectedMember, tenant?.name]);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-[#65a30d] dark:text-[#82cb15]" aria-hidden="true" />
          <h2 className="text-xl font-bold tracking-tight">Smart Workout &amp; Diet Builder</h2>
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Create custom weekly splits and meal plans, then send straight to your client&apos;s app.
        </p>
      </div>

      {tenant?.saasPlan === 'starter' && !aiQuota.allowed && (
        <div
          data-testid="starter-ai-quota-banner"
          className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200"
        >
          Monthly workout builder limit reached on legacy plan. Ask your gym owner to activate All-Inclusive Fixia GMS.
        </div>
      )}

      {/* Responsive 2-column split on desktop: Form on left, Plan output on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* Input Form Card */}
      <form
        onSubmit={handleGeneratePlan}
        className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-4"
      >
        {/* Member Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="coach-member-select"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Select Client
          </label>
          <select
            id="coach-member-select"
            value={selectedMemberId}
            onChange={(e) => {
              setSelectedMemberId(e.target.value);
              setAssignedMemberName(null);
            }}
            disabled={loading || members.length === 0}
            className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm font-medium text-zinc-950 dark:text-zinc-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
          >
            {members.length === 0 ? (
              <option value="">No members found in this gym</option>
            ) : (
              members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.planName || 'Member'})
                </option>
              ))
            )}
          </select>
          {existingMemberPlan && (
            <p className="text-[11px] text-emerald-700 dark:text-lime-400 flex items-center gap-1 pt-0.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Active plan: <span className="font-semibold">{existingMemberPlan.planTitle}</span>{' '}
                (assigning a new plan will replace it)
              </span>
            </p>
          )}
        </div>

        {/* Biometrics Row */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="coach-age"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Age
            </label>
            <input
              id="coach-age"
              type="number"
              min={12}
              max={100}
              required
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="coach-gender"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Gender
            </label>
            <select
              id="coach-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as CoachGender)}
              className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
            >
              {COACH_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="coach-weight"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Weight (kg)
            </label>
            <input
              id="coach-weight"
              type="number"
              step="0.5"
              min={25}
              max={300}
              required
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="coach-height"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Height (cm)
            </label>
            <input
              id="coach-height"
              type="number"
              min={100}
              max={250}
              required
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
            />
          </div>
        </div>

        {/* Goal */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Training Goal
          </span>
          <div className="grid grid-cols-2 gap-2">
            {COACH_GOALS.map((item) => {
              const selected = goal === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGoal(item)}
                  className={[
                    'min-h-[42px] px-3 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer',
                    selected
                      ? 'bg-zinc-950 dark:bg-lime-400 text-white dark:text-zinc-950 border-zinc-950 dark:border-lime-400'
                      : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700',
                  ].join(' ')}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Experience Level */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Experience Level
          </span>
          <div className="grid grid-cols-3 gap-2">
            {EXPERIENCE_LEVELS.map((lvl) => {
              const selected = experienceLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setExperienceLevel(lvl)}
                  className={[
                    'min-h-[40px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer',
                    selected
                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 border-emerald-600 dark:border-emerald-500'
                      : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800',
                  ].join(' ')}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>

        {/* Days Per Week */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Days / Week
          </span>
          <div className="grid grid-cols-4 gap-2">
            {DAYS_PER_WEEK_OPTIONS.map((days) => {
              const selected = daysPerWeek === days;
              return (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDaysPerWeek(days)}
                  className={[
                    'min-h-[40px] rounded-xl text-xs font-bold font-mono tabular-nums border transition-colors cursor-pointer',
                    selected
                      ? 'bg-zinc-950 dark:bg-lime-400 text-white dark:text-zinc-950 border-zinc-950 dark:border-lime-400'
                      : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800',
                  ].join(' ')}
                >
                  {days}d
                </button>
              );
            })}
          </div>
        </div>

        {/* Diet Preference */}
        <div className="space-y-1.5">
          <label
            htmlFor="coach-diet"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Diet Preference
          </label>
          <select
            id="coach-diet"
            value={dietPreference}
            onChange={(e) => setDietPreference(e.target.value as DietPreference)}
            className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
          >
            {DIET_PREFERENCES.map((pref) => (
              <option key={pref} value={pref}>
                {pref}
              </option>
            ))}
          </select>
        </div>

        {/* Injury / Equipment Notes */}
        <div className="space-y-1.5">
          <label
            htmlFor="coach-notes"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Injuries or Equipment Notes (Optional)
          </label>
          <textarea
            id="coach-notes"
            rows={2}
            maxLength={500}
            value={injuriesOrNotes}
            onChange={(e) => setInjuriesOrNotes(e.target.value)}
            placeholder="e.g., Mild knee pain on deep squats, prefers dumbbells & cables..."
            className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400 resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={isGenerating || !selectedMember || !aiQuota.allowed}
          className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-lime-400 dark:hover:bg-lime-300 disabled:opacity-50 text-white dark:text-zinc-950 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Building Custom Plan...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Generate Workout & Diet Plan</span>
            </>
          )}
        </button>
      </form>

      {/* Right Column: Errors, Loading, or Generated Plan */}
      <div className="lg:col-span-7 space-y-4">
      {/* Error State (No silent mock fallback) */}
      {generateError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3 text-xs text-red-800 dark:text-red-200"
        >
          <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Unable to generate workout &amp; diet plan</p>
            <p className="leading-relaxed opacity-90">{generateError}</p>
          </div>
        </div>
      )}

      {/* Loading Skeleton State */}
      {isGenerating && (
        <div
          aria-live="polite"
          aria-label="Generating workout and nutrition plan"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4 animate-pulse"
        >
          <div className="space-y-2">
            <div className="h-4 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 rounded-xl bg-zinc-100 dark:bg-zinc-800" />
            ))}
          </div>
          <div className="space-y-2.5">
            <div className="h-24 rounded-xl bg-zinc-100 dark:bg-zinc-800" />
            <div className="h-24 rounded-xl bg-zinc-100 dark:bg-zinc-800" />
          </div>
        </div>
      )}

      {/* Generated Result Display */}
      {generatedPlan && !isGenerating && (
        <section
          ref={resultSectionRef}
          aria-label="Generated workout and diet plan"
          className="space-y-4 scroll-mt-4"
        >
          {/* Summary Banner */}
          <div className="rounded-2xl bg-zinc-950 text-zinc-50 border border-zinc-800 p-4 space-y-4">
            <div>
              <p className="text-[11px] font-medium text-lime-400">
                Generated for {selectedMember?.name || 'Client'}
              </p>
              <h3 className="text-lg font-bold tracking-tight mt-0.5">
                {generatedPlan.planTitle}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
                <p className="text-[10px] text-zinc-400 flex items-center justify-center gap-1">
                  <Flame className="h-3 w-3 text-lime-400" aria-hidden="true" />
                  Kcal
                </p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums text-lime-400">
                  {Math.round(generatedPlan.dailyCalories)}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
                <p className="text-[10px] text-zinc-400">Protein</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums">
                  {Math.round(generatedPlan.macros.proteinG)}g
                </p>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
                <p className="text-[10px] text-zinc-400">Carbs</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums">
                  {Math.round(generatedPlan.macros.carbsG)}g
                </p>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-center">
                <p className="text-[10px] text-zinc-400">Fats</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums">
                  {Math.round(generatedPlan.macros.fatsG)}g
                </p>
              </div>
            </div>

            {/* Action Buttons: Assign to Member & Send via WhatsApp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleAssignPlan}
                disabled={isAssigning || !selectedMember || !aiQuota.allowed}
                className="w-full h-11 rounded-xl bg-lime-400 hover:bg-lime-300 disabled:opacity-60 text-zinc-950 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isAssigning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving to Member App...</span>
                  </>
                ) : assignedMemberName === selectedMember?.name ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Assigned to {assignedMemberName}</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Assign to Member</span>
                  </>
                )}
              </button>

              {whatsAppUrl ? (
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Send via WhatsApp</span>
                </a>
              ) : (
                <p className="sm:col-span-2 text-[11px] text-zinc-400 text-center pt-0.5">
                  Add a phone number on this member&apos;s profile to enable 1-tap WhatsApp sharing.
                </p>
              )}
            </div>

            {assignError && (
              <p className="text-xs text-red-400" role="alert">
                {assignError}
              </p>
            )}
          </div>

          {/* Interactive Tabs: Workout Split / Meal Plan / Coach Tips */}
          <div
            role="tablist"
            aria-label="Generated plan sections"
            className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 p-1 border border-zinc-200 dark:border-zinc-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'workout'}
              onClick={() => setActiveTab('workout')}
              className={[
                'h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                activeTab === 'workout'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400',
              ].join(' ')}
            >
              <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Split ({generatedPlan.workoutDays.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'diet'}
              onClick={() => setActiveTab('diet')}
              className={[
                'h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                activeTab === 'diet'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400',
              ].join(' ')}
            >
              <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Meals ({generatedPlan.dietMeals.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tips'}
              onClick={() => setActiveTab('tips')}
              className={[
                'h-10 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                activeTab === 'tips'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400',
              ].join(' ')}
            >
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tips ({generatedPlan.coachTips.length})</span>
            </button>
          </div>

          {activeTab === 'workout' && (
            <div className="space-y-3">
              {generatedPlan.workoutDays.map((day, idx) => (
                <div
                  key={`${day.dayLabel}-${idx}`}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-lime-400">
                        {day.dayLabel}
                      </p>
                      <h4 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                        {day.focus}
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                      {day.exercises.length} exercises
                    </span>
                  </div>
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {day.exercises.map((ex, exIdx) => (
                      <div key={`${ex.name}-${exIdx}`} className="px-4 py-3 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {ex.name}
                          </p>
                          <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-lime-400 shrink-0">
                            {ex.sets} x {ex.reps}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Rest: <span className="font-mono">{ex.rest}</span>
                          {ex.notes ? ` · ${ex.notes}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'diet' && (
            <div className="space-y-3">
              {generatedPlan.dietMeals.map((meal, idx) => (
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
          )}

          {activeTab === 'tips' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
              {generatedPlan.coachTips.map((tip, idx) => (
                <div key={idx} className="p-4 flex items-start gap-3">
                  <span className="h-6 w-6 rounded-lg bg-emerald-50 dark:bg-lime-400/15 text-emerald-700 dark:text-lime-400 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {tip}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {!generatedPlan && !isGenerating && !generateError && (
        <div className="hidden lg:flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/40 p-10 text-center space-y-2.5">
          <Bot className="h-9 w-9 text-[#82cb15]" aria-hidden="true" />
          <p className="text-sm font-bold">Generated Workout &amp; Diet Preview</p>
          <p className="text-xs text-zinc-500 max-w-sm">
            Fill in your client&apos;s biometrics, goal, and dietary preference on the left, then click Generate to preview and assign their plan here.
          </p>
        </div>
      )}
      </div>
      </div>
    </div>
  );
}
