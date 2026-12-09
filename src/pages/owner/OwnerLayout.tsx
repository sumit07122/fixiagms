import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CreditCard,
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
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DesktopShell, type DesktopNavItem, type ShellQuickAction } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/ToastProvider';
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
  RolePermissionMatrix,
  SaasPayment,
  StaffMemberRecord,
  StoreCategory,
  StoreImagePreset,
  StoreItem,
  StoreOrder,
  StoreOrderFulfillmentStatus,
  StoreOrderPaymentStatus,
  Tenant,
  TrainerInvite,
  WhatsAppTemplatesConfig,
} from '../../types/schema';
import {
  buildSampleSeedPlans,
  canAddActiveMember,
  hasProFeatureAccess,
  isTenantAccessBlocked,
  isTrialExpiredReadOnly,
  resolveRolePermissions,
} from '../../utils/tenant';
import {
  loadLocalErpSnapshot,
  patchLocalErpSnapshot,
} from '../../utils/erpLocalStore';
import { WorkspaceStatusBanners } from '../../components/banners/WorkspaceStatusBanners';
import {
  buildStarterStoreCategories,
  buildStarterStoreItems,
  inferImagePresetForCategory,
  slugifyCategoryName,
} from '../../utils/storeNutrition';
import type { ParsedCsvMemberRow } from '../../utils/csvImport';
import { clampGeofenceRadius, computeSessionDurationMinutes, DEFAULT_CHECKOUT_PROMPT_TEMPLATE } from '../../utils/geofenceAttendance';
import { shiftExpiryByFreezeDays } from '../../utils/gstReports';
import {
  addDaysToIsoDate,
  calculateRenewalExpiryDate,
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  generateInvoiceNumber,
  normalizeEmail,
} from '../../utils/gymOperations';
import {
  buildOwnerDemoSeedDocs,
  buildPhoneLookupKey,
  computePaymentTaxSnapshot,
} from '../../utils/ownerDeskHelpers';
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
  geofenceAttendance?: boolean;
  autoCheckInEnabled?: boolean;
  autoCheckOutEnabled?: boolean;
  autoCheckOutAfterMinutes?: number;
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
}

export interface UpdateStaffMemberInput {
  targetUid: string;
  role?: 'manager' | 'receptionist' | 'trainer';
  status?: 'active' | 'suspended';
  ptSplitPct?: number;
  branchId?: string | null;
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
  utrReference?: string | null;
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
  rejectionReason?: string | null;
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
  staffRoster: StaffMemberRecord[];
  rolePermissions: RolePermissionMatrix;
  loading: boolean;
  savePlan: (input: SavePlanInput) => Promise<void>;
  addMember: (input: AddMemberInput) => Promise<Member>;
  updateMember: (input: UpdateMemberInput) => Promise<void>;
  freezeMember: (memberId: string, days: number, reason: string) => Promise<void>;
  renewMember: (input: RenewMemberInput) => Promise<Member>;
  recordCheckIn: (member: Member, method: Extract<AttendanceMethod, 'Manual' | 'Geofence' | 'Biometric'>) => Promise<Attendance>;
  checkOutAttendance: (attendanceId: string) => Promise<void>;
  updateTenantSettings: (input: UpdateTenantSettingsInput) => Promise<void>;
  updateErpSettings: (patch: Partial<Tenant> & { geofenceAttendance?: boolean }) => Promise<void>;
  updateStaffMember: (input: UpdateStaffMemberInput) => Promise<void>;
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
  reviewMemberUpiPayment: (
    paymentId: string,
    decision: 'approve' | 'reject',
    rejectionReason?: string,
  ) => Promise<void>;
  saveStoreCategory: (input: SaveStoreCategoryInput) => Promise<void>;
  deleteStoreCategory: (categoryId: string) => Promise<void>;
  saveStoreItem: (input: SaveStoreItemInput) => Promise<void>;
  deleteStoreItem: (itemId: string) => Promise<void>;
  adjustStoreItemStock: (itemId: string, delta: number) => Promise<void>;
  loadStarterStoreCatalog: () => Promise<{ categoriesAdded: number; itemsAdded: number }>;
  updateStoreOrderStatus: (orderId: string, patch: UpdateStoreOrderInput) => Promise<void>;
  issueMemberClaimCode: (memberId: string) => Promise<{
    claimCode: string;
    expiresAt: string;
    expiryMinutes: number;
    maxAttempts: number;
    lockoutMinutes: number;
  }>;
  seedOwnerDemoData: () => Promise<void>;
}

const OWNER_CORE_NAV: DesktopNavItem[] = [
  { to: '/owner/dashboard', label: "Today's Desk", shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/owner/members', label: 'Members', icon: Users },
  { to: '/owner/attendance', label: 'Attendance', icon: CalendarCheck2 },
  { to: '/owner/payments', label: 'Payments', icon: CreditCard },
  { to: '/owner/plans', label: 'Plans', icon: Layers },
  { to: '/owner/leads', label: 'Leads & Trials', shortLabel: 'Leads', icon: UserPlus },
];

const OWNER_MORE_NAV: DesktopNavItem[] = [
  { to: '/owner/classes', label: 'Classes', icon: CalendarClock },
  { to: '/owner/store', label: 'Gym Store', icon: ShoppingBag },
  { to: '/owner/finance', label: 'Finance & POS', icon: IndianRupee },
  { to: '/owner/operations', label: 'Operations', icon: Wrench },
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
    {
      id: 'pay_pending_upi',
      tenantId,
      memberId: 'mem_neha',
      memberName: 'Neha Kapoor',
      planId: plans[0]?.id ?? 'monthly',
      planName: plans[0]?.name ?? 'Monthly Membership',
      amount: plans[0]?.price ?? 2499,
      currency,
      method: 'UPI',
      status: 'pending_verification',
      gateway: 'direct_upi',
      gatewayOrderId: 'MEMUPI_DEMO_1',
      gatewayPaymentId: '432198765432',
      createdAt: new Date(now.getTime() - 1200 * 1000).toISOString(),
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
    profile,
    tenant,
    tenantId,
    role,
    realRole,
    isDevPreviewSession,
    inspectTenantId,
    inspectSession,
    isInspectReadOnly,
    patchDevPreviewTenant,
  } = useAuth();
  const effectiveActorRole = role ?? realRole;
  const toast = useToast();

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
  const [staffRoster, setStaffRoster] = useState<StaffMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const assertWorkspaceWritable = useCallback(() => {
    if (isInspectReadOnly) {
      throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
    }
    if (isTrialExpiredReadOnly(tenant)) {
      throw new Error(
        '14-Day Free Trial ended. Workspace is in Read-Only Mode — upgrade your Fixia plan to resume edits.',
      );
    }
    if (isTenantAccessBlocked(tenant).blocked) {
      throw new Error('Workspace paused. Renew your Fixia GMS plan or contact support@fixia.in.');
    }
  }, [isInspectReadOnly, tenant]);

  const buildAuthHeaders = useCallback(
    (token: string): Record<string, string> => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
    }),
    [inspectSession?.sessionId],
  );

  const currency: CurrencyCode = tenant?.currency ?? 'INR';
  const canReadOwnerCollections =
    realRole === 'owner' ||
    realRole === 'super_admin' ||
    realRole === 'manager' ||
    realRole === 'receptionist' ||
    (Boolean(firebaseUser?.uid) && tenant?.ownerUid === firebaseUser?.uid);

  const rolePermissions = useMemo(() => resolveRolePermissions(tenant), [tenant]);

  const filterByRole = useCallback(
    (items: DesktopNavItem[]) => {
      if (effectiveActorRole === 'receptionist') {
        const rp = rolePermissions.receptionist;
        const hidden = new Set<string>(['/owner/finance', '/owner/settings', '/owner/subscription', '/owner/plans']);
        if (!rp.canApproveMemberUpi && !rp.canRecordCashPayments) hidden.add('/owner/payments');
        if (!rp.canCheckInMembers) hidden.add('/owner/attendance');
        if (!rp.canManageLeads) hidden.add('/owner/leads');
        if (!rp.canProcessPosSales) hidden.add('/owner/store');
        return items.filter((item) => !hidden.has(item.to));
      }
      if (effectiveActorRole === 'manager') {
        const mp = rolePermissions.manager;
        const hidden = new Set<string>(['/owner/subscription', '/owner/plans']);
        if (!mp.canViewFinancePnl) hidden.add('/owner/finance');
        if (!mp.canManageStore) hidden.add('/owner/store');
        if (!mp.canEditErpSettings && !mp.canManageStaff) hidden.add('/owner/settings');
        return items.filter((item) => !hidden.has(item.to));
      }
      return items;
    },
    [effectiveActorRole, rolePermissions],
  );

  const filteredCoreNavItems = useMemo(() => filterByRole(OWNER_CORE_NAV), [filterByRole]);
  const filteredMoreNavItems = useMemo(() => filterByRole(OWNER_MORE_NAV), [filterByRole]);
  const filteredNavItems = useMemo(
    () => [...filteredCoreNavItems, ...filteredMoreNavItems],
    [filteredCoreNavItems, filteredMoreNavItems],
  );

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

    const canReadPaymentsAndInvites =
      realRole === 'owner' || realRole === 'super_admin' || realRole === 'manager';
    const unsubPayments = canReadPaymentsAndInvites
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

    const unsubInvites =
      realRole === 'owner' || realRole === 'super_admin'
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
      (realRole === 'owner' || realRole === 'super_admin') && !inspectTenantId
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
      assertWorkspaceWritable();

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
      assertWorkspaceWritable();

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

      if (!firebaseUser) {
        throw new Error('Authentication required to enroll members.');
      }

      const memberRef = doc(collection(db, 'tenants', tenantId, 'members'));
      const payRef = doc(collection(db, 'tenants', tenantId, 'payments'));
      const tax = computePaymentTaxSnapshot(input.plan.price, tenant);
      const verifierName = profile?.name || firebaseUser.displayName || 'Gym Staff';

      const batch = writeBatch(db);
      batch.set(memberRef, {
        tenantId,
        uid: null,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || null,
        planId: input.plan.id,
        planName: input.plan.name.slice(0, 100),
        status,
        startDate,
        expiryDate,
        lastReminderSentAt: null,
        createdAt: serverTimestamp(),
      });

      batch.set(payRef, {
        tenantId,
        memberId: memberRef.id,
        memberName: cleanName,
        planId: input.plan.id,
        planName: input.plan.name.slice(0, 100),
        amount: input.plan.price,
        currency,
        method: input.paymentMethod,
        status: 'paid',
        paidAt: nowIso,
        invoiceNo,
        ...tax,
        verifiedBy: firebaseUser.uid,
        verifiedByEmail: firebaseUser.email ?? null,
        verifiedByName: verifierName.slice(0, 120),
        verifiedAt: nowIso,
        verifiedAmount: input.plan.price,
        createdAt: serverTimestamp(),
      });

      const phoneLookupKey = buildPhoneLookupKey(cleanPhone);
      if (phoneLookupKey) {
        batch.set(doc(db, 'tenants', tenantId, 'memberLookups', phoneLookupKey), {
          tenantId,
          memberId: memberRef.id,
          createdAt: serverTimestamp(),
        });
      }

      if (input.sourceLeadId) {
        batch.update(doc(db, 'tenants', tenantId, 'leads', input.sourceLeadId), {
          status: 'Converted',
          convertedMemberId: memberRef.id,
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}/members`);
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
    [tenantId, tenant, members, currency, isDevPreviewSession, firebaseUser, profile?.name, assertWorkspaceWritable],
  );

  const updateMember = useCallback(
    async (input: UpdateMemberInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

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

      const memberPath = `tenants/${tenantId}/members/${input.memberId}`;
      const memberRef = doc(db, 'tenants', tenantId, 'members', input.memberId);
      const prevMember = members.find((m) => m.id === input.memberId);
      const prevPhoneKey = buildPhoneLookupKey(prevMember?.phone ?? undefined);
      const nextPhoneKey = buildPhoneLookupKey(cleanPhone ?? undefined);
      try {
        const batch = writeBatch(db);
        batch.update(memberRef, {
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          planId: input.planId,
          planName: input.planName.slice(0, 100),
          startDate: input.startDate,
          expiryDate: input.expiryDate,
          status: nextStatus,
          ...(input.address !== undefined ? { address: input.address?.slice(0, 240) || null } : {}),
          ...(input.emergencyContact !== undefined
            ? { emergencyContact: input.emergencyContact?.slice(0, 120) || null }
            : {}),
        });
        if (prevPhoneKey && prevPhoneKey !== nextPhoneKey) {
          batch.delete(doc(db, 'tenants', tenantId, 'memberLookups', prevPhoneKey));
        }
        if (nextPhoneKey && nextPhoneKey !== prevPhoneKey) {
          batch.set(doc(db, 'tenants', tenantId, 'memberLookups', nextPhoneKey), {
            tenantId,
            memberId: input.memberId,
            phoneLookupKey: nextPhoneKey,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, memberPath);
      }
    },
    [tenantId, members, isDevPreviewSession, assertWorkspaceWritable],
  );

  const freezeMember = useCallback(
    async (memberId: string, days: number, reason: string) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
      const target = members.find((m) => m.id === memberId);
      if (!target) throw new Error('Member not found.');

      const safeDays = Math.max(1, Math.min(90, Math.round(days)));
      const todayIso = formatLocalDateIso();
      const nextExpiry = shiftExpiryByFreezeDays(target.expiryDate, safeDays);
      const freezeUntil = addDaysToIsoDate(todayIso, safeDays);
      const cleanReason = reason.trim().slice(0, 300) || 'Member vacation freeze';

      if (isDevPreviewSession) {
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
        memberName: target.name.slice(0, 120),
        days: safeDays,
        reason: cleanReason,
        startDate: todayIso,
        endDate: freezeUntil,
        previousExpiryDate: target.expiryDate,
        nextExpiryDate: nextExpiry,
        status: 'approved',
        requestedByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenantId}/members/${memberId}`);
      }
    },
    [tenantId, members, firebaseUser, isDevPreviewSession, assertWorkspaceWritable],
  );

  const renewMember = useCallback(
    async (input: RenewMemberInput): Promise<Member> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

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

      if (!firebaseUser) {
        throw new Error('Authentication required to renew memberships.');
      }

      const tax = computePaymentTaxSnapshot(input.plan.price, tenant);
      const verifierName = profile?.name || firebaseUser.displayName || 'Gym Staff';
      const batch = writeBatch(db);
      batch.update(doc(db, 'tenants', tenantId, 'members', input.member.id), {
        planId: input.plan.id,
        planName: input.plan.name.slice(0, 100),
        expiryDate: nextExpiryDate,
        status: nextStatus,
      });
      const payRef = doc(collection(db, 'tenants', tenantId, 'payments'));
      batch.set(payRef, {
        tenantId,
        memberId: input.member.id,
        memberName: input.member.name.slice(0, 120),
        planId: input.plan.id,
        planName: input.plan.name.slice(0, 100),
        amount: input.plan.price,
        currency,
        method: input.paymentMethod,
        status: 'paid',
        paidAt: nowIso,
        invoiceNo,
        ...tax,
        verifiedBy: firebaseUser.uid,
        verifiedByEmail: firebaseUser.email ?? null,
        verifiedByName: verifierName.slice(0, 120),
        verifiedAt: nowIso,
        verifiedAmount: input.plan.price,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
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
    [tenantId, tenant, currency, isDevPreviewSession, firebaseUser, profile?.name, assertWorkspaceWritable],
  );

  const recordCheckIn = useCallback(
    async (
      member: Member,
      method: Extract<AttendanceMethod, 'Manual' | 'Geofence' | 'Biometric'>,
    ): Promise<Attendance> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
      const nowIso = new Date().toISOString();
      const todayIso = formatLocalDateIso();
      const safeMethod = method === 'Biometric' ? 'Biometric' : 'Manual';

      if (isDevPreviewSession) {
        const entry: Attendance = {
          id: `att_${Date.now().toString(36)}`,
          tenantId,
          memberId: member.id,
          memberName: member.name,
          method: safeMethod,
          status: 'checked_in',
          dateIso: todayIso,
          checkInTime: nowIso,
          checkedInAt: nowIso,
          createdAt: nowIso,
        };
        setAttendance((prev) => [entry, ...prev]);
        return entry;
      }

      if (!firebaseUser) {
        throw new Error('Staff session required to record check-in.');
      }

      const token = await firebaseUser.getIdToken();
      let serverAttempted = false;
      try {
        const res = await fetch('/api/attendance/checkin', {
          method: 'POST',
          headers: buildAuthHeaders(token),
          body: JSON.stringify({
            tenantId,
            memberId: member.id,
            method: safeMethod,
          }),
        });
        serverAttempted = true;
        if (res.ok) {
          const payload = (await res.json().catch(() => ({}))) as {
            attendanceId?: string;
            dateIso?: string;
          };
          return {
            id: payload.attendanceId || `att_${Date.now().toString(36)}`,
            tenantId,
            memberId: member.id,
            memberName: member.name,
            method: safeMethod,
            status: 'checked_in',
            dateIso: payload.dateIso || todayIso,
            checkInTime: nowIso,
            checkedInAt: nowIso,
            createdAt: nowIso,
          };
        }
        if (res.status < 500 && res.status !== 404) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || 'Could not record check-in.');
        }
      } catch (err) {
        if (serverAttempted || (err instanceof Error && !(err instanceof TypeError))) {
          throw err;
        }
      }

      const attRef = doc(collection(db, 'tenants', tenantId, 'attendance'));
      try {
        await setDoc(attRef, {
          tenantId,
          memberId: member.id,
          memberName: member.name.slice(0, 120),
          method: safeMethod,
          status: 'checked_in',
          dateIso: todayIso,
          checkInTime: nowIso,
          checkedInAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}/attendance`);
      }

      return {
        id: attRef.id,
        tenantId,
        memberId: member.id,
        memberName: member.name,
        method: safeMethod,
        status: 'checked_in',
        dateIso: todayIso,
        checkInTime: nowIso,
        checkedInAt: nowIso,
        createdAt: nowIso,
      };
    },
    [tenantId, isDevPreviewSession, firebaseUser, assertWorkspaceWritable],
  );

  const checkOutAttendance = useCallback(
    async (attendanceId: string) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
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

      if (!firebaseUser) {
        throw new Error('Staff session required to record check-out.');
      }

      const attPath = `tenants/${tenantId}/attendance/${attendanceId}`;
      try {
        await updateDoc(doc(db, 'tenants', tenantId, 'attendance', attendanceId), {
          status: 'checked_out',
          checkOutTime: nowIso,
          checkedOutAt: serverTimestamp(),
          durationMinutes,
          checkOutConfirmationStatus: 'confirmed',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, attPath);
      }
    },
    [tenantId, attendance, isDevPreviewSession, firebaseUser, assertWorkspaceWritable],
  );

  const updateTenantSettings = useCallback(
    async (input: UpdateTenantSettingsInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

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
        ...(input.autoCheckInEnabled !== undefined
          ? { autoCheckInEnabled: Boolean(input.autoCheckInEnabled) }
          : {}),
        ...(input.autoCheckOutEnabled !== undefined
          ? { autoCheckOutEnabled: Boolean(input.autoCheckOutEnabled) }
          : {}),
        ...(input.autoCheckOutAfterMinutes !== undefined
          ? {
              autoCheckOutAfterMinutes: Math.max(
                15,
                Math.min(720, Math.round(input.autoCheckOutAfterMinutes)),
              ),
            }
          : {}),
        ...(input.autoReminderEnabled !== undefined
          ? { autoReminderEnabled: Boolean(input.autoReminderEnabled) }
          : {}),
        ...(input.autoReminderDaysBefore !== undefined
          ? { autoReminderDaysBefore: input.autoReminderDaysBefore }
          : {}),
        ...(input.autoSendWelcomeOnEnroll !== undefined
          ? { autoSendWelcomeOnEnroll: Boolean(input.autoSendWelcomeOnEnroll) }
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
        ...(input.qrMode !== undefined ? { qrMode: input.qrMode } : {}),
        ...(input.qrGraceDays !== undefined ? { qrGraceDays: input.qrGraceDays } : {}),
        ...(input.requireWaiverOnCheckIn !== undefined
          ? { requireWaiverOnCheckIn: input.requireWaiverOnCheckIn }
          : {}),
        ...(input.blockOverdueInstallmentCheckIn !== undefined
          ? { blockOverdueInstallmentCheckIn: input.blockOverdueInstallmentCheckIn }
          : {}),
        ...(input.taxSplitMode !== undefined ? { taxSplitMode: input.taxSplitMode } : {}),
        ...(input.invoicePrefix !== undefined ? { invoicePrefix: input.invoicePrefix } : {}),
        ...(input.invoiceNextSeq !== undefined ? { invoiceNextSeq: input.invoiceNextSeq } : {}),
        ...(input.receiptPrintFormat !== undefined
          ? { receiptPrintFormat: input.receiptPrintFormat }
          : {}),
        ...(input.installmentGraceDays !== undefined
          ? { installmentGraceDays: input.installmentGraceDays }
          : {}),
        ...(input.inactiveAtRiskDays !== undefined
          ? { inactiveAtRiskDays: input.inactiveAtRiskDays }
          : {}),
        ...(input.maxAnnualFreezes !== undefined
          ? { maxAnnualFreezes: input.maxAnnualFreezes }
          : {}),
        ...(input.waitlistAutoPromote !== undefined
          ? { waitlistAutoPromote: input.waitlistAutoPromote }
          : {}),
        ...(input.referralBonusDays !== undefined
          ? { referralBonusDays: input.referralBonusDays }
          : {}),
        ...(input.lowStockThreshold !== undefined
          ? { lowStockThreshold: input.lowStockThreshold }
          : {}),
        ...(input.walletEnabled !== undefined ? { walletEnabled: input.walletEnabled } : {}),
        ...(input.maxWalletBalanceInr !== undefined
          ? { maxWalletBalanceInr: input.maxWalletBalanceInr }
          : {}),
        ...(input.whatsappLanguage !== undefined
          ? { whatsappLanguage: input.whatsappLanguage }
          : {}),
        ...(input.whatsappTemplates !== undefined
          ? { whatsappTemplates: input.whatsappTemplates }
          : {}),
        ...(input.biometricSecretToken !== undefined
          ? { biometricSecretToken: input.biometricSecretToken }
          : {}),
        ...(input.rolePermissions !== undefined
          ? { rolePermissions: input.rolePermissions }
          : {}),
        ...(input.geofenceAttendance !== undefined
          ? {
              featureFlags: {
                ...(tenant?.featureFlags ?? {}),
                geofenceAttendance: Boolean(input.geofenceAttendance),
              },
            }
          : {}),
      };

      if (isDevPreviewSession) {
        patchDevPreviewTenant({
          ...(payload as Partial<Tenant>),
          ...(input.geofenceAttendance !== undefined
            ? {
                featureFlags: {
                  ...(tenant?.featureFlags ?? {}),
                  geofenceAttendance: Boolean(input.geofenceAttendance),
                },
              }
            : {}),
        });
        return;
      }

      const tenantPath = `tenants/${tenantId}`;
      try {
        await updateDoc(doc(db, 'tenants', tenantId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, tenantPath);
      }
    },
    [tenantId, tenant, isDevPreviewSession, patchDevPreviewTenant, assertWorkspaceWritable],
  );

  useEffect(() => {
    if (!tenantId) {
      setStaffRoster([]);
      return;
    }
    if (isDevPreviewSession) {
      setStaffRoster(loadLocalErpSnapshot(tenantId).staffRoster);
      return;
    }
    if (!firebaseUser || !['owner', 'manager', 'super_admin'].includes(realRole ?? '')) {
      setStaffRoster([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/owner/staff/roster', {
          headers: buildAuthHeaders(token),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { staff?: StaffMemberRecord[] };
        if (!cancelled && Array.isArray(data.staff)) {
          setStaffRoster(data.staff);
        }
      } catch {
        // Keep current roster cleanly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantId, isDevPreviewSession, firebaseUser, realRole, buildAuthHeaders]);

  const updateErpSettings = useCallback(
    async (patch: Partial<Tenant> & { geofenceAttendance?: boolean }) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

      if (isDevPreviewSession) {
        const { geofenceAttendance, ...rest } = patch;
        patchDevPreviewTenant({
          ...rest,
          ...(geofenceAttendance !== undefined
            ? {
                featureFlags: {
                  ...(tenant?.featureFlags ?? {}),
                  geofenceAttendance,
                },
              }
            : {}),
        });
        return;
      }

      if (!firebaseUser) throw new Error('Sign in required to save ERP settings.');
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/owner/settings/erp', {
        method: 'POST',
        headers: buildAuthHeaders(token),
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not update ERP settings.');
      }
    },
    [
      tenantId,
      tenant,
      isDevPreviewSession,
      firebaseUser,
      patchDevPreviewTenant,
      buildAuthHeaders,
      assertWorkspaceWritable,
    ],
  );

  const updateStaffMember = useCallback(
    async (input: UpdateStaffMemberInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

      if (isDevPreviewSession) {
        const nextSnap = patchLocalErpSnapshot(tenantId, (cur) => ({
          ...cur,
          staffRoster: cur.staffRoster.map((member) =>
            member.uid === input.targetUid
              ? {
                  ...member,
                  ...(input.role !== undefined ? { role: input.role } : {}),
                  ...(input.status !== undefined ? { status: input.status } : {}),
                  ...(input.ptSplitPct !== undefined ? { ptSplitPct: input.ptSplitPct } : {}),
                  ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
                }
              : member,
          ),
        }));
        setStaffRoster(nextSnap.staffRoster);
        return;
      }

      if (!firebaseUser) throw new Error('Sign in required to manage staff roles.');
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/owner/staff/manage', {
        method: 'POST',
        headers: buildAuthHeaders(token),
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not update staff member.');
      }
      setStaffRoster((prev) =>
        prev.map((member) =>
          member.uid === input.targetUid
            ? {
                ...member,
                ...(input.role !== undefined ? { role: input.role } : {}),
                ...(input.status !== undefined ? { status: input.status } : {}),
                ...(input.ptSplitPct !== undefined ? { ptSplitPct: input.ptSplitPct } : {}),
                ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
              }
            : member,
        ),
      );
    },
    [tenantId, isDevPreviewSession, firebaseUser, buildAuthHeaders, assertWorkspaceWritable],
  );

  const recordManualPayment = useCallback(
    async (input: RecordManualPaymentInput): Promise<Payment> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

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

      const cleanUtr = input.utrReference?.trim() || null;
      if (cleanUtr && !/^\d{12}$/.test(cleanUtr)) {
        throw new Error('Optional UTR reference must be an exact 12-digit number.');
      }

      if (isDevPreviewSession) {
        if (cleanUtr) {
          const duplicate = payments.some(
            (p) => p.gatewayPaymentId === cleanUtr && p.status !== 'rejected',
          );
          if (duplicate) {
            throw new Error(`UTR ${cleanUtr} is already logged for another transaction.`);
          }
        }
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
          gateway: cleanUtr ? 'direct_upi' : undefined,
          gatewayPaymentId: cleanUtr,
          paidAt: nowIso,
          invoiceNo,
          verifiedBy: 'dev-preview-user',
          verifiedByEmail: 'owner@ironforge.in',
          verifiedByName: 'Gym Owner',
          verifiedAt: nowIso,
          verifiedAmount: cleanAmount,
          createdAt: nowIso,
        };
        setPayments((prev) => [entry, ...prev]);
        return entry;
      }

      if (!firebaseUser) {
        throw new Error('Authentication required to record manual payments.');
      }

      if (cleanUtr) {
        const duplicate = payments.some(
          (p) => p.gatewayPaymentId === cleanUtr && p.status !== 'rejected',
        );
        if (duplicate) {
          throw new Error(`UTR ${cleanUtr} is already logged for another transaction.`);
        }
      }

      const tax = computePaymentTaxSnapshot(cleanAmount, tenant);
      const verifierName = profile?.name || firebaseUser.displayName || 'Gym Staff';
      const payRef = doc(collection(db, 'tenants', tenantId, 'payments'));
      const payDoc = {
        tenantId,
        memberId: safeMemberId,
        memberName: cleanMemberName,
        planId: input.planId || null,
        planName: cleanPlanName,
        amount: cleanAmount,
        currency,
        method: input.method,
        status: 'paid' as const,
        gateway: cleanUtr ? 'direct_upi' : null,
        gatewayPaymentId: cleanUtr,
        paidAt: nowIso,
        invoiceNo,
        ...tax,
        verifiedBy: firebaseUser.uid,
        verifiedByEmail: firebaseUser.email ?? null,
        verifiedByName: verifierName.slice(0, 120),
        verifiedAt: nowIso,
        verifiedAmount: cleanAmount,
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(payRef, payDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}/payments`);
      }

      return {
        id: payRef.id,
        ...payDoc,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant, currency, isDevPreviewSession, firebaseUser, profile?.name, payments, assertWorkspaceWritable],
  );

  const markReminderSent = useCallback(
    async (memberId: string) => {
      if (
        !tenantId ||
        isInspectReadOnly ||
        isTrialExpiredReadOnly(tenant) ||
        isTenantAccessBlocked(tenant).blocked
      ) {
        return;
      }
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
    [tenantId, tenant, isInspectReadOnly, isDevPreviewSession],
  );

  const addLead = useCallback(
    async (input: AddLeadInput): Promise<Lead> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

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
      assertWorkspaceWritable();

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
    [tenantId, assertWorkspaceWritable, isDevPreviewSession],
  );

  const saveClass = useCallback(
    async (input: SaveClassInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();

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
      assertWorkspaceWritable();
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
    [tenantId, assertWorkspaceWritable, isDevPreviewSession],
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
      assertWorkspaceWritable();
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
      assertWorkspaceWritable();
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
    [tenantId, trainerInvites, assertWorkspaceWritable, isDevPreviewSession],
  );

  const addBranch = useCallback(
    async (input: SaveBranchInput): Promise<Branch> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'multiBranch')) {
        throw new Error('Multi-branch management requires Fixia GymOS Pro.');
      }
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

      if (!firebaseUser) {
        throw new Error('Authentication required to add branches.');
      }
      const branchRef = doc(collection(db, 'tenants', tenantId, 'branches'));
      const branchPayload = {
        tenantId,
        name: cleanName,
        city: cleanCity,
        address: input.address?.trim().slice(0, 240) || null,
        phone: input.phone?.trim().slice(0, 30) || null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        geofenceRadiusMeters: clampGeofenceRadius(input.geofenceRadiusMeters),
        isDefault: branches.length === 0,
        isActive: true,
        createdAt: serverTimestamp(),
      };
      try {
        await setDoc(branchRef, branchPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}/branches`);
      }
      return {
        id: branchRef.id,
        ...branchPayload,
        createdAt: nowIso,
      };
    },
    [tenantId, tenant, branches.length, assertWorkspaceWritable, isDevPreviewSession, firebaseUser],
  );

  const deleteBranch = useCallback(
    async (branchId: string) => {
      if (!tenantId) return;
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'multiBranch')) {
        throw new Error('Multi-branch management requires Fixia GymOS Pro.');
      }
      if (isDevPreviewSession) {
        setBranches((prev) => prev.filter((b) => b.id !== branchId));
        return;
      }
      if (!firebaseUser) {
        throw new Error('Authentication required to remove branches.');
      }
      try {
        await deleteDoc(doc(db, 'tenants', tenantId, 'branches', branchId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tenants/${tenantId}/branches/${branchId}`);
      }
    },
    [tenantId, tenant, assertWorkspaceWritable, isDevPreviewSession, firebaseUser],
  );

  const importMembersCsv = useCallback(
    async (rows: ParsedCsvMemberRow[]): Promise<{ importedCount: number }> => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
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

      if (!firebaseUser) {
        throw new Error('Authentication required to import members.');
      }
      let totalImported = 0;
      const CHUNK_SIZE = 150;
      for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const row of chunk) {
          const memberRef = doc(collection(db, 'tenants', tenantId, 'members'));
          const cleanPhone = row.phone ? row.phone.slice(0, 30) : null;
          batch.set(memberRef, {
            tenantId,
            uid: null,
            name: row.name.slice(0, 120),
            email: normalizeEmail(row.email).slice(0, 254),
            phone: cleanPhone,
            planId: row.matchedPlanId || null,
            planName: row.planName.slice(0, 100),
            status: computeMemberValidity(row.expiryDate).category,
            startDate: row.startDate,
            expiryDate: row.expiryDate,
            lastReminderSentAt: null,
            createdAt: serverTimestamp(),
          });
          const phoneKey = buildPhoneLookupKey(cleanPhone);
          if (phoneKey) {
            batch.set(doc(db, 'tenants', tenantId, 'memberLookups', phoneKey), {
              tenantId,
              memberId: memberRef.id,
              createdAt: serverTimestamp(),
            });
          }
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}/members`);
        }
        totalImported += chunk.length;
      }
      return { importedCount: totalImported };
    },
    [tenantId, tenant, members, assertWorkspaceWritable, isDevPreviewSession, firebaseUser],
  );

  const reviewMemberUpiPayment = useCallback(
    async (paymentId: string, decision: 'approve' | 'reject', rejectionReason?: string) => {
      assertWorkspaceWritable();
      const cleanReason = rejectionReason?.trim().slice(0, 300) || null;
      const nowIso = new Date().toISOString();
      const target = payments.find((p) => p.id === paymentId);
      if (!target) {
        throw new Error('Payment record not found.');
      }
      if (decision === 'approve' && target.status === 'paid') return;
      if (decision === 'reject' && target.status === 'rejected') return;

      if (isDevPreviewSession) {
        setPayments((prev) =>
          prev.map((p) =>
            p.id === paymentId
              ? {
                  ...p,
                  status: decision === 'approve' ? 'paid' : 'rejected',
                  paidAt: decision === 'approve' ? nowIso : p.paidAt,
                  verifiedBy: 'dev-preview-user',
                  verifiedByEmail: 'owner@ironforge.in',
                  verifiedByName: 'Gym Owner',
                  verifiedAt: nowIso,
                  verifiedAmount: Number(p.amount) || 0,
                  rejectionReason:
                    decision === 'reject'
                      ? cleanReason || 'Rejected by gym owner after bank verification.'
                      : null,
                }
              : p,
          ),
        );
        if (decision === 'approve' && target.memberId) {
          const matchedPlan = target.planId ? plans.find((pl) => pl.id === target.planId) : null;
          const durationDays = matchedPlan?.durationDays ?? 30;
          setMembers((prev) =>
            prev.map((m) => {
              if (m.id !== target.memberId && m.uid !== target.memberId) return m;
              const nextExpiry = calculateRenewalExpiryDate(m.expiryDate, durationDays);
              const nextStatus = computeMemberValidity(nextExpiry).category;
              return {
                ...m,
                planId: matchedPlan?.id ?? target.planId ?? m.planId ?? null,
                planName: matchedPlan?.name ?? target.planName ?? m.planName ?? null,
                expiryDate: nextExpiry,
                status: nextStatus,
              };
            }),
          );
        }
        return;
      }

      if (!firebaseUser || !tenantId) {
        throw new Error('Authentication required to review member UPI payments.');
      }

      const verifierName = profile?.name || firebaseUser.displayName || 'Gym Owner';
      const batch = writeBatch(db);
      batch.update(doc(db, 'tenants', tenantId, 'payments', paymentId), {
        status: decision === 'approve' ? 'paid' : 'rejected',
        paidAt: decision === 'approve' ? nowIso : target.paidAt ?? null,
        verifiedBy: firebaseUser.uid,
        verifiedByEmail: firebaseUser.email ?? null,
        verifiedByName: verifierName.slice(0, 120),
        verifiedAt: nowIso,
        verifiedAmount: Number(target.amount) || 0,
        rejectionReason:
          decision === 'reject'
            ? cleanReason || 'Rejected by gym owner after bank verification.'
            : null,
      });

      if (decision === 'approve' && target.memberId) {
        const matchedMember = members.find(
          (m) => m.id === target.memberId || m.uid === target.memberId,
        );
        if (matchedMember) {
          const matchedPlan = target.planId ? plans.find((pl) => pl.id === target.planId) : null;
          const durationDays = matchedPlan?.durationDays ?? 30;
          const nextExpiry = calculateRenewalExpiryDate(matchedMember.expiryDate, durationDays);
          const nextStatus = computeMemberValidity(nextExpiry).category;
          batch.update(doc(db, 'tenants', tenantId, 'members', matchedMember.id), {
            planId: matchedPlan?.id ?? target.planId ?? matchedMember.planId ?? null,
            planName: (matchedPlan?.name ?? target.planName ?? matchedMember.planName ?? 'Membership').slice(0, 100),
            expiryDate: nextExpiry,
            status: nextStatus,
          });
        }
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenantId}/payments/${paymentId}`);
      }
    },
    [firebaseUser, profile?.name, tenantId, payments, members, plans, assertWorkspaceWritable, isDevPreviewSession],
  );

  const saveStoreCategory = useCallback(
    async (input: SaveStoreCategoryInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('POS Gym Store requires Fixia GymOS Pro.');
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
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('POS Gym Store requires Fixia GymOS Pro.');
      }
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
    [tenantId, tenant, storeItems, assertWorkspaceWritable, isDevPreviewSession],
  );

  const saveStoreItem = useCallback(
    async (input: SaveStoreItemInput) => {
      if (!tenantId) throw new Error('Active gym workspace is missing.');
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('POS Gym Store requires Fixia GymOS Pro.');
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
      assertWorkspaceWritable();
      if (isDevPreviewSession) {
        setStoreItems((prev) => prev.filter((it) => it.id !== itemId));
        return;
      }
      await deleteDoc(doc(db, 'tenants', tenantId, 'storeItems', itemId));
    },
    [tenantId, assertWorkspaceWritable, isDevPreviewSession],
  );

  const adjustStoreItemStock = useCallback(
    async (itemId: string, delta: number) => {
      if (!tenantId) return;
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('POS Gym Store requires Fixia GymOS Pro.');
      }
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
    [tenantId, tenant, storeItems, assertWorkspaceWritable, isDevPreviewSession],
  );

  const loadStarterStoreCatalog = useCallback(async () => {
    if (!tenantId) throw new Error('Active gym workspace is missing.');
    assertWorkspaceWritable();
    if (!hasProFeatureAccess(tenant, 'posStore')) {
      throw new Error('POS Gym Store requires Fixia GymOS Pro.');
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
      assertWorkspaceWritable();
      if (!hasProFeatureAccess(tenant, 'posStore')) {
        throw new Error('POS Gym Store requires Fixia GymOS Pro.');
      }
      const currentOrder = storeOrders.find((o) => o.id === orderId);
      if (!currentOrder) throw new Error('Order not found.');
      const nowIso = new Date().toISOString();
      const shouldDeduct =
        Boolean(patch.deductStock) && currentOrder.paymentStatus !== 'paid';

      if (isDevPreviewSession) {
        const isVerificationAction =
          patch.paymentStatus === 'paid' || patch.paymentStatus === 'rejected';
        setStoreOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  paymentStatus: patch.paymentStatus ?? o.paymentStatus,
                  fulfillmentStatus: patch.fulfillmentStatus ?? o.fulfillmentStatus,
                  notes: patch.notes !== undefined ? patch.notes : o.notes,
                  ...(isVerificationAction
                    ? {
                        verifiedBy: 'dev-preview-user',
                        verifiedByEmail: 'owner@ironforge.in',
                        verifiedByName: 'Gym Owner',
                        verifiedAt: nowIso,
                        verifiedAmount: Number(o.subtotalInr) || 0,
                        rejectionReason:
                          patch.paymentStatus === 'rejected'
                            ? patch.rejectionReason?.trim() ||
                              'Rejected by gym owner after bank verification.'
                            : null,
                      }
                    : {}),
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

      if (!firebaseUser) {
        throw new Error('Authentication required to update store orders.');
      }

      const isVerificationAction =
        patch.paymentStatus === 'paid' || patch.paymentStatus === 'rejected';
      const verifierName = profile?.name || firebaseUser.displayName || 'Gym Owner';

      const batch = writeBatch(db);
      batch.update(doc(db, 'tenants', tenantId, 'storeOrders', orderId), {
        paymentStatus: patch.paymentStatus ?? currentOrder.paymentStatus,
        fulfillmentStatus: patch.fulfillmentStatus ?? currentOrder.fulfillmentStatus,
        ...(patch.notes !== undefined ? { notes: patch.notes?.slice(0, 300) || null } : {}),
        ...(isVerificationAction
          ? {
              verifiedBy: firebaseUser.uid,
              verifiedByEmail: firebaseUser.email ?? null,
              verifiedByName: verifierName.slice(0, 120),
              verifiedAt: nowIso,
              verifiedAmount: Number(currentOrder.subtotalInr) || 0,
              rejectionReason:
                patch.paymentStatus === 'rejected'
                  ? patch.rejectionReason?.trim().slice(0, 300) ||
                    'Rejected by gym owner after bank verification.'
                  : null,
            }
          : {}),
        updatedAt: serverTimestamp(),
      });

      if (shouldDeduct) {
        for (const line of currentOrder.items) {
          const item = storeItems.find((it) => it.id === line.itemId);
          if (item) {
            batch.update(doc(db, 'tenants', tenantId, 'storeItems', item.id), {
              stockQty: increment(-line.qty),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenantId}/storeOrders/${orderId}`);
      }
    },
    [tenantId, tenant, storeOrders, storeItems, assertWorkspaceWritable, isDevPreviewSession, firebaseUser, profile?.name],
  );

  const issueMemberClaimCode = useCallback(
    async (memberId: string) => {
      assertWorkspaceWritable();
      if (isDevPreviewSession) {
        const previewCode = String(Math.floor(100000 + Math.random() * 900000));
        return {
          claimCode: previewCode,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          expiryMinutes: 10,
          maxAttempts: 5,
          lockoutMinutes: 60,
        };
      }
      if (!firebaseUser || !tenantId) {
        throw new Error('Authentication required to issue a member claim code.');
      }
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/owner/members/claim-code', {
        method: 'POST',
        headers: buildAuthHeaders(token),
        body: JSON.stringify({ tenantId, memberId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        claimCode?: string;
        expiresAt?: string;
        expiryMinutes?: number;
        maxAttempts?: number;
        lockoutMinutes?: number;
      };
      if (!res.ok || !data.claimCode || !data.expiresAt) {
        throw new Error(data.error || 'Could not issue 6-digit claim code.');
      }
      return {
        claimCode: data.claimCode,
        expiresAt: data.expiresAt,
        expiryMinutes: data.expiryMinutes ?? 10,
        maxAttempts: data.maxAttempts ?? 5,
        lockoutMinutes: data.lockoutMinutes ?? 60,
      };
    },
    [assertWorkspaceWritable, isDevPreviewSession, firebaseUser, tenantId, buildAuthHeaders],
  );

  const seedOwnerDemoData = useCallback(async () => {
    const activeTenantId = tenantId || 'demo';
    const seedPack = buildOwnerDemoSeedDocs(activeTenantId, currency);
    const nowIso = new Date().toISOString();

    if (isDevPreviewSession) {
      const seeds = buildDevPreviewSeeds(activeTenantId, currency);
      setPlans(seeds.plans);
      setMembers(seeds.members);
      setPayments(seeds.payments);
      setAttendance(seeds.attendance);
      setLeads(seeds.leads);
      toast.success(
        `Loaded demo data: ${seeds.members.length} members, ${seeds.plans.length} plans, ${seeds.payments.length} payments & live check-ins.`,
      );
      return;
    }

    if (!firebaseUser || !tenantId) {
      throw new Error('Sign in to your gym workspace to load demo data.');
    }
    assertWorkspaceWritable();

    const existingPlanIds = new Set(plans.map((p) => p.id));
    const existingMemberIds = new Set(members.map((m) => m.id));
    const existingPaymentIds = new Set(payments.map((p) => p.id));
    const existingAttendanceIds = new Set(attendance.map((a) => a.id));
    const existingLeadIds = new Set(leads.map((l) => l.id));

    const batch = writeBatch(db);
    let written = 0;

    for (const plan of seedPack.plans) {
      if (existingPlanIds.has(plan.id)) continue;
      const { id, ...rest } = plan;
      batch.set(doc(db, 'tenants', tenantId, 'plans', id), {
        ...rest,
        createdAt: serverTimestamp(),
      });
      written += 1;
    }

    for (const member of seedPack.members) {
      if (existingMemberIds.has(member.id)) continue;
      const { id, ...rest } = member;
      batch.set(doc(db, 'tenants', tenantId, 'members', id), {
        ...rest,
        createdAt: serverTimestamp(),
      });
      written += 1;
    }

    for (const payment of seedPack.payments) {
      if (existingPaymentIds.has(payment.id)) continue;
      const { id, ...rest } = payment;
      batch.set(doc(db, 'tenants', tenantId, 'payments', id), {
        ...rest,
        createdAt: serverTimestamp(),
      });
      written += 1;
    }

    for (const att of seedPack.attendance) {
      if (existingAttendanceIds.has(att.id)) continue;
      const { id, ...rest } = att;
      batch.set(doc(db, 'tenants', tenantId, 'attendance', id), {
        ...rest,
        checkInTime: rest.checkInTime || nowIso,
        checkedInAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      written += 1;
    }

    for (const lead of seedPack.leads) {
      if (existingLeadIds.has(lead.id)) continue;
      const { id, ...rest } = lead;
      batch.set(doc(db, 'tenants', tenantId, 'leads', id), {
        ...rest,
        createdAt: serverTimestamp(),
      });
      written += 1;
    }

    if (written === 0) {
      toast.info('Demo starter pack is already loaded in your gym workspace.');
      return;
    }

    try {
      await batch.commit();
      toast.success(
        `Saved ${written} demo records to your gym database (plans, members, payments, check-in & lead).`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tenants/${tenantId}`);
    }
  }, [
    tenantId,
    currency,
    isDevPreviewSession,
    firebaseUser,
    assertWorkspaceWritable,
    plans,
    members,
    payments,
    attendance,
    leads,
    toast,
  ]);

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
      staffRoster,
      rolePermissions,
      loading,
      savePlan,
      addMember,
      updateMember,
      freezeMember,
      renewMember,
      recordCheckIn,
      checkOutAttendance,
      updateTenantSettings,
      updateErpSettings,
      updateStaffMember,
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
      issueMemberClaimCode,
      seedOwnerDemoData,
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
      staffRoster,
      rolePermissions,
      loading,
      savePlan,
      addMember,
      updateMember,
      freezeMember,
      renewMember,
      recordCheckIn,
      checkOutAttendance,
      updateTenantSettings,
      updateErpSettings,
      updateStaffMember,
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
      issueMemberClaimCode,
      seedOwnerDemoData,
    ],
  );

  const gymName = tenant?.name || 'Your Gym Workspace';
  const isTrialExpired = isTrialExpiredReadOnly(tenant);
  const isTrialing =
    tenant?.subscriptionStatus === 'trialing' || tenant?.onboardingFeePaid === false;
  const trialEndDate = extractTimestampDate(tenant?.trialEndsAt);
  const trialDaysLeft = trialEndDate
    ? Math.max(0, Math.ceil((trialEndDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    : 14;
  const planBadge = isTrialExpired
    ? 'Trial Expired · Read-Only'
    : isTrialing
      ? `${trialDaysLeft}d Free Trial`
      : tenant?.saasPlan === 'starter'
        ? 'Fixia Starter'
        : 'Fixia Pro';

  const mobilePrimaryItems = useMemo<DesktopNavItem[]>(() => {
    const preferredOrder =
      effectiveActorRole === 'receptionist'
        ? ['/owner/dashboard', '/owner/members', '/owner/attendance', '/owner/store']
        : ['/owner/dashboard', '/owner/members', '/owner/attendance', '/owner/payments'];
    const picked = preferredOrder
      .map((path) => filteredNavItems.find((item) => item.to === path))
      .filter((item): item is DesktopNavItem => Boolean(item))
      .map((item) =>
        item.to === '/owner/dashboard' ? { ...item, shortLabel: 'Home' } : item,
      );
    return picked.length >= 4 ? picked : filteredNavItems.slice(0, 4);
  }, [filteredNavItems, effectiveActorRole]);

  const commandEntries = useMemo(() => {
    const base = buildOwnerCommandEntries({
      members,
      payments,
      plans,
      leads,
      classes,
      role: effectiveActorRole,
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
  }, [members, payments, plans, leads, classes, effectiveActorRole, storeItems.length, storeOrders]);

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
    const rp = rolePermissions.receptionist;
    const isReceptionist = effectiveActorRole === 'receptionist';
    const actions: ShellQuickAction[] = [];
    if (!isReceptionist || rp.canEnrollMembers) {
      actions.push({
        id: 'add-member',
        label: 'Add New Member',
        hint: 'Enroll member & log initial fee',
        icon: UserPlus,
        to: '/owner/members?action=add',
      });
    }
    if (!isReceptionist || rp.canCheckInMembers) {
      actions.push({
        id: 'record-checkin',
        label: 'Front-Desk Check-In',
        hint: 'Record arrival or check-out',
        icon: CalendarCheck2,
        to: '/owner/attendance',
      });
    }
    if (!isReceptionist || rp.canProcessPosSales) {
      actions.push({
        id: 'gym-store',
        label: 'Gym Store & Orders',
        hint: 'Manage supplements, stock & pickups',
        icon: ShoppingBag,
        to: '/owner/store',
      });
    }
    if (!isReceptionist || rp.canRecordCashPayments || rp.canApproveMemberUpi) {
      actions.push({
        id: 'collect-payment',
        label: 'Collect Payment',
        hint: 'Record UPI, cash, or card invoice',
        icon: CreditCard,
        to: '/owner/payments?action=add',
      });
    }
    actions.push({
      id: 'create-plan',
      label: 'Manage Plans',
      hint: 'Create or edit membership tiers',
      icon: Layers,
      to: '/owner/plans?action=add',
    });
    if (!isReceptionist || rp.canManageLeads) {
      actions.push({
        id: 'add-lead',
        label: 'Add Walk-In Lead',
        hint: 'Track trial & follow-up pipeline',
        icon: Users,
        to: '/owner/leads?action=add',
      });
    }
    return actions;
  }, [effectiveActorRole, rolePermissions]);

  const topBanner =
    isInspectReadOnly || isTrialExpired ? (
      <WorkspaceStatusBanners />
    ) : isTrialing ? (
      <div className="bg-[#82cb15]/10 border-b border-[#82cb15]/30 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15] shrink-0" />
          <span className="text-zinc-900 dark:text-zinc-100">
            <strong>Free Trial Active ({trialDaysLeft} days left)</strong> — Activate anytime with
            ₹4,999 one-time setup + Month 1 (then ₹999/mo, Zero GST).
          </span>
        </div>
        {effectiveActorRole === 'owner' && (
          <Link
            to="/owner/subscription"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
          >
            Activate Plan
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    ) : undefined;

  return (
    <DesktopShell
      brandTitle="Fixia GMS"
      portalTheme="owner"
      mobileNavMode="bottom_bar"
      sectionLabel={
        effectiveActorRole === 'manager'
          ? 'Daily Desk · Manager'
          : effectiveActorRole === 'receptionist'
            ? 'Front Desk'
            : 'Daily Desk'
      }
      navItems={filteredCoreNavItems}
      secondaryNavItems={filteredMoreNavItems}
      secondarySectionLabel="More Tools"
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
