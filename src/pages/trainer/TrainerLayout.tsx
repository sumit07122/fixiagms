import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Bot, Calendar, Plus, Sparkles, User, Users } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { MobileShell, type MobileTabItem } from '../../layouts/MobileShell';
import type { ShellQuickAction } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceStatusBanners } from '../../components/banners/WorkspaceStatusBanners';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  BodyMetric,
  ClassBooking,
  CoachGoal,
  DietPreference,
  ExperienceLevel,
  GeneratedWorkoutPlan,
  GymClass,
  Member,
  PtPack,
  PtSession,
  RolePermissionMatrix,
  SessionStatus,
  WorkoutLog,
  WorkoutPlan,
  WorkoutTemplate,
} from '../../types/schema';
import { addDaysToIsoDate, computeMemberValidity, formatLocalDateIso } from '../../utils/gymOperations';
import { buildDevPreviewWorkout, sanitizePlanForFirestore } from '../../utils/aiCoach';
import {
  canCreateAiWorkoutPlan,
  isTenantAccessBlocked,
  isTrialExpiredReadOnly,
  resolveRolePermissions,
} from '../../utils/tenant';
import type { AppNotificationItem, CommandPaletteEntry } from '../../utils/dashboardAnalytics';

export interface CreatePtSessionInput {
  memberId: string;
  memberName: string;
  sessionDate: string;
  startTime: string;
  durationMin: number;
  focus: string;
  sessionFee: number;
  trainerSplitPct?: number;
  packId?: string | null;
  notes?: string;
}

export interface AssignWorkoutInput {
  member: Member;
  plan: GeneratedWorkoutPlan;
  meta: {
    goal: CoachGoal;
    experienceLevel: ExperienceLevel;
    daysPerWeek: number;
    dietPreference: DietPreference;
  };
}

export interface LogBodyMetricInput {
  memberId: string;
  memberName: string;
  recordedAt?: string;
  weightKg?: number | null;
  bodyFatPct?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  squat1RmKg?: number | null;
  bench1RmKg?: number | null;
  deadlift1RmKg?: number | null;
  notes?: string;
}

export interface CreatePtPackInput {
  memberId: string;
  memberName: string;
  packName: string;
  totalSessions: number;
  priceInr: number;
  expiryDate?: string;
}

export interface SaveWorkoutTemplateInput {
  title: string;
  goal: string;
  daysPerWeek: number;
  summary: string;
  planPayload: GeneratedWorkoutPlan;
}

export interface TrainerOutletContext {
  members: Member[];
  workouts: WorkoutPlan[];
  workoutLogs: WorkoutLog[];
  ptSessions: PtSession[];
  ptPacks: PtPack[];
  bodyMetrics: BodyMetric[];
  gymClasses: GymClass[];
  classBookings: ClassBooking[];
  workoutTemplates: WorkoutTemplate[];
  rolePermissions: RolePermissionMatrix;
  loading: boolean;
  assignWorkoutPlan: (input: AssignWorkoutInput) => Promise<WorkoutPlan>;
  createPtSession: (input: CreatePtSessionInput) => Promise<PtSession>;
  updatePtSessionStatus: (sessionId: string, status: SessionStatus) => Promise<void>;
  logBodyMetric: (input: LogBodyMetricInput) => Promise<BodyMetric>;
  createPtPack: (input: CreatePtPackInput) => Promise<PtPack>;
  deductPtPackSession: (packId: string) => Promise<void>;
  saveWorkoutTemplate: (input: SaveWorkoutTemplateInput) => Promise<WorkoutTemplate>;
  recordClassCheckIn: (member: { memberId: string; memberName: string }) => Promise<void>;
}

const TRAINER_TABS: MobileTabItem[] = [
  { to: '/trainer/clients', label: 'Clients', icon: Users },
  { to: '/trainer/sessions', label: 'Sessions', icon: Calendar },
  { to: '/trainer/ai-coach', label: 'Workouts', icon: Bot },
  { to: '/trainer/profile', label: 'Profile', icon: User },
];

const TRAINER_QUICK_ACTIONS: ShellQuickAction[] = [
  {
    id: 'schedule-pt',
    label: 'Schedule PT Session',
    hint: 'Book a 1-on-1 training slot with commission split',
    icon: Plus,
    to: '/trainer/sessions?action=schedule',
  },
  {
    id: 'ai-plan',
    label: 'Build AI Workout & Diet',
    hint: 'Generate custom weekly splits and meal plans',
    icon: Sparkles,
    to: '/trainer/ai-coach',
  },
  {
    id: 'client-roster',
    label: 'Open Client Roster',
    hint: 'Log body composition, 1RM PRs, and PT packs',
    icon: Users,
    to: '/trainer/clients',
  },
];

function buildTrainerPreviewSeeds(tenantId: string): {
  members: Member[];
  workouts: WorkoutPlan[];
  workoutLogs: WorkoutLog[];
  bodyMetrics: BodyMetric[];
  ptPacks: PtPack[];
  gymClasses: GymClass[];
  classBookings: ClassBooking[];
  workoutTemplates: WorkoutTemplate[];
} {
  const now = new Date();
  const todayIso = formatLocalDateIso(now);

  const members: Member[] = [
    {
      id: 'mem_rohan',
      tenantId,
      uid: 'dev-preview-user',
      name: 'Rohan Sharma',
      email: 'rohan@ironforge.in',
      phone: '+91 98765 43210',
      planId: 'quarterly',
      planName: 'Quarterly Membership',
      status: 'active',
      startDate: addDaysToIsoDate(todayIso, -66),
      expiryDate: addDaysToIsoDate(todayIso, 24),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
    {
      id: 'mem_neha',
      tenantId,
      uid: null,
      name: 'Neha Kapoor',
      email: 'neha@ironforge.in',
      phone: '9123456789',
      planId: 'monthly',
      planName: 'Monthly Membership',
      status: 'expiring',
      startDate: addDaysToIsoDate(todayIso, -26),
      expiryDate: addDaysToIsoDate(todayIso, 4),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
    {
      id: 'mem_vikram',
      tenantId,
      uid: null,
      name: 'Vikram Singh',
      email: 'vikram@ironforge.in',
      phone: '+91 99887 76655',
      planId: 'monthly',
      planName: 'Monthly Membership',
      status: 'active',
      startDate: addDaysToIsoDate(todayIso, -10),
      expiryDate: addDaysToIsoDate(todayIso, 20),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
  ];

  const basePlan = buildDevPreviewWorkout({
    tenantId,
    memberId: 'mem_rohan',
    memberUid: 'dev-preview-user',
    memberName: 'Rohan Sharma',
    createdAt: now.toISOString(),
  });

  const workouts: WorkoutPlan[] = [basePlan];

  const workoutLogs: WorkoutLog[] = [
    {
      id: `log_${todayIso}`,
      tenantId,
      memberId: 'mem_rohan',
      workoutId: basePlan.id,
      dateIso: todayIso,
      completedExerciseKeys: ['0-0', '0-1'],
      totalExercises: 4,
      updatedAt: now.toISOString(),
    },
  ];

  const bodyMetrics: BodyMetric[] = [
    {
      id: 'bm_1',
      tenantId,
      memberId: 'mem_rohan',
      memberName: 'Rohan Sharma',
      recordedByUid: 'dev-preview-user',
      recordedAt: addDaysToIsoDate(todayIso, -28),
      weightKg: 77.8,
      bodyFatPct: 19.1,
      chestCm: 100,
      waistCm: 86,
      squat1RmKg: 110,
      bench1RmKg: 80,
      deadlift1RmKg: 140,
      notes: 'Baseline strength assessment.',
      createdAt: now.toISOString(),
    },
    {
      id: 'bm_2',
      tenantId,
      memberId: 'mem_rohan',
      memberName: 'Rohan Sharma',
      recordedByUid: 'dev-preview-user',
      recordedAt: addDaysToIsoDate(todayIso, -14),
      weightKg: 76.4,
      bodyFatPct: 18.2,
      chestCm: 101,
      waistCm: 84,
      squat1RmKg: 115,
      bench1RmKg: 82.5,
      deadlift1RmKg: 145,
      notes: 'Solid depth on squat PR.',
      createdAt: now.toISOString(),
    },
  ];

  const ptPacks: PtPack[] = [
    {
      id: 'pack_rohan_1',
      tenantId,
      memberId: 'mem_rohan',
      memberName: 'Rohan Sharma',
      trainerUid: 'dev-preview-user',
      trainerName: 'Coach Vikram',
      packName: '12-Session Hypertrophy Pack',
      totalSessions: 12,
      remainingSessions: 7,
      priceInr: 9600,
      expiryDate: addDaysToIsoDate(todayIso, 45),
      status: 'active',
      createdAt: now.toISOString(),
    },
  ];

  const gymClasses: GymClass[] = [
    {
      id: 'cls_hiit_1',
      tenantId,
      title: 'Evening Kettlebell HIIT',
      category: 'HIIT',
      instructorName: 'Coach Vikram',
      dateIso: todayIso,
      startTime: '19:00',
      durationMin: 45,
      capacity: 15,
      bookedCount: 2,
      status: 'scheduled',
      createdAt: now.toISOString(),
    },
  ];

  const classBookings: ClassBooking[] = [
    {
      id: 'cls_hiit_1_rohan',
      tenantId,
      classId: 'cls_hiit_1',
      classTitle: 'Evening Kettlebell HIIT',
      dateIso: todayIso,
      startTime: '19:00',
      memberId: 'mem_rohan',
      memberUid: 'dev-preview-user',
      memberName: 'Rohan Sharma',
      status: 'booked',
      createdAt: now.toISOString(),
    },
    {
      id: 'cls_hiit_1_neha',
      tenantId,
      classId: 'cls_hiit_1',
      classTitle: 'Evening Kettlebell HIIT',
      dateIso: todayIso,
      startTime: '19:00',
      memberId: 'mem_neha',
      memberUid: null,
      memberName: 'Neha Kapoor',
      status: 'booked',
      createdAt: now.toISOString(),
    },
  ];

  const workoutTemplates: WorkoutTemplate[] = [
    {
      id: 'tpl_1',
      tenantId,
      trainerUid: 'dev-preview-user',
      title: '4-Day Upper/Lower Lean Recomp',
      goal: 'Body Recomp',
      daysPerWeek: 4,
      summary: `${basePlan.dailyCalories} kcal · ${basePlan.macros.proteinG}g protein`,
      planPayloadJson: JSON.stringify({
        planTitle: basePlan.planTitle,
        dailyCalories: basePlan.dailyCalories,
        macros: basePlan.macros,
        workoutDays: basePlan.workoutDays,
        dietMeals: basePlan.dietMeals,
        coachTips: basePlan.coachTips,
      }),
      createdAt: now.toISOString(),
    },
  ];

  return {
    members,
    workouts,
    workoutLogs,
    bodyMetrics,
    ptPacks,
    gymClasses,
    classBookings,
    workoutTemplates,
  };
}

export function TrainerLayout() {
  const {
    firebaseUser,
    profile,
    realRole,
    tenant,
    tenantId,
    isDevPreviewSession,
    inspectSession,
    isInspectReadOnly,
  } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [ptSessions, setPtSessions] = useState<PtSession[]>([]);
  const [ptPacks, setPtPacks] = useState<PtPack[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [gymClasses, setGymClasses] = useState<GymClass[]>([]);
  const [classBookings, setClassBookings] = useState<ClassBooking[]>([]);
  const [workoutTemplates, setWorkoutTemplates] = useState<WorkoutTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const rolePermissions = useMemo(() => resolveRolePermissions(tenant), [tenant]);

  useEffect(() => {
    if (isDevPreviewSession && tenantId) {
      const seeds = buildTrainerPreviewSeeds(tenantId);
      const todayIso = formatLocalDateIso();
      setMembers(seeds.members);
      setWorkouts(seeds.workouts);
      setWorkoutLogs(seeds.workoutLogs);
      setBodyMetrics(seeds.bodyMetrics);
      setPtPacks(seeds.ptPacks);
      setGymClasses(seeds.gymClasses);
      setClassBookings(seeds.classBookings);
      setWorkoutTemplates(seeds.workoutTemplates);
      setPtSessions([
        {
          id: 'pt_seed_1',
          tenantId,
          trainerUid: 'dev-preview-user',
          trainerName: profile?.name || 'Coach Vikram',
          memberId: 'mem_rohan',
          memberName: 'Rohan Sharma',
          sessionDate: todayIso,
          startTime: '18:00',
          durationMin: 60,
          focus: 'Hypertrophy Upper Push + Mobility',
          sessionFee: 1000,
          trainerSplitPct: tenant?.defaultPtSplitPct ?? 60,
          status: 'scheduled',
          createdAt: new Date().toISOString(),
        },
      ]);
      setLoading(false);
      return;
    }

    if (!firebaseUser || !tenantId) {
      setMembers([]);
      setWorkouts([]);
      setWorkoutLogs([]);
      setPtSessions([]);
      setPtPacks([]);
      setBodyMetrics([]);
      setGymClasses([]);
      setClassBookings([]);
      setWorkoutTemplates([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubMembers = onSnapshot(
      collection(db, 'tenants', tenantId, 'members'),
      (snap) => {
        setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) })));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/members`);
      },
    );

    const unsubWorkouts = onSnapshot(
      collection(db, 'tenants', tenantId, 'workouts'),
      (snap) => {
        setWorkouts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutPlan, 'id'>) })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/workouts`),
    );

    const unsubWorkoutLogs = onSnapshot(
      collection(db, 'tenants', tenantId, 'workoutLogs'),
      (snap) => {
        setWorkoutLogs(
          snap.docs.map((d) => {
            const raw = d.data() as Omit<WorkoutLog, 'id'>;
            return {
              id: d.id,
              ...raw,
              completedExerciseKeys: raw.completedExerciseKeys ?? raw.completedKeys ?? [],
            };
          }),
        );
      },
      () => {},
    );

    const ptQuery =
      realRole === 'owner' || realRole === 'super_admin'
        ? collection(db, 'tenants', tenantId, 'ptSessions')
        : query(
            collection(db, 'tenants', tenantId, 'ptSessions'),
            where('trainerUid', '==', firebaseUser.uid),
          );

    const unsubPtSessions = onSnapshot(
      ptQuery,
      (snap) => {
        setPtSessions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PtSession, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubPtPacks = onSnapshot(
      collection(db, 'tenants', tenantId, 'ptPacks'),
      (snap) => {
        setPtPacks(
          snap.docs.map((d) => {
            const raw = d.data() as Omit<PtPack, 'id'> & { usedSessions?: number };
            const total = Number(raw.totalSessions) || 0;
            const used = Number(raw.usedSessions) || 0;
            const remaining =
              typeof raw.remainingSessions === 'number'
                ? raw.remainingSessions
                : Math.max(0, total - used);
            return {
              ...raw,
              id: d.id,
              packName: raw.packName || `${total}-Session PT Pack`,
              remainingSessions: remaining,
            };
          }),
        );
      },
      () => {},
    );

    const unsubBodyMetrics = onSnapshot(
      collection(db, 'tenants', tenantId, 'bodyMetrics'),
      (snap) => {
        setBodyMetrics(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BodyMetric, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubClasses = onSnapshot(
      collection(db, 'tenants', tenantId, 'classes'),
      (snap) => {
        setGymClasses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GymClass, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubClassBookings = onSnapshot(
      collection(db, 'tenants', tenantId, 'classBookings'),
      (snap) => {
        setClassBookings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassBooking, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubTemplates = onSnapshot(
      collection(db, 'tenants', tenantId, 'workoutTemplates'),
      (snap) => {
        setWorkoutTemplates(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkoutTemplate, 'id'>) })),
        );
      },
      () => {},
    );

    return () => {
      unsubMembers();
      unsubWorkouts();
      unsubWorkoutLogs();
      unsubPtSessions();
      unsubPtPacks();
      unsubBodyMetrics();
      unsubClasses();
      unsubClassBookings();
      unsubTemplates();
    };
  }, [firebaseUser, tenantId, isDevPreviewSession, profile?.name, realRole, tenant?.defaultPtSplitPct]);

  const assignWorkoutPlan = useCallback(
    async ({ member, plan, meta }: AssignWorkoutInput): Promise<WorkoutPlan> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isInspectReadOnly) {
        throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
      }
      if (isTrialExpiredReadOnly(tenant)) {
        throw new Error('14-Day Free Trial ended. Ask your gym owner to upgrade to resume edits.');
      }
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Ask your gym owner to renew Fixia GMS.');
      }
      const aiQuota = canCreateAiWorkoutPlan(tenant, workouts);
      if (!aiQuota.allowed) {
        throw new Error(
          aiQuota.reason ||
            'Monthly plan limit reached. Upgrade to Fixia GymOS Pro for unlimited plans.',
        );
      }

      const sanitized = sanitizePlanForFirestore(plan);
      const nowIso = new Date().toISOString();
      const safeMemberName = member.name.trim().slice(0, 120) || 'Member';
      const assignedByUid = firebaseUser?.uid || 'dev-preview-trainer';

      if (isDevPreviewSession) {
        const created: WorkoutPlan = {
          id: `wrk_${Date.now().toString(36)}`,
          tenantId,
          memberId: member.id,
          memberUid: member.uid ?? null,
          memberName: safeMemberName,
          assignedByUid,
          ...sanitized,
          goal: meta.goal,
          experienceLevel: meta.experienceLevel,
          daysPerWeek: meta.daysPerWeek,
          dietPreference: meta.dietPreference,
          isActive: true,
          createdAt: nowIso,
        };

        setWorkouts((prev) => [
          created,
          ...prev.map((w) => (w.memberId === member.id ? { ...w, isActive: false } : w)),
        ]);
        return created;
      }

      if (!firebaseUser) {
        throw new Error('You must be signed in to assign workout plans.');
      }

      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/trainer/workouts/assign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
        },
        body: JSON.stringify({
          memberId: member.id,
          plan: sanitized,
          meta,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        workout?: WorkoutPlan;
      };
      if (!res.ok || !data.workout) {
        throw new Error(data.error || 'Could not assign workout plan on server.');
      }
      return data.workout;
    },
    [tenantId, tenant, firebaseUser, isDevPreviewSession, isInspectReadOnly, inspectSession?.sessionId, workouts],
  );

  const createPtSession = useCallback(
    async (input: CreatePtSessionInput): Promise<PtSession> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isInspectReadOnly) {
        throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
      }
      if (isTrialExpiredReadOnly(tenant)) {
        throw new Error('14-Day Free Trial ended. Ask your gym owner to upgrade to resume edits.');
      }
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew Fixia GMS to schedule PT sessions.');
      }
      const nowIso = new Date().toISOString();
      const trainerUid = firebaseUser?.uid || 'dev-preview-user';
      const trainerName = profile?.name || 'Coach';
      const splitPct = Math.max(
        0,
        Math.min(100, Math.round(input.trainerSplitPct ?? tenant?.defaultPtSplitPct ?? 60)),
      );
      const fee = Math.max(0, Math.round(input.sessionFee || 0));

      if (isDevPreviewSession) {
        const created: PtSession = {
          id: `pt_${Date.now().toString(36)}`,
          tenantId,
          trainerUid,
          trainerName,
          memberId: input.memberId,
          memberName: input.memberName,
          sessionDate: input.sessionDate,
          startTime: input.startTime,
          durationMin: Math.max(15, Math.min(240, Math.round(input.durationMin || 60))),
          focus: input.focus.trim().slice(0, 140) || 'Strength & Conditioning',
          sessionFee: fee,
          trainerSplitPct: splitPct,
          packId: input.packId ?? null,
          notes: input.notes?.trim() || null,
          status: 'scheduled',
          createdAt: nowIso,
        };
        setPtSessions((prev) => [created, ...prev]);
        return created;
      }

      if (!firebaseUser) {
        throw new Error('Please sign in to schedule PT sessions.');
      }

      const payload = {
        tenantId,
        trainerUid: firebaseUser.uid,
        trainerName,
        memberId: input.memberId,
        memberName: input.memberName,
        sessionDate: input.sessionDate,
        startTime: input.startTime,
        durationMin: Math.max(15, Math.min(240, Math.round(input.durationMin || 60))),
        focus: input.focus.trim().slice(0, 140) || 'Strength & Conditioning',
        sessionFee: fee,
        trainerSplitPct: splitPct,
        packId: input.packId ?? null,
        notes: input.notes?.trim() || null,
        status: 'scheduled' as SessionStatus,
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'tenants', tenantId, 'ptSessions'), payload);
      return {
        id: ref.id,
        ...payload,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant, firebaseUser, profile?.name, isInspectReadOnly, isDevPreviewSession],
  );

  const updatePtSessionStatus = useCallback(
    async (sessionId: string, status: SessionStatus) => {
      if (!tenantId) return;
      if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) {
        throw new Error('Workspace is in Read-Only Mode.');
      }
      if (isDevPreviewSession) {
        setPtSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, status } : s)),
        );
        return;
      }
      await updateDoc(doc(db, 'tenants', tenantId, 'ptSessions', sessionId), { status });
    },
    [tenantId, tenant, isInspectReadOnly, isDevPreviewSession],
  );

  const logBodyMetric = useCallback(
    async (input: LogBodyMetricInput): Promise<BodyMetric> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) {
        throw new Error('Workspace is in Read-Only Mode.');
      }
      const nowIso = new Date().toISOString();
      const recordedByUid = firebaseUser?.uid || 'dev-preview-user';
      const entry: BodyMetric = {
        id: `bm_${Date.now().toString(36)}`,
        tenantId,
        memberId: input.memberId,
        memberName: input.memberName,
        recordedByUid,
        recordedAt: input.recordedAt || formatLocalDateIso(),
        weightKg: input.weightKg ?? null,
        bodyFatPct: input.bodyFatPct ?? null,
        chestCm: input.chestCm ?? null,
        waistCm: input.waistCm ?? null,
        squat1RmKg: input.squat1RmKg ?? null,
        bench1RmKg: input.bench1RmKg ?? null,
        deadlift1RmKg: input.deadlift1RmKg ?? null,
        notes: input.notes?.trim() || null,
        createdAt: nowIso,
      };

      if (isDevPreviewSession) {
        setBodyMetrics((prev) => [entry, ...prev]);
        return entry;
      }
      const ref = await addDoc(collection(db, 'tenants', tenantId, 'bodyMetrics'), {
        tenantId,
        memberId: input.memberId,
        recordedDate: entry.recordedAt,
        weightKg: input.weightKg ?? null,
        bodyFatPct: input.bodyFatPct ?? null,
        chestCm: input.chestCm ?? null,
        waistCm: input.waistCm ?? null,
        squatPrKg: input.squat1RmKg ?? null,
        benchPrKg: input.bench1RmKg ?? null,
        deadliftPrKg: input.deadlift1RmKg ?? null,
        notes: input.notes?.trim() || null,
        createdAt: serverTimestamp(),
      });
      return { ...entry, id: ref.id };
    },
    [tenantId, tenant, firebaseUser, isInspectReadOnly, isDevPreviewSession],
  );

  const createPtPack = useCallback(
    async (input: CreatePtPackInput): Promise<PtPack> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) {
        throw new Error('Workspace is in Read-Only Mode.');
      }
      const nowIso = new Date().toISOString();
      const total = Math.max(1, Math.min(200, Math.round(input.totalSessions)));
      const entry: PtPack = {
        id: `pack_${Date.now().toString(36)}`,
        tenantId,
        memberId: input.memberId,
        memberName: input.memberName,
        trainerUid: firebaseUser?.uid || 'dev-preview-user',
        trainerName: profile?.name || 'Coach',
        packName: input.packName.trim() || `${total}-Session PT Pack`,
        totalSessions: total,
        remainingSessions: total,
        priceInr: Math.max(0, Math.round(input.priceInr || 0)),
        expiryDate: input.expiryDate || addDaysToIsoDate(formatLocalDateIso(), 90),
        status: 'active',
        createdAt: nowIso,
      };

      if (isDevPreviewSession) {
        setPtPacks((prev) => [entry, ...prev]);
        return entry;
      }
      const ref = await addDoc(collection(db, 'tenants', tenantId, 'ptPacks'), {
        tenantId,
        memberId: input.memberId,
        memberName: input.memberName,
        trainerUid: firebaseUser?.uid || null,
        trainerName: profile?.name || 'Coach',
        totalSessions: total,
        usedSessions: 0,
        priceInr: entry.priceInr,
        status: 'active',
        createdAt: serverTimestamp(),
      });
      return { ...entry, id: ref.id };
    },
    [tenantId, tenant, firebaseUser, profile?.name, isInspectReadOnly, isDevPreviewSession],
  );

  const deductPtPackSession = useCallback(
    async (packId: string) => {
      if (!tenantId) return;
      if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) {
        throw new Error('Workspace is in Read-Only Mode.');
      }
      const target = ptPacks.find((p) => p.id === packId);
      if (!target || target.remainingSessions <= 0) return;
      const nextRemaining = Math.max(0, target.remainingSessions - 1);
      const nextUsed = Math.min(target.totalSessions, Math.max(0, target.totalSessions - nextRemaining));
      const nextStatus: PtPack['status'] = nextRemaining === 0 ? 'exhausted' : 'active';

      if (isDevPreviewSession) {
        setPtPacks((prev) =>
          prev.map((p) =>
            p.id === packId
              ? { ...p, remainingSessions: nextRemaining, status: nextStatus }
              : p,
          ),
        );
        return;
      }
      await updateDoc(doc(db, 'tenants', tenantId, 'ptPacks', packId), {
        usedSessions: nextUsed,
        status: nextStatus,
      });
    },
    [tenantId, tenant, ptPacks, isInspectReadOnly, isDevPreviewSession],
  );

  const saveWorkoutTemplate = useCallback(
    async (input: SaveWorkoutTemplateInput): Promise<WorkoutTemplate> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) {
        throw new Error('Workspace is in Read-Only Mode.');
      }
      const nowIso = new Date().toISOString();
      const tpl: WorkoutTemplate = {
        id: `tpl_${Date.now().toString(36)}`,
        tenantId,
        trainerUid: firebaseUser?.uid || 'dev-preview-user',
        title: input.title.trim(),
        goal: input.goal,
        daysPerWeek: input.daysPerWeek,
        summary: input.summary.trim(),
        planPayloadJson: JSON.stringify(sanitizePlanForFirestore(input.planPayload)),
        createdAt: nowIso,
      };

      if (isDevPreviewSession) {
        setWorkoutTemplates((prev) => [tpl, ...prev]);
        return tpl;
      }
      const cleanPlan = sanitizePlanForFirestore(input.planPayload);
      const ref = await addDoc(collection(db, 'tenants', tenantId, 'workoutTemplates'), {
        tenantId,
        title: input.title.trim(),
        goal: input.goal,
        daysPerWeek: input.daysPerWeek,
        dailyCalories: cleanPlan.dailyCalories,
        macros: cleanPlan.macros,
        workoutDays: cleanPlan.workoutDays,
        dietMeals: cleanPlan.dietMeals,
        coachTips: cleanPlan.coachTips,
        createdByUid: firebaseUser?.uid || 'dev-preview-user',
        createdAt: serverTimestamp(),
      });
      return { ...tpl, id: ref.id };
    },
    [tenantId, tenant, firebaseUser, isInspectReadOnly, isDevPreviewSession],
  );

  const recordClassCheckIn = useCallback(
    async ({ memberId, memberName: _memberName }: { memberId: string; memberName: string }) => {
      if (!tenantId) return;
      if (isInspectReadOnly || isTrialExpiredReadOnly(tenant)) {
        throw new Error('Workspace is in Read-Only Mode.');
      }
      if (isDevPreviewSession) {
        setClassBookings((prev) =>
          prev.map((b) => (b.memberId === memberId ? { ...b, status: 'attended' } : b)),
        );
        return;
      }
      if (!firebaseUser) {
        throw new Error('Trainer authentication required to check in a member.');
      }
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/attendance/checkin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
        },
        body: JSON.stringify({
          memberId,
          method: 'Manual',
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Unable to record class check-in.');
      }
    },
    [tenantId, tenant, isInspectReadOnly, inspectSession?.sessionId, isDevPreviewSession, firebaseUser],
  );

  const commandEntries = useMemo<CommandPaletteEntry[]>(() => {
    const entries: CommandPaletteEntry[] = [
      {
        id: 'trn-nav-clients',
        group: 'Navigation',
        title: 'Client Roster',
        subtitle: `${members.length} members · Metrics & PT packs`,
        to: '/trainer/clients',
      },
      {
        id: 'trn-nav-sessions',
        group: 'Navigation',
        title: 'PT Sessions & Class Rosters',
        subtitle: `${ptSessions.length} PT logs · ${gymClasses.length} classes`,
        to: '/trainer/sessions',
      },
      {
        id: 'trn-nav-ai',
        group: 'Quick Actions',
        title: 'Open AI Workout & Diet Builder',
        subtitle: 'Create custom splits and meal plans',
        to: '/trainer/ai-coach',
      },
      {
        id: 'trn-act-schedule',
        group: 'Quick Actions',
        title: 'Schedule New PT Session',
        subtitle: 'Book a 1-on-1 training slot',
        to: '/trainer/sessions?action=schedule',
      },
    ];
    for (const m of members.slice(0, 20)) {
      entries.push({
        id: `trn-member-${m.id}`,
        group: 'Members',
        title: m.name,
        subtitle: `${m.planName || 'Member'} · Build or update plan`,
        to: `/trainer/ai-coach?memberId=${encodeURIComponent(m.id)}`,
      });
    }
    return entries;
  }, [members, ptSessions.length, gymClasses.length]);

  const notifications = useMemo<AppNotificationItem[]>(() => {
    const todayIso = formatLocalDateIso();
    const list: AppNotificationItem[] = [];
    const todayPts = ptSessions.filter((s) => s.sessionDate === todayIso && s.status === 'scheduled');
    if (todayPts.length > 0) {
      list.push({
        id: 'trn-today-pt',
        category: 'operations',
        severity: 'info',
        title: `${todayPts.length} PT session${todayPts.length === 1 ? '' : 's'} scheduled today`,
        description: `Next: ${todayPts[0]!.memberName} at ${todayPts[0]!.startTime}`,
        to: '/trainer/sessions',
      });
    }
    const expiringClients = members.filter(
      (m) => computeMemberValidity(m.expiryDate, m.status).isExpiringSoon,
    );
    if (expiringClients.length > 0) {
      list.push({
        id: 'trn-expiring-clients',
        category: 'renewals',
        severity: 'warning',
        title: `${expiringClients.length} client${expiringClients.length === 1 ? '' : 's'} expiring soon`,
        description: expiringClients.slice(0, 2).map((c) => c.name).join(', '),
        to: '/trainer/clients',
      });
    }
    return list;
  }, [ptSessions, members]);

  const contextValue = useMemo<TrainerOutletContext>(
    () => ({
      members,
      workouts,
      workoutLogs,
      ptSessions,
      ptPacks,
      bodyMetrics,
      gymClasses,
      classBookings,
      workoutTemplates,
      rolePermissions,
      loading,
      assignWorkoutPlan,
      createPtSession,
      updatePtSessionStatus,
      logBodyMetric,
      createPtPack,
      deductPtPackSession,
      saveWorkoutTemplate,
      recordClassCheckIn,
    }),
    [
      members,
      workouts,
      workoutLogs,
      ptSessions,
      ptPacks,
      bodyMetrics,
      gymClasses,
      classBookings,
      workoutTemplates,
      rolePermissions,
      loading,
      assignWorkoutPlan,
      createPtSession,
      updatePtSessionStatus,
      logBodyMetric,
      createPtPack,
      deductPtPackSession,
      saveWorkoutTemplate,
      recordClassCheckIn,
    ],
  );

  return (
    <MobileShell
      title={tenant?.name || 'Fixia GMS'}
      subtitle="Trainer Coaching Workspace"
      portalTheme="trainer"
      tabs={TRAINER_TABS}
      topBanner={<WorkspaceStatusBanners />}
      commandEntries={commandEntries}
      notifications={notifications}
      quickActions={
        rolePermissions.trainer.canBookPtSessions
          ? TRAINER_QUICK_ACTIONS
          : TRAINER_QUICK_ACTIONS.filter((qa) => qa.id !== 'schedule-pt')
      }
      fabLabel="Trainer Quick Actions"
    >
      <Outlet context={contextValue} />
    </MobileShell>
  );
}
