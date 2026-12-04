import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CreditCard,
  LayoutDashboard,
  Layers,
  Settings,
  Sparkles,
  UserPlus,
  Users,
  WalletCards,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DesktopShell, type DesktopNavItem } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  Attendance,
  ClassBooking,
  CurrencyCode,
  GymClass,
  GymClassCategory,
  Lead,
  LeadSource,
  LeadStage,
  Member,
  Payment,
  Plan,
  SaasPayment,
  TrainerInvite,
} from '../../types/schema';
import {
  buildSampleSeedPlans,
  canAddActiveMember,
  isTenantAccessBlocked,
} from '../../utils/tenant';
import { buildPaymentTaxSnapshot } from '../../utils/billing';
import type { ParsedCsvMemberRow } from '../../utils/csvImport';
import {
  addDaysToIsoDate,
  buildMemberPhoneLookupKey,
  calculateRenewalExpiryDate,
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  generateInvoiceNumber,
  generateQrCodeToken,
  normalizeEmail,
} from '../../utils/gymOperations';
import type { ModalPaymentMethod } from '../../components/owner/RenewMembershipModal';

export interface SavePlanInput {
  id?: string;
  name: string;
  durationDays: number;
  price: number;
  description: string;
  isActive: boolean;
}

export interface AddMemberInput {
  name: string;
  phone: string;
  email: string;
  plan: Plan;
  startDate: string;
  paymentMethod: ModalPaymentMethod;
  sourceLeadId?: string;
}

export interface RenewMemberInput {
  member: Member;
  plan: Plan;
  paymentMethod: ModalPaymentMethod;
}

export interface UpdateTenantSettingsInput {
  name: string;
  city: string;
  address: string;
  phone: string;
  taxLabel: string;
  taxNumber: string;
  taxRate: number;
  whatsappTemplate: string;
  gymUpiVpa?: string;
  gymPayeeName?: string;
}

export interface SaveClassInput {
  id?: string;
  title: string;
  category: GymClassCategory;
  instructorName: string;
  dateIso: string;
  startTime: string;
  durationMin: number;
  capacity: number;
}

export interface RecordManualPaymentInput {
  memberId?: string;
  memberName: string;
  planId?: string | null;
  planName: string;
  amount: number;
  method: ModalPaymentMethod;
  paidAt?: string;
}

export interface AddLeadInput {
  name: string;
  phone: string;
  email?: string;
  source: LeadSource;
  interestPlanId?: string | null;
  interestPlanName?: string | null;
  followUpDate?: string;
  notes?: string;
}

export interface OwnerOutletContext {
  plans: Plan[];
  members: Member[];
  payments: Payment[];
  attendance: Attendance[];
  leads: Lead[];
  classes: GymClass[];
  classBookings: ClassBooking[];
  trainerInvites: TrainerInvite[];
  saasPayments: SaasPayment[];
  loading: boolean;
  savePlan: (input: SavePlanInput) => Promise<void>;
  addMember: (input: AddMemberInput) => Promise<Member>;
  renewMember: (input: RenewMemberInput) => Promise<Member>;
  recordCheckIn: (member: Member, method: 'QR' | 'Manual') => Promise<Attendance>;
  updateTenantSettings: (input: UpdateTenantSettingsInput) => Promise<void>;
  recordManualPayment: (input: RecordManualPaymentInput) => Promise<Payment>;
  markReminderSent: (memberId: string) => Promise<void>;
  addLead: (input: AddLeadInput) => Promise<Lead>;
  updateLeadStage: (leadId: string, status: LeadStage) => Promise<void>;
  saveClass: (input: SaveClassInput) => Promise<void>;
  cancelClass: (classId: string) => Promise<void>;
  createTrainerInvite: (input: { label?: string; allowedEmail?: string }) => Promise<TrainerInvite>;
  revokeTrainerInvite: (inviteId: string) => Promise<void>;
  importMembersCsv: (rows: ParsedCsvMemberRow[]) => Promise<{ importedCount: number }>;
  reviewMemberUpiPayment: (paymentId: string, decision: 'approve' | 'reject') => Promise<void>;
}

const OWNER_NAV: DesktopNavItem[] = [
  { to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/owner/members', label: 'Members', icon: Users },
  { to: '/owner/classes', label: 'Classes', icon: CalendarClock },
  { to: '/owner/plans', label: 'Plans', icon: Layers },
  { to: '/owner/attendance', label: 'Attendance', icon: CalendarCheck2 },
  { to: '/owner/payments', label: 'Payments', icon: CreditCard },
  { to: '/owner/leads', label: 'Leads', icon: UserPlus },
  { to: '/owner/subscription', label: 'Subscription', icon: WalletCards },
  { to: '/owner/settings', label: 'Settings', icon: Settings },
];

function buildDevPreviewSeeds(tenantId: string, currency: CurrencyCode): {
  plans: Plan[];
  members: Member[];
  payments: Payment[];
  attendance: Attendance[];
  leads: Lead[];
} {
  const now = new Date();
  const todayIso = formatLocalDateIso(now);
  const plans: Plan[] = buildSampleSeedPlans(tenantId, currency).map((p) => ({
    ...p,
    createdAt: now.toISOString(),
  }));

  const activeExpiry = addDaysToIsoDate(todayIso, 24);
  const expiringExpiry = addDaysToIsoDate(todayIso, 4);
  const expiredExpiry = addDaysToIsoDate(todayIso, -3);
  const morningCheckIn = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    Math.max(6, now.getHours() - 3),
    15,
    0,
  ).toISOString();

  const members: Member[] = [
    {
      id: 'mem_rohan',
      tenantId,
      name: 'Rohan Sharma',
      email: 'rohan@ironforge.in',
      phone: '+91 98765 43210',
      planId: plans[1]?.id ?? 'quarterly',
      planName: plans[1]?.name ?? 'Quarterly Membership',
      status: 'active',
      startDate: addDaysToIsoDate(todayIso, -66),
      expiryDate: activeExpiry,
      qrCodeToken: generateQrCodeToken(tenantId, 'ROHAN910'),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
    {
      id: 'mem_neha',
      tenantId,
      name: 'Neha Kapoor',
      email: 'neha@ironforge.in',
      phone: '9123456789',
      planId: plans[0]?.id ?? 'monthly',
      planName: plans[0]?.name ?? 'Monthly Membership',
      status: 'expiring',
      startDate: addDaysToIsoDate(todayIso, -26),
      expiryDate: expiringExpiry,
      qrCodeToken: generateQrCodeToken(tenantId, 'NEHA5678'),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
    {
      id: 'mem_vikram',
      tenantId,
      name: 'Vikram Singh',
      email: 'vikram@ironforge.in',
      phone: '+91 99887 76655',
      planId: plans[0]?.id ?? 'monthly',
      planName: plans[0]?.name ?? 'Monthly Membership',
      status: 'expired',
      startDate: addDaysToIsoDate(todayIso, -33),
      expiryDate: expiredExpiry,
      qrCodeToken: generateQrCodeToken(tenantId, 'VIKR3322'),
      lastReminderSentAt: null,
      createdAt: now.toISOString(),
    },
  ];

  const payments: Payment[] = [
    {
      id: 'pay_1',
      tenantId,
      memberId: 'mem_rohan',
      memberName: 'Rohan Sharma',
      planId: plans[1]?.id ?? 'quarterly',
      planName: plans[1]?.name ?? 'Quarterly Membership',
      amount: plans[1]?.price ?? 6499,
      currency,
      method: 'UPI',
      status: 'paid',
      paidAt: now.toISOString(),
      invoiceNo: generateInvoiceNumber(now, '104A'),
      createdAt: now.toISOString(),
    },
    {
      id: 'pay_2',
      tenantId,
      memberId: 'mem_neha',
      memberName: 'Neha Kapoor',
      planId: plans[0]?.id ?? 'monthly',
      planName: plans[0]?.name ?? 'Monthly Membership',
      amount: plans[0]?.price ?? 2499,
      currency,
      method: 'Card',
      status: 'paid',
      paidAt: now.toISOString(),
      invoiceNo: generateInvoiceNumber(now, '108B'),
      createdAt: now.toISOString(),
    },
    {
      id: 'pay_3',
      tenantId,
      memberId: 'mem_vikram',
      memberName: 'Vikram Singh',
      planId: 'pt_addon',
      planName: 'Personal Training Pack (4 Sessions)',
      amount: 3200,
      currency,
      method: 'Cash',
      status: 'paid',
      paidAt: new Date(now.getTime() - 3600 * 1000).toISOString(),
      invoiceNo: generateInvoiceNumber(now, '092C'),
      createdAt: new Date(now.getTime() - 3600 * 1000).toISOString(),
    },
  ];

  const attendance: Attendance[] = [
    {
      id: 'att_1',
      tenantId,
      memberId: 'mem_rohan',
      memberName: 'Rohan Sharma',
      method: 'QR',
      checkInTime: morningCheckIn,
      checkedInAt: morningCheckIn,
      createdAt: morningCheckIn,
    },
  ];

  const leads: Lead[] = [
    {
      id: 'lead_1',
      tenantId,
      name: 'Ananya Rao',
      phone: '9845011223',
      source: 'Instagram',
      status: 'New Inquiry',
      interestPlanId: plans[0]?.id ?? 'monthly',
      interestPlanName: plans[0]?.name ?? 'Monthly Membership',
      followUpDate: addDaysToIsoDate(todayIso, 1),
      notes: 'Interested in evening strength training batch.',
      convertedMemberId: null,
      createdAt: now.toISOString(),
    },
    {
      id: 'lead_2',
      tenantId,
      name: 'Kabir Malhotra',
      phone: '+91 98201 44556',
      source: 'Walk-in',
      status: 'Trial Scheduled',
      interestPlanId: plans[1]?.id ?? 'quarterly',
      interestPlanName: plans[1]?.name ?? 'Quarterly Membership',
      followUpDate: todayIso,
      notes: 'Booked 6:30 PM trial session today.',
      convertedMemberId: null,
      createdAt: now.toISOString(),
    },
    {
      id: 'lead_3',
      tenantId,
      name: 'Meera Iyer',
      phone: '9739099881',
      source: 'Referral',
      status: 'Follow-Up',
      interestPlanId: plans[1]?.id ?? 'quarterly',
      interestPlanName: plans[1]?.name ?? 'Quarterly Membership',
      followUpDate: addDaysToIsoDate(todayIso, 2),
      notes: 'Referred by Rohan; comparing quarterly pricing.',
      convertedMemberId: null,
      createdAt: now.toISOString(),
    },
  ];

  return { plans, members, payments, attendance, leads };
}

export function OwnerLayout() {
  const { firebaseUser, tenant, tenantId, realRole, isDevPreviewSession, patchDevPreviewTenant } =
    useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [classBookings, setClassBookings] = useState<ClassBooking[]>([]);
  const [trainerInvites, setTrainerInvites] = useState<TrainerInvite[]>([]);
  const [saasPayments, setSaasPayments] = useState<SaasPayment[]>([]);
  const [loading, setLoading] = useState(true);

  const currency: CurrencyCode = tenant?.currency ?? 'INR';

  useEffect(() => {
    if (isDevPreviewSession && tenantId) {
      const seeds = buildDevPreviewSeeds(tenantId, currency);
      setPlans(seeds.plans);
      setMembers(seeds.members);
      setPayments(seeds.payments);
      setAttendance(seeds.attendance);
      setLeads(seeds.leads);
      setClasses([
        {
          id: 'cls_hiit_1',
          tenantId,
          title: 'Evening Kettlebell HIIT',
          category: 'HIIT',
          instructorName: 'Coach Vikram',
          dateIso: formatLocalDateIso(),
          startTime: '19:00',
          durationMin: 45,
          capacity: 15,
          bookedCount: 6,
          status: 'scheduled',
          createdAt: new Date().toISOString(),
        },
      ]);
      setClassBookings([]);
      setTrainerInvites([
        {
          id: 'inv_preview_1',
          tenantId,
          code: 'TRN-IRON24',
          label: 'Evening Floor Coach',
          isActive: true,
          createdByUid: 'dev-preview-user',
          createdAt: new Date().toISOString(),
        },
      ]);
      setSaasPayments([]);
      setLoading(false);
      return;
    }

    if (!firebaseUser || !tenantId) {
      setPlans([]);
      setMembers([]);
      setPayments([]);
      setAttendance([]);
      setLeads([]);
      setClasses([]);
      setClassBookings([]);
      setTrainerInvites([]);
      setSaasPayments([]);
      setLoading(false);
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

    const unsubMembers = onSnapshot(
      collection(db, 'tenants', tenantId, 'members'),
      (snap) => {
        setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/members`),
    );

    const unsubPayments = onSnapshot(
      collection(db, 'tenants', tenantId, 'payments'),
      (snap) => {
        setPayments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/payments`),
    );

    const unsubAttendance = onSnapshot(
      collection(db, 'tenants', tenantId, 'attendance'),
      (snap) => {
        setAttendance(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attendance, 'id'>) })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/attendance`),
    );

    const unsubLeads = onSnapshot(
      collection(db, 'tenants', tenantId, 'leads'),
      (snap) => {
        setLeads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/leads`),
    );

    const unsubClasses = onSnapshot(
      collection(db, 'tenants', tenantId, 'classes'),
      (snap) => {
        setClasses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GymClass, 'id'>) })));
      },
      () => {},
    );

    const unsubBookings = onSnapshot(
      collection(db, 'tenants', tenantId, 'classBookings'),
      (snap) => {
        setClassBookings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassBooking, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubInvites = onSnapshot(
      collection(db, 'tenants', tenantId, 'trainerInvites'),
      (snap) => {
        setTrainerInvites(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TrainerInvite, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubSaasPayments =
      realRole === 'owner' || realRole === 'super_admin'
        ? onSnapshot(
            query(
              collection(db, 'saasPayments'),
              where('ownerUid', '==', firebaseUser.uid),
              where('tenantId', '==', tenantId),
            ),
            (snap) => {
              setSaasPayments(
                snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaasPayment, 'id'>) })),
              );
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'saasPayments'),
          )
        : () => {};

    return () => {
      unsubPlans();
      unsubMembers();
      unsubPayments();
      unsubAttendance();
      unsubLeads();
      unsubClasses();
      unsubBookings();
      unsubInvites();
      unsubSaasPayments();
    };
  }, [firebaseUser, tenantId, realRole, currency, isDevPreviewSession]);

  const savePlan = useCallback(
    async (input: SavePlanInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      const cleanName = input.name.trim().slice(0, 100);
      const durationDays = Math.max(1, Math.min(3650, Math.round(input.durationDays)));
      const price = Math.max(0, Math.min(10000000, Number(input.price)));
      const description = input.description.trim().slice(0, 300);

      if (cleanName.length < 2) {
        throw new Error('Plan name must be at least 2 characters.');
      }

      if (isDevPreviewSession) {
        if (input.id) {
          setPlans((prev) =>
            prev.map((p) =>
              p.id === input.id
                ? { ...p, name: cleanName, durationDays, price, description, isActive: input.isActive }
                : p,
            ),
          );
        } else {
          const newPlan: Plan = {
            id: `plan_${Date.now().toString(36)}`,
            tenantId,
            name: cleanName,
            durationDays,
            price,
            currency,
            description,
            isActive: input.isActive,
            createdAt: new Date().toISOString(),
          };
          setPlans((prev) => [newPlan, ...prev]);
        }
        return;
      }

      if (input.id) {
        const planPath = `tenants/${tenantId}/plans/${input.id}`;
        try {
          await updateDoc(doc(db, 'tenants', tenantId, 'plans', input.id), {
            name: cleanName,
            durationDays,
            price,
            currency,
            description,
            isActive: input.isActive,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, planPath);
        }
        return;
      }

      const plansPath = `tenants/${tenantId}/plans`;
      try {
        await addDoc(collection(db, 'tenants', tenantId, 'plans'), {
          tenantId,
          name: cleanName,
          durationDays,
          price,
          currency,
          description,
          isActive: input.isActive,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, plansPath);
      }
    },
    [tenantId, tenant, currency, isDevPreviewSession],
  );

  const addMember = useCallback(
    async (input: AddMemberInput): Promise<Member> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      const taxSnapshot = buildPaymentTaxSnapshot(input.plan.price, tenant);
      const memberQuota = canAddActiveMember(tenant, members);
      if (!memberQuota.allowed) {
        throw new Error(
          memberQuota.reason ||
            'Active member limit reached for this legacy plan. Activate Fixia GMS All-Inclusive for unlimited members.',
        );
      }

      const cleanName = input.name.trim().slice(0, 120);
      const cleanPhone = input.phone.trim().slice(0, 30);
      const cleanEmail = normalizeEmail(input.email).slice(0, 254);
      const phoneLookupKey = buildMemberPhoneLookupKey(cleanPhone);
      const startDate = input.startDate || formatLocalDateIso();
      const expiryDate = addDaysToIsoDate(startDate, input.plan.durationDays);
      const qrCodeToken = generateQrCodeToken(tenantId);
      const status = computeMemberValidity(expiryDate).category;
      const nowIso = new Date().toISOString();
      const invoiceNo = generateInvoiceNumber();

      if (!cleanName) {
        throw new Error('Member name is required.');
      }

      if (isDevPreviewSession) {
        const memberId = `mem_${Date.now().toString(36)}`;
        const newMember: Member = {
          id: memberId,
          tenantId,
          uid: null,
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone || null,
          planId: input.plan.id,
          planName: input.plan.name,
          status,
          startDate,
          expiryDate,
          qrCodeToken,
          lastReminderSentAt: null,
          createdAt: nowIso,
        };
        const newPayment: Payment = {
          id: `pay_${Date.now().toString(36)}`,
          tenantId,
          memberId,
          memberName: cleanName,
          planId: input.plan.id,
          planName: input.plan.name,
          amount: input.plan.price,
          currency,
          method: input.paymentMethod,
          status: 'paid',
          paidAt: nowIso,
          invoiceNo,
          createdAt: nowIso,
        };
        setMembers((prev) => [newMember, ...prev]);
        setPayments((prev) => [newPayment, ...prev]);
        if (input.sourceLeadId) {
          setLeads((prev) =>
            prev.map((lead) =>
              lead.id === input.sourceLeadId
                ? { ...lead, status: 'Converted', convertedMemberId: memberId }
                : lead,
            ),
          );
        }
        return newMember;
      }

      const memberRef = doc(collection(db, 'tenants', tenantId, 'members'));
      const paymentRef = doc(collection(db, 'tenants', tenantId, 'payments'));
      const batch = writeBatch(db);

      batch.set(memberRef, {
        tenantId,
        uid: null,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || null,
        planId: input.plan.id,
        planName: input.plan.name,
        status,
        startDate,
        expiryDate,
        qrCodeToken,
        lastReminderSentAt: null,
        createdAt: serverTimestamp(),
      });

      batch.set(paymentRef, {
        tenantId,
        memberId: memberRef.id,
        memberName: cleanName,
        planId: input.plan.id,
        planName: input.plan.name,
        amount: input.plan.price,
        currency,
        method: input.paymentMethod,
        status: 'paid',
        paidAt: nowIso,
        invoiceNo,
        ...taxSnapshot,
        createdAt: serverTimestamp(),
      });

      if (input.sourceLeadId) {
        const leadRef = doc(db, 'tenants', tenantId, 'leads', input.sourceLeadId);
        batch.update(leadRef, {
          status: 'Converted',
          convertedMemberId: memberRef.id,
        });
      }

      if (phoneLookupKey) {
        const lookupRef = doc(db, 'tenants', tenantId, 'memberLookups', phoneLookupKey);
        batch.set(lookupRef, {
          tenantId,
          memberId: memberRef.id,
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tenants/${tenantId}/members`);
      }

      return {
        id: memberRef.id,
        tenantId,
        uid: null,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || null,
        planId: input.plan.id,
        planName: input.plan.name,
        status,
        startDate,
        expiryDate,
        qrCodeToken,
        lastReminderSentAt: null,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant, members, currency, isDevPreviewSession],
  );

  const renewMember = useCallback(
    async (input: RenewMemberInput): Promise<Member> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      const nextExpiryDate = calculateRenewalExpiryDate(
        input.member.expiryDate,
        input.plan.durationDays,
      );
      const nextStatus = computeMemberValidity(nextExpiryDate).category;
      const nowIso = new Date().toISOString();
      const invoiceNo = generateInvoiceNumber();

      if (isDevPreviewSession) {
        const updatedMember: Member = {
          ...input.member,
          planId: input.plan.id,
          planName: input.plan.name,
          expiryDate: nextExpiryDate,
          status: nextStatus,
        };
        const newPayment: Payment = {
          id: `pay_${Date.now().toString(36)}`,
          tenantId,
          memberId: input.member.id,
          memberName: input.member.name,
          planId: input.plan.id,
          planName: input.plan.name,
          amount: input.plan.price,
          currency,
          method: input.paymentMethod,
          status: 'paid',
          paidAt: nowIso,
          invoiceNo,
          createdAt: nowIso,
        };
        setMembers((prev) =>
          prev.map((m) => (m.id === input.member.id ? updatedMember : m)),
        );
        setPayments((prev) => [newPayment, ...prev]);
        return updatedMember;
      }

      const memberRef = doc(db, 'tenants', tenantId, 'members', input.member.id);
      const paymentRef = doc(collection(db, 'tenants', tenantId, 'payments'));
      const batch = writeBatch(db);

      batch.update(memberRef, {
        planId: input.plan.id,
        planName: input.plan.name,
        expiryDate: nextExpiryDate,
        status: nextStatus,
      });

      const renewTaxSnapshot = buildPaymentTaxSnapshot(input.plan.price, tenant);

      batch.set(paymentRef, {
        tenantId,
        memberId: input.member.id,
        memberName: input.member.name,
        planId: input.plan.id,
        planName: input.plan.name,
        amount: input.plan.price,
        currency,
        method: input.paymentMethod,
        status: 'paid',
        paidAt: nowIso,
        invoiceNo,
        ...renewTaxSnapshot,
        createdAt: serverTimestamp(),
      });

      const renewalPhoneLookupKey = !input.member.uid
        ? buildMemberPhoneLookupKey(input.member.phone)
        : null;
      if (renewalPhoneLookupKey) {
        batch.set(doc(db, 'tenants', tenantId, 'memberLookups', renewalPhoneLookupKey), {
          tenantId,
          memberId: input.member.id,
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `tenants/${tenantId}/members/${input.member.id}`,
        );
      }

      return {
        ...input.member,
        planId: input.plan.id,
        planName: input.plan.name,
        expiryDate: nextExpiryDate,
        status: nextStatus,
      };
    },
    [tenantId, tenant, currency, isDevPreviewSession],
  );

  const recordCheckIn = useCallback(
    async (member: Member, method: 'QR' | 'Manual'): Promise<Attendance> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const entry: Attendance = {
          id: `att_${Date.now().toString(36)}`,
          tenantId,
          memberId: member.id,
          memberName: member.name,
          method,
          checkInTime: nowIso,
          checkedInAt: nowIso,
          createdAt: nowIso,
        };
        setAttendance((prev) => [entry, ...prev]);
        return entry;
      }

      const attendancePath = `tenants/${tenantId}/attendance`;
      try {
        const ref = await addDoc(collection(db, 'tenants', tenantId, 'attendance'), {
          tenantId,
          memberId: member.id,
          memberName: member.name,
          method,
          checkInTime: nowIso,
          checkedInAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
        return {
          id: ref.id,
          tenantId,
          memberId: member.id,
          memberName: member.name,
          method,
          checkInTime: nowIso,
          checkedInAt: nowIso,
          createdAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, attendancePath);
      }
    },
    [tenantId, tenant, isDevPreviewSession],
  );

  const updateTenantSettings = useCallback(
    async (input: UpdateTenantSettingsInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      const cleanName = input.name.trim().slice(0, 120);
      const cleanCity = input.city.trim().slice(0, 80);
      if (cleanName.length < 2) {
        throw new Error('Gym name must be at least 2 characters.');
      }
      if (cleanCity.length < 2) {
        throw new Error('City must be at least 2 characters.');
      }

      const cleanTaxRate = Math.max(
        0,
        Math.min(100, Number.isFinite(input.taxRate) ? Number(input.taxRate) : 0),
      );

      const payload = {
        name: cleanName,
        city: cleanCity,
        address: input.address.trim().slice(0, 240) || null,
        phone: input.phone.trim().slice(0, 30) || null,
        taxLabel: input.taxLabel.trim().slice(0, 20) || 'GST',
        taxNumber: input.taxNumber.trim().slice(0, 40) || null,
        taxRate: cleanTaxRate,
        whatsappTemplate: input.whatsappTemplate.trim().slice(0, 600) || null,
        ...(input.gymUpiVpa !== undefined
          ? { gymUpiVpa: input.gymUpiVpa.trim().slice(0, 120) || null }
          : {}),
        ...(input.gymPayeeName !== undefined
          ? { gymPayeeName: input.gymPayeeName.trim().slice(0, 120) || null }
          : {}),
      };

      if (isDevPreviewSession) {
        patchDevPreviewTenant(payload);
        return;
      }

      const tenantPath = `tenants/${tenantId}`;
      try {
        await updateDoc(doc(db, 'tenants', tenantId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, tenantPath);
      }
    },
    [tenantId, tenant, isDevPreviewSession, patchDevPreviewTenant],
  );

  const recordManualPayment = useCallback(
    async (input: RecordManualPaymentInput): Promise<Payment> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      const cleanMemberName = input.memberName.trim().slice(0, 120);
      const cleanPlanName = input.planName.trim().slice(0, 100);
      const cleanAmount = Math.max(
        0,
        Math.min(10000000, Number.isFinite(input.amount) ? Number(input.amount) : 0),
      );

      if (!cleanMemberName) {
        throw new Error('Member name is required.');
      }
      if (!cleanPlanName) {
        throw new Error('Payment description or plan is required.');
      }

      const safeMemberId =
        input.memberId && /^[a-zA-Z0-9_-]{1,128}$/.test(input.memberId)
          ? input.memberId
          : 'walk-in';
      const nowIso = input.paidAt
        ? new Date(input.paidAt).toISOString().slice(0, 40)
        : new Date().toISOString();
      const invoiceNo = generateInvoiceNumber();

      if (isDevPreviewSession) {
        const entry: Payment = {
          id: `pay_${Date.now().toString(36)}`,
          tenantId,
          memberId: safeMemberId,
          memberName: cleanMemberName,
          planId: input.planId || null,
          planName: cleanPlanName,
          amount: cleanAmount,
          currency,
          method: input.method,
          status: 'paid',
          paidAt: nowIso,
          invoiceNo,
          createdAt: nowIso,
        };
        setPayments((prev) => [entry, ...prev]);
        return entry;
      }

      const manualTaxSnapshot = buildPaymentTaxSnapshot(cleanAmount, tenant);
      const paymentsPath = `tenants/${tenantId}/payments`;
      try {
        const ref = await addDoc(collection(db, 'tenants', tenantId, 'payments'), {
          tenantId,
          memberId: safeMemberId,
          memberName: cleanMemberName,
          planId: input.planId || null,
          planName: cleanPlanName,
          amount: cleanAmount,
          currency,
          method: input.method,
          status: 'paid',
          paidAt: nowIso,
          invoiceNo,
          ...manualTaxSnapshot,
          createdAt: serverTimestamp(),
        });
        return {
          id: ref.id,
          tenantId,
          memberId: safeMemberId,
          memberName: cleanMemberName,
          planId: input.planId || null,
          planName: cleanPlanName,
          amount: cleanAmount,
          currency,
          method: input.method,
          status: 'paid',
          paidAt: nowIso,
          invoiceNo,
          createdAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, paymentsPath);
      }
    },
    [tenantId, tenant, currency, isDevPreviewSession],
  );

  const markReminderSent = useCallback(
    async (memberId: string) => {
      if (!tenantId || isTenantAccessBlocked(tenant).blocked) return;
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        setMembers((prev) =>
          prev.map((m) => (m.id === memberId ? { ...m, lastReminderSentAt: nowIso } : m)),
        );
        return;
      }

      const memberPath = `tenants/${tenantId}/members/${memberId}`;
      try {
        await updateDoc(doc(db, 'tenants', tenantId, 'members', memberId), {
          lastReminderSentAt: nowIso,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, memberPath);
      }
    },
    [tenantId, tenant, isDevPreviewSession],
  );

  const addLead = useCallback(
    async (input: AddLeadInput): Promise<Lead> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      const cleanName = input.name.trim().slice(0, 120);
      const cleanPhone = input.phone.trim().slice(0, 30);
      if (!cleanName) {
        throw new Error('Lead name is required.');
      }

      const nowIso = new Date().toISOString();
      const payload = {
        tenantId,
        name: cleanName,
        phone: cleanPhone || null,
        email: input.email?.trim().slice(0, 254) || null,
        source: input.source,
        status: 'New Inquiry' as LeadStage,
        interestPlanId: input.interestPlanId || null,
        interestPlanName: input.interestPlanName?.trim().slice(0, 100) || null,
        followUpDate: input.followUpDate?.trim().slice(0, 40) || null,
        notes: input.notes?.trim().slice(0, 500) || null,
        convertedMemberId: null,
      };

      if (isDevPreviewSession) {
        const created: Lead = {
          id: `lead_${Date.now().toString(36)}`,
          ...payload,
          createdAt: nowIso,
        };
        setLeads((prev) => [created, ...prev]);
        return created;
      }

      const leadsPath = `tenants/${tenantId}/leads`;
      try {
        const ref = await addDoc(collection(db, 'tenants', tenantId, 'leads'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        return {
          id: ref.id,
          ...payload,
          createdAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, leadsPath);
      }
    },
    [tenantId, tenant, isDevPreviewSession],
  );

  const updateLeadStage = useCallback(
    async (leadId: string, status: LeadStage) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }

      if (isDevPreviewSession) {
        setLeads((prev) =>
          prev.map((lead) => (lead.id === leadId ? { ...lead, status } : lead)),
        );
        return;
      }

      const leadPath = `tenants/${tenantId}/leads/${leadId}`;
      try {
        await updateDoc(doc(db, 'tenants', tenantId, 'leads', leadId), { status });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, leadPath);
      }
    },
    [tenantId, tenant, isDevPreviewSession],
  );

  const saveClass = useCallback(
    async (input: SaveClassInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan to manage classes.');
      }

      const cleanTitle = input.title.trim().slice(0, 100);
      const cleanInstructor = input.instructorName.trim().slice(0, 100);
      const capacity = Math.max(1, Math.min(200, Math.round(input.capacity)));
      const durationMin = Math.max(15, Math.min(240, Math.round(input.durationMin)));
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const created: GymClass = {
          id: input.id || `cls_${Date.now().toString(36)}`,
          tenantId,
          title: cleanTitle,
          category: input.category,
          instructorName: cleanInstructor,
          dateIso: input.dateIso,
          startTime: input.startTime,
          durationMin,
          capacity,
          bookedCount: 0,
          status: 'scheduled',
          createdAt: nowIso,
        };
        setClasses((prev) =>
          input.id ? prev.map((c) => (c.id === input.id ? { ...c, ...created } : c)) : [created, ...prev],
        );
        return;
      }

      if (input.id) {
        await updateDoc(doc(db, 'tenants', tenantId, 'classes', input.id), {
          title: cleanTitle,
          category: input.category,
          instructorName: cleanInstructor,
          dateIso: input.dateIso,
          startTime: input.startTime,
          durationMin,
          capacity,
        });
        return;
      }

      const classRef = doc(collection(db, 'tenants', tenantId, 'classes'));
      await setDoc(classRef, {
        tenantId,
        title: cleanTitle,
        category: input.category,
        instructorUid: null,
        instructorName: cleanInstructor,
        dateIso: input.dateIso,
        startTime: input.startTime,
        durationMin,
        capacity,
        bookedCount: 0,
        status: 'scheduled',
        createdAt: serverTimestamp(),
      });
    },
    [tenantId, tenant, isDevPreviewSession],
  );

  const cancelClass = useCallback(
    async (classId: string) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isDevPreviewSession) {
        setClasses((prev) =>
          prev.map((c) => (c.id === classId ? { ...c, status: 'cancelled' } : c)),
        );
        return;
      }
      await updateDoc(doc(db, 'tenants', tenantId, 'classes', classId), {
        status: 'cancelled',
      });
    },
    [tenantId, isDevPreviewSession],
  );

  const createTrainerInvite = useCallback(
    async (input: { label?: string; allowedEmail?: string }): Promise<TrainerInvite> => {
      if (!tenantId || !firebaseUser) {
        throw new Error('Sign in to your gym workspace to create trainer invites.');
      }
      const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
      const code = `TRN-${suffix}`;
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        const inv: TrainerInvite = {
          id: `inv_${Date.now().toString(36)}`,
          tenantId,
          code,
          label: input.label?.trim() || null,
          allowedEmail: input.allowedEmail?.trim().toLowerCase() || null,
          isActive: true,
          createdByUid: firebaseUser.uid,
          createdAt: nowIso,
        };
        setTrainerInvites((prev) => [inv, ...prev]);
        return inv;
      }

      const inviteRef = doc(collection(db, 'tenants', tenantId, 'trainerInvites'));
      await setDoc(inviteRef, {
        tenantId,
        code,
        label: input.label?.trim().slice(0, 80) || null,
        allowedEmail: input.allowedEmail?.trim().toLowerCase().slice(0, 254) || null,
        isActive: true,
        usedByUid: null,
        usedAt: null,
        createdByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });

      return {
        id: inviteRef.id,
        tenantId,
        code,
        label: input.label?.trim() || null,
        allowedEmail: input.allowedEmail?.trim().toLowerCase() || null,
        isActive: true,
        createdByUid: firebaseUser.uid,
        createdAt: nowIso,
      };
    },
    [tenantId, firebaseUser, isDevPreviewSession],
  );

  const revokeTrainerInvite = useCallback(
    async (inviteId: string) => {
      if (!tenantId) return;
      if (isDevPreviewSession) {
        setTrainerInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
        return;
      }
      await deleteDoc(doc(db, 'tenants', tenantId, 'trainerInvites', inviteId));
    },
    [tenantId, isDevPreviewSession],
  );

  const importMembersCsv = useCallback(
    async (rows: ParsedCsvMemberRow[]): Promise<{ importedCount: number }> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew Fixia GMS before importing members.');
      }
      if (rows.length === 0) return { importedCount: 0 };

      const validRows = rows.filter((r) => r.errors.length === 0);
      const quota = canAddActiveMember(tenant, members);
      if (!quota.allowed) {
        throw new Error(quota.reason || 'Member cap reached on your current plan.');
      }
      if (quota.limit !== null && quota.activeCount + validRows.length > quota.limit) {
        throw new Error(
          `CSV contains ${validRows.length} rows, exceeding remaining Starter limit (${quota.limit - quota.activeCount}).`,
        );
      }

      if (isDevPreviewSession) {
        const nowIso = new Date().toISOString();
        const imported: Member[] = validRows.map((row, idx) => ({
          id: `csv_${Date.now().toString(36)}_${idx}`,
          tenantId,
          uid: null,
          name: row.name,
          email: row.email,
          phone: row.phone || null,
          planId: row.matchedPlanId,
          planName: row.planName,
          status: computeMemberValidity(row.expiryDate).category,
          startDate: row.startDate,
          expiryDate: row.expiryDate,
          qrCodeToken: generateQrCodeToken(tenantId),
          lastReminderSentAt: null,
          createdAt: nowIso,
        }));
        setMembers((prev) => [...imported, ...prev]);
        return { importedCount: imported.length };
      }

      // Chunk commits to 200 members (<= 400 ops) so Firestore's 500-op batch limit is never exceeded
      const CHUNK_SIZE = 200;
      for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const row of chunk) {
          const mRef = doc(collection(db, 'tenants', tenantId, 'members'));
          const status = computeMemberValidity(row.expiryDate).category;
          batch.set(mRef, {
            tenantId,
            uid: null,
            name: row.name.slice(0, 120),
            email: normalizeEmail(row.email).slice(0, 254),
            phone: row.phone ? row.phone.slice(0, 30) : null,
            planId: row.matchedPlanId || null,
            planName: row.planName.slice(0, 100),
            status,
            startDate: row.startDate,
            expiryDate: row.expiryDate,
            qrCodeToken: generateQrCodeToken(tenantId),
            lastReminderSentAt: null,
            createdAt: serverTimestamp(),
          });
          const phoneKey = buildMemberPhoneLookupKey(row.phone);
          if (phoneKey) {
            batch.set(doc(db, 'tenants', tenantId, 'memberLookups', phoneKey), {
              tenantId,
              memberId: mRef.id,
              createdAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      }
      return { importedCount: validRows.length };
    },
    [tenantId, tenant, members, isDevPreviewSession],
  );

  const reviewMemberUpiPayment = useCallback(
    async (paymentId: string, decision: 'approve' | 'reject') => {
      if (isDevPreviewSession) {
        setPayments((prev) =>
          prev.map((p) =>
            p.id === paymentId
              ? {
                  ...p,
                  status: decision === 'approve' ? 'paid' : 'rejected',
                  paidAt: decision === 'approve' ? formatLocalDateIso() : p.paidAt,
                }
              : p,
          ),
        );
        return;
      }

      if (!firebaseUser) {
        throw new Error('Authentication required to review member UPI payments.');
      }
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/owner/member-payments/review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ paymentId, decision }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not update payment status.');
      }
    },
    [firebaseUser, isDevPreviewSession],
  );

  const contextValue = useMemo<OwnerOutletContext>(
    () => ({
      plans,
      members,
      payments,
      attendance,
      leads,
      classes,
      classBookings,
      trainerInvites,
      saasPayments,
      loading,
      savePlan,
      addMember,
      renewMember,
      recordCheckIn,
      updateTenantSettings,
      recordManualPayment,
      markReminderSent,
      addLead,
      updateLeadStage,
      saveClass,
      cancelClass,
      createTrainerInvite,
      revokeTrainerInvite,
      importMembersCsv,
      reviewMemberUpiPayment,
    }),
    [
      plans,
      members,
      payments,
      attendance,
      leads,
      classes,
      classBookings,
      trainerInvites,
      saasPayments,
      loading,
      savePlan,
      addMember,
      renewMember,
      recordCheckIn,
      updateTenantSettings,
      recordManualPayment,
      markReminderSent,
      addLead,
      updateLeadStage,
      saveClass,
      cancelClass,
      createTrainerInvite,
      revokeTrainerInvite,
      importMembersCsv,
      reviewMemberUpiPayment,
    ],
  );

  const gymName = tenant?.name || 'Your Gym Workspace';
  const isTrialing =
    tenant?.subscriptionStatus === 'trialing' || tenant?.onboardingFeePaid === false;
  const trialEndDate = extractTimestampDate(tenant?.trialEndsAt);
  const trialDaysLeft = trialEndDate
    ? Math.max(0, Math.ceil((trialEndDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    : 14;
  const planBadge = isTrialing ? `${trialDaysLeft}d Free Trial` : 'Fixia GMS';

  const trialBanner = isTrialing ? (
    <div className="bg-[#0a0c10] text-white border-b border-[#82cb15]/30 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[#82cb15] shrink-0" />
        <span>
          <strong>Free Trial Active ({trialDaysLeft} days left)</strong> — Activate anytime with
          ₹4,999 one-time setup + Month 1 (then ₹999/mo, Zero GST).
        </span>
      </div>
      <Link
        to="/owner/subscription"
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold px-3 py-1 text-xs whitespace-nowrap"
      >
        Activate Plan
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  ) : undefined;

  return (
    <DesktopShell
      brandTitle="Fixia GMS"
      sectionLabel="Gym Owner"
      navItems={OWNER_NAV}
      headerTitle={gymName}
      headerBadge={planBadge}
      topBanner={trialBanner}
    >
      <Outlet context={contextValue} />
    </DesktopShell>
  );
}
