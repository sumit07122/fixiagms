import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Bot, Calendar, User, Users } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MobileShell, type MobileTabItem } from '../../layouts/MobileShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  CoachGoal,
  DietPreference,
  ExperienceLevel,
  GeneratedWorkoutPlan,
  Member,
  PtSession,
  SessionStatus,
  WorkoutPlan,
} from '../../types/schema';
import {
  addDaysToIsoDate,
  formatLocalDateIso,
  generateQrCodeToken,
} from '../../utils/gymOperations';
import { buildDevPreviewWorkout, sanitizePlanForFirestore } from '../../utils/aiCoach';
import { canCreateAiWorkoutPlan, isTenantAccessBlocked } from '../../utils/tenant';

export interface CreatePtSessionInput {
  memberId: string;
  memberName: string;
  sessionDate: string;
  startTime: string;
  durationMin: number;
  focus: string;
  sessionFee: number;
  trainerSplitPct?: number;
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

export interface TrainerOutletContext {
  members: Member[];
  workouts: WorkoutPlan[];
  ptSessions: PtSession[];
  loading: boolean;
  assignWorkoutPlan: (input: AssignWorkoutInput) => Promise<WorkoutPlan>;
  createPtSession: (input: CreatePtSessionInput) => Promise<PtSession>;
  updatePtSessionStatus: (sessionId: string, status: SessionStatus) => Promise<void>;
}

const TRAINER_TABS: MobileTabItem[] = [
  { to: '/trainer/clients', label: 'Clients', icon: Users },
  { to: '/trainer/sessions', label: 'Sessions', icon: Calendar },
  { to: '/trainer/ai-coach', label: 'AI Coach', icon: Bot },
  { to: '/trainer/profile', label: 'Profile', icon: User },
];

function buildTrainerPreviewSeeds(tenantId: string): {
  members: Member[];
  workouts: WorkoutPlan[];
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
      qrCodeToken: generateQrCodeToken(tenantId, 'ROHAN910'),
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
      qrCodeToken: generateQrCodeToken(tenantId, 'NEHA5678'),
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
      qrCodeToken: generateQrCodeToken(tenantId, 'VIKR3322'),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
  ];

  const workouts: WorkoutPlan[] = [
    buildDevPreviewWorkout({
      tenantId,
      memberId: 'mem_rohan',
      memberUid: 'dev-preview-user',
      memberName: 'Rohan Sharma',
      createdAt: now.toISOString(),
    }),
  ];

  return { members, workouts };
}

export function TrainerLayout() {
  const { firebaseUser, profile, realRole, tenant, tenantId, isDevPreviewSession } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [ptSessions, setPtSessions] = useState<PtSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isDevPreviewSession && tenantId) {
      const seeds = buildTrainerPreviewSeeds(tenantId);
      const todayIso = formatLocalDateIso();
      setMembers(seeds.members);
      setWorkouts(seeds.workouts);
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
          trainerSplitPct: 60,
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
      setPtSessions([]);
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

    return () => {
      unsubMembers();
      unsubWorkouts();
      unsubPtSessions();
    };
  }, [firebaseUser, tenantId, isDevPreviewSession, profile?.name, realRole]);

  const assignWorkoutPlan = useCallback(
    async ({ member, plan, meta }: AssignWorkoutInput): Promise<WorkoutPlan> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Ask your gym owner to renew Fixia GMS.');
      }
      const aiQuota = canCreateAiWorkoutPlan(tenant, workouts);
      if (!aiQuota.allowed) {
        throw new Error(
          aiQuota.reason ||
            'Monthly plan limit reached. Upgrade to Fixia GMS All-Inclusive for unlimited plans.',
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

      const batch = writeBatch(db);
      for (const existing of workouts) {
        if (existing.memberId === member.id && existing.isActive) {
          batch.update(doc(db, 'tenants', tenantId, 'workouts', existing.id), {
            isActive: false,
          });
        }
      }

      const newWorkoutRef = doc(collection(db, 'tenants', tenantId, 'workouts'));
      batch.set(newWorkoutRef, {
        tenantId,
        memberId: member.id,
        memberUid: member.uid ?? null,
        memberName: safeMemberName,
        assignedByUid: firebaseUser.uid,
        ...sanitized,
        goal: meta.goal,
        experienceLevel: meta.experienceLevel,
        daysPerWeek: meta.daysPerWeek,
        dietPreference: meta.dietPreference,
        isActive: true,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tenants/${tenantId}/workouts`);
      }

      return {
        id: newWorkoutRef.id,
        tenantId,
        memberId: member.id,
        memberUid: member.uid ?? null,
        memberName: safeMemberName,
        assignedByUid: firebaseUser.uid,
        ...sanitized,
        goal: meta.goal,
        experienceLevel: meta.experienceLevel,
        daysPerWeek: meta.daysPerWeek,
        dietPreference: meta.dietPreference,
        isActive: true,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant, firebaseUser, isDevPreviewSession, workouts],
  );

  const createPtSession = useCallback(
    async (input: CreatePtSessionInput): Promise<PtSession> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew Fixia GMS to schedule PT sessions.');
      }
      const nowIso = new Date().toISOString();
      const trainerUid = firebaseUser?.uid || 'dev-preview-user';
      const trainerName = profile?.name || 'Coach';
      const splitPct = Math.max(0, Math.min(100, Math.round(input.trainerSplitPct ?? 60)));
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
    [tenantId, tenant, firebaseUser, profile?.name, isDevPreviewSession],
  );

  const updatePtSessionStatus = useCallback(
    async (sessionId: string, status: SessionStatus) => {
      if (!tenantId) return;
      if (isDevPreviewSession) {
        setPtSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, status } : s)),
        );
        return;
      }
      await updateDoc(doc(db, 'tenants', tenantId, 'ptSessions', sessionId), { status });
    },
    [tenantId, isDevPreviewSession],
  );

  const contextValue = useMemo<TrainerOutletContext>(
    () => ({
      members,
      workouts,
      ptSessions,
      loading,
      assignWorkoutPlan,
      createPtSession,
      updatePtSessionStatus,
    }),
    [members, workouts, ptSessions, loading, assignWorkoutPlan, createPtSession, updatePtSessionStatus],
  );

  return (
    <MobileShell
      title={tenant?.name || 'Fixia GMS'}
      subtitle="Trainer Workspace"
      tabs={TRAINER_TABS}
    >
      <Outlet context={contextValue} />
    </MobileShell>
  );
}
