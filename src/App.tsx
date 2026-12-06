import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertTriangle, ExternalLink, Loader2, X } from 'lucide-react';
import { ErrorBoundary, RouteErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/ui/ToastProvider';
import { PWAStatusProvider } from './components/pwa/PWAStatusProvider';
import { MarketingLayout } from './components/marketing/MarketingLayout';
import { HomePage } from './pages/marketing/HomePage';
import { getDefaultRouteForRole, getTenantWorkspaceMode } from './utils/tenant';
import { setObservabilityUserContext } from './lib/observability';

const AuthPage = lazy(() =>
  import('./pages/auth/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const VerifyEmailPage = lazy(() =>
  import('./pages/auth/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);
const DevKitPage = lazy(() =>
  import('./pages/dev/DevKitPage').then((m) => ({ default: m.DevKitPage })),
);
const FeaturesPage = lazy(() =>
  import('./pages/marketing/FeaturesPage').then((m) => ({ default: m.FeaturesPage })),
);
const PortalsPage = lazy(() =>
  import('./pages/marketing/PortalsPage').then((m) => ({ default: m.PortalsPage })),
);
const PricingPage = lazy(() =>
  import('./pages/marketing/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const FaqPage = lazy(() =>
  import('./pages/marketing/FaqPage').then((m) => ({ default: m.FaqPage })),
);
const ContactPage = lazy(() =>
  import('./pages/marketing/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const PublicClubPage = lazy(() =>
  import('./pages/marketing/PublicClubPage').then((m) => ({ default: m.PublicClubPage })),
);
const TermsPage = lazy(() =>
  import('./pages/marketing/LegalPages').then((m) => ({ default: m.TermsPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/marketing/LegalPages').then((m) => ({ default: m.PrivacyPage })),
);
const RefundPolicyPage = lazy(() =>
  import('./pages/marketing/LegalPages').then((m) => ({ default: m.RefundPolicyPage })),
);
const OnboardingPage = lazy(() =>
  import('./pages/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const SuspendedScreen = lazy(() =>
  import('./components/SuspendedScreen').then((m) => ({ default: m.SuspendedScreen })),
);

const SuperAdminLayout = lazy(() =>
  import('./pages/super-admin/SuperAdminLayout').then((m) => ({ default: m.SuperAdminLayout })),
);
const SuperAdminOverview = lazy(() =>
  import('./pages/super-admin/SuperAdminOverview').then((m) => ({ default: m.SuperAdminOverview })),
);
const SuperAdminTenants = lazy(() =>
  import('./pages/super-admin/SuperAdminTenants').then((m) => ({ default: m.SuperAdminTenants })),
);
const SuperAdminTenantDetailPage = lazy(() =>
  import('./pages/super-admin/SuperAdminTenantDetailPage').then((m) => ({
    default: m.SuperAdminTenantDetailPage,
  })),
);
const SuperAdminAuditLogPage = lazy(() =>
  import('./pages/super-admin/SuperAdminAuditLogPage').then((m) => ({
    default: m.SuperAdminAuditLogPage,
  })),
);
const SuperAdminBilling = lazy(() =>
  import('./pages/super-admin/SuperAdminBilling').then((m) => ({ default: m.SuperAdminBilling })),
);
const SuperAdminSettings = lazy(() =>
  import('./pages/super-admin/SuperAdminSettings').then((m) => ({ default: m.SuperAdminSettings })),
);

const OwnerLayout = lazy(() =>
  import('./pages/owner/OwnerLayout').then((m) => ({ default: m.OwnerLayout })),
);
const DashboardPage = lazy(() =>
  import('./pages/owner/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const PlansPage = lazy(() =>
  import('./pages/owner/PlansPage').then((m) => ({ default: m.PlansPage })),
);
const MembersPage = lazy(() =>
  import('./pages/owner/MembersPage').then((m) => ({ default: m.MembersPage })),
);
const MemberDetailPage = lazy(() =>
  import('./pages/owner/MemberDetailPage').then((m) => ({ default: m.MemberDetailPage })),
);
const AttendancePage = lazy(() =>
  import('./pages/owner/AttendancePage').then((m) => ({ default: m.AttendancePage })),
);
const PaymentsPage = lazy(() =>
  import('./pages/owner/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
);
const OwnerFinancePage = lazy(() =>
  import('./pages/owner/OwnerFinancePage').then((m) => ({ default: m.OwnerFinancePage })),
);
const OwnerOperationsPage = lazy(() =>
  import('./pages/owner/OwnerOperationsPage').then((m) => ({ default: m.OwnerOperationsPage })),
);
const LeadsPage = lazy(() =>
  import('./pages/owner/LeadsPage').then((m) => ({ default: m.LeadsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/owner/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const ClassesPage = lazy(() =>
  import('./pages/owner/ClassesPage').then((m) => ({ default: m.ClassesPage })),
);
const SubscriptionPage = lazy(() =>
  import('./pages/owner/SubscriptionPage').then((m) => ({ default: m.SubscriptionPage })),
);
const OwnerStorePage = lazy(() =>
  import('./pages/owner/OwnerStorePage').then((m) => ({ default: m.OwnerStorePage })),
);

const TrainerLayout = lazy(() =>
  import('./pages/trainer/TrainerLayout').then((m) => ({ default: m.TrainerLayout })),
);
const ClientsPage = lazy(() =>
  import('./pages/trainer/ClientsPage').then((m) => ({ default: m.ClientsPage })),
);
const AICoachPage = lazy(() =>
  import('./pages/trainer/AICoachPage').then((m) => ({ default: m.AICoachPage })),
);
const TrainerProfilePage = lazy(() =>
  import('./pages/trainer/TrainerPages').then((m) => ({ default: m.TrainerProfilePage })),
);
const TrainerSessionsPage = lazy(() =>
  import('./pages/trainer/TrainerPages').then((m) => ({ default: m.TrainerSessionsPage })),
);

const MemberLayout = lazy(() =>
  import('./pages/member/MemberLayout').then((m) => ({ default: m.MemberLayout })),
);
const WorkoutsPage = lazy(() =>
  import('./pages/member/WorkoutsPage').then((m) => ({ default: m.WorkoutsPage })),
);
const MemberClassesPage = lazy(() =>
  import('./pages/member/MemberClassesPage').then((m) => ({ default: m.MemberClassesPage })),
);
const MemberPassPage = lazy(() =>
  import('./pages/member/MemberPages').then((m) => ({ default: m.MemberPassPage })),
);
const MemberPlansPage = lazy(() =>
  import('./pages/member/MemberPages').then((m) => ({ default: m.MemberPlansPage })),
);
const MemberProfilePage = lazy(() =>
  import('./pages/member/MemberPages').then((m) => ({ default: m.MemberProfilePage })),
);
const MemberNutritionPage = lazy(() =>
  import('./pages/member/MemberNutritionPage').then((m) => ({ default: m.MemberNutritionPage })),
);
const MemberStorePage = lazy(() =>
  import('./pages/member/MemberStorePage').then((m) => ({ default: m.MemberStorePage })),
);

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] dark:bg-[#0B0F14] text-[#5A6778] dark:text-[#8B97A8]">
      <div className="glass-chrome rounded-2xl px-5 py-3.5 flex items-center gap-3 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-[#C6FF3D]" />
        <span>Loading Fixia GymOS...</span>
      </div>
    </div>
  );
}

const PUBLIC_MARKETING_PATHS = new Set([
  '/',
  '/features',
  '/for-gyms',
  '/portals',
  '/pricing',
  '/faq',
  '/contact',
  '/terms',
  '/privacy',
  '/refund-policy',
  '/verify-email',
  ...(import.meta.env.DEV ? ['/dev/kit'] : []),
]);

function MapsQuotaBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onQuota = () => setVisible(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-50 w-full bg-amber-500 text-[#0A0C10] px-4 py-2.5 shadow-md border-b border-amber-600 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <p className="truncate">
          Google Maps Platform quota limit reached on this key. Manual address entry remains active.
        </p>
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 underline font-bold shrink-0"
        >
          Quota Guide <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Dismiss Google Maps quota notice"
        className="p-1 rounded hover:bg-amber-600/30 shrink-0 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function AppRoutes() {
  const { pathname, search } = useLocation();
  const {
    firebaseUser,
    tenant,
    role,
    inspectTenantId,
    loading,
    needsOnboarding,
    needsEmailVerification,
    isDevPreviewSession,
  } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(search);
    const claim = params.get('claim')?.trim();
    if (claim && typeof window !== 'undefined') {
      sessionStorage.setItem('fixia_pending_claim_code', claim.toUpperCase());
    }
  }, [search]);

  useEffect(() => {
    if (firebaseUser) {
      setObservabilityUserContext({
        uid: firebaseUser.uid,
        role,
        tenantId: tenant?.id ?? null,
      });
    } else {
      setObservabilityUserContext(null);
    }
  }, [firebaseUser, role, tenant?.id]);

  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const isPublicMarketingRoute =
    PUBLIC_MARKETING_PATHS.has(normalizedPath) || normalizedPath.startsWith('/club/');

  if (loading && (!isPublicMarketingRoute || Boolean(firebaseUser) || isDevPreviewSession)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EEF2EF] dark:bg-[#080B0A] text-[#525E56] dark:text-[#9AA39C]">
        <div className="glass-chrome rounded-2xl px-5 py-3.5 flex items-center gap-3 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[#82CB15]" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  if ((!firebaseUser && !isDevPreviewSession) || needsEmailVerification) {
    if (needsEmailVerification) {
      return (
        <Routes>
          <Route element={<MarketingLayout />}>
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/refund-policy" element={<RefundPolicyPage />} />
          </Route>
          <Route path="/club/:slug" element={<PublicClubPage />} />
          {import.meta.env.DEV && <Route path="/dev/kit" element={<DevKitPage />} />}
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="*" element={<VerifyEmailPage />} />
        </Routes>
      );
    }

    const claimParam = new URLSearchParams(search).get('claim');
    const loginRedirectTarget = claimParam
      ? `/login?claim=${encodeURIComponent(claimParam)}`
      : '/login';

    return (
      <Routes>
        <Route
          element={
            <RouteErrorBoundary scope="Marketing & Legal" safeRoute="/" safeLabel="Home">
              <MarketingLayout />
            </RouteErrorBoundary>
          }
        >
          <Route path="/" element={<HomePage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/for-gyms" element={<PortalsPage />} />
          <Route path="/portals" element={<Navigate to="/for-gyms" replace />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
        </Route>
        <Route
          path="/club/:slug"
          element={
            <RouteErrorBoundary scope="Club Microsite" safeRoute="/" safeLabel="Home">
              <PublicClubPage />
            </RouteErrorBoundary>
          }
        />
        <Route
          path="/login"
          element={
            <RouteErrorBoundary scope="Sign In" safeRoute="/" safeLabel="Home">
              <AuthPage initialMode="signin" />
            </RouteErrorBoundary>
          }
        />
        <Route
          path="/signup"
          element={
            <RouteErrorBoundary scope="Sign Up" safeRoute="/" safeLabel="Home">
              <AuthPage initialMode="signup" />
            </RouteErrorBoundary>
          }
        />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        {import.meta.env.DEV && <Route path="/dev/kit" element={<DevKitPage />} />}
        <Route path="/owner/*" element={<Navigate to={loginRedirectTarget} replace />} />
        <Route path="/trainer/*" element={<Navigate to={loginRedirectTarget} replace />} />
        <Route path="/member/*" element={<Navigate to={loginRedirectTarget} replace />} />
        <Route path="/super-admin/*" element={<Navigate to={loginRedirectTarget} replace />} />
        <Route path="/onboarding" element={<Navigate to={loginRedirectTarget} replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  if (needsOnboarding || !role) {
    return (
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
        </Route>
        <Route path="/club/:slug" element={<PublicClubPage />} />
        <Route path="*" element={<OnboardingPage />} />
      </Routes>
    );
  }

  const workspaceMode = getTenantWorkspaceMode(tenant);
  if (
    role !== 'super_admin' &&
    (workspaceMode === 'suspended' || workspaceMode === 'subscription_blocked')
  ) {
    return (
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
        </Route>
        <Route path="/club/:slug" element={<PublicClubPage />} />
        <Route path="*" element={<SuspendedScreen />} />
      </Routes>
    );
  }

  const canAccessOwnerPortal =
    role === 'owner' ||
    role === 'manager' ||
    role === 'receptionist' ||
    (role === 'super_admin' && Boolean(inspectTenantId));

  const defaultRoute = getDefaultRouteForRole(role);

  return (
    <Routes>
      <Route element={<MarketingLayout />}>
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
      </Route>
      <Route path="/club/:slug" element={<PublicClubPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      {import.meta.env.DEV && <Route path="/dev/kit" element={<DevKitPage />} />}

      {role === 'super_admin' && (
        <Route
          path="/super-admin"
          element={
            <RouteErrorBoundary
              scope="Super Admin Portal"
              safeRoute="/super-admin/overview"
              safeLabel="Admin Overview"
            >
              <SuperAdminLayout />
            </RouteErrorBoundary>
          }
        >
          <Route index element={<Navigate to="/super-admin/overview" replace />} />
          <Route path="overview" element={<SuperAdminOverview />} />
          <Route path="tenants" element={<SuperAdminTenants />} />
          <Route path="tenants/:id" element={<SuperAdminTenantDetailPage />} />
          <Route path="billing" element={<SuperAdminBilling />} />
          <Route path="audit-log" element={<SuperAdminAuditLogPage />} />
          <Route path="settings" element={<SuperAdminSettings />} />
        </Route>
      )}

      {canAccessOwnerPortal && (
        <Route
          path="/owner"
          element={
            <RouteErrorBoundary
              scope="Gym Owner Portal"
              safeRoute="/owner/dashboard"
              safeLabel="Dashboard"
            >
              <OwnerLayout />
            </RouteErrorBoundary>
          }
        >
          <Route index element={<Navigate to="/owner/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="members" element={<MembersPage />} />
          <Route path="members/:id" element={<MemberDetailPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="finance" element={<OwnerFinancePage />} />
          <Route path="operations" element={<OwnerOperationsPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="store" element={<OwnerStorePage />} />
          <Route path="subscription" element={<SubscriptionPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      )}

      {role === 'trainer' && (
        <Route
          path="/trainer"
          element={
            <RouteErrorBoundary
              scope="Trainer Portal"
              safeRoute="/trainer/sessions"
              safeLabel="Sessions"
            >
              <TrainerLayout />
            </RouteErrorBoundary>
          }
        >
          <Route index element={<Navigate to="/trainer/sessions" replace />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="sessions" element={<TrainerSessionsPage />} />
          <Route path="ai-coach" element={<AICoachPage />} />
          <Route path="profile" element={<TrainerProfilePage />} />
        </Route>
      )}

      {role === 'member' && (
        <Route
          path="/member"
          element={
            <RouteErrorBoundary
              scope="Member Portal"
              safeRoute="/member/pass"
              safeLabel="My Pass"
            >
              <MemberLayout />
            </RouteErrorBoundary>
          }
        >
          <Route index element={<Navigate to="/member/pass" replace />} />
          <Route path="pass" element={<MemberPassPage />} />
          <Route path="classes" element={<MemberClassesPage />} />
          <Route path="workouts" element={<WorkoutsPage />} />
          <Route path="muscles" element={<WorkoutsPage initialSection="muscles" />} />
          <Route path="nutrition" element={<MemberNutritionPage />} />
          <Route path="store" element={<MemberStorePage />} />
          <Route path="plans" element={<MemberPlansPage />} />
          <Route path="profile" element={<MemberProfilePage />} />
        </Route>
      )}

      <Route path="*" element={<Navigate to={defaultRoute} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <PWAStatusProvider>
            <BrowserRouter>
              <AuthProvider>
                <MapsQuotaBanner />
                <Suspense fallback={<RouteFallback />}>
                  <AppRoutes />
                </Suspense>
              </AuthProvider>
            </BrowserRouter>
          </PWAStatusProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
