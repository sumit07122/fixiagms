import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoachPrompt,
  buildDevPreviewWorkout,
  buildWorkoutWhatsAppSummary,
  GeneratedWorkoutPlanSchema,
  GeneratePlanRequestSchema,
  getActiveWorkoutForMember,
  getWorkoutChecklistStorageKey,
  makeExerciseCompletionKey,
  parseCompletedKeys,
  sanitizePlanForFirestore,
  toggleExerciseCompletionKey,
} from './aiCoach.ts';
import type { WorkoutPlan } from '../types/schema.ts';

test('GeneratePlanRequestSchema validates valid member profile and rejects out-of-range inputs', () => {
  const valid = GeneratePlanRequestSchema.safeParse({
    memberName: 'Rohan Sharma',
    age: '28',
    gender: 'Male',
    weightKg: '74',
    heightCm: '176',
    goal: 'Body Recomp',
    experienceLevel: 'Intermediate',
    daysPerWeek: '4',
    dietPreference: 'Indian Non-Vegetarian',
    injuriesOrNotes: 'Mild left knee sensitivity on deep flexion',
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.daysPerWeek, 4);
    assert.equal(valid.data.age, 28);
  }

  const invalidDays = GeneratePlanRequestSchema.safeParse({
    memberName: 'Rohan',
    age: 28,
    gender: 'Male',
    weightKg: 74,
    heightCm: 176,
    goal: 'Fat Loss',
    experienceLevel: 'Beginner',
    daysPerWeek: 7, // only 3-6 allowed
    dietPreference: 'Indian Vegetarian',
  });
  assert.equal(invalidDays.success, false);
});

test('buildCoachPrompt includes dietPreference, daysPerWeek, and injury notes', () => {
  const prompt = buildCoachPrompt({
    memberName: 'Neha Kapoor',
    age: 26,
    gender: 'Female',
    weightKg: 62,
    heightCm: 165,
    goal: 'Fat Loss',
    experienceLevel: 'Beginner',
    daysPerWeek: 4,
    dietPreference: 'Indian Vegetarian',
    injuriesOrNotes: 'Lower back tightness',
  });

  assert.match(prompt, /Neha Kapoor/);
  assert.match(prompt, /4-day-per-week/);
  assert.match(prompt, /Indian Vegetarian/);
  assert.match(prompt, /Lower back tightness/);
});

test('sanitizePlanForFirestore clamps bounds and passes GeneratedWorkoutPlanSchema', () => {
  const preview = buildDevPreviewWorkout({
    tenantId: 'ten_1',
    memberId: 'mem_rohan',
    memberName: 'Rohan Sharma',
  });

  const parsed = GeneratedWorkoutPlanSchema.safeParse(preview);
  assert.equal(parsed.success, true);

  const sanitized = sanitizePlanForFirestore({
    ...preview,
    planTitle: 'A'.repeat(220),
    dailyCalories: 15000,
  });
  assert.equal(sanitized.planTitle.length, 160);
  assert.equal(sanitized.dailyCalories, 10000);
});

test('buildWorkoutWhatsAppSummary produces readable split and macro summary', () => {
  const preview = buildDevPreviewWorkout({
    tenantId: 'ten_1',
    memberId: 'mem_rohan',
    memberName: 'Rohan Sharma',
  });
  const text = buildWorkoutWhatsAppSummary(preview, 'Rohan Sharma', 'IronForge Club');
  assert.match(text, /IronForge Club/);
  assert.match(text, /2350 kcal/);
  assert.match(text, /Protein: 165g/);
  assert.match(text, /Day 1: Upper Body Push & Core/);
});

test('getActiveWorkoutForMember selects latest active plan for memberId', () => {
  const base = buildDevPreviewWorkout({
    tenantId: 'ten_1',
    memberId: 'mem_rohan',
    memberName: 'Rohan Sharma',
  });
  const olderInactive: WorkoutPlan = {
    ...base,
    id: 'w_old',
    isActive: false,
    createdAt: '2026-11-10T00:00:00.000Z',
  };
  const activeOlder: WorkoutPlan = {
    ...base,
    id: 'w_mid',
    planTitle: 'Older Active Plan',
    isActive: true,
    createdAt: '2026-11-20T00:00:00.000Z',
  };
  const activeNewer: WorkoutPlan = {
    ...base,
    id: 'w_new',
    planTitle: 'Latest Active Plan',
    isActive: true,
    createdAt: '2026-12-01T09:00:00.000Z',
  };

  const result = getActiveWorkoutForMember([olderInactive, activeOlder, activeNewer], 'mem_rohan');
  assert.equal(result?.id, 'w_new');
  assert.equal(getActiveWorkoutForMember([olderInactive], 'mem_rohan'), null);
});

test('exercise checklist helpers toggle and parse completion keys cleanly', () => {
  const storageKey = getWorkoutChecklistStorageKey('t1', 'm1', 'w1', '2026-12-01');
  assert.equal(storageKey, 'fixia-workout-done:t1:m1:w1:2026-12-01');

  const key = makeExerciseCompletionKey(0, 2);
  assert.equal(key, 'd0-e2');

  const added = toggleExerciseCompletionKey([], key);
  assert.deepEqual(added, ['d0-e2']);
  const removed = toggleExerciseCompletionKey(added, key);
  assert.deepEqual(removed, []);

  assert.deepEqual(parseCompletedKeys('["d0-e0","d0-e2"]'), ['d0-e0', 'd0-e2']);
  assert.deepEqual(parseCompletedKeys('not-json'), []);
});
