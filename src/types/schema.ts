import type { Timestamp } from 'firebase/firestore';

export type UserRole =
  | 'super_admin'
  | 'owner'
  | 'manager'
  | 'receptionist'
  | 'trainer'
  | 'member';
export type SaasPlan = 'starter' | 'growth' | 'pro' | 'all_in_one';
export type SubscriptionStatus = 'trialing' | 'active' | 'expired';
export type TenantStatus = 'active' | 'suspended';
export type CurrencyCode = 'INR' | 'USD' | 'AED' | 'GBP' | 'EUR';
export type MemberStatus = 'active' | 'expiring' | 'expired' | 'paused' | 'pending';
export type PaymentMethod =
  | 'UPI'
  | 'Cash'
  | 'Card'
  | 'Wallet'
  | 'upi'
  | 'card'
  | 'cash'
  | 'bank_transfer';
export type PaymentStatus =
  | 'paid'
  | 'pending'
  | 'pending_verification'
  | 'failed'
  | 'rejected';
export type SaasPaymentGateway = 'manual_upi' | 'upi_micro_gateway' | 'cashfree';
export type SaasPaymentType = 'onboarding_and_month_1' | 'monthly_renewal';
export type SaasPaymentStatus =
  | 'pending_payment'
  | 'pending_verification'
  | 'paid'
  | 'failed'
  | 'rejected'
  | 'refunded';
export type GymClassCategory =
  | 'Strength'
  | 'HIIT'
  | 'Yoga'
  | 'CrossFit'
  | 'MMA'
  | 'Cardio';
export type GymClassStatus = 'scheduled' | 'cancelled';
export type ClassBookingStatus = 'booked' | 'cancelled' | 'attended' | 'no_show';
export type AttendanceMethod = 'Geofence' | 'Pass' | 'Manual' | 'Biometric' | 'staff';
export type AttendanceSessionStatus = 'checked_in' | 'checked_out';
export type CheckOutConfirmationStatus = 'pending' | 'confirmed' | 'still_inside';
export type LeadStage =
  | 'New Inquiry'
  | 'Follow-Up'
  | 'Trial Scheduled'
  | 'Visited'
  | 'Converted'
  | 'Lost';
export type LeadStatus =
  | LeadStage
  | 'new'
  | 'contacted'
  | 'trial'
  | 'trial_booked'
  | 'visited'
  | 'converted'
  | 'lost';
export type LeadSource = 'Walk-in' | 'Instagram' | 'Referral' | 'Google' | 'Microsite';
export type SessionStatus = 'scheduled' | 'completed' | 'cancelled';
export type InquiryStatus = 'new' | 'contacted' | 'onboarded';

export interface UserGymMembership {
  tenantId: string;
  gymName?: string | null;
  gymSlug?: string | null;
  role: UserRole;
  memberId?: string | null;
  joinedAt?: string | null;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  tenantId: string | null;
  branchId?: string | null;
  memberId?: string | null;
  trainerInviteCode?: string | null;
  joinedTenants?: UserGymMembership[];
  dpdpConsentAcceptedAt?: string | null;
  dpdpConsentLocation?: boolean;
  dpdpConsentHealthData?: boolean;
  dpdpConsentVersion?: string | null;
  isDeleted?: boolean;
  deletedAt?: string | null;
  createdAt: Timestamp | string;
}

export interface ManagerPermissions {
  canViewFinancePnl: boolean;
  canManageExpenses: boolean;
  canApprovePayments: boolean;
  canManageStaff: boolean;
  canEditErpSettings: boolean;
  canManageStore: boolean;
  canExportData: boolean;
  canFreezeMembers: boolean;
}

export interface ReceptionistPermissions {
  canCheckInMembers: boolean;
  canEnrollMembers: boolean;
  canRecordCashPayments: boolean;
  canApproveMemberUpi: boolean;
  canFreezeMembers: boolean;
  canManageLeads: boolean;
  canProcessPosSales: boolean;
  canViewMemberPhones: boolean;
}

export interface TrainerPermissions {
  canViewMemberPhones: boolean;
  canAssignWorkouts: boolean;
  canCreateClasses: boolean;
  canLogBodyMetrics: boolean;
  canViewOwnPayouts: boolean;
  canBookPtSessions: boolean;
}

export interface MemberSelfServicePermissions {
  canSelfFreeze: boolean;
  canJoinWaitlist: boolean;
  canBrowseStore: boolean;
  canReferFriends: boolean;
  canViewLeaderboard: boolean;
  canSelfCheckInGeofence: boolean;
}

export interface RolePermissionMatrix {
  manager: ManagerPermissions;
  receptionist: ReceptionistPermissions;
  trainer: TrainerPermissions;
  member: MemberSelfServicePermissions;
}

export interface WhatsAppTemplatesConfig {
  welcome?: string;
  renewal7d?: string;
  renewal3d?: string;
  expired?: string;
  receipt?: string;
  installmentDue?: string;
  freeze?: string;
  inactiveNudge?: string;
}

export interface StaffMemberRecord {
  uid: string;
  name: string;
  email: string;
  role: 'owner' | 'manager' | 'receptionist' | 'trainer';
  status: 'active' | 'suspended';
  branchId?: string | null;
  ptSplitPct?: number;
  joinedAt?: string | null;
}

export interface TenantFeatureFlags {
  geofenceAttendance?: boolean;
  aiCoach?: boolean;
  erpFinance?: boolean;
  posStore?: boolean;
  biometricBridge?: boolean;
  publicMicrosite?: boolean;
  cashfreeAutoPay?: boolean;
  multiBranch?: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  city: string;
  currency: CurrencyCode;
  saasPlan: SaasPlan;
  status: TenantStatus;
  subscriptionStatus?: SubscriptionStatus;
  onboardingFeePaid?: boolean;
  onboardingFeeInr?: number;
  monthlyRateInr?: number;
  customMonthlyRateInr?: number | null;
  branchCountAllowed?: number;
  trialEndsAt?: Timestamp | string | null;
  currentPeriodEnd?: Timestamp | string | null;
  lastPaymentAt?: Timestamp | string | null;
  gymUpiVpa?: string | null;
  gymPayeeName?: string | null;
  ownerUid: string;
  primaryColor: string;
  address?: string | null;
  phone?: string | null;
  stateCode?: string | null;
  taxLabel?: string | null;
  taxNumber?: string | null;
  taxRate?: number | null;
  whatsappTemplate?: string | null;
  // Google Maps & Geofence Attendance configuration
  placeId?: string | null;
  formattedAddress?: string | null;
  lat?: number | null;
  lng?: number | null;
  locationUpdatedAt?: string | null;
  geofenceRadiusMeters?: number;
  geofenceAutoPrompt?: boolean;
  autoCheckInEnabled?: boolean;
  autoCheckOutEnabled?: boolean;
  autoCheckOutAfterMinutes?: number;
  checkOutPromptTemplate?: string | null;
  // V2 Club Operations & Policies
  operatingHours?: string | null;
  noticeBoard?: string | null;
  dailyCheckInLimit?: number;
  classCancelCutoffMinutes?: number;
  selfFreezeMaxDays?: number;
  defaultPtSplitPct?: number;
  hideTrainerPhone?: boolean;
  cashfreeAutoPayEnabled?: boolean;
  // V2.5 ERP & Access / Billing / Retention Settings
  qrMode?: 'static' | 'dynamic_60s';
  qrGraceDays?: number;
  requireWaiverOnCheckIn?: boolean;
  blockOverdueInstallmentCheckIn?: boolean;
  taxSplitMode?: 'cgst_sgst' | 'igst';
  invoicePrefix?: string | null;
  invoiceNextSeq?: number;
  receiptPrintFormat?: 'a4' | 'thermal_80mm';
  installmentGraceDays?: number;
  inactiveAtRiskDays?: number;
  maxAnnualFreezes?: number;
  waitlistAutoPromote?: boolean;
  referralBonusDays?: number;
  lowStockThreshold?: number;
  walletEnabled?: boolean;
  maxWalletBalanceInr?: number;
  whatsappLanguage?: 'en' | 'hinglish';
  whatsappTemplates?: WhatsAppTemplatesConfig;
  autoReminderEnabled?: boolean;
  autoReminderDaysBefore?: number[];
  autoSendWelcomeOnEnroll?: boolean;
  biometricSecretToken?: string | null;
  rolePermissions?: RolePermissionMatrix;
  featureFlags?: TenantFeatureFlags;
  createdAt: Timestamp | string;
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  city: string;
  address?: string | null;
  formattedAddress?: string | null;
  placeId?: string | null;
  lat?: number | null;
  lng?: number | null;
  geofenceRadiusMeters?: number;
  phone?: string | null;
  isDefault?: boolean;
  isActive?: boolean;
  createdAt: Timestamp | string;
}

export interface OwnerClaimInvite {
  id: string;
  code: string;
  tenantId: string;
  tenantName: string;
  ownerEmail: string;
  ownerName: string;
  status: 'pending' | 'claimed' | 'revoked';
  claimedByUid?: string | null;
  claimedAt?: string | null;
  createdByUid: string;
  createdAt: Timestamp | string;
}

export interface TrainerInvite {
  id: string;
  tenantId: string;
  code: string;
  role?: 'trainer' | 'manager' | 'receptionist';
  label?: string | null;
  allowedEmail?: string | null;
  isActive: boolean;
  usedByUid?: string | null;
  usedAt?: string | null;
  createdByUid: string;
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
  isFamilyBundle?: boolean;
  bundleSize?: number;
  createdAt: Timestamp | string;
}

export interface Member {
  id: string;
  tenantId: string;
  branchId?: string | null;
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
  claimedLookupKey?: string | null;
  locationConsentEnabled?: boolean;
  frozenUntil?: string | null;
  freezeUntil?: string | null;
  freezeDaysUsed?: number;
  referralCode?: string | null;
  referredByCode?: string | null;
  waiverSignedAt?: string | null;
  parqCompleted?: boolean;
  parqCompletedAt?: string | null;
  leaderboardOptIn?: boolean;
  address?: string | null;
  emergencyContact?: string | null;
  walletBalance?: number;
  assignedTrainerUid?: string | null;
  familyGroupId?: string | null;
  dpdpConsentAcceptedAt?: string | null;
  dpdpConsentLocation?: boolean;
  dpdpConsentHealthData?: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
  createdAt: Timestamp | string;
}

export interface Attendance {
  id: string;
  tenantId: string;
  branchId?: string | null;
  memberId: string;
  memberName: string;
  method: AttendanceMethod;
  status?: AttendanceSessionStatus;
  dateIso?: string | null;
  checkInTime?: string;
  checkedInAt: Timestamp | string;
  checkOutTime?: string | null;
  checkedOutAt?: Timestamp | string | null;
  durationMinutes?: number | null;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkInDistanceM?: number | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  checkOutDistanceM?: number | null;
  checkInPromptMessage?: string | null;
  checkOutPromptMessage?: string | null;
  checkOutConfirmationStatus?: CheckOutConfirmationStatus | null;
  deviceId?: string | null;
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
  taxLabel?: string | null;
  taxNumber?: string | null;
  taxRate?: number | null;
  subtotal?: number | null;
  taxAmount?: number | null;
  cgstAmount?: number | null;
  sgstAmount?: number | null;
  igstAmount?: number | null;
  gateway?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  verifiedBy?: string | null;
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  verifiedAmount?: number | null;
  rejectionReason?: string | null;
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

export interface PtSession {
  id: string;
  tenantId: string;
  trainerUid: string;
  trainerName?: string | null;
  memberId: string;
  memberName: string;
  sessionDate?: string;
  startTime?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  durationMin?: number;
  durationMins?: number;
  focus: string;
  sessionFee?: number;
  trainerSplitPct?: number;
  packId?: string | null;
  notes?: string | null;
  status: SessionStatus;
  createdAt: Timestamp | string;
}

export interface PtPack {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  trainerUid?: string | null;
  trainerName?: string | null;
  packName: string;
  totalSessions: number;
  remainingSessions: number;
  priceInr: number;
  expiryDate?: string | null;
  status: 'active' | 'exhausted' | 'expired';
  createdAt: Timestamp | string;
}

export interface BodyMetric {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  recordedByUid: string;
  recordedAt: string;
  weightKg?: number | null;
  bodyFatPct?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  squat1RmKg?: number | null;
  bench1RmKg?: number | null;
  deadlift1RmKg?: number | null;
  notes?: string | null;
  createdAt: Timestamp | string;
}

export interface FreezeRequest {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  days: number;
  startDate: string;
  endDate: string;
  reason?: string | null;
  status: 'approved' | 'pending' | 'rejected';
  createdAt: Timestamp | string;
}

export interface ClassWaitlist {
  id: string;
  tenantId: string;
  classId: string;
  classTitle: string;
  dateIso?: string;
  startTime?: string;
  memberId: string;
  memberUid?: string | null;
  memberName: string;
  status: 'waiting' | 'promoted' | 'cancelled';
  createdAt: Timestamp | string;
}

export interface WorkoutTemplate {
  id: string;
  tenantId: string;
  trainerUid: string;
  title: string;
  goal: string;
  daysPerWeek: number;
  summary: string;
  planPayloadJson: string;
  createdAt: Timestamp | string;
}

export interface DailyHabit {
  id: string;
  tenantId: string;
  memberId: string;
  dateIso: string;
  waterLitres: number;
  stepsCount: number;
  sleepHours: number;
  workoutDone: boolean;
  challengeName?: string | null;
  updatedAt: Timestamp | string;
}

export type StoreImagePreset = 'whey' | 'creatine' | 'gear' | 'apparel';
export type StoreOrderPaymentMethod = 'direct_upi' | 'pay_at_desk';
export type StoreOrderPaymentStatus =
  | 'pending_verification'
  | 'pay_at_desk'
  | 'paid'
  | 'rejected';
export type StoreOrderFulfillmentStatus =
  | 'placed'
  | 'ready_for_pickup'
  | 'completed'
  | 'cancelled';

export interface StoreCategory {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  description?: string | null;
  iconKey?: StoreImagePreset | string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Timestamp | string;
  updatedAt?: Timestamp | string | null;
}

export interface StoreItem {
  id: string;
  tenantId: string;
  categoryId: string;
  categoryName: string;
  name: string;
  brand?: string | null;
  sku?: string | null;
  variantLabel?: string | null;
  description?: string | null;
  nutritionHighlight?: string | null;
  priceInr: number;
  mrpInr?: number | null;
  stockQty: number;
  lowStockThreshold: number;
  imagePreset?: StoreImagePreset | null;
  imageUrl?: string | null;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Timestamp | string;
  updatedAt?: Timestamp | string | null;
}

export interface StoreOrderItem {
  itemId: string;
  name: string;
  variantLabel?: string | null;
  qty: number;
  unitPriceInr: number;
}

export interface StoreOrder {
  id: string;
  tenantId: string;
  orderCode: string;
  memberId: string;
  memberUid: string;
  memberName: string;
  memberPhone?: string | null;
  items: StoreOrderItem[];
  subtotalInr: number;
  paymentMethod: StoreOrderPaymentMethod;
  utrReference?: string | null;
  paymentStatus: StoreOrderPaymentStatus;
  fulfillmentStatus: StoreOrderFulfillmentStatus;
  notes?: string | null;
  verifiedBy?: string | null;
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  verifiedAmount?: number | null;
  rejectionReason?: string | null;
  createdAt: Timestamp | string;
  updatedAt?: Timestamp | string | null;
}

export interface NutritionMealEntry {
  id: string;
  mealSlot: 'Breakfast' | 'Lunch' | 'Pre-Workout' | 'Post-Workout' | 'Dinner' | 'Snack';
  title: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
  completed: boolean;
  source?: 'coach' | 'quick_add' | 'custom';
}

export interface NutritionLog {
  id: string;
  tenantId: string;
  memberId: string;
  memberUid: string;
  dateIso: string;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatsTargetG: number;
  waterTargetL: number;
  waterLoggedL: number;
  meals: NutritionMealEntry[];
  supplementsTaken: string[];
  updatedAt: Timestamp | string;
}

export interface SaasPayment {
  id: string;
  orderId: string;
  tenantId: string;
  tenantName: string;
  ownerUid: string;
  ownerEmail: string;
  paymentType: SaasPaymentType;
  amountInr: number;
  gateway: SaasPaymentGateway;
  status: SaasPaymentStatus;
  utr?: string | null;
  gatewayPaymentId?: string | null;
  paymentSessionId?: string | null;
  checkoutUrl?: string | null;
  invoiceNo?: string | null;
  rejectionReason?: string | null;
  submittedByUid?: string | null;
  verifiedBy?: string | null;
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  verifiedAmount?: number | null;
  submittedAt?: Timestamp | string | null;
  paidAt?: Timestamp | string | null;
  expiresAt?: Timestamp | string | null;
  createdAt: Timestamp | string;
}

export interface PlatformBillingConfig {
  id: string;
  merchantName: string;
  upiVpa: string;
  upiPayeeName: string;
  enableManualUpi: boolean;
  enableCashfree: boolean;
  onboardingFeeInr: number;
  monthlyFeeInr: number;
  supportEmail: string;
  supportPhone?: string | null;
  registeredAddress?: string | null;
  defaultTrialDays?: number;
  allowSelfServeGymSignup?: boolean;
  maintenanceBanner?: string | null;
  maxStaffPerGymDefault?: number;
  globalFeatureFlags?: TenantFeatureFlags;
  updatedAt?: Timestamp | string | null;
}

export interface GymClass {
  id: string;
  tenantId: string;
  branchId?: string | null;
  title: string;
  category: GymClassCategory;
  instructorUid?: string | null;
  instructorName: string;
  dateIso: string;
  startTime: string;
  durationMin: number;
  capacity: number;
  bookedCount: number;
  status: GymClassStatus;
  createdAt: Timestamp | string;
}

export interface ClassBooking {
  id: string;
  tenantId: string;
  classId: string;
  classTitle: string;
  dateIso: string;
  startTime: string;
  memberId: string;
  memberUid?: string | null;
  memberName: string;
  status: ClassBookingStatus;
  createdAt: Timestamp | string;
}

export interface WorkoutLog {
  id: string;
  tenantId: string;
  memberId: string;
  memberUid?: string | null;
  workoutId: string;
  dateIso: string;
  completedKeys?: string[];
  completedExerciseKeys?: string[];
  totalExercises?: number;
  updatedAt: Timestamp | string;
}

export interface PersonalWorkoutExercise {
  exerciseId: string;
  name: string;
  targetMuscle: string;
  equipment: string;
  sets: number;
  reps: string;
  rest: string;
  notes?: string | null;
}

export interface PersonalWorkout {
  id: string;
  tenantId: string;
  memberId: string;
  memberUid: string;
  title: string;
  focusGroups: string[];
  exercises: PersonalWorkoutExercise[];
  createdAt: Timestamp | string;
  updatedAt?: Timestamp | string | null;
}

export interface PersonalWorkoutSetLog {
  reps: number;
  weightKg: number;
  completed: boolean;
}

export interface PersonalWorkoutExerciseLog {
  exerciseId: string;
  name: string;
  targetMuscle: string;
  sets: PersonalWorkoutSetLog[];
}

export interface PersonalWorkoutLog {
  id: string;
  tenantId: string;
  memberId: string;
  memberUid: string;
  personalWorkoutId: string;
  workoutTitle: string;
  dateIso: string;
  durationMinutes: number;
  totalVolumeKg: number;
  completedSets: number;
  totalSets: number;
  musclesTrained: string[];
  entries: PersonalWorkoutExerciseLog[];
  createdAt: Timestamp | string;
}

export interface TenantSlug {
  tenantId: string;
  slug: string;
  name: string;
  city?: string | null;
  status?: TenantStatus | null;
  ownerUid: string;
  createdAt: Timestamp | string;
}

export interface OnboardingInquiry {
  id: string;
  gymName: string;
  ownerName: string;
  city: string;
  phone: string;
  email: string;
  memberCountBand?: string;
  memberScale?: string;
  source?: string | null;
  notes?: string | null;
  status: InquiryStatus;
  convertedTenantId?: string | null;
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

// Cloud SQL ERP Record DTOs
export interface ExpenseRecord {
  id: string;
  tenantId: string;
  branchId?: string | null;
  category: string;
  title: string;
  vendor?: string | null;
  amountInr: number;
  expenseDate: string;
  notes?: string | null;
  createdAt: string;
}

export interface PtSettlementRecord {
  id: string;
  tenantId: string;
  trainerUid: string;
  trainerName: string;
  periodMonth: string;
  totalSessions: number;
  grossRevenueInr: number;
  trainerShareInr: number;
  status: string;
  referenceNote?: string | null;
  settledAt?: string | null;
}

export interface InstallmentRecord {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  planName: string;
  installmentNo: number;
  totalInstallments: number;
  amountInr: number;
  dueDate: string;
  status: string;
  paidAt?: string | null;
  paymentMethod?: string | null;
}

export interface PosProductRecord {
  id: string;
  tenantId: string;
  branchId?: string | null;
  sku?: string | null;
  name: string;
  category: string;
  priceInr: number;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface PosSaleRecord {
  id: string;
  tenantId: string;
  productId: string;
  productName: string;
  memberId?: string | null;
  memberName?: string | null;
  qty: number;
  unitPriceInr: number;
  totalInr: number;
  paymentMethod: string;
  soldAt: string;
}

export interface WalletTxRecord {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  txType: 'credit' | 'debit';
  amountInr: number;
  reason: string;
  createdAt: string;
}

export interface LockerRecord {
  id: string;
  tenantId: string;
  branchId?: string | null;
  lockerNumber: string;
  memberId?: string | null;
  memberName?: string | null;
  monthlyFeeInr: number;
  startDate?: string | null;
  endDate?: string | null;
  status: 'available' | 'occupied' | 'maintenance';
  notes?: string | null;
}

export interface EquipmentTicketRecord {
  id: string;
  tenantId: string;
  branchId?: string | null;
  equipmentName: string;
  assetCode?: string | null;
  issueSummary: string;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  reportedByName?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  actorUid: string;
  actorEmail?: string | null;
  actorRole: string;
  action: string;
  targetTenantId?: string | null;
  targetEntityId?: string | null;
  detailsJson?: string | null;
  createdAt: string;
}

export const SCHEMA_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugMinLength: 2,
  slugMaxLength: 80,
  slugPattern: /^[a-z0-9-]+$/,
  inviteCodePattern: /^[A-Z0-9-]{4,32}$/,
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

export const SAAS_FLAT_PRICING_INR = {
  onboardingFeeInr: 4999,
  monthlyFeeInr: 999,
  trialDays: 14,
} as const;

export const SAAS_PLAN_PRICING_INR: Record<SaasPlan, number> = {
  starter: 999,
  growth: 1499,
  all_in_one: 1499,
  pro: 2500,
};

export const STARTER_PLAN_LIMITS = {
  maxActiveMembers: 75,
  maxMonthlyAiPlans: 2,
} as const;

export const INSPECT_MODE_DURATION_MINUTES = 30;

export interface InspectSession {
  id: string;
  tenantId: string;
  tenantName: string;
  actorUid: string;
  actorEmail?: string | null;
  mode: 'read_assist_only';
  durationMinutes: number;
  status: 'active' | 'stopped' | 'expired';
  stopReason?: 'manual' | 'expired' | null;
  startedAt: Timestamp | string;
  expiresAt: Timestamp | string;
  stoppedAt?: Timestamp | string | null;
}

export const DPDP_CONSENT_VERSION = '2026-dpdp-v1';

export const MEMBER_CLAIM_POLICY = {
  codeLength: 6,
  expiryMinutes: 10,
  maxAttempts: 5,
  lockoutMinutes: 60,
} as const;

export interface DpdpConsentRecord {
  dpdpConsentAcceptedAt: string;
  dpdpConsentLocation: boolean;
  dpdpConsentHealthData: boolean;
  dpdpConsentVersion: string;
}

export interface MemberClaimCodeDoc {
  memberId: string;
  tenantId: string;
  memberName: string;
  codeSalt: string;
  codeHash: string;
  createdByUid: string;
  createdAt: Timestamp | string;
  expiresAt: string;
  failedAttempts: number;
  lockedUntil?: string | null;
  usedAt?: string | null;
  usedByUid?: string | null;
}

export const SUPER_ADMIN_BOOTSTRAP_EMAILS: readonly string[] = [
  'krishna0202thakur@gmail.com',
] as const;
