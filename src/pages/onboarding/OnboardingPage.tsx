import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Dumbbell,
  Loader2,
  LogOut,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../../components/ThemeToggle';
import { CURRENCY_OPTIONS, type CurrencyCode } from '../../types/schema';
import { getDefaultRouteForRole, slugifyGymName } from '../../utils/tenant';

type OnboardingStep = 'choose' | 'owner' | 'join';

export function OnboardingPage() {
  const { firebaseUser, registerNewGym, joinExistingGym, logout } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<OnboardingStep>('choose');
  const [gymName, setGymName] = useState('');
  const [city, setCity] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  const [gymCode, setGymCode] = useState('');
  const [joinRole, setJoinRole] = useState<'member' | 'trainer'>('member');
  const [joinPhone, setJoinPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewSlug = gymName.trim().length >= 2 ? slugifyGymName(gymName) : 'your-gym-code';

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await registerNewGym({ name: gymName, city, currency });
      navigate(getDefaultRouteForRole('owner'), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register gym. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await joinExistingGym({
        gymCode,
        role: joinRole,
        phone: joinRole === 'member' ? joinPhone : undefined,
      });
      navigate(getDefaultRouteForRole(joinRole), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join gym. Please verify the code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <header className="h-16 px-4 sm:px-8 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
            <Dumbbell className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="font-display font-bold text-base tracking-tight">FIXIA GymOS</span>
        </div>

        <div className="flex items-center gap-3">
          {firebaseUser?.email && (
            <span className="hidden sm:inline text-xs text-zinc-500 dark:text-zinc-400">
              {firebaseUser.email}
            </span>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-3xl space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
              Workspace Setup
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {step === 'choose'
                ? 'How will you use FIXIA GymOS?'
                : step === 'owner'
                  ? 'Register your gym workspace'
                  : 'Join an existing gym'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {step === 'choose'
                ? 'Choose whether to launch a new multi-tenant gym workspace or connect to an existing club.'
                : step === 'owner'
                  ? 'We will provision your isolated Firestore tenant and seed Monthly and Quarterly plans automatically.'
                  : 'Enter the Gym Code (slug or tenant ID) shared by your gym owner to link your account.'}
            </p>
          </div>

          {step === 'choose' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <button
                type="button"
                onClick={() => {
                  setStep('owner');
                  setError(null);
                }}
                className="group text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-7 hover:border-emerald-500 dark:hover:border-lime-400 transition-colors flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-emerald-600/10 dark:bg-lime-400/15 text-emerald-700 dark:text-lime-400 flex items-center justify-center">
                    <Building2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                      Register a New Gym (Owner)
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Create your gym tenant, set your local currency, and auto-seed Monthly &amp;
                      Quarterly membership plans.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-lime-400 group-hover:translate-x-0.5 transition-transform">
                  Launch Gym Workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('join');
                  setError(null);
                }}
                className="group text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-7 hover:border-emerald-500 dark:hover:border-lime-400 transition-colors flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center">
                    <Users className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                      Join Existing Gym (Trainer / Member)
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Have a Gym Code from your fitness club? Link your Trainer or Member app
                      shell in seconds.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-700 dark:group-hover:text-lime-400 group-hover:translate-x-0.5 transition-all">
                  Enter Gym Code
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            </div>
          )}

          {step === 'owner' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-6">
              <button
                type="button"
                onClick={() => {
                  setStep('choose');
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to options
              </button>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="gym-name"
                    className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Gym Name
                  </label>
                  <input
                    id="gym-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    placeholder="IronForge Fitness Club"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Shareable Gym Code:{' '}
                    <span className="font-mono text-zinc-900 dark:text-zinc-200">
                      {previewSlug}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="gym-city"
                      className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      City
                    </label>
                    <input
                      id="gym-city"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Bengaluru"
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="gym-currency"
                      className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Currency
                    </label>
                    <select
                      id="gym-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {CURRENCY_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-zinc-200 dark:border-zinc-800">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Seeds 2 starter plans: Monthly &amp; Quarterly
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 px-6 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        Create Gym Workspace
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {step === 'join' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-6">
              <button
                type="button"
                onClick={() => {
                  setStep('choose');
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to options
              </button>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <form onSubmit={(e) => void handleJoinSubmit(e)} className="space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="join-gym-code"
                    className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Gym Code (Slug or Tenant ID)
                  </label>
                  <input
                    id="join-gym-code"
                    type="text"
                    required
                    maxLength={128}
                    value={gymCode}
                    onChange={(e) => setGymCode(e.target.value)}
                    placeholder="e.g. ironforge-fitness-club"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Join as
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {(['member', 'trainer'] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setJoinRole(option)}
                        className={[
                          'h-11 rounded-lg border text-sm font-semibold capitalize transition-colors cursor-pointer',
                          joinRole === option
                            ? 'border-emerald-600 dark:border-lime-400 bg-emerald-600/10 dark:bg-lime-400/15 text-emerald-800 dark:text-lime-300'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800',
                        ].join(' ')}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>

                {joinRole === 'member' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="join-phone"
                      className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Registered Phone Number (Optional)
                    </label>
                    <input
                      id="join-phone"
                      type="tel"
                      maxLength={30}
                      value={joinPhone}
                      onChange={(e) => setJoinPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      We match your verified email or phone to automatically connect your existing gym pass and AI workouts.
                    </p>
                  </div>
                )}

                <div className="pt-2 flex justify-end border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 px-6 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        Join Gym Workspace
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
