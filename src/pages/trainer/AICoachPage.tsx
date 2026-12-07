import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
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
import { canCreateAiWorkoutPlan, hasProFeatureAccess } from '../../utils/tenant';
import { ProFeatureGateCard } from '../../components/billing/ProFeatureGateCard';
import { GlassCard, PageHeader, SolidPanel } from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

type CoachResultTab = 'workout' | 'diet' | 'tips';

export function AICoachPage() {
  const { tenant, firebaseUser, inspectSession, realRole } = useAuth();
  const { pushToast } = useToast();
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
        ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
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
      pushToast({
        tone: 'success',
        title: 'Workout & diet plan generated',
        detail: `Ready to review and assign to ${selectedMember.name}.`,
      });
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
      pushToast({
        tone: 'success',
        title: `Assigned to ${selectedMember.name}`,
        detail: 'Live immediately inside the member Workouts tab.',
      });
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
      tenant?.name || 'Fixia GymOS',
    );
    return buildWhatsAppUrl(selectedMember.phone, summary);
  }, [generatedPlan, selectedMember, tenant?.name]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI Coaching Studio"
        title="Workout & Diet Builder"
        description="Generate personalized weekly splits and meal plans, then assign directly to your client's app."
      />

      {!hasProFeatureAccess(tenant, 'aiCoach') ? (
        <ProFeatureGateCard
          feature="aiCoach"
          canUpgrade={realRole === 'owner' || realRole === 'super_admin'}
          currentPlanLabel={tenant?.saasPlan === 'starter' ? 'Starter Plan' : 'Current Plan'}
        />
      ) : aiQuota.limit !== null && (
        <div
          data-testid="starter-ai-quota-banner"
          className={[
            'rounded-2xl border p-3.5 text-xs',
            aiQuota.allowed
              ? 'border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03] text-[#1E2422] dark:text-[#D9E0DC]'
              : 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200',
          ].join(' ')}
        >
          {aiQuota.allowed
            ? `Starter Monthly AI Plan Quota: ${aiQuota.usedThisMonth} / ${aiQuota.limit} generated this month. Upgrade to Fixia Pro for unlimited plans.`
            : aiQuota.reason ||
              'Monthly AI plan limit (2/month) reached on Starter. Upgrade to Fixia Pro for unlimited plans.'}
        </div>
      )}

      {/* Solid Builder Form */}
      <SolidPanel padding="lg">
        <form onSubmit={handleGeneratePlan} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="coach-member-select" className="block text-xs font-bold">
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
              className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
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
              <p className="text-[11px] text-[#4D7C0F] dark:text-[#82CB15] flex items-center gap-1 pt-0.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Active plan: <span className="font-semibold">{existingMemberPlan.planTitle}</span>{' '}
                  (assigning a new plan will replace it)
                </span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="coach-age" className="block text-xs font-semibold">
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
                className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="coach-gender" className="block text-xs font-semibold">
                Gender
              </label>
              <select
                id="coach-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as CoachGender)}
                className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
              >
                {COACH_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="coach-weight" className="block text-xs font-semibold">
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
                className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="coach-height" className="block text-xs font-semibold">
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
                className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Training Goal</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                        ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15] font-bold shadow-sm shadow-[#82CB15]/25'
                        : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/10 dark:border-white/10 hover:border-[#82CB15]/50',
                    ].join(' ')}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold">Experience Level</span>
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
                          ? 'bg-[#0A0C10] dark:bg-[#82CB15] text-white dark:text-[#0A0C10] border-transparent font-bold'
                          : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/10 dark:border-white/10',
                      ].join(' ')}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold">Days / Week</span>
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
                          ? 'bg-[#0A0C10] dark:bg-[#82CB15] text-white dark:text-[#0A0C10] border-transparent'
                          : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/10 dark:border-white/10',
                      ].join(' ')}
                    >
                      {days}d
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="coach-diet" className="block text-xs font-semibold">
              Diet Preference
            </label>
            <select
              id="coach-diet"
              value={dietPreference}
              onChange={(e) => setDietPreference(e.target.value as DietPreference)}
              className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
            >
              {DIET_PREFERENCES.map((pref) => (
                <option key={pref} value={pref}>
                  {pref}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="coach-notes" className="block text-xs font-semibold">
              Injuries or Equipment Notes (Optional)
            </label>
            <textarea
              id="coach-notes"
              rows={2}
              maxLength={500}
              value={injuriesOrNotes}
              onChange={(e) => setInjuriesOrNotes(e.target.value)}
              placeholder="e.g., Mild knee pain on deep squats, prefers dumbbells & cables..."
              className="w-full rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 py-2.5 text-sm placeholder:text-[#525E56] dark:placeholder:text-[#9AA39C] focus:outline-none focus:ring-2 focus:ring-[#82CB15] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isGenerating || !selectedMember || !aiQuota.allowed}
            className="w-full h-12 rounded-xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-50 text-[#0A0C10] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm shadow-[#82CB15]/25"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Building Custom Plan...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Generate Workout &amp; Diet Plan</span>
              </>
            )}
          </button>
        </form>
      </SolidPanel>

      {generateError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/35 bg-rose-500/12 p-4 flex items-start gap-3 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Unable to generate workout &amp; diet plan</p>
            <p className="leading-relaxed opacity-90">{generateError}</p>
          </div>
        </div>
      )}

      {isGenerating && (
        <SolidPanel
          padding="md"
          className="space-y-4 animate-pulse"
        >
          <div className="space-y-2">
            <div className="h-4 w-2/3 rounded bg-black/10 dark:bg-white/10" />
            <div className="h-3 w-1/2 rounded bg-black/10 dark:bg-white/10" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 rounded-xl bg-black/6 dark:bg-white/6" />
            ))}
          </div>
        </SolidPanel>
      )}

      {generatedPlan && !isGenerating && (
        <section
          ref={resultSectionRef}
          aria-label="Generated workout and diet plan"
          className="space-y-4 scroll-mt-4"
        >
          <GlassCard strong glow padding="lg" className="space-y-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                Generated for {selectedMember?.name || 'Client'}
              </p>
              <h3 className="font-display text-lg font-bold tracking-tight mt-0.5">
                {generatedPlan.planTitle}
              </h3>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
                <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C] flex items-center justify-center gap-1">
                  <Flame className="h-3 w-3 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
                  Kcal
                </p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
                  {Math.round(generatedPlan.dailyCalories)}
                </p>
              </div>
              <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
                <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Protein</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums">
                  {Math.round(generatedPlan.macros.proteinG)}g
                </p>
              </div>
              <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
                <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Carbs</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums">
                  {Math.round(generatedPlan.macros.carbsG)}g
                </p>
              </div>
              <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-2.5 text-center">
                <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Fats</p>
                <p className="mt-1 text-sm font-bold font-mono tabular-nums">
                  {Math.round(generatedPlan.macros.fatsG)}g
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleAssignPlan}
                disabled={isAssigning || !selectedMember || !aiQuota.allowed}
                className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-60 text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                  className="w-full h-11 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Send via WhatsApp</span>
                </a>
              ) : (
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] flex items-center justify-center">
                  Add member phone for 1-tap WhatsApp sharing.
                </p>
              )}
            </div>

            {assignError && (
              <p className="text-xs text-rose-500" role="alert">
                {assignError}
              </p>
            )}
          </GlassCard>

          <div
            role="tablist"
            aria-label="Generated plan sections"
            className="grid grid-cols-3 gap-1 glass-chrome rounded-2xl p-1"
          >
            {(
              [
                { id: 'workout', label: `Split (${generatedPlan.workoutDays.length})`, Icon: Dumbbell },
                { id: 'diet', label: `Meals (${generatedPlan.dietMeals.length})`, Icon: Utensils },
                { id: 'tips', label: `Tips (${generatedPlan.coachTips.length})`, Icon: Lightbulb },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={[
                  'h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                  activeTab === id
                    ? 'bg-[#82CB15] text-[#0A0C10] shadow-sm shadow-[#82CB15]/25'
                    : 'text-[#525E56] dark:text-[#9AA39C]',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {activeTab === 'workout' && (
            <div className="space-y-3">
              {generatedPlan.workoutDays.map((day, idx) => (
                <SolidPanel key={`${day.dayLabel}-${idx}`} padding="none" className="overflow-hidden">
                  <div className="px-4 py-3 border-b border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
                        {day.dayLabel}
                      </p>
                      <h4 className="text-sm font-bold">{day.focus}</h4>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                      {day.exercises.length} exercises
                    </span>
                  </div>
                  <div className="divide-y divide-black/6 dark:divide-white/8">
                    {day.exercises.map((ex, exIdx) => (
                      <div key={`${ex.name}-${exIdx}`} className="px-4 py-3 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold">{ex.name}</p>
                          <span className="text-xs font-mono tabular-nums font-bold text-[#4D7C0F] dark:text-[#82CB15] shrink-0">
                            {ex.sets} × {ex.reps}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                          Rest: <span className="font-mono">{ex.rest}</span>
                          {ex.notes ? ` · ${ex.notes}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </SolidPanel>
              ))}
            </div>
          )}

          {activeTab === 'diet' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {generatedPlan.dietMeals.map((meal, idx) => (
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
          )}

          {activeTab === 'tips' && (
            <div className="space-y-3">
              <SolidPanel padding="none" className="divide-y divide-black/6 dark:divide-white/8">
                {generatedPlan.coachTips.map((tip, idx) => (
                  <div key={idx} className="p-4 flex items-start gap-3">
                    <span className="h-6 w-6 rounded-lg bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                      {tip}
                    </p>
                  </div>
                ))}
              </SolidPanel>
              <SolidPanel padding="md" className="space-y-2 border-[#82CB15]/25">
                <p className="text-xs font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                  Recommended Club Store Stack ({goal})
                </p>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                  Clients can order Whey Protein Isolate, Creatine Monohydrate, Electrolytes, and
                  lifting gear directly from their Member Portal Store tab with Direct UPI or Front
                  Desk pickup.
                </p>
              </SolidPanel>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
