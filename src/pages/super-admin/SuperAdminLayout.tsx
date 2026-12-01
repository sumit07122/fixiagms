import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Building2, LayoutDashboard, Settings } from 'lucide-react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { DesktopShell, type DesktopNavItem } from '../../layouts/DesktopShell';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { SaasPlan, Tenant, TenantStatus } from '../../types/schema';

export interface SuperAdminOutletContext {
  tenants: Tenant[];
  loading: boolean;
  updatingId: string | null;
  notice: string | null;
  toggleTenantStatus: (tenant: Tenant) => Promise<void>;
  changeSaasPlan: (tenant: Tenant, nextPlan: SaasPlan) => Promise<void>;
}

const SUPER_ADMIN_NAV: DesktopNavItem[] = [
  { to: '/super-admin/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/super-admin/tenants', label: 'Tenants', icon: Building2 },
  { to: '/super-admin/settings', label: 'Platform Settings', icon: Settings },
];

const DEV_PREVIEW_TENANTS: Tenant[] = [
  {
    id: 'ironforge-bengaluru',
    name: 'IronForge Athletic Club',
    slug: 'ironforge-bengaluru',
    city: 'Bengaluru',
    currency: 'INR',
    saasPlan: 'pro',
    status: 'active',
    ownerUid: 'dev-preview-user',
    primaryColor: '#10b981',
    createdAt: '2026-11-18T00:00:00.000Z',
  },
  {
    id: 'kinetic-mumbai',
    name: 'Kinetic Performance Studio',
    slug: 'kinetic-mumbai',
    city: 'Mumbai',
    currency: 'INR',
    saasPlan: 'starter',
    status: 'active',
    ownerUid: 'owner-2',
    primaryColor: '#10b981',
    createdAt: '2026-11-22T00:00:00.000Z',
  },
  {
    id: 'apex-pune',
    name: 'Apex Barbell Collective',
    slug: 'apex-pune',
    city: 'Pune',
    currency: 'INR',
    saasPlan: 'pro',
    status: 'suspended',
    ownerUid: 'owner-3',
    primaryColor: '#10b981',
    createdAt: '2026-11-26T00:00:00.000Z',
  },
];

export function SuperAdminLayout() {
  const { firebaseUser, realRole, isDevPreviewSession } = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isDevPreviewSession) {
      setTenants(DEV_PREVIEW_TENANTS);
      setLoading(false);
      return;
    }

    if (!firebaseUser) {
      setTenants([]);
      setLoading(false);
      return;
    }

    // Bootstrapped or persisted super_admin reads all tenants; owners previewing Super Admin
    // safely scope to their owned tenant(s) so Firestore rules never throw a permission error.
    const isRealSuperAdmin =
      realRole === 'super_admin' ||
      (firebaseUser.email === 'krishna0202thakur@gmail.com' && firebaseUser.emailVerified);

    const tenantsQuery = isRealSuperAdmin
      ? collection(db, 'tenants')
      : query(collection(db, 'tenants'), where('ownerUid', '==', firebaseUser.uid));

    const unsubscribe = onSnapshot(
      tenantsQuery,
      (snapshot) => {
        const items: Tenant[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<Tenant, 'id'>),
        }));
        setTenants(items);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'tenants');
      },
    );

    return () => unsubscribe();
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

  const outletContext: SuperAdminOutletContext = {
    tenants,
    loading,
    updatingId,
    notice,
    toggleTenantStatus,
    changeSaasPlan,
  };

  return (
    <DesktopShell
      brandTitle="FIXIA Platform"
      sectionLabel="Super Admin"
      navItems={SUPER_ADMIN_NAV}
      headerTitle="Platform Control"
      headerBadge="Super Admin"
    >
      <Outlet context={outletContext} />
    </DesktopShell>
  );
}
