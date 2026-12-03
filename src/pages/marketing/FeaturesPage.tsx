import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CreditCard,
  MessageSquare,
  QrCode,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';
import featureQrCheckinImg from '../../assets/images/feature_qr_checkin_1796146271864.jpg';
import featureAiCoachImg from '../../assets/images/feature_ai_coach_1796146271855.jpg';

const MODULES = [
  {
    code: '01',
    icon: QrCode,
    title: 'Webcam QR Check-In Scanner & 2-Hr Guard',
    summary:
      'Scan member QR passes directly from any reception webcam or enter a member name/phone manually.',
    points: [
      'Real-time verification against membership expiryDate',
      'Automatic 2-hour duplicate check-in lock prevents double scans',
      'Instant today-attendance feed scoped strictly to your tenantId',
    ],
  },
  {
    code: '02',
    icon: CalendarClock,
    title: 'Membership Plans & Auto-Expiry Engine',
    summary:
      'Create Monthly, Quarterly, Annual, or PT plans in your local currency with zero spreadsheet math.',
    points: [
      'Auto-computes expiryDate = startDate + plan.durationDays',
      'Dynamic Active, Expiring in 7 Days, and Expired status filters',
      '1-click pass renewal extending active passes cleanly',
    ],
  },
  {
    code: '03',
    icon: CreditCard,
    title: 'Payments Ledger & Printable GST Invoices',
    summary:
      'Track UPI, Cash, and Card transactions with customizable tax labels, GSTIN, and tax rates.',
    points: [
      'Monthly revenue totals and payment mode split cards',
      'Clean A4 & thermal-ready invoice modal with window.print() CSS',
      'Manual payment logging for walk-in renewals and PT add-ons',
    ],
  },
  {
    code: '04',
    icon: MessageSquare,
    title: '1-Click WhatsApp Renewal Reminders',
    summary:
      'Reach expiring and overdue members directly on WhatsApp without copying phone numbers.',
    points: [
      'Customizable templates using {name}, {gym}, {plan}, and {expiry}',
      'Works from both Dashboard Expiring Soon list and Member Drawer',
      'Tracks last reminder date so staff avoid double messaging',
    ],
  },
  {
    code: '05',
    icon: UserPlus,
    title: 'Walk-In & Trial Leads CRM',
    summary:
      'Capture gym floor walk-ins, Instagram inquiries, and referrals in a clean 4-stage pipeline.',
    points: [
      'Track stages: New Inquiry, Trial Scheduled, Follow-Up, Converted',
      'Follow-up date sorting and source attribution',
      'Convert warm leads straight into active members with QR passes',
    ],
  },
  {
    code: '06',
    icon: Sparkles,
    title: 'Gemini AI Workout & Diet Coach',
    summary:
      'Trainers generate structured training splits and Indian or global meal plans in seconds.',
    points: [
      'Accounts for age, weight, height, experience, diet & injuries',
      'Saves directly to Member App -> Workouts interactive checklist',
      '1-click WhatsApp workout & macro summary sharing',
    ],
  },
] as const;

export function FeaturesPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 space-y-16">
      <div className="max-w-3xl space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
          Platform Capabilities
        </p>
        <h1 className="font-display font-bold tracking-tight leading-[1.08] text-balance text-[clamp(2rem,3.6vw,3.25rem)]">
          Six operational modules replacing clipboards, Excel sheets, and disconnected apps.
        </h1>
        <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Every workflow inside FIXIA GymOS runs on tenant-isolated Cloud Firestore collections with
          offline local persistence and real-time sync between desktop and mobile staff.
        </p>
      </div>

      {/* Visual Spotlight Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-900">
            <img
              src={featureQrCheckinImg}
              alt="Front desk webcam QR code scanning"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-1.5">
            <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">FRONT DESK QR</p>
            <h2 className="text-lg font-bold">Instant pass verification at reception</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Members carry an always-available QR pass on their phone—even offline on Airplane Mode.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-900">
            <img
              src={featureAiCoachImg}
              alt="Trainer reviewing AI generated workout split with client"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-1.5">
            <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">TRAINER AI COACH</p>
            <h2 className="text-lg font-bold">Personalized training &amp; diet plans in seconds</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Server-side Gemini API structured JSON output guarantees clean sets, reps, rest times,
              and meal calories.
            </p>
          </div>
        </div>
      </div>

      {/* Detailed 6-Module Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <article
              key={mod.code}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-7 flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  <span>MODULE {mod.code}</span>
                  <Icon className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold tracking-tight">{mod.title}</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {mod.summary}
                </p>
              </div>
              <ul className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-4 text-xs text-zinc-600 dark:text-zinc-300">
                {mod.points.map((pt) => (
                  <li key={pt} className="leading-relaxed">
                    &bull; {pt}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      {/* CTA Strip */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-50 p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold tracking-tight">
            Ready to test these modules live?
          </h2>
          <p className="text-sm text-zinc-400">
            Launch your gym workspace on Starter or Pro and seed sample membership plans in seconds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/pricing"
            className="h-11 px-5 rounded-lg border border-zinc-700 hover:bg-zinc-900 text-sm font-semibold inline-flex items-center transition-colors whitespace-nowrap"
          >
            View Pricing
          </Link>
          <button
            type="button"
            onClick={() => openAuthModal('signup', 'pro')}
            className="h-11 px-5 rounded-lg bg-lime-400 hover:bg-lime-300 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            Start Free Workspace
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
