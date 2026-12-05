import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CreditCard,
  Eye,
  IndianRupee,
  LayoutDashboard,
  Layers,
  Settings,
  ShoppingBag,
  Sparkles,
  UserPlus,
  Users,
  WalletCards,
  Wrench,
} from 'lucide-react';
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
import { DesktopShell, type DesktopNavItem, type ShellQuickAction } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  buildOwnerCommandEntries,
  buildOwnerNotifications,
} from '../../utils/dashboardAnalytics';
import type {
  Attendance,
  AttendanceMethod,
  Branch,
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
  StoreCategory,
  StoreImagePreset,
  StoreItem,
  StoreOrder,
  StoreOrderFulfillmentStatus,
  StoreOrderPaymentStatus,
  Tenant,
  TrainerInvite,
} from '../../types/schema';
import {
  buildSampleSeedPlans,
  canAddActiveMember,
  isTenantAccessBlocked,
} from '../../utils/tenant';
import {
  buildStarterStoreCategories,
  buildStarterStoreItems,
  inferImagePresetForCategory,
  slugifyCategoryName,
} from '../../utils/storeNutrition';
import { buildPaymentTaxSnapshot } from '../../utils/billing';
import type { ParsedCsvMemberRow } from '../../utils/csvImport';
import { clampGeofenceRadius, computeSessionDurationMinutes, DEFAULT_CHECKOUT_PROMPT_TEMPLATE } from '../../utils/geofenceAttendance';
import { shiftExpiryByFreezeDays } from '../../utils/gstReports';
import {
  addDaysToIsoDate,
  buildMemberPhoneLookupKey,
  calculateRenewalExpiryDate,
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  generateInvoiceNumber,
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

export interface UpdateMemberInput {
  memberId: string;
  name: string;
  phone: string;
  email: string;
  planId: string | null;
  planName: string;
  startDate: string;
  expiryDate: string;
  address?: string | null;
  emergencyContact?: string | null;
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
  placeId?: string | null;
  formattedAddress?: string | null;
  lat?: number | null;
  lng?: number | null;
  locationUpdatedAt?: string | null;
  geofenceRadiusMeters?: number;
  geofenceAutoPrompt?: boolean;
  checkOutPromptTemplate?: string | null;
  operatingHours?: string | null;
  noticeBoard?: string | null;
  stateCode?: string | null;
  dailyCheckInLimit?: number;
  classCancelCutoffMinutes?: number;
  selfFreezeMaxDays?: number;
  defaultPtSplitPct?: number;
  hideTrainerPhone?: boolean;
  cashfreeAutoPayEnabled?: boolean;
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

export interface SaveBranchInput {
  name: string;
  city: string;
  address?: string;
  phone?: string;
  lat?: number | null;
  lng?: number | null;
  geofenceRadiusMeters?: number;
}

export interface SaveStoreCategoryInput {
  id?: string;
  name: string;
  description?: string;
  iconKey?: StoreImagePreset;
  sortOrder?: number;
  isActive?: boolean;
}

export interface SaveStoreItemInput {
  id?: string;
  categoryId: string;
  name: string;
  brand?: string;
  sku?: string;
  variantLabel?: string;
  description?: string;
  nutritionHighlight?: string;
  priceInr: number;
  mrpInr?: number | null;
  stockQty: number;
  lowStockThreshold?: number;
  imagePreset?: StoreImagePreset;
  imageUrl?: string | null;
  isFeatured?: boolean;
  isActive?: boolean;
}

export interface UpdateStoreOrderInput {
  paymentStatus?: StoreOrderPaymentStatus;
  fulfillmentStatus?: StoreOrderFulfillmentStatus;
  notes?: string | null;
  deductStock?: boolean;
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
  branches: Branch[];
  storeCategories: StoreCategory[];
  storeItems: StoreItem[];
  storeOrders: StoreOrder[];
  loading: boolean;
  savePlan: (input: SavePlanInput) => Promise<void>;
  addMember: (input: AddMemberInput) => Promise<Member>;
  updateMember: (input: UpdateMemberInput) => Promise<void>;
  freezeMember: (memberId: string, days: number, reason: string) => Promise<void>;
  renewMember: (input: RenewMemberInput) => Promise<Member>;
  recordCheckIn: (member: Member, method: Extract<AttendanceMethod, 'Manual' | 'Geofence' | 'Biometric'>) => Promise<Attendance>;
  checkOutAttendance: (attendanceId: string) => Promise<void>;
  updateTenantSettings: (input: UpdateTenantSettingsInput) => Promise<void>;
  recordManualPayment: (input: RecordManualPaymentInput) => Promise<Payment>;
  markReminderSent: (memberId: string) => Promise<void>;
  addLead: (input: AddLeadInput) => Promise<Lead>;
  updateLeadStage: (leadId: string, status: LeadStage) => Promise<void>;
  saveClass: (input: SaveClassInput) => Promise<void>;
  cancelClass: (classId: string) => Promise<void>;
  createTrainerInvite: (input: {
    label?: string;
    allowedEmail?: string;
    role?: 'trainer' | 'manager' | 'receptionist';
  }) => Promise<TrainerInvite>;
  revokeTrainerInvite: (inviteId: string) => Promise<void>;
  addBranch: (input: SaveBranchInput) => Promise<Branch>;
  deleteBranch: (branchId: string) => Promise<void>;
  importMembersCsv: (rows: ParsedCsvMemberRow[]) => Promise<{ importedCount: number }>;
  reviewMemberUpiPayment: (paymentId: string, decision: 'approve' | 'reject') => Promise<void>;
  saveStoreCategory: (input: SaveStoreCategoryInput) => Promise<void>;
  deleteStoreCategory: (categoryId: string) => Promise<void>;
  saveStoreItem: (input: SaveStoreItemInput) => Promise<void>;
  deleteStoreItem: (itemId: string) => Promise<void>;
  adjustStoreItemStock: (itemId: string, delta: number) => Promise<void>;
  loadStarterStoreCatalog: () => Promise<{ categoriesAdded: number; itemsAdded: number }>;
  updateStoreOrderStatus: (orderId: string, patch: UpdateStoreOrderInput) => Promise<void>;
}

const OWNER_NAV: DesktopNavItem[] = [
  { to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/owner/members', label: 'Members', icon: Users },
  { to: '/owner/attendance', label: 'Attendance', icon: CalendarCheck2 },
  { to: '/owner/classes', label: 'Classes', icon: CalendarClock },
  { to: '/owner/store', label: 'Gym Store', icon: ShoppingBag },
  { to: '/owner/plans', label: 'Plans', icon: Layers },
  { to: '/owner/payments', label: 'Payments', icon: CreditCard },
  { to: '/owner/finance', label: 'Finance & POS', icon: IndianRupee },
  { to: '/owner/operations', label: 'Operations', icon: Wrench },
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
    Math.max(6, now.getHours() - 1),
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
      method: 'Manual',
      status: 'checked_in',
      dateIso: todayIso,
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
  const {
    firebaseUser,
    tenant,
    tenantId,
    realRole,
    isDevPreviewSession,
    inspectTenantId,
    setInspectTenantId,
    patchDevPreviewTenant,
  } = useAuth();
  const navigate = useNavigate();

  const [plans, setPlans] = useState<Plan[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [classBookings, setClassBookings] = useState<ClassBooking[]>([]);
  const [trainerInvites, setTrainerInvites] = useState<TrainerInvite[]>([]);
  const [saasPayments, setSaasPayments] = useState<SaasPayment[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [storeCategories, setStoreCategories] = useState<StoreCategory[]>([]);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [storeOrders, setStoreOrders] = useState<StoreOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const currency: CurrencyCode = tenant?.currency ?? 'INR';
  const canReadOwnerCollections =
    realRole === 'owner' ||
    realRole === 'super_admin' ||
    (Boolean(firebaseUser?.uid) && tenant?.ownerUid === firebaseUser?.uid);

  const filteredNavItems = useMemo(() => {
    if (realRole === 'receptionist') {
      const hidden = new Set(['/owner/payments', '/owner/finance', '/owner/settings', '/owner/subscription']);
      return OWNER_NAV.filter((item) => !hidden.has(item.to));
    }
    if (realRole === 'manager') {
      return OWNER_NAV.filter((item) => item.to !== '/owner/subscription');
    }
    return OWNER_NAV;
  }, [realRole]);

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
          role: 'trainer',
          label: 'Evening Floor Coach',
          isActive: true,
          createdByUid: 'dev-preview-user',
          createdAt: new Date().toISOString(),
        },
      ]);
      setBranches([
        {
          id: 'branch_main',
          tenantId,
          name: 'Indiranagar Flagship',
          city: 'Bengaluru',
          address: '100 Feet Road, Indiranagar',
          lat: 12.9716,
          lng: 77.6412,
          geofenceRadiusMeters: 100,
          isDefault: true,
          createdAt: new Date().toISOString(),
        },
      ]);
      setSaasPayments([]);
      const nowIso = new Date().toISOString();
      setStoreCategories(
        buildStarterStoreCategories().map((cat) => ({
          ...cat,
          tenantId,
          isActive: true,
          createdAt: nowIso,
        })),
      );
      setStoreItems(
        buildStarterStoreItems().map((item) => ({
          ...item,
          tenantId,
          imageUrl: null,
          isActive: true,
          createdAt: nowIso,
        })),
      );
      setStoreOrders([
        {
          id: 'ord_preview_1',
          tenantId,
          orderCode: 'ORD-2612-FX01',
          memberId: 'mem_rohan',
          memberUid: 'dev-member-uid',
          memberName: 'Rohan Sharma',
          memberPhone: '+91 98765 43210',
          items: [
            {
              itemId: 'item-whey-iso-2kg',
              name: 'Gold Whey Isolate Protein',
              variantLabel: '2 kg · Double Rich Chocolate',
              qty: 1,
              unitPriceInr: 4499,
            },
          ],
          subtotalInr: 4499,
          paymentMethod: 'direct_upi',
          utrReference: '432891045612',
          paymentStatus: 'pending_verification',
          fulfillmentStatus: 'placed',
          notes: 'Will collect after 7 PM leg session.',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ]);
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
      setBranches([]);
      setSaasPayments([]);
      setStoreCategories([]);
      setStoreItems([]);
      setStoreOrders([]);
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

    const unsubPayments = canReadOwnerCollections
      ? onSnapshot(
          collection(db, 'tenants', tenantId, 'payments'),
          (snap) => {
            setPayments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/payments`),
        )
      : () => {};

    const unsubAttendance = onSnapshot(
      collection(db, 'tenants', tenantId, 'attendance'),
      (snap) => {
        setAttendance(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attendance, 'id'>) })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/attendance`),
    );

    const unsubLeads = canReadOwnerCollections
      ? onSnapshot(
          collection(db, 'tenants', tenantId, 'leads'),
          (snap) => {
            setLeads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, 'id'>) })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tenantId}/leads`),
        )
      : () => {};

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

    const unsubInvites = canReadOwnerCollections
      ? onSnapshot(
          collection(db, 'tenants', tenantId, 'trainerInvites'),
          (snap) => {
            setTrainerInvites(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TrainerInvite, 'id'>) })),
            );
          },
          () => {},
        )
      : () => {};

    const unsubBranches = onSnapshot(
      collection(db, 'tenants', tenantId, 'branches'),
      (snap) => {
        setBranches(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Branch, 'id'>) })));
      },
      () => {},
    );

    const unsubSaasPayments =
      canReadOwnerCollections && !inspectTenantId
        ? onSnapshot(
            realRole === 'super_admin'
              ? query(collection(db, 'saasPayments'), where('tenantId', '==', tenantId))
              : query(
                  collection(db, 'saasPayments'),
                  where('ownerUid', '==', firebaseUser.uid),
                  where('tenantId', '==', tenantId),
                ),
            (snap) => {
              setSaasPayments(
                snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaasPayment, 'id'>) })),
              );
            },
            () => {},
          )
        : () => {};

    const unsubStoreCategories = onSnapshot(
      collection(db, 'tenants', tenantId, 'storeCategories'),
      (snap) => {
        setStoreCategories(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<StoreCategory, 'id'>) }))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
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

    const unsubStoreOrders = onSnapshot(
      collection(db, 'tenants', tenantId, 'storeOrders'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreOrder, 'id'>) }));
        list.sort((a, b) => {
          const da = extractTimestampDate(a.createdAt)?.getTime() ?? 0;
          const dbMs = extractTimestampDate(b.createdAt)?.getTime() ?? 0;
          return dbMs - da;
        });
        setStoreOrders(list);
      },
      () => {},
    );

    return () => {
      unsubPlans();
      unsubMembers();
      unsubPayments();
      unsubAttendance();
      unsubLeads();
      unsubClasses();
      unsubBookings();
      unsubInvites();
      unsubBranches();
      unsubSaasPayments();
      unsubStoreCategories();
      unsubStoreItems();
      unsubStoreOrders();
    };
  }, [firebaseUser, tenantId, canReadOwnerCollections, inspectTenantId, realRole, currency, isDevPreviewSession]);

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
        lastReminderSentAt: null,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant, members, currency, isDevPreviewSession],
  );

  const updateMember = useCallback(
    async (input: UpdateMemberInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan first.');
      }

      const cleanName = input.name.trim().slice(0, 120);
      const cleanPhone = input.phone.trim().slice(0, 30) || null;
      const cleanEmail = normalizeEmail(input.email).slice(0, 254);
      const nextStatus = computeMemberValidity(input.expiryDate).category;

      if (isDevPreviewSession) {
        setMembers((prev) =>
          prev.map((m) =>
            m.id === input.memberId
              ? {
                  ...m,
                  name: cleanName,
                  phone: cleanPhone,
                  email: cleanEmail,
                  planId: input.planId,
                  planName: input.planName,
                  startDate: input.startDate,
                  expiryDate: input.expiryDate,
                  status: nextStatus,
                  ...(input.address !== undefined ? { address: input.address } : {}),
                  ...(input.emergencyContact !== undefined
                    ? { emergencyContact: input.emergencyContact }
                    : {}),
                }
              : m,
          ),
        );
        return;
      }

      const memberRef = doc(db, 'tenants', tenantId, 'members', input.memberId);
      await updateDoc(memberRef, {
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        planId: input.planId,
        planName: input.planName,
        startDate: input.startDate,
        expiryDate: input.expiryDate,
        status: nextStatus,
      });
    },
    [tenantId, tenant, isDevPreviewSession],
  );

  const freezeMember = useCallback(
    async (memberId: string, days: number, reason: string) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      const target = members.find((m) => m.id === memberId);
      if (!target) throw new Error('Member not found.');

      const safeDays = Math.max(1, Math.min(90, Math.round(days)));
      if (isDevPreviewSession) {
        const nextExpiry = shiftExpiryByFreezeDays(target.expiryDate, safeDays);
        const freezeUntil = addDaysToIsoDate(formatLocalDateIso(), safeDays);
        setMembers((prev) =>
          prev.map((m) =>
            m.id === memberId
              ? {
                  ...m,
                  status: 'paused',
                  expiryDate: nextExpiry,
                  freezeUntil,
                  freezeDaysUsed: (m.freezeDaysUsed ?? 0) + safeDays,
                }
              : m,
          ),
        );
        return;
      }

      if (!firebaseUser) throw new Error('Sign in required.');
      const freezePayload = {
        memberId,
        days: safeDays,
        reason: reason.trim() || 'Member vacation freeze',
      };
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/members/freeze', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(freezePayload),
        });
        if (res.ok) return;
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status < 500 && res.status !== 404) {
          throw new Error(data.error || 'Could not freeze membership.');
        }
      } catch (err) {
        if (err instanceof Error && !(err instanceof TypeError)) {
          throw err;
        }
      }

      const nextExpiry = shiftExpiryByFreezeDays(target.expiryDate, safeDays);
      const freezeUntil = addDaysToIsoDate(formatLocalDateIso(), safeDays);
      const batch = writeBatch(db);
      batch.update(doc(db, 'tenants', tenantId, 'members', memberId), {
        status: 'paused',
        expiryDate: nextExpiry,
        freezeUntil,
        freezeDaysUsed: (target.freezeDaysUsed ?? 0) + safeDays,
      });
      const reqRef = doc(collection(db, 'tenants', tenantId, 'freezeRequests'));
      batch.set(reqRef, {
        tenantId,
        memberId,
        memberName: target.name,
        days: safeDays,
        reason: freezePayload.reason,
        previousExpiryDate: target.expiryDate,
        nextExpiryDate: nextExpiry,
        status: 'approved',
        requestedByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [tenantId, members, firebaseUser, isDevPreviewSession],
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
    async (
      member: Member,
      method: Extract<AttendanceMethod, 'Manual' | 'Geofence' | 'Biometric'>,
    ): Promise<Attendance> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
      }
      const nowIso = new Date().toISOString();
      const todayIso = formatLocalDateIso();

      if (isDevPreviewSession) {
        const entry: Attendance = {
          id: `att_${Date.now().toString(36)}`,
          tenantId,
          memberId: member.id,
          memberName: member.name,
          method,
          status: 'checked_in',
          dateIso: todayIso,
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
          status: 'checked_in',
          dateIso: todayIso,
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
          status: 'checked_in',
          dateIso: todayIso,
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

  const checkOutAttendance = useCallback(
    async (attendanceId: string) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      const entry = attendance.find((a) => a.id === attendanceId);
      const nowIso = new Date().toISOString();
      const checkInIso =
        typeof entry?.checkInTime === 'string'
          ? entry.checkInTime
          : extractTimestampDate(entry?.checkedInAt)?.toISOString() ?? nowIso;
      const durationMinutes = computeSessionDurationMinutes(checkInIso, nowIso);

      if (isDevPreviewSession) {
        setAttendance((prev) =>
          prev.map((a) =>
            a.id === attendanceId
              ? {
                  ...a,
                  status: 'checked_out',
                  checkOutTime: nowIso,
                  checkedOutAt: nowIso,
                  durationMinutes,
                  checkOutConfirmationStatus: 'confirmed',
                }
              : a,
          ),
        );
        return;
      }

      await updateDoc(doc(db, 'tenants', tenantId, 'attendance', attendanceId), {
        status: 'checked_out',
        checkOutTime: nowIso,
        checkedOutAt: serverTimestamp(),
        durationMinutes,
        checkOutConfirmationStatus: 'confirmed',
      });
    },
    [tenantId, attendance, isDevPreviewSession],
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

      const payload: Record<string, unknown> = {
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
        ...(input.placeId !== undefined ? { placeId: input.placeId?.slice(0, 128) || null } : {}),
        ...(input.formattedAddress !== undefined
          ? { formattedAddress: input.formattedAddress?.trim().slice(0, 240) || null }
          : {}),
        ...(input.lat !== undefined ? { lat: input.lat } : {}),
        ...(input.lng !== undefined ? { lng: input.lng } : {}),
        ...(input.locationUpdatedAt !== undefined
          ? { locationUpdatedAt: input.locationUpdatedAt }
          : {}),
        ...(input.geofenceRadiusMeters !== undefined
          ? { geofenceRadiusMeters: clampGeofenceRadius(input.geofenceRadiusMeters) }
          : {}),
        ...(input.geofenceAutoPrompt !== undefined
          ? { geofenceAutoPrompt: Boolean(input.geofenceAutoPrompt) }
          : {}),
        ...(input.checkOutPromptTemplate !== undefined
          ? {
              checkOutPromptTemplate:
                input.checkOutPromptTemplate?.trim().slice(0, 600) ||
                DEFAULT_CHECKOUT_PROMPT_TEMPLATE,
            }
          : {}),
        ...(input.operatingHours !== undefined
          ? { operatingHours: input.operatingHours?.trim().slice(0, 160) || null }
          : {}),
        ...(input.noticeBoard !== undefined
          ? { noticeBoard: input.noticeBoard?.trim().slice(0, 600) || null }
          : {}),
        ...(input.stateCode !== undefined
          ? { stateCode: input.stateCode?.trim().slice(0, 10) || null }
          : {}),
        ...(input.dailyCheckInLimit !== undefined
          ? {
              dailyCheckInLimit: Math.max(1, Math.min(50, Math.round(input.dailyCheckInLimit))),
            }
          : {}),
        ...(input.classCancelCutoffMinutes !== undefined
          ? {
              classCancelCutoffMinutes: Math.max(
                0,
                Math.min(1440, Math.round(input.classCancelCutoffMinutes)),
              ),
            }
          : {}),
        ...(input.selfFreezeMaxDays !== undefined
          ? {
              selfFreezeMaxDays: Math.max(0, Math.min(90, Math.round(input.selfFreezeMaxDays))),
            }
          : {}),
        ...(input.defaultPtSplitPct !== undefined
          ? {
              defaultPtSplitPct: Math.max(0, Math.min(100, Math.round(input.defaultPtSplitPct))),
            }
          : {}),
        ...(input.hideTrainerPhone !== undefined
          ? { hideTrainerPhone: Boolean(input.hideTrainerPhone) }
          : {}),
        ...(input.cashfreeAutoPayEnabled !== undefined
          ? { cashfreeAutoPayEnabled: Boolean(input.cashfreeAutoPayEnabled) }
          : {}),
      };

      if (isDevPreviewSession) {
        patchDevPreviewTenant(payload as Partial<Tenant>);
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
    async (input: {
      label?: string;
      allowedEmail?: string;
      role?: 'trainer' | 'manager' | 'receptionist';
    }): Promise<TrainerInvite> => {
      if (!tenantId || (!firebaseUser && !isDevPreviewSession)) {
        throw new Error('Sign in to your gym workspace to create staff invites.');
      }
      const role = input.role ?? 'trainer';
      const prefix = role === 'manager' ? 'MGR' : role === 'receptionist' ? 'RCP' : 'TRN';
      const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
      const code = `${prefix}-${suffix}`;
      const nowIso = new Date().toISOString();
      const creatorUid = firebaseUser?.uid ?? 'dev-preview-user';

      if (isDevPreviewSession) {
        const inv: TrainerInvite = {
          id: `inv_${Date.now().toString(36)}`,
          tenantId,
          code,
          role,
          label: input.label?.trim() || null,
          allowedEmail: input.allowedEmail?.trim().toLowerCase() || null,
          isActive: true,
          createdByUid: creatorUid,
          createdAt: nowIso,
        };
        setTrainerInvites((prev) => [inv, ...prev]);
        return inv;
      }

      const cleanLabel = input.label?.trim().slice(0, 80) || null;
      const cleanEmail = input.allowedEmail?.trim().toLowerCase().slice(0, 254) || null;
      const inviteRef = doc(collection(db, 'tenants', tenantId, 'trainerInvites'));
      const batch = writeBatch(db);
      batch.set(inviteRef, {
        tenantId,
        code,
        role,
        label: cleanLabel,
        allowedEmail: cleanEmail,
        isActive: true,
        usedByUid: null,
        usedAt: null,
        createdByUid: creatorUid,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'staffInviteCodes', code), {
        tenantId,
        inviteId: inviteRef.id,
        role,
        allowedEmail: cleanEmail,
        isActive: true,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        id: inviteRef.id,
        tenantId,
        code,
        role,
        label: cleanLabel,
        allowedEmail: cleanEmail,
        isActive: true,
        createdByUid: creatorUid,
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
      const target = trainerInvites.find((inv) => inv.id === inviteId);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'tenants', tenantId, 'trainerInvites', inviteId));
      if (target?.code) {
        batch.delete(doc(db, 'staffInviteCodes', target.code));
      }
      await batch.commit();
    },
    [tenantId, trainerInvites, isDevPreviewSession],
  );

  const addBranch = useCallback(
    async (input: SaveBranchInput): Promise<Branch> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      const allowed = tenant?.branchCountAllowed ?? 1;
      if (branches.length >= allowed) {
        throw new Error(
          `Your current plan allows ${allowed} branch(es). Contact support@fixia.in for Multi-Branch expansion.`,
        );
      }
      const cleanName = input.name.trim().slice(0, 100);
      const cleanCity = input.city.trim().slice(0, 80);
      if (cleanName.length < 2 || cleanCity.length < 2) {
        throw new Error('Branch name and city are required.');
      }

      const nowIso = new Date().toISOString();
      if (isDevPreviewSession) {
        const created: Branch = {
          id: `br_${Date.now().toString(36)}`,
          tenantId,
          name: cleanName,
          city: cleanCity,
          address: input.address?.trim() || null,
          phone: input.phone?.trim() || null,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          geofenceRadiusMeters: clampGeofenceRadius(input.geofenceRadiusMeters),
          isDefault: branches.length === 0,
          createdAt: nowIso,
        };
        setBranches((prev) => [...prev, created]);
        return created;
      }

      const branchRef = doc(collection(db, 'tenants', tenantId, 'branches'));
      await setDoc(branchRef, {
        tenantId,
        name: cleanName,
        city: cleanCity,
        address: input.address?.trim().slice(0, 240) || null,
        phone: input.phone?.trim().slice(0, 30) || null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        geofenceRadiusMeters: clampGeofenceRadius(input.geofenceRadiusMeters),
        isDefault: branches.length === 0,
        createdAt: serverTimestamp(),
      });
      return {
        id: branchRef.id,
        tenantId,
        name: cleanName,
        city: cleanCity,
        address: input.address?.trim() || null,
        phone: input.phone?.trim() || null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        geofenceRadiusMeters: clampGeofenceRadius(input.geofenceRadiusMeters),
        isDefault: branches.length === 0,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant?.branchCountAllowed, branches.length, isDevPreviewSession],
  );

  const deleteBranch = useCallback(
    async (branchId: string) => {
      if (!tenantId) return;
      if (isDevPreviewSession) {
        setBranches((prev) => prev.filter((b) => b.id !== branchId));
        return;
      }
      await deleteDoc(doc(db, 'tenants', tenantId, 'branches', branchId));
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
          lastReminderSentAt: null,
          createdAt: nowIso,
        }));
        setMembers((prev) => [...imported, ...prev]);
        return { importedCount: imported.length };
      }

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

      if (!firebaseUser || !tenantId) {
        throw new Error('Authentication required to review member UPI payments.');
      }

      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/owner/member-payments/review', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ paymentId, decision }),
        });
        if (res.ok) return;
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status < 500 && res.status !== 404) {
          throw new Error(data.error || 'Could not update payment status.');
        }
      } catch (err) {
        if (err instanceof Error && !(err instanceof TypeError)) {
          throw err;
        }
      }

      await runTransaction(db, async (tx) => {
        const payRef = doc(db, 'tenants', tenantId, 'payments', paymentId);
        const paySnap = await tx.get(payRef);
        if (!paySnap.exists()) {
          throw new Error('Payment record not found.');
        }
        const payData = paySnap.data() as Payment;
        if (payData.status === 'paid') {
          return;
        }

        if (decision === 'reject') {
          tx.update(payRef, { status: 'rejected' });
          return;
        }

        const matchedMember =
          members.find((m) => m.id === payData.memberId || m.uid === payData.memberId) ?? null;
        const matchedPlan = payData.planId
          ? plans.find((p) => p.id === payData.planId) ?? null
          : null;
        const durationDays = matchedPlan?.durationDays ?? 30;
        const nowIso = new Date().toISOString();

        tx.update(payRef, {
          status: 'paid',
          paidAt: nowIso,
        });

        if (matchedMember) {
          const nextExpiry = calculateRenewalExpiryDate(matchedMember.expiryDate, durationDays);
          const nextStatus = computeMemberValidity(nextExpiry).category;
          tx.update(doc(db, 'tenants', tenantId, 'members', matchedMember.id), {
            planId: matchedPlan?.id ?? payData.planId ?? matchedMember.planId ?? null,
            planName: matchedPlan?.name ?? payData.planName ?? matchedMember.planName ?? null,
            expiryDate: nextExpiry,
            status: nextStatus,
          });
        }
      });
    },
    [firebaseUser, tenantId, members, plans, isDevPreviewSession],
  );

  const saveStoreCategory = useCallback(
    async (input: SaveStoreCategoryInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew Fixia GMS to edit the Gym Store.');
      }
      const cleanName = input.name.trim().slice(0, 60);
      if (cleanName.length < 2) {
        throw new Error('Category name must be at least 2 characters.');
      }
      const slug = slugifyCategoryName(cleanName);
      const description = input.description?.trim().slice(0, 240) || null;
      const iconKey: StoreImagePreset =
        input.iconKey ?? inferImagePresetForCategory({ name: cleanName, slug });
      const sortOrder = Math.max(
        0,
        Math.min(1000, Math.round(input.sortOrder ?? storeCategories.length + 1)),
      );
      const isActive = input.isActive ?? true;
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        if (input.id) {
          setStoreCategories((prev) =>
            prev.map((c) =>
              c.id === input.id
                ? { ...c, name: cleanName, slug, description, iconKey, sortOrder, isActive, updatedAt: nowIso }
                : c,
            ),
          );
          setStoreItems((prev) =>
            prev.map((it) => (it.categoryId === input.id ? { ...it, categoryName: cleanName } : it)),
          );
        } else {
          setStoreCategories((prev) => [
            ...prev,
            {
              id: `cat_${Date.now().toString(36)}`,
              tenantId,
              name: cleanName,
              slug,
              description,
              iconKey,
              sortOrder,
              isActive,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
          ]);
        }
        return;
      }

      if (input.id) {
        await updateDoc(doc(db, 'tenants', tenantId, 'storeCategories', input.id), {
          name: cleanName,
          slug,
          description,
          iconKey,
          sortOrder,
          isActive,
          updatedAt: serverTimestamp(),
        });
      } else {
        const ref = doc(collection(db, 'tenants', tenantId, 'storeCategories'));
        await setDoc(ref, {
          tenantId,
          name: cleanName,
          slug,
          description,
          iconKey,
          sortOrder,
          isActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    [tenantId, tenant, storeCategories.length, isDevPreviewSession],
  );

  const deleteStoreCategory = useCallback(
    async (categoryId: string) => {
      if (!tenantId) return;
      const linked = storeItems.filter((item) => item.categoryId === categoryId);
      if (linked.length > 0) {
        throw new Error(
          `Move or remove ${linked.length} item${linked.length === 1 ? '' : 's'} in this category first.`,
        );
      }
      if (isDevPreviewSession) {
        setStoreCategories((prev) => prev.filter((c) => c.id !== categoryId));
        return;
      }
      await deleteDoc(doc(db, 'tenants', tenantId, 'storeCategories', categoryId));
    },
    [tenantId, storeItems, isDevPreviewSession],
  );

  const saveStoreItem = useCallback(
    async (input: SaveStoreItemInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      if (isTenantAccessBlocked(tenant).blocked) {
        throw new Error('Workspace paused. Renew Fixia GMS to update store inventory.');
      }
      const category = storeCategories.find((c) => c.id === input.categoryId);
      if (!category) {
        throw new Error('Select a valid store category before saving this item.');
      }
      const cleanName = input.name.trim().slice(0, 120);
      if (cleanName.length < 2) {
        throw new Error('Item name must be at least 2 characters.');
      }
      const priceInr = Math.max(1, Math.min(500000, Math.round(Number(input.priceInr) || 0)));
      const mrpInr =
        input.mrpInr && Number(input.mrpInr) > 0
          ? Math.min(500000, Math.round(Number(input.mrpInr)))
          : null;
      const stockQty = Math.max(0, Math.min(100000, Math.round(Number(input.stockQty) || 0)));
      const lowStockThreshold = Math.max(
        0,
        Math.min(10000, Math.round(Number(input.lowStockThreshold ?? 4))),
      );
      const imagePreset: StoreImagePreset =
        input.imagePreset ?? inferImagePresetForCategory(category);
      const cleanImageUrl = input.imageUrl?.trim().slice(0, 500) || null;
      const payload = {
        categoryId: category.id,
        categoryName: category.name.slice(0, 60),
        name: cleanName,
        brand: input.brand?.trim().slice(0, 80) || null,
        sku: input.sku?.trim().slice(0, 40) || null,
        variantLabel: input.variantLabel?.trim().slice(0, 80) || null,
        description: input.description?.trim().slice(0, 500) || null,
        nutritionHighlight: input.nutritionHighlight?.trim().slice(0, 120) || null,
        priceInr,
        mrpInr,
        stockQty,
        lowStockThreshold,
        imagePreset,
        imageUrl: cleanImageUrl,
        isFeatured: Boolean(input.isFeatured),
        isActive: input.isActive ?? true,
      };
      const nowIso = new Date().toISOString();

      if (isDevPreviewSession) {
        if (input.id) {
          setStoreItems((prev) =>
            prev.map((it) => (it.id === input.id ? { ...it, ...payload, updatedAt: nowIso } : it)),
          );
        } else {
          setStoreItems((prev) => [
            {
              id: `item_${Date.now().toString(36)}`,
              tenantId,
              ...payload,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            ...prev,
          ]);
        }
        return;
      }

      if (input.id) {
        await updateDoc(doc(db, 'tenants', tenantId, 'storeItems', input.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const ref = doc(collection(db, 'tenants', tenantId, 'storeItems'));
        await setDoc(ref, {
          tenantId,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    [tenantId, tenant, storeCategories, isDevPreviewSession],
  );

  const deleteStoreItem = useCallback(
    async (itemId: string) => {
      if (!tenantId) return;
      if (isDevPreviewSession) {
        setStoreItems((prev) => prev.filter((it) => it.id !== itemId));
        return;
      }
      await deleteDoc(doc(db, 'tenants', tenantId, 'storeItems', itemId));
    },
    [tenantId, isDevPreviewSession],
  );

  const adjustStoreItemStock = useCallback(
    async (itemId: string, delta: number) => {
      if (!tenantId) return;
      const target = storeItems.find((it) => it.id === itemId);
      if (!target) return;
      const nextStock = Math.max(0, Math.min(100000, Math.round(target.stockQty + delta)));
      const nowIso = new Date().toISOString();
      if (isDevPreviewSession) {
        setStoreItems((prev) =>
          prev.map((it) => (it.id === itemId ? { ...it, stockQty: nextStock, updatedAt: nowIso } : it)),
        );
        return;
      }
      await updateDoc(doc(db, 'tenants', tenantId, 'storeItems', itemId), {
        stockQty: nextStock,
        updatedAt: serverTimestamp(),
      });
    },
    [tenantId, storeItems, isDevPreviewSession],
  );

  const loadStarterStoreCatalog = useCallback(async () => {
    if (!tenantId) throw new Error('Active gym workspace is missing.');
    if (isTenantAccessBlocked(tenant).blocked) {
      throw new Error('Workspace paused. Renew Fixia GMS to load store inventory.');
    }
    const starterCats = buildStarterStoreCategories();
    const starterItems = buildStarterStoreItems();
    const existingCatIds = new Set(storeCategories.map((c) => c.id));
    const existingItemIds = new Set(storeItems.map((it) => it.id));
    const nowIso = new Date().toISOString();

    const catsToAdd = starterCats.filter((c) => !existingCatIds.has(c.id));
    const itemsToAdd = starterItems.filter((it) => !existingItemIds.has(it.id));

    if (isDevPreviewSession) {
      if (catsToAdd.length > 0) {
        setStoreCategories((prev) => [
          ...prev,
          ...catsToAdd.map((c) => ({ ...c, tenantId, isActive: true, createdAt: nowIso })),
        ]);
      }
      if (itemsToAdd.length > 0) {
        setStoreItems((prev) => [
          ...prev,
          ...itemsToAdd.map((it) => ({
            ...it,
            tenantId,
            imageUrl: null,
            isActive: true,
            createdAt: nowIso,
          })),
        ]);
      }
      return { categoriesAdded: catsToAdd.length, itemsAdded: itemsToAdd.length };
    }

    const batch = writeBatch(db);
    for (const cat of catsToAdd) {
      batch.set(doc(db, 'tenants', tenantId, 'storeCategories', cat.id), {
        tenantId,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        iconKey: cat.iconKey,
        sortOrder: cat.sortOrder,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const item of itemsToAdd) {
      batch.set(doc(db, 'tenants', tenantId, 'storeItems', item.id), {
        tenantId,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        name: item.name,
        brand: item.brand,
        sku: item.sku,
        variantLabel: item.variantLabel,
        description: item.description,
        nutritionHighlight: item.nutritionHighlight,
        priceInr: item.priceInr,
        mrpInr: item.mrpInr,
        stockQty: item.stockQty,
        lowStockThreshold: item.lowStockThreshold,
        imagePreset: item.imagePreset,
        imageUrl: null,
        isFeatured: item.isFeatured,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (catsToAdd.length > 0 || itemsToAdd.length > 0) {
      await batch.commit();
    }
    return { categoriesAdded: catsToAdd.length, itemsAdded: itemsToAdd.length };
  }, [tenantId, tenant, storeCategories, storeItems, isDevPreviewSession]);

  const updateStoreOrderStatus = useCallback(
    async (orderId: string, patch: UpdateStoreOrderInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      const currentOrder = storeOrders.find((o) => o.id === orderId);
      if (!currentOrder) throw new Error('Order not found.');
      const nowIso = new Date().toISOString();
      const shouldDeduct =
        Boolean(patch.deductStock) && currentOrder.paymentStatus !== 'paid';

      if (isDevPreviewSession) {
        setStoreOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  paymentStatus: patch.paymentStatus ?? o.paymentStatus,
                  fulfillmentStatus: patch.fulfillmentStatus ?? o.fulfillmentStatus,
                  notes: patch.notes !== undefined ? patch.notes : o.notes,
                  updatedAt: nowIso,
                }
              : o,
          ),
        );
        if (shouldDeduct) {
          const qtyById = new Map(currentOrder.items.map((line) => [line.itemId, line.qty]));
          setStoreItems((prev) =>
            prev.map((it) => {
              const dec = qtyById.get(it.id);
              return dec ? { ...it, stockQty: Math.max(0, it.stockQty - dec), updatedAt: nowIso } : it;
            }),
          );
        }
        return;
      }

      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'tenants', tenantId, 'storeOrders', orderId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order record not found.');
        const orderData = orderSnap.data() as StoreOrder;
        const alreadyPaid = orderData.paymentStatus === 'paid';
        const doDeduct = Boolean(patch.deductStock) && !alreadyPaid;

        const itemUpdates: Array<{ ref: ReturnType<typeof doc>; nextQty: number }> = [];
        if (doDeduct) {
          for (const line of orderData.items) {
            const itemRef = doc(db, 'tenants', tenantId, 'storeItems', line.itemId);
            const itemSnap = await tx.get(itemRef);
            if (itemSnap.exists()) {
              const currentQty = Number((itemSnap.data() as StoreItem).stockQty) || 0;
              itemUpdates.push({
                ref: itemRef,
                nextQty: Math.max(0, Math.round(currentQty - line.qty)),
              });
            }
          }
        }

        const updatePayload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (patch.paymentStatus) updatePayload.paymentStatus = patch.paymentStatus;
        if (patch.fulfillmentStatus) updatePayload.fulfillmentStatus = patch.fulfillmentStatus;
        if (patch.notes !== undefined) updatePayload.notes = patch.notes;
        tx.update(orderRef, updatePayload);

        for (const upd of itemUpdates) {
          tx.update(upd.ref, {
            stockQty: upd.nextQty,
            updatedAt: serverTimestamp(),
          });
        }
      });
    },
    [tenantId, storeOrders, isDevPreviewSession],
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
      branches,
      storeCategories,
      storeItems,
      storeOrders,
      loading,
      savePlan,
      addMember,
      updateMember,
      freezeMember,
      renewMember,
      recordCheckIn,
      checkOutAttendance,
      updateTenantSettings,
      recordManualPayment,
      markReminderSent,
      addLead,
      updateLeadStage,
      saveClass,
      cancelClass,
      createTrainerInvite,
      revokeTrainerInvite,
      addBranch,
      deleteBranch,
      importMembersCsv,
      reviewMemberUpiPayment,
      saveStoreCategory,
      deleteStoreCategory,
      saveStoreItem,
      deleteStoreItem,
      adjustStoreItemStock,
      loadStarterStoreCatalog,
      updateStoreOrderStatus,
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
      branches,
      storeCategories,
      storeItems,
      storeOrders,
      loading,
      savePlan,
      addMember,
      updateMember,
      freezeMember,
      renewMember,
      recordCheckIn,
      checkOutAttendance,
      updateTenantSettings,
      recordManualPayment,
      markReminderSent,
      addLead,
      updateLeadStage,
      saveClass,
      cancelClass,
      createTrainerInvite,
      revokeTrainerInvite,
      addBranch,
      deleteBranch,
      importMembersCsv,
      reviewMemberUpiPayment,
      saveStoreCategory,
      deleteStoreCategory,
      saveStoreItem,
      deleteStoreItem,
      adjustStoreItemStock,
      loadStarterStoreCatalog,
      updateStoreOrderStatus,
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

  const mobilePrimaryItems = useMemo<DesktopNavItem[]>(() => {
    const preferredOrder =
      realRole === 'receptionist'
        ? ['/owner/dashboard', '/owner/members', '/owner/attendance', '/owner/store']
        : ['/owner/dashboard', '/owner/members', '/owner/store', '/owner/payments'];
    const picked = preferredOrder
      .map((path) => filteredNavItems.find((item) => item.to === path))
      .filter((item): item is DesktopNavItem => Boolean(item));
    return picked.length >= 4 ? picked : filteredNavItems.slice(0, 4);
  }, [filteredNavItems, realRole]);

  const commandEntries = useMemo(() => {
    const base = buildOwnerCommandEntries({
      members,
      payments,
      plans,
      leads,
      classes,
      role: realRole,
    });
    return [
      ...base,
      {
        id: 'nav-owner-store',
        group: 'Navigation' as const,
        title: 'Gym Store & Pickup Desk',
        subtitle: `${storeItems.length} items · ${storeOrders.filter((o) => o.fulfillmentStatus === 'placed' || o.fulfillmentStatus === 'ready_for_pickup').length} open orders`,
        keywords: 'store shop protein supplements creatine gear orders catalog categories',
        to: '/owner/store',
      },
    ];
  }, [members, payments, plans, leads, classes, realRole, storeItems.length, storeOrders]);

  const notifications = useMemo(() => {
    const base = buildOwnerNotifications({
      members,
      payments,
      leads,
      attendance,
    });
    const pendingOrders = storeOrders.filter(
      (o) =>
        o.fulfillmentStatus !== 'completed' &&
        o.fulfillmentStatus !== 'cancelled' &&
        (o.paymentStatus === 'pending_verification' || o.fulfillmentStatus === 'placed'),
    );
    const lowStock = storeItems.filter(
      (it) => it.isActive && it.stockQty <= (it.lowStockThreshold ?? 4),
    );
    const extra = [...base];
    if (pendingOrders.length > 0) {
      extra.unshift({
        id: 'store-pending-orders',
        category: 'operations',
        title: `${pendingOrders.length} Store Order${pendingOrders.length === 1 ? '' : 's'} Pending`,
        description: `${pendingOrders[0].memberName} · ${pendingOrders[0].orderCode}`,
        severity: 'warning',
        to: '/owner/store?tab=orders',
      });
    }
    if (lowStock.length > 0) {
      extra.push({
        id: 'store-low-stock',
        category: 'operations',
        title: `${lowStock.length} Store Item${lowStock.length === 1 ? '' : 's'} Low Stock`,
        description: `${lowStock[0].name} has ${lowStock[0].stockQty} left`,
        severity: 'info',
        to: '/owner/store',
      });
    }
    return extra;
  }, [members, payments, leads, attendance, storeOrders, storeItems]);

  const quickActions = useMemo<ShellQuickAction[]>(() => {
    const actions: ShellQuickAction[] = [
      {
        id: 'add-member',
        label: 'Add New Member',
        hint: 'Enroll member & log initial fee',
        icon: UserPlus,
        to: '/owner/members?action=add',
      },
      {
        id: 'record-checkin',
        label: 'Front-Desk Check-In',
        hint: 'Record arrival or check-out',
        icon: CalendarCheck2,
        to: '/owner/attendance',
      },
      {
        id: 'gym-store',
        label: 'Gym Store & Orders',
        hint: 'Manage supplements, stock & pickups',
        icon: ShoppingBag,
        to: '/owner/store',
      },
    ];
    if (realRole !== 'receptionist') {
      actions.push({
        id: 'collect-payment',
        label: 'Collect Payment',
        hint: 'Record UPI, cash, or card invoice',
        icon: CreditCard,
        to: '/owner/payments?action=add',
      });
    }
    actions.push(
      {
        id: 'create-plan',
        label: 'Manage Plans',
        hint: 'Create or edit membership tiers',
        icon: Layers,
        to: '/owner/plans?action=add',
      },
      {
        id: 'add-lead',
        label: 'Add Walk-In Lead',
        hint: 'Track trial & follow-up pipeline',
        icon: Users,
        to: '/owner/leads?action=add',
      },
    );
    return actions;
  }, [realRole]);

  const topBanner =
    inspectTenantId && realRole === 'super_admin' ? (
      <div className="glass-chrome rounded-2xl border-amber-400/40 bg-amber-400/90 text-[#0A0C10] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 shrink-0" />
          <span>
            Super Admin Inspection Mode — Viewing <strong>{gymName}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setInspectTenantId(null);
            navigate('/super-admin/tenants');
          }}
          className="px-3 py-1 rounded-xl bg-[#0A0C10] text-white hover:bg-[#151A18] cursor-pointer"
        >
          Exit Inspection
        </button>
      </div>
    ) : isTrialing ? (
      <div className="glass-chrome rounded-2xl border-[#82CB15]/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-[#82CB15] shrink-0" />
          <span className="text-[#0A0C10] dark:text-[#F5F7F5]">
            <strong>Free Trial Active ({trialDaysLeft} days left)</strong> — Activate anytime with
            ₹4,999 one-time setup + Month 1 (then ₹999/mo, Zero GST).
          </span>
        </div>
        <Link
          to="/owner/subscription"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] font-semibold px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
        >
          Activate Plan
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    ) : undefined;

  return (
    <DesktopShell
      brandTitle="Fixia GymOS"
      sectionLabel={
        realRole === 'manager'
          ? 'Club Manager'
          : realRole === 'receptionist'
            ? 'Front Desk'
            : 'Gym Owner'
      }
      navItems={filteredNavItems}
      mobilePrimaryItems={mobilePrimaryItems}
      headerTitle={gymName}
      headerBadge={planBadge}
      topBanner={topBanner}
      commandEntries={commandEntries}
      notifications={notifications}
      quickActions={quickActions}
      fabLabel="Owner Quick Actions"
    >
      <Outlet context={contextValue} />
    </DesktopShell>
  );
}
