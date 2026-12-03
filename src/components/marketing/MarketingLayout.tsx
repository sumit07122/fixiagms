import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Dumbbell, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../ThemeToggle';
import { PWAInstallButton } from '../PWAInstallButton';
import { AuthCard } from '../auth/AuthCard';

export interface MarketingOutletContext {
  openAuthModal: (mode: 'signin' | 'signup', plan?: 'starter' | 'pro') => void;
}

const NAV_LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/portals', label: 'Portals' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
] as const;

export function MarketingLayout() {
  const { firebaseUser, needsEmailVerification } = useAuth();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'signin' | 'signup'>('signin');
  const [selectedPlanHint, setSelectedPlanHint] = useState<'starter' | 'pro' | null>(null);

  const isVerificationActive = Boolean(needsEmailVerification && firebaseUser);
  const isModalVisible = authModalOpen || isVerificationActive;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setMobileMenuOpen(false);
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

  const openAuthModal = (mode: 'signin' | 'signup', plan?: 'starter' | 'pro') => {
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
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      {/* Sticky Single-Row Top Bar (Brand | Nav Links | Primary CTA) */}
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 focus:outline-none"
          >
            <span className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
              FIXIA GymOS
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'text-sm font-medium transition-colors whitespace-nowrap shrink-0',
                    isActive
                      ? 'text-emerald-700 dark:text-lime-400 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50',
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
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden h-10 w-10 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-4 space-y-1 shadow-lg"
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                [
                  'block px-3 py-2.5 rounded-lg text-sm font-medium',
                  isActive
                    ? 'bg-emerald-50 dark:bg-zinc-900 text-emerald-700 dark:text-lime-400 font-semibold'
                    : 'text-zinc-700 dark:text-zinc-300',
                ].join(' ')
              }
            >
              Home
            </NavLink>
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'block px-3 py-2.5 rounded-lg text-sm font-medium',
                    isActive
                      ? 'bg-emerald-50 dark:bg-zinc-900 text-emerald-700 dark:text-lime-400 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'starter')}
                className="flex-1 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
              >
                Create Account
              </button>
              <PWAInstallButton compact />
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet context={{ openAuthModal } satisfies MarketingOutletContext} />
      </main>

      {/* Multi-column Clean SaaS Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display font-bold text-sm tracking-tight">
                FIXIA GymOS
              </span>
            </Link>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-sm">
              Multi-tenant gym management operating system for owners, trainers, and members with
              QR check-ins, GST invoices, WhatsApp reminders, and Gemini AI workout coaching.
            </p>
            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-xs">
            <p className="font-semibold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Product
            </p>
            <ul className="space-y-2 text-zinc-500 dark:text-zinc-400">
              <li>
                <Link to="/features" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/portals" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Role Portals
                </Link>
              </li>
              <li>
                <Link to="/pricing" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Pricing
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-xs">
            <p className="font-semibold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Support
            </p>
            <ul className="space-y-2 text-zinc-500 dark:text-zinc-400">
              <li>
                <Link to="/faq" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Setup FAQ
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Book Demo / Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-xs">
            <p className="font-semibold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Access
            </p>
            <ul className="space-y-2 text-zinc-500 dark:text-zinc-400">
              <li>
                <Link to="/login" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Workspace Sign In
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                  Register Gym or Join by Code
                </Link>
              </li>
            </ul>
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
            <div className="fixed inset-0" aria-hidden="true" onClick={closeAuthModal} />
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

            <AuthCard
              key={`${modalMode}-${selectedPlanHint ?? 'none'}`}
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
