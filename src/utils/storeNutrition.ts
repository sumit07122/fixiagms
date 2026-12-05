import type {
  Attendance,
  Member,
  NutritionMealEntry,
  StoreCategory,
  StoreImagePreset,
  StoreItem,
  StoreOrder,
  StoreOrderItem,
} from '../types/schema.js';
import {
  computeMemberValidity,
  extractTimestampDate,
  getAttendanceDate,
} from './gymOperations.js';

export function slugifyCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'category';
}

export function generateStoreOrderCode(date: Date = new Date()): string {
  const yymmdd = `${String(date.getFullYear()).slice(-2)}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ORD-${yymmdd}-${rand}`;
}

export function calculateCartSubtotal(items: StoreOrderItem[]): number {
  return items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.unitPriceInr) || 0) * Math.max(0, Number(item.qty) || 0),
    0,
  );
}

export interface CartStockValidationResult {
  valid: boolean;
  error?: string;
}

export function validateStoreCartAgainstStock(
  cartItems: StoreOrderItem[],
  catalogItems: StoreItem[],
): CartStockValidationResult {
  if (cartItems.length === 0) {
    return { valid: false, error: 'Your cart is empty.' };
  }
  if (cartItems.length > 20) {
    return { valid: false, error: 'Maximum 20 distinct items per order.' };
  }
  const byId = new Map(catalogItems.map((c) => [c.id, c]));
  for (const line of cartItems) {
    const product = byId.get(line.itemId);
    if (!product || !product.isActive) {
      return { valid: false, error: `${line.name} is no longer available.` };
    }
    if (line.qty < 1 || !Number.isInteger(line.qty)) {
      return { valid: false, error: `Invalid quantity for ${product.name}.` };
    }
    if (line.qty > product.stockQty) {
      return {
        valid: false,
        error: `Only ${product.stockQty} left in stock for ${product.name}.`,
      };
    }
  }
  return { valid: true };
}

export interface StarterCategorySeed {
  id: string;
  name: string;
  slug: string;
  description: string;
  iconKey: StoreImagePreset;
  sortOrder: number;
}

export interface StarterItemSeed {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  brand: string;
  sku: string;
  variantLabel: string;
  description: string;
  nutritionHighlight: string;
  priceInr: number;
  mrpInr: number;
  stockQty: number;
  lowStockThreshold: number;
  imagePreset: StoreImagePreset;
  isFeatured: boolean;
}

export function buildStarterStoreCategories(): StarterCategorySeed[] {
  return [
    {
      id: 'cat-whey-proteins',
      name: 'Whey & Proteins',
      slug: 'whey-proteins',
      description: 'Whey isolate, concentrate, casein, and plant proteins',
      iconKey: 'whey',
      sortOrder: 1,
    },
    {
      id: 'cat-creatine-pre',
      name: 'Creatine & Pre-Workout',
      slug: 'creatine-pre-workout',
      description: 'Strength, pump, endurance, and electrolyte formulas',
      iconKey: 'creatine',
      sortOrder: 2,
    },
    {
      id: 'cat-gym-gear',
      name: 'Gym Gear & Shakers',
      slug: 'gym-gear-shakers',
      description: 'Insulated shakers, lifting straps, wrist wraps, and belts',
      iconKey: 'gear',
      sortOrder: 3,
    },
    {
      id: 'cat-apparel',
      name: 'Performance Apparel',
      slug: 'performance-apparel',
      description: 'Sweat-wicking tees, training shorts, and compression wear',
      iconKey: 'apparel',
      sortOrder: 4,
    },
  ];
}

export function buildStarterStoreItems(): StarterItemSeed[] {
  return [
    {
      id: 'item-whey-iso-2kg',
      categoryId: 'cat-whey-proteins',
      categoryName: 'Whey & Proteins',
      name: 'Gold Whey Isolate Protein',
      brand: 'Club Pro Nutrition',
      sku: 'FX-WHY-2KG',
      variantLabel: '2 kg · Double Rich Chocolate',
      description: 'Fast-absorbing cold-filtered whey isolate for lean muscle recovery with digestive enzymes.',
      nutritionHighlight: '26g Protein · 5.8g BCAA · 118 kcal',
      priceInr: 4499,
      mrpInr: 5299,
      stockQty: 14,
      lowStockThreshold: 4,
      imagePreset: 'whey',
      isFeatured: true,
    },
    {
      id: 'item-whey-conc-1kg',
      categoryId: 'cat-whey-proteins',
      categoryName: 'Whey & Proteins',
      name: 'Daily Raw Whey Concentrate',
      brand: 'Club Pro Nutrition',
      sku: 'FX-WHY-1KG',
      variantLabel: '1 kg · Belgian Cafe Mocha',
      description: 'Clean everyday whey blend ideal for post-workout shakes and high-protein oats.',
      nutritionHighlight: '24g Protein · 5.2g BCAA · 125 kcal',
      priceInr: 2299,
      mrpInr: 2699,
      stockQty: 18,
      lowStockThreshold: 5,
      imagePreset: 'whey',
      isFeatured: false,
    },
    {
      id: 'item-creatine-250g',
      categoryId: 'cat-creatine-pre',
      categoryName: 'Creatine & Pre-Workout',
      name: 'Micronized Creatine Monohydrate',
      brand: 'Club Pro Nutrition',
      sku: 'FX-CRE-250',
      variantLabel: '250g · Unflavoured (83 Servings)',
      description: 'Pure 200-mesh micronized creatine monohydrate to support strength output and power.',
      nutritionHighlight: '3g Pure Creatine · 0g Sugar',
      priceInr: 899,
      mrpInr: 1199,
      stockQty: 22,
      lowStockThreshold: 5,
      imagePreset: 'creatine',
      isFeatured: true,
    },
    {
      id: 'item-preworkout-300g',
      categoryId: 'cat-creatine-pre',
      categoryName: 'Creatine & Pre-Workout',
      name: 'Apex Focus Pre-Workout',
      brand: 'Club Pro Nutrition',
      sku: 'FX-PRE-300',
      variantLabel: '300g · Electric Lime (30 Servings)',
      description: 'Balanced L-Citrulline, Beta-Alanine, and 200mg natural caffeine for clean training focus.',
      nutritionHighlight: '6g Citrulline · 200mg Caffeine · Zero Crash',
      priceInr: 1499,
      mrpInr: 1899,
      stockQty: 11,
      lowStockThreshold: 4,
      imagePreset: 'creatine',
      isFeatured: true,
    },
    {
      id: 'item-steel-shaker',
      categoryId: 'cat-gym-gear',
      categoryName: 'Gym Gear & Shakers',
      name: 'Matte Insulated Steel Shaker',
      brand: 'Fixia Gear',
      sku: 'FX-SHK-700',
      variantLabel: '700 ml · Matte Obsidian',
      description: 'Double-wall stainless steel shaker with leak-proof lock lid and quiet mixing grid.',
      nutritionHighlight: 'BPA-Free · Keeps Cold 12 Hours',
      priceInr: 999,
      mrpInr: 1299,
      stockQty: 16,
      lowStockThreshold: 4,
      imagePreset: 'gear',
      isFeatured: true,
    },
    {
      id: 'item-wrist-wraps',
      categoryId: 'cat-gym-gear',
      categoryName: 'Gym Gear & Shakers',
      name: 'Heavy-Duty Lifting Straps & Wraps',
      brand: 'Fixia Gear',
      sku: 'FX-WRP-PRO',
      variantLabel: 'Pair · Reinforced Thumb Loop',
      description: 'Competition-grade wrist stability and cotton grip straps for heavy deadlifts and presses.',
      nutritionHighlight: '18-Inch Wrap · Anti-Slip Grip',
      priceInr: 749,
      mrpInr: 999,
      stockQty: 12,
      lowStockThreshold: 3,
      imagePreset: 'gear',
      isFeatured: false,
    },
    {
      id: 'item-compression-tee',
      categoryId: 'cat-apparel',
      categoryName: 'Performance Apparel',
      name: 'AeroDry Training Compression Tee',
      brand: 'Fixia Athletics',
      sku: 'FX-TEE-BLK',
      variantLabel: 'Sizes S / M / L / XL · Charcoal',
      description: '4-way stretch breathable performance knit designed for intense strength and HIIT blocks.',
      nutritionHighlight: 'Quick-Dry Mesh · Anti-Odour Weave',
      priceInr: 1199,
      mrpInr: 1499,
      stockQty: 15,
      lowStockThreshold: 4,
      imagePreset: 'apparel',
      isFeatured: false,
    },
    {
      id: 'item-protein-bars-6pk',
      categoryId: 'cat-whey-proteins',
      categoryName: 'Whey & Proteins',
      name: 'Dark Cocoa Protein Bars (Box of 6)',
      brand: 'Club Pro Nutrition',
      sku: 'FX-BAR-06',
      variantLabel: '6 × 60g · Almond Crunch',
      description: 'Convenient grab-and-go desk snack with real almonds and zero added refined sugar.',
      nutritionHighlight: '20g Protein · 5g Fiber · 210 kcal',
      priceInr: 649,
      mrpInr: 780,
      stockQty: 20,
      lowStockThreshold: 5,
      imagePreset: 'whey',
      isFeatured: false,
    },
  ];
}

export interface QuickIndianFood {
  id: string;
  title: string;
  serving: string;
  mealSlot: NutritionMealEntry['mealSlot'];
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
  dietTag: 'Veg' | 'Egg' | 'Non-Veg';
}

export const INDIAN_QUICK_FOODS: readonly QuickIndianFood[] = [
  {
    id: 'qf-whey',
    title: '1 Scoop Whey Protein in Water',
    serving: '33g scoop',
    mealSlot: 'Post-Workout',
    calories: 125,
    proteinG: 25,
    carbsG: 3,
    fatsG: 1,
    dietTag: 'Veg',
  },
  {
    id: 'qf-paneer',
    title: 'Low-Fat Paneer Bhurji + 2 Phulkas',
    serving: '150g paneer',
    mealSlot: 'Lunch',
    calories: 440,
    proteinG: 32,
    carbsG: 42,
    fatsG: 15,
    dietTag: 'Veg',
  },
  {
    id: 'qf-chicken',
    title: 'Grilled Chicken Breast + Brown Rice',
    serving: '180g chicken + 1 cup rice',
    mealSlot: 'Lunch',
    calories: 480,
    proteinG: 46,
    carbsG: 48,
    fatsG: 8,
    dietTag: 'Non-Veg',
  },
  {
    id: 'qf-eggs',
    title: '4 Egg Whites + 2 Whole Eggs Omelette',
    serving: '6 eggs + veggies',
    mealSlot: 'Breakfast',
    calories: 310,
    proteinG: 30,
    carbsG: 4,
    fatsG: 18,
    dietTag: 'Egg',
  },
  {
    id: 'qf-oats',
    title: 'Protein Oats with Banana & Chia',
    serving: '60g oats + 1 banana',
    mealSlot: 'Breakfast',
    calories: 380,
    proteinG: 18,
    carbsG: 62,
    fatsG: 7,
    dietTag: 'Veg',
  },
  {
    id: 'qf-dal-rice',
    title: 'Tadka Dal + Jeera Rice + Curd',
    serving: '1 bowl dal + 1 cup rice',
    mealSlot: 'Dinner',
    calories: 460,
    proteinG: 19,
    carbsG: 74,
    fatsG: 9,
    dietTag: 'Veg',
  },
  {
    id: 'qf-soya',
    title: 'High-Protein Soya Chunks Stir-Fry',
    serving: '60g dry soya chunks',
    mealSlot: 'Dinner',
    calories: 310,
    proteinG: 32,
    carbsG: 24,
    fatsG: 8,
    dietTag: 'Veg',
  },
  {
    id: 'qf-sprouts',
    title: 'Moong Sprouts Chaat + Roasted Peanuts',
    serving: '1 large bowl',
    mealSlot: 'Pre-Workout',
    calories: 240,
    proteinG: 15,
    carbsG: 31,
    fatsG: 6,
    dietTag: 'Veg',
  },
] as const;

export interface SupplementGuideItem {
  id: string;
  name: string;
  dosage: string;
  timing: string;
  benefit: string;
  storeCategoryHint: string;
}

export const SUPPLEMENT_STACK_GUIDE: readonly SupplementGuideItem[] = [
  {
    id: 'sup-whey',
    name: 'Whey Protein Isolate',
    dosage: '1 Scoop (24–26g)',
    timing: 'Within 45 mins post-workout',
    benefit: 'Accelerates muscle protein synthesis and closes daily protein gap.',
    storeCategoryHint: 'whey',
  },
  {
    id: 'sup-creatine',
    name: 'Creatine Monohydrate',
    dosage: '3g – 5g daily',
    timing: 'Any time of day with water',
    benefit: 'Improves ATP regeneration, strength output, and lean volume.',
    storeCategoryHint: 'creatine',
  },
  {
    id: 'sup-pre',
    name: 'Pre-Workout Formula',
    dosage: '1/2 – 1 Scoop',
    timing: '25 mins before heavy training',
    benefit: 'Boosts blood flow, mental focus, and rep endurance.',
    storeCategoryHint: 'creatine',
  },
  {
    id: 'sup-electrolytes',
    name: 'Hydration & Electrolytes',
    dosage: '1 Serving in 600ml water',
    timing: 'Intra-workout',
    benefit: 'Prevents cramping and maintains strength during high-sweat sessions.',
    storeCategoryHint: 'gear',
  },
  {
    id: 'sup-omega',
    name: 'Omega-3 & Multivitamin',
    dosage: '1–2 Softgels',
    timing: 'With breakfast or lunch',
    benefit: 'Supports joint recovery, sleep quality, and micronutrient balance.',
    storeCategoryHint: 'whey',
  },
] as const;

export interface NutritionTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
  completedMeals: number;
  totalMeals: number;
}

export function computeNutritionTotals(meals: NutritionMealEntry[]): NutritionTotals {
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatsG = 0;
  let completedMeals = 0;

  for (const meal of meals) {
    if (!meal.completed) continue;
    completedMeals += 1;
    calories += Number(meal.calories) || 0;
    proteinG += Number(meal.proteinG) || 0;
    carbsG += Number(meal.carbsG) || 0;
    fatsG += Number(meal.fatsG) || 0;
  }

  return {
    calories: Math.round(calories),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatsG: Math.round(fatsG),
    completedMeals,
    totalMeals: meals.length,
  };
}

export function computeOneRepMaxKg(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return 0;
  }
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  const est = weightKg * (1 + reps / 30);
  return Math.round(est * 10) / 10;
}

export interface InactiveMemberAlert {
  member: Member;
  daysSinceLastVisit: number | null;
  lastVisitIso: string | null;
}

/**
 * Identifies active members who haven't checked in for `inactiveDays`+ days
 * so owners & coaches can intervene before silent churn happens.
 */
export function buildMemberInactivityAlerts(
  members: Member[],
  attendance: Attendance[],
  referenceDate: Date = new Date(),
  inactiveDays = 10,
): InactiveMemberAlert[] {
  const lastVisitByMember = new Map<string, Date>();
  for (const record of attendance) {
    const dt = getAttendanceDate(record);
    if (!dt) continue;
    const prev = lastVisitByMember.get(record.memberId);
    if (!prev || dt.getTime() > prev.getTime()) {
      lastVisitByMember.set(record.memberId, dt);
    }
  }

  const refMs = referenceDate.getTime();
  const msPerDay = 86_400_000;
  const alerts: InactiveMemberAlert[] = [];

  for (const member of members) {
    const validity = computeMemberValidity(member.expiryDate, member.status, referenceDate);
    if (validity.category !== 'active' && validity.category !== 'expiring') continue;
    const lastVisit = lastVisitByMember.get(member.id) ?? null;
    if (!lastVisit) {
      alerts.push({
        member,
        daysSinceLastVisit: null,
        lastVisitIso: null,
      });
      continue;
    }
    const days = Math.floor((refMs - lastVisit.getTime()) / msPerDay);
    if (days >= inactiveDays) {
      alerts.push({
        member,
        daysSinceLastVisit: days,
        lastVisitIso: lastVisit.toISOString().slice(0, 10),
      });
    }
  }

  return alerts.sort((a, b) => (b.daysSinceLastVisit ?? 999) - (a.daysSinceLastVisit ?? 999));
}

export function inferImagePresetForCategory(
  category?: Pick<StoreCategory, 'slug' | 'name' | 'iconKey'> | null,
): StoreImagePreset {
  const raw = `${category?.iconKey ?? ''} ${category?.slug ?? ''} ${category?.name ?? ''}`.toLowerCase();
  if (raw.includes('apparel') || raw.includes('cloth') || raw.includes('shirt') || raw.includes('wear')) {
    return 'apparel';
  }
  if (raw.includes('gear') || raw.includes('shaker') || raw.includes('belt') || raw.includes('strap') || raw.includes('accessor')) {
    return 'gear';
  }
  if (raw.includes('creatine') || raw.includes('pre') || raw.includes('bcaa') || raw.includes('amino') || raw.includes('electrolyte')) {
    return 'creatine';
  }
  return 'whey';
}

// ============================================================================
// FEATURE #4: CHURN RISK SCORING + 1-TAP WIN-BACK OFFER BUILDER
// ============================================================================

export type WinBackOfferType = 'free_freeze' | 'comeback_discount' | 'coach_checkin';

export interface ChurnRiskEntry {
  member: Member;
  score: number;
  tier: 'high' | 'medium';
  daysSinceLastVisit: number | null;
  daysUntilExpiry: number;
  visitsLast30Days: number;
  reasons: string[];
}

export function buildChurnRiskWinBackList(
  members: Member[],
  attendance: Attendance[],
  referenceDate: Date = new Date(),
): ChurnRiskEntry[] {
  const refMs = referenceDate.getTime();
  const msPerDay = 86_400_000;
  const thirtyDaysAgoMs = refMs - 30 * msPerDay;

  const lastVisitByMember = new Map<string, Date>();
  const visits30dByMember = new Map<string, number>();

  for (const record of attendance) {
    const dt = getAttendanceDate(record);
    if (!dt) continue;
    const prev = lastVisitByMember.get(record.memberId);
    if (!prev || dt.getTime() > prev.getTime()) {
      lastVisitByMember.set(record.memberId, dt);
    }
    if (dt.getTime() >= thirtyDaysAgoMs && dt.getTime() <= refMs) {
      visits30dByMember.set(record.memberId, (visits30dByMember.get(record.memberId) ?? 0) + 1);
    }
  }

  const results: ChurnRiskEntry[] = [];

  for (const member of members) {
    const validity = computeMemberValidity(member.expiryDate, member.status, referenceDate);
    if (validity.category === 'paused' || validity.category === 'pending') continue;
    // Focus on active, expiring, or recently expired (<= 21 days overdue) members
    if (validity.daysRemaining < -21) continue;

    const lastVisit = lastVisitByMember.get(member.id) ?? null;
    const daysSinceLastVisit = lastVisit
      ? Math.max(0, Math.floor((refMs - lastVisit.getTime()) / msPerDay))
      : null;
    const visitsLast30Days = visits30dByMember.get(member.id) ?? 0;

    let score = 0;
    const reasons: string[] = [];

    if (daysSinceLastVisit === null) {
      score += 45;
      reasons.push('No check-ins logged yet');
    } else if (daysSinceLastVisit >= 14) {
      score += 55;
      reasons.push(`Absent ${daysSinceLastVisit}d`);
    } else if (daysSinceLastVisit >= 10) {
      score += 40;
      reasons.push(`Absent ${daysSinceLastVisit}d`);
    } else if (daysSinceLastVisit >= 7) {
      score += 25;
      reasons.push(`No visit in ${daysSinceLastVisit}d`);
    }

    if (validity.daysRemaining < 0) {
      score += 35;
      reasons.push(`Overdue ${Math.abs(validity.daysRemaining)}d`);
    } else if (validity.daysRemaining <= 5) {
      score += 30;
      reasons.push(`Expires in ${validity.daysRemaining}d`);
    } else if (validity.daysRemaining <= 10) {
      score += 15;
      reasons.push(`Expires in ${validity.daysRemaining}d`);
    }

    if (visitsLast30Days <= 2) {
      score += 15;
      reasons.push(`${visitsLast30Days} visits / 30d`);
    }

    const clampedScore = Math.min(100, score);
    if (clampedScore >= 40) {
      results.push({
        member,
        score: clampedScore,
        tier: clampedScore >= 70 ? 'high' : 'medium',
        daysSinceLastVisit,
        daysUntilExpiry: validity.daysRemaining,
        visitsLast30Days,
        reasons: reasons.slice(0, 2),
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

export function buildWinBackOfferMessage(params: {
  memberName: string;
  gymName: string;
  offer: WinBackOfferType;
  planName?: string | null;
  daysAbsent?: number | null;
}): string {
  const firstName = params.memberName.trim().split(/\s+/)[0] || params.memberName;
  const gym = params.gymName || 'our club';
  const awayNote =
    typeof params.daysAbsent === 'number' && params.daysAbsent >= 7
      ? `It's been ${params.daysAbsent} days since your last session at ${gym}. `
      : `We've missed seeing you on the floor at ${gym}. `;

  if (params.offer === 'free_freeze') {
    return `Hi ${firstName}! ${awayNote}If you're travelling or busy this week, reply YES and we'll add a complimentary 7-day freeze to your ${params.planName || 'membership'} so you don't lose a single day.`;
  }
  if (params.offer === 'comeback_discount') {
    return `Hi ${firstName}! ${awayNote}We'd love to welcome you back strong — show this message at the front desk within 5 days for 15% off your next renewal or a free protein shake on us.`;
  }
  return `Hi ${firstName}! ${awayNote}Want a complimentary 20-min 1-on-1 coach reset & fresh workout split this week? Reply with your preferred time slot and we'll lock it in!`;
}

// ============================================================================
// FEATURE #5: SUPPLEMENT AUTO-REFILL REMINDERS + 1-TAP REORDER
// ============================================================================

export type RefillStatus = 'due_now' | 'approaching' | 'stocked';

export interface SupplementRefillReminder {
  orderId: string;
  memberId: string;
  memberName: string;
  memberPhone?: string | null;
  item: StoreItem;
  orderedQty: number;
  purchasedAtIso: string;
  daysSincePurchase: number;
  estimatedCycleDays: number;
  daysUntilEmpty: number;
  status: RefillStatus;
}

export function isConsumableSupplementItem(
  item: Pick<StoreItem, 'name' | 'categoryName' | 'imagePreset'>,
): boolean {
  if (item.imagePreset === 'whey' || item.imagePreset === 'creatine') return true;
  const hay = `${item.name} ${item.categoryName}`.toLowerCase();
  return /(whey|protein|creatine|pre-?workout|bcaa|eaa|electrolyte|omega|vitamin|glutamine|gainer|bar|shake|collagen)/i.test(
    hay,
  );
}

export function estimateSupplementCycleDays(
  item: Pick<StoreItem, 'name' | 'variantLabel' | 'categoryName'>,
  qty = 1,
): number {
  const hay = `${item.name} ${item.variantLabel ?? ''} ${item.categoryName}`.toLowerCase();
  const safeQty = Math.max(1, Math.round(qty));
  if (/creatine/i.test(hay)) return 45 * safeQty;
  if (/bar|pack of 6|box of 6/i.test(hay)) return 14 * safeQty;
  if (/2\s*kg|5\s*lb|60\s*serv/i.test(hay)) return 45 * safeQty;
  return 30 * safeQty;
}

/**
 * Scans completed or active store orders for consumable supplements (whey, creatine, pre-workout, etc.)
 * and calculates each member's estimated refill window for 1-tap reorders and owner WhatsApp nudges.
 */
export function buildSupplementRefillReminders(
  orders: StoreOrder[],
  items: StoreItem[],
  referenceDate: Date = new Date(),
): SupplementRefillReminder[] {
  const itemMap = new Map(items.map((it) => [it.id, it]));
  const latestByMemberItem = new Map<
    string,
    {
      order: StoreOrder;
      purchasedAt: Date;
      item: StoreItem;
      qty: number;
    }
  >();

  for (const order of orders) {
    if (order.fulfillmentStatus === 'cancelled' || order.paymentStatus === 'rejected') continue;
    const purchasedAt = extractTimestampDate(order.createdAt) ?? extractTimestampDate(order.updatedAt);
    if (!purchasedAt) continue;

    for (const line of order.items) {
      const catalogItem = itemMap.get(line.itemId);
      if (!catalogItem || !catalogItem.isActive || catalogItem.stockQty <= 0) continue;
      if (!isConsumableSupplementItem(catalogItem)) continue;

      const key = `${order.memberId}__${catalogItem.id}`;
      const existing = latestByMemberItem.get(key);
      if (!existing || purchasedAt.getTime() > existing.purchasedAt.getTime()) {
        latestByMemberItem.set(key, {
          order,
          purchasedAt,
          item: catalogItem,
          qty: Math.max(1, Number(line.qty) || 1),
        });
      }
    }
  }

  const refMs = referenceDate.getTime();
  const msPerDay = 86_400_000;
  const reminders: SupplementRefillReminder[] = [];

  for (const entry of latestByMemberItem.values()) {
    const daysSincePurchase = Math.max(
      0,
      Math.floor((refMs - entry.purchasedAt.getTime()) / msPerDay),
    );
    const estimatedCycleDays = estimateSupplementCycleDays(entry.item, entry.qty);
    const daysUntilEmpty = estimatedCycleDays - daysSincePurchase;
    const status: RefillStatus =
      daysUntilEmpty <= 0 ? 'due_now' : daysUntilEmpty <= 7 ? 'approaching' : 'stocked';

    reminders.push({
      orderId: entry.order.id,
      memberId: entry.order.memberId,
      memberName: entry.order.memberName,
      memberPhone: entry.order.memberPhone ?? null,
      item: entry.item,
      orderedQty: entry.qty,
      purchasedAtIso: entry.purchasedAt.toISOString().slice(0, 10),
      daysSincePurchase,
      estimatedCycleDays,
      daysUntilEmpty,
      status,
    });
  }

  const orderRank: Record<RefillStatus, number> = {
    due_now: 0,
    approaching: 1,
    stocked: 2,
  };

  return reminders.sort((a, b) => {
    const rankDiff = orderRank[a.status] - orderRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    return a.daysUntilEmpty - b.daysUntilEmpty;
  });
}

export function buildSupplementRefillWhatsAppMessage(params: {
  memberName: string;
  gymName: string;
  itemName: string;
  priceLabel: string;
}): string {
  const firstName = params.memberName.trim().split(/\s+/)[0] || params.memberName;
  return `Hi ${firstName}! Your ${params.itemName} from ${params.gymName} is likely running low. We have fresh stock at the front desk (${params.priceLabel}) — tap Store in your FIXIA app or reply YES and we'll keep a tub ready for pickup after your next workout!`;
}

