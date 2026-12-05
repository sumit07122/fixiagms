import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Dumbbell, Menu, Phone, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AuthCard } from '../auth/AuthCard';
import { WhatsAppIcon } from '../WhatsAppIcon';

export interface MarketingOutletContext {
  openAuthModal: (mode: 'signin' | 'signup', plan?: 'all_in_one' | 'starter' | 'pro') => void;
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
    title: 'Fixia GymOS — Modern Gym Management Operating System',
    description:
      'Manage gym memberships, Gym Pulse attendance analytics, Renewal Radar, direct UPI renewals, group classes & trainer sessions for ₹4,999 setup + ₹999/mo.',
  },
  '/features': {
    title: 'Features — Gym Pulse, Renewal Radar, Direct UPI & Member 360 | Fixia GymOS',
    description:
      'Explore front-desk & digital pass check-ins, Renewal Radar, Member 360 profiles, direct UPI fee collection, seat-capped group classes, and trainer workout plans.',
  },
  '/for-gyms': {
    title: 'Owner, Trainer & Member Apps | Fixia GymOS',
    description:
      'Dedicated Liquid Glass portals for gym owners, personal trainers, and members — built for desktop, tablet, and installable mobile PWA.',
  },
  '/pricing': {
    title: 'Pricing — ₹4,999 Setup + ₹999/mo Zero GST | Fixia GymOS',
    description:
      'Transparent flat pricing with a 14-day free trial. ₹4,999 one-time onboarding fee (includes setup & Month 1), then ₹999/mo with Zero GST.',
  },
  '/faq': {
    title: 'Frequently Asked Questions | Fixia GymOS',
    description:
      'Answers on Fixia GymOS pricing, direct UPI bank payouts, CSV member import, trainer PT splits, and data security.',
  },
  '/contact': {
    title: 'Contact & Live Gym Demo | Fixia GymOS',
    description:
      'Request a live demo or onboarding help for your gym. Email support@fixia.in or reach out directly via our team form.',
  },
  '/terms': {
    title: 'Terms of Service | Fixia GymOS',
    description: 'Terms of Service for Fixia GymOS Gym Management System.',
  },
  '/privacy': {
    title: 'Privacy Policy | Fixia GymOS',
    description: 'Privacy Policy and data protection practices for Fixia GymOS.',
  },
  '/refund-policy': {
    title: 'Refund & Cancellation Policy | Fixia GymOS',
    description: 'Subscription cancellation and refund terms for Fixia GymOS.',
  },
};

export function MarketingLayout() {
  const { firebaseUser, needsEmailVerification } = useAuth();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'signin' | 'signup'>('signin');
  const [selectedPlanHint, setSelectedPlanHint] = useState<'all_in_one' | 'starter' | 'pro' | null>(null);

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
    plan?: 'all_in_one' | 'starter' | 'pro',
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
    <div className="min-h-screen flex flex-col bg-[#EEF2EF] dark:bg-[#080B0A] text-[#0A0C10] dark:text-[#F5F7F5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#82CB15] focus:text-[#0A0C10] focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Floating Liquid Glass Navbar */}
      <header className="sticky top-0 z-40 pt-safe px-3 sm:px-5 pt-2.5 pb-1">
        <div className="max-w-7xl mx-auto glass-chrome rounded-2xl h-15 px-3.5 sm:px-5 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0 focus:outline-none">
            <span className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0 shadow-sm shadow-[#82CB15]/25">
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="leading-none">
              <span className="font-display font-bold text-base tracking-tight whitespace-nowrap block">
                Fixia GymOS
              </span>
              <span className="text-[10px] font-medium text-[#525E56] dark:text-[#9AA39C] tracking-wide">
                Fitness Operating System
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'text-sm font-medium transition-colors whitespace-nowrap shrink-0',
                    isActive
                      ? 'text-[#4D7C0F] dark:text-[#82CB15] font-semibold'
                      : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="hidden sm:inline-flex items-center justify-center h-9 px-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm font-semibold text-[#0A0C10] dark:text-[#F5F7F5] hover:border-[#82CB15]/45 transition-colors cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="hidden sm:inline-flex items-center justify-center h-9 px-4 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm shadow-[#82CB15]/25"
            >
              Start Free Trial
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 flex items-center justify-center text-[#0A0C10] dark:text-[#F5F7F5] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Liquid Glass Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden max-w-7xl mx-auto mt-2 glass-chrome-strong rounded-2xl px-4 py-4 space-y-2">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  [
                    'block px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-[#82CB15] text-[#0A0C10]'
                      : 'text-[#0A0C10] dark:text-[#F5F7F5] hover:bg-black/5 dark:hover:bg-white/8',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2.5 grid grid-cols-2 gap-2 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="h-10 rounded-xl bg-black/5 dark:bg-white/8 text-sm font-semibold text-[#0A0C10] dark:text-[#F5F7F5] cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'all_in_one')}
                className="h-10 rounded-xl bg-[#82CB15] text-[#0A0C10] text-sm font-bold cursor-pointer"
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
