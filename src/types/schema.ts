import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'super_admin' | 'owner' | 'trainer' | 'member';
export type SaasPlan = 'starter' | 'pro';
export type TenantStatus = 'active' | 'suspended';
export type CurrencyCode = 'INR' | 'USD' | 'AED' | 'GBP' | 'EUR';
export type MemberStatus = 'active' | 'expiring' | 'expired' | 'paused' | 'pending';
export type PaymentMethod = 'UPI' | 'Cash' | 'Card' | 'upi' | 'card' | 'cash' | 'bank_transfer';
export type PaymentStatus = 'paid' | 'pending' | 'failed';
export type AttendanceMethod = 'QR' | 'Manual' | 'qr' | 'staff';
export type LeadStage = 'New Inquiry' | 'Trial Scheduled' | 'Follow-Up' | 'Converted';
export type LeadStatus =
  | LeadStage
  | 'new'
  | 'contacted'
  | 'trial'
  | 'converted'
  | 'lost';
export type LeadSource = 'Walk-in' | 'Instagram' | 'Referral' | 'Google';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  tenantId: string | null;
  memberId?: string | null;
  createdAt: Timestamp | string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  city: string;
  currency: CurrencyCode;
  saasPlan: SaasPlan;
  status: TenantStatus;
  ownerUid: string;
  primaryColor: string;
  address?: string | null;
  phone?: string | null;
  taxLabel?: string | null;
  taxNumber?: string | null;
  taxRate?: number | null;
  whatsappTemplate?: string | null;
  createdAt: Timestamp | string;
}

export interface Plan {
  id: string;
  tenantId: string;
  name: string;
  durationDays: number;
  price: number;
  currency: CurrencyCode;
  description: string;
  isActive: boolean;
  createdAt: Timestamp | string;
}

export interface Member {
  id: string;
  tenantId: string;
  uid?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  planId?: string | null;
  planName?: string | null;
  status: MemberStatus;
  startDate?: string;
  expiryDate: string;
  qrCodeToken?: string;
  lastReminderSentAt?: string | null;
  createdAt: Timestamp | string;
}

export interface Attendance {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  method: AttendanceMethod;
  checkInTime?: string;
  checkedInAt: Timestamp | string;
  createdAt: Timestamp | string;
}

export interface Payment {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  planId?: string | null;
  planName?: string | null;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  status: PaymentStatus;
  paidAt?: string;
  invoiceNo?: string;
  createdAt: Timestamp | string;
}

export interface Lead {
  id: string;
  tenantId: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  source?: string | null;
  status: LeadStatus;
  interestPlanId?: string | null;
  interestPlanName?: string | null;
  followUpDate?: string | null;
  notes?: string | null;
  convertedMemberId?: string | null;
  createdAt: Timestamp | string;
}

export type CoachGoal =
  | 'Fat Loss'
  | 'Muscle Gain'
  | 'Body Recomp'
  | 'Strength & Conditioning';

export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type DietPreference =
  | 'Indian Vegetarian'
  | 'Indian Non-Vegetarian'
  | 'Eggetarian'
  | 'Vegan'
  | 'Global Balanced';

export type CoachGender = 'Male' | 'Female' | 'Other';

export interface AiWorkoutExercise {
  name: string;
  sets: string;
  reps: string;
  rest: string;
  notes: string;
}

export interface AiWorkoutDay {
  dayLabel: string;
  focus: string;
  exercises: AiWorkoutExercise[];
}

export interface AiDietMeal {
  mealTime: string;
  title: string;
  items: string[];
  calories: number;
}

export interface AiMacros {
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

export interface GeneratedWorkoutPlan {
  planTitle: string;
  dailyCalories: number;
  macros: AiMacros;
  workoutDays: AiWorkoutDay[];
  dietMeals: AiDietMeal[];
  coachTips: string[];
}

export interface GenerateWorkoutPlanRequest {
  memberName: string;
  age: number;
  gender: CoachGender;
  weightKg: number;
  heightCm: number;
  goal: CoachGoal;
  experienceLevel: ExperienceLevel;
  daysPerWeek: number;
  dietPreference: DietPreference;
  injuriesOrNotes: string;
}

export interface WorkoutPlan extends GeneratedWorkoutPlan {
  id: string;
  tenantId: string;
  memberId: string;
  memberUid?: string | null;
  memberName: string;
  assignedByUid: string;
  goal?: string | null;
  experienceLevel?: string | null;
  daysPerWeek?: number | null;
  dietPreference?: string | null;
  isActive: boolean;
  createdAt: Timestamp | string;
}

/**
 * Schema bounds mirrored directly from firebase-blueprint.json & firestore.rules.
 */
export const SCHEMA_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugMinLength: 2,
  slugMaxLength: 80,
  slugPattern: /^[a-z0-9-]+$/,
  tenantNameMinLength: 2,
  tenantNameMaxLength: 120,
  cityMinLength: 2,
  cityMaxLength: 80,
  userNameMinLength: 1,
  userNameMaxLength: 120,
  emailMaxLength: 254,
  primaryColorPattern: /^#[0-9a-fA-F]{6}$/,
} as const;

export const CURRENCY_OPTIONS: ReadonlyArray<{
  code: CurrencyCode;
  symbol: string;
  label: string;
}> = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'AED', symbol: 'د.إ', label: 'AED — UAE Dirham' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
];

export const SAAS_PLAN_PRICING_INR: Record<SaasPlan, number> = {
  starter: 2999,
  pro: 6999,
};

export const STARTER_PLAN_LIMITS = {
  maxActiveMembers: 75,
  maxMonthlyAiPlans: 2,
} as const;

export const SUPER_ADMIN_BOOTSTRAP_EMAILS: readonly string[] = [
  'krishna0202thakur@gmail.com',
] as const;
