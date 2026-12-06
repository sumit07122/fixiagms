import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AuthCard } from '../auth/AuthCard';

export interface MarketingOutletContext {
  openAuthModal: (mode: 'signin' | 'signup', plan?: 'all_in_one' | 'starter' | 'pro') => void;
}

const NAV_LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/for-gyms', label: 'Portals' },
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
      'Dedicated portals for gym owners, personal trainers, and members — built for desktop, tablet, and installable mobile PWA.',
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
  const [selectedPlanHint, setSelectedPlanHint] = useState<'all_in_one' | 'starter' | 'pro' | null>(
    null,
  );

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
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute('content', seo.description);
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
    <div className="min-h-screen flex flex-col bg-[#F4F5F2] dark:bg-[#080A09] text-[#0B0D0C] dark:text-[#F4F6F4]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#82CB15] focus:text-[#080A09] focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Strict 3-Zone Top Bar Contract: [1-line Brand Wordmark] — [5 single-line nav links] — [1 primary action] */}
      <header className="sticky top-0 z-40 border-b border-black/[0.08] dark:border-white/[0.08] bg-[#F4F5F2]/90 dark:bg-[#080A09]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-[#0B0D0C] dark:text-[#F4F6F4] whitespace-nowrap shrink-0 focus:outline-none"
          >
            Fixia GymOS
          </Link>

          {/* Zone 2: 5 clean single-line text navigation links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'text-sm font-medium transition-colors whitespace-nowrap shrink-0 underline-offset-8',
                    isActive
                      ? 'text-[#0B0D0C] dark:text-[#F4F6F4] underline decoration-[#82CB15] decoration-2'
                      : 'text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] hover:underline',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="px-4 py-2 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Start Free Trial
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden h-9 w-9 rounded-lg border border-black/10 dark:border-white/10 flex items-center justify-center text-[#0B0D0C] dark:text-[#F4F6F4] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Sheet */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-black/[0.08] dark:border-white/[0.08] bg-[#F4F5F2] dark:bg-[#0B0E0C] px-4 py-4 space-y-1.5">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  [
                    'block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#82CB15] text-[#080A09] font-semibold'
                      : 'text-[#0B0D0C] dark:text-[#F4F6F4] hover:bg-black/5 dark:hover:bg-white/5',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-3 mt-2 border-t border-black/[0.08] dark:border-white/[0.08] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="h-10 rounded-lg border border-black/12 dark:border-white/12 text-sm font-medium text-[#0B0D0C] dark:text-[#F4F6F4] cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'all_in_one')}
                className="h-10 rounded-lg bg-[#82CB15] text-[#080A09] text-sm font-semibold cursor-pointer"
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

      {/* Quiet Architectural Footer */}
      <footer className="border-t border-black/[0.09] dark:border-white/[0.09] bg-[#ECEFE9] dark:bg-[#080A09]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-3">
              <Link
                to="/"
                className="font-display font-bold text-lg tracking-tight text-[#0B0D0C] dark:text-[#F4F6F4] block w-fit"
              >
                Fixia GymOS
              </Link>
              <p className="text-sm text-[#525B55] dark:text-[#939D96] max-w-sm leading-relaxed">
                Operating system for independent gyms and strength clubs across India. Direct bank
                UPI renewals, live floor attendance, trainer PT splits, and member workout tracking.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525B55] dark:text-[#939D96]">
                <a
                  href="mailto:support@fixia.in"
                  className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] underline-offset-4 hover:underline"
                >
                  support@fixia.in
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="tel:+917017936338"
                  className="font-mono hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] underline-offset-4 hover:underline tabular-nums"
                >
                  +91 70179 36338
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="https://wa.me/917017936338?text=Hi%20Fixia%20GymOS%20team%2C%20I%20would%20like%20a%20demo%20for%20my%20gym."
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] underline-offset-4 hover:underline"
                >
                  WhatsApp Desk
                </a>
              </div>
            </div>

            <div className="md:col-span-3 space-y-2.5 text-sm">
              <p className="font-display font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]">
                Platform
              </p>
              <ul className="space-y-2 text-[#525B55] dark:text-[#939D96]">
                {NAV_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-2 space-y-2.5 text-sm">
              <p className="font-display font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]">
                Workspace
              </p>
              <ul className="space-y-2 text-[#525B55] dark:text-[#939D96]">
                <li>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signin')}
                    className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] transition-colors cursor-pointer"
                  >
                    Sign In
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup', 'all_in_one')}
                    className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] transition-colors cursor-pointer"
                  >
                    Start 14-Day Trial
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-2.5 text-sm">
              <p className="font-display font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]">
                Legal
              </p>
              <ul className="space-y-2 text-[#525B55] dark:text-[#939D96]">
                <li>
                  <Link
                    to="/terms"
                    className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] transition-colors"
                  >
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link
                    to="/privacy"
                    className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] transition-colors"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    to="/refund-policy"
                    className="hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] transition-colors"
                  >
                    Refund Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#525B55] dark:text-[#939D96]">
            <p>© {new Date().getFullYear()} Fixia GymOS. Built for Indian fitness clubs.</p>
            <p className="font-mono tabular-nums">
              ₹4,999 setup (incl. Month 1) · ₹999/mo · Zero GST
            </p>
          </div>
        </div>
      </footer>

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
            className="relative w-full max-w-md rounded-xl border border-black/12 dark:border-white/12 bg-white dark:bg-[#111513] p-6 sm:p-8 shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {!isVerificationActive && (
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close authentication modal"
                className="absolute top-4 right-4 h-9 w-9 rounded-lg inline-flex items-center justify-center text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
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
