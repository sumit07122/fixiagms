import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Bot, Calendar, User, Users } from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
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
  WorkoutPlan,
} from '../../types/schema';
import {
  addDaysToIsoDate,
  formatLocalDateIso,
  generateQrCodeToken,
} from '../../utils/gymOperations';
import { buildDevPreviewWorkout, sanitizePlanForFirestore } from '../../utils/aiCoach';
import { canCreateAiWorkoutPlan, isTenantSuspended } from '../../utils/tenant';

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
  loading: boolean;
  assignWorkoutPlan: (input: AssignWorkoutInput) => Promise<WorkoutPlan>;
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
  const { firebaseUser, tenant, tenantId, isDevPreviewSession } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isDevPreviewSession && tenantId) {
      const seeds = buildTrainerPreviewSeeds(tenantId);
      setMembers(seeds.members);
      setWorkouts(seeds.workouts);
      setLoading(false);
      return;
    }

    if (!firebaseUser || !tenantId) {
      setMembers([]);
      setWorkouts([]);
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

    return () => {
      unsubMembers();
      unsubWorkouts();
    };
  }, [firebaseUser, tenantId, isDevPreviewSession]);

  const assignWorkoutPlan = useCallback(
    async ({ member, plan, meta }: AssignWorkoutInput): Promise<WorkoutPlan> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
      }
      const aiQuota = canCreateAiWorkoutPlan(tenant, workouts);
      if (!aiQuota.allowed) {
        throw new Error(
          aiQuota.reason ||
            'Starter plan monthly AI Coach limit reached. Upgrade to Pro for unlimited plans.',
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

  const contextValue = useMemo<TrainerOutletContext>(
    () => ({
      members,
      workouts,
      loading,
      assignWorkoutPlan,
    }),
    [members, workouts, loading, assignWorkoutPlan],
  );

  return (
    <MobileShell
      title={tenant?.name || 'Trainer Portal'}
      subtitle="Trainer Workspace"
      tabs={TRAINER_TABS}
    >
      <Outlet context={contextValue} />
    </MobileShell>
  );
}
