import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLoggedVolumeKg,
  EXERCISE_MAP,
  extractUniqueMuscleGroups,
  filterExercises,
  generateSmartWorkoutSplit,
  getExerciseCountByMuscle,
  getExercisesForMuscle,
  GYM_EQUIPMENT_PRESETS,
  MUSCLE_EXERCISES,
  MUSCLE_REGION_MAP,
  MUSCLE_REGIONS,
  SMART_SPLIT_TEMPLATES,
} from '../src/data/muscleExercises';

test('defines all 20 required anatomical muscle regions across front and back views', () => {
  assert.equal(MUSCLE_REGIONS.length, 20);

  const frontRegions = MUSCLE_REGIONS.filter((r) => r.views.includes('front'));
  const backRegions = MUSCLE_REGIONS.filter((r) => r.views.includes('back'));

  assert.ok(frontRegions.length >= 10);
  assert.ok(backRegions.length >= 8);

  const requiredNames = [
    'Upper Chest',
    'Middle Chest',
    'Lower Chest',
    'Upper Back',
    'Lats',
    'Traps',
    'Lower Back',
    'Front Deltoids',
    'Side Deltoids',
    'Rear Deltoids',
    'Biceps',
    'Triceps',
    'Forearms',
    'Abs',
    'Obliques',
    'Quadriceps',
    'Hamstrings',
    'Glutes',
    'Calves',
    'Adductors',
  ];

  const actualNames = MUSCLE_REGIONS.map((r) => r.name);
  for (const name of requiredNames) {
    assert.ok(actualNames.includes(name), `Missing muscle region: ${name}`);
  }
});

test('provides at least 2 structured exercises for every single muscle region', () => {
  const counts = getExerciseCountByMuscle();

  for (const region of MUSCLE_REGIONS) {
    assert.ok(MUSCLE_REGION_MAP[region.id], `Missing region map entry for ${region.id}`);
    const matching = getExercisesForMuscle(region.id);
    assert.ok(matching.length >= 2, `Expected >=2 exercises for ${region.id}`);
    assert.equal(counts[region.id], matching.length);
  }
});

test('ensures every exercise has complete instructional guidance and valid alternativeIds', () => {
  assert.ok(MUSCLE_EXERCISES.length >= 40);

  for (const ex of MUSCLE_EXERCISES) {
    assert.equal(EXERCISE_MAP[ex.id], ex);
    assert.ok(MUSCLE_REGION_MAP[ex.targetMuscle]);
    assert.ok(ex.startingPosition.trim().length > 10);
    assert.ok(ex.instructions.length >= 2, `Expected >=2 instructions for ${ex.id}`);
    assert.ok(
      ex.correctTechnique.length >= 1 && ex.correctTechnique.every((t) => t.trim().length > 8),
      `Expected valid technique cues for ${ex.id}`,
    );
    assert.ok(
      ex.commonMistakes.length >= 1 && ex.commonMistakes.every((m) => m.trim().length > 8),
      `Expected valid common mistakes for ${ex.id}`,
    );
    assert.ok(ex.safetyGuidance.trim().length > 10);

    for (const sec of ex.secondaryMuscles) {
      assert.ok(MUSCLE_REGION_MAP[sec], `Invalid secondary muscle ${sec} on ${ex.id}`);
    }
    for (const altId of ex.alternativeIds) {
      assert.ok(EXERCISE_MAP[altId], `Invalid alternativeId ${altId} on ${ex.id}`);
    }
  }
});

test('filters exercises accurately by muscle, equipment, difficulty, type, gym preset, and search query', () => {
  const chestDumbbell = filterExercises({
    muscleId: 'upper_chest',
    equipment: 'Dumbbell',
  });
  assert.ok(chestDumbbell.length > 0);
  assert.ok(chestDumbbell.every((ex) => ex.equipment === 'Dumbbell'));

  const bodyweightPreset = GYM_EQUIPMENT_PRESETS.find((p) => p.id === 'bodyweight_only');
  assert.ok(bodyweightPreset);
  const bodyweightOnly = filterExercises({
    availableEquipment: bodyweightPreset.equipment,
  });
  assert.ok(bodyweightOnly.length > 0);
  assert.ok(bodyweightOnly.every((ex) => bodyweightPreset.equipment.includes(ex.equipment)));

  const searchMatches = filterExercises({
    searchQuery: 'face pull',
  });
  assert.ok(searchMatches.some((ex) => ex.name.toLowerCase().includes('face pull')));

  const beginnerCompounds = filterExercises({
    difficulty: 'Beginner',
    exerciseType: 'Compound',
  });
  assert.ok(beginnerCompounds.length > 0);
  assert.ok(
    beginnerCompounds.every((ex) => ex.difficulty === 'Beginner' && ex.exerciseType === 'Compound'),
  );
});

test('computes completed workout volume and unique muscle group categories accurately', () => {
  const summary = computeLoggedVolumeKg([
    {
      sets: [
        { reps: 10, weightKg: 25, completed: true },
        { reps: 10, weightKg: 25, completed: true },
        { reps: 8, weightKg: 30, completed: false },
      ],
    },
    {
      sets: [{ reps: 15, weightKg: 10, completed: true }],
    },
  ]);

  assert.equal(summary.totalVolumeKg, 650);
  assert.equal(summary.completedSets, 3);
  assert.equal(summary.totalSets, 4);

  const groups = extractUniqueMuscleGroups(['upper_chest', 'middle_chest', 'side_delts']);
  assert.ok(groups.includes('Chest'));
  assert.ok(groups.includes('Shoulders'));
  assert.equal(groups.length, 2);
});

test('generateSmartWorkoutSplit creates unique, equipment-aware routines for all split templates', () => {
  assert.equal(SMART_SPLIT_TEMPLATES.length, 4);

  const ppl = generateSmartWorkoutSplit('ppl');
  assert.equal(ppl.length, 3);
  for (const day of ppl) {
    assert.ok(day.exercises.length >= 4);
    assert.ok(day.focusGroups.length >= 1);
    const uniqueIds = new Set(day.exercises.map((e) => e.id));
    assert.equal(uniqueIds.size, day.exercises.length);
  }

  const dumbbellUpperLower = generateSmartWorkoutSplit('upper_lower', ['Dumbbell', 'Bodyweight']);
  assert.equal(dumbbellUpperLower.length, 2);
  const upperDay = dumbbellUpperLower[0]!;
  assert.ok(
    upperDay.exercises.some((ex) => ex.equipment === 'Dumbbell' || ex.equipment === 'Bodyweight'),
  );
});
