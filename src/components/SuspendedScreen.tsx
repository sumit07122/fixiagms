import { useState } from 'react';
import { CreditCard, Dumbbell, LogOut, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { computeSubscriptionCheckoutAmount, isTenantAccessBlocked } from '../utils/tenant';
import { ThemeToggle } from './ThemeToggle';
import { RolePreviewSwitcher } from './RolePreviewSwitcher';
import { SaasCheckoutModal } from './billing/SaasCheckoutModal';

export function SuspendedScreen() {
  const { tenant, profile, realRole, logout } = useAuth();
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const access = isTenantAccessBlocked(tenant);
  const isBillingReason =
    access.reason === 'trial_expired' || access.reason === 'subscription_expired';
  const nextCharge = computeSubscriptionCheckoutAmount(tenant);

  return (
    <div
      data-testid="suspended-lockout-screen"
      className="min-h-screen flex flex-col bg-[#f8fafc] dark:bg-[#0a0c10] text-zinc-950 dark:text-zinc-50"
    >
      <header className="h-16 px-4 sm:px-8 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] flex items-center justify-center shrink-0">
            <Dumbbell className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm tracking-tight truncate">Fixia GMS</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {tenant?.name || 'Workspace Access Paused'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <RolePreviewSwitcher compact />
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <section className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-8 shadow-sm space-y-6">
          <div
            className={[
              'h-12 w-12 rounded-xl border flex items-center justify-center',
              isBillingReason
                ? 'bg-[#82cb15]/15 border-[#82cb15]/30 text-[#65a30d] dark:text-[#82cb15]'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400',
            ].join(' ')}
          >
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p
              className={[
                'text-xs font-semibold uppercase tracking-wider',
                isBillingReason
                  ? 'text-[#65a30d] dark:text-[#82cb15]'
                  : 'text-red-600 dark:text-red-400',
              ].join(' ')}
            >
              {access.reason === 'trial_expired'
                ? '14-Day Free Trial Completed'
                : access.reason === 'subscription_expired'
                  ? 'Monthly Renewal Due'
                  : 'Account Status · Suspended'}
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              {access.reason === 'trial_expired'
                ? 'Activate Fixia GMS to keep your gym live'
                : access.reason === 'subscription_expired'
                  ? 'Renew your Fixia GMS plan (₹999/mo)'
                  : 'Workspace Paused – Contact Fixia Support'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Access to{' '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {tenant?.name || 'this gym workspace'}
              </span>{' '}
              is currently paused.
              {isBillingReason
                ? realRole === 'owner'
                  ? nextCharge.paymentType === 'onboarding_and_month_1'
                    ? ' Complete the one-time ₹4,999 onboarding payment (includes Month 1 active, zero GST) to unlock your club immediately.'
                    : ' Pay your ₹999 monthly renewal (zero GST) via UPI or Cashfree to restore full access immediately.'
                  : ' Your gym owner needs to complete the subscription renewal to restore team and member access.'
                : ' Please contact support@fixia.in for account review and reactivation.'}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Gym Workspace</span>
              <span className="font-semibold truncate">{tenant?.name || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Gym Code</span>
              <span className="font-mono">{tenant?.slug || tenant?.id || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Signed in as</span>
              <span className="font-mono truncate">{profile?.email || '—'}</span>
            </div>
            {isBillingReason && realRole === 'owner' && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500 dark:text-zinc-400">Amount Due (No GST)</span>
                <span className="font-mono font-bold text-sm text-[#65a30d] dark:text-[#82cb15]">
                  ₹{nextCharge.amountInr.toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            {isBillingReason && realRole === 'owner' && tenant ? (
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="flex-1 h-11 px-4 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {nextCharge.paymentType === 'onboarding_and_month_1'
                  ? 'Activate Now (₹4,999)'
                  : 'Renew Plan (₹999/mo)'}
              </button>
            ) : (
              <a
                href="mailto:support@fixia.in?subject=Fixia%20GMS%20Workspace%20Support"
                className="flex-1 h-11 px-4 rounded-xl bg-[#0a0c10] dark:bg-[#82cb15] text-white dark:text-[#0a0c10] hover:opacity-90 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-opacity whitespace-nowrap"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Contact support@fixia.in
              </a>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="h-11 px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </section>
      </main>

      {tenant && (
        <SaasCheckoutModal
          open={checkoutOpen}
          tenant={tenant}
          onClose={() => setCheckoutOpen(false)}
          onSuccess={() => {
            setCheckoutOpen(false);
            window.location.reload();
          }}
        />
      )}
    </div>
  );
}
