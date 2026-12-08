import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Building2, LayoutDashboard, Plus, Settings, ShieldCheck, WalletCards } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DesktopShell, type DesktopNavItem } from '../../layouts/DesktopShell';
import { PREVIEW_INSPECT_AUDIT_STORAGE_KEY, useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  SAAS_FLAT_PRICING_INR,
  type AuditLogRecord,
  type CurrencyCode,
  type InquiryStatus,
  type OnboardingInquiry,
  type OwnerClaimInvite,
  type PlatformBillingConfig,
  type SaasPayment,
  type SaasPlan,
  type SubscriptionStatus,
  type Tenant,
  type TenantFeatureFlags,
  type TenantStatus,
} from '../../types/schema';
import { buildMemberPhoneLookupKey, normalizeEmail } from '../../utils/gymOperations';
import {
  buildSampleSeedPlans,
  calculateSubscriptionPeriodEnd,
  slugifyGymName,
} from '../../utils/tenant';
import { seedDemoWorkspaceInFirestore } from '../../utils/demoSeed';
import {
  buildSuperAdminNotifications,
  type CommandPaletteEntry,
} from '../../utils/dashboardAnalytics';

export interface ProvisionGymInput {
  gymName: string;
  city: string;
  ownerName: string;
  ownerEmail: string;
  phone?: string;
  currency?: CurrencyCode;
  saasPlan?: SaasPlan;
  trialDays?: number;
  markOnboardingPaid?: boolean;
  customMonthlyRateInr?: number | null;
  branchCountAllowed?: number;
  address?: string;
  formattedAddress?: string;
  placeId?: string;
  lat?: number | null;
  lng?: number | null;
  geofenceRadiusMeters?: number;
  inquiryId?: string;
  initialMembers?: Array<{
    name: string;
    email?: string;
    phone?: string;
    planName?: string;
    expiryDate?: string;
  }>;
}

export interface ProvisionGymResult {
  ok: boolean;
  tenantId: string;
  slug: string;
  claimCode: string;
  claimUrl: string;
}

export interface ExtendTenantInput {
  tenantId: string;
  action: 'extend_trial' | 'extend_active' | 'mark_offline_paid' | 'update_overrides';
  days?: number;
  saasPlan?: SaasPlan;
  subscriptionStatus?: SubscriptionStatus;
  onboardingFeePaid?: boolean;
  monthlyRateInr?: number;
  customMonthlyRateInr?: number | null;
  branchCountAllowed?: number;
  featureFlags?: TenantFeatureFlags;
}

export interface SuperAdminOutletContext {
  tenants: Tenant[];
  saasPayments: SaasPayment[];
  inquiries: OnboardingInquiry[];
  claimInvites: OwnerClaimInvite[];
  platformConfig: PlatformBillingConfig;
  loading: boolean;
  updatingId: string | null;
  seedingDemo: boolean;
  notice: string | null;
  toggleTenantStatus: (tenant: Tenant) => Promise<void>;
  changeSaasPlan: (tenant: Tenant, nextPlan: SaasPlan) => Promise<void>;
  reviewSaasUtr: (
    orderId: string,
    decision: 'approve' | 'reject',
    rejectionReason?: string,
  ) => Promise<void>;
  updateInquiryStatus: (inquiryId: string, status: InquiryStatus) => Promise<void>;
  savePlatformConfig: (patch: Partial<PlatformBillingConfig>) => Promise<void>;
  provisionGym: (input: ProvisionGymInput) => Promise<ProvisionGymResult>;
  extendTenantSubscription: (input: ExtendTenantInput) => Promise<void>;
  deleteTenant: (tenant: Tenant) => Promise<void>;
  fetchAuditLogs: (tenantId?: string) => Promise<AuditLogRecord[]>;
  inspectTenantAsOwner: (tenant: Tenant) => Promise<void>;
  seedDemoData: () => Promise<{ createdDocs: number }>;
}

const DEFAULT_PLATFORM_CONFIG: PlatformBillingConfig = {
  id: 'billing',
  merchantName: 'Fixia GMS',
  upiVpa: 'fixiagms@nyes',
  upiPayeeName: 'Fixia GMS',
  enableManualUpi: true,
  enableCashfree: false,
  onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
  monthlyFeeInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
  supportEmail: 'support@fixia.in',
  supportPhone: '+91 70179 36338',
  registeredAddress: 'Bengaluru, Karnataka, India',
  defaultTrialDays: 14,
  allowSelfServeGymSignup: true,
  maintenanceBanner: null,
  maxStaffPerGymDefault: 12,
  globalFeatureFlags: {
    aiCoach: true,
    erpFinance: true,
    posStore: true,
    multiBranch: true,
    geofenceAttendance: true,
    biometricBridge: false,
    publicMicrosite: true,
  },
};

const SUPER_ADMIN_NAV: DesktopNavItem[] = [
  { to: '/super-admin/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/super-admin/tenants', label: 'Gyms & Map', icon: Building2 },
  { to: '/super-admin/billing', label: 'Billing & Approvals', icon: WalletCards },
  { to: '/super-admin/audit-log', label: 'Audit Log', icon: ShieldCheck },
  { to: '/super-admin/settings', label: 'Platform Settings', icon: Settings },
];

const DEV_PREVIEW_TENANTS: Tenant[] = [
  {
    id: 'ironforge-bengaluru',
    name: 'IronForge Athletic Club',
    slug: 'ironforge-bengaluru',
    city: 'Bengaluru',
    currency: 'INR',
    saasPlan: 'all_in_one',
    status: 'active',
    subscriptionStatus: 'active',
    onboardingFeePaid: true,
    monthlyRateInr: 999,
    customMonthlyRateInr: 999,
    branchCountAllowed: 2,
    formattedAddress: '100 Feet Road, Indiranagar, Bengaluru 560038',
    lat: 12.9716,
    lng: 77.6412,
    geofenceRadiusMeters: 120,
    featureFlags: {
      geofenceAttendance: true,
      aiCoach: true,
      erpFinance: true,
      posStore: true,
      publicMicrosite: true,
      multiBranch: true,
    },
    currentPeriodEnd: new Date(Date.now() + 24 * 86400 * 1000).toISOString(),
    ownerUid: 'dev-preview-user',
    primaryColor: '#82cb15',
    createdAt: '2026-11-18T00:00:00.000Z',
  },
  {
    id: 'kinetic-mumbai',
    name: 'Kinetic Performance Studio',
    slug: 'kinetic-mumbai',
    city: 'Mumbai',
    currency: 'INR',
    saasPlan: 'all_in_one',
    status: 'active',
    subscriptionStatus: 'trialing',
    onboardingFeePaid: false,
    monthlyRateInr: 999,
    branchCountAllowed: 1,
    formattedAddress: 'Link Road, Bandra West, Mumbai 400050',
    lat: 19.0607,
    lng: 72.8362,
    geofenceRadiusMeters: 100,
    featureFlags: {
      geofenceAttendance: true,
      aiCoach: true,
      erpFinance: true,
      posStore: false,
      publicMicrosite: true,
      multiBranch: false,
    },
    trialEndsAt: new Date(Date.now() + 9 * 86400 * 1000).toISOString(),
    ownerUid: 'owner-2',
    primaryColor: '#82cb15',
    createdAt: '2026-11-22T00:00:00.000Z',
  },
  {
    id: 'apex-pune',
    name: 'Apex Barbell Collective',
    slug: 'apex-pune',
    city: 'Pune',
    currency: 'INR',
    saasPlan: 'all_in_one',
    status: 'suspended',
    subscriptionStatus: 'expired',
    onboardingFeePaid: true,
    monthlyRateInr: 999,
    branchCountAllowed: 1,
    formattedAddress: 'Lane 7, Koregaon Park, Pune 411001',
    lat: 18.5362,
    lng: 73.8939,
    geofenceRadiusMeters: 100,
    featureFlags: {
      geofenceAttendance: true,
      aiCoach: true,
      erpFinance: false,
      posStore: false,
      publicMicrosite: true,
      multiBranch: false,
    },
    ownerUid: 'owner-3',
    primaryColor: '#82cb15',
    createdAt: '2026-11-26T00:00:00.000Z',
  },
];

const DEV_PREVIEW_AUDIT_LOGS: AuditLogRecord[] = [
  {
    id: 101,
    actorUid: 'super-admin-1',
    actorEmail: 'krishna0202thakur@gmail.com',
    actorRole: 'super_admin',
    action: 'PROVISION_GYM',
    targetTenantId: 'ironforge-bengaluru',
    targetEntityId: 'clm_demo_1',
    detailsJson: JSON.stringify({ gymName: 'IronForge Athletic Club', slug: 'ironforge-bengaluru' }),
    createdAt: new Date(Date.now() - 86400 * 1000 * 3).toISOString(),
  },
  {
    id: 102,
    actorUid: 'super-admin-1',
    actorEmail: 'krishna0202thakur@gmail.com',
    actorRole: 'super_admin',
    action: 'TENANT_EXTEND_ACTIVE',
    targetTenantId: 'ironforge-bengaluru',
    targetEntityId: null,
    detailsJson: JSON.stringify({ days: 30, customMonthlyRateInr: 999 }),
    createdAt: new Date(Date.now() - 86400 * 1000).toISOString(),
  },
];

export function SuperAdminLayout() {
  const {
    firebaseUser,
    realRole,
    isDevPreviewSession,
    startInspectSession,
    patchDevPreviewTenant,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [saasPayments, setSaasPayments] = useState<SaasPayment[]>([]);
  const [inquiries, setInquiries] = useState<OnboardingInquiry[]>([]);
  const [claimInvites, setClaimInvites] = useState<OwnerClaimInvite[]>([]);
  const [platformConfig, setPlatformConfig] =
    useState<PlatformBillingConfig>(DEFAULT_PLATFORM_CONFIG);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isDevPreviewSession) {
      setTenants(DEV_PREVIEW_TENANTS);
      setSaasPayments([
        {
          id: 'FIXUPI_DEMO_1',
          orderId: 'FIXUPI_DEMO_1',
          tenantId: 'kinetic-mumbai',
          tenantName: 'Kinetic Performance Studio',
          ownerUid: 'owner-2',
          ownerEmail: 'owner@kineticmumbai.in',
          paymentType: 'onboarding_and_month_1',
          amountInr: 4999,
          gateway: 'manual_upi',
          status: 'pending_verification',
          utr: '432987654321',
          invoiceNo: 'INV-FIXUPI_DEMO_1',
          createdAt: new Date().toISOString(),
        },
      ]);
      setInquiries([
        {
          id: 'inq_demo_1',
          gymName: 'Spartan Strength Studio',
          ownerName: 'Arjun Mehta',
          city: 'Ahmedabad',
          email: 'arjun@spartanfit.in',
          phone: '+91 98201 55443',
          memberScale: '150-300',
          notes: 'Migrating 210 active members from Excel.',
          status: 'new',
          createdAt: new Date().toISOString(),
        },
      ]);
      setClaimInvites([
        {
          id: 'clm_demo_1',
          code: 'CLAIM-7F9A2C',
          tenantId: 'kinetic-mumbai',
          tenantName: 'Kinetic Performance Studio',
          ownerEmail: 'owner@kineticmumbai.in',
          ownerName: 'Siddharth Rao',
          status: 'pending',
          createdByUid: 'dev-preview-user',
          createdAt: new Date().toISOString(),
        },
      ]);
      setLoading(false);
      return;
    }

    if (!firebaseUser) {
      setTenants([]);
      setSaasPayments([]);
      setInquiries([]);
      setClaimInvites([]);
      setLoading(false);
      return;
    }

    const isRealSuperAdmin =
      realRole === 'super_admin' ||
      (firebaseUser.email === 'krishna0202thakur@gmail.com' && firebaseUser.emailVerified);

    const tenantsQuery = isRealSuperAdmin
      ? collection(db, 'tenants')
      : query(collection(db, 'tenants'), where('ownerUid', '==', firebaseUser.uid));

    const unsubTenants = onSnapshot(
      tenantsQuery,
      (snapshot) => {
        setTenants(
          snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tenant, 'id'>) })),
        );
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'tenants');
      },
    );

    const unsubConfig = onSnapshot(
      doc(db, 'platformConfig', 'billing'),
      (snap) => {
        if (snap.exists()) {
          setPlatformConfig({
            ...DEFAULT_PLATFORM_CONFIG,
            ...(snap.data() as Partial<PlatformBillingConfig>),
            id: snap.id,
          });
        }
      },
      () => {},
    );

    if (!isRealSuperAdmin) {
      return () => {
        unsubTenants();
        unsubConfig();
      };
    }

    const unsubPayments = onSnapshot(
      collection(db, 'saasPayments'),
      (snap) => {
        setSaasPayments(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaasPayment, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubInquiries = onSnapshot(
      collection(db, 'onboardingInquiries'),
      (snap) => {
        setInquiries(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OnboardingInquiry, 'id'>) })),
        );
      },
      () => {},
    );

    const unsubClaims = onSnapshot(
      collection(db, 'ownerClaimInvites'),
      (snap) => {
        setClaimInvites(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OwnerClaimInvite, 'id'>) })),
        );
      },
      () => {},
    );

    return () => {
      unsubTenants();
      unsubConfig();
      unsubPayments();
      unsubInquiries();
      unsubClaims();
    };
  }, [firebaseUser, realRole, isDevPreviewSession]);

  const toggleTenantStatus = async (tenant: Tenant) => {
    const nextStatus: TenantStatus = tenant.status === 'active' ? 'suspended' : 'active';
    setNotice(null);

    if (isDevPreviewSession) {
      setTenants((prev) =>
        prev.map((item) => (item.id === tenant.id ? { ...item, status: nextStatus } : item)),
      );
      setNotice(`Updated ${tenant.name} to ${nextStatus} (preview state).`);
      return;
    }

    setUpdatingId(tenant.id);
    try {
      await updateDoc(doc(db, 'tenants', tenant.id), { status: nextStatus });
      setNotice(`Updated ${tenant.name} to ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenant.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const changeSaasPlan = async (tenant: Tenant, nextPlan: SaasPlan) => {
    if (tenant.saasPlan === nextPlan) return;
    setNotice(null);

    if (isDevPreviewSession) {
      setTenants((prev) =>
        prev.map((item) => (item.id === tenant.id ? { ...item, saasPlan: nextPlan } : item)),
      );
      setNotice(`Switched ${tenant.name} to ${nextPlan.toUpperCase()} plan (preview state).`);
      return;
    }

    setUpdatingId(tenant.id);
    try {
      await updateDoc(doc(db, 'tenants', tenant.id), { saasPlan: nextPlan });
      setNotice(`Switched ${tenant.name} to ${nextPlan.toUpperCase()} plan.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenant.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const reviewSaasUtr = async (
    orderId: string,
    decision: 'approve' | 'reject',
    rejectionReason?: string,
  ) => {
    setNotice(null);
    const cleanReason = rejectionReason?.trim() || null;
    if (isDevPreviewSession) {
      const nowIso = new Date().toISOString();
      setSaasPayments((prev) =>
        prev.map((p) =>
          p.id === orderId
            ? {
                ...p,
                status: decision === 'approve' ? 'paid' : 'rejected',
                paidAt: decision === 'approve' ? nowIso : p.paidAt,
                verifiedBy: 'dev-super-admin',
                verifiedByEmail: 'krishna0202thakur@gmail.com',
                verifiedByName: 'Fixia Super Admin',
                verifiedAt: nowIso,
                verifiedAmount: Number(p.amountInr) || 0,
                rejectionReason:
                  decision === 'reject'
                    ? cleanReason || 'Rejected by platform admin after bank statement check.'
                    : null,
              }
            : p,
        ),
      );
      setNotice(
        decision === 'approve'
          ? `Order ${orderId} approved & gym subscription activated.`
          : `Order ${orderId} marked rejected.`,
      );
      return;
    }

    if (!firebaseUser) {
      throw new Error('Authentication required.');
    }

    setUpdatingId(orderId);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/admin/billing/review-utr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId,
          decision,
          rejectionReason: decision === 'reject' ? cleanReason || undefined : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not review UTR order.');
      }

      setNotice(
        decision === 'approve'
          ? `Order ${orderId} approved & subscription extended +30 days.`
          : `Order ${orderId} rejected.`,
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const updateInquiryStatus = async (inquiryId: string, status: InquiryStatus) => {
    setNotice(null);
    if (isDevPreviewSession) {
      setInquiries((prev) =>
        prev.map((inq) => (inq.id === inquiryId ? { ...inq, status } : inq)),
      );
      return;
    }

    setUpdatingId(inquiryId);
    try {
      await updateDoc(doc(db, 'onboardingInquiries', inquiryId), { status });
      setNotice(`Marked inquiry as ${status}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `onboardingInquiries/${inquiryId}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const savePlatformConfig = async (patch: Partial<PlatformBillingConfig>) => {
    setNotice(null);
    const merged: PlatformBillingConfig = {
      ...platformConfig,
      ...patch,
      id: 'billing',
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyFeeInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
    };

    if (isDevPreviewSession) {
      setPlatformConfig(merged);
      try {
        window.localStorage.setItem('fixia_platform_maintenance_banner', merged.maintenanceBanner || '');
      } catch {
        // Ignore storage restrictions
      }
      setNotice('Platform ERP & billing settings updated (sandbox preview state).');
      return;
    }

    setUpdatingId('platform-config');
    try {
      await setDoc(
        doc(db, 'platformConfig', 'billing'),
        {
          merchantName: merged.merchantName,
          upiVpa: merged.upiVpa,
          upiPayeeName: merged.upiPayeeName,
          enableManualUpi: merged.enableManualUpi,
          enableCashfree: merged.enableCashfree,
          onboardingFeeInr: merged.onboardingFeeInr,
          monthlyFeeInr: merged.monthlyFeeInr,
          supportEmail: merged.supportEmail,
          supportPhone: merged.supportPhone || null,
          registeredAddress: merged.registeredAddress || null,
          defaultTrialDays: merged.defaultTrialDays ?? 14,
          allowSelfServeGymSignup: merged.allowSelfServeGymSignup !== false,
          maintenanceBanner: merged.maintenanceBanner || null,
          maxStaffPerGymDefault: merged.maxStaffPerGymDefault ?? 12,
          globalFeatureFlags: merged.globalFeatureFlags ?? DEFAULT_PLATFORM_CONFIG.globalFeatureFlags,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setNotice('Saved platform UPI & ERP settings.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'platformConfig/billing');
    } finally {
      setUpdatingId(null);
    }
  };

  const provisionGym = useCallback(
    async (input: ProvisionGymInput): Promise<ProvisionGymResult> => {
      setNotice(null);
      if (isDevPreviewSession) {
        const slug =
          input.gymName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'new-gym';
        const tenantId = `gym_${Date.now().toString(36)}`;
        const claimCode = `CLAIM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        const claimUrl = `/onboarding?claim=${claimCode}`;
        const newTenant: Tenant = {
          id: tenantId,
          name: input.gymName,
          slug,
          city: input.city,
          currency: input.currency || 'INR',
          saasPlan: input.saasPlan || 'all_in_one',
          status: 'active',
          subscriptionStatus: input.markOnboardingPaid ? 'active' : 'trialing',
          onboardingFeePaid: Boolean(input.markOnboardingPaid),
          monthlyRateInr: input.customMonthlyRateInr ?? 999,
          customMonthlyRateInr: input.customMonthlyRateInr ?? null,
          branchCountAllowed: input.branchCountAllowed ?? 1,
          formattedAddress: input.formattedAddress || input.address || input.city,
          lat: typeof input.lat === 'number' ? input.lat : 12.9716,
          lng: typeof input.lng === 'number' ? input.lng : 77.6412,
          geofenceRadiusMeters: input.geofenceRadiusMeters ?? 100,
          geofenceAutoPrompt: true,
          trialEndsAt: input.markOnboardingPaid
            ? null
            : new Date(Date.now() + (input.trialDays ?? 14) * 86400000).toISOString(),
          currentPeriodEnd: input.markOnboardingPaid
            ? new Date(Date.now() + 30 * 86400000).toISOString()
            : null,
          ownerUid: 'dev-preview-user',
          primaryColor: '#82cb15',
          featureFlags: {
            geofenceAttendance: true,
            aiCoach: true,
            erpFinance: true,
            posStore: true,
            publicMicrosite: true,
            multiBranch: (input.branchCountAllowed ?? 1) > 1,
          },
          createdAt: new Date().toISOString(),
        };
        const newClaim: OwnerClaimInvite = {
          id: `clm_${Date.now().toString(36)}`,
          code: claimCode,
          tenantId,
          tenantName: input.gymName,
          ownerEmail: input.ownerEmail.trim().toLowerCase(),
          ownerName: input.ownerName,
          status: 'pending',
          createdByUid: 'dev-preview-user',
          createdAt: new Date().toISOString(),
        };
        setTenants((prev) => [newTenant, ...prev]);
        setClaimInvites((prev) => [newClaim, ...prev]);
        if (input.inquiryId) {
          setInquiries((prev) =>
            prev.map((inq) =>
              inq.id === input.inquiryId ? { ...inq, status: 'onboarded', convertedTenantId: tenantId } : inq,
            ),
          );
        }
        setNotice(`Provisioned ${input.gymName}. Claim code: ${claimCode}`);
        return { ok: true, tenantId, slug, claimCode, claimUrl };
      }

      if (!firebaseUser) throw new Error('Authentication required.');
      setUpdatingId('provision-gym');
      try {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/admin/tenants/provision', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(input),
          });
          const data = (await res.json().catch(() => ({}))) as ProvisionGymResult & { error?: string };
          if (res.ok && data.tenantId) {
            setNotice(`Provisioned ${input.gymName} — Claim code ${data.claimCode} ready.`);
            return data;
          }
          if (res.status < 500 && res.status !== 404) {
            throw new Error(data.error || 'Could not provision gym workspace.');
          }
        } catch (err) {
          if (err instanceof Error && err.message !== 'Could not provision gym workspace.' && !(err instanceof TypeError)) {
            throw err;
          }
        }

        // Direct Firestore provisioning fallback when Admin SDK is unconfigured
        const now = new Date();
        const baseSlug = slugifyGymName(input.gymName) || 'gym-club';
        let finalSlug = baseSlug;
        try {
          const slugSnap = await getDoc(doc(db, 'tenantSlugs', baseSlug));
          if (slugSnap.exists()) {
            finalSlug = `${baseSlug.slice(0, 72)}-${Math.random().toString(36).slice(2, 6)}`;
          }
        } catch {
          finalSlug = `${baseSlug.slice(0, 72)}-${Math.random().toString(36).slice(2, 6)}`;
        }

        const tenantId = `gym_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const claimCode = `CLAIM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        const claimUrl = `/onboarding?claim=${claimCode}`;
        const trialDays = Math.max(1, input.trialDays ?? SAAS_FLAT_PRICING_INR.trialDays);
        const trialEndDate = new Date(now.getTime() + trialDays * 86400000);
        const periodEndDate = calculateSubscriptionPeriodEnd(null, 30, now);
        const rateInr =
          typeof input.customMonthlyRateInr === 'number'
            ? input.customMonthlyRateInr
            : SAAS_FLAT_PRICING_INR.monthlyFeeInr;
        const branchCount = Math.max(1, input.branchCountAllowed ?? 1);

        const batch1 = writeBatch(db);
        batch1.set(doc(db, 'tenants', tenantId), {
          name: input.gymName.trim(),
          slug: finalSlug,
          city: input.city.trim(),
          currency: input.currency || 'INR',
          saasPlan: input.saasPlan || 'all_in_one',
          status: 'active',
          subscriptionStatus: input.markOnboardingPaid ? 'active' : 'trialing',
          onboardingFeePaid: Boolean(input.markOnboardingPaid),
          onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
          monthlyRateInr: rateInr,
          customMonthlyRateInr:
            typeof input.customMonthlyRateInr === 'number' ? input.customMonthlyRateInr : null,
          branchCountAllowed: branchCount,
          trialEndsAt: input.markOnboardingPaid ? null : Timestamp.fromDate(trialEndDate),
          currentPeriodEnd: input.markOnboardingPaid ? Timestamp.fromDate(periodEndDate) : null,
          lastPaymentAt: input.markOnboardingPaid ? Timestamp.fromDate(now) : null,
          ownerUid: firebaseUser.uid,
          primaryColor: '#82cb15',
          address: input.address || input.formattedAddress || null,
          formattedAddress: input.formattedAddress || input.address || null,
          placeId: input.placeId || null,
          lat: typeof input.lat === 'number' ? input.lat : null,
          lng: typeof input.lng === 'number' ? input.lng : null,
          locationUpdatedAt: typeof input.lat === 'number' ? now.toISOString() : null,
          geofenceRadiusMeters: input.geofenceRadiusMeters ?? 120,
          geofenceAutoPrompt: true,
          phone: input.phone || null,
          featureFlags: {
            geofenceAttendance: true,
            aiCoach: true,
            erpFinance: true,
            posStore: true,
            publicMicrosite: true,
            multiBranch: branchCount > 1,
          },
          createdAt: serverTimestamp(),
        });
        batch1.set(doc(db, 'tenantSlugs', finalSlug), {
          tenantId,
          slug: finalSlug,
          name: input.gymName.trim(),
          ownerUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
        await batch1.commit();

        const batch2 = writeBatch(db);
        for (const plan of buildSampleSeedPlans(tenantId, input.currency || 'INR')) {
          batch2.set(doc(db, 'tenants', tenantId, 'plans', plan.id), {
            tenantId: plan.tenantId,
            name: plan.name,
            durationDays: plan.durationDays,
            price: plan.price,
            currency: plan.currency,
            description: plan.description,
            isActive: plan.isActive,
            createdAt: serverTimestamp(),
          });
        }
        batch2.set(doc(db, 'ownerClaimInvites', claimCode), {
          id: claimCode,
          code: claimCode,
          tenantId,
          tenantName: input.gymName.trim(),
          ownerEmail: normalizeEmail(input.ownerEmail),
          ownerName: input.ownerName.trim(),
          status: 'pending',
          claimedByUid: null,
          claimedAt: null,
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
        if (input.inquiryId) {
          batch2.update(doc(db, 'onboardingInquiries', input.inquiryId), {
            status: 'onboarded',
            convertedTenantId: tenantId,
          });
        }
        if (input.initialMembers && input.initialMembers.length > 0) {
          for (const row of input.initialMembers.slice(0, 150)) {
            const mRef = doc(collection(db, 'tenants', tenantId, 'members'));
            const expiry =
              row.expiryDate || new Date(now.getTime() + 30 * 86400000).toISOString().slice(0, 10);
            batch2.set(mRef, {
              tenantId,
              uid: null,
              name: row.name,
              email: normalizeEmail(row.email),
              phone: row.phone || null,
              planId: 'monthly',
              planName: row.planName || 'Monthly Membership',
              status: 'active',
              startDate: now.toISOString().slice(0, 10),
              expiryDate: expiry,
              createdAt: serverTimestamp(),
            });
            const lookupKey = buildMemberPhoneLookupKey(row.phone);
            if (lookupKey) {
              batch2.set(doc(db, 'tenants', tenantId, 'memberLookups', lookupKey), {
                tenantId,
                memberId: mRef.id,
                createdAt: serverTimestamp(),
              });
            }
          }
        }
        await batch2.commit();

        setNotice(`Provisioned ${input.gymName} — Claim code ${claimCode} ready.`);
        return { ok: true, tenantId, slug: finalSlug, claimCode, claimUrl };
      } finally {
        setUpdatingId(null);
      }
    },
    [firebaseUser, isDevPreviewSession],
  );

  const extendTenantSubscription = useCallback(
    async (input: ExtendTenantInput) => {
      setNotice(null);
      if (isDevPreviewSession) {
        setTenants((prev) =>
          prev.map((t) => {
            if (t.id !== input.tenantId) return t;
            if (input.action === 'extend_trial') {
              const base = t.trialEndsAt ? new Date(String(t.trialEndsAt)).getTime() : Date.now();
              return {
                ...t,
                status: 'active',
                subscriptionStatus: 'trialing',
                trialEndsAt: new Date(Math.max(base, Date.now()) + (input.days ?? 7) * 86400000).toISOString(),
              };
            }
            if (input.action === 'extend_active' || input.action === 'mark_offline_paid') {
              const base = t.currentPeriodEnd ? new Date(String(t.currentPeriodEnd)).getTime() : Date.now();
              return {
                ...t,
                status: 'active',
                subscriptionStatus: 'active',
                onboardingFeePaid: true,
                currentPeriodEnd: new Date(Math.max(base, Date.now()) + (input.days ?? 30) * 86400000).toISOString(),
              };
            }
            return {
              ...t,
              ...(input.customMonthlyRateInr !== undefined
                ? {
                    customMonthlyRateInr: input.customMonthlyRateInr,
                    monthlyRateInr: input.customMonthlyRateInr ?? t.monthlyRateInr,
                  }
                : {}),
              ...(input.branchCountAllowed !== undefined
                ? { branchCountAllowed: input.branchCountAllowed }
                : {}),
              ...(input.featureFlags !== undefined ? { featureFlags: input.featureFlags } : {}),
            };
          }),
        );
        setNotice('Updated tenant subscription & overrides (preview state).');
        return;
      }

      if (!firebaseUser) throw new Error('Authentication required.');
      setUpdatingId(input.tenantId);
      try {
        let handledByServer = false;
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/admin/tenants/extend', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(input),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.ok) {
            handledByServer = true;
          } else if (res.status < 500 && res.status !== 404) {
            throw new Error(data.error || 'Could not update tenant overrides.');
          }
        } catch (err) {
          if (err instanceof Error && !(err instanceof TypeError) && err.message !== 'Failed to fetch') {
            throw err;
          }
        }

        if (!handledByServer) {
          const now = new Date();
          const current = tenants.find((t) => t.id === input.tenantId);
          const updates: Record<string, unknown> = {};
          if (input.action === 'extend_trial') {
            const nextEnd = calculateSubscriptionPeriodEnd(current?.trialEndsAt, input.days ?? 7, now);
            updates.status = 'active';
            updates.subscriptionStatus = 'trialing';
            updates.trialEndsAt = Timestamp.fromDate(nextEnd);
          } else if (input.action === 'extend_active' || input.action === 'mark_offline_paid') {
            const nextEnd = calculateSubscriptionPeriodEnd(current?.currentPeriodEnd, input.days ?? 30, now);
            updates.status = 'active';
            updates.subscriptionStatus = 'active';
            updates.onboardingFeePaid = true;
            updates.currentPeriodEnd = Timestamp.fromDate(nextEnd);
            updates.lastPaymentAt = Timestamp.fromDate(now);
          } else if (input.action === 'update_overrides') {
            if (input.saasPlan !== undefined) {
              updates.saasPlan = input.saasPlan;
            }
            if (input.subscriptionStatus !== undefined) {
              updates.subscriptionStatus = input.subscriptionStatus;
              if (input.subscriptionStatus === 'active') {
                updates.status = 'active';
              }
            }
            if (input.onboardingFeePaid !== undefined) {
              updates.onboardingFeePaid = input.onboardingFeePaid;
            }
            if (input.monthlyRateInr !== undefined) {
              updates.monthlyRateInr = input.monthlyRateInr;
            }
            if (input.customMonthlyRateInr !== undefined) {
              updates.customMonthlyRateInr = input.customMonthlyRateInr;
              if (input.customMonthlyRateInr !== null) {
                updates.monthlyRateInr = input.customMonthlyRateInr;
              }
            }
            if (input.branchCountAllowed !== undefined) {
              updates.branchCountAllowed = input.branchCountAllowed;
            }
            if (input.featureFlags !== undefined) {
              updates.featureFlags = input.featureFlags;
            }
          }
          await updateDoc(doc(db, 'tenants', input.tenantId), updates);
        }

        setNotice('Updated tenant subscription & overrides.');
      } finally {
        setUpdatingId(null);
      }
    },
    [firebaseUser, isDevPreviewSession, tenants],
  );

  const deleteTenant = useCallback(
    async (target: Tenant) => {
      setNotice(null);
      if (!firebaseUser) throw new Error('Authentication required.');
      setUpdatingId(target.id);
      try {
        let deletedByServer = false;
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/admin/tenants/delete', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ tenantId: target.id }),
          });
          if (res.ok) {
            deletedByServer = true;
          } else if (res.status < 500 && res.status !== 404) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || 'Could not delete gym workspace.');
          }
        } catch (err) {
          if (err instanceof Error && !(err instanceof TypeError) && err.message !== 'Failed to fetch') {
            throw err;
          }
        }

        if (!deletedByServer) {
          await deleteDoc(doc(db, 'tenants', target.id));
          if (target.slug) {
            await deleteDoc(doc(db, 'tenantSlugs', target.slug)).catch(() => {});
          }
        }
        setTenants((prev) => prev.filter((item) => item.id !== target.id));
        setNotice(`Deleted gym workspace "${target.name}".`);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `tenants/${target.id}`);
      } finally {
        setUpdatingId(null);
      }
    },
    [firebaseUser],
  );

  const fetchAuditLogs = useCallback(
    async (targetTenantId?: string): Promise<AuditLogRecord[]> => {
      if (isDevPreviewSession) {
        let previewInspectLogs: AuditLogRecord[] = [];
        try {
          const raw =
            typeof window !== 'undefined'
              ? window.sessionStorage.getItem(PREVIEW_INSPECT_AUDIT_STORAGE_KEY)
              : null;
          if (raw) {
            const parsed = JSON.parse(raw) as unknown;
            if (Array.isArray(parsed)) {
              previewInspectLogs = parsed as AuditLogRecord[];
            }
          }
        } catch {
          previewInspectLogs = [];
        }
        const merged = [...previewInspectLogs, ...DEV_PREVIEW_AUDIT_LOGS];
        return targetTenantId
          ? merged.filter((l) => l.targetTenantId === targetTenantId)
          : merged;
      }
      if (!firebaseUser) return [];
      try {
        const token = await firebaseUser.getIdToken();
        const qs = targetTenantId ? `?tenantId=${encodeURIComponent(targetTenantId)}` : '';
        const res = await fetch(`/api/admin/audit-logs${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return [];
        const data = (await res.json().catch(() => ({}))) as { logs?: AuditLogRecord[] };
        return data.logs ?? [];
      } catch {
        return [];
      }
    },
    [firebaseUser, isDevPreviewSession],
  );

  const seedDemoData = useCallback(async () => {
    setNotice(null);
    setSeedingDemo(true);
    try {
      if (isDevPreviewSession) {
        setTenants(DEV_PREVIEW_TENANTS);
        setNotice('Demo data refreshed across Super Admin, Owner, Trainer & Member views (preview mode).');
        return { createdDocs: DEV_PREVIEW_TENANTS.length };
      }
      if (!firebaseUser) {
        throw new Error('Please sign in first to load demo data.');
      }
      const res = await seedDemoWorkspaceInFirestore(
        db,
        firebaseUser.uid,
        firebaseUser.email || 'krishna0202thakur@gmail.com',
      );
      setNotice(
        `Loaded ${res.createdDocs} live demo records across 3 gyms, members, attendance, payments & inquiries.`,
      );
      return { createdDocs: res.createdDocs };
    } finally {
      setSeedingDemo(false);
    }
  }, [firebaseUser, isDevPreviewSession]);

  const inspectTenantAsOwner = useCallback(
    async (target: Tenant) => {
      await startInspectSession(target);
      if (isDevPreviewSession) {
        patchDevPreviewTenant(target);
      }
      navigate(`/owner/dashboard${location.search}`);
    },
    [startInspectSession, isDevPreviewSession, patchDevPreviewTenant, navigate, location.search],
  );

  const outletContext: SuperAdminOutletContext = {
    tenants,
    saasPayments,
    inquiries,
    claimInvites,
    platformConfig,
    loading,
    updatingId,
    seedingDemo,
    notice,
    toggleTenantStatus,
    changeSaasPlan,
    reviewSaasUtr,
    updateInquiryStatus,
    savePlatformConfig,
    provisionGym,
    extendTenantSubscription,
    deleteTenant,
    fetchAuditLogs,
    inspectTenantAsOwner,
    seedDemoData,
  };

  const notifications = useMemo(
    () => buildSuperAdminNotifications({ tenants, saasPayments, inquiries }),
    [tenants, saasPayments, inquiries],
  );

  const commandEntries = useMemo<CommandPaletteEntry[]>(() => {
    const entries: CommandPaletteEntry[] = [
      {
        id: 'sa-route-overview',
        group: 'Navigation',
        title: 'Platform Overview',
        subtitle: 'MRR, active gyms & health metrics',
        keywords: 'dashboard home overview mrr',
        to: '/super-admin/overview',
      },
      {
        id: 'sa-route-tenants',
        group: 'Navigation',
        title: 'Gyms & Geo-Map Directory',
        subtitle: 'Provision gyms, claim links & overrides',
        keywords: 'tenants clubs gyms map provision',
        to: '/super-admin/tenants',
      },
      {
        id: 'sa-route-billing',
        group: 'Navigation',
        title: 'Billing & UTR Approvals',
        subtitle: 'Verify incoming ₹4,999 / ₹999 UTRs & leads',
        keywords: 'billing utr payments inquiries leads',
        to: '/super-admin/billing',
      },
      {
        id: 'sa-route-audit',
        group: 'Navigation',
        title: 'Immutable Audit Log',
        subtitle: 'UTR approvals, inspect sessions & role changes',
        keywords: 'audit log history security trail',
        to: '/super-admin/audit-log',
      },
      {
        id: 'sa-route-settings',
        group: 'Navigation',
        title: 'Platform Settings',
        subtitle: 'UPI VPA, Cashfree toggle & support details',
        keywords: 'settings config vpa cashfree',
        to: '/super-admin/settings',
      },
    ];
    for (const t of tenants.slice(0, 40)) {
      entries.push({
        id: `sa-tenant-${t.id}`,
        group: 'Gyms',
        title: t.name,
        subtitle: `${t.city} · ${t.slug}`,
        badge: t.status === 'active' ? 'Active' : 'Suspended',
        keywords: `${t.name} ${t.city} ${t.slug}`,
        to: `/super-admin/tenants/${encodeURIComponent(t.id)}`,
      });
    }
    return entries;
  }, [tenants]);

  const quickActions = useMemo(
    () => [
      {
        id: 'sa-provision',
        label: 'Provision New Gym',
        hint: 'Create club workspace & claim code',
        icon: Plus,
        onClick: () => navigate(`/super-admin/tenants?action=provision${location.search ? `&${location.search.slice(1)}` : ''}`),
      },
      {
        id: 'sa-billing',
        label: 'Review Pending UTRs',
        hint: `${saasPayments.filter((p) => p.status === 'pending_verification').length} awaiting verification`,
        icon: WalletCards,
        onClick: () => navigate(`/super-admin/billing${location.search}`),
      },
      {
        id: 'sa-audit',
        label: 'Open Audit Log',
        hint: 'Inspect admin actions & approval trail',
        icon: ShieldCheck,
        onClick: () => navigate(`/super-admin/audit-log${location.search}`),
      },
      {
        id: 'sa-settings',
        label: 'Platform Settings',
        hint: 'Merchant UPI & support config',
        icon: Settings,
        onClick: () => navigate(`/super-admin/settings${location.search}`),
      },
    ],
    [navigate, location.search, saasPayments],
  );

  return (
    <DesktopShell
      brandTitle="Fixia GymOS Admin"
      portalTheme="super_admin"
      mobileNavMode="drawer"
      sectionLabel="Super Admin"
      navItems={SUPER_ADMIN_NAV}
      mobilePrimaryItems={SUPER_ADMIN_NAV}
      headerTitle="Platform Control"
      headerBadge="Super Admin"
      commandEntries={commandEntries}
      notifications={notifications}
      quickActions={quickActions}
      fabLabel="Platform Actions"
    >
      <Outlet context={outletContext} />
    </DesktopShell>
  );
}
