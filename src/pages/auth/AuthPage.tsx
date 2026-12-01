import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Dumbbell,
  Loader2,
  Mail,
  MessageSquare,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../../components/ThemeToggle';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import heroGymFloorImg from '../../assets/images/hero_gym_floor_1796146269965.jpg';
import featureQrCheckinImg from '../../assets/images/feature_qr_checkin_1796146271864.jpg';
import featureAiCoachImg from '../../assets/images/feature_ai_coach_1796146271855.jpg';

function formatAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication -> Sign-in method). Use Google Sign-In or enable Email/Password.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing.';
  }
  return raw.replace(/^Firebase:\s*/i, '');
}

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: 'How do gym members connect to their existing profile when they sign in?',
    answer:
      'When a member signs in via Join Existing Gym using your Gym Code, FIXIA GymOS automatically matches their verified email or phone number against your member roster so their QR pass, renewal dates, and assigned workouts appear immediately.',
  },
  {
    question: 'What is included in the Starter ₹999/month plan vs Pro ₹2,499/month?',
    answer:
      'Starter supports up to 75 active members and 2 AI Coach workout plans per month—ideal for single-studio launches. Pro removes member and AI plan limits and unlocks full GST/tax invoice customization, Leads CRM, and WhatsApp renewal templates.',
  },
  {
    question: 'Does QR check-in prevent accidental double scans at the front desk?',
    answer:
      'Yes. Both the webcam QR scanner and manual front-desk check-in verify active membership expiry status and enforce a 2-hour duplicate check-in guard automatically.',
  },
  {
    question: 'Can trainers and members install the mobile portal like a native app?',
    answer:
      'Yes. FIXIA GymOS ships as an installable Progressive Web App (PWA) with offline Firestore persistence, separate mobile bottom-tab interfaces for trainers and members, and desktop consoles for gym owners.',
  },
];

export function AuthPage() {
  const {
    firebaseUser,
    needsEmailVerification,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedPlanHint, setSelectedPlanHint] = useState<'starter' | 'pro' | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const isVerificationActive = Boolean(needsEmailVerification && firebaseUser);
  const isModalVisible = authModalOpen || isVerificationActive;

  useEffect(() => {
    if (!isModalVisible || isVerificationActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalVisible, isVerificationActive]);

  const openAuthModal = (initialMode: 'signin' | 'signup', plan?: 'starter' | 'pro') => {
    setMode(initialMode);
    setSelectedPlanHint(plan ?? null);
    setError(null);
    setInfoMessage(null);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    if (isVerificationActive) return;
    setAuthModalOpen(false);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMessage(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password);
        setInfoMessage('Verification email sent. Please verify your inbox to continue.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      await resendVerificationEmail();
      setInfoMessage('A fresh verification link has been sent to your email.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const verified = await refreshVerificationStatus();
      if (!verified) {
        setInfoMessage('Email is still unverified. Click the link in your inbox, then check again.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      {/* Sticky Single-Row Top Bar (Brand | Nav Links | Primary CTA) */}
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 shrink-0 focus:outline-none"
          >
            <span className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
              FIXIA GymOS
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8">
            <a
              href="#features"
              className="text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              Portals
            </a>
            <a
              href="#pricing"
              className="text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
                Multi-Tenant Gym Operating System
              </p>
              <h1 className="font-display font-bold tracking-tight leading-[1.06] text-balance text-[clamp(2.25rem,4vw,3.5rem)] text-zinc-950 dark:text-zinc-50">
                Every member, check-in, GST invoice, and training plan in one workspace.
              </h1>
              <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-lg">
                Built for independent gyms and multi-branch strength studios. Run front-desk QR
                scanning, 1-click WhatsApp renewals, walk-in leads, and AI coaching across isolated
                tenant consoles.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'starter')}
                  className="h-12 px-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Start Free Workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#pricing"
                  className="h-12 px-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center transition-colors whitespace-nowrap"
                >
                  Compare Plans
                </a>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-3 gap-3 sm:gap-4">
                <div>
                  <p className="font-mono text-base sm:text-lg font-bold tabular-nums whitespace-nowrap text-zinc-950 dark:text-zinc-50">
                    4 Portals
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Owner · Trainer · Member
                  </p>
                </div>
                <div>
                  <p className="font-mono text-base sm:text-lg font-bold tabular-nums whitespace-nowrap text-zinc-950 dark:text-zinc-50">
                    QR Guard
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    2-hr duplicate block
                  </p>
                </div>
                <div>
                  <p className="font-mono text-base sm:text-lg font-bold tabular-nums whitespace-nowrap text-emerald-700 dark:text-lime-400">
                    ₹999/mo
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Starter · No lock-in
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-900 overflow-hidden shadow-xl">
                <div className="aspect-video w-full overflow-hidden bg-zinc-900">
                  <img
                    src={heroGymFloorImg}
                    alt="Modern strength and conditioning studio floor managed with FIXIA GymOS"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="px-5 py-3.5 bg-zinc-950 text-zinc-300 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-100">
                    FIXIA GymOS · Live Floor Operations
                  </span>
                  <span className="font-mono text-zinc-400">
                    Front Desk QR · GST Receipts · Offline PWA Ready
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Feature Showcase */}
        <section
          id="features"
          className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-16 lg:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
                Core Modules
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                Purpose-built tooling from front-desk scan to renewal receipt.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Feature 1 (7 cols) */}
              <article className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden flex flex-col justify-between">
                <div className="p-6 sm:p-8 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    <span>01 · FRONT DESK ACCESS</span>
                    <QrCode className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                    Webcam QR Check-In &amp; Auto-Expiry
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                    Members display their scannable pass in the mobile PWA. Reception scans via any
                    laptop or tablet webcam—verifying active status, blocking expired accounts, and
                    preventing duplicate entries within 2 hours.
                  </p>
                </div>
                <div className="aspect-[16/10] w-full overflow-hidden border-t border-zinc-200 dark:border-zinc-800 bg-zinc-900">
                  <img
                    src={featureQrCheckinImg}
                    alt="Member scanning digital QR membership pass at a gym reception desk"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>

              {/* Feature 2 (5 cols) */}
              <article className="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-50 p-6 sm:p-8 flex flex-col justify-between gap-8">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
                    <span>02 · BILLING &amp; GST</span>
                    <CreditCard className="h-4 w-4 text-lime-400" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                    Payments Ledger &amp; Printable Tax Invoices
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    Log UPI, Cash, or Card payments in one click. Automatically calculate GST/tax
                    breakdowns from your gym settings and print clean thermal or A4 receipts.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 font-mono text-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                    <span className="font-semibold text-zinc-100">TAX INVOICE · INV-2026-0108</span>
                    <span className="text-lime-400">PAID · UPI</span>
                  </div>
                  <div className="space-y-1.5 text-zinc-400">
                    <div className="flex justify-between">
                      <span>Quarterly Strength Pass (90d)</span>
                      <span className="tabular-nums text-zinc-200">₹5,508</span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST (18%) · GSTIN Verified</span>
                      <span className="tabular-nums text-zinc-200">₹991</span>
                    </div>
                  </div>
                  <div className="flex justify-between border-t border-zinc-800 pt-3 text-sm font-bold text-white">
                    <span>Grand Total</span>
                    <span className="tabular-nums text-lime-400">₹6,499</span>
                  </div>
                </div>
              </article>

              {/* Feature 3 (5 cols) */}
              <article className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-6 sm:p-8 flex flex-col justify-between gap-8">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    <span>03 · RETENTION &amp; LEADS</span>
                    <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                    1-Click WhatsApp Reminders &amp; Walk-In CRM
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Spot memberships expiring in the next 7 days and open a pre-filled WhatsApp
                    renewal message with the member&apos;s name, plan, and expiry date. Convert
                    walk-in trial leads straight into paid members.
                  </p>
                </div>

                <div className="space-y-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      New Inquiry · Instagram / Walk-In
                    </span>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">Stage 01</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      Trial Scheduled · Follow-Up Date
                    </span>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">Stage 02</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-emerald-700 dark:text-lime-400">
                      Converted &rarr; Auto-Created Member &amp; QR Pass
                    </span>
                    <span className="font-mono text-xs text-emerald-700 dark:text-lime-400">Done</span>
                  </div>
                </div>
              </article>

              {/* Feature 4 (7 cols) */}
              <article className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden flex flex-col justify-between">
                <div className="p-6 sm:p-8 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    <span>04 · TRAINER &amp; MEMBER PORTAL</span>
                    <Sparkles className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                    AI Workout &amp; Diet Coach for Trainers
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                    Trainers generate structured multi-day splits and Indian or global meal plans
                    tailored around injuries and calorie targets, then assign them directly to the
                    member&apos;s interactive workout checklist.
                  </p>
                </div>
                <div className="aspect-[16/10] w-full overflow-hidden border-t border-zinc-200 dark:border-zinc-800 bg-zinc-900">
                  <img
                    src={featureAiCoachImg}
                    alt="Strength coach reviewing an AI-generated workout split on a tablet with a gym member"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Workflow & 4-Role Architecture */}
        <section id="workflow" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
              Multi-Role Architecture
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              Dedicated interfaces for every role on your floor.
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              Every gym gets a unique Gym Code and strict tenant-scoped Firestore isolation. Staff
              and members automatically link to their roster profile upon sign-in.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
              <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">DESKTOP CONSOLE</p>
              <h3 className="text-lg font-bold">Gym Owner</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Live revenue KPIs, membership plans, member CRUD, GST receipts, WhatsApp reminders,
                and walk-in lead tracking.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
              <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">MOBILE PWA</p>
              <h3 className="text-lg font-bold">Floor Trainer</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Client roster, live floor check-ins, and AI Workout &amp; Diet Coach plan builder
                with WhatsApp plan sharing.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
              <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">MOBILE PWA</p>
              <h3 className="text-lg font-bold">Gym Member</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Auto-linked scannable QR entry pass, interactive exercise &amp; meal checklist, and
                full attendance and payment history.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
              <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">PLATFORM ADMIN</p>
              <h3 className="text-lg font-bold">SaaS Control</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Manage multi-tenant subscriptions, Starter vs Pro limits, and active/suspended gym
                states across the platform.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section
          id="pricing"
          className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-16 lg:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl mx-auto text-center space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
                Simple SaaS Pricing
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                Start lean, upgrade when your floor fills up.
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
                Transparent monthly plans billed per gym tenant. No per-check-in fees.
              </p>
            </div>

            <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* Starter Tier */}
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-8 flex flex-col justify-between gap-8">
                <div className="space-y-5">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Starter
                    </p>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-bold tabular-nums">₹999</span>
                      <span className="text-sm text-zinc-500 dark:text-zinc-400">/ month</span>
                    </div>
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                      For neighborhood gyms &amp; personal training studios launching digital
                      check-ins.
                    </p>
                  </div>

                  <ul className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-5">
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                      <span>Up to 75 active members</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                      <span>2 AI Coach workout &amp; diet plans / month</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                      <span>Webcam QR Pass scanner &amp; attendance log</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                      <span>Membership plans &amp; UPI / Cash payment ledger</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'starter')}
                  className="w-full h-11 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Start with Starter
                </button>
              </div>

              {/* Pro Tier */}
              <div className="rounded-2xl border-2 border-emerald-600 dark:border-lime-400 bg-zinc-950 text-zinc-50 p-8 flex flex-col justify-between gap-8 shadow-xl">
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-xs uppercase tracking-wider text-lime-400">
                        Pro
                      </p>
                      <span className="font-mono text-xs text-zinc-400">Full Operations Suite</span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-bold tabular-nums text-white">
                        ₹2,499
                      </span>
                      <span className="text-sm text-zinc-400">/ month</span>
                    </div>
                    <p className="mt-2 text-sm text-zinc-400">
                      For growing commercial gyms needing unlimited capacity, GST invoicing, and
                      AI coaching.
                    </p>
                  </div>

                  <ul className="space-y-3 text-sm text-zinc-200 border-t border-zinc-800 pt-5">
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                      <span>Unlimited active members</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                      <span>Unlimited Gemini AI Workout &amp; Diet plans</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                      <span>Printable GST / tax invoices &amp; custom GSTIN</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                      <span>Walk-in Leads CRM &amp; 1-click WhatsApp renewals</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'pro')}
                  className="w-full h-11 rounded-lg bg-lime-400 hover:bg-lime-300 text-zinc-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Start with Pro
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-8">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
              FAQ
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight">
              Common setup questions
            </h2>
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.question} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                  >
                    <span className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={[
                        'h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200',
                        isOpen ? 'rotate-180' : '',
                      ].join(' ')}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed pr-8">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom Conversion Banner */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h3 className="font-display text-2xl font-bold tracking-tight">
                Ready to move off spreadsheets?
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Create your gym workspace or sign in with an existing Gym Code in under a minute.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="h-11 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                Create Account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
            <span>FIXIA GymOS · Multi-Tenant Gym Operations Platform</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#features" className="hover:text-zinc-900 dark:hover:text-zinc-200">
              Features
            </a>
            <a href="#pricing" className="hover:text-zinc-900 dark:hover:text-zinc-200">
              Pricing
            </a>
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </footer>

      {/* Sign In / Create Account / Verification Modal */}
      {isModalVisible && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 backdrop-blur-xs"
        >
          {!isVerificationActive && (
            <div
              className="fixed inset-0"
              aria-hidden="true"
              onClick={closeAuthModal}
            />
          )}

          <div className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
            {!isVerificationActive && (
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close authentication modal"
                className="absolute top-4 right-4 h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {isVerificationActive && firebaseUser ? (
              <div className="space-y-5">
                <div className="h-11 w-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-lime-400 flex items-center justify-center">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 id="auth-modal-title" className="text-xl font-bold tracking-tight">
                    Verify your email address
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    We sent a verification link to{' '}
                    <span className="font-medium text-zinc-950 dark:text-zinc-100">
                      {firebaseUser.email}
                    </span>
                    . Verified email is required by Firestore security rules before creating or
                    joining a gym.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                  >
                    {error}
                  </div>
                )}
                {infoMessage && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300"
                  >
                    {infoMessage}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCheckVerification()}
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    I Verified My Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResendVerification()}
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 px-4 py-2.5 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Resend
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Use a different account
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1 pr-8">
                  <h2 id="auth-modal-title" className="text-2xl font-bold tracking-tight">
                    {mode === 'signin' ? 'Sign in to FIXIA GymOS' : 'Create your account'}
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {mode === 'signin'
                      ? 'Continue with Google or your email credentials.'
                      : selectedPlanHint === 'pro'
                        ? 'Create your account to launch on the Pro ₹2,499/mo tier.'
                        : 'Sign up to register your gym or join with a Gym Code.'}
                  </p>
                </div>

                {/* Mode switcher */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                    }}
                    className={[
                      'py-2 text-sm font-medium rounded-md transition-colors cursor-pointer',
                      mode === 'signin'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100',
                    ].join(' ')}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                    }}
                    className={[
                      'py-2 text-sm font-medium rounded-md transition-colors cursor-pointer',
                      mode === 'signup'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100',
                    ].join(' ')}
                  >
                    Create Account
                  </button>
                </div>

                {/* Google Sign-In button */}
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={googleLoading || submitting}
                  className="w-full h-11 inline-flex items-center justify-center gap-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-900 dark:text-zinc-100 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {googleLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
                      />
                    </svg>
                  )}
                  Continue with Google
                </button>

                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
                  <span className="px-3 text-xs text-zinc-500 dark:text-zinc-400">
                    or continue with email
                  </span>
                  <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                  >
                    {error}
                  </div>
                )}

                {infoMessage && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300"
                  >
                    {infoMessage}
                  </div>
                )}

                <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
                  {mode === 'signup' && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-name"
                        className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        maxLength={120}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Rohan Kulkarni"
                        className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-email"
                      className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@ironforge.in"
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-password"
                      className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || googleLoading}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>

                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 pt-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-lime-400 shrink-0" />
                  <span>Protected by Firebase Authentication &amp; tenant-scoped rules.</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
