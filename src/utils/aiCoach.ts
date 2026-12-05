import { z } from 'zod';
import type {
  CoachGender,
  CoachGoal,
  DietPreference,
  ExperienceLevel,
  GeneratedWorkoutPlan,
  GenerateWorkoutPlanRequest,
  WorkoutPlan,
} from '../types/schema.js';
import { extractTimestampDate, formatLocalDateIso } from './gymOperations.js';

export const COACH_GOALS: readonly CoachGoal[] = [
  'Fat Loss',
  'Muscle Gain',
  'Body Recomp',
  'Strength & Conditioning',
] as const;

export const EXPERIENCE_LEVELS: readonly ExperienceLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
] as const;

export const DIET_PREFERENCES: readonly DietPreference[] = [
  'Indian Vegetarian',
  'Indian Non-Vegetarian',
  'Eggetarian',
  'Vegan',
  'Global Balanced',
] as const;

export const COACH_GENDERS: readonly CoachGender[] = ['Male', 'Female', 'Other'] as const;

export const DAYS_PER_WEEK_OPTIONS = [3, 4, 5, 6] as const;

export const GeneratePlanRequestSchema = z.object({
  memberName: z.string().trim().min(1, 'Member name is required').max(120),
  age: z.coerce.number().int().min(12, 'Age must be at least 12').max(100, 'Age must be 100 or under'),
  gender: z.enum(['Male', 'Female', 'Other']),
  weightKg: z.coerce.number().min(25, 'Weight must be at least 25 kg').max(300, 'Weight must be 300 kg or under'),
  heightCm: z.coerce.number().min(100, 'Height must be at least 100 cm').max(250, 'Height must be 250 cm or under'),
  goal: z.enum(['Fat Loss', 'Muscle Gain', 'Body Recomp', 'Strength & Conditioning']),
  experienceLevel: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  daysPerWeek: z.coerce.number().int().min(3).max(6),
  dietPreference: z.enum([
    'Indian Vegetarian',
    'Indian Non-Vegetarian',
    'Eggetarian',
    'Vegan',
    'Global Balanced',
  ]),
  injuriesOrNotes: z.string().trim().max(500).optional().default(''),
});

export const AiWorkoutExerciseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  sets: z.string().trim().min(1).max(40),
  reps: z.string().trim().min(1).max(60),
  rest: z.string().trim().min(1).max(40),
  notes: z.string().trim().max(240).default(''),
});

export const AiWorkoutDaySchema = z.object({
  dayLabel: z.string().trim().min(1).max(80),
  focus: z.string().trim().min(1).max(120),
  exercises: z.array(AiWorkoutExerciseSchema).min(1).max(15),
});

export const AiDietMealSchema = z.object({
  mealTime: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  items: z.array(z.string().trim().min(1).max(160)).min(1).max(12),
  calories: z.coerce.number().min(50).max(4000),
});

export const GeneratedWorkoutPlanSchema = z.object({
  planTitle: z.string().trim().min(2).max(160),
  dailyCalories: z.coerce.number().min(800).max(8000),
  macros: z.object({
    proteinG: z.coerce.number().min(0).max(1500),
    carbsG: z.coerce.number().min(0).max(2000),
    fatsG: z.coerce.number().min(0).max(1000),
  }),
  workoutDays: z.array(AiWorkoutDaySchema).min(1).max(14),
  dietMeals: z.array(AiDietMealSchema).min(1).max(12),
  coachTips: z.array(z.string().trim().min(1).max(240)).min(1).max(15),
});

export function buildCoachPrompt(input: GenerateWorkoutPlanRequest): string {
  const safeNotes = input.injuriesOrNotes?.trim() || 'None reported';
  return [
    `Create a personalized ${input.daysPerWeek}-day-per-week gym training split and daily nutrition plan for ${input.memberName}.`,
    '',
    'Member Profile:',
    `- Age: ${input.age} years`,
    `- Gender: ${input.gender}`,
    `- Weight: ${input.weightKg} kg`,
    `- Height: ${input.heightCm} cm`,
    `- Primary Goal: ${input.goal}`,
    `- Training Experience: ${input.experienceLevel}`,
    `- Training Frequency: ${input.daysPerWeek} days per week`,
    `- Diet Preference: ${input.dietPreference}`,
    `- Injuries / Equipment / Notes: ${safeNotes}`,
    '',
    'Programming Requirements:',
    `- Return exactly ${input.daysPerWeek} structured workoutDays (each with 4-6 practical gym exercises, clear sets, rep ranges, rest intervals, and concise form/injury-safe notes).`,
    '- Return 4-6 daily dietMeals tailored strictly to the dietPreference with realistic whole-food portions and calorie breakdown summing near dailyCalories.',
    '- Calculate realistic dailyCalories and macros (proteinG, carbsG, fatsG) aligned to weightKg and goal.',
    '- Provide 3-5 concise, actionable coachTips covering progressive overload, hydration, sleep, and injury awareness.',
  ].join('\n');
}

export function sanitizePlanForFirestore(plan: GeneratedWorkoutPlan): GeneratedWorkoutPlan {
  return {
    planTitle: plan.planTitle.trim().slice(0, 160),
    dailyCalories: Math.max(500, Math.min(10000, Math.round(plan.dailyCalories))),
    macros: {
      proteinG: Math.max(0, Math.min(1500, Math.round(plan.macros.proteinG))),
      carbsG: Math.max(0, Math.min(2000, Math.round(plan.macros.carbsG))),
      fatsG: Math.max(0, Math.min(1000, Math.round(plan.macros.fatsG))),
    },
    workoutDays: plan.workoutDays.slice(0, 14).map((day) => ({
      dayLabel: day.dayLabel.trim().slice(0, 80),
      focus: day.focus.trim().slice(0, 120),
      exercises: day.exercises.slice(0, 15).map((ex) => ({
        name: ex.name.trim().slice(0, 120),
        sets: ex.sets.trim().slice(0, 40),
        reps: ex.reps.trim().slice(0, 60),
        rest: ex.rest.trim().slice(0, 40),
        notes: (ex.notes || '').trim().slice(0, 240),
      })),
    })),
    dietMeals: plan.dietMeals.slice(0, 12).map((meal) => ({
      mealTime: meal.mealTime.trim().slice(0, 80),
      title: meal.title.trim().slice(0, 120),
      items: meal.items.slice(0, 12).map((item) => item.trim().slice(0, 160)),
      calories: Math.max(0, Math.min(5000, Math.round(meal.calories))),
    })),
    coachTips: plan.coachTips.slice(0, 15).map((tip) => tip.trim().slice(0, 240)),
  };
}

export function buildWorkoutWhatsAppSummary(
  plan: GeneratedWorkoutPlan,
  memberName: string,
  gymName: string,
): string {
  const splitLines = plan.workoutDays
    .map((day) => `• ${day.dayLabel}: ${day.focus} (${day.exercises.length} exercises)`)
    .join('\n');

  const mealLines = plan.dietMeals
    .slice(0, 5)
    .map((meal) => `• ${meal.mealTime} — ${meal.title} (~${Math.round(meal.calories)} kcal)`)
    .join('\n');

  return [
    `Hi ${memberName || 'there'}, here is your personalized training & nutrition plan from ${gymName || 'your coach'}:`,
    '',
    `*${plan.planTitle}*`,
    `Daily Target: ${Math.round(plan.dailyCalories)} kcal | Protein: ${Math.round(plan.macros.proteinG)}g | Carbs: ${Math.round(plan.macros.carbsG)}g | Fats: ${Math.round(plan.macros.fatsG)}g`,
    '',
    '*Weekly Training Split*',
    splitLines,
    '',
    '*Daily Meals*',
    mealLines,
    '',
    'Open your Member App -> Workouts tab to view full sets, reps, and track each exercise!',
  ].join('\n');
}

export function getActiveWorkoutForMember(
  workouts: WorkoutPlan[],
  memberId?: string | null,
): WorkoutPlan | null {
  if (!memberId) return null;
  const matching = workouts.filter((w) => w.memberId === memberId && w.isActive);
  if (matching.length === 0) return null;
  return [...matching].sort((a, b) => {
    const timeA = extractTimestampDate(a.createdAt)?.getTime() ?? 0;
    const timeB = extractTimestampDate(b.createdAt)?.getTime() ?? 0;
    return timeB - timeA;
  })[0];
}

export function getWorkoutChecklistStorageKey(
  tenantId: string,
  memberId: string,
  workoutId: string,
  dateIso: string = formatLocalDateIso(),
): string {
  return `fixia-workout-done:${tenantId}:${memberId}:${workoutId}:${dateIso}`;
}

export function makeExerciseCompletionKey(dayIndex: number, exerciseIndex: number): string {
  return `d${dayIndex}-e${exerciseIndex}`;
}

export function toggleExerciseCompletionKey(
  completedKeys: readonly string[],
  key: string,
): string[] {
  if (completedKeys.includes(key)) {
    return completedKeys.filter((item) => item !== key);
  }
  return [...completedKeys, key];
}

export function parseCompletedKeys(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function buildDevPreviewWorkout(params: {
  tenantId: string;
  memberId: string;
  memberUid?: string | null;
  memberName: string;
  createdAt?: string;
}): WorkoutPlan {
  return {
    id: `wrk_preview_${params.memberId}`,
    tenantId: params.tenantId,
    memberId: params.memberId,
    memberUid: params.memberUid ?? null,
    memberName: params.memberName,
    assignedByUid: 'dev-preview-trainer',
    planTitle: '4-Day Lean Recomp & Strength Split',
    dailyCalories: 2350,
    macros: {
      proteinG: 165,
      carbsG: 245,
      fatsG: 72,
    },
    goal: 'Body Recomp',
    experienceLevel: 'Intermediate',
    daysPerWeek: 4,
    dietPreference: 'Indian Non-Vegetarian',
    isActive: true,
    createdAt: params.createdAt ?? new Date().toISOString(),
    workoutDays: [
      {
        dayLabel: 'Day 1',
        focus: 'Upper Body Push & Core',
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: '4',
            reps: '8-10',
            rest: '90s',
            notes: 'Control the 2-second eccentric; keep shoulder blades tucked.',
          },
          {
            name: 'Incline Dumbbell Press',
            sets: '3',
            reps: '10-12',
            rest: '75s',
            notes: 'Set bench to 30 degrees for upper chest focus.',
          },
          {
            name: 'Seated Dumbbell Overhead Press',
            sets: '3',
            reps: '10',
            rest: '75s',
            notes: 'Avoid excessive lower back arch; brace core tight.',
          },
          {
            name: 'Cable Triceps Pushdown',
            sets: '3',
            reps: '12-15',
            rest: '60s',
            notes: 'Pin elbows to ribs and lock out cleanly.',
          },
          {
            name: 'Hanging Knee Raises',
            sets: '3',
            reps: '12-15',
            rest: '45s',
            notes: 'Curl pelvis upward without swinging momentum.',
          },
        ],
      },
      {
        dayLabel: 'Day 2',
        focus: 'Lower Body Quad & Glute Drive',
        exercises: [
          {
            name: 'Back Squat',
            sets: '4',
            reps: '6-8',
            rest: '120s',
            notes: 'Hit parallel depth; drive knees out over toes.',
          },
          {
            name: 'Romanian Deadlift',
            sets: '3',
            reps: '8-10',
            rest: '90s',
            notes: 'Hinge at hips and feel deep hamstring stretch.',
          },
          {
            name: 'Walking Dumbbell Lunges',
            sets: '3',
            reps: '12 / leg',
            rest: '60s',
            notes: 'Keep torso upright and push through front heel.',
          },
          {
            name: 'Standing Calf Raises',
            sets: '4',
            reps: '15',
            rest: '45s',
            notes: 'Pause 1 second at bottom stretch and top squeeze.',
          },
        ],
      },
      {
        dayLabel: 'Day 3',
        focus: 'Upper Body Pull & Rear Delts',
        exercises: [
          {
            name: 'Lat Pulldown (Wide Grip)',
            sets: '4',
            reps: '10-12',
            rest: '75s',
            notes: 'Drive elbows down toward hips; avoid leaning way back.',
          },
          {
            name: 'Chest-Supported Dumbbell Row',
            sets: '3',
            reps: '10-12',
            rest: '75s',
            notes: 'Squeeze mid-back at the top for 1 full beat.',
          },
          {
            name: 'Face Pulls',
            sets: '3',
            reps: '15',
            rest: '60s',
            notes: 'Pull rope toward forehead with high elbows.',
          },
          {
            name: 'Incline Dumbbell Biceps Curl',
            sets: '3',
            reps: '12',
            rest: '60s',
            notes: 'Keep shoulders pinned back throughout the set.',
          },
        ],
      },
      {
        dayLabel: 'Day 4',
        focus: 'Posterior Chain & Metabolic Conditioning',
        exercises: [
          {
            name: 'Trap Bar Deadlift',
            sets: '3',
            reps: '6',
            rest: '120s',
            notes: 'Neutral spine, push floor away with legs.',
          },
          {
            name: 'Bulgarian Split Squat',
            sets: '3',
            reps: '10 / leg',
            rest: '75s',
            notes: 'Use light-moderate dumbbells with full balance.',
          },
          {
            name: 'Seated Leg Curl',
            sets: '3',
            reps: '12',
            rest: '60s',
            notes: 'Control return phase smoothly.',
          },
          {
            name: 'Incline Treadmill Brisk Walk',
            sets: '1',
            reps: '15 mins',
            rest: '—',
            notes: '8% incline at 5.2 km/h Zone 2 heart rate.',
          },
        ],
      },
    ],
    dietMeals: [
      {
        mealTime: 'Breakfast · 8:00 AM',
        title: 'Masala Egg White Bhurji & Toast',
        items: [
          '4 egg whites + 1 whole egg scrambled with onion & spinach',
          '2 slices toasted multigrain bread',
          '1 cup black coffee or unsweetened green tea',
        ],
        calories: 440,
      },
      {
        mealTime: 'Lunch · 1:30 PM',
        title: 'Tandoori Chicken Bowl & Brown Rice',
        items: [
          '180g grilled chicken breast marinated in curd & spices',
          '150g cooked brown rice or 2 whole-wheat rotis',
          'Cucumber-tomato kachumber salad + 100g low-fat curd',
        ],
        calories: 680,
      },
      {
        mealTime: 'Pre-Workout · 5:00 PM',
        title: 'Banana & Whey Protein Shake',
        items: [
          '1 scoop whey isolate in 250ml chilled water',
          '1 medium banana + 10 soaked almonds',
        ],
        calories: 310,
      },
      {
        mealTime: 'Dinner · 8:30 PM',
        title: 'Paneer & Stir-Fried Veggies Bowl',
        items: [
          '150g low-fat paneer tikka',
          '200g sauteed broccoli, bell peppers & mushrooms (1 tsp olive oil)',
          '1 small jowar or wheat roti',
        ],
        calories: 590,
      },
      {
        mealTime: 'Night Recovery · 10:00 PM',
        title: 'Roasted Makhana & Chia Milk',
        items: [
          '200ml warm toned milk with 1 tsp chia seeds',
          '20g dry-roasted makhana',
        ],
        calories: 330,
      },
    ],
    coachTips: [
      'Add 2.5 kg to compound lifts once you complete the top end of your rep range cleanly for 2 sessions.',
      'Aim for 3.5–4L of water daily and keep 7+ hours of sleep for optimal muscle recovery.',
      'Hit 8,000–10,000 daily steps on rest days to keep body recomposition moving steadily.',
    ],
  };
}
