import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Dumbbell,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CURRENCY_OPTIONS, MEMBER_CLAIM_POLICY, type CurrencyCode } from '../../types/schema';
import { normalizeSixDigitClaimCode } from '../../utils/privacyAndClaim';
import { getDefaultRouteForRole, slugifyGymName } from '../../utils/tenant';

type OnboardingStep = 'choose' | 'owner' | 'join' | 'claim';

export function OnboardingPage() {
  const {
    firebaseUser,
    registerNewGym,
    joinExistingGym,
    claimMemberWithCode,
    claimOwnerInvite,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialClaim = (() => {
    const param = searchParams.get('claim')?.trim();
    if (param) return param;
    if (typeof window === 'undefined') return '';
    try {
      return sessionStorage.getItem('fixia_pending_claim_code') || '';
    } catch {
      return '';
    }
  })();

  const [step, setStep] = useState<OnboardingStep>(initialClaim ? 'claim' : 'choose');
  const [gymName, setGymName] = useState('');
  const [city, setCity] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  const [gymCode, setGymCode] = useState('');
  const [joinRole, setJoinRole] = useState<'member' | 'trainer'>('member');
  const [memberJoinMode, setMemberJoinMode] = useState<'claim_code' | 'gym_phone'>('claim_code');
  const [memberClaimCode, setMemberClaimCode] = useState('');
  const [joinPhone, setJoinPhone] = useState('');
  const [trainerInviteCode, setTrainerInviteCode] = useState('');
  const [claimCode, setClaimCode] = useState(initialClaim.toUpperCase());
  const [dpdpConfirmed, setDpdpConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramClaim = searchParams.get('claim')?.trim();
    if (paramClaim) {
      try {
        sessionStorage.setItem('fixia_pending_claim_code', paramClaim.toUpperCase());
      } catch {
        // ignore storage quota/security errors
      }
      setClaimCode(paramClaim.toUpperCase());
      setStep('claim');
    }
  }, [searchParams]);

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
    if (joinRole === 'member' && !dpdpConfirmed) {
      setError('Please confirm DPDP consent for optional location check-in and health/body metrics.');
      return;
    }
    setSubmitting(true);
    try {
      if (joinRole === 'member' && memberJoinMode === 'claim_code') {
        await claimMemberWithCode({
          gymCode,
          claimCode: memberClaimCode,
          dpdpConsentAccepted: dpdpConfirmed,
        });
      } else {
        await joinExistingGym({
          gymCode: joinRole === 'member' ? gymCode : '',
          role: joinRole,
          phone: joinRole === 'member' ? joinPhone : undefined,
          inviteCode: joinRole === 'trainer' ? trainerInviteCode : undefined,
        });
      }
      navigate(getDefaultRouteForRole(joinRole), { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to join gym. Please verify your code.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await claimOwnerInvite(claimCode);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('fixia_pending_claim_code');
      }
      navigate(getDefaultRouteForRole('owner'), { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to claim gym ownership. Check your code.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF2EF] dark:bg-[#080B0A] fixia-ambient-canvas text-[#0A0C10] dark:text-[#F5F7F5]">
      <header className="sticky top-0 z-30 pt-safe px-3 sm:px-6 pt-2.5 pb-1">
        <div className="max-w-5xl mx-auto glass-chrome rounded-2xl h-14 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0">
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display font-bold text-base tracking-tight">Fixia GymOS</span>
          </div>

          <div className="flex items-center gap-3">
            {firebaseUser?.email && (
              <span className="hidden sm:inline text-xs text-[#525E56] dark:text-[#9AA39C]">
                {firebaseUser.email}
              </span>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-black/5 dark:bg-white/8 text-xs font-semibold text-[#0A0C10] dark:text-[#F5F7F5] hover:bg-black/10 dark:hover:bg-white/12 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
              Club Setup
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {step === 'choose'
                ? 'How will you use Fixia GMS?'
                : step === 'owner'
                  ? 'Start your 14-day free trial'
                  : step === 'claim'
                    ? 'Claim your provisioned gym workspace'
                    : 'Connect to an existing gym'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {step === 'choose'
                ? 'Launch a brand-new gym workspace, claim an onboarding team setup, or connect to your fitness club as a member or staff coach.'
                : step === 'owner'
                  ? 'Your private club workspace includes starter Monthly & Quarterly plans and every Fixia GMS tool free for 14 days.'
                  : step === 'claim'
                    ? 'Enter the owner claim code shared by Fixia Support to activate full owner permissions.'
                    : joinRole === 'trainer'
                      ? 'Enter the private single-use staff invite code generated by your gym owner.'
                      : 'Enter the Gym Code shared by your gym front desk to link your Smart Location attendance pass.'}
            </p>
          </div>

          {step === 'choose' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <button
                type="button"
                onClick={() => {
                  setStep('owner');
                  setError(null);
                }}
                className="group text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 hover:border-[#82cb15] transition-colors flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center">
                    <Building2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                      Register a New Gym
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Start your 14-day free trial immediately, get your shareable Gym Code, and set
                      up member plans in seconds.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#65a30d] dark:text-[#82cb15] group-hover:translate-x-0.5 transition-transform">
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('join');
                  setError(null);
                }}
                className="group text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 hover:border-[#82cb15] transition-colors flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center">
                    <Users className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                      Join Existing Gym
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Have a Gym Code or Staff Invite Code? Connect directly to your gym&apos;s
                      member pass or coaching/front-desk roster.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-[#82cb15] group-hover:translate-x-0.5 transition-all">
                  Member / Staff Code
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('claim');
                  setError(null);
                }}
                className="group text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 hover:border-[#82cb15] transition-colors flex flex-col justify-between gap-6 cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-lime-400 flex items-center justify-center">
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
                      Claim Pre-Built Gym
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Did our onboarding team import your members and pin your club location? Claim
                      ownership in 1 click.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-lime-400 group-hover:translate-x-0.5 transition-transform">
                  Claim Owner Invite
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            </div>
          )}

          {step === 'claim' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-8 space-y-6 max-w-xl">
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

              <form onSubmit={(e) => void handleClaimSubmit(e)} className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="owner-claim-code"
                    className="flex items-center gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    <KeyRound className="h-4 w-4 text-[#82cb15]" />
                    Owner Claim Code
                  </label>
                  <input
                    id="owner-claim-code"
                    type="text"
                    required
                    maxLength={40}
                    value={claimCode}
                    onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CLAIM-8X92KF"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                  />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Sign in with the email address on your onboarding invite to take immediate
                    ownership of your club, members, and location settings.
                  </p>
                </div>

                <div className="pt-2 flex justify-end border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 px-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        Claim Gym Workspace
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {step === 'owner' && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-8 space-y-6">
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
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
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
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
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
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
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
                    14-day free trial · ₹4,999 setup + ₹999/mo after (No GST)
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 px-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-8 space-y-6">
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
                <div className="space-y-2">
                  <span className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Join as
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {([
                      { id: 'member', label: 'Club Member' },
                      { id: 'trainer', label: 'Trainer / Manager / Desk' },
                    ] as const).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setJoinRole(option.id);
                          setError(null);
                        }}
                        className={[
                          'h-11 rounded-lg border text-sm font-semibold transition-colors cursor-pointer px-3',
                          joinRole === option.id
                            ? 'border-[#82cb15] bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800',
                        ].join(' ')}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                {joinRole === 'member' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => {
                          setMemberJoinMode('claim_code');
                          setError(null);
                        }}
                        className={[
                          'h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          memberJoinMode === 'claim_code'
                            ? 'bg-white dark:bg-[#12151c] text-zinc-950 dark:text-zinc-50 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400',
                        ].join(' ')}
                      >
                        6-Digit Claim Code
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMemberJoinMode('gym_phone');
                          setError(null);
                        }}
                        className={[
                          'h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          memberJoinMode === 'gym_phone'
                            ? 'bg-white dark:bg-[#12151c] text-zinc-950 dark:text-zinc-50 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400',
                        ].join(' ')}
                      >
                        Gym Code + Phone
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="join-gym-code"
                        className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Gym Code
                      </label>
                      <input
                        id="join-gym-code"
                        type="text"
                        required
                        maxLength={128}
                        value={gymCode}
                        onChange={(e) => setGymCode(e.target.value)}
                        placeholder="e.g. ironforge-bengaluru"
                        className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                      />
                    </div>

                    {memberJoinMode === 'claim_code' ? (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="member-claim-code"
                          className="flex items-center gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          <KeyRound className="h-4 w-4 text-[#82cb15]" />
                          6-Digit Front-Desk Claim Code
                        </label>
                        <input
                          id="member-claim-code"
                          data-testid="member-claim-code-input"
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={6}
                          value={memberClaimCode}
                          onChange={(e) =>
                            setMemberClaimCode(normalizeSixDigitClaimCode(e.target.value))
                          }
                          placeholder="e.g. 482910"
                          className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-base font-mono tracking-[0.28em] focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                        />
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Codes expire after {MEMBER_CLAIM_POLICY.expiryMinutes} minutes. After{' '}
                          {MEMBER_CLAIM_POLICY.maxAttempts} incorrect attempts, claiming locks for{' '}
                          {MEMBER_CLAIM_POLICY.lockoutMinutes} minutes.
                        </p>
                      </div>
                    ) : (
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
                          className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                        />
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          We match your email or phone to automatically connect your membership pass
                          and training plans.
                        </p>
                      </div>
                    )}

                    <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dpdpConfirmed}
                        onChange={(e) => setDpdpConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#82cb15] shrink-0"
                      />
                      <span>
                        I acknowledge DPDP consent for optional location check-in and health/body
                        metrics under the{' '}
                        <Link to="/privacy" className="text-[#65a30d] dark:text-[#82cb15] underline">
                          Privacy Policy
                        </Link>
                        .
                      </span>
                    </label>
                  </>
                ) : (
                  <div className="space-y-2">
                    <label
                      htmlFor="trainer-invite-code"
                      className="flex items-center gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      <KeyRound className="h-4 w-4 text-[#82cb15]" />
                      Staff / Trainer Invite Code
                    </label>
                    <input
                      id="trainer-invite-code"
                      type="text"
                      required
                      maxLength={40}
                      value={trainerInviteCode}
                      onChange={(e) => setTrainerInviteCode(e.target.value.toUpperCase())}
                      placeholder="e.g. TRN-4F8K9P or MGR-8A2C1D"
                      className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      For club security, staff access (Trainer, Manager, or Receptionist) requires a
                      single-use invite code created by your gym owner inside Settings.
                    </p>
                  </div>
                )}

                <div className="pt-2 flex justify-end border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 px-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        Connect to Gym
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
