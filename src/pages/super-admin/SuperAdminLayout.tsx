import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Building2, LayoutDashboard, Settings, WalletCards } from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DesktopShell, type DesktopNavItem } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  SAAS_FLAT_PRICING_INR,
  type InquiryStatus,
  type OnboardingInquiry,
  type PlatformBillingConfig,
  type SaasPayment,
  type SaasPlan,
  type Tenant,
  type TenantStatus,
} from '../../types/schema';

export interface SuperAdminOutletContext {
  tenants: Tenant[];
  saasPayments: SaasPayment[];
  inquiries: OnboardingInquiry[];
  platformConfig: PlatformBillingConfig;
  loading: boolean;
  updatingId: string | null;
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
  supportPhone: '+91 99999 99999',
  registeredAddress: 'Bengaluru, Karnataka, India',
};

const SUPER_ADMIN_NAV: DesktopNavItem[] = [
  { to: '/super-admin/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/super-admin/tenants', label: 'Gyms', icon: Building2 },
  { to: '/super-admin/billing', label: 'Billing & Approvals', icon: WalletCards },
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
    ownerUid: 'owner-3',
    primaryColor: '#82cb15',
    createdAt: '2026-11-26T00:00:00.000Z',
  },
];

export function SuperAdminLayout() {
  const { firebaseUser, realRole, isDevPreviewSession } = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [saasPayments, setSaasPayments] = useState<SaasPayment[]>([]);
  const [inquiries, setInquiries] = useState<OnboardingInquiry[]>([]);
  const [platformConfig, setPlatformConfig] =
    useState<PlatformBillingConfig>(DEFAULT_PLATFORM_CONFIG);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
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
          email: 'arjun@spartanfit.in',
          phone: '+91 98201 55443',
          memberScale: '150-300',
          notes: 'City: Ahmedabad | Migrating 210 active members from Excel.',
          status: 'new',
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

    return () => {
      unsubTenants();
      unsubConfig();
      unsubPayments();
      unsubInquiries();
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
    if (isDevPreviewSession) {
      setSaasPayments((prev) =>
        prev.map((p) =>
          p.id === orderId
            ? {
                ...p,
                status: decision === 'approve' ? 'paid' : 'rejected',
                rejectionReason: rejectionReason || null,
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
        body: JSON.stringify({ orderId, decision, rejectionReason }),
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
      setNotice('Platform billing settings updated (preview state).');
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
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setNotice('Saved platform UPI & billing settings.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'platformConfig/billing');
    } finally {
      setUpdatingId(null);
    }
  };

  const outletContext: SuperAdminOutletContext = {
    tenants,
    saasPayments,
    inquiries,
    platformConfig,
    loading,
    updatingId,
    notice,
    toggleTenantStatus,
    changeSaasPlan,
    reviewSaasUtr,
    updateInquiryStatus,
    savePlatformConfig,
  };

  return (
    <DesktopShell
      brandTitle="Fixia GMS Admin"
      sectionLabel="Super Admin"
      navItems={SUPER_ADMIN_NAV}
      headerTitle="Platform Control"
      headerBadge="Super Admin"
    >
      <Outlet context={outletContext} />
    </DesktopShell>
  );
}
