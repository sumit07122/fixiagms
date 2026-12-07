import { useMemo, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Check,
  Droplets,
  Flame,
  Pill,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { MemberOutletContext } from './MemberLayout';
import type { NutritionMealEntry } from '../../types/schema';
import { addDaysToIsoDate, formatLocalDateIso } from '../../utils/gymOperations';
import {
  computeNutritionTotals,
  INDIAN_QUICK_FOODS,
  SUPPLEMENT_STACK_GUIDE,
} from '../../utils/storeNutrition';
import {
  Badge,
  Dialog,
  GlassCard,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { RadialProgressRing } from '../../components/ui/AnimatedCharts';
import { useToast } from '../../components/ui/ToastProvider';

const MEAL_SLOTS: Array<NutritionMealEntry['mealSlot']> = [
  'Breakfast',
  'Lunch',
  'Pre-Workout',
  'Post-Workout',
  'Dinner',
  'Snack',
];

export function MemberNutritionPage() {
  const { pushToast } = useToast();
  const { activeWorkout, nutritionLogs, saveNutritionLog } =
    useOutletContext<MemberOutletContext>();

  const todayIso = formatLocalDateIso();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [quickFoodOpen, setQuickFoodOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [foodSearch, setFoodSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // Custom meal form state
  const [mealSlot, setMealSlot] = useState<NutritionMealEntry['mealSlot']>('Lunch');
  const [mealName, setMealName] = useState('');
  const [mealCals, setMealCals] = useState('350');
  const [mealProtein, setMealProtein] = useState('25');
  const [mealCarbs, setMealCarbs] = useState('35');
  const [mealFats, setMealFats] = useState('10');

  const dateStrip = useMemo(() => {
    const offsets = [-4, -3, -2, -1, 0, 1];
    return offsets.map((d) => {
      const iso = addDaysToIsoDate(todayIso, d);
      const dt = new Date(`${iso}T00:00:00`);
      return {
        iso,
        dayShort: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
        dayNum: dt.getDate(),
        isToday: d === 0,
      };
    });
  }, [todayIso]);

  const defaultTargets = useMemo(
    () => ({
      calories: Math.round(activeWorkout?.dailyCalories ?? 2200),
      proteinG: Math.round(activeWorkout?.macros.proteinG ?? 140),
      carbsG: Math.round(activeWorkout?.macros.carbsG ?? 240),
      fatsG: Math.round(activeWorkout?.macros.fatsG ?? 65),
      waterMl: 3500,
    }),
    [activeWorkout],
  );

  const currentLog = useMemo(
    () => nutritionLogs.find((l) => l.dateIso === selectedDate) ?? null,
    [nutritionLogs, selectedDate],
  );

  const meals = currentLog?.meals ?? [];
  const waterMl = Math.round((currentLog?.waterLoggedL ?? 0) * 1000);
  const targetWaterMl = Math.round((currentLog?.waterTargetL ?? 3.5) * 1000);
  const completedSupplements: string[] = currentLog?.supplementsTaken ?? [];

  const targetCalories = currentLog?.calorieTarget ?? defaultTargets.calories;
  const targetProteinG = currentLog?.proteinTargetG ?? defaultTargets.proteinG;
  const targetCarbsG = currentLog?.carbsTargetG ?? defaultTargets.carbsG;
  const targetFatsG = currentLog?.fatsTargetG ?? defaultTargets.fatsG;

  const totals = useMemo(() => computeNutritionTotals(meals), [meals]);

  const pct = (val: number, target: number) =>
    target > 0 ? Math.min(100, Math.round((val / target) * 100)) : 0;

  const persistUpdate = async (patch: {
    meals?: NutritionMealEntry[];
    waterMl?: number;
    completedSupplements?: string[];
  }) => {
    setSaving(true);
    try {
      const nextWaterMl = patch.waterMl ?? waterMl;
      await saveNutritionLog({
        dateIso: selectedDate,
        calorieTarget: targetCalories,
        proteinTargetG: targetProteinG,
        carbsTargetG: targetCarbsG,
        fatsTargetG: targetFatsG,
        waterLoggedL: Math.round((nextWaterMl / 1000) * 100) / 100,
        waterTargetL: Math.round((targetWaterMl / 1000) * 100) / 100,
        meals: patch.meals ?? meals,
        supplementsTaken: patch.completedSupplements ?? completedSupplements,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not save nutrition log',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustWater = (deltaMl: number) => {
    const next = Math.max(0, Math.min(10000, waterMl + deltaMl));
    void persistUpdate({ waterMl: next });
    pushToast({
      tone: 'success',
      title: deltaMl > 0 ? `+${deltaMl} ml logged` : `Hydration updated`,
      detail: `${(next / 1000).toFixed(2)} L of ${(targetWaterMl / 1000).toFixed(1)} L target`,
    });
  };

  const handleQuickAddFood = (food: (typeof INDIAN_QUICK_FOODS)[number]) => {
    const entry: NutritionMealEntry = {
      id: `meal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      mealSlot: food.mealSlot,
      title: food.title,
      calories: food.calories,
      proteinG: food.proteinG,
      carbsG: food.carbsG,
      fatsG: food.fatsG,
      completed: true,
      source: 'quick_add',
    };
    void persistUpdate({ meals: [...meals, entry] });
    pushToast({
      tone: 'success',
      title: `Added ${food.title}`,
      detail: `${food.calories} kcal · ${food.proteinG}g protein`,
    });
  };

  const handleAddCoachMeal = (coachMeal: NonNullable<typeof activeWorkout>['dietMeals'][number]) => {
    const estProtein = Math.round((coachMeal.calories * 0.28) / 4);
    const estCarbs = Math.round((coachMeal.calories * 0.47) / 4);
    const estFats = Math.round((coachMeal.calories * 0.25) / 9);
    const entry: NutritionMealEntry = {
      id: `meal_${Date.now().toString(36)}`,
      mealSlot: 'Lunch',
      title: `${coachMeal.mealTime}: ${coachMeal.title}`,
      calories: Math.round(coachMeal.calories),
      proteinG: estProtein,
      carbsG: estCarbs,
      fatsG: estFats,
      completed: true,
      source: 'coach',
    };
    void persistUpdate({ meals: [...meals, entry] });
    pushToast({ tone: 'success', title: `Logged ${coachMeal.title}` });
  };

  const handleAddCustomMeal = (e: FormEvent) => {
    e.preventDefault();
    if (!mealName.trim()) return;
    const entry: NutritionMealEntry = {
      id: `meal_${Date.now().toString(36)}`,
      mealSlot,
      title: mealName.trim(),
      calories: Math.max(0, Math.round(Number(mealCals) || 0)),
      proteinG: Math.max(0, Math.round(Number(mealProtein) || 0)),
      carbsG: Math.max(0, Math.round(Number(mealCarbs) || 0)),
      fatsG: Math.max(0, Math.round(Number(mealFats) || 0)),
      completed: true,
      source: 'custom',
    };
    void persistUpdate({ meals: [...meals, entry] });
    setMealName('');
    setCustomOpen(false);
    pushToast({ tone: 'success', title: 'Custom meal logged' });
  };

  const handleRemoveMeal = (mealId: string) => {
    void persistUpdate({ meals: meals.filter((m) => m.id !== mealId) });
  };

  const handleToggleSupplement = (suppId: string) => {
    const exists = completedSupplements.includes(suppId);
    const next = exists
      ? completedSupplements.filter((id: string) => id !== suppId)
      : [...completedSupplements, suppId];
    void persistUpdate({ completedSupplements: next });
  };

  const filteredQuickFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    if (!q) return INDIAN_QUICK_FOODS;
    return INDIAN_QUICK_FOODS.filter((f) => f.title.toLowerCase().includes(q));
  }, [foodSearch]);

  const waterPct = pct(waterMl, targetWaterMl);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Daily Fuel & Recovery"
        title="Nutrition Hub"
        description="Track daily Indian meals, macros, hydration, and your club supplement stack."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickFoodOpen(true)}
              className="h-9 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm shadow-[#82CB15]/25 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Quick Add Food
            </button>
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="h-9 px-3 rounded-xl glass-chrome text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Custom
            </button>
          </div>
        }
      />

      {/* Horizontal Date Scroller */}
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {dateStrip.map((d) => {
          const active = selectedDate === d.iso;
          return (
            <button
              key={d.iso}
              type="button"
              onClick={() => setSelectedDate(d.iso)}
              className={[
                'py-2 rounded-2xl text-center transition-all cursor-pointer border',
                active
                  ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15] font-bold shadow-sm shadow-[#82CB15]/25'
                  : 'solid-surface border-black/8 dark:border-white/10 text-[#525E56] dark:text-[#9AA39C]',
              ].join(' ')}
            >
              <p className="text-[10px] uppercase tracking-wider">{d.isToday ? 'Today' : d.dayShort}</p>
              <p className="text-sm font-mono font-bold tabular-nums mt-0.5">{d.dayNum}</p>
            </button>
          );
        })}
      </div>

      {/* Liquid Glass Macro Rings Hero */}
      <GlassCard strong glow padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
              Daily Macro Rings · {selectedDate}
            </p>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              {Math.max(0, targetCalories - totals.calories)} kcal remaining to hit daily goal
            </p>
          </div>
          {saving && <Badge tone="lime">Syncing...</Badge>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] p-3 flex flex-col items-center gap-2">
            <RadialProgressRing
              value={pct(totals.calories, targetCalories)}
              size={78}
              stroke={7}
              label={`${totals.calories}`}
              sublabel={`/${targetCalories}`}
              color="#82CB15"
            />
            <p className="text-xs font-bold flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-[#82CB15]" aria-hidden="true" />
              Calories
            </p>
          </div>

          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] p-3 flex flex-col items-center gap-2">
            <RadialProgressRing
              value={pct(totals.proteinG, targetProteinG)}
              size={78}
              stroke={7}
              label={`${totals.proteinG}g`}
              sublabel={`/${targetProteinG}g`}
              color="#20D477"
            />
            <p className="text-xs font-bold">Protein</p>
          </div>

          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] p-3 flex flex-col items-center gap-2">
            <RadialProgressRing
              value={pct(totals.carbsG, targetCarbsG)}
              size={78}
              stroke={7}
              label={`${totals.carbsG}g`}
              sublabel={`/${targetCarbsG}g`}
              color="#38BDF8"
            />
            <p className="text-xs font-bold">Carbs</p>
          </div>

          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] p-3 flex flex-col items-center gap-2">
            <RadialProgressRing
              value={pct(totals.fatsG, targetFatsG)}
              size={78}
              stroke={7}
              label={`${totals.fatsG}g`}
              sublabel={`/${targetFatsG}g`}
              color="#F59E0B"
            />
            <p className="text-xs font-bold">Fats</p>
          </div>
        </div>
      </GlassCard>

      {/* 1-Tap Hydration Tracker */}
      <SolidPanel padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold">Daily Hydration</h2>
              <p className="text-xs font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                {(waterMl / 1000).toFixed(2)} L / {(targetWaterMl / 1000).toFixed(1)} L ({waterPct}%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleAdjustWater(-250)}
              className="h-9 px-2.5 rounded-xl border border-black/10 dark:border-white/12 text-xs font-mono font-bold cursor-pointer"
            >
              -250ml
            </button>
            <button
              type="button"
              onClick={() => handleAdjustWater(250)}
              className="h-9 px-3 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-xs font-mono font-bold cursor-pointer"
            >
              +250ml
            </button>
            <button
              type="button"
              onClick={() => handleAdjustWater(500)}
              className="h-9 px-3 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-mono font-bold cursor-pointer"
            >
              +500ml
            </button>
          </div>
        </div>
        <div className="h-2 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-[#82CB15] transition-all duration-300"
            style={{ width: `${waterPct}%` }}
          />
        </div>
      </SolidPanel>

      {/* Logged Meals Today + Coach Meal Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SolidPanel padding="md" className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Utensils className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
              Logged Meals ({meals.length})
            </h2>
            <button
              type="button"
              onClick={() => setQuickFoodOpen(true)}
              className="text-xs font-bold text-[#4D7C0F] dark:text-[#82CB15] cursor-pointer"
            >
              + Add Indian Food
            </button>
          </div>

          {meals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/12 dark:border-white/12 p-6 text-center space-y-2">
              <p className="text-sm font-bold">No meals logged for {selectedDate}</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Tap Quick Add Food to log roti, dal, paneer, eggs, whey shake, or a custom meal in 2 seconds.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {meals.map((meal) => (
                <div
                  key={meal.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{meal.mealSlot}</Badge>
                      {meal.source && (
                        <span className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] capitalize">
                          {meal.source.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold truncate mt-1">{meal.title}</p>
                    <p className="text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                      {meal.calories} kcal · P {meal.proteinG}g · C {meal.carbsG}g · F {meal.fatsG}g
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveMeal(meal.id)}
                    aria-label={`Remove ${meal.title}`}
                    className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#525E56] hover:text-rose-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Coach-Assigned Meal Plan Quick Log */}
          {activeWorkout && activeWorkout.dietMeals.length > 0 && (
            <div className="pt-3 border-t border-black/8 dark:border-white/10 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Coach-Assigned Meals (1-Tap Log)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeWorkout.dietMeals.map((m, idx) => (
                  <div
                    key={`${m.mealTime}-${idx}`}
                    className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/6 dark:border-white/8 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{m.title}</p>
                      <p className="text-[10px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                        {m.mealTime} · {Math.round(m.calories)} kcal
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddCoachMeal(m)}
                      className="h-7 px-2.5 rounded-lg bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      + Log
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SolidPanel>

        {/* Supplement Stack & Timing Guide with Direct Store Links */}
        <SolidPanel padding="md" className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Pill className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
              Supplement Stack Guide
            </h2>
            <Link
              to="/member/store"
              className="text-xs font-bold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              Store
            </Link>
          </div>

          <div className="space-y-2.5">
            {SUPPLEMENT_STACK_GUIDE.map((supp) => {
              const taken = completedSupplements.includes(supp.id);
              return (
                <div
                  key={supp.id}
                  className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleSupplement(supp.id)}
                      className="flex items-start gap-2.5 text-left cursor-pointer min-w-0"
                    >
                      <span
                        className={[
                          'mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                          taken
                            ? 'bg-[#82CB15] border-[#82CB15] text-[#0A0C10]'
                            : 'border-black/20 dark:border-white/20',
                        ].join(' ')}
                      >
                        {taken && <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={[
                            'text-xs font-bold',
                            taken ? 'line-through opacity-60' : '',
                          ].join(' ')}
                        >
                          {supp.name}
                        </p>
                        <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                          {supp.timing} · {supp.dosage}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pl-7">
                    <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                      {supp.benefit}
                    </p>
                    <Link
                      to={`/member/store?category=${encodeURIComponent(supp.storeCategoryHint)}`}
                      className="text-[11px] font-bold text-[#4D7C0F] dark:text-[#82CB15] hover:underline whitespace-nowrap shrink-0"
                    >
                      Restock →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </SolidPanel>
      </div>

      {/* Quick-Add Indian Foods Dialog */}
      <Dialog
        open={quickFoodOpen}
        onClose={() => setQuickFoodOpen(false)}
        title="Quick-Add Indian Foods"
        subtitle="1-tap macro logging tailored for Indian fitness diets"
      >
        <div className="space-y-3">
          <input
            type="search"
            value={foodSearch}
            onChange={(e) => setFoodSearch(e.target.value)}
            placeholder="Search paneer, roti, eggs, whey, chicken..."
            className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
          />
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredQuickFoods.map((food) => (
              <div
                key={food.id}
                className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] px-3 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{food.title}</p>
                  <p className="text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                    {food.calories} kcal · P {food.proteinG}g · C {food.carbsG}g · F {food.fatsG}g
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleQuickAddFood(food)}
                  className="h-8 px-3 rounded-lg bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer shrink-0"
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </div>
      </Dialog>

      {/* Custom Meal Dialog */}
      <Dialog
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        title="Log Custom Meal"
        subtitle={`Adding to ${selectedDate}`}
      >
        <form onSubmit={handleAddCustomMeal} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold">Meal Slot</label>
            <select
              value={mealSlot}
              onChange={(e) => setMealSlot(e.target.value as NutritionMealEntry['mealSlot'])}
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
            >
              {MEAL_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Meal / Food Name</label>
            <input
              type="text"
              required
              value={mealName}
              onChange={(e) => setMealName(e.target.value)}
              placeholder="e.g. Grilled Paneer Tikka + Salad"
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Calories</label>
              <input
                type="number"
                min={0}
                required
                value={mealCals}
                onChange={(e) => setMealCals(e.target.value)}
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Protein (g)</label>
              <input
                type="number"
                min={0}
                required
                value={mealProtein}
                onChange={(e) => setMealProtein(e.target.value)}
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Carbs (g)</label>
              <input
                type="number"
                min={0}
                required
                value={mealCarbs}
                onChange={(e) => setMealCarbs(e.target.value)}
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Fats (g)</label>
              <input
                type="number"
                min={0}
                required
                value={mealFats}
                onChange={(e) => setMealFats(e.target.value)}
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold cursor-pointer"
          >
            Save Meal to Log
          </button>
        </form>
      </Dialog>
    </div>
  );
}
