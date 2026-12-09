import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, Lock, Sparkles } from 'lucide-react';
import type { TenantFeatureFlags } from '../../types/schema';
import { PRO_ONLY_FEATURES } from '../../utils/tenant';
import { ActionButton, SolidPanel } from '../ui/LiquidGlass';

const FEATURE_META: Record<
  keyof TenantFeatureFlags,
  { title: string; subtitle: string; bullets: string[] }
> = {
  erpFinance: {
    title: 'Financial ERP, PT Payroll & EMI Ledger',
    subtitle: 'Included in Fixia GMS Growth (₹1,499/mo) and Pro Chain (₹2,500/mo).',
    bullets: [
      'Real-time expense P&L ledger and vendor tracking',
      'Automated trainer PT commission splits & payout statements',
      'Member installment (EMI) schedules and wallet ledger',
    ],
  },
  posStore: {
    title: 'Gym Store, Supplements & POS Pickup Desk',
    subtitle: 'Sell whey, creatine, gear & apparel with automated stock deduction.',
    bullets: [
      'Custom product categories and low-stock reorder alerts',
      'Member self-checkout via Gym Direct UPI or Pay at Desk',
      'Atomic UTR approval with server-side stock deduction',
    ],
  },
  multiBranch: {
    title: 'Multi-Branch Expansion & Cross-Club Pass',
    subtitle: 'Manage multiple gym locations with branch-specific geofence pins.',
    bullets: [
      'Dedicated branch GPS entrance & geofence radius',
      'Branch-level member & staff workspace isolation',
      'Unified multi-location revenue and attendance reporting',
    ],
  },
  biometricBridge: {
    title: 'Turnstile & Biometric Webhook Bridge',
    subtitle: 'Connect ZKTeco, ESSL, or QR turnstiles directly to Fixia attendance.',
    bullets: [
      'HMAC-verified turnstile webhook ingestion',
      'Automatic expired-pass door rejection',
      'Unified attendance audit across GPS, front desk, and hardware',
    ],
  },
  aiCoach: {
    title: 'Unlimited Smart AI Workout & Diet Coach',
    subtitle: 'Starter includes 2 AI plans/month. Upgrade to Pro for unlimited client plans.',
    bullets: [
      'Unlimited tailored workout splits and Indian nutrition macros',
      'Instant WhatsApp sharing and client mobile workout sync',
      'Reusable coaching template library across trainers',
    ],
  },
  geofenceAttendance: {
    title: 'Digital Pass GPS Geofence Check-In',
    subtitle: 'Upgrade your plan to unlock automated location-verified attendance.',
    bullets: [
      'Server-verified Haversine distance & GPS accuracy validation',
      'Configurable entrance radius per branch (50m–500m)',
    ],
  },
  publicMicrosite: {
    title: 'Public Club Microsite & Trial Lead Capture',
    subtitle: 'Upgrade your plan to publish your /club/:slug storefront.',
    bullets: [
      'Instant online membership showcase & Google Maps directions',
      'Direct trial lead capture into your Kanban CRM',
    ],
  },
  cashfreeAutoPay: {
    title: 'Automated SaaS AutoPay Billing',
    subtitle: 'Enable recurring subscription collection via Cashfree.',
    bullets: [
      'Zero-touch monthly renewal billing',
      'Automated webhook confirmation and GST receipts',
    ],
  },
};

export function ProFeatureGateCard({
  feature,
  canUpgrade = true,
  currentPlanLabel = 'Starter Plan',
}: {
  feature: keyof TenantFeatureFlags;
  canUpgrade?: boolean;
  currentPlanLabel?: string;
}) {
  const location = useLocation();
  const meta = FEATURE_META[feature];
  const isProFlag = (PRO_ONLY_FEATURES as ReadonlyArray<string>).includes(feature);

  return (
    <SolidPanel
      data-testid={`pro-gate-${feature}`}
      className="p-6 sm:p-8 border-[#C6FF3D]/30 bg-gradient-to-br from-[#C6FF3D]/8 via-transparent to-transparent"
    >
      <div className="max-w-2xl space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C6FF3D]/20 text-[#4D7C0F] dark:text-[#C6FF3D] text-xs font-bold">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          {isProFlag ? 'Pro Plan Feature' : 'Plan Upgrade Required'} · {currentPlanLabel}
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0A0C10] dark:text-[#F5F7FA]">
            {meta.title}
          </h2>
          <p className="text-sm text-[#525E56] dark:text-[#9AA39C]">{meta.subtitle}</p>
        </div>

        <ul className="space-y-2 pt-1">
          {meta.bullets.map((bullet) => (
            <li
              key={bullet}
              className="flex items-start gap-2 text-xs sm:text-sm text-[#1E2422] dark:text-[#D9E0DC]"
            >
              <Sparkles
                className="h-4 w-4 text-[#7FB000] dark:text-[#C6FF3D] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>

        {canUpgrade ? (
          <div className="pt-2">
            <Link to={`/owner/subscription${location.search}`}>
              <ActionButton variant="primary" size="md" icon={ArrowUpRight}>
                Upgrade to Fixia Pro
              </ActionButton>
            </Link>
          </div>
        ) : (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300 pt-1">
            Ask your gym owner to upgrade to Fixia Pro in Subscription Settings to unlock this module.
          </p>
        )}
      </div>
    </SolidPanel>
  );
}
