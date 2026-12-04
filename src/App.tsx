import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthPage } from './pages/auth/AuthPage';
import { MarketingLayout } from './components/marketing/MarketingLayout';
import { HomePage } from './pages/marketing/HomePage';
import { FeaturesPage } from './pages/marketing/FeaturesPage';
import { PortalsPage } from './pages/marketing/PortalsPage';
import { PricingPage } from './pages/marketing/PricingPage';
import { FaqPage } from './pages/marketing/FaqPage';
import { ContactPage } from './pages/marketing/ContactPage';
import {
  PrivacyPage,
  RefundPolicyPage,
  TermsPage,
} from './pages/marketing/LegalPages';
import { OnboardingPage } from './pages/onboarding/OnboardingPage';
import { SuperAdminLayout } from './pages/super-admin/SuperAdminLayout';
import { SuperAdminOverview } from './pages/super-admin/SuperAdminOverview';
import { SuperAdminTenants } from './pages/super-admin/SuperAdminTenants';
import { SuperAdminBilling } from './pages/super-admin/SuperAdminBilling';
import { SuperAdminSettings } from './pages/super-admin/SuperAdminSettings';
import { OwnerLayout } from './pages/owner/OwnerLayout';
import { DashboardPage } from './pages/owner/DashboardPage';
import { PlansPage } from './pages/owner/PlansPage';
import { MembersPage } from './pages/owner/MembersPage';
import { AttendancePage } from './pages/owner/AttendancePage';
import { PaymentsPage } from './pages/owner/PaymentsPage';
import { LeadsPage } from './pages/owner/LeadsPage';
import { SettingsPage } from './pages/owner/SettingsPage';
import { ClassesPage } from './pages/owner/ClassesPage';
import { SubscriptionPage } from './pages/owner/SubscriptionPage';
import { TrainerLayout } from './pages/trainer/TrainerLayout';
import { ClientsPage } from './pages/trainer/ClientsPage';
import { AICoachPage } from './pages/trainer/AICoachPage';
import {
  TrainerProfilePage,
  TrainerSessionsPage,
} from './pages/trainer/TrainerPages';
import { MemberLayout } from './pages/member/MemberLayout';
import { WorkoutsPage } from './pages/member/WorkoutsPage';
import { MemberClassesPage } from './pages/member/MemberClassesPage';
import {
  MemberPassPage,
  MemberPlansPage,
  MemberProfilePage,
} from './pages/member/MemberPages';
import { getDefaultRouteForRole, isTenantAccessBlocked } from './utils/tenant';
import { SuspendedScreen } from './components/SuspendedScreen';

function AppRoutes() {
  const {
    firebaseUser,
    tenant,
    role,
    loading,
    needsOnboarding,
    needsEmailVerification,
    isDevPreviewSession,
  } = useAuth();

  if (loading) {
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
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
