import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { validateDpdpSignupConsent } from '../../utils/privacyAndClaim';

function formatAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled right now. Please continue with Google Sign-In.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found with this email address.';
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

interface AuthCardProps {
  initialMode?: 'signin' | 'signup';
  selectedPlanHint?: 'all_in_one' | 'starter' | 'growth' | 'pro' | null;
  headingId?: string;
}

export function AuthCard({
  initialMode = 'signin',
  selectedPlanHint = null,
  headingId = 'auth-card-title',
}: AuthCardProps) {
  const {
    firebaseUser,
    needsEmailVerification,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [dpdpConsentAccepted, setDpdpConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMessage(null);
    if (mode === 'signup') {
      const consentErr = validateDpdpSignupConsent({ accepted: dpdpConsentAccepted });
      if (consentErr) {
        setError(consentErr);
        return;
      }
    }
    setGoogleLoading(true);
    try {
      await signInWithGoogle({ dpdpConsentAccepted: mode === 'signup' ? dpdpConsentAccepted : undefined });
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

    if (mode === 'reset') {
      if (!email.trim()) {
        setError('Please enter your email address to receive a password reset link.');
        return;
      }
      setSubmitting(true);
      try {
        await sendPasswordReset(email);
        setInfoMessage(
          `Password reset link sent to ${email.trim()}. Check your inbox (and spam folder) to set a new password.`,
        );
      } catch (err) {
        setError(formatAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (mode === 'signup') {
      const consentErr = validateDpdpSignupConsent({ accepted: dpdpConsentAccepted });
      if (consentErr) {
        setError(consentErr);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password, dpdpConsentAccepted);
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
        setInfoMessage(
          'Email is still unverified. Click the link in your inbox, then check again.',
        );
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (needsEmailVerification && firebaseUser) {
    return (
      <div className="space-y-5">
        <div className="h-10 w-10 rounded-lg bg-[#82CB15]/15 text-[#446E0B] dark:text-[#82CB15] flex items-center justify-center">
          <Mail className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 id={headingId} className="font-display text-xl font-bold tracking-tight">
            Verify your email address
          </h2>
          <p className="text-sm text-[#525B55] dark:text-[#939D96]">
            We sent a verification link to{' '}
            <span className="font-medium text-[#0B0D0C] dark:text-[#F4F6F4]">
              {firebaseUser.email}
            </span>
            . Confirm your email address before creating or joining a gym workspace.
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
            className="rounded-lg border border-[#82CB15]/35 bg-[#82CB15]/10 px-3.5 py-2.5 text-sm text-[#446E0B] dark:text-[#82CB15]"
          >
            {infoMessage}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => void handleCheckVerification()}
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            I Verified My Email
          </button>
          <button
            type="button"
            onClick={() => void handleResendVerification()}
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-black/12 dark:border-white/12 px-4 py-2.5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className="h-4 w-4" />
            Resend
          </button>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="text-xs font-medium text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] cursor-pointer"
        >
          Use a different account
        </button>
      </div>
    );
  }

  if (mode === 'reset') {
    return (
      <div className="space-y-5">
        <div className="h-10 w-10 rounded-lg bg-[#82CB15]/15 text-[#446E0B] dark:text-[#82CB15] flex items-center justify-center">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 id={headingId} className="font-display text-2xl font-bold tracking-tight">
            Reset your password
          </h2>
          <p className="text-sm text-[#525B55] dark:text-[#939D96]">
            Enter your account email and we will send a password reset link.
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
            className="rounded-lg border border-[#82CB15]/35 bg-[#82CB15]/10 px-3.5 py-2.5 text-sm text-[#446E0B] dark:text-[#82CB15]"
          >
            {infoMessage}
          </div>
        )}

        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-email"
              className="block text-xs font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]"
            >
              Email Address
            </label>
            <input
              id="reset-email"
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@ironforge.in"
              className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0E0C] px-3.5 text-sm text-[#0B0D0C] dark:text-[#F4F6F4] placeholder:text-[#525B55]/60 dark:placeholder:text-[#939D96]/60 focus:outline-none focus:border-[#82CB15]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Send Reset Link</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError(null);
            setInfoMessage(null);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1 pr-6">
        <h2 id={headingId} className="font-display text-2xl font-bold tracking-tight">
          {mode === 'signin' ? 'Sign in to Fixia GymOS' : 'Create your account'}
        </h2>
        <p className="text-sm text-[#525B55] dark:text-[#939D96]">
          {mode === 'signin'
            ? 'Continue with Google or your club email credentials.'
            : selectedPlanHint
              ? 'Start your 14-day free trial — plans start at ₹999/mo (Starter), ₹1,499/mo (Growth), ₹2,500/mo (Pro).'
              : 'Launch a new gym workspace or join your club with a Gym Code.'}
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#ECEFE9] dark:bg-[#1A201D]">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError(null);
            setInfoMessage(null);
          }}
          className={[
            'py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap',
            mode === 'signin'
              ? 'bg-white dark:bg-[#0B0E0C] text-[#0B0D0C] dark:text-[#F4F6F4] shadow-xs'
              : 'text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4]',
          ].join(' ')}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setError(null);
            setInfoMessage(null);
          }}
          className={[
            'py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap',
            mode === 'signup'
              ? 'bg-white dark:bg-[#0B0E0C] text-[#0B0D0C] dark:text-[#F4F6F4] shadow-xs'
              : 'text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4]',
          ].join(' ')}
        >
          Create Account
        </button>
      </div>

      {/* Google Sign-In */}
      <button
        type="button"
        onClick={() => void handleGoogleSignIn()}
        disabled={googleLoading || submitting}
        className="w-full h-11 inline-flex items-center justify-center gap-3 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0E0C] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] text-sm font-semibold text-[#0B0D0C] dark:text-[#F4F6F4] transition-colors cursor-pointer disabled:opacity-60"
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
        <div className="flex-1 border-t border-black/10 dark:border-white/10" />
        <span className="px-3 text-xs text-[#525B55] dark:text-[#939D96]">
          or continue with email
        </span>
        <div className="flex-1 border-t border-black/10 dark:border-white/10" />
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
          className="rounded-lg border border-[#82CB15]/35 bg-[#82CB15]/10 px-3.5 py-2.5 text-sm text-[#446E0B] dark:text-[#82CB15]"
        >
          {infoMessage}
        </div>
      )}

      <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
        {mode === 'signup' && (
          <div className="space-y-1.5">
            <label
              htmlFor="auth-name"
              className="block text-xs font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]"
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
              className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0E0C] px-3.5 text-sm text-[#0B0D0C] dark:text-[#F4F6F4] placeholder:text-[#525B55]/60 dark:placeholder:text-[#939D96]/60 focus:outline-none focus:border-[#82CB15]"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="auth-email"
            className="block text-xs font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]"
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
            className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0E0C] px-3.5 text-sm text-[#0B0D0C] dark:text-[#F4F6F4] placeholder:text-[#525B55]/60 dark:placeholder:text-[#939D96]/60 focus:outline-none focus:border-[#82CB15]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]"
            >
              Password
            </label>
            {mode === 'signin' && (
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError(null);
                  setInfoMessage(null);
                }}
                className="text-xs font-semibold text-[#446E0B] dark:text-[#82CB15] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0E0C] pl-3.5 pr-11 text-sm text-[#0B0D0C] dark:text-[#F4F6F4] placeholder:text-[#525B55]/60 dark:placeholder:text-[#939D96]/60 focus:outline-none focus:border-[#82CB15]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-md flex items-center justify-center text-[#525B55] dark:text-[#939D96] hover:text-[#0B0D0C] dark:hover:text-[#F4F6F4] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mode === 'signup' && (
          <label
            htmlFor="dpdp-consent-checkbox"
            className="flex items-start gap-2.5 rounded-xl border border-black/10 dark:border-white/10 bg-[#F4F6F3] dark:bg-[#111512] p-3 cursor-pointer"
          >
            <input
              id="dpdp-consent-checkbox"
              data-testid="dpdp-consent-checkbox"
              type="checkbox"
              checked={dpdpConsentAccepted}
              onChange={(e) => {
                setDpdpConsentAccepted(e.target.checked);
                if (e.target.checked && error?.includes('DPDP')) {
                  setError(null);
                }
              }}
              className="mt-0.5 h-4 w-4 rounded border-black/25 dark:border-white/25 accent-[#82CB15] shrink-0 cursor-pointer"
            />
            <span className="text-xs leading-relaxed text-[#3F4843] dark:text-[#B4BEB8]">
              I consent under India&apos;s DPDP Act to the processing of my{' '}
              <strong className="text-[#0B0D0C] dark:text-[#F4F6F4]">
                optional location data
              </strong>{' '}
              (for foreground Digital Pass check-in when enabled by my club) and{' '}
              <strong className="text-[#0B0D0C] dark:text-[#F4F6F4]">
                health &amp; body data
              </strong>{' '}
              (body metrics, workouts, and PAR-Q), and agree to the{' '}
              <Link
                to="/privacy"
                className="font-semibold text-[#446E0B] dark:text-[#82CB15] hover:underline"
              >
                Privacy Policy
              </Link>{' '}
              and{' '}
              <Link
                to="/terms"
                className="font-semibold text-[#446E0B] dark:text-[#82CB15] hover:underline"
              >
                Terms of Service
              </Link>
              .
            </span>
          </label>
        )}

        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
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

      <div className="flex items-center gap-2 text-xs text-[#525B55] dark:text-[#939D96] pt-1">
        <ShieldCheck className="h-4 w-4 text-[#446E0B] dark:text-[#82CB15] shrink-0" />
        <span>Isolated club workspaces &amp; direct bank UPI settlements.</span>
      </div>
    </div>
  );
}
