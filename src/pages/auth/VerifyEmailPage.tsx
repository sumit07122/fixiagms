import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, LogOut, MailCheck, RefreshCw, Send } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { ActionButton, GlassCard } from '../../components/ui/LiquidGlass';

const RESEND_COOLDOWN_SECONDS = 30;

export function VerifyEmailPage() {
  const {
    firebaseUser,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();
  const navigate = useNavigate();

  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleResend = async () => {
    if (cooldown > 0 || sending) return;
    setSending(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await resendVerificationEmail();
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStatusMessage('Fresh verification link sent! Check your inbox and spam folder.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to resend verification email right now.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerified = async () => {
    setChecking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const verified = await refreshVerificationStatus();
      if (verified) {
        setStatusMessage('Email verified! Redirecting to your Fixia GymOS workspace...');
        navigate('/onboarding', { replace: true });
      } else {
        setErrorMessage(
          'Your email is not verified yet. Open the verification link in your inbox, then tap again.',
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not refresh verification status.',
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      data-testid="verify-email-page"
      className="min-h-screen flex items-center justify-center p-4 bg-[#F5F7FA] dark:bg-[#0B0F14] text-[#0B0F14] dark:text-[#F5F7FA]"
    >
      <GlassCard strong className="w-full max-w-md p-6 sm:p-8 space-y-6 text-center">
        <div className="flex justify-center">
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            className="h-16 w-16 rounded-2xl bg-[#C6FF3D]/15 border border-[#C6FF3D]/35 text-[#5B8500] dark:text-[#C6FF3D] flex items-center justify-center shadow-lg shadow-[#C6FF3D]/10"
          >
            <MailCheck className="h-8 w-8" />
          </motion.div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5B8500] dark:text-[#C6FF3D]">
            Account Security
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Verify your email to continue
          </h1>
          <p className="text-sm text-[#5A6778] dark:text-[#8B97A8] leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-mono font-semibold text-[#0B0F14] dark:text-[#F5F7FA]">
              {firebaseUser?.email || 'your email address'}
            </span>
            . Confirm it once to unlock gym onboarding and secure billing.
          </p>
        </div>

        {statusMessage && (
          <div className="rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-3.5 py-2.5 text-xs text-[#15803D] dark:text-[#22C55E] font-medium">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300 font-medium">
            {errorMessage}
          </div>
        )}

        <div className="space-y-2.5">
          <ActionButton
            variant="primary"
            size="lg"
            icon={checking ? RefreshCw : CheckCircle2}
            disabled={checking}
            onClick={() => void handleCheckVerified()}
            className="w-full"
          >
            {checking ? 'Checking Status...' : "I've Verified — Continue"}
          </ActionButton>

          <ActionButton
            variant="secondary"
            size="md"
            icon={Send}
            disabled={sending || cooldown > 0}
            onClick={() => void handleResend()}
            className="w-full"
          >
            {cooldown > 0
              ? `Resend Link in ${cooldown}s`
              : sending
                ? 'Sending Link...'
                : 'Resend Verification Email'}
          </ActionButton>
        </div>

        <div className="pt-4 border-t border-black/8 dark:border-white/10 flex items-center justify-between text-xs">
          <Link to="/login" className="text-[#5A6778] dark:text-[#8B97A8] hover:underline">
            ← Back to Sign In
          </Link>
          {firebaseUser && (
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
