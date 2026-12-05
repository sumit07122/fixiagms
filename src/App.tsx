import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { MarketingLayout } from './components/marketing/MarketingLayout';
import { HomePage } from './pages/marketing/HomePage';
import { getDefaultRouteForRole, isTenantAccessBlocked } from './utils/tenant';

const AuthPage = lazy(() =>
  import('./pages/auth/AuthPage').then((m) => ({ default: m.AuthPage })),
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
const AttendancePage = lazy(() =>
  import('./pages/owner/AttendancePage').then((m) => ({ default: m.AttendancePage })),
);
const PaymentsPage = lazy(() =>
  import('./pages/owner/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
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

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-[#0a0c10] text-zinc-700 dark:text-zinc-300">
      <div className="flex items-center gap-2.5 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-[#82cb15]" />
        <span>Loading Fixia GMS...</span>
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
]);

function AppRoutes() {
  const { pathname } = useLocation();
  const {
    firebaseUser,
    tenant,
    role,
    loading,
    needsOnboarding,
    needsEmailVerification,
    isDevPreviewSession,
  } = useAuth();

  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const isPublicMarketingRoute = PUBLIC_MARKETING_PATHS.has(normalizedPath);

  if (loading && (!isPublicMarketingRoute || Boolean(firebaseUser) || isDevPreviewSession)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-lime-400" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated or awaiting email verification
  if ((!firebaseUser && !isDevPreviewSession) || needsEmailVerification) {
    if (needsEmailVerification) {
      return (
        <Routes>
          <Route path="*" element={<AuthPage />} />
        </Routes>
      );
    }

    return (
      <Routes>
        <Route element={<MarketingLayout />}>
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
        <Route path="/login" element={<AuthPage initialMode="signin" />} />
        <Route path="/signup" element={<AuthPage initialMode="signup" />} />
        <Route path="/owner/*" element={<Navigate to="/login" replace />} />
        <Route path="/trainer/*" element={<Navigate to="/login" replace />} />
        <Route path="/member/*" element={<Navigate to="/login" replace />} />
        <Route path="/super-admin/*" element={<Navigate to="/login" replace />} />
        <Route path="/onboarding" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // First-time user without a Firestore users/{uid} document
  if (needsOnboarding || !role) {
    return (
      <Routes>
        <Route path="*" element={<OnboardingPage />} />
      </Routes>
    );
  }

  // Enforce subscription / suspension lockout for all gym roles except Super Admin
  if (role !== 'super_admin' && isTenantAccessBlocked(tenant).blocked) {
    return (
      <Routes>
        <Route path="*" element={<SuspendedScreen />} />
      </Routes>
    );
  }

  const defaultRoute = getDefaultRouteForRole(role);

  return (
    <Routes>
      {role === 'super_admin' && (
        <Route path="/super-admin" element={<SuperAdminLayout />}>
          <Route index element={<Navigate to="/super-admin/overview" replace />} />
          <Route path="overview" element={<SuperAdminOverview />} />
          <Route path="tenants" element={<SuperAdminTenants />} />
          <Route path="billing" element={<SuperAdminBilling />} />
          <Route path="settings" element={<SuperAdminSettings />} />
        </Route>
      )}

      {role === 'owner' && (
        <Route path="/owner" element={<OwnerLayout />}>
          <Route index element={<Navigate to="/owner/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="members" element={<MembersPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="subscription" element={<SubscriptionPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      )}

      {role === 'trainer' && (
        <Route path="/trainer" element={<TrainerLayout />}>
          <Route index element={<Navigate to="/trainer/sessions" replace />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="sessions" element={<TrainerSessionsPage />} />
          <Route path="ai-coach" element={<AICoachPage />} />
          <Route path="profile" element={<TrainerProfilePage />} />
        </Route>
      )}

      {role === 'member' && (
        <Route path="/member" element={<MemberLayout />}>
          <Route index element={<Navigate to="/member/pass" replace />} />
          <Route path="pass" element={<MemberPassPage />} />
          <Route path="classes" element={<MemberClassesPage />} />
          <Route path="workouts" element={<WorkoutsPage />} />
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
        <BrowserRouter>
          <AuthProvider>
            <Suspense fallback={<RouteFallback />}>
              <AppRoutes />
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
