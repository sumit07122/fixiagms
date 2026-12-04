import { useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { CalendarClock, Dumbbell, QrCode, User } from 'lucide-react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { MobileShell, type MobileTabItem } from '../../layouts/MobileShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  ClassBooking,
  GymClass,
  Member,
  Payment,
  Plan,
  WorkoutPlan,
} from '../../types/schema';
import { buildSampleSeedPlans } from '../../utils/tenant';
import {
  addDaysToIsoDate,
  computeMemberValidity,
  formatLocalDateIso,
  generateQrCodeToken,
} from '../../utils/gymOperations';
import { buildDevPreviewWorkout, getActiveWorkoutForMember } from '../../utils/aiCoach';

export interface MemberOutletContext {
  plans: Plan[];
  memberRecord: Member | null;
  activeWorkout: WorkoutPlan | null;
  classes: GymClass[];
  classBookings: ClassBooking[];
  memberPayments: Payment[];
  isPreviewFallbackMember: boolean;
  loading: boolean;
  workoutsLoading: boolean;
}

const MEMBER_TABS: MobileTabItem[] = [
  { to: '/member/pass', label: 'Pass', icon: QrCode },
  { to: '/member/classes', label: 'Classes', icon: CalendarClock },
  { to: '/member/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/member/profile', label: 'Profile', icon: User },
];

export function MemberLayout() {
  const { firebaseUser, profile, tenant, tenantId, realRole, isDevPreviewSession } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [memberRecord, setMemberRecord] = useState<Member | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [classBookings, setClassBookings] = useState<ClassBooking[]>([]);
  const [memberPayments, setMemberPayments] = useState<Payment[]>([]);
  const [isPreviewFallbackMember, setIsPreviewFallbackMember] = useState(false);
  const [loading, setLoading] = useState(true);
  const [workoutsLoading, setWorkoutsLoading] = useState(true);

  const canListTenantMembers =
    realRole === 'owner' || realRole === 'trainer' || realRole === 'super_admin';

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
        planName: 'Quarterly Membership',
        status: 'active',
        startDate: todayIso,
        expiryDate: addDaysToIsoDate(todayIso, 24),
        qrCodeToken: generateQrCodeToken(tenantId, 'ROHAN910'),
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
      ]);
      setClassBookings([]);
      setMemberPayments([]);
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
      setMemberPayments([]);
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
              handleFirestoreError(
                err,
                OperationType.LIST,
                `tenants/${tenantId}/members`,
              ),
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
      ? query(
          collection(db, 'tenants', tenantId, 'workouts'),
          where('isActive', '==', true),
        )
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

    return () => {
      unsubWorkouts();
      unsubClasses();
      unsubBookings();
      unsubMemberPayments();
    };
  }, [
    firebaseUser,
    tenantId,
    canListTenantMembers,
    effectiveMemberId,
    isDevPreviewSession,
  ]);

  const activeWorkout = useMemo(() => {
    if (memberRecord) {
      return getActiveWorkoutForMember(workouts, memberRecord.id);
    }
    if (firebaseUser) {
      return workouts.find((w) => w.memberUid === firebaseUser.uid && w.isActive) ?? null;
    }
    return null;
  }, [workouts, memberRecord, firebaseUser]);

  return (
    <MobileShell
      title={tenant?.name || 'Fixia GMS'}
      subtitle="Member Pass & Fitness"
      tabs={MEMBER_TABS}
    >
      <Outlet
        context={{
          plans,
          memberRecord,
          activeWorkout,
          classes,
          classBookings,
          memberPayments,
          isPreviewFallbackMember,
          loading,
          workoutsLoading,
        }}
      />
    </MobileShell>
  );
}
