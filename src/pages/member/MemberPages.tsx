import { useOutletContext } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import type { MemberOutletContext } from './MemberLayout';
import { formatCurrency } from '../../utils/tenant';
import { computeMemberValidity } from '../../utils/gymOperations';

export function MemberPassPage() {
  const { profile, tenant } = useAuth();
  const { memberRecord, isPreviewFallbackMember, loading } =
    useOutletContext<MemberOutletContext>();

  const gymName = tenant?.name || 'FIXIA Fitness Club';
  const memberName = memberRecord?.name || profile?.name || 'Member';
  const expiryDate = memberRecord?.expiryDate || '';
  const planName = memberRecord?.planName || 'Membership';
  const passToken =
    memberRecord?.qrCodeToken ||
    memberRecord?.id ||
    `${tenant?.slug || 'gym'}-${(profile?.uid || 'member').slice(0, 8)}`.toUpperCase();

  const validity = expiryDate
    ? computeMemberValidity(expiryDate, memberRecord?.status)
    : null;

  const statusLabel =
    validity?.category === 'pending'
      ? 'Pending Activation'
      : validity?.category === 'paused'
        ? 'Paused'
        : validity?.isExpired
          ? 'Expired'
          : validity?.isExpiringSoon
            ? 'Expiring Soon'
            : 'Active';

  return (
    <div className="space-y-5">
      {/* Hero Membership Card: Gym Name, Member Name, Active Status badge, Expiry Date, Scannable QR Pass */}
      <section className="rounded-2xl bg-zinc-950 text-zinc-50 border border-zinc-800 p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-lime-400 truncate">{gymName}</p>
            <h2 className="text-xl font-bold tracking-tight mt-0.5 truncate">{memberName}</h2>
            <p className="text-xs text-zinc-400 mt-0.5">{planName}</p>
          </div>

          <span
            className={[
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold shrink-0 border',
              validity?.isExpired
                ? 'bg-red-500/20 text-red-300 border-red-500/30'
                : validity?.isExpiringSoon ||
                    validity?.category === 'pending' ||
                    validity?.category === 'paused'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/20 text-lime-300 border-emerald-500/30',
            ].join(' ')}
          >
            {validity?.isExpired ||
            validity?.isExpiringSoon ||
            validity?.category === 'pending' ||
            validity?.category === 'paused' ? (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {statusLabel}
          </span>
        </div>

        {/* Real Scannable QR Check-in Code */}
        <div className="rounded-xl bg-white text-zinc-950 p-5 flex flex-col items-center justify-center gap-3">
          {loading ? (
            <div className="w-[180px] h-[180px] rounded-lg bg-zinc-100 animate-pulse" />
          ) : (
            <div
              data-testid="member-qr-code"
              aria-label="Member QR Check-in Code"
              className="p-2 rounded-lg bg-white"
            >
              <QRCodeCanvas
                value={passToken}
                size={172}
                level="M"
                bgColor="#ffffff"
                fgColor="#09090b"
              />
            </div>
          )}
          <p
            data-testid="member-qr-token"
            className="text-xs font-mono font-semibold text-zinc-700 tabular-nums"
          >
            {passToken}
          </p>
          <p className="text-[11px] text-zinc-500 text-center">
            Show this QR pass at the front desk scanner for instant check-in.
          </p>
        </div>

        <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs">
          <div>
            <p className="text-zinc-400">Valid Until</p>
            <p className="font-mono font-semibold text-sm text-zinc-100 tabular-nums mt-0.5">
              {expiryDate || 'Not set'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-zinc-400">Club Location</p>
            <p className="font-medium text-sm text-zinc-100 mt-0.5">
              {tenant?.city || 'Main Branch'}
            </p>
          </div>
        </div>
      </section>

      {validity?.category === 'pending' && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          Your member profile is registered with <span className="font-semibold">{gymName}</span>.
          Visit the front desk to assign a membership plan and activate QR check-ins.
        </div>
      )}

      {isPreviewFallbackMember && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
          Previewing pass for active gym member{' '}
          <span className="font-semibold">{memberName}</span>. Scan this QR token at the
          Owner Attendance desk to test live check-ins.
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-lime-400 shrink-0" />
        <span>Offline local cache keeps your membership pass available even without signal.</span>
      </div>
    </div>
  );
}

export function MemberPlansPage() {
  const { plans, loading } = useOutletContext<MemberOutletContext>();
  const activePlans = plans.filter((p) => p.isActive);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Membership Plans</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Available subscription options at your gym.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center text-sm text-zinc-500">
          Loading gym plans...
        </div>
      ) : activePlans.length > 0 ? (
        <div className="space-y-3">
          {activePlans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">{plan.name}</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                    {plan.durationDays} days
                  </p>
                </div>
                <span className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-lime-400">
                  {formatCurrency(plan.price, plan.currency)}
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {plan.description}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyStateCard
          icon={Layers}
          title="No plans published yet"
          description="Ask your gym front desk about upcoming membership packages."
          actionLabel="Refresh Plans"
          nextStepHint="Synced with tenants/{tenantId}/plans."
        />
      )}
    </div>
  );
}

export function MemberProfilePage() {
  const { profile, tenant, logout } = useAuth();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Profile</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Personal details and connected gym account.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Name</span>
          <span className="font-semibold truncate">{profile?.name || 'Member'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Email</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Gym</span>
          <span className="font-semibold truncate">{tenant?.name || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Currency</span>
          <span className="font-mono text-xs">{tenant?.currency || 'INR'}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign Out
      </button>
    </div>
  );
}
