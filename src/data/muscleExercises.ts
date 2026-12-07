export type MuscleGroupCategory =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Arms'
  | 'Core'
  | 'Lower Body';

export type AnatomyView = 'front' | 'back';

export type MuscleRegionId =
  | 'upper_chest'
  | 'middle_chest'
  | 'lower_chest'
  | 'upper_back'
  | 'lats'
  | 'traps'
  | 'lower_back'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'quadriceps'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors';

export type ExerciseEquipment =
  | 'Barbell'
  | 'Dumbbell'
  | 'Cable'
  | 'Machine'
  | 'Bodyweight'
  | 'Kettlebell';

export type ExerciseDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type ExerciseType = 'Compound' | 'Isolation' | 'Core' | 'Mobility';

export type MovementPattern =
  | 'incline_press'
  | 'flat_press'
  | 'decline_dip'
  | 'row'
  | 'pulldown'
  | 'shrug'
  | 'hinge'
  | 'overhead_press'
  | 'lateral_raise'
  | 'rear_fly'
  | 'curl'
  | 'tricep_ext'
  | 'wrist_curl'
  | 'crunch'
  | 'rotation'
  | 'squat'
  | 'leg_curl'
  | 'hip_thrust'
  | 'calf_raise'
  | 'adduction';

export interface MuscleRegionMeta {
  id: MuscleRegionId;
  name: string;
  category: MuscleGroupCategory;
  views: AnatomyView[];
  primaryView: AnatomyView;
  shortDescription: string;
  keyFunction: string;
}

export interface MuscleExercise {
  id: string;
  name: string;
  targetMuscle: MuscleRegionId;
  secondaryMuscles: MuscleRegionId[];
  equipment: ExerciseEquipment;
  difficulty: ExerciseDifficulty;
  exerciseType: ExerciseType;
  movementPattern: MovementPattern;
  setsReps: string;
  defaultSets: number;
  defaultReps: string;
  restDuration: string;
  startingPosition: string;
  instructions: string[];
  correctTechnique: string[];
  commonMistakes: string[];
  safetyGuidance: string;
  alternativeIds: string[];
}

export interface GymEquipmentPreset {
  id: string;
  label: string;
  equipment: ExerciseEquipment[];
}

export const GYM_EQUIPMENT_PRESETS: readonly GymEquipmentPreset[] = [
  {
    id: 'full_gym',
    label: 'Full Gym',
    equipment: ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell'],
  },
  {
    id: 'dumbbells_bodyweight',
    label: 'Dumbbells + Bodyweight',
    equipment: ['Dumbbell', 'Bodyweight'],
  },
  {
    id: 'cables_machines',
    label: 'Cables & Machines',
    equipment: ['Cable', 'Machine'],
  },
  {
    id: 'bodyweight_only',
    label: 'Bodyweight Only',
    equipment: ['Bodyweight'],
  },
] as const;

export const MUSCLE_GROUP_CATEGORIES: readonly MuscleGroupCategory[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Core',
  'Lower Body',
] as const;

export const MUSCLE_REGIONS: readonly MuscleRegionMeta[] = [
  // CHEST
  {
    id: 'upper_chest',
    name: 'Upper Chest',
    category: 'Chest',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Clavicular head of the pectoralis major running beneath the collarbone.',
    keyFunction: 'Drives upward-angled pressing and brings the arm across the upper torso.',
  },
  {
    id: 'middle_chest',
    name: 'Middle Chest',
    category: 'Chest',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Sternal fibers forming the main central thickness of the chest.',
    keyFunction: 'Primary horizontal pushing and adduction across the midline.',
  },
  {
    id: 'lower_chest',
    name: 'Lower Chest',
    category: 'Chest',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Costal fibers outlining the lower pectoral sweep.',
    keyFunction: 'Powers downward pressing paths, dips, and high-to-low cable convergence.',
  },
  // BACK
  {
    id: 'upper_back',
    name: 'Upper Back',
    category: 'Back',
    views: ['back'],
    primaryView: 'back',
    shortDescription: 'Rhomboids and middle trapezius stabilizing the shoulder blades.',
    keyFunction: 'Retracts the scapulae and supports strong upright posture during rows.',
  },
  {
    id: 'lats',
    name: 'Lats',
    category: 'Back',
    views: ['back', 'front'],
    primaryView: 'back',
    shortDescription: 'Latissimus dorsi spanning the broad outer sides of the mid and upper back.',
    keyFunction: 'Pulls the arms downward and back for vertical and horizontal pulling power.',
  },
  {
    id: 'traps',
    name: 'Traps',
    category: 'Back',
    views: ['back', 'front'],
    primaryView: 'back',
    shortDescription: 'Upper trapezius fibers connecting the neck, shoulders, and upper spine.',
    keyFunction: 'Elevates and stabilizes the shoulder girdle under heavy loads.',
  },
  {
    id: 'lower_back',
    name: 'Lower Back',
    category: 'Back',
    views: ['back'],
    primaryView: 'back',
    shortDescription: 'Erector spinae columns supporting lumbar extension and spinal bracing.',
    keyFunction: 'Keeps the spine neutral during hinges, squats, and loaded carries.',
  },
  // SHOULDERS
  {
    id: 'front_delts',
    name: 'Front Deltoids',
    category: 'Shoulders',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Anterior shoulder heads powering overhead presses and front raises.',
    keyFunction: 'Flexes the shoulder forward and assists all vertical pressing.',
  },
  {
    id: 'side_delts',
    name: 'Side Deltoids',
    category: 'Shoulders',
    views: ['front', 'back'],
    primaryView: 'front',
    shortDescription: 'Lateral deltoid caps responsible for shoulder width and abduction.',
    keyFunction: 'Raises the arms out to the sides away from the torso.',
  },
  {
    id: 'rear_delts',
    name: 'Rear Deltoids',
    category: 'Shoulders',
    views: ['back'],
    primaryView: 'back',
    shortDescription: 'Posterior shoulder fibers balancing pressing volume and shoulder alignment.',
    keyFunction: 'Extends the shoulder horizontally backward and aids external rotation.',
  },
  // ARMS
  {
    id: 'biceps',
    name: 'Biceps',
    category: 'Arms',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Long and short heads along the front of the upper arm.',
    keyFunction: 'Flexes the elbow and supinates the forearm during curls and chin-ups.',
  },
  {
    id: 'triceps',
    name: 'Triceps',
    category: 'Arms',
    views: ['back', 'front'],
    primaryView: 'back',
    shortDescription: 'Three-headed muscle making up the back of the upper arm.',
    keyFunction: 'Extends the elbow and locks out presses, dips, and pushdowns.',
  },
  {
    id: 'forearms',
    name: 'Forearms',
    category: 'Arms',
    views: ['front', 'back'],
    primaryView: 'front',
    shortDescription: 'Wrist flexors, extensors, and brachioradialis driving grip strength.',
    keyFunction: 'Stabilizes the wrist and anchors grip on bars, dumbbells, and pulls.',
  },
  // CORE
  {
    id: 'abs',
    name: 'Abs',
    category: 'Core',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Rectus abdominis bracing the anterior trunk from ribs to pelvis.',
    keyFunction: 'Flexes the trunk and resists unwanted lower-back extension.',
  },
  {
    id: 'obliques',
    name: 'Obliques',
    category: 'Core',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Internal and external side-core walls wrapping the waistline.',
    keyFunction: 'Controls trunk rotation, side bending, and anti-rotation stability.',
  },
  // LOWER BODY
  {
    id: 'quadriceps',
    name: 'Quadriceps',
    category: 'Lower Body',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Four-muscle anterior thigh group powering squats, lunges, and knee extension.',
    keyFunction: 'Extends the knee and stabilizes landing and standing force.',
  },
  {
    id: 'hamstrings',
    name: 'Hamstrings',
    category: 'Lower Body',
    views: ['back'],
    primaryView: 'back',
    shortDescription: 'Posterior thigh muscles bridging hip extension and knee flexion.',
    keyFunction: 'Drives hip hinges, sprinting mechanics, and controlled knee curls.',
  },
  {
    id: 'glutes',
    name: 'Glutes',
    category: 'Lower Body',
    views: ['back'],
    primaryView: 'back',
    shortDescription: 'Gluteus maximus, medius, and minimus — primary hip power generators.',
    keyFunction: 'Extends and stabilizes the hips during squats, thrusts, and lunges.',
  },
  {
    id: 'calves',
    name: 'Calves',
    category: 'Lower Body',
    views: ['back', 'front'],
    primaryView: 'back',
    shortDescription: 'Gastrocnemius and soleus along the lower posterior leg.',
    keyFunction: 'Plantar-flexes the ankle for walking, jumping, and lower-leg stability.',
  },
  {
    id: 'adductors',
    name: 'Adductors',
    category: 'Lower Body',
    views: ['front'],
    primaryView: 'front',
    shortDescription: 'Inner thigh stabilizers supporting squat depth and lateral hip control.',
    keyFunction: 'Draws the thighs inward and assists hip extension out of the bottom of a squat.',
  },
] as const;

export const MUSCLE_REGION_MAP: Record<MuscleRegionId, MuscleRegionMeta> = MUSCLE_REGIONS.reduce(
  (acc, region) => {
    acc[region.id] = region;
    return acc;
  },
  {} as Record<MuscleRegionId, MuscleRegionMeta>,
);

export const MUSCLE_EXERCISES: readonly MuscleExercise[] = [
  // CHEST — UPPER CHEST
  {
    id: 'incline-db-press',
    name: 'Incline Dumbbell Press',
    targetMuscle: 'upper_chest',
    secondaryMuscles: ['front_delts', 'triceps', 'middle_chest'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'incline_press',
    setsReps: '4 × 8–10',
    defaultSets: 4,
    defaultReps: '8–10',
    restDuration: '90s',
    startingPosition:
      'Set an adjustable bench to 30°. Plant both feet flat, brace your upper back into the pad, and hold dumbbells just outside upper-chest level with elbows angled at ~45°.',
    instructions: [
      'Inhale, pull your shoulder blades gently down and back, and unrack the dumbbells with stacked wrists.',
      'Press both dumbbells upward along a slight inward arc until elbows are nearly locked directly above the upper chest.',
      'Pause briefly at the top while keeping tension on the upper pecs.',
      'Lower slowly for 2–3 seconds until the dumbbells reach outer chest level with a comfortable stretch.',
    ],
    correctTechnique: [
      'Keep bench incline between 25° and 35° so the upper chest leads rather than the front delts.',
      'Maintain forearms vertical directly beneath the dumbbells throughout the descent.',
    ],
    commonMistakes: [
      'Setting the bench too steep (45°+), turning the lift into a front-delt press.',
      'Flaring elbows to 90° and bouncing weights off the bottom.',
    ],
    safetyGuidance:
      'Use dumbbells you can control smoothly to your thighs at the end of the set—avoid dropping weights sideways.',
    alternativeIds: ['low-to-high-cable-fly', 'incline-barbell-press'],
  },
  {
    id: 'low-to-high-cable-fly',
    name: 'Low-to-High Cable Fly',
    targetMuscle: 'upper_chest',
    secondaryMuscles: ['front_delts', 'middle_chest'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'incline_press',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Set both cable pulleys to the lowest slot, take a staggered stance one step forward, and hold handles with a soft bend in the elbows.',
    instructions: [
      'Lift your chest tall and draw the handles upward and inward in a wide hugging arc.',
      'Bring your hands together around upper-chest/collarbone height and squeeze for 1 full second.',
      'Return slowly along the exact same arc until you feel a controlled stretch across the upper pecs.',
    ],
    correctTechnique: [
      'Lock in a slight 15° elbow bend so the movement happens at the shoulder joint, not the elbows.',
      'Lead with the inner elbows rather than banging the handles together.',
    ],
    commonMistakes: [
      'Shrugging the shoulders up toward the ears at the top.',
      'Using excessive momentum by leaning back and forth.',
    ],
    safetyGuidance:
      'Choose a moderate weight that allows full control at the stretched bottom position without shoulder pinch.',
    alternativeIds: ['incline-db-press', 'incline-barbell-press'],
  },
  {
    id: 'incline-barbell-press',
    name: 'Incline Barbell Bench Press',
    targetMuscle: 'upper_chest',
    secondaryMuscles: ['front_delts', 'triceps'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'incline_press',
    setsReps: '4 × 6–8',
    defaultSets: 4,
    defaultReps: '6–8',
    restDuration: '120s',
    startingPosition:
      'Lie on a 30° incline rack, eyes aligned under the bar, gripping slightly wider than shoulder width with feet anchored firmly.',
    instructions: [
      'Unrack the bar and position it directly over your upper sternum with locked wrists.',
      'Lower the bar with control to touch the upper chest just below the collarbone.',
      'Drive feet into the floor and press upward to lockout without losing shoulder-blade stability.',
    ],
    correctTechnique: [
      'Keep wrists stacked over forearms—avoid letting the bar bend your wrists backward.',
      'Tuck elbows roughly 45° relative to your torso.',
    ],
    commonMistakes: [
      'Lowering the bar too low toward the mid-ribcage.',
      'Lifting hips off the seat during heavy repetitions.',
    ],
    safetyGuidance:
      'Always use safety spotter arms or a spotter when working near heavy working sets.',
    alternativeIds: ['incline-db-press', 'low-to-high-cable-fly'],
  },

  // CHEST — MIDDLE CHEST
  {
    id: 'flat-barbell-bench',
    name: 'Flat Barbell Bench Press',
    targetMuscle: 'middle_chest',
    secondaryMuscles: ['triceps', 'front_delts', 'upper_chest'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'flat_press',
    setsReps: '4 × 6–8',
    defaultSets: 4,
    defaultReps: '6–8',
    restDuration: '120s',
    startingPosition:
      'Lie flat with shoulder blades retracted into the bench, slight natural lower-back arch, feet planted flat, gripping the bar slightly wider than shoulder width.',
    instructions: [
      'Unrack and settle the bar directly above mid-chest.',
      'Inhale, brace your core, and lower the bar smoothly to the mid-sternum.',
      'Press forcefully upward and slightly back toward shoulder line until arms extend cleanly.',
    ],
    correctTechnique: [
      'Keep glutes and upper back in contact with the bench throughout every rep.',
      'Maintain a steady, controlled bar path with zero chest bounce.',
    ],
    commonMistakes: [
      'Bouncing the barbell off the sternum.',
      'Flaring elbows perpendicular to the torso.',
    ],
    safetyGuidance: 'Set safety rails at chest height or train with a spotter on challenging loads.',
    alternativeIds: ['flat-db-bench-press', 'machine-chest-press', 'standard-pushup'],
  },
  {
    id: 'flat-db-bench-press',
    name: 'Flat Dumbbell Bench Press',
    targetMuscle: 'middle_chest',
    secondaryMuscles: ['triceps', 'front_delts'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'flat_press',
    setsReps: '3 × 8–12',
    defaultSets: 3,
    defaultReps: '8–12',
    restDuration: '90s',
    startingPosition:
      'Sit on a flat bench with dumbbells resting on thighs, kick them smoothly into position as you lie back with feet planted.',
    instructions: [
      'Lower dumbbells alongside mid-chest with a 45° elbow angle.',
      'Feel a full chest stretch at the bottom while keeping forearms vertical.',
      'Press smoothly back up and slightly inward without clanging weights together.',
    ],
    correctTechnique: [
      'Move both arms symmetrically through the full pain-free range of motion.',
      'Keep shoulder blades pinned down to prevent shoulders rolling forward.',
    ],
    commonMistakes: [
      'Cutting depth short on heavier dumbbells.',
      'Dropping wrists inward or outward under load.',
    ],
    safetyGuidance:
      'Bring knees up to meet the dumbbells as you sit up safely at the end of the set.',
    alternativeIds: ['flat-barbell-bench', 'machine-chest-press', 'standard-pushup'],
  },
  {
    id: 'machine-chest-press',
    name: 'Seated Machine Chest Press',
    targetMuscle: 'middle_chest',
    secondaryMuscles: ['triceps', 'front_delts'],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'flat_press',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Adjust seat height so handles align horizontally with your mid-chest. Rest upper back and head comfortably against the pad.',
    instructions: [
      'Grip the handles firmly and press forward until elbows are softly extended.',
      'Squeeze the chest for a beat without letting your shoulders detach from the backrest.',
      'Return smoothly until the weight stack barely hovers before the next rep.',
    ],
    correctTechnique: [
      'Keep elbows slightly below shoulder height to protect the front shoulder capsule.',
      'Exhale steadily on the press and control the eccentric.',
    ],
    commonMistakes: [
      'Setting the seat too low so handles sit near the shoulders.',
      'Slamming the weight stack between repetitions.',
    ],
    safetyGuidance: 'Use the foot lever (if equipped) to start and finish smoothly without shoulder strain.',
    alternativeIds: ['flat-db-bench-press', 'standard-pushup'],
  },
  {
    id: 'standard-pushup',
    name: 'Strict Chest Push-Up',
    targetMuscle: 'middle_chest',
    secondaryMuscles: ['triceps', 'front_delts', 'abs'],
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'flat_press',
    setsReps: '3 × 12–20',
    defaultSets: 3,
    defaultReps: '12–20',
    restDuration: '60s',
    startingPosition:
      'Place hands slightly wider than shoulder width, stack shoulders over wrists, squeeze glutes and abs into a straight plank line.',
    instructions: [
      'Lower your chest smoothly toward the floor while elbows track back at ~45°.',
      'Pause lightly just above the floor while keeping your hips level.',
      'Drive through the palms to return to full lockout.',
    ],
    correctTechnique: [
      'Keep head neutral looking slightly ahead of your fingertips.',
      'Brace your core so the lower back never sags.',
    ],
    commonMistakes: [
      'Hips sagging toward the floor or piking upward.',
      'Half-reps that stop halfway down.',
    ],
    safetyGuidance: 'Elevate hands on a sturdy bench if you cannot hold a rigid plank line yet.',
    alternativeIds: ['flat-db-bench-press', 'machine-chest-press'],
  },

  // CHEST — LOWER CHEST
  {
    id: 'high-to-low-cable-crossover',
    name: 'High-to-Low Cable Crossover',
    targetMuscle: 'lower_chest',
    secondaryMuscles: ['middle_chest', 'front_delts'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'decline_dip',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Set both pulleys above head height, step forward into a balanced split stance, and lean slightly forward with soft elbows.',
    instructions: [
      'Sweep both handles downward and inward in front of your lower abdomen.',
      'Hold a crisp 1-second contraction across the lower pecs.',
      'Control the handles back up and wide until forearms align with the torso.',
    ],
    correctTechnique: [
      'Keep your torso angle steady—do not bob up and down.',
      'Press shoulders down away from your ears throughout the set.',
    ],
    commonMistakes: [
      'Turning the fly into a downward press by bending elbows excessively.',
      'Over-stretching shoulders behind the torso plane.',
    ],
    safetyGuidance: 'Step back toward the stack to set the weights down safely instead of letting arms yank backward.',
    alternativeIds: ['chest-focused-dips', 'decline-db-press'],
  },
  {
    id: 'chest-focused-dips',
    name: 'Forward-Lean Chest Dips',
    targetMuscle: 'lower_chest',
    secondaryMuscles: ['triceps', 'front_delts', 'middle_chest'],
    equipment: 'Bodyweight',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'decline_dip',
    setsReps: '3 × 8–12',
    defaultSets: 3,
    defaultReps: '8–12',
    restDuration: '90s',
    startingPosition:
      'Support yourself on parallel dip bars with arms locked, shoulders depressed, and torso angled forward ~25° with knees slightly bent behind you.',
    instructions: [
      'Lower slowly while maintaining the forward torso lean until upper arms reach parallel to the floor.',
      'Drive through the heels of your palms to press back up to a strong lockout.',
    ],
    correctTechnique: [
      'Keep shoulders packed down—never sink passively into the shoulder joints.',
      'Stop depth where your shoulder stays comfortable and stable.',
    ],
    commonMistakes: [
      'Dropping too deep beyond comfortable shoulder mobility.',
      'Swinging the legs for momentum.',
    ],
    safetyGuidance: 'Use an assisted dip machine or resistance band until you can perform 8 clean bodyweight reps.',
    alternativeIds: ['high-to-low-cable-crossover', 'decline-db-press'],
  },
  {
    id: 'decline-db-press',
    name: 'Decline Dumbbell Press',
    targetMuscle: 'lower_chest',
    secondaryMuscles: ['middle_chest', 'triceps'],
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'decline_dip',
    setsReps: '3 × 8–12',
    defaultSets: 3,
    defaultReps: '8–12',
    restDuration: '90s',
    startingPosition:
      'Lock legs securely on a slight decline bench (15–20°), lie back with dumbbells held outside the lower chest.',
    instructions: [
      'Press dumbbells straight up toward the ceiling above the lower sternum.',
      'Lower with control until elbows align gently below the bench surface.',
    ],
    correctTechnique: [
      'Keep wrists straight and elbows angled ~45° from your sides.',
    ],
    commonMistakes: [
      'Using an extreme decline angle that causes sliding or discomfort.',
    ],
    safetyGuidance: 'Have a partner hand you heavy dumbbells or use moderate loads you can place down cleanly.',
    alternativeIds: ['high-to-low-cable-crossover', 'chest-focused-dips'],
  },

  // BACK — UPPER BACK
  {
    id: 'chest-supported-row',
    name: 'Chest-Supported Dumbbell Row',
    targetMuscle: 'upper_back',
    secondaryMuscles: ['rear_delts', 'lats', 'biceps'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'row',
    setsReps: '4 × 10–12',
    defaultSets: 4,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Set an incline bench to 30°, lie chest-down with feet braced and dumbbells hanging straight below your shoulders.',
    instructions: [
      'Initiate by drawing shoulder blades together while rowing elbows out at ~45–60°.',
      'Pause at the top with upper back squeezed tightly.',
      'Lower slowly to a full scapular stretch at the bottom.',
    ],
    correctTechnique: [
      'Keep your chest glued to the bench pad to eliminate lower-back momentum.',
      'Pull with your elbows rather than curling your wrists.',
    ],
    commonMistakes: [
      'Jerking the chest off the pad on every rep.',
      'Shrugging shoulders toward the ears instead of squeezing the mid-back.',
    ],
    safetyGuidance: 'Keep neck neutral looking down at the bench front rather than craning upward.',
    alternativeIds: ['seated-wide-cable-row', 'barbell-bent-over-row'],
  },
  {
    id: 'seated-wide-cable-row',
    name: 'Seated Wide-Grip Cable Row',
    targetMuscle: 'upper_back',
    secondaryMuscles: ['rear_delts', 'lats', 'biceps'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'row',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Sit tall on a cable row bench with knees softly bent, holding a wide neutral or pronated bar with arms extended.',
    instructions: [
      'Pull the handle smoothly toward your lower chest while driving elbows wide and back.',
      'Squeeze the shoulder blades together for 1 second.',
      'Extend arms back with control, letting the shoulder blades protract slightly.',
    ],
    correctTechnique: [
      'Keep your torso upright and stable—avoid rocking far backward.',
    ],
    commonMistakes: [
      'Swinging the lower back to pull heavier weight.',
    ],
    safetyGuidance: 'Brace your abs before pulling the stack off the rest.',
    alternativeIds: ['chest-supported-row', 'barbell-bent-over-row'],
  },
  {
    id: 'barbell-bent-over-row',
    name: 'Barbell Bent-Over Row',
    targetMuscle: 'upper_back',
    secondaryMuscles: ['lats', 'lower_back', 'biceps'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'row',
    setsReps: '4 × 6–10',
    defaultSets: 4,
    defaultReps: '6–10',
    restDuration: '120s',
    startingPosition:
      'Stand hip-width apart, hinge at the hips to a ~45° torso angle with a flat braced spine, gripping the bar just outside shoulder width.',
    instructions: [
      'Pull the barbell cleanly toward your upper abdomen/lower ribcage.',
      'Hold briefly with shoulder blades retracted.',
      'Lower under full control without losing your braced hip hinge.',
    ],
    correctTechnique: [
      'Keep the bar close to your thighs throughout the rep.',
      'Maintain neutral spine alignment from head to tailbone.',
    ],
    commonMistakes: [
      'Rounding the lower back or standing progressively upright mid-set.',
    ],
    safetyGuidance: 'If lower-back fatigue limits your form, switch to the Chest-Supported Row.',
    alternativeIds: ['chest-supported-row', 'seated-wide-cable-row'],
  },

  // BACK — LATS
  {
    id: 'lat-pulldown',
    name: 'Wide-Grip Lat Pulldown',
    targetMuscle: 'lats',
    secondaryMuscles: ['biceps', 'upper_back', 'rear_delts'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'pulldown',
    setsReps: '4 × 8–12',
    defaultSets: 4,
    defaultReps: '8–12',
    restDuration: '90s',
    startingPosition:
      'Secure thighs snugly under the knee pad, grip the overhead bar slightly wider than shoulder width, and sit tall with a slight 10° lean back.',
    instructions: [
      'Depress your shoulders first, then drive your elbows straight down toward your hips.',
      'Bring the bar cleanly to upper-chest level and squeeze your lats.',
      'Control the bar all the way back up until your arms reach a full overhead stretch.',
    ],
    correctTechnique: [
      'Think of your hands as hooks—pull through the elbows.',
      'Keep your chest lifted toward the bar at the bottom.',
    ],
    commonMistakes: [
      'Leaning way back to turn it into a horizontal row.',
      'Pulling the bar behind the neck.',
    ],
    safetyGuidance: 'Always pull in front of the face to upper chest to keep shoulder joints safe.',
    alternativeIds: ['assisted-pullup', 'single-arm-db-row'],
  },
  {
    id: 'assisted-pullup',
    name: 'Strict Pull-Up',
    targetMuscle: 'lats',
    secondaryMuscles: ['biceps', 'upper_back', 'abs'],
    equipment: 'Bodyweight',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'pulldown',
    setsReps: '4 × 6–10',
    defaultSets: 4,
    defaultReps: '6–10',
    restDuration: '120s',
    startingPosition:
      'Hang from a pull-up bar slightly wider than shoulder width, legs straight or crossed neatly, core lightly braced.',
    instructions: [
      'Initiate by pulling shoulder blades down, then drive elbows toward your ribs.',
      'Pull until your chin clears the bar cleanly.',
      'Lower slowly for 2–3 seconds to a full controlled hang.',
    ],
    correctTechnique: [
      'Avoid kipping or kicking knees upward to clear the bar.',
    ],
    commonMistakes: [
      'Stopping half-way down instead of returning to full arm extension.',
    ],
    safetyGuidance: 'Use an assisted pull-up machine or heavy band to master full-range strict reps.',
    alternativeIds: ['lat-pulldown', 'single-arm-db-row'],
  },
  {
    id: 'single-arm-db-row',
    name: 'Single-Arm Dumbbell Lat Row',
    targetMuscle: 'lats',
    secondaryMuscles: ['upper_back', 'biceps', 'forearms'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'row',
    setsReps: '3 × 10–12 / side',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '60s',
    startingPosition:
      'Place one hand and knee on a flat bench, outside foot planted solidly, back flat, holding a dumbbell directly below your shoulder.',
    instructions: [
      'Sweep the dumbbell backward in an arc toward your hip pocket rather than straight up.',
      'Pause briefly with elbow tucked close to your ribs.',
      'Lower smoothly to a deep lat stretch.',
    ],
    correctTechnique: [
      'Keep hips square to the floor without twisting the torso open.',
    ],
    commonMistakes: [
      'Rowing vertically toward the armpit instead of sweeping back toward the hip.',
    ],
    safetyGuidance: 'Keep your supporting shoulder active—push the bench away gently to stay braced.',
    alternativeIds: ['lat-pulldown', 'assisted-pullup'],
  },

  // BACK — TRAPS
  {
    id: 'dumbbell-shrug',
    name: 'Dumbbell Shoulder Shrug',
    targetMuscle: 'traps',
    secondaryMuscles: ['forearms', 'upper_back'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'shrug',
    setsReps: '4 × 12–15',
    defaultSets: 4,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Stand tall holding dumbbells at your sides with arms straight, chest lifted, and neck relaxed.',
    instructions: [
      'Elevate your shoulders straight up and slightly back toward your ears.',
      'Hold the top peak squeeze for 1–2 full seconds.',
      'Lower slowly to a full stretch at the bottom.',
    ],
    correctTechnique: [
      'Move strictly vertically—do not roll your shoulders in circles.',
      'Keep elbows straight without bending your biceps.',
    ],
    commonMistakes: [
      'Using momentum or rolling the shoulders forward under heavy weight.',
      'Poking the chin forward during the squeeze.',
    ],
    safetyGuidance: 'Keep head aligned over the spine; use lifting straps if grip tires before traps.',
    alternativeIds: ['barbell-shrug', 'cable-face-pull'],
  },
  {
    id: 'barbell-shrug',
    name: 'Barbell Power Shrug',
    targetMuscle: 'traps',
    secondaryMuscles: ['forearms', 'upper_back'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Isolation',
    movementPattern: 'shrug',
    setsReps: '4 × 10–12',
    defaultSets: 4,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Unrack a barbell from thigh-height pins with a double-overhand grip just outside thigh width.',
    instructions: [
      'Stand tall with a braced core and shrug shoulders straight upward.',
      'Pause cleanly at the top contraction, then lower under complete control.',
    ],
    correctTechnique: [
      'Keep the bar gliding close to your front thighs with locked knees softened slightly.',
    ],
    commonMistakes: [
      'Bending arms to pull the bar up instead of elevating the scapulae.',
    ],
    safetyGuidance: 'Rack the bar directly onto waist-height pins rather than lowering it to the floor fatigued.',
    alternativeIds: ['dumbbell-shrug'],
  },

  // BACK — LOWER BACK
  {
    id: 'back-extension',
    name: '45° Back Extension',
    targetMuscle: 'lower_back',
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'hinge',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Adjust the thigh pad just below your hip crease so your pelvis hinges freely. Cross arms over chest or hold a light plate.',
    instructions: [
      'Hinge downward smoothly with a neutral spine until torso nears perpendicular to the floor.',
      'Contract your glutes and spinal erectors to lift your torso back into a straight line with your legs.',
      'Pause for 1 second at neutral alignment without hyperextending backward.',
    ],
    correctTechnique: [
      'Stop as soon as your body forms a straight line—do not arch past neutral.',
    ],
    commonMistakes: [
      'Swinging upward rapidly into excessive lumbar hyperextension.',
    ],
    safetyGuidance: 'Master bodyweight tempo cleanly before adding a weight plate.',
    alternativeIds: ['kettlebell-rdl', 'bird-dog-brace'],
  },
  {
    id: 'bird-dog-brace',
    name: 'Controlled Bird-Dog Extension',
    targetMuscle: 'lower_back',
    secondaryMuscles: ['abs', 'glutes'],
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    exerciseType: 'Core',
    movementPattern: 'hinge',
    setsReps: '3 × 10 / side',
    defaultSets: 3,
    defaultReps: '10 / side',
    restDuration: '45s',
    startingPosition:
      'Start on hands and knees with wrists beneath shoulders and knees beneath hips, spine completely neutral.',
    instructions: [
      'Brace your midsection and simultaneously extend your right arm forward and left leg straight back.',
      'Hold for 2 full seconds while keeping hips level to the floor.',
      'Return smoothly and alternate sides.',
    ],
    correctTechnique: [
      'Imagine balancing a glass of water across your lower back.',
    ],
    commonMistakes: [
      'Kicking the rear leg too high and arching the lower back.',
    ],
    safetyGuidance: 'Move deliberately—this drill builds spinal endurance and control without lumbar compression.',
    alternativeIds: ['back-extension'],
  },

  // SHOULDERS — FRONT DELTOIDS
  {
    id: 'seated-db-shoulder-press',
    name: 'Seated Dumbbell Shoulder Press',
    targetMuscle: 'front_delts',
    secondaryMuscles: ['side_delts', 'triceps', 'upper_chest'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'overhead_press',
    setsReps: '4 × 8–10',
    defaultSets: 4,
    defaultReps: '8–10',
    restDuration: '90s',
    startingPosition:
      'Sit on an upright bench (80–85°), brace your back against the pad, and hold dumbbells at ear level with elbows slightly forward in the scapular plane (~30°).',
    instructions: [
      'Press both dumbbells overhead until arms extend cleanly without locking violently.',
      'Lower slowly under control back to ear/chin height.',
    ],
    correctTechnique: [
      'Keep ribs stacked over pelvis—do not arch excessively away from the backrest.',
      'Angle elbows slightly forward rather than straight out to the sides.',
    ],
    commonMistakes: [
      'Flaring elbows completely straight back, stressing the shoulder joint.',
      'Using half range of motion at the top.',
    ],
    safetyGuidance: 'Control dumbbells down to your thighs safely after the final repetition.',
    alternativeIds: ['standing-barbell-ohp', 'cable-front-raise'],
  },
  {
    id: 'standing-barbell-ohp',
    name: 'Standing Barbell Overhead Press',
    targetMuscle: 'front_delts',
    secondaryMuscles: ['triceps', 'side_delts', 'abs'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'overhead_press',
    setsReps: '4 × 5–8',
    defaultSets: 4,
    defaultReps: '5–8',
    restDuration: '120s',
    startingPosition:
      'Stand hip-width apart with the barbell resting across your front shoulders, hands just outside shoulder width, glutes and abs squeezed tight.',
    instructions: [
      'Tuck your chin slightly back and press the bar straight upward in a vertical line.',
      'Once the bar clears your forehead, push your head gently through so the bar finishes directly over mid-foot.',
      'Lower smoothly back to the front-rack position.',
    ],
    correctTechnique: [
      'Squeeze glutes throughout the set to prevent lower-back leaning.',
    ],
    commonMistakes: [
      'Leaning far back into an incline press posture.',
    ],
    safetyGuidance: 'Start from rack hooks at collarbone height—never clean heavy loads sloppily from the floor.',
    alternativeIds: ['seated-db-shoulder-press', 'cable-front-raise'],
  },
  {
    id: 'cable-front-raise',
    name: 'Cable Rope Front Raise',
    targetMuscle: 'front_delts',
    secondaryMuscles: ['upper_chest', 'side_delts'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'overhead_press',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Stand facing away from a low cable pulley with a rope attachment held between your legs, chest tall and arms straight.',
    instructions: [
      'Raise both arms forward smoothly until hands reach shoulder height.',
      'Pause briefly, then lower under control back to thigh level.',
    ],
    correctTechnique: [
      'Keep torso still with zero backward hip swing.',
    ],
    commonMistakes: [
      'Swinging the weight up with lower-back momentum.',
    ],
    safetyGuidance: 'Keep shoulders depressed and avoid lifting above eye level if you feel any pinch.',
    alternativeIds: ['seated-db-shoulder-press'],
  },

  // SHOULDERS — SIDE DELTOIDS
  {
    id: 'db-lateral-raise',
    name: 'Dumbbell Lateral Raise',
    targetMuscle: 'side_delts',
    secondaryMuscles: ['traps', 'front_delts'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'lateral_raise',
    setsReps: '4 × 12–15',
    defaultSets: 4,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Stand tall holding light-to-moderate dumbbells at your sides with a soft 15° elbow bend and slight 10° forward lean.',
    instructions: [
      'Sweep the dumbbells out to the sides slightly forward of your body (~20° scapular plane) until arms reach shoulder height.',
      'Pause for half a second at the top with wrists level.',
      'Lower slowly for 2–3 seconds to keep continuous tension on the side delts.',
    ],
    correctTechnique: [
      'Think about pushing the weights outward toward the side walls rather than shrugging up.',
    ],
    commonMistakes: [
      'Using heavy weights that force torso swinging and trap takeover.',
      'Tilting thumbs downward aggressively at the top.',
    ],
    safetyGuidance: 'Keep hands level or thumbs very slightly up to maintain comfortable shoulder clearance.',
    alternativeIds: ['cable-lateral-raise'],
  },
  {
    id: 'cable-lateral-raise',
    name: 'Single-Arm Cable Lateral Raise',
    targetMuscle: 'side_delts',
    secondaryMuscles: ['traps', 'rear_delts'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'lateral_raise',
    setsReps: '3 × 12–15 / side',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '45s',
    startingPosition:
      'Stand sideways to a pulley set at wrist height, holding the handle with your outside hand.',
    instructions: [
      'Raise your arm smoothly out to shoulder height with a consistent cable line.',
      'Control the descent all the way back in front of your thigh.',
    ],
    correctTechnique: [
      'Setting the pulley around wrist/hip height gives smooth tension right from the bottom.',
    ],
    commonMistakes: [
      'Leaning dramatically away from the stack to hoist too much weight.',
    ],
    safetyGuidance: 'Use controlled tempo; side delts respond best to crisp form over heavy weight.',
    alternativeIds: ['db-lateral-raise'],
  },

  // SHOULDERS — REAR DELTOIDS
  {
    id: 'cable-face-pull',
    name: 'Rope Cable Face Pull',
    targetMuscle: 'rear_delts',
    secondaryMuscles: ['upper_back', 'traps'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'rear_fly',
    setsReps: '4 × 15–20',
    defaultSets: 4,
    defaultReps: '15–20',
    restDuration: '60s',
    startingPosition:
      'Set a rope attachment at upper-chest to eye height, grip with thumbs pointing back toward you, and step back into a balanced stance.',
    instructions: [
      'Pull the rope center toward your forehead/nose while spreading the handles apart.',
      'Rotate thumbs backward at the finish so forearms align vertically beside your ears.',
      'Pause 1 second, then extend smoothly back to the start.',
    ],
    correctTechnique: [
      'Lead with hands and wrists externally rotated so the rear delts and rotator cuff share the work.',
    ],
    commonMistakes: [
      'Letting elbows pull far behind the hands (internal rotation).',
      'Leaning back with bodyweight to move the stack.',
    ],
    safetyGuidance: 'Prioritize crisp external rotation and light-to-moderate resistance.',
    alternativeIds: ['reverse-pec-deck', 'incline-rear-delt-fly'],
  },
  {
    id: 'reverse-pec-deck',
    name: 'Reverse Pec Deck Fly',
    targetMuscle: 'rear_delts',
    secondaryMuscles: ['upper_back', 'traps'],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'rear_fly',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Sit facing the chest pad with handles adjusted all the way forward, gripping neutral handles at shoulder height.',
    instructions: [
      'Sweep arms outward and backward in a wide arc until elbows align with your torso.',
      'Hold briefly, then return slowly without letting the plates clank.',
    ],
    correctTechnique: [
      'Reach outward rather than pinching shoulder blades hard together right away so rear delts stay dominant.',
    ],
    commonMistakes: [
      'Pulling arms far behind the body and shrugging the neck.',
    ],
    safetyGuidance: 'Adjust seat height so hands stay level with your shoulder joints.',
    alternativeIds: ['cable-face-pull', 'incline-rear-delt-fly'],
  },
  {
    id: 'incline-rear-delt-fly',
    name: 'Chest-Supported Rear Delt Fly',
    targetMuscle: 'rear_delts',
    secondaryMuscles: ['upper_back'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'rear_fly',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Lie chest-down on a 30° incline bench holding light dumbbells hanging vertically underneath.',
    instructions: [
      'Raise dumbbells wide out to the sides with a soft elbow bend until arms align with shoulders.',
      'Lower smoothly with a 2-second count.',
    ],
    correctTechnique: ['Keep chest planted on the bench to eliminate momentum.'],
    commonMistakes: ['Swinging arms backward toward the hips instead of sweeping out wide.'],
    safetyGuidance: 'Start with lighter dumbbells to maintain pure posterior-shoulder tension.',
    alternativeIds: ['cable-face-pull', 'reverse-pec-deck'],
  },

  // ARMS — BICEPS
  {
    id: 'incline-db-curl',
    name: 'Incline Dumbbell Curl',
    targetMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'curl',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '60s',
    startingPosition:
      'Sit back on a 45° incline bench with arms hanging straight down behind your torso and palms facing forward.',
    instructions: [
      'Keep upper arms anchored beside your ribs as you curl both dumbbells smoothly upward.',
      'Squeeze the biceps firmly at the top without swinging elbows forward.',
      'Lower slowly until elbows extend completely into a deep stretch.',
    ],
    correctTechnique: [
      'Keep shoulders pressed gently back against the pad throughout the set.',
    ],
    commonMistakes: [
      'Driving elbows forward to cheat the top half of the curl.',
    ],
    safetyGuidance: 'Avoid hyperextending elbows violently at the bottom—stop cleanly at straight arms.',
    alternativeIds: ['ez-bar-curl', 'cable-rope-hammer-curl'],
  },
  {
    id: 'ez-bar-curl',
    name: 'Standing Barbell Curl',
    targetMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'Barbell',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'curl',
    setsReps: '3 × 8–12',
    defaultSets: 3,
    defaultReps: '8–12',
    restDuration: '75s',
    startingPosition:
      'Stand tall holding a barbell or EZ-bar at shoulder width with palms facing up and elbows tucked lightly by your sides.',
    instructions: [
      'Curl the bar smoothly up toward chest height while keeping your torso still.',
      'Squeeze at the top for 1 second, then lower slowly for 2–3 seconds.',
    ],
    correctTechnique: [
      'Keep wrists neutral—do not flex wrists backward or curl them inward.',
    ],
    commonMistakes: ['Swinging hips backward to heave the bar upward.'],
    safetyGuidance: 'If straight bars bother your wrists, use an EZ-curl bar or dumbbells.',
    alternativeIds: ['incline-db-curl', 'cable-rope-hammer-curl'],
  },
  {
    id: 'cable-rope-hammer-curl',
    name: 'Cable Rope Hammer Curl',
    targetMuscle: 'biceps',
    secondaryMuscles: ['forearms'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'curl',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Attach a rope to a low pulley, grip with thumbs pointing upward, and stand tall with elbows anchored.',
    instructions: [
      'Curl the rope upward keeping a neutral thumb-up grip throughout.',
      'Pause briefly at the top and lower smoothly against steady cable resistance.',
    ],
    correctTechnique: ['Keep elbows pinned to your sides from start to finish.'],
    commonMistakes: ['Leaning back on the final few reps.'],
    safetyGuidance: 'Control the return phase so the stack never jerks your shoulders forward.',
    alternativeIds: ['incline-db-curl', 'ez-bar-curl'],
  },

  // ARMS — TRICEPS
  {
    id: 'cable-tricep-pushdown',
    name: 'Cable Rope Triceps Pushdown',
    targetMuscle: 'triceps',
    secondaryMuscles: ['forearms'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'tricep_ext',
    setsReps: '4 × 10–15',
    defaultSets: 4,
    defaultReps: '10–15',
    restDuration: '60s',
    startingPosition:
      'Attach a rope to a high pulley, hinge very slightly forward, and pin your elbows comfortably against your ribs.',
    instructions: [
      'Extend your forearms smoothly downward while parting the rope ends gently at the bottom.',
      'Hold full elbow extension for 1 second to feel the triceps contract.',
      'Return smoothly until forearms pass slightly above parallel without elbows drifting forward.',
    ],
    correctTechnique: [
      'Lock upper arms in place—only the elbow joint should move.',
    ],
    commonMistakes: [
      'Using shoulders and bodyweight to lean over the rope.',
    ],
    safetyGuidance: 'Keep wrists neutral so the load transfers straight through the triceps.',
    alternativeIds: ['overhead-cable-tricep-ext', 'bench-tricep-dip'],
  },
  {
    id: 'overhead-cable-tricep-ext',
    name: 'Overhead Dumbbell Triceps Extension',
    targetMuscle: 'triceps',
    secondaryMuscles: ['abs'],
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    exerciseType: 'Isolation',
    movementPattern: 'tricep_ext',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Sit upright on a short-back bench holding one dumbbell overhead with both hands cupped under the top plate.',
    instructions: [
      'Keep elbows pointed upward and slightly forward as you lower the dumbbell behind your head into a deep stretch.',
      'Drive through the triceps to extend smoothly back overhead.',
    ],
    correctTechnique: [
      'Brace your ribs down so your lower back does not hyperextend.',
    ],
    commonMistakes: ['Flaring elbows wide apart on the descent.'],
    safetyGuidance: 'Use controlled weight and warm up your elbows with pushdowns first if needed.',
    alternativeIds: ['cable-tricep-pushdown', 'bench-tricep-dip'],
  },
  {
    id: 'bench-tricep-dip',
    name: 'Diamond Close-Grip Push-Up',
    targetMuscle: 'triceps',
    secondaryMuscles: ['middle_chest', 'front_delts', 'abs'],
    equipment: 'Bodyweight',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'tricep_ext',
    setsReps: '3 × 10–15',
    defaultSets: 3,
    defaultReps: '10–15',
    restDuration: '60s',
    startingPosition:
      'Assume a rigid plank position with hands placed close together directly under your chest.',
    instructions: [
      'Lower your chest smoothly toward your hands while keeping elbows tucked close to your body.',
      'Press powerfully back up to full triceps lockout.',
    ],
    correctTechnique: ['Keep hips level with shoulders throughout every rep.'],
    commonMistakes: ['Flaring elbows outward or letting hips drop.'],
    safetyGuidance: 'Widen hand spacing slightly if narrow wrists feel uncomfortable.',
    alternativeIds: ['cable-tricep-pushdown', 'overhead-cable-tricep-ext'],
  },

  // ARMS — FOREARMS
  {
    id: 'db-wrist-curl',
    name: 'Seated Dumbbell Wrist Curl',
    targetMuscle: 'forearms',
    secondaryMuscles: ['biceps'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'wrist_curl',
    setsReps: '3 × 15–20',
    defaultSets: 3,
    defaultReps: '15–20',
    restDuration: '45s',
    startingPosition:
      'Sit on a flat bench with forearms resting flat on your thighs, wrists extending just past your knees, palms facing up.',
    instructions: [
      'Let the dumbbells roll smoothly toward your fingertips for a controlled stretch.',
      'Curl your fingers and wrists upward cleanly and squeeze the forearm flexors.',
      'Lower slowly to repeat.',
    ],
    correctTechnique: ['Keep forearms glued to your thighs—isolate the wrist joint completely.'],
    commonMistakes: ['Bouncing rapidly with overly heavy weights.'],
    safetyGuidance: 'Use smooth high-rep control to condition wrists and tendons safely.',
    alternativeIds: ['farmers-carry-kb'],
  },
  {
    id: 'farmers-carry-kb',
    name: 'Heavy Farmer’s Walk Hold',
    targetMuscle: 'forearms',
    secondaryMuscles: ['traps', 'abs', 'obliques'],
    equipment: 'Kettlebell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'wrist_curl',
    setsReps: '3 × 30–40s',
    defaultSets: 3,
    defaultReps: '35s walk',
    restDuration: '60s',
    startingPosition:
      'Pick up a pair of heavy kettlebells or dumbbells with a flat back, standing tall with shoulders packed down.',
    instructions: [
      'Walk steadily in crisp, controlled steps with your torso upright and grip locked firmly.',
      'Set weights down by hinging at the hips with a neutral spine.',
    ],
    correctTechnique: ['Keep ribs down and avoid leaning side to side.'],
    commonMistakes: ['Letting shoulders round forward or rushing steps.'],
    safetyGuidance: 'Ensure a clear gym floor lane before beginning your carry.',
    alternativeIds: ['db-wrist-curl'],
  },

  // CORE — ABS
  {
    id: 'cable-kneeling-crunch',
    name: 'Kneeling Cable Crunch',
    targetMuscle: 'abs',
    secondaryMuscles: ['obliques'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Core',
    movementPattern: 'crunch',
    setsReps: '4 × 12–15',
    defaultSets: 4,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Kneel facing a high pulley with a rope held cleanly beside your temples and hips stacked upright over knees.',
    instructions: [
      'Exhale fully and curl your ribcage downward toward your pelvis by flexing the spine.',
      'Hold the peak abdominal contraction for 1 second.',
      'Return slowly under control until your upper torso is upright again.',
    ],
    correctTechnique: [
      'Keep your hips still—do not sit back onto your heels to pull the weight down.',
    ],
    commonMistakes: [
      'Hinging at the hips with a straight back instead of curling the ribcage down.',
    ],
    safetyGuidance: 'Keep hands fixed near your forehead rather than yanking on your neck.',
    alternativeIds: ['hanging-knee-raise', 'dead-bug-core'],
  },
  {
    id: 'hanging-knee-raise',
    name: 'Hanging Leg / Knee Raise',
    targetMuscle: 'abs',
    secondaryMuscles: ['obliques', 'forearms'],
    equipment: 'Bodyweight',
    difficulty: 'Intermediate',
    exerciseType: 'Core',
    movementPattern: 'crunch',
    setsReps: '3 × 10–15',
    defaultSets: 3,
    defaultReps: '10–15',
    restDuration: '60s',
    startingPosition:
      'Hang smoothly from a pull-up bar or captain’s chair with shoulders engaged and legs straight.',
    instructions: [
      'Lift knees (or straight legs) upward while curling your pelvis slightly toward your ribs.',
      'Lower slowly until legs hang steadily with zero swing.',
    ],
    correctTechnique: ['Posteriorly tilt your pelvis at the top to engage the abs, not just hip flexors.'],
    commonMistakes: ['Swinging uncontrollably between reps.'],
    safetyGuidance: 'Pause completely at the bottom of each rep to cancel any momentum.',
    alternativeIds: ['cable-kneeling-crunch', 'dead-bug-core'],
  },
  {
    id: 'dead-bug-core',
    name: 'Controlled Dead Bug',
    targetMuscle: 'abs',
    secondaryMuscles: ['obliques'],
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    exerciseType: 'Core',
    movementPattern: 'crunch',
    setsReps: '3 × 10 / side',
    defaultSets: 3,
    defaultReps: '10 / side',
    restDuration: '45s',
    startingPosition:
      'Lie on your back with arms pointed straight toward the ceiling and knees bent 90° over hips, gently pressing your lower back into the mat.',
    instructions: [
      'Exhale slowly as you extend your right arm overhead and straighten your left leg just above the floor.',
      'Return cleanly to start and switch sides while maintaining steady lower-back contact.',
    ],
    correctTechnique: ['Move slowly—stop lowering the leg if your lower back starts to arch off the mat.'],
    commonMistakes: ['Holding your breath or letting the ribcage flare upward.'],
    safetyGuidance: 'Ideal low-impact trunk bracing movement for all fitness levels.',
    alternativeIds: ['cable-kneeling-crunch', 'hanging-knee-raise'],
  },

  // CORE — OBLIQUES
  {
    id: 'cable-pallof-press',
    name: 'Cable Pallof Anti-Rotation Press',
    targetMuscle: 'obliques',
    secondaryMuscles: ['abs', 'glutes'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Core',
    movementPattern: 'rotation',
    setsReps: '3 × 12 / side',
    defaultSets: 3,
    defaultReps: '12 / side',
    restDuration: '45s',
    startingPosition:
      'Stand sideways to a chest-height cable handle, step out to create tension, and hold the handle centered against your sternum with knees slightly soft.',
    instructions: [
      'Exhale and press the handle straight out in front of your chest, resisting the cable pulling you sideways.',
      'Hold fully extended for 2 seconds with shoulders square.',
      'Pull back to your sternum under control and repeat.',
    ],
    correctTechnique: ['Keep hips, shoulders, and hands locked strictly straight ahead.'],
    commonMistakes: ['Letting the handle drift back toward the cable stack.'],
    safetyGuidance: 'Maintain even weight across both feet with soft knees.',
    alternativeIds: ['side-plank-hold', 'cable-woodchop'],
  },
  {
    id: 'side-plank-hold',
    name: 'Forearm Side Plank',
    targetMuscle: 'obliques',
    secondaryMuscles: ['abs', 'glutes'],
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    exerciseType: 'Core',
    movementPattern: 'rotation',
    setsReps: '3 × 30–45s / side',
    defaultSets: 3,
    defaultReps: '35s / side',
    restDuration: '45s',
    startingPosition:
      'Stack your elbow directly beneath your shoulder with legs extended and feet stacked or staggered.',
    instructions: [
      'Lift hips smoothly off the floor into a rigid diagonal line from head to heels.',
      'Breathe steadily while holding your waist high without rolling forward.',
    ],
    correctTechnique: ['Push the floor away firmly with your bottom forearm.'],
    commonMistakes: ['Letting the hips sag toward the mat.'],
    safetyGuidance: 'Bend the bottom knee for a scaled support variation if needed.',
    alternativeIds: ['cable-pallof-press', 'cable-woodchop'],
  },
  {
    id: 'cable-woodchop',
    name: 'High-to-Low Cable Woodchop',
    targetMuscle: 'obliques',
    secondaryMuscles: ['abs', 'side_delts'],
    equipment: 'Cable',
    difficulty: 'Intermediate',
    exerciseType: 'Core',
    movementPattern: 'rotation',
    setsReps: '3 × 12 / side',
    defaultSets: 3,
    defaultReps: '12 / side',
    restDuration: '60s',
    startingPosition:
      'Stand sideways to a high pulley, grip handle with both hands, arms extended diagonally up toward the stack.',
    instructions: [
      'Rotate smoothly through your torso and hips to pull the handle diagonally down across your opposite hip.',
      'Control the return back to the upper start position.',
    ],
    correctTechnique: ['Pivot the back foot slightly so knees stay comfortable during rotation.'],
    commonMistakes: ['Pulling strictly with bent arms instead of rotating the trunk.'],
    safetyGuidance: 'Use controlled speed—never yank rotation forcefully.',
    alternativeIds: ['cable-pallof-press', 'side-plank-hold'],
  },

  // LOWER BODY — QUADRICEPS
  {
    id: 'barbell-back-squat',
    name: 'Barbell Back Squat',
    targetMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'adductors', 'lower_back', 'abs'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'squat',
    setsReps: '4 × 6–8',
    defaultSets: 4,
    defaultReps: '6–8',
    restDuration: '150s',
    startingPosition:
      'Rest the barbell securely across your upper traps, step back to shoulder-width stance with toes angled slightly outward, and brace your core 360°.',
    instructions: [
      'Bend simultaneously at the knees and hips, descending smoothly until hip crease reaches at least parallel.',
      'Keep knees tracking cleanly over your mid-toes and chest balanced.',
      'Drive evenly through mid-foot to stand back tall.',
    ],
    correctTechnique: [
      'Maintain a stable tripod foot (big toe, little toe, heel planted).',
      'Take a fresh core brace before every repetition.',
    ],
    commonMistakes: [
      'Knees caving inward on the ascent.',
      'Heels lifting off the floor at depth.',
    ],
    safetyGuidance: 'Always squat inside a rack with safety bars positioned just below bottom depth.',
    alternativeIds: ['goblet-squat', 'leg-press-machine', 'bulgarian-split-squat'],
  },
  {
    id: 'goblet-squat',
    name: 'Dumbbell / Kettlebell Goblet Squat',
    targetMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'abs', 'adductors'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'squat',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '90s',
    startingPosition:
      'Hold a dumbbell or kettlebell vertically against your chest with elbows tucked down, feet shoulder-width apart.',
    instructions: [
      'Sit smoothly down between your knees while keeping your chest upright.',
      'Pause cleanly at comfortable full depth, then drive upward through mid-foot.',
    ],
    correctTechnique: ['Keep the weight snug against your sternum to balance your center of mass.'],
    commonMistakes: ['Letting elbows flare out and rounding the upper back forward.'],
    safetyGuidance: 'Excellent foundational squat before progressing to loaded barbells.',
    alternativeIds: ['barbell-back-squat', 'leg-press-machine'],
  },
  {
    id: 'leg-press-machine',
    name: '45° Machine Leg Press',
    targetMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'adductors'],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'squat',
    setsReps: '4 × 10–12',
    defaultSets: 4,
    defaultReps: '10–12',
    restDuration: '90s',
    startingPosition:
      'Sit firmly with lower back and glutes pressed into the seat pad, feet placed shoulder-width in the middle-lower section of the sled.',
    instructions: [
      'Unlock the safety stops and lower the sled smoothly until knees approach 90–100° without hips curling off the seat.',
      'Press through full feet back up to a soft (non-hyperextended) knee finish.',
    ],
    correctTechnique: ['Keep lower back glued flat to the pad throughout the entire range.'],
    commonMistakes: [
      'Locking knees backward forcefully at the top.',
      'Lowering so deep that the tailbone rolls off the seat.',
    ],
    safetyGuidance: 'Never push on your knees with your hands and always re-engage safety catches before exiting.',
    alternativeIds: ['barbell-back-squat', 'goblet-squat'],
  },
  {
    id: 'bulgarian-split-squat',
    name: 'Dumbbell Bulgarian Split Squat',
    targetMuscle: 'quadriceps',
    secondaryMuscles: ['glutes', 'adductors', 'hamstrings'],
    equipment: 'Dumbbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'squat',
    setsReps: '3 × 8–10 / leg',
    defaultSets: 3,
    defaultReps: '8–10 / leg',
    restDuration: '90s',
    startingPosition:
      'Stand ~2 feet in front of a bench, place rear laces lightly on the pad, and hold dumbbells at your sides.',
    instructions: [
      'Lower your back knee smoothly toward the floor with an upright torso and front knee tracking over toes.',
      'Drive firmly through the front foot to return to standing.',
    ],
    correctTechnique: ['Keep ~80% of your weight loaded on the front working leg.'],
    commonMistakes: ['Standing too close to the bench or letting the front heel pop up.'],
    safetyGuidance: 'Practice bodyweight first to dial in comfortable foot distance.',
    alternativeIds: ['goblet-squat', 'leg-press-machine'],
  },

  // LOWER BODY — HAMSTRINGS
  {
    id: 'barbell-rdl',
    name: 'Barbell Romanian Deadlift (RDL)',
    targetMuscle: 'hamstrings',
    secondaryMuscles: ['glutes', 'lower_back', 'forearms'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'hinge',
    setsReps: '4 × 8–10',
    defaultSets: 4,
    defaultReps: '8–10',
    restDuration: '120s',
    startingPosition:
      'Stand hip-width apart holding a barbell against your thighs, knees softly unlocked (~15°), lats engaged and spine neutral.',
    instructions: [
      'Push your hips straight backward while letting the barbell glide down along your thighs and upper shins.',
      'Stop as soon as your hips stop travelling backward and you feel a deep hamstring stretch (typically mid-shin).',
      'Drive hips smoothly forward to return upright without hyperextending the lower back.',
    ],
    correctTechnique: [
      'Maintain the exact same soft knee bend from start to finish.',
      'Keep the bar touching or hovering millimetres from your legs.',
    ],
    commonMistakes: [
      'Reaching lower by rounding the lumbar spine after hips stop moving.',
      'Letting the bar drift forward away from the shins.',
    ],
    safetyGuidance: 'Keep lats tight as if squeezing oranges in your armpits to lock the spine.',
    alternativeIds: ['kettlebell-rdl', 'seated-leg-curl'],
  },
  {
    id: 'seated-leg-curl',
    name: 'Seated Machine Leg Curl',
    targetMuscle: 'hamstrings',
    secondaryMuscles: ['calves'],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'leg_curl',
    setsReps: '4 × 10–15',
    defaultSets: 4,
    defaultReps: '10–15',
    restDuration: '75s',
    startingPosition:
      'Align your knee joint with the machine pivot, lock the lap pad snugly over your thighs, and rest ankles atop the lower roller.',
    instructions: [
      'Pull your heels cleanly downward and back underneath the seat.',
      'Pause for 1 second at peak contraction, then return slowly for 2–3 seconds to full extension.',
    ],
    correctTechnique: ['Keep thighs pinned flat under the lap pad so hips stay locked.'],
    commonMistakes: ['Using jerky momentum or cutting the extended stretch short.'],
    safetyGuidance: 'Adjust roller pad just above the Achilles tendon—not directly on the heel.',
    alternativeIds: ['barbell-rdl', 'kettlebell-rdl'],
  },
  {
    id: 'kettlebell-rdl',
    name: 'Dumbbell / Kettlebell RDL',
    targetMuscle: 'hamstrings',
    secondaryMuscles: ['glutes', 'lower_back'],
    equipment: 'Kettlebell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'hinge',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Stand hip-width holding kettlebells or dumbbells in front of thighs with braced core and soft knees.',
    instructions: [
      'Send hips straight back while keeping shoulders packed and weights hugging your legs.',
      'Drive hips forward smoothly to stand tall and squeeze glutes.',
    ],
    correctTechnique: ['Look a few feet ahead on the floor as you hinge to keep neck neutral.'],
    commonMistakes: ['Squatting down instead of hinging hips horizontally back.'],
    safetyGuidance: 'Stop lowering immediately before your lower back begins to flatten or round.',
    alternativeIds: ['barbell-rdl', 'seated-leg-curl'],
  },

  // LOWER BODY — GLUTES
  {
    id: 'barbell-hip-thrust',
    name: 'Barbell Hip Thrust',
    targetMuscle: 'glutes',
    secondaryMuscles: ['hamstrings', 'quadriceps', 'abs'],
    equipment: 'Barbell',
    difficulty: 'Intermediate',
    exerciseType: 'Compound',
    movementPattern: 'hip_thrust',
    setsReps: '4 × 8–12',
    defaultSets: 4,
    defaultReps: '8–12',
    restDuration: '120s',
    startingPosition:
      'Rest your upper back (bottom of shoulder blades) against a sturdy bench, place a padded barbell across your hip crease, and position feet so shins are vertical at the top.',
    instructions: [
      'Tuck your chin lightly forward, brace abs, and drive through full feet to lift hips until torso is parallel with the floor.',
      'Squeeze glutes hard for 1 full second at lockout.',
      'Lower hips smoothly with control before driving into the next rep.',
    ],
    correctTechnique: [
      'Keep ribs down and gaze forward so your lower back does not arch.',
    ],
    commonMistakes: [
      'Feet placed too far out (hamstring takeover) or too close (quad takeover).',
      'Throwing the head back on every repetition.',
    ],
    safetyGuidance: 'Always use a thick barbell pad across the hips and ensure the bench cannot slide backward.',
    alternativeIds: ['glute-bridge-bw', 'cable-glute-kickback'],
  },
  {
    id: 'glute-bridge-bw',
    name: 'Bodyweight Glute Bridge',
    targetMuscle: 'glutes',
    secondaryMuscles: ['hamstrings', 'abs'],
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'hip_thrust',
    setsReps: '3 × 15–20',
    defaultSets: 3,
    defaultReps: '15–20',
    restDuration: '45s',
    startingPosition:
      'Lie face-up on a mat with knees bent, feet flat hip-width apart about one hand-length from glutes.',
    instructions: [
      'Drive through heels and mid-foot to lift hips until knees, hips, and shoulders form a straight line.',
      'Hold a 2-second squeeze at the top, then lower slowly.',
    ],
    correctTechnique: ['Keep abs lightly braced so the movement comes from hip extension, not low-back arching.'],
    commonMistakes: ['Over-arching the ribcage high off the mat.'],
    safetyGuidance: 'Progress to single-leg bridges once 20 controlled reps feel effortless.',
    alternativeIds: ['barbell-hip-thrust', 'cable-glute-kickback'],
  },
  {
    id: 'cable-glute-kickback',
    name: 'Cable Glute Kickback',
    targetMuscle: 'glutes',
    secondaryMuscles: ['hamstrings'],
    equipment: 'Cable',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'hip_thrust',
    setsReps: '3 × 12–15 / leg',
    defaultSets: 3,
    defaultReps: '12–15 / leg',
    restDuration: '45s',
    startingPosition:
      'Attach an ankle strap to a low pulley, hold the cable upright for stability, and hinge slightly forward ~15°.',
    instructions: [
      'Extend your working leg smoothly backward and slightly outward while squeezing the glute.',
      'Pause at peak contraction without arching your lower back, then control back to start.',
    ],
    correctTechnique: ['Stop leg sweep as soon as glute reaches full contraction—avoid swinging your lower back.'],
    commonMistakes: ['Twisting the pelvis open or kicking rapidly with momentum.'],
    safetyGuidance: 'Keep standing knee softly bent for joint stability.',
    alternativeIds: ['barbell-hip-thrust', 'glute-bridge-bw'],
  },

  // LOWER BODY — CALVES
  {
    id: 'standing-calf-raise',
    name: 'Standing Calf Raise',
    targetMuscle: 'calves',
    secondaryMuscles: [],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'calf_raise',
    setsReps: '4 × 12–15',
    defaultSets: 4,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Stand with the balls of your feet securely on the edge of the calf block, legs straight with softly unlocked knees.',
    instructions: [
      'Lower heels slowly below the step into a deep 2-second stretched pause.',
      'Press powerfully through the balls of your feet all the way up onto peak tiptoes.',
      'Hold 1 second at the top, then lower slowly.',
    ],
    correctTechnique: [
      'Pause cleanly at the bottom to eliminate Achilles tendon bounce.',
    ],
    commonMistakes: [
      'Bouncing rapidly up and down through partial range of motion.',
    ],
    safetyGuidance: 'Keep ankles tracking straight over the big and second toes—avoid rolling outward.',
    alternativeIds: ['single-leg-bw-calf-raise'],
  },
  {
    id: 'single-leg-bw-calf-raise',
    name: 'Single-Leg Step Calf Raise',
    targetMuscle: 'calves',
    secondaryMuscles: [],
    equipment: 'Bodyweight',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'calf_raise',
    setsReps: '3 × 15 / leg',
    defaultSets: 3,
    defaultReps: '15 / leg',
    restDuration: '45s',
    startingPosition:
      'Stand on one foot on a stable step edge, resting one hand lightly on a rail for balance.',
    instructions: [
      'Lower your heel smoothly below step height and pause 1 second.',
      'Rise smoothly onto the ball of your foot as high as possible, then lower under control.',
    ],
    correctTechnique: ['Keep knee straight and move strictly through the ankle joint.'],
    commonMistakes: ['Rushing reps without reaching a full bottom stretch.'],
    safetyGuidance: 'Add a dumbbell in your free hand once 15 crisp reps feel comfortable.',
    alternativeIds: ['standing-calf-raise'],
  },

  // LOWER BODY — ADDUCTORS
  {
    id: 'machine-hip-adduction',
    name: 'Seated Hip Adduction Machine',
    targetMuscle: 'adductors',
    secondaryMuscles: ['glutes'],
    equipment: 'Machine',
    difficulty: 'Beginner',
    exerciseType: 'Isolation',
    movementPattern: 'adduction',
    setsReps: '3 × 12–15',
    defaultSets: 3,
    defaultReps: '12–15',
    restDuration: '60s',
    startingPosition:
      'Sit upright with back supported and inner knee pads opened to a comfortable pain-free stretch.',
    instructions: [
      'Draw both thighs smoothly inward until the pads meet cleanly in front.',
      'Pause for 1 second at full inner-thigh squeeze.',
      'Control the return back out to the starting stretch for 2–3 seconds.',
    ],
    correctTechnique: ['Keep hips grounded in the seat—do not rock forward to close the pads.'],
    commonMistakes: ['Setting the start angle too wide and slamming the pads shut.'],
    safetyGuidance: 'Warm up with a lighter first set so inner-thigh tendons adapt smoothly.',
    alternativeIds: ['sumo-goblet-squat', 'copenhagen-side-plank'],
  },
  {
    id: 'sumo-goblet-squat',
    name: 'Wide-Stance Sumo Dumbbell Squat',
    targetMuscle: 'adductors',
    secondaryMuscles: ['quadriceps', 'glutes'],
    equipment: 'Dumbbell',
    difficulty: 'Beginner',
    exerciseType: 'Compound',
    movementPattern: 'adduction',
    setsReps: '3 × 10–12',
    defaultSets: 3,
    defaultReps: '10–12',
    restDuration: '75s',
    startingPosition:
      'Take a wide stance with toes angled out ~35–40°, holding one heavy dumbbell vertically between your thighs.',
    instructions: [
      'Keep your torso tall as you drop hips straight down while actively pushing knees out in line with toes.',
      'Drive through full feet to stand tall, squeezing inner thighs and glutes together.',
    ],
    correctTechnique: ['Keep shoulders stacked over hips rather than tipping forward.'],
    commonMistakes: ['Knees collapsing inward on the way up.'],
    safetyGuidance: 'Choose a stance width where your hips feel open and knees track comfortably.',
    alternativeIds: ['machine-hip-adduction', 'copenhagen-side-plank'],
  },
  {
    id: 'copenhagen-side-plank',
    name: 'Modified Copenhagen Adductor Plank',
    targetMuscle: 'adductors',
    secondaryMuscles: ['obliques', 'abs'],
    equipment: 'Bodyweight',
    difficulty: 'Advanced',
    exerciseType: 'Core',
    movementPattern: 'adduction',
    setsReps: '3 × 20–30s / side',
    defaultSets: 3,
    defaultReps: '25s / side',
    restDuration: '60s',
    startingPosition:
      'Lie on your side beside a low bench with your top knee/inner calf resting on the bench and bottom elbow stacked under your shoulder.',
    instructions: [
      'Press your top inner knee downward into the bench to lift your hips and hover your bottom leg cleanly off the floor.',
      'Hold steady with straight body alignment, then lower slowly.',
    ],
    correctTechnique: ['Start with the bench supporting your knee (shorter lever) before progressing to ankle support.'],
    commonMistakes: ['Dropping the hips backward or holding breath.'],
    safetyGuidance: 'Stop immediately if you feel sharp groin pulling; shorten the lever to knee support.',
    alternativeIds: ['machine-hip-adduction', 'sumo-goblet-squat'],
  },
] as const;

export const EXERCISE_MAP: Record<string, MuscleExercise> = MUSCLE_EXERCISES.reduce(
  (acc, ex) => {
    acc[ex.id] = ex;
    return acc;
  },
  {} as Record<string, MuscleExercise>,
);

export interface ExerciseFilterState {
  muscleId?: MuscleRegionId | null;
  equipment?: ExerciseEquipment | 'All';
  difficulty?: ExerciseDifficulty | 'All';
  exerciseType?: ExerciseType | 'All';
  availableEquipment?: readonly ExerciseEquipment[] | null;
  searchQuery?: string;
}

export function getExercisesForMuscle(muscleId: MuscleRegionId): MuscleExercise[] {
  return MUSCLE_EXERCISES.filter((ex) => ex.targetMuscle === muscleId);
}

export function getExerciseCountByMuscle(): Record<MuscleRegionId, number> {
  const counts = {} as Record<MuscleRegionId, number>;
  for (const region of MUSCLE_REGIONS) {
    counts[region.id] = 0;
  }
  for (const ex of MUSCLE_EXERCISES) {
    counts[ex.targetMuscle] = (counts[ex.targetMuscle] ?? 0) + 1;
  }
  return counts;
}

export function filterExercises(filters: ExerciseFilterState): MuscleExercise[] {
  const q = (filters.searchQuery ?? '').trim().toLowerCase();
  return MUSCLE_EXERCISES.filter((ex) => {
    if (filters.muscleId && ex.targetMuscle !== filters.muscleId) {
      return false;
    }
    if (filters.equipment && filters.equipment !== 'All' && ex.equipment !== filters.equipment) {
      return false;
    }
    if (
      filters.difficulty &&
      filters.difficulty !== 'All' &&
      ex.difficulty !== filters.difficulty
    ) {
      return false;
    }
    if (
      filters.exerciseType &&
      filters.exerciseType !== 'All' &&
      ex.exerciseType !== filters.exerciseType
    ) {
      return false;
    }
    if (
      filters.availableEquipment &&
      filters.availableEquipment.length > 0 &&
      !filters.availableEquipment.includes(ex.equipment)
    ) {
      return false;
    }
    if (q) {
      const targetMeta = MUSCLE_REGION_MAP[ex.targetMuscle];
      const secondaryNames = ex.secondaryMuscles
        .map((id) => MUSCLE_REGION_MAP[id]?.name ?? id)
        .join(' ');
      const haystack = `${ex.name} ${targetMeta.name} ${targetMeta.category} ${secondaryNames} ${ex.equipment} ${ex.difficulty} ${ex.exerciseType}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export interface LoggedSetInput {
  reps: number;
  weightKg: number;
  completed: boolean;
}

export function computeLoggedVolumeKg(
  entries: ReadonlyArray<{ sets: ReadonlyArray<LoggedSetInput> }>,
): { totalVolumeKg: number; completedSets: number; totalSets: number } {
  let totalVolumeKg = 0;
  let completedSets = 0;
  let totalSets = 0;
  for (const entry of entries) {
    for (const s of entry.sets) {
      totalSets += 1;
      if (s.completed) {
        completedSets += 1;
        const safeReps = Math.max(0, Number.isFinite(s.reps) ? s.reps : 0);
        const safeWeight = Math.max(0, Number.isFinite(s.weightKg) ? s.weightKg : 0);
        totalVolumeKg += safeReps * safeWeight;
      }
    }
  }
  return {
    totalVolumeKg: Math.round(totalVolumeKg),
    completedSets,
    totalSets,
  };
}

export function extractUniqueMuscleGroups(
  muscleIds: ReadonlyArray<MuscleRegionId>,
): MuscleGroupCategory[] {
  const set = new Set<MuscleGroupCategory>();
  for (const id of muscleIds) {
    const meta = MUSCLE_REGION_MAP[id];
    if (meta) set.add(meta.category);
  }
  return Array.from(set);
}

export type SmartSplitId = 'ppl' | 'upper_lower' | 'full_body' | 'chest_back_legs_arms';

export interface SmartSplitDayTemplate {
  title: string;
  targetMuscles: readonly MuscleRegionId[];
}

export interface SmartSplitDefinition {
  id: SmartSplitId;
  name: string;
  frequencyLabel: string;
  summary: string;
  days: readonly SmartSplitDayTemplate[];
}

export interface GeneratedSplitDay {
  title: string;
  focusGroups: MuscleGroupCategory[];
  exercises: MuscleExercise[];
}

export const SMART_SPLIT_TEMPLATES: readonly SmartSplitDefinition[] = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    frequencyLabel: '3–6 Days / Week',
    summary: 'Balanced hypertrophy split separating pressing, pulling, and lower body days.',
    days: [
      {
        title: 'Push Day — Chest, Shoulders & Triceps',
        targetMuscles: ['upper_chest', 'middle_chest', 'front_delts', 'side_delts', 'triceps'],
      },
      {
        title: 'Pull Day — Back, Rear Delts & Biceps',
        targetMuscles: ['lats', 'upper_back', 'rear_delts', 'traps', 'biceps'],
      },
      {
        title: 'Legs & Core — Quads, Posterior Chain & Abs',
        targetMuscles: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abs'],
      },
    ],
  },
  {
    id: 'upper_lower',
    name: 'Upper / Lower Strength',
    frequencyLabel: '4 Days / Week',
    summary: 'High-efficiency athletic split hitting every major muscle group twice weekly.',
    days: [
      {
        title: 'Upper Body — Chest, Back, Delts & Arms',
        targetMuscles: ['upper_chest', 'lats', 'upper_back', 'side_delts', 'biceps', 'triceps'],
      },
      {
        title: 'Lower Body & Core — Quads, Glutes & Hams',
        targetMuscles: ['quadriceps', 'hamstrings', 'glutes', 'adductors', 'calves', 'obliques'],
      },
    ],
  },
  {
    id: 'full_body',
    name: '3-Day Full Body',
    frequencyLabel: '3 Days / Week',
    summary: 'Compound-driven sessions built for busy schedules and steady strength gains.',
    days: [
      {
        title: 'Full Body A — Squat, Push & Pull',
        targetMuscles: ['quadriceps', 'middle_chest', 'lats', 'side_delts', 'abs'],
      },
      {
        title: 'Full Body B — Hinge, Incline & Row',
        targetMuscles: ['hamstrings', 'upper_chest', 'upper_back', 'biceps', 'calves'],
      },
      {
        title: 'Full Body C — Glutes, Overhead & Arms',
        targetMuscles: ['glutes', 'front_delts', 'rear_delts', 'triceps', 'obliques'],
      },
    ],
  },
  {
    id: 'chest_back_legs_arms',
    name: '4-Day Hypertrophy Split',
    frequencyLabel: '4 Days / Week',
    summary: 'Dedicated muscle-focus sessions for maximum volume and mind-muscle connection.',
    days: [
      {
        title: 'Chest & Triceps Focus',
        targetMuscles: ['upper_chest', 'middle_chest', 'lower_chest', 'triceps'],
      },
      {
        title: 'Back & Biceps Focus',
        targetMuscles: ['lats', 'upper_back', 'lower_back', 'biceps', 'forearms'],
      },
      {
        title: 'Legs & Glutes Focus',
        targetMuscles: ['quadriceps', 'hamstrings', 'glutes', 'adductors', 'calves'],
      },
      {
        title: 'Shoulders & Core Focus',
        targetMuscles: ['front_delts', 'side_delts', 'rear_delts', 'traps', 'abs', 'obliques'],
      },
    ],
  },
] as const;

/**
 * Generates equipment-aware personal workout routines from the verified Muscle Explorer library.
 * Always prioritizes compound lifts first and avoids duplicate exercises within a session.
 */
export function generateSmartWorkoutSplit(
  splitId: SmartSplitId,
  availableEquipment?: readonly ExerciseEquipment[] | null,
): GeneratedSplitDay[] {
  const template =
    SMART_SPLIT_TEMPLATES.find((t) => t.id === splitId) ?? SMART_SPLIT_TEMPLATES[0]!;
  const allowedEquip =
    availableEquipment && availableEquipment.length > 0 ? new Set(availableEquipment) : null;

  return template.days.map((day) => {
    const usedIds = new Set<string>();
    const chosen: MuscleExercise[] = [];

    for (const muscleId of day.targetMuscles) {
      const matchingAll = MUSCLE_EXERCISES.filter((ex) => ex.targetMuscle === muscleId);
      const matchingEquip = allowedEquip
        ? matchingAll.filter((ex) => allowedEquip.has(ex.equipment))
        : matchingAll;
      const pool = matchingEquip.length > 0 ? matchingEquip : matchingAll;

      // Prefer compound movements first when picking from pool
      const sortedPool = [...pool].sort((a, b) => {
        if (a.exerciseType === 'Compound' && b.exerciseType !== 'Compound') return -1;
        if (b.exerciseType === 'Compound' && a.exerciseType !== 'Compound') return 1;
        return 0;
      });

      const pick = sortedPool.find((ex) => !usedIds.has(ex.id)) ?? sortedPool[0];
      if (pick && !usedIds.has(pick.id)) {
        usedIds.add(pick.id);
        chosen.push(pick);
      }
    }

    return {
      title: day.title,
      focusGroups: extractUniqueMuscleGroups(chosen.map((c) => c.targetMuscle)),
      exercises: chosen,
    };
  });
}

