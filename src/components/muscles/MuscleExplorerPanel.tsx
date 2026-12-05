import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Dumbbell,
  Filter,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  EXERCISE_MAP,
  GYM_EQUIPMENT_PRESETS,
  MUSCLE_EXERCISES,
  MUSCLE_GROUP_CATEGORIES,
  MUSCLE_REGIONS,
  MUSCLE_REGION_MAP,
  SMART_SPLIT_TEMPLATES,
  filterExercises,
  generateSmartWorkoutSplit,
  getExerciseCountByMuscle,
  type AnatomyView,
  type ExerciseDifficulty,
  type ExerciseEquipment,
  type ExerciseType,
  type GeneratedSplitDay,
  type MuscleExercise,
  type MuscleGroupCategory,
  type MuscleRegionId,
  type SmartSplitId,
} from '../../data/muscleExercises';
import type { PersonalWorkout } from '../../types/schema';
import { InteractiveAnatomySvg } from './InteractiveAnatomySvg';
import { ExerciseMotionSvg } from './ExerciseMotionSvg';
import { Badge, Dialog, Drawer } from '../ui/LiquidGlass';

const EQUIPMENT_OPTIONS: readonly (ExerciseEquipment | 'All')[] = [
  'All',
  'Barbell',
  'Dumbbell',
  'Cable',
  'Machine',
  'Bodyweight',
  'Kettlebell',
];

const DIFFICULTY_OPTIONS: readonly (ExerciseDifficulty | 'All')[] = [
  'All',
  'Beginner',
  'Intermediate',
  'Advanced',
];

const TYPE_OPTIONS: readonly (ExerciseType | 'All')[] = [
  'All',
  'Compound',
  'Isolation',
  'Core',
];

interface MuscleExplorerPanelProps {
  personalWorkouts: PersonalWorkout[];
  onAddExerciseToWorkout: (exercise: MuscleExercise, targetWorkoutId?: string, newRoutineTitle?: string) => Promise<void>;
  onSaveGeneratedSplit?: (days: GeneratedSplitDay[]) => Promise<void>;
}

export function MuscleExplorerPanel({
  personalWorkouts,
  onAddExerciseToWorkout,
  onSaveGeneratedSplit,
}: MuscleExplorerPanelProps) {
  const [anatomyView, setAnatomyView] = useState<AnatomyView>('front');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleRegionId | null>('upper_chest');
  const [activeCategoryGroup, setActiveCategoryGroup] = useState<MuscleGroupCategory | 'All'>('All');

  // Exercise library filters
  const [searchQuery, setSearchQuery] = useState('');
  const [equipment, setEquipment] = useState<ExerciseEquipment | 'All'>('All');
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty | 'All'>('All');
  const [exerciseType, setExerciseType] = useState<ExerciseType | 'All'>('All');
  const [gymPresetId, setGymPresetId] = useState<string>('full_gym');
  const [showFilters, setShowFilters] = useState(false);

  // Smart Split Generator modal state
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [selectedSplitId, setSelectedSplitId] = useState<SmartSplitId>('ppl');
  const [splitEquipmentPresetId, setSplitEquipmentPresetId] = useState<string>('full_gym');
  const [savingSplit, setSavingSplit] = useState(false);

  // Exercise Detail Inspector state
  const [detailExercise, setDetailExercise] = useState<MuscleExercise | null>(null);
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(
    personalWorkouts[0]?.id ?? '__new__',
  );
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [addingBusy, setAddingBusy] = useState(false);

  const exerciseCounts = useMemo(() => getExerciseCountByMuscle(), []);

  const generatedSplitPreview = useMemo(() => {
    const preset =
      GYM_EQUIPMENT_PRESETS.find((p) => p.id === splitEquipmentPresetId) ??
      GYM_EQUIPMENT_PRESETS[0]!;
    return generateSmartWorkoutSplit(
      selectedSplitId,
      splitEquipmentPresetId === 'full_gym' ? null : preset.equipment,
    );
  }, [selectedSplitId, splitEquipmentPresetId]);

  const handleConfirmGenerateSplit = async () => {
    if (!onSaveGeneratedSplit || generatedSplitPreview.length === 0) return;
    setSavingSplit(true);
    try {
      await onSaveGeneratedSplit(generatedSplitPreview);
      setSplitModalOpen(false);
    } finally {
      setSavingSplit(false);
    }
  };

  const activeGymPreset = useMemo(
    () => GYM_EQUIPMENT_PRESETS.find((p) => p.id === gymPresetId) ?? GYM_EQUIPMENT_PRESETS[0]!,
    [gymPresetId],
  );

  const filteredExercises = useMemo(
    () =>
      filterExercises({
        muscleId: selectedMuscle,
        equipment,
        difficulty,
        exerciseType,
        availableEquipment:
          gymPresetId === 'full_gym' ? null : activeGymPreset.equipment,
        searchQuery,
      }),
    [selectedMuscle, equipment, difficulty, exerciseType, gymPresetId, activeGymPreset, searchQuery],
  );

  const selectedMeta = selectedMuscle ? MUSCLE_REGION_MAP[selectedMuscle] : null;

  const visibleQuickMuscles = useMemo(() => {
    if (activeCategoryGroup === 'All') return MUSCLE_REGIONS;
    return MUSCLE_REGIONS.filter((m) => m.category === activeCategoryGroup);
  }, [activeCategoryGroup]);

  const handleSelectMuscle = (muscleId: MuscleRegionId) => {
    setSelectedMuscle((prev) => (prev === muscleId ? null : muscleId));
    const meta = MUSCLE_REGION_MAP[muscleId];
    if (meta && !meta.views.includes(anatomyView)) {
      setAnatomyView(meta.primaryView);
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setEquipment('All');
    setDifficulty('All');
    setExerciseType('All');
    setGymPresetId('full_gym');
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    equipment !== 'All' ||
    difficulty !== 'All' ||
    exerciseType !== 'All' ||
    gymPresetId !== 'full_gym';

  const handleAddConfirm = async (exercise: MuscleExercise) => {
    setAddingBusy(true);
    try {
      const creatingNew = selectedRoutineId === '__new__' || personalWorkouts.length === 0;
      const fallbackTitle = `${MUSCLE_REGION_MAP[exercise.targetMuscle].category} Session`;
      await onAddExerciseToWorkout(
        exercise,
        creatingNew ? undefined : selectedRoutineId,
        creatingNew ? newRoutineTitle.trim() || fallbackTitle : undefined,
      );
      if (creatingNew) {
        setNewRoutineTitle('');
      }
    } finally {
      setAddingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Smart Split Quick-Launcher Banner */}
      {onSaveGeneratedSplit && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-[#82CB15]/25">
          <div className="flex items-start gap-3 min-w-0">
            <span className="h-10 w-10 rounded-2xl bg-[#82CB15]/15 border border-[#82CB15]/30 text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center justify-center shrink-0">
              <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
                1-Click Smart Split Generator
              </p>
              <p className="text-sm font-bold tracking-tight mt-0.5">
                Build a tailored Push/Pull/Legs, Upper/Lower, or Full-Body split
              </p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                Auto-matches your available gym equipment and saves directly to My Workouts — never touches your trainer program.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSplitModalOpen(true)}
            data-testid="open-smart-split-btn"
            className="h-11 px-4 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm shadow-[#82CB15]/25 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Generate Split
          </button>
        </div>
      )}

      {/* Main Split Stage: Interactive Anatomy (Left) + Exercise Library (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Anatomy Model Column */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
                Interactive Anatomy
              </p>
              <h3 className="font-display text-base font-bold tracking-tight">
                Select Target Muscle
              </h3>
            </div>

            {/* Smooth Front / Back View Toggle */}
            <div
              role="group"
              aria-label="Anatomy body orientation"
              className="inline-flex items-center rounded-xl bg-black/[0.06] dark:bg-white/[0.06] p-1"
            >
              <button
                type="button"
                onClick={() => setAnatomyView('front')}
                className={[
                  'h-8 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all',
                  anatomyView === 'front'
                    ? 'bg-[#82CB15] text-[#0A0C10] shadow-xs'
                    : 'text-[#525E56] dark:text-[#9AA39C]',
                ].join(' ')}
              >
                Front
              </button>
              <button
                type="button"
                onClick={() => setAnatomyView('back')}
                className={[
                  'h-8 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all',
                  anatomyView === 'back'
                    ? 'bg-[#82CB15] text-[#0A0C10] shadow-xs'
                    : 'text-[#525E56] dark:text-[#9AA39C]',
                ].join(' ')}
              >
                Back
              </button>
            </div>
          </div>

          {/* Interactive 3D Rotating SVG Canvas */}
          <div className="rounded-2xl bg-[#0A0E0C] border border-white/10 p-3 sm:p-4">
            <InteractiveAnatomySvg
              view={anatomyView}
              selectedMuscle={selectedMuscle}
              secondaryMuscles={detailExercise?.secondaryMuscles ?? []}
              onSelectMuscle={handleSelectMuscle}
              onToggleView={() => setAnatomyView((v) => (v === 'front' ? 'back' : 'front'))}
            />
          </div>

          {/* Selected Muscle Summary Bar */}
          {selectedMeta ? (
            <div className="rounded-2xl bg-[#82CB15]/10 border border-[#82CB15]/30 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#82CB15] shrink-0" />
                  <p className="text-sm font-bold truncate">{selectedMeta.name}</p>
                  <span className="text-[11px] font-mono text-[#4D7C0F] dark:text-[#82CB15] shrink-0">
                    {exerciseCounts[selectedMeta.id]} exercises
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMuscle(null)}
                  className="h-7 px-2.5 rounded-lg bg-black/[0.06] dark:bg-white/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <X className="h-3 w-3" />
                  All
                </button>
              </div>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                {selectedMeta.shortDescription}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 p-3.5 text-xs text-[#525E56] dark:text-[#9AA39C]">
              Showing all <strong className="text-[#0A0C10] dark:text-[#F5F7F5]">{MUSCLE_EXERCISES.length}</strong> exercises across 20 anatomical regions. Tap a muscle above or choose below to focus.
            </div>
          )}

          {/* Category Quick Selector (20 Muscle Regions Accessible on Mobile Touch) */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setActiveCategoryGroup('All')}
                className={[
                  'h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors',
                  activeCategoryGroup === 'All'
                    ? 'bg-[#0A0C10] dark:bg-[#F5F7F5] text-[#F5F7F5] dark:text-[#0A0C10]'
                    : 'text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/8',
                ].join(' ')}
              >
                All 20
              </button>
              {MUSCLE_GROUP_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCategoryGroup(cat);
                    if (cat === 'Back') {
                      setAnatomyView('back');
                      if (!selectedMuscle || !MUSCLE_REGION_MAP[selectedMuscle].views.includes('back')) {
                        setSelectedMuscle('lats');
                      }
                    } else if (cat === 'Chest' || cat === 'Core') {
                      setAnatomyView('front');
                    }
                  }}
                  className={[
                    'h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors',
                    activeCategoryGroup === cat
                      ? 'bg-[#0A0C10] dark:bg-[#F5F7F5] text-[#F5F7F5] dark:text-[#0A0C10]'
                      : 'text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/8',
                  ].join(' ')}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {visibleQuickMuscles.map((region) => {
                const active = selectedMuscle === region.id;
                return (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => handleSelectMuscle(region.id)}
                    className={[
                      'min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-semibold cursor-pointer transition-all border',
                      active
                        ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15] shadow-xs'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/8 dark:border-white/10 text-[#0A0C10] dark:text-[#F5F7F5] hover:border-[#82CB15]/45',
                    ].join(' ')}
                  >
                    {region.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Exercise Library & Filters Column */}
        <div className="lg:col-span-7 space-y-4">
          {/* Frosted Search & Filter Bar */}
          <div className="glass-chrome rounded-3xl p-3 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search exercises (e.g. Incline Press, RDL, Lat Pulldown)..."
                  aria-label="Search exercises"
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] text-sm placeholder:text-[#525E56] dark:placeholder:text-[#9AA39C] focus:outline-none focus:ring-2 focus:ring-[#82CB15]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                className={[
                  'h-11 px-3.5 rounded-2xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors',
                  showFilters || hasActiveFilters
                    ? 'bg-[#82CB15]/15 border-[#82CB15]/45 text-[#4D7C0F] dark:text-[#82CB15]'
                    : 'border-black/10 dark:border-white/12',
                ].join(' ')}
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filters</span>
              </button>
            </div>

            {/* Available Gym Equipment Quick Presets */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] shrink-0 mr-1">
                Gym Setup:
              </span>
              {GYM_EQUIPMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setGymPresetId(preset.id)}
                  className={[
                    'h-8 px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors',
                    gymPresetId === preset.id
                      ? 'bg-[#82CB15] text-[#0A0C10]'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#525E56] dark:text-[#9AA39C]',
                  ].join(' ')}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Expanded Multi-Facet Filters */}
            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-black/8 dark:border-white/10">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                    Equipment
                  </label>
                  <select
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value as ExerciseEquipment | 'All')}
                    className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-semibold"
                  >
                    {EQUIPMENT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'All' ? 'All Equipment' : opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                    Difficulty
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as ExerciseDifficulty | 'All')}
                    className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-semibold"
                  >
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'All' ? 'All Levels' : opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                    Exercise Type
                  </label>
                  <select
                    value={exerciseType}
                    onChange={(e) => setExerciseType(e.target.value as ExerciseType | 'All')}
                    className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-2.5 text-xs font-semibold"
                  >
                    {TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'All' ? 'All Types' : opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Results Header */}
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="text-xs font-semibold text-[#525E56] dark:text-[#9AA39C]">
              {selectedMeta ? `${selectedMeta.name} · ` : 'All Regions · '}
              <strong className="text-[#0A0C10] dark:text-[#F5F7F5]">
                {filteredExercises.length} exercise{filteredExercises.length === 1 ? '' : 's'}
              </strong>
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-bold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filters
              </button>
            )}
          </div>

          {/* Exercise Cards Grid */}
          {filteredExercises.length === 0 ? (
            <div className="glass-card rounded-3xl p-8 text-center space-y-2.5">
              <Dumbbell className="h-8 w-8 text-[#82CB15] mx-auto" />
              <p className="text-sm font-bold">No exercises match these filters</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Try switching the gym setup to Full Gym or clearing your difficulty/equipment filters.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="h-9 px-4 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer mt-1"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredExercises.map((ex) => {
                const targetMeta = MUSCLE_REGION_MAP[ex.targetMuscle];
                return (
                  <article
                    key={ex.id}
                    className="glass-card rounded-3xl p-3.5 flex flex-col justify-between gap-3 group hover:border-[#82CB15]/40 transition-all"
                  >
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setDetailExercise(ex)}
                        className="block w-full text-left cursor-pointer focus:outline-none"
                      >
                        <ExerciseMotionSvg
                          pattern={ex.movementPattern}
                          targetMuscle={ex.targetMuscle}
                          secondaryMuscles={ex.secondaryMuscles}
                          compact
                        />
                      </button>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                          <span className="text-[#4D7C0F] dark:text-[#82CB15]">
                            {targetMeta.name}
                          </span>
                          <span>
                            {ex.equipment} · {ex.difficulty}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDetailExercise(ex)}
                          className="block w-full text-left cursor-pointer"
                        >
                          <h4 className="text-sm font-bold leading-snug group-hover:text-[#4D7C0F] dark:group-hover:text-[#82CB15] transition-colors">
                            {ex.name}
                          </h4>
                        </button>

                        <p className="text-[11px] font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                          {ex.setsReps} · Rest {ex.restDuration} · {ex.exerciseType}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => setDetailExercise(ex)}
                        className="flex-1 h-10 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        Guide
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoutineId(personalWorkouts[0]?.id ?? '__new__');
                          setDetailExercise(ex);
                        }}
                        className="h-10 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Exercise Detail Inspector (Desktop Side Panel / Mobile Sheet) */}
      <Drawer
        open={Boolean(detailExercise)}
        onClose={() => setDetailExercise(null)}
        title={detailExercise?.name || 'Exercise Guide'}
        subtitle={
          detailExercise
            ? `${MUSCLE_REGION_MAP[detailExercise.targetMuscle].name} · ${detailExercise.equipment} · ${detailExercise.difficulty}`
            : undefined
        }
      >
        {detailExercise && (
          <div className="space-y-5 pb-4">
            {/* Large Animated SVG Movement Diagram */}
            <ExerciseMotionSvg
              pattern={detailExercise.movementPattern}
              targetMuscle={detailExercise.targetMuscle}
              secondaryMuscles={detailExercise.secondaryMuscles}
            />

            {/* Quick Spec Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="glass-card rounded-2xl p-2.5 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  Sets × Reps
                </p>
                <p className="text-xs font-mono font-bold mt-1 text-[#4D7C0F] dark:text-[#82CB15]">
                  {detailExercise.setsReps}
                </p>
              </div>
              <div className="glass-card rounded-2xl p-2.5 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  Rest
                </p>
                <p className="text-xs font-mono font-bold mt-1">{detailExercise.restDuration}</p>
              </div>
              <div className="glass-card rounded-2xl p-2.5 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  Type
                </p>
                <p className="text-xs font-bold mt-1">{detailExercise.exerciseType}</p>
              </div>
            </div>

            {/* Target & Secondary Muscles */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                Muscles Engaged
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="lime">
                  Target: {MUSCLE_REGION_MAP[detailExercise.targetMuscle].name}
                </Badge>
                {detailExercise.secondaryMuscles.map((secId) => (
                  <button
                    key={secId}
                    type="button"
                    onClick={() => {
                      handleSelectMuscle(secId);
                      setDetailExercise(null);
                    }}
                    className="rounded-lg px-2.5 py-0.5 text-[11px] font-semibold bg-[#20D477]/12 text-[#15803d] dark:text-[#20D477] border border-[#20D477]/30 cursor-pointer"
                  >
                    + {MUSCLE_REGION_MAP[secId].name}
                  </button>
                ))}
              </div>
            </div>

            {/* Starting Position */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold">Starting Position</p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                {detailExercise.startingPosition}
              </p>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="space-y-2">
              <p className="text-xs font-bold">Step-by-Step Execution</p>
              <ol className="space-y-2">
                {detailExercise.instructions.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    <span className="h-5 w-5 rounded-full bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Correct Technique */}
            <div className="rounded-2xl bg-[#82CB15]/10 border border-[#82CB15]/25 p-3.5 space-y-2">
              <p className="text-xs font-bold flex items-center gap-1.5 text-[#4D7C0F] dark:text-[#82CB15]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Correct Technique Cues
              </p>
              <ul className="space-y-1.5 text-xs text-[#0A0C10] dark:text-[#F5F7F5]">
                {detailExercise.correctTechnique.map((cue, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[#82CB15] shrink-0 mt-0.5" />
                    <span>{cue}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Common Mistakes & Safety */}
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-2">
              <p className="text-xs font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Common Mistakes to Avoid
              </p>
              <ul className="space-y-1 text-xs text-[#525E56] dark:text-[#9AA39C]">
                {detailExercise.commonMistakes.map((mistake, idx) => (
                  <li key={idx}>• {mistake}</li>
                ))}
              </ul>
              <div className="pt-2 border-t border-amber-500/20 flex items-start gap-2 text-xs text-[#0A0C10] dark:text-[#F5F7F5]">
                <ShieldCheck className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] shrink-0 mt-0.5" />
                <span>{detailExercise.safetyGuidance}</span>
              </div>
            </div>

            {/* Alternative Exercises */}
            {detailExercise.alternativeIds.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold">Alternative Exercises</p>
                <div className="flex flex-wrap gap-2">
                  {detailExercise.alternativeIds.map((altId) => {
                    const alt = EXERCISE_MAP[altId];
                    if (!alt) return null;
                    return (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => setDetailExercise(alt)}
                        className="h-9 px-3 rounded-xl glass-card text-xs font-semibold hover:border-[#82CB15]/50 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <span>{alt.name}</span>
                        <span className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">
                          ({alt.equipment})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add to My Personal Workout Module (never overwrites Trainer Program) */}
            <div className="glass-card rounded-2xl p-4 space-y-3 border-[#82CB15]/30">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#82CB15]" aria-hidden="true" />
                <p className="text-xs font-bold">Add to Personal Workout</p>
              </div>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                Saved strictly inside your Personal Workouts — your trainer-assigned plan stays untouched.
              </p>

              <select
                value={selectedRoutineId}
                onChange={(e) => setSelectedRoutineId(e.target.value)}
                aria-label="Choose personal workout routine"
                className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs font-semibold"
              >
                {personalWorkouts.map((pw) => (
                  <option key={pw.id} value={pw.id}>
                    {pw.title} ({pw.exercises.length} exercises)
                  </option>
                ))}
                <option value="__new__">+ Create New Personal Routine</option>
              </select>

              {(selectedRoutineId === '__new__' || personalWorkouts.length === 0) && (
                <input
                  type="text"
                  value={newRoutineTitle}
                  onChange={(e) => setNewRoutineTitle(e.target.value)}
                  maxLength={80}
                  placeholder={`e.g. ${MUSCLE_REGION_MAP[detailExercise.targetMuscle].category} Strength Day`}
                  className="w-full h-11 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs"
                />
              )}

              <button
                type="button"
                disabled={addingBusy}
                onClick={() => void handleAddConfirm(detailExercise)}
                className="w-full h-12 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-50 text-[#0A0C10] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[#82CB15]/25"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {addingBusy ? 'Adding...' : 'Add to My Workout'}
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Smart Split Generator Modal */}
      <Dialog
        open={splitModalOpen}
        onClose={() => setSplitModalOpen(false)}
        title="Smart Workout Split Generator"
        subtitle="Generate equipment-matched personal routines directly from the Muscle Explorer library"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SMART_SPLIT_TEMPLATES.map((tpl) => {
              const active = selectedSplitId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedSplitId(tpl.id)}
                  className={[
                    'rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
                    active
                      ? 'bg-[#82CB15]/12 border-[#82CB15] shadow-xs'
                      : 'border-black/10 dark:border-white/10 hover:border-[#82CB15]/45',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold">{tpl.name}</span>
                    <Badge tone={active ? 'lime' : 'neutral'}>{tpl.frequencyLabel}</Badge>
                  </div>
                  <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-1 leading-relaxed">
                    {tpl.summary}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] block">
              Available Gym Equipment
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GYM_EQUIPMENT_PRESETS.map((preset) => {
                const active = splitEquipmentPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSplitEquipmentPresetId(preset.id)}
                    className={[
                      'h-9 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-colors',
                      active
                        ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                        : 'border-black/10 dark:border-white/12 text-[#525E56] dark:text-[#9AA39C] hover:border-[#82CB15]/45',
                    ].join(' ')}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Generated Routine Preview */}
          <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
            {generatedSplitPreview.map((day, idx) => (
              <div
                key={day.title}
                className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs sm:text-sm font-bold">
                    Day {idx + 1}: {day.title}
                  </p>
                  <span className="text-[11px] font-mono text-[#4D7C0F] dark:text-[#82CB15] shrink-0">
                    {day.exercises.length} exercises
                  </span>
                </div>
                <div className="divide-y divide-black/6 dark:divide-white/6">
                  {day.exercises.map((ex) => (
                    <div
                      key={ex.id}
                      className="py-1.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium truncate">
                        {ex.name}
                        <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C] ml-1.5">
                          ({ex.equipment})
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C] shrink-0">
                        {ex.setsReps}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/8 dark:border-white/10">
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              Adds {generatedSplitPreview.length} personal routines · Trainer Plan remains separate.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSplitModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingSplit}
                onClick={() => void handleConfirmGenerateSplit()}
                data-testid="confirm-save-split-btn"
                className="h-10 px-4 rounded-xl bg-[#82CB15] hover:bg-[#73b610] disabled:opacity-50 text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {savingSplit ? 'Saving Split...' : `Save ${generatedSplitPreview.length} Routines`}
              </button>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
