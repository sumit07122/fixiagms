import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import {
  CalendarCheck2,
  CreditCard,
  LayoutDashboard,
  Layers,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { DesktopShell, type DesktopNavItem } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  Attendance,
  CurrencyCode,
  Lead,
  LeadSource,
  LeadStage,
  Member,
  Payment,
  Plan,
} from '../../types/schema';
import {
  buildSampleSeedPlans,
  canAddActiveMember,
  isTenantSuspended,
} from '../../utils/tenant';
import {
  addDaysToIsoDate,
  buildMemberPhoneLookupKey,
  calculateRenewalExpiryDate,
  computeMemberValidity,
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
}

const OWNER_NAV: DesktopNavItem[] = [
  { to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/owner/members', label: 'Members', icon: Users },
  { to: '/owner/plans', label: 'Plans', icon: Layers },
  { to: '/owner/attendance', label: 'Attendance', icon: CalendarCheck2 },
  { to: '/owner/payments', label: 'Payments', icon: CreditCard },
  { to: '/owner/leads', label: 'Leads', icon: UserPlus },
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
  const { firebaseUser, tenant, tenantId, isDevPreviewSession, patchDevPreviewTenant } =
    useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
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
      setLoading(false);
      return;
    }

    if (!firebaseUser || !tenantId) {
      setPlans([]);
      setMembers([]);
      setPayments([]);
      setAttendance([]);
      setLeads([]);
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

    return () => {
      unsubPlans();
      unsubMembers();
      unsubPayments();
      unsubAttendance();
      unsubLeads();
    };
  }, [firebaseUser, tenantId, currency, isDevPreviewSession]);

  const savePlan = useCallback(
    async (input: SavePlanInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
      }
      const memberQuota = canAddActiveMember(tenant, members);
      if (!memberQuota.allowed) {
        throw new Error(
          memberQuota.reason ||
            'Starter plan active member limit reached. Upgrade to Pro to enroll more members.',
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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
      if (!tenantId || isTenantSuspended(tenant)) return;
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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
      if (isTenantSuspended(tenant)) {
        throw new Error('Subscription is paused. Contact FIXIA Support to reactivate writes.');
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

  const contextValue = useMemo<OwnerOutletContext>(
    () => ({
      plans,
      members,
      payments,
      attendance,
      leads,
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
    }),
    [
      plans,
      members,
      payments,
      attendance,
      leads,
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
    ],
  );

  const gymName = tenant?.name || 'Your Gym Workspace';
  const planBadge = tenant ? `${tenant.saasPlan} plan` : 'Starter plan';

  return (
    <DesktopShell
      brandTitle="FIXIA GymOS"
      sectionLabel="Gym Owner"
      navItems={OWNER_NAV}
      headerTitle={gymName}
      headerBadge={planBadge}
    >
      <Outlet context={contextValue} />
    </DesktopShell>
  );
}
