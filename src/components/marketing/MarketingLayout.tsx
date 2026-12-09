import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Dumbbell, Menu, Phone, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../ThemeToggle';
import { AuthCard } from '../auth/AuthCard';
import { WhatsAppIcon } from '../WhatsAppIcon';

export interface MarketingOutletContext {
  openAuthModal: (mode: 'signin' | 'signup', plan?: 'all_in_one' | 'starter' | 'growth' | 'pro') => void;
}

const NAV_LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/for-gyms', label: 'For Gyms' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
] as const;

const ROUTE_SEO: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Fixia GMS — Gym Management Software for Fitness Clubs',
    description:
      'Manage gym memberships, QR reception check-ins, direct UPI renewals, WhatsApp alerts, group classes & trainer sessions for ₹4,999 setup + ₹999/mo.',
  },
  '/features': {
    title: 'Features — QR Check-In, Direct UPI & WhatsApp Alerts | Fixia GMS',
    description:
      'Explore zero-hardware QR check-ins, direct UPI fee collection, WhatsApp renewal alerts, seat-capped group classes, and trainer workout plans.',
  },
  '/for-gyms': {
    title: 'Owner, Trainer & Member Apps | Fixia GMS',
    description:
      'Dedicated portals for gym owners, personal trainers, and members — built to work seamlessly on desktop and mobile phones.',
  },
  '/pricing': {
    title: 'Pricing — ₹4,999 Setup + ₹999/mo Zero GST | Fixia GMS',
    description:
      'Transparent flat pricing with a 14-day free trial. ₹4,999 one-time onboarding fee (includes setup & Month 1), then ₹999/mo with Zero GST.',
  },
  '/faq': {
    title: 'Frequently Asked Questions | Fixia GMS',
    description:
      'Answers on Fixia GMS pricing, direct UPI bank payouts, CSV member import, trainer PT splits, and data security.',
  },
  '/contact': {
    title: 'Contact & Live Gym Demo | Fixia GMS',
    description:
      'Request a live demo or onboarding help for your gym. Email support@fixia.in or reach out directly via our team form.',
  },
  '/terms': {
    title: 'Terms of Service | Fixia GMS',
    description: 'Terms of Service for Fixia GMS Gym Management System.',
  },
  '/privacy': {
    title: 'Privacy Policy | Fixia GMS',
    description: 'Privacy Policy and data protection practices for Fixia GMS.',
  },
  '/refund-policy': {
    title: 'Refund & Cancellation Policy | Fixia GMS',
    description: 'Subscription cancellation and refund terms for Fixia GMS.',
  },
};

export function MarketingLayout() {
  const { firebaseUser, needsEmailVerification } = useAuth();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'signin' | 'signup'>('signin');
  const [selectedPlanHint, setSelectedPlanHint] = useState<
    'all_in_one' | 'starter' | 'growth' | 'pro' | null
  >(null);

  const isVerificationActive = Boolean(needsEmailVerification && firebaseUser);
  const isModalVisible = authModalOpen || isVerificationActive;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setMobileMenuOpen(false);

    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    const seo = ROUTE_SEO[normalized] ?? ROUTE_SEO['/'];
    document.title = seo.title;

    const canonicalUrl = `https://gms.fixia.in${normalized === '/' ? '/' : normalized}`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', seo.description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', seo.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', seo.description);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl);
  }, [pathname]);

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

  const openAuthModal = (
    mode: 'signin' | 'signup',
    plan?: 'all_in_one' | 'starter' | 'growth' | 'pro',
  ) => {
    setModalMode(mode);
    setSelectedPlanHint(plan ?? null);
    setMobileMenuOpen(false);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    if (isVerificationActive) return;
    setAuthModalOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF0F3] dark:bg-[#0B0D11] text-zinc-950 dark:text-zinc-50 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 right-0 h-96 w-96 rounded-full bg-[#D3F36B]/20 dark:bg-[#D3F36B]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-64 -left-24 h-80 w-80 rounded-full bg-[#BDB5F7]/22 dark:bg-[#BDB5F7]/10 blur-3xl"
      />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#D3F36B] focus:text-[#121316] focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/60 dark:border-white/10 bg-white/75 dark:bg-[#121316]/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-2.5 shrink-0 focus:outline-none">
            <span className="h-9 w-9 rounded-lg bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] flex items-center justify-center shrink-0">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="leading-none">
              <span className="font-display font-bold text-base tracking-tight whitespace-nowrap block">
                Fixia GMS
              </span>
              <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 tracking-wide">
                Gym Management System
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'text-sm font-medium transition-colors whitespace-nowrap shrink-0',
                    isActive
                      ? 'text-[#65a30d] dark:text-[#82cb15] font-semibold'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="hidden sm:inline-flex items-center justify-center h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="hidden sm:inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              Start Free Trial
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-4 py-4 space-y-2 shadow-xl">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  [
                    'block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 grid grid-cols-2 gap-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-900 dark:text-zinc-100 cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'all_in_one')}
                className="h-10 rounded-lg bg-[#82cb15] text-[#0a0c10] text-sm font-semibold cursor-pointer"
              >
                Start Free Trial
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        <Outlet context={{ openAuthModal } satisfies MarketingOutletContext} />
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0a0c10]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <Link to="/" className="flex items-center gap-2.5 w-fit">
                <span className="h-8 w-8 rounded-lg bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] flex items-center justify-center">
                  <Dumbbell className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-display font-bold text-base tracking-tight">Fixia GMS</span>
              </Link>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md leading-relaxed">
                Complete Gym Management System built for modern fitness clubs in India — member
                attendance, UPI fee collection, WhatsApp renewals, group classes &amp; trainer
                scheduling in one simple app.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                <a
                  href="mailto:support@fixia.in"
                  className="hover:text-[#65a30d] dark:hover:text-[#82cb15] transition-colors"
                >
                  support@fixia.in
                </a>
                <a
                  href="tel:+917017936338"
                  className="inline-flex items-center gap-1.5 hover:text-[#65a30d] dark:hover:text-[#82cb15] transition-colors"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  +91 70179 36338
                </a>
                <a
                  href="https://wa.me/917017936338?text=Hi%20Fixia%20GMS%20team%2C%20I%20would%20like%20a%20demo%20for%20my%20gym."
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#15803d] dark:text-[#25d366] hover:underline"
                >
                  <WhatsAppIcon className="h-3.5 w-3.5" />
                  WhatsApp Onboarding (+91 70179 36338)
                </a>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-zinc-950 dark:text-zinc-100">Product</p>
              <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
                {NAV_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="hover:text-zinc-950 dark:hover:text-white transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-semibold text-zinc-950 dark:text-zinc-100">Legal &amp; Billing</p>
              <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
                <li>
                  <Link to="/terms" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/refund-policy"
                    className="hover:text-zinc-950 dark:hover:text-white transition-colors"
                  >
                    Refund &amp; Cancellation
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            <p>© {new Date().getFullYear()} Fixia GMS (Gym Management System). All rights reserved.</p>
            <p>Flat ₹4,999 one-time setup + ₹999/mo · Zero GST · 14-day free trial</p>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Quick Chat */}
      <a
        href="https://wa.me/917017936338?text=Hi%20Fixia%20GMS%20team%2C%20I%20want%20to%20start%20my%2014-day%20free%20trial%20for%20my%20gym."
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp with Fixia GMS support at +91 70179 36338"
        className="fixed bottom-5 right-5 z-40 h-12 sm:h-11 px-3.5 sm:px-4 rounded-full bg-[#25d366] hover:bg-[#20bd5a] text-[#0a0c10] font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-xl shadow-[#25d366]/30 transition-transform hover:-translate-y-0.5"
      >
        <WhatsAppIcon className="h-5 w-5 shrink-0" />
        <span className="hidden sm:inline">WhatsApp Demo</span>
      </a>

      {/* Auth Modal */}
      {isModalVisible && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs overflow-y-auto"
          onClick={closeAuthModal}
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-8 shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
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
            <AuthCard
              initialMode={modalMode}
              selectedPlanHint={selectedPlanHint}
              headingId="auth-modal-title"
            />
          </div>
        </div>
      )}
    </div>
  );
}
