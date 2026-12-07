import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Activity, CalendarClock, Compass, CreditCard, Dumbbell, Home, Layers, ShoppingBag, User, Utensils } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MobileShell, type MobileTabItem } from '../../layouts/MobileShell';
import type { ShellQuickAction } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { MemberLocaleProvider, useMemberLocale } from '../../context/MemberLocaleContext';
import { WorkspaceStatusBanners } from '../../components/banners/WorkspaceStatusBanners';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  Attendance,
  BodyMetric,
  ClassBooking,
  ClassWaitlist,
  DailyHabit,
  GymClass,
  InstallmentRecord,
  Member,
  NutritionLog,
  NutritionMealEntry,
  Payment,
  PersonalWorkout,
  PersonalWorkoutExercise,
  PersonalWorkoutExerciseLog,
  PersonalWorkoutLog,
  Plan,
  PtSession,
  RolePermissionMatrix,
  StoreCategory,
  StoreItem,
  StoreOrder,
  StoreOrderPaymentMethod,
  WalletTxRecord,
  WorkoutPlan,
} from '../../types/schema';
import {
  buildSampleSeedPlans,
  hasProFeatureAccess,
  isTenantAccessBlocked,
  isTrialExpiredReadOnly,
  resolveRolePermissions,
} from '../../utils/tenant';
import { addDaysToIsoDate, computeMemberValidity, formatLocalDateIso } from '../../utils/gymOperations';
import { loadLocalErpSnapshot, patchLocalErpSnapshot } from '../../utils/erpLocalStore';
import { shiftExpiryByFreezeDays, shouldAutoResumeFrozenMember } from '../../utils/gstReports';
import { buildDevPreviewWorkout, getActiveWorkoutForMember } from '../../utils/aiCoach';
import {
  buildStarterStoreCategories,
  buildStarterStoreItems,
  calculateCartSubtotal,
  generateStoreOrderCode,
  validateStoreCartAgainstStock,
} from '../../utils/storeNutrition';
import type { AppNotificationItem, CommandPaletteEntry } from '../../utils/dashboardAnalytics';

import {
  calculateDistanceMeters,
  clampGeofenceRadius,
} from '../../utils/geofenceAttendance';

export interface GpsCheckInPayload {
  lat?: number;
  lng?: number;
  accuracyM?: number;
  distanceMeters?: number;
  verifiedByGps: boolean;
}

export interface PassCheckInResult {
  attendance: Attendance;
  alreadyActive?: boolean;
  verifiedByGps?: boolean;
  distanceMeters?: number;
}

export interface PassCheckOutResult {
  durationMinutes: number;
}

export interface SaveBodyMetricInput {
  weightKg?: number | null;
  bodyFatPct?: number | null;
  squat1RmKg?: number | null;
  bench1RmKg?: number | null;
  deadlift1RmKg?: number | null;
  notes?: string;
}

export interface SaveDailyHabitInput {
  waterLitres: number;
  stepsCount: number;
  sleepHours: number;
  workoutDone: boolean;
}

export interface SaveNutritionLogInput {
  dateIso: string;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatsTargetG: number;
  waterTargetL: number;
  waterLoggedL: number;
  meals: NutritionMealEntry[];
  supplementsTaken: string[];
}

export interface PlaceStoreOrderInput {
  paymentMethod: StoreOrderPaymentMethod;
  utrReference?: string;
  notes?: string;
}

export interface MemberCartEntry {
  itemId: string;
  quantity: number;
}

export interface SavePersonalWorkoutInput {
  id?: string;
  title: string;
  focusGroups: string[];
  exercises: PersonalWorkoutExercise[];
}

export interface LogPersonalWorkoutSessionInput {
  personalWorkoutId: string;
  workoutTitle: string;
  durationMinutes: number;
  totalVolumeKg: number;
  completedSets: number;
  totalSets: number;
  musclesTrained: string[];
  entries: PersonalWorkoutExerciseLog[];
}

export interface MemberOutletContext {
  plans: Plan[];
  memberRecord: Member | null;
  activeWorkout: WorkoutPlan | null;
  personalWorkouts: PersonalWorkout[];
  personalWorkoutLogs: PersonalWorkoutLog[];
  savePersonalWorkout: (input: SavePersonalWorkoutInput) => Promise<PersonalWorkout>;
  deletePersonalWorkout: (workoutId: string) => Promise<void>;
  logPersonalWorkoutSession: (input: LogPersonalWorkoutSessionInput) => Promise<PersonalWorkoutLog>;
  classes: GymClass[];
  classBookings: ClassBooking[];
  classWaitlists: ClassWaitlist[];
  ptSessions: PtSession[];
  memberPayments: Payment[];
  attendanceRecords: Attendance[];
  bodyMetrics: BodyMetric[];
  dailyHabits: DailyHabit[];
  walletTransactions: WalletTxRecord[];
  walletBalanceInr: number;
  installments: InstallmentRecord[];
  storeCategories: StoreCategory[];
  storeItems: StoreItem[];
  storeOrders: StoreOrder[];
  nutritionLogs: NutritionLog[];
  cart: MemberCartEntry[];
  addToCart: (itemId: string, delta?: number) => void;
  setCartQty: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  placeStoreOrder: (input: PlaceStoreOrderInput) => Promise<StoreOrder>;
  cancelStoreOrder: (orderId: string) => Promise<void>;
  saveNutritionLog: (input: SaveNutritionLogInput) => Promise<void>;
  isPreviewFallbackMember: boolean;
  rolePermissions: RolePermissionMatrix;
  loading: boolean;
  workoutsLoading: boolean;
  recordPassCheckIn: (gps?: GpsCheckInPayload) => Promise<PassCheckInResult>;
  recordPassCheckOut: (attendanceId: string, gps?: GpsCheckInPayload) => Promise<PassCheckOutResult>;
  confirmGpsCheckOut: (
    attendanceId: string,
    action: 'confirm_checkout' | 'still_inside' | 'trigger_prompt',
  ) => Promise<void>;
  toggleClassBooking: (classId: string, currentlyBooked: boolean) => Promise<void>;
  joinClassWaitlist: (classId: string) => Promise<{ waitlistId?: string; alreadyWaiting?: boolean }>;
  requestSelfFreeze: (days: number, reason: string) => Promise<{ nextExpiryDate: string }>;
  unfreezeMembership: () => Promise<void>;
  saveBodyMetric: (input: SaveBodyMetricInput) => Promise<void>;
  saveDailyHabit: (input: SaveDailyHabitInput) => Promise<void>;
  toggleLeaderboardOptIn: (optIn: boolean) => Promise<void>;
  signWaiver: () => Promise<void>;
  reportEquipmentIssue: (input: { equipmentName: string; issueSummary: string }) => Promise<void>;
}

function computeMinutesBetween(startIso: string, endIso: string): number {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 1;
  return Math.max(1, Math.min(1440, Math.round((end - start) / 60000)));
}

export function MemberLayout() {
  return (
    <MemberLocaleProvider>
      <MemberLayoutInner />
    </MemberLocaleProvider>
  );
}

function MemberLayoutInner() {
  const { locale, toggleLocale, t } = useMemberLocale();
  const {
    firebaseUser,
    profile,
    tenant,
    tenantId,
    realRole,
    isDevPreviewSession,
    inspectSession,
    isInspectReadOnly,
  } = useAuth();
  const assertMemberWritable = useCallback(() => {
    if (isInspectReadOnly) {
      throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
    }
    if (isTrialExpiredReadOnly(tenant)) {
      throw new Error(
        'Your gym 14-day free trial has ended. Edits and check-ins are paused until the owner upgrades.',
      );
    }
    if (isTenantAccessBlocked(tenant).blocked) {
      throw new Error('Workspace paused. Ask your gym owner to renew Fixia GMS.');
    }
  }, [isInspectReadOnly, tenant]);

  const buildMemberAuthHeaders = useCallback(
    (token: string): Record<string, string> => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
    }),
    [inspectSession?.sessionId],
  );
  const [plans, setPlans] = useState<Plan[]>([]);
  const [memberRecord, setMemberRecord] = useState<Member | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [classBookings, setClassBookings] = useState<ClassBooking[]>([]);
  const [classWaitlists, setClassWaitlists] = useState<ClassWaitlist[]>([]);
  const [ptSessions, setPtSessions] = useState<PtSession[]>([]);
  const [memberPayments, setMemberPayments] = useState<Payment[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<Attendance[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [dailyHabits, setDailyHabits] = useState<DailyHabit[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTxRecord[]>([]);
  const [installments, setInstallments] = useState<InstallmentRecord[]>([]);
  const [storeCategories, setStoreCategories] = useState<StoreCategory[]>([]);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [storeOrders, setStoreOrders] = useState<StoreOrder[]>([]);
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLog[]>([]);
  const rolePermissions = useMemo(() => resolveRolePermissions(tenant), [tenant]);
  const [personalWorkouts, setPersonalWorkouts] = useState<PersonalWorkout[]>([]);
  const [personalWorkoutLogs, setPersonalWorkoutLogs] = useState<PersonalWorkoutLog[]>([]);
  const [cart, setCart] = useState<MemberCartEntry[]>([]);
  const [isPreviewFallbackMember, setIsPreviewFallbackMember] = useState(false);
  const [loading, setLoading] = useState(true);
  const [workoutsLoading, setWorkoutsLoading] = useState(true);

  const canListTenantMembers =
    realRole === 'owner' ||
    realRole === 'manager' ||
    realRole === 'trainer' ||
    realRole === 'super_admin';

  useEffect(() => {
    if (isDevPreviewSession && tenantId) {
      const todayIso = formatLocalDateIso();
      setPlans(
        buildSampleSeedPlans(tenantId, tenant?.currency ?? 'INR').map((p) => ({
          ...p,
          createdAt: '2026-12-01T00:00:00.000Z',
        })),
      );
      const previewMember: Member = {
        id: 'mem_rohan',
        tenantId,
        uid: 'dev-preview-user',
        name: 'Rohan Sharma',
        email: 'rohan@ironforge.in',
        phone: '+91 98765 43210',
        planName: 'Quarterly Membership',
        status: 'active',
        startDate: addDaysToIsoDate(todayIso, -66),
        expiryDate: addDaysToIsoDate(todayIso, 24),
        referralCode: 'IRON-ROHAN24',
        leaderboardOptIn: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      };
      setMemberRecord(previewMember);
      setWorkouts([
        buildDevPreviewWorkout({
          tenantId,
          memberId: previewMember.id,
          memberUid: previewMember.uid,
          memberName: previewMember.name,
        }),
      ]);
      setClasses([
        {
          id: 'cls_preview_1',
          tenantId,
          title: 'Evening Kettlebell HIIT',
          category: 'HIIT',
          instructorName: 'Coach Vikram',
          dateIso: todayIso,
          startTime: '19:00',
          durationMin: 45,
          capacity: 15,
          bookedCount: 6,
          status: 'scheduled',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
        {
          id: 'cls_preview_2',
          tenantId,
          title: 'Powerlifting Squat Clinic',
          category: 'Strength',
          instructorName: 'Coach Aarav',
          dateIso: addDaysToIsoDate(todayIso, 1),
          startTime: '07:30',
          durationMin: 60,
          capacity: 10,
          bookedCount: 10,
          status: 'scheduled',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ]);
      setClassBookings([]);
      setClassWaitlists([]);
      setPtSessions([
        {
          id: 'pt_preview_1',
          tenantId,
          trainerUid: 'trn_vikram',
          trainerName: 'Coach Vikram',
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          sessionDate: addDaysToIsoDate(todayIso, 1),
          startTime: '18:00',
          durationMin: 60,
          focus: 'Upper Body Push + Core',
          status: 'scheduled',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ]);
      setMemberPayments([
        {
          id: 'pay_preview_1',
          tenantId,
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          planId: 'quarterly',
          planName: 'Quarterly Membership',
          amount: 6499,
          currency: tenant?.currency ?? 'INR',
          method: 'UPI',
          status: 'paid',
          paidAt: todayIso,
          invoiceNo: 'INV-2026-104A',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ]);
      setAttendanceRecords([
        {
          id: 'att_prev_1',
          tenantId,
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          method: 'Geofence',
          status: 'checked_out',
          dateIso: addDaysToIsoDate(todayIso, -1),
          checkInTime: `${addDaysToIsoDate(todayIso, -1)}T06:45:00.000Z`,
          checkedInAt: `${addDaysToIsoDate(todayIso, -1)}T06:45:00.000Z`,
          checkInLat: 12.9716,
          checkInLng: 77.5946,
          checkInDistanceM: 12,
          checkOutTime: `${addDaysToIsoDate(todayIso, -1)}T07:52:00.000Z`,
          durationMinutes: 67,
          checkOutConfirmationStatus: 'confirmed',
          createdAt: `${addDaysToIsoDate(todayIso, -1)}T06:45:00.000Z`,
        },
      ]);
      setBodyMetrics([
        {
          id: 'bm_prev_0',
          tenantId,
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          recordedByUid: 'dev-preview-user',
          recordedAt: addDaysToIsoDate(todayIso, -21),
          weightKg: 77.6,
          bodyFatPct: 17.6,
          squat1RmKg: 110,
          bench1RmKg: 82.5,
          deadlift1RmKg: 140,
          notes: 'Baseline check',
          createdAt: '2026-11-15T00:00:00.000Z',
        },
        {
          id: 'bm_prev_1',
          tenantId,
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          recordedByUid: 'dev-preview-user',
          recordedAt: addDaysToIsoDate(todayIso, -7),
          weightKg: 76.4,
          bodyFatPct: 16.8,
          squat1RmKg: 115,
          bench1RmKg: 85,
          deadlift1RmKg: 145,
          notes: 'Strength trending up cleanly',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ]);
      setDailyHabits([
        {
          id: `${todayIso}_mem_rohan`,
          tenantId,
          memberId: 'mem_rohan',
          dateIso: todayIso,
          waterLitres: 3.2,
          stepsCount: 8400,
          sleepHours: 7.5,
          workoutDone: true,
          challengeName: '6-Week Lean Strength Challenge',
          updatedAt: new Date().toISOString(),
        },
      ]);
      setWalletTransactions([
        {
          id: 'wtx_prev_1',
          tenantId,
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          txType: 'credit',
          amountInr: 1200,
          reason: 'Prepaid Shake & Bar Credits',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'wtx_prev_2',
          tenantId,
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          txType: 'debit',
          amountInr: 220,
          reason: 'Whey Cold Coffee Shake',
          createdAt: new Date().toISOString(),
        },
      ]);
      setInstallments([]);
      const nowIso = new Date().toISOString();
      const seedCats: StoreCategory[] = buildStarterStoreCategories().map((c) => ({
        ...c,
        tenantId,
        isActive: true,
        createdAt: nowIso,
      }));
      const seedItems: StoreItem[] = buildStarterStoreItems().map((it) => ({
        ...it,
        tenantId,
        imageUrl: null,
        isActive: true,
        createdAt: nowIso,
      }));
      setStoreCategories(seedCats);
      setStoreItems(seedItems);
      const refillOrderIso = new Date(Date.now() - 27 * 86_400_000).toISOString();
      setStoreOrders([
        {
          id: 'ord_prev_1',
          tenantId,
          orderCode: 'ORD-IF8241',
          memberId: 'mem_rohan',
          memberUid: 'dev-preview-user',
          memberName: 'Rohan Sharma',
          memberPhone: '+91 98765 43210',
          items: [
            {
              itemId: seedItems[0]!.id,
              name: seedItems[0]!.name,
              variantLabel: seedItems[0]!.variantLabel ?? null,
              qty: 1,
              unitPriceInr: seedItems[0]!.priceInr,
            },
          ],
          subtotalInr: seedItems[0]!.priceInr,
          paymentMethod: 'pay_at_desk',
          paymentStatus: 'paid',
          fulfillmentStatus: 'completed',
          utrReference: null,
          notes: 'Collected after evening push workout',
          createdAt: refillOrderIso,
          updatedAt: refillOrderIso,
        },
      ]);
      setNutritionLogs([
        {
          id: `mem_rohan_${todayIso}`,
          tenantId,
          memberId: 'mem_rohan',
          memberUid: 'dev-preview-user',
          dateIso: todayIso,
          calorieTarget: 2300,
          proteinTargetG: 145,
          carbsTargetG: 245,
          fatsTargetG: 65,
          waterTargetL: 3.5,
          waterLoggedL: 2.5,
          meals: [
            {
              id: 'meal_prev_1',
              mealSlot: 'Breakfast',
              title: 'Paneer Bhurji + 2 Multigrain Rotis',
              calories: 480,
              proteinG: 32,
              carbsG: 46,
              fatsG: 18,
              completed: true,
              source: 'quick_add',
            },
            {
              id: 'meal_prev_2',
              mealSlot: 'Post-Workout',
              title: '1 Scoop Whey Isolate (Water)',
              calories: 120,
              proteinG: 25,
              carbsG: 2,
              fatsG: 1,
              completed: true,
              source: 'quick_add',
            },
          ],
          supplementsTaken: ['sup-whey', 'sup-creatine'],
          updatedAt: nowIso,
        },
      ]);
      setPersonalWorkouts([
        {
          id: 'pw_prev_push',
          tenantId,
          memberId: 'mem_rohan',
          memberUid: 'dev-preview-user',
          title: 'Upper Push Focus',
          focusGroups: ['Chest', 'Shoulders', 'Arms'],
          exercises: [
            {
              exerciseId: 'incline-db-press',
              name: 'Incline Dumbbell Press',
              targetMuscle: 'upper_chest',
              equipment: 'Dumbbell',
              sets: 4,
              reps: '8–10',
              rest: '90s',
            },
            {
              exerciseId: 'db-lateral-raise',
              name: 'Dumbbell Lateral Raise',
              targetMuscle: 'side_delts',
              equipment: 'Dumbbell',
              sets: 4,
              reps: '12–15',
              rest: '60s',
            },
            {
              exerciseId: 'cable-tricep-pushdown',
              name: 'Cable Rope Triceps Pushdown',
              targetMuscle: 'triceps',
              equipment: 'Cable',
              sets: 3,
              reps: '12–15',
              rest: '60s',
            },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ]);
      setPersonalWorkoutLogs([
        {
          id: 'pwl_prev_1',
          tenantId,
          memberId: 'mem_rohan',
          memberUid: 'dev-preview-user',
          personalWorkoutId: 'pw_prev_push',
          workoutTitle: 'Upper Push Focus',
          dateIso: addDaysToIsoDate(todayIso, -2),
          durationMinutes: 46,
          totalVolumeKg: 4280,
          completedSets: 11,
          totalSets: 11,
          musclesTrained: ['upper_chest', 'side_delts', 'triceps'],
          entries: [
            {
              exerciseId: 'incline-db-press',
              name: 'Incline Dumbbell Press',
              targetMuscle: 'upper_chest',
              sets: [
                { reps: 10, weightKg: 24, completed: true },
                { reps: 10, weightKg: 24, completed: true },
                { reps: 9, weightKg: 26, completed: true },
                { reps: 8, weightKg: 26, completed: true },
              ],
            },
          ],
          createdAt: `${addDaysToIsoDate(todayIso, -2)}T18:30:00.000Z`,
        },
      ]);
      setIsPreviewFallbackMember(false);
      setLoading(false);
      setWorkoutsLoading(false);
      return;
    }

    if (!firebaseUser || !tenantId) {
      setPlans([]);
      setMemberRecord(null);
      setWorkouts([]);
      setClasses([]);
      setClassBookings([]);
      setClassWaitlists([]);
      setPtSessions([]);
      setMemberPayments([]);
      setAttendanceRecords([]);
      setBodyMetrics([]);
      setDailyHabits([]);
      setWalletTransactions([]);
      setInstallments([]);
      setStoreCategories([]);
      setStoreItems([]);
      setStoreOrders([]);
      setNutritionLogs([]);
      setPersonalWorkouts([]);
      setPersonalWorkoutLogs([]);
      setIsPreviewFallbackMember(false);
      setLoading(false);
      setWorkoutsLoading(false);
      return;
    }

    setLoading(true);

    const unsubPlans = onSnapshot(
      collection(db, 'tenants', tenantId, 'plans'),
      (snap) => {
        setPlans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Plan, 'id'>) })));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/plans`);
      },
    );

    const linkedMemberId = profile?.memberId ?? null;
    const unsubMember =
      !canListTenantMembers && linkedMemberId
        ? onSnapshot(
            doc(db, 'tenants', tenantId, 'members', linkedMemberId),
            (snap) => {
              if (snap.exists()) {
                setMemberRecord({
                  id: snap.id,
                  ...(snap.data() as Omit<Member, 'id'>),
                });
              } else {
                setMemberRecord(null);
              }
              setIsPreviewFallbackMember(false);
            },
            (err) =>
              handleFirestoreError(
                err,
                OperationType.GET,
                `tenants/${tenantId}/members/${linkedMemberId}`,
              ),
          )
        : onSnapshot(
            canListTenantMembers
              ? collection(db, 'tenants', tenantId, 'members')
              : query(
                  collection(db, 'tenants', tenantId, 'members'),
                  where('uid', '==', firebaseUser.uid),
                ),
            (snap) => {
              const docs = snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<Member, 'id'>),
              }));

              const linkedMember =
                docs.find((m) => m.uid === firebaseUser.uid || m.id === firebaseUser.uid) ?? null;

              if (linkedMember) {
                setMemberRecord(linkedMember);
                setIsPreviewFallbackMember(false);
                return;
              }

              if (canListTenantMembers && docs.length > 0) {
                const firstActive =
                  docs.find((m) => !computeMemberValidity(m.expiryDate, m.status).isExpired) ??
                  docs[0];
                setMemberRecord(firstActive);
                setIsPreviewFallbackMember(true);
                return;
              }

              setMemberRecord(null);
              setIsPreviewFallbackMember(false);
            },
            (err) =>
              handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/members`),
          );

    return () => {
      unsubPlans();
      unsubMember();
    };
  }, [
    firebaseUser,
    profile?.memberId,
    tenant?.currency,
    tenantId,
    canListTenantMembers,
    isDevPreviewSession,
  ]);

  const effectiveMemberId = profile?.memberId || memberRecord?.id || null;

  useEffect(() => {
    if (isDevPreviewSession || !firebaseUser || !tenantId) {
      return;
    }

    setWorkoutsLoading(true);

    const workoutSourceQuery = canListTenantMembers
      ? query(collection(db, 'tenants', tenantId, 'workouts'), where('isActive', '==', true))
      : effectiveMemberId
        ? query(
            collection(db, 'tenants', tenantId, 'workouts'),
            where('memberId', '==', effectiveMemberId),
            where('isActive', '==', true),
          )
        : query(
            collection(db, 'tenants', tenantId, 'workouts'),
            where('memberUid', '==', firebaseUser.uid),
            where('isActive', '==', true),
          );

    const unsubWorkouts = onSnapshot(
      workoutSourceQuery,
      (snap) => {
        setWorkouts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkoutPlan, 'id'>),
          })),
        );
        setWorkoutsLoading(false);
      },
      (err) => {
        setWorkoutsLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/workouts`);
      },
    );

    const unsubClasses = onSnapshot(
      collection(db, 'tenants', tenantId, 'classes'),
      (snap) => {
        setClasses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GymClass, 'id'>) })));
      },
      () => {},
    );

    const unsubBookings = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'classBookings'),
        where('memberUid', '==', firebaseUser.uid),
      ),
      (snap) => {
        setClassBookings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassBooking, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubWaitlists = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'classWaitlists'),
        where('memberUid', '==', firebaseUser.uid),
      ),
      (snap) => {
        setClassWaitlists(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassWaitlist, 'id'>) })),
        );
      },
      () => {},
    );

    const targetPayMemberId = effectiveMemberId || firebaseUser.uid;
    const unsubMemberPayments = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'payments'),
        where('memberId', '==', targetPayMemberId),
      ),
      (snap) => {
        setMemberPayments(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubAttendance = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'attendance'),
        where('memberId', '==', targetPayMemberId),
      ),
      (snap) => {
        setAttendanceRecords(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attendance, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubMetrics = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'bodyMetrics'),
        where('memberId', '==', targetPayMemberId),
      ),
      (snap) => {
        setBodyMetrics(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BodyMetric, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubHabits = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'dailyHabits'),
        where('memberId', '==', targetPayMemberId),
      ),
      (snap) => {
        setDailyHabits(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyHabit, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubPt = onSnapshot(
      query(
        collection(db, 'tenants', tenantId, 'ptSessions'),
        where('memberId', '==', targetPayMemberId),
      ),
      (snap) => {
        setPtSessions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PtSession, 'id'>) })),
        );
      },
      () => {},
    );

    const hydrateLocalWalletAndEmis = () => {
      const snap = loadLocalErpSnapshot(tenantId);
      setWalletTransactions(
        snap.walletTransactions.filter((w) => w.memberId === targetPayMemberId || canListTenantMembers),
      );
      setInstallments(
        snap.installments.filter((i) => i.memberId === targetPayMemberId || canListTenantMembers),
      );
    };

    firebaseUser
      .getIdToken()
      .then((token) =>
        fetch('/api/erp/overview', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) {
          hydrateLocalWalletAndEmis();
          return;
        }
        if (Array.isArray(data.walletTransactions)) setWalletTransactions(data.walletTransactions);
        if (Array.isArray(data.installments)) setInstallments(data.installments);
      })
      .catch(() => {
        hydrateLocalWalletAndEmis();
      });

    const unsubStoreCategories = onSnapshot(
      collection(db, 'tenants', tenantId, 'storeCategories'),
      (snap) => {
        setStoreCategories(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreCategory, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubStoreItems = onSnapshot(
      collection(db, 'tenants', tenantId, 'storeItems'),
      (snap) => {
        setStoreItems(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreItem, 'id'>) })),
        );
      },
      () => {},
    );

    const storeOrdersSource = canListTenantMembers
      ? collection(db, 'tenants', tenantId, 'storeOrders')
      : query(
          collection(db, 'tenants', tenantId, 'storeOrders'),
          where('memberUid', '==', firebaseUser.uid),
        );

    const unsubStoreOrders = onSnapshot(
      storeOrdersSource,
      (snap) => {
        setStoreOrders(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreOrder, 'id'>) })),
        );
      },
      () => {},
    );

    const nutritionSource = canListTenantMembers
      ? query(
          collection(db, 'tenants', tenantId, 'nutritionLogs'),
          where('memberId', '==', targetPayMemberId),
        )
      : query(
          collection(db, 'tenants', tenantId, 'nutritionLogs'),
          where('memberUid', '==', firebaseUser.uid),
        );

    const unsubNutritionLogs = onSnapshot(
      nutritionSource,
      (snap) => {
        setNutritionLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NutritionLog, 'id'>) })),
        );
      },
      () => {},
    );

    const personalWorkoutsSource = canListTenantMembers
      ? query(
          collection(db, 'tenants', tenantId, 'personalWorkouts'),
          where('memberId', '==', targetPayMemberId),
        )
      : query(
          collection(db, 'tenants', tenantId, 'personalWorkouts'),
          where('memberUid', '==', firebaseUser.uid),
        );

    const unsubPersonalWorkouts = onSnapshot(
      personalWorkoutsSource,
      (snap) => {
        setPersonalWorkouts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PersonalWorkout, 'id'>) })),
        );
      },
      () => {},
    );

    const personalWorkoutLogsSource = canListTenantMembers
      ? query(
          collection(db, 'tenants', tenantId, 'personalWorkoutLogs'),
          where('memberId', '==', targetPayMemberId),
        )
      : query(
          collection(db, 'tenants', tenantId, 'personalWorkoutLogs'),
          where('memberUid', '==', firebaseUser.uid),
        );

    const unsubPersonalWorkoutLogs = onSnapshot(
      personalWorkoutLogsSource,
      (snap) => {
        setPersonalWorkoutLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PersonalWorkoutLog, 'id'>) })),
        );
      },
      () => {},
    );

    return () => {
      unsubWorkouts();
      unsubClasses();
      unsubBookings();
      unsubWaitlists();
      unsubMemberPayments();
      unsubAttendance();
      unsubMetrics();
      unsubHabits();
      unsubPt();
      unsubStoreCategories();
      unsubStoreItems();
      unsubStoreOrders();
      unsubNutritionLogs();
      unsubPersonalWorkouts();
      unsubPersonalWorkoutLogs();
    };
  }, [firebaseUser, tenantId, canListTenantMembers, effectiveMemberId, isDevPreviewSession]);

  const activeWorkout = useMemo(() => {
    if (memberRecord) {
      return getActiveWorkoutForMember(workouts, memberRecord.id);
    }
    if (firebaseUser) {
      return workouts.find((w) => w.memberUid === firebaseUser.uid && w.isActive) ?? null;
    }
    return null;
  }, [workouts, memberRecord, firebaseUser]);

  const walletBalanceInr = useMemo(() => {
    return walletTransactions.reduce(
      (sum, tx) => sum + (tx.txType === 'credit' ? tx.amountInr : -tx.amountInr),
      0,
    );
  }, [walletTransactions]);

  // On-demand GPS Geofence & 1-tap Digital Pass check-in (server-authoritative)
  const recordPassCheckIn = useCallback(
    async (gps?: GpsCheckInPayload): Promise<PassCheckInResult> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberName = memberRecord?.name || profile?.name || 'Member';
      const now = new Date();
      const isoNow = now.toISOString();
      const todayIso = formatLocalDateIso(now);

      const existingActive =
        attendanceRecords.find(
          (r) =>
            r.status !== 'checked_out' &&
            (r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso)),
        ) ?? null;

      if (existingActive) {
        return { attendance: existingActive, alreadyActive: true };
      }

      const dailyLimit = tenant?.dailyCheckInLimit ?? 4;
      const todaysCount = attendanceRecords.filter(
        (r) => r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso),
      ).length;

      if (todaysCount >= dailyLimit) {
        throw new Error(`Daily check-in limit (${dailyLimit}) reached for today.`);
      }

      const clubLat = typeof tenant?.lat === 'number' ? tenant.lat : 12.9716;
      const clubLng = typeof tenant?.lng === 'number' ? tenant.lng : 77.6412;

      if (isDevPreviewSession) {
        let computedDistanceM: number | undefined;
        if (gps?.verifiedByGps && typeof gps.lat === 'number' && typeof gps.lng === 'number') {
          if (typeof gps.accuracyM === 'number' && gps.accuracyM > 100) {
            throw new Error(
              `GPS accuracy (${Math.round(gps.accuracyM)}m) exceeds the 100m verification threshold.`,
            );
          }
          computedDistanceM = Math.round(
            calculateDistanceMeters(
              { lat: gps.lat, lng: gps.lng },
              { lat: clubLat, lng: clubLng },
            ),
          );
          const radiusM = clampGeofenceRadius(tenant?.geofenceRadiusMeters);
          if (computedDistanceM > radiusM) {
            throw new Error(
              `You are ${computedDistanceM}m away from ${tenant?.name || 'the club'}. Move within ${radiusM}m to check in.`,
            );
          }
        }
        const entry: Attendance = {
          id: `att_${Date.now().toString(36)}`,
          tenantId,
          memberId: targetMemberId,
          memberName: targetMemberName,
          method: gps?.verifiedByGps ? 'Geofence' : 'Pass',
          status: 'checked_in',
          dateIso: todayIso,
          checkInTime: isoNow,
          checkedInAt: isoNow,
          ...(gps?.verifiedByGps && typeof gps.lat === 'number' ? { checkInLat: gps.lat } : {}),
          ...(gps?.verifiedByGps && typeof gps.lng === 'number' ? { checkInLng: gps.lng } : {}),
          ...(typeof computedDistanceM === 'number' ? { checkInDistanceM: computedDistanceM } : {}),
          createdAt: isoNow,
        };
        setAttendanceRecords((prev) => [entry, ...prev]);
        return {
          attendance: entry,
          verifiedByGps: Boolean(gps?.verifiedByGps),
          distanceMeters: computedDistanceM,
        };
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to check in.');
      }

      const token = await firebaseUser.getIdToken();
      const useGeofenceRoute = Boolean(gps?.verifiedByGps);
      const endpoint = useGeofenceRoute ? '/api/attendance/geofence' : '/api/attendance/checkin';
      const requestBody = useGeofenceRoute
        ? {
            action: 'auto_check_in',
            lat: gps?.lat,
            lng: gps?.lng,
            accuracyM: gps?.accuracyM,
          }
        : {
            method: 'Pass',
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildMemberAuthHeaders(token),
        body: JSON.stringify(requestBody),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        attendance?: Attendance;
        alreadyCheckedIn?: boolean;
        alreadyActive?: boolean;
        distanceM?: number;
        distanceMeters?: number;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Check-in verification failed.');
      }

      const serverDistance = data.distanceM ?? data.distanceMeters;
      const resolvedAttendance: Attendance = data.attendance ?? {
        id: `att_${Date.now().toString(36)}`,
        tenantId,
        memberId: targetMemberId,
        memberName: targetMemberName,
        method: useGeofenceRoute ? 'Geofence' : 'Pass',
        status: 'checked_in',
        dateIso: todayIso,
        checkInTime: isoNow,
        checkedInAt: isoNow,
        ...(typeof gps?.lat === 'number' ? { checkInLat: gps.lat } : {}),
        ...(typeof gps?.lng === 'number' ? { checkInLng: gps.lng } : {}),
        ...(typeof serverDistance === 'number' ? { checkInDistanceM: serverDistance } : {}),
        createdAt: isoNow,
      };

      return {
        attendance: resolvedAttendance,
        alreadyActive: data.alreadyCheckedIn || data.alreadyActive,
        verifiedByGps: useGeofenceRoute,
        distanceMeters: serverDistance,
      };
    },
    [
      tenantId,
      memberRecord?.id,
      memberRecord?.name,
      firebaseUser,
      profile?.name,
      attendanceRecords,
      tenant?.dailyCheckInLimit,
      tenant?.geofenceRadiusMeters,
      tenant?.name,
      tenant?.lat,
      tenant?.lng,
      isDevPreviewSession,
    ],
  );

  const recordPassCheckOut = useCallback(
    async (attendanceId: string, gps?: GpsCheckInPayload): Promise<PassCheckOutResult> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const target = attendanceRecords.find((a) => a.id === attendanceId);
      const isoNow = new Date().toISOString();
      const durationMinutes = target
        ? computeMinutesBetween(String(target.checkInTime || target.createdAt || isoNow), isoNow)
        : 1;

      if (isDevPreviewSession) {
        const clubLat = typeof tenant?.lat === 'number' ? tenant.lat : 12.9716;
        const clubLng = typeof tenant?.lng === 'number' ? tenant.lng : 77.6412;
        const computedOutDist =
          typeof gps?.lat === 'number' && typeof gps?.lng === 'number'
            ? Math.round(
                calculateDistanceMeters(
                  { lat: gps.lat, lng: gps.lng },
                  { lat: clubLat, lng: clubLng },
                ),
              )
            : null;
        setAttendanceRecords((prev) =>
          prev.map((a) =>
            a.id === attendanceId
              ? {
                  ...a,
                  status: 'checked_out',
                  checkOutTime: isoNow,
                  checkedOutAt: isoNow,
                  durationMinutes,
                  checkOutLat: gps?.lat ?? null,
                  checkOutLng: gps?.lng ?? null,
                  checkOutDistanceM: computedOutDist,
                  checkOutConfirmationStatus: 'confirmed',
                }
              : a,
          ),
        );
        return { durationMinutes };
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to check out.');
      }

      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/attendance/checkout', {
        method: 'POST',
        headers: buildMemberAuthHeaders(token),
        body: JSON.stringify({
          attendanceId,
          ...(typeof gps?.lat === 'number' && typeof gps?.lng === 'number'
            ? {
                lat: gps.lat,
                lng: gps.lng,
                accuracyM: gps.accuracyM,
              }
            : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        durationMinutes?: number;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Unable to verify check-out.');
      }
      return { durationMinutes: body.durationMinutes ?? durationMinutes };
    },
    [tenantId, attendanceRecords, isDevPreviewSession, firebaseUser, tenant?.lat, tenant?.lng],
  );

  const confirmGpsCheckOut = useCallback(
    async (
      attendanceId: string,
      action: 'confirm_checkout' | 'still_inside' | 'trigger_prompt',
    ) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();

      if (action === 'trigger_prompt') {
        const promptMsg = `Did you finish your workout at ${tenant?.name || 'the club'}?`;
        if (isDevPreviewSession) {
          setAttendanceRecords((prev) =>
            prev.map((a) =>
              a.id === attendanceId
                ? {
                    ...a,
                    checkOutDistanceM: 128,
                    checkOutPromptMessage: promptMsg,
                    checkOutConfirmationStatus: 'pending',
                  }
                : a,
            ),
          );
          return;
        }
        if (!firebaseUser) {
          throw new Error('Sign in with your verified member account.');
        }
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/attendance/geofence', {
          method: 'POST',
          headers: buildMemberAuthHeaders(token),
          body: JSON.stringify({ action: 'trigger_prompt', attendanceId }),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(body.error || 'Unable to trigger check-out confirmation prompt.');
        }
        return;
      }

      if (action === 'confirm_checkout') {
        if (isDevPreviewSession) {
          await recordPassCheckOut(attendanceId);
          return;
        }
        if (!firebaseUser) {
          throw new Error('Sign in with your verified member account.');
        }
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/attendance/geofence', {
          method: 'POST',
          headers: buildMemberAuthHeaders(token),
          body: JSON.stringify({ action: 'confirm_checkout', attendanceId }),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(body.error || 'Unable to confirm GPS check-out.');
        }
        return;
      }

      // action === 'still_inside'
      if (isDevPreviewSession) {
        setAttendanceRecords((prev) =>
          prev.map((a) =>
            a.id === attendanceId
              ? {
                  ...a,
                  checkOutConfirmationStatus: 'still_inside',
                  checkOutPromptMessage: null,
                }
              : a,
          ),
        );
        return;
      }
      if (!firebaseUser) return;
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/attendance/geofence', {
        method: 'POST',
        headers: buildMemberAuthHeaders(token),
        body: JSON.stringify({ action: 'still_inside', attendanceId }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Unable to keep floor session active.');
      }
    },
    [tenantId, tenant?.name, assertMemberWritable, buildMemberAuthHeaders, isDevPreviewSession, firebaseUser, recordPassCheckOut],
  );

  const toggleClassBooking = useCallback(
    async (classId: string, currentlyBooked: boolean) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const cls = classes.find((c) => c.id === classId);
      if (!cls) throw new Error('Class not found.');

      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberName = memberRecord?.name || profile?.name || 'Member';

      if (isDevPreviewSession) {
        const bookingId = `${classId}_${targetMemberId}`;
        if (currentlyBooked) {
          setClassBookings((prev) =>
            prev.map((b) => (b.classId === classId ? { ...b, status: 'cancelled' } : b)),
          );
          setClasses((prev) =>
            prev.map((c) =>
              c.id === classId ? { ...c, bookedCount: Math.max(0, c.bookedCount - 1) } : c,
            ),
          );
        } else {
          if (cls.bookedCount >= cls.capacity) throw new Error('Class is full.');
          const booking: ClassBooking = {
            id: bookingId,
            tenantId,
            classId,
            classTitle: cls.title,
            dateIso: cls.dateIso,
            startTime: cls.startTime,
            memberId: targetMemberId,
            memberUid: firebaseUser?.uid ?? 'dev-preview-user',
            memberName: targetMemberName,
            status: 'booked',
            createdAt: new Date().toISOString(),
          };
          setClassBookings((prev) => [booking, ...prev.filter((b) => b.classId !== classId)]);
          setClasses((prev) =>
            prev.map((c) =>
              c.id === classId ? { ...c, bookedCount: Math.min(c.capacity, c.bookedCount + 1) } : c,
            ),
          );
        }
        return;
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to book a class spot.');
      }

      try {
        const token = await firebaseUser.getIdToken();
        const endpoint = currentlyBooked ? '/api/classes/cancel' : '/api/classes/book';
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: buildMemberAuthHeaders(token),
          body: JSON.stringify({ classId }),
        });
        if (res.ok) return;
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status < 500 && res.status !== 404) {
          throw new Error(data.error || 'Could not update your class booking.');
        }
      } catch (err) {
        if (err instanceof Error && !(err instanceof TypeError)) {
          throw err;
        }
      }

      const bookingDocId = `${classId}_${targetMemberId}`;
      const classRef = doc(db, 'tenants', tenantId, 'classes', classId);
      const bookingRef = doc(db, 'tenants', tenantId, 'classBookings', bookingDocId);

      await runTransaction(db, async (tx) => {
        const classSnap = await tx.get(classRef);
        if (!classSnap.exists()) throw new Error('Class no longer exists.');
        const classData = classSnap.data() as GymClass;
        const bookingSnap = await tx.get(bookingRef);

        if (currentlyBooked) {
          if (bookingSnap.exists() && bookingSnap.data().status === 'booked') {
            tx.update(bookingRef, { status: 'cancelled' });
            tx.update(classRef, { bookedCount: Math.max(0, (classData.bookedCount || 0) - 1) });
          }
          return;
        }

        if ((classData.bookedCount || 0) >= classData.capacity) {
          throw new Error('Class reached full capacity.');
        }

        if (bookingSnap.exists()) {
          tx.update(bookingRef, { status: 'booked' });
        } else {
          tx.set(bookingRef, {
            tenantId,
            classId,
            classTitle: classData.title,
            dateIso: classData.dateIso,
            startTime: classData.startTime,
            memberId: targetMemberId,
            memberUid: firebaseUser.uid,
            memberName: targetMemberName,
            status: 'booked',
            createdAt: serverTimestamp(),
          });
        }
        tx.update(classRef, { bookedCount: (classData.bookedCount || 0) + 1 });
      });
    },
    [tenantId, classes, memberRecord, firebaseUser, profile?.name, assertMemberWritable, buildMemberAuthHeaders, isDevPreviewSession],
  );

  const joinClassWaitlist = useCallback(
    async (classId: string) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberName = memberRecord?.name || profile?.name || 'Member';
      const cls = classes.find((c) => c.id === classId);

      if (isDevPreviewSession && memberRecord) {
        if (!cls) throw new Error('Class not found.');
        const existing = classWaitlists.find((w) => w.classId === classId && w.status === 'waiting');
        if (existing) return { alreadyWaiting: true, waitlistId: existing.id };
        const created: ClassWaitlist = {
          id: `${classId}_${targetMemberId}`,
          tenantId,
          classId,
          classTitle: cls.title,
          dateIso: cls.dateIso,
          startTime: cls.startTime,
          memberId: targetMemberId,
          memberUid: memberRecord.uid,
          memberName: targetMemberName,
          status: 'waiting',
          createdAt: new Date().toISOString(),
        };
        setClassWaitlists((prev) => [created, ...prev]);
        return { waitlistId: created.id };
      }

      if (!firebaseUser) throw new Error('Sign in to join class waitlist.');
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/classes/waitlist/join', {
          method: 'POST',
          headers: buildMemberAuthHeaders(token),
          body: JSON.stringify({ classId }),
        });
        if (res.ok) {
          return (await res.json()) as { waitlistId?: string; alreadyWaiting?: boolean };
        }
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status < 500 && res.status !== 404) {
          throw new Error(data.error || 'Could not join class waitlist.');
        }
      } catch (err) {
        if (err instanceof Error && !(err instanceof TypeError)) {
          throw err;
        }
      }

      if (!cls) throw new Error('Class not found.');
      const existing = classWaitlists.find((w) => w.classId === classId && w.status === 'waiting');
      if (existing) return { alreadyWaiting: true, waitlistId: existing.id };

      const waitId = `${classId}_${targetMemberId}`;
      await setDoc(doc(db, 'tenants', tenantId, 'classWaitlists', waitId), {
        tenantId,
        classId,
        classTitle: cls.title,
        dateIso: cls.dateIso,
        startTime: cls.startTime,
        memberId: targetMemberId,
        memberUid: firebaseUser.uid,
        memberName: targetMemberName,
        status: 'waiting',
        createdAt: serverTimestamp(),
      });
      return { waitlistId: waitId };
    },
    [isDevPreviewSession, tenantId, memberRecord, profile?.name, classes, classWaitlists, firebaseUser, assertMemberWritable, buildMemberAuthHeaders],
  );

  const requestSelfFreeze = useCallback(
    async (days: number, reason: string) => {
      if (!memberRecord || !tenantId) throw new Error('Member profile not found.');
      assertMemberWritable();
      const safeDays = Math.max(1, Math.min(90, Math.round(days)));

      if (isDevPreviewSession) {
        const nextExpiryDate = addDaysToIsoDate(memberRecord.expiryDate, safeDays);
        setMemberRecord({
          ...memberRecord,
          status: 'paused',
          expiryDate: nextExpiryDate,
          freezeUntil: addDaysToIsoDate(formatLocalDateIso(), safeDays),
          freezeDaysUsed: (memberRecord.freezeDaysUsed ?? 0) + safeDays,
        });
        return { nextExpiryDate };
      }
      if (!firebaseUser) throw new Error('Sign in to request membership freeze.');

      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/members/freeze', {
          method: 'POST',
          headers: buildMemberAuthHeaders(token),
          body: JSON.stringify({ days: safeDays, reason }),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as { nextExpiryDate?: string };
          if (data.nextExpiryDate) return { nextExpiryDate: data.nextExpiryDate };
        } else {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status < 500 && res.status !== 404) {
            throw new Error(data.error || 'Could not apply freeze.');
          }
        }
      } catch (err) {
        if (err instanceof Error && !(err instanceof TypeError)) {
          throw err;
        }
      }

      const nextExpiryDate = shiftExpiryByFreezeDays(memberRecord.expiryDate, safeDays);
      const freezeUntil = addDaysToIsoDate(formatLocalDateIso(), safeDays);
      const batch = writeBatch(db);
      batch.update(doc(db, 'tenants', tenantId, 'members', memberRecord.id), {
        status: 'paused',
        expiryDate: nextExpiryDate,
        freezeUntil,
        freezeDaysUsed: (memberRecord.freezeDaysUsed ?? 0) + safeDays,
      });
      const reqRef = doc(collection(db, 'tenants', tenantId, 'freezeRequests'));
      batch.set(reqRef, {
        tenantId,
        memberId: memberRecord.id,
        memberName: memberRecord.name,
        days: safeDays,
        reason: reason.trim() || 'Self-service freeze',
        previousExpiryDate: memberRecord.expiryDate,
        nextExpiryDate,
        status: 'approved',
        requestedByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return { nextExpiryDate };
    },
    [isDevPreviewSession, tenantId, memberRecord, firebaseUser],
  );

  const unfreezeMembership = useCallback(async () => {
    if (!memberRecord || !tenantId) throw new Error('Member profile not found.');
    assertMemberWritable();
    if (isDevPreviewSession) {
      setMemberRecord({
        ...memberRecord,
        status: 'active',
        freezeUntil: null,
        frozenUntil: null,
      });
      return;
    }
    if (!firebaseUser) throw new Error('Sign in to resume your membership.');
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/members/unfreeze', {
        method: 'POST',
        headers: buildMemberAuthHeaders(token),
        body: JSON.stringify({ memberId: memberRecord.id }),
      });
      if (res.ok) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status < 500 && res.status !== 404) {
        throw new Error(data.error || 'Could not resume membership.');
      }
    } catch (err) {
      if (err instanceof Error && !(err instanceof TypeError)) {
        throw err;
      }
    }
    await updateDoc(doc(db, 'tenants', tenantId, 'members', memberRecord.id), {
      status: 'active',
      freezeUntil: null,
      frozenUntil: null,
    });
  }, [memberRecord, tenantId, assertMemberWritable, buildMemberAuthHeaders, isDevPreviewSession, firebaseUser]);

  useEffect(() => {
    if (!memberRecord) return;
    if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) return;
    if (shouldAutoResumeFrozenMember(memberRecord, formatLocalDateIso())) {
      void unfreezeMembership().catch(() => {});
    }
  }, [memberRecord, tenant, isInspectReadOnly, unfreezeMembership]);

  const saveBodyMetric = useCallback(
    async (input: SaveBodyMetricInput) => {
      if (!tenantId || !memberRecord) throw new Error('Member profile not ready.');
      assertMemberWritable();
      const todayIso = formatLocalDateIso();
      if (isDevPreviewSession) {
        const item: BodyMetric = {
          id: `bm_${Date.now().toString(36)}`,
          tenantId,
          memberId: memberRecord.id,
          memberName: memberRecord.name,
          recordedByUid: 'dev-preview-user',
          recordedAt: todayIso,
          ...input,
          createdAt: new Date().toISOString(),
        };
        setBodyMetrics((prev) => [item, ...prev]);
        return;
      }
      if (!firebaseUser) throw new Error('Sign in required.');
      await addDoc(collection(db, 'tenants', tenantId, 'bodyMetrics'), {
        tenantId,
        memberId: memberRecord.id,
        memberName: memberRecord.name,
        recordedByUid: firebaseUser.uid,
        recordedAt: todayIso,
        weightKg: input.weightKg ?? null,
        bodyFatPct: input.bodyFatPct ?? null,
        squat1RmKg: input.squat1RmKg ?? null,
        bench1RmKg: input.bench1RmKg ?? null,
        deadlift1RmKg: input.deadlift1RmKg ?? null,
        notes: input.notes?.trim() || null,
        createdAt: serverTimestamp(),
      });
    },
    [tenantId, memberRecord, assertMemberWritable, isDevPreviewSession, firebaseUser],
  );

  const saveDailyHabit = useCallback(
    async (input: SaveDailyHabitInput) => {
      if (!tenantId || !memberRecord) throw new Error('Member profile not ready.');
      assertMemberWritable();
      const todayIso = formatLocalDateIso();
      const docId = `${todayIso}_${memberRecord.id}`;
      if (isDevPreviewSession) {
        const next: DailyHabit = {
          id: docId,
          tenantId,
          memberId: memberRecord.id,
          dateIso: todayIso,
          ...input,
          updatedAt: new Date().toISOString(),
        };
        setDailyHabits((prev) => [next, ...prev.filter((h) => h.id !== docId)]);
        return;
      }
      await setDoc(doc(db, 'tenants', tenantId, 'dailyHabits', docId), {
        tenantId,
        memberId: memberRecord.id,
        dateIso: todayIso,
        waterLitres: input.waterLitres,
        stepsCount: input.stepsCount,
        sleepHours: input.sleepHours,
        workoutDone: input.workoutDone,
        updatedAt: serverTimestamp(),
      });
    },
    [tenantId, memberRecord, assertMemberWritable, isDevPreviewSession],
  );

  const toggleLeaderboardOptIn = useCallback(
    async (optIn: boolean) => {
      if (!tenantId || !memberRecord) return;
      assertMemberWritable();
      if (isDevPreviewSession) {
        setMemberRecord({ ...memberRecord, leaderboardOptIn: optIn });
        return;
      }
      await updateDoc(doc(db, 'tenants', tenantId, 'members', memberRecord.id), {
        leaderboardOptIn: optIn,
      });
    },
    [tenantId, memberRecord, assertMemberWritable, isDevPreviewSession],
  );

  const signWaiver = useCallback(async () => {
    if (!tenantId || !memberRecord) return;
    assertMemberWritable();
    const nowIso = new Date().toISOString();
    if (isDevPreviewSession) {
      setMemberRecord({ ...memberRecord, waiverSignedAt: nowIso, parqCompletedAt: nowIso });
      return;
    }
    await updateDoc(doc(db, 'tenants', tenantId, 'members', memberRecord.id), {
      waiverSignedAt: nowIso,
      parqCompletedAt: nowIso,
    });
  }, [tenantId, memberRecord, assertMemberWritable, isDevPreviewSession]);

  const reportEquipmentIssue = useCallback(
    async (input: { equipmentName: string; issueSummary: string }) => {
      assertMemberWritable();
      const storeTenantId = tenantId || 'ironforge-bengaluru';
      const saveLocal = () => {
        patchLocalErpSnapshot(storeTenantId, (curr) => ({
          ...curr,
          equipmentTickets: [
            {
              id: `tkt_${Date.now().toString(36)}`,
              tenantId: storeTenantId,
              equipmentName: input.equipmentName.trim(),
              issueSummary: input.issueSummary.trim(),
              priority: 'medium',
              status: 'open',
              reportedByName: memberRecord?.name || profile?.name || 'Member',
              createdAt: new Date().toISOString(),
            },
            ...curr.equipmentTickets,
          ],
        }));
      };

      if (isDevPreviewSession) {
        saveLocal();
        return;
      }
      if (!firebaseUser) throw new Error('Sign in required to submit equipment report.');
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/erp/operations', {
          method: 'POST',
          headers: buildMemberAuthHeaders(token),
          body: JSON.stringify({
            action: 'create_ticket',
            equipmentName: input.equipmentName.trim(),
            issueSummary: input.issueSummary.trim(),
            priority: 'medium',
          }),
        });
        if (res.ok) return;
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status < 500 && res.status !== 404) {
          throw new Error(data.error || 'Could not report equipment issue.');
        }
      } catch (err) {
        if (err instanceof Error && !(err instanceof TypeError)) {
          throw err;
        }
      }
      saveLocal();
    },
    [
      assertMemberWritable,
      buildMemberAuthHeaders,
      isDevPreviewSession,
      firebaseUser,
      tenantId,
      memberRecord?.name,
      profile?.name,
    ],
  );

  const addToCart = useCallback((itemId: string, delta = 1) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === itemId);
      if (!existing) {
        return delta > 0 ? [...prev, { itemId, quantity: delta }] : prev;
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) return prev.filter((c) => c.itemId !== itemId);
      return prev.map((c) => (c.itemId === itemId ? { ...c, quantity: nextQty } : c));
    });
  }, []);

  const setCartQty = useCallback((itemId: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((c) => c.itemId !== itemId);
      const existing = prev.find((c) => c.itemId === itemId);
      if (!existing) return [...prev, { itemId, quantity }];
      return prev.map((c) => (c.itemId === itemId ? { ...c, quantity } : c));
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const placeStoreOrder = useCallback(
    async (input: PlaceStoreOrderInput): Promise<StoreOrder> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('Gym Store & POS ordering requires Fixia GymOS Pro.');
      }
      const resolvedLines = cart
        .map((entry) => {
          const item = storeItems.find((i) => i.id === entry.itemId);
          if (!item) return null;
          return { item, quantity: entry.quantity };
        })
        .filter((x): x is { item: StoreItem; quantity: number } => x !== null);

      const orderItems = resolvedLines.map(({ item, quantity }) => ({
        itemId: item.id,
        name: item.name,
        variantLabel: item.variantLabel ?? null,
        qty: quantity,
        unitPriceInr: item.priceInr,
      }));

      const validation = validateStoreCartAgainstStock(orderItems, storeItems);
      if (!validation.valid) {
        throw new Error(validation.error || 'One or more items in your bag are out of stock.');
      }

      const subtotalInr = calculateCartSubtotal(orderItems);
      const orderCode = generateStoreOrderCode();
      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberName = memberRecord?.name || profile?.name || 'Member';
      const paymentStatus =
        input.paymentMethod === 'direct_upi'
          ? ('pending_verification' as const)
          : ('pay_at_desk' as const);
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const created: StoreOrder = {
          id: `ord_${Date.now().toString(36)}`,
          tenantId,
          orderCode,
          memberId: targetMemberId,
          memberUid: 'dev-preview-user',
          memberName: targetMemberName,
          memberPhone: memberRecord?.phone ?? null,
          items: orderItems,
          subtotalInr,
          paymentMethod: input.paymentMethod,
          paymentStatus,
          fulfillmentStatus: 'placed',
          utrReference: input.utrReference ?? null,
          notes: input.notes ?? null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setStoreOrders((prev) => [created, ...prev]);
        setCart([]);
        return created;
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to place a store order.');
      }

      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/store/create-order', {
        method: 'POST',
        headers: buildMemberAuthHeaders(token),
        body: JSON.stringify({
          items: orderItems,
          paymentMethod: input.paymentMethod,
          utrReference: input.utrReference ?? null,
          notes: input.notes ?? null,
        }),
      });
      const errOrData = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: StoreOrder;
      };
      if (!res.ok || !errOrData.order) {
        throw new Error(errOrData.error || 'Unable to place store order.');
      }
      setCart([]);
      return errOrData.order;
    },
    [cart, storeItems, tenantId, tenant, memberRecord, firebaseUser, profile?.name, assertMemberWritable, buildMemberAuthHeaders, isDevPreviewSession],
  );

  const cancelStoreOrder = useCallback(
    async (orderId: string) => {
      if (!tenantId) return;
      assertMemberWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('Gym Store & POS ordering requires Fixia GymOS Pro.');
      }
      if (isDevPreviewSession) {
        setStoreOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, fulfillmentStatus: 'cancelled' } : o)),
        );
        return;
      }
      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to cancel a store order.');
      }
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/store/cancel-order', {
        method: 'POST',
        headers: buildMemberAuthHeaders(token),
        body: JSON.stringify({ orderId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to cancel store order.');
      }
    },
    [tenantId, tenant, assertMemberWritable, buildMemberAuthHeaders, isDevPreviewSession, firebaseUser],
  );

  const saveNutritionLog = useCallback(
    async (input: SaveNutritionLogInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberUid = firebaseUser?.uid || 'dev-preview-user';
      const docId = `${targetMemberId}_${input.dateIso}`;
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const entry: NutritionLog = {
          id: docId,
          tenantId,
          memberId: targetMemberId,
          memberUid: targetMemberUid,
          ...input,
          updatedAt: nowIso,
        };
        setNutritionLogs((prev) => [entry, ...prev.filter((l) => l.id !== docId)]);
        return;
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to save nutrition logs.');
      }

      await setDoc(
        doc(db, 'tenants', tenantId, 'nutritionLogs', docId),
        {
          tenantId,
          memberId: targetMemberId,
          memberUid: firebaseUser.uid,
          dateIso: input.dateIso,
          calorieTarget: input.calorieTarget,
          proteinTargetG: input.proteinTargetG,
          carbsTargetG: input.carbsTargetG,
          fatsTargetG: input.fatsTargetG,
          waterTargetL: input.waterTargetL,
          waterLoggedL: input.waterLoggedL,
          meals: input.meals,
          supplementsTaken: input.supplementsTaken,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    },
    [tenantId, memberRecord?.id, firebaseUser, assertMemberWritable, isDevPreviewSession],
  );

  const savePersonalWorkout = useCallback(
    async (input: SavePersonalWorkoutInput): Promise<PersonalWorkout> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const cleanTitle = input.title.trim();
      if (cleanTitle.length < 2) {
        throw new Error('Give your personal workout a title (at least 2 characters).');
      }
      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberUid = firebaseUser?.uid || 'dev-preview-user';
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const id = input.id || `pw_${Date.now().toString(36)}`;
        const next: PersonalWorkout = {
          id,
          tenantId,
          memberId: targetMemberId,
          memberUid: targetMemberUid,
          title: cleanTitle,
          focusGroups: input.focusGroups.slice(0, 10),
          exercises: input.exercises.slice(0, 25),
          createdAt:
            personalWorkouts.find((w) => w.id === id)?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };
        setPersonalWorkouts((prev) => [next, ...prev.filter((w) => w.id !== id)]);
        return next;
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to save personal workouts.');
      }

      if (input.id) {
        const existing = personalWorkouts.find((w) => w.id === input.id);
        await updateDoc(doc(db, 'tenants', tenantId, 'personalWorkouts', input.id), {
          title: cleanTitle,
          focusGroups: input.focusGroups.slice(0, 10),
          exercises: input.exercises.slice(0, 25),
          updatedAt: serverTimestamp(),
        });
        return {
          id: input.id,
          tenantId,
          memberId: existing?.memberId ?? targetMemberId,
          memberUid: existing?.memberUid ?? firebaseUser.uid,
          title: cleanTitle,
          focusGroups: input.focusGroups.slice(0, 10),
          exercises: input.exercises.slice(0, 25),
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };
      }

      const payload = {
        tenantId,
        memberId: targetMemberId,
        memberUid: firebaseUser.uid,
        title: cleanTitle,
        focusGroups: input.focusGroups.slice(0, 10),
        exercises: input.exercises.slice(0, 25),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'tenants', tenantId, 'personalWorkouts'), payload);
      return {
        id: ref.id,
        tenantId,
        memberId: targetMemberId,
        memberUid: firebaseUser.uid,
        title: cleanTitle,
        focusGroups: input.focusGroups.slice(0, 10),
        exercises: input.exercises.slice(0, 25),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    },
    [tenantId, memberRecord?.id, firebaseUser, assertMemberWritable, isDevPreviewSession, personalWorkouts],
  );

  const deletePersonalWorkout = useCallback(
    async (workoutId: string) => {
      if (!tenantId) return;
      assertMemberWritable();
      if (isDevPreviewSession) {
        setPersonalWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
        return;
      }
      if (!firebaseUser) return;
      await deleteDoc(doc(db, 'tenants', tenantId, 'personalWorkouts', workoutId));
    },
    [tenantId, assertMemberWritable, isDevPreviewSession, firebaseUser],
  );

  const logPersonalWorkoutSession = useCallback(
    async (input: LogPersonalWorkoutSessionInput): Promise<PersonalWorkoutLog> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertMemberWritable();
      const targetMemberId = memberRecord?.id || firebaseUser?.uid || 'mem_rohan';
      const targetMemberUid = firebaseUser?.uid || 'dev-preview-user';
      const todayIso = formatLocalDateIso();
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const entry: PersonalWorkoutLog = {
          id: `pwl_${Date.now().toString(36)}`,
          tenantId,
          memberId: targetMemberId,
          memberUid: targetMemberUid,
          personalWorkoutId: input.personalWorkoutId,
          workoutTitle: input.workoutTitle,
          dateIso: todayIso,
          durationMinutes: Math.max(1, Math.round(input.durationMinutes)),
          totalVolumeKg: Math.max(0, Math.round(input.totalVolumeKg)),
          completedSets: Math.max(0, input.completedSets),
          totalSets: Math.max(0, input.totalSets),
          musclesTrained: input.musclesTrained.slice(0, 20),
          entries: input.entries.slice(0, 25),
          createdAt: nowIso,
        };
        setPersonalWorkoutLogs((prev) => [entry, ...prev]);
        return entry;
      }

      if (!firebaseUser) {
        throw new Error('Sign in with your verified member account to log workout sessions.');
      }

      const payload = {
        tenantId,
        memberId: targetMemberId,
        memberUid: firebaseUser.uid,
        personalWorkoutId: input.personalWorkoutId,
        workoutTitle: input.workoutTitle.trim().slice(0, 120),
        dateIso: todayIso,
        durationMinutes: Math.max(1, Math.min(600, Math.round(input.durationMinutes))),
        totalVolumeKg: Math.max(0, Math.min(500000, Math.round(input.totalVolumeKg))),
        completedSets: Math.max(0, Math.min(200, input.completedSets)),
        totalSets: Math.max(0, Math.min(200, input.totalSets)),
        musclesTrained: input.musclesTrained.slice(0, 20),
        entries: input.entries.slice(0, 25),
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'tenants', tenantId, 'personalWorkoutLogs'), payload);
      return {
        id: ref.id,
        ...payload,
        createdAt: nowIso,
      };
    },
    [tenantId, memberRecord?.id, firebaseUser, isDevPreviewSession],
  );

  const cartItemCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart],
  );

  const memberTabs = useMemo<MobileTabItem[]>(
    () => [
      { to: '/member/pass', label: t('tab.home'), icon: Home },
      { to: '/member/workouts', label: t('tab.workouts'), icon: Dumbbell },
      { to: '/member/muscles', label: t('tab.explore'), icon: Compass },
      { to: '/member/nutrition', label: t('tab.progress'), icon: Activity },
      { to: '/member/profile', label: t('tab.profile'), icon: User, badgeCount: cartItemCount },
    ],
    [cartItemCount, t],
  );

  const memberQuickActions = useMemo<ShellQuickAction[]>(
    () => [
      {
        id: 'member-pass',
        label: t('qa.pass.label'),
        hint: t('qa.pass.hint'),
        icon: CreditCard,
        to: '/member/pass',
      },
      {
        id: 'member-muscles',
        label: t('qa.muscles.label'),
        hint: t('qa.muscles.hint'),
        icon: Dumbbell,
        to: '/member/muscles',
      },
      {
        id: 'member-nutrition',
        label: t('qa.nutrition.label'),
        hint: t('qa.nutrition.hint'),
        icon: Utensils,
        to: '/member/nutrition',
      },
      {
        id: 'member-store',
        label: t('qa.store.label'),
        hint: t('qa.store.hint'),
        icon: ShoppingBag,
        to: '/member/store',
      },
      {
        id: 'member-classes',
        label: t('qa.classes.label'),
        hint: t('qa.classes.hint'),
        icon: CalendarClock,
        to: '/member/classes',
      },
      {
        id: 'member-plans',
        label: t('qa.plans.label'),
        hint: t('qa.plans.hint'),
        icon: Layers,
        to: '/member/plans',
      },
    ].filter((item) => item.id !== 'member-store' || rolePermissions.member.canBrowseStore),
    [t, rolePermissions.member.canBrowseStore],
  );

  const commandEntries = useMemo<CommandPaletteEntry[]>(() => {
    const entries: CommandPaletteEntry[] = [
      {
        id: 'mem-nav-pass',
        group: 'Navigation',
        title: 'Digital Pass & Check-In',
        subtitle: 'Check in, view streak, and get club directions',
        to: '/member/pass',
      },
      {
        id: 'mem-nav-workouts',
        group: 'Navigation',
        title: 'Workouts, Muscle Explorer & My Routines',
        subtitle: activeWorkout ? activeWorkout.planTitle : 'Trainer plans & personal workouts',
        to: '/member/workouts',
      },
      {
        id: 'mem-nav-muscles',
        group: 'Quick Actions',
        title: 'Interactive Muscle Explorer',
        subtitle: 'Tap 20 muscle regions & build personal workouts',
        to: '/member/muscles',
      },
      {
        id: 'mem-nav-nutrition',
        group: 'Navigation',
        title: 'Daily Nutrition & Hydration Hub',
        subtitle: 'Macro rings, Indian quick-add meals & supplement stack',
        to: '/member/nutrition',
      },
      {
        id: 'mem-nav-store',
        group: 'Navigation',
        title: 'Gym Store & Supplements',
        subtitle: `${storeItems.filter((i) => i.isActive).length} club items · Direct UPI or Desk`,
        to: '/member/store',
      },
      {
        id: 'mem-nav-classes',
        group: 'Navigation',
        title: 'Group Classes & PT',
        subtitle: `${classes.length} upcoming classes · ${ptSessions.length} PT sessions`,
        to: '/member/classes',
      },
      {
        id: 'mem-nav-plans',
        group: 'Quick Actions',
        title: 'Membership Plans, Freeze & UPI Renewal',
        subtitle: `${plans.filter((p) => p.isActive).length} plans available`,
        to: '/member/plans',
      },
      {
        id: 'mem-nav-profile',
        group: 'Navigation',
        title: 'Profile, Habits & 1RM PRs',
        subtitle: 'Referral code, habits, PAR-Q waiver',
        to: '/member/profile',
      },
    ];
    return entries.filter((entry) => entry.id !== 'mem-nav-store' || rolePermissions.member.canBrowseStore);
  }, [classes.length, ptSessions.length, activeWorkout, plans, storeItems, rolePermissions.member.canBrowseStore]);

  const notifications = useMemo<AppNotificationItem[]>(() => {
    const items: AppNotificationItem[] = [];
    if (memberRecord?.expiryDate) {
      const v = computeMemberValidity(memberRecord.expiryDate, memberRecord.status);
      if (v.isExpired || v.isExpiringSoon) {
        items.push({
          id: 'mem-expiry',
          category: 'renewals',
          severity: v.isExpired ? 'urgent' : 'warning',
          title: v.isExpired ? 'Membership expired' : 'Membership expiring soon',
          description: `Valid until ${memberRecord.expiryDate}. Renew online via UPI.`,
          to: '/member/plans',
        });
      }
    }
    const readyOrders = storeOrders.filter((o) => o.fulfillmentStatus === 'ready_for_pickup');
    if (readyOrders.length > 0) {
      items.push({
        id: 'mem-store-ready',
        category: 'operations',
        severity: 'info',
        title: `Store order ${readyOrders[0]!.orderCode} ready for pickup`,
        description: 'Collect your items at the club front desk.',
        to: '/member/store',
      });
    }
    const pendingUpi = memberPayments.filter((p) => p.status === 'pending_verification');
    if (pendingUpi.length > 0) {
      items.push({
        id: 'mem-pending-upi',
        category: 'payments',
        severity: 'info',
        title: `${pendingUpi.length} UPI payment awaiting approval`,
        description: `UTR ${pendingUpi[0]!.gatewayPaymentId || ''} submitted to front desk`,
        to: '/member/plans',
      });
    }
    if (ptSessions.length > 0) {
      items.push({
        id: 'mem-upcoming-pt',
        category: 'operations',
        severity: 'info',
        title: 'Upcoming 1-on-1 PT session',
        description: `${ptSessions[0]!.focus} · ${ptSessions[0]!.sessionDate} ${ptSessions[0]!.startTime}`,
        to: '/member/classes',
      });
    }
    return items;
  }, [memberRecord, memberPayments, ptSessions, storeOrders]);

  return (
    <MobileShell
      title={tenant?.name || 'Fixia GMS'}
      subtitle={t('shell.subtitle')}
      portalTheme="member"
      tabs={memberTabs}
      topBanner={<WorkspaceStatusBanners />}
      commandEntries={commandEntries}
      notifications={notifications}
      quickActions={memberQuickActions}
      fabLabel={t('shell.fabLabel')}
      headerAction={
        <button
          type="button"
          onClick={toggleLocale}
          data-testid="member-locale-toggle"
          aria-label={locale === 'en' ? 'Switch Member app to Hindi' : 'Switch Member app to English'}
          title={locale === 'en' ? 'हिंदी में बदलें' : 'Switch to English'}
          className="h-9 px-2.5 rounded-xl bg-black/5 dark:bg-white/8 hover:bg-[#3DD6FF]/20 border border-black/8 dark:border-white/10 text-[11px] font-bold text-[#0B0F14] dark:text-[#F5F7FA] inline-flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0"
        >
          {locale === 'en' ? 'हिं' : 'EN'}
        </button>
      }
    >
      <Outlet
        context={{
          plans,
          memberRecord,
          activeWorkout,
          personalWorkouts,
          personalWorkoutLogs,
          savePersonalWorkout,
          deletePersonalWorkout,
          logPersonalWorkoutSession,
          classes,
          classBookings,
          classWaitlists,
          ptSessions,
          memberPayments,
          attendanceRecords,
          bodyMetrics,
          dailyHabits,
          walletTransactions,
          walletBalanceInr,
          installments,
          storeCategories,
          storeItems,
          storeOrders,
          nutritionLogs,
          cart,
          addToCart,
          setCartQty,
          clearCart,
          placeStoreOrder,
          cancelStoreOrder,
          saveNutritionLog,
          isPreviewFallbackMember,
          rolePermissions,
          loading,
          workoutsLoading,
          recordPassCheckIn,
          recordPassCheckOut,
          confirmGpsCheckOut,
          toggleClassBooking,
          joinClassWaitlist,
          requestSelfFreeze,
          unfreezeMembership,
          saveBodyMetric,
          saveDailyHabit,
          toggleLeaderboardOptIn,
          signWaiver,
          reportEquipmentIssue,
        }}
      />
    </MobileShell>
  );
}
