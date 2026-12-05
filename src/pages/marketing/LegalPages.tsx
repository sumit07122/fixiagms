import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

interface LegalShellProps {
  title: string;
  updated: string;
  children: React.ReactNode;
}

function LegalShell({ title, updated, children }: LegalShellProps) {
  return (
    <section className="py-16 sm:py-20 bg-[#f8fafc] dark:bg-[#0a0c10]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-10 space-y-6">
          <div className="space-y-2 border-b border-zinc-200 dark:border-zinc-800 pb-6">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
              <ShieldCheck className="h-4 w-4" />
              Fixia GMS Legal &amp; Compliance
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {title}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Last updated: {updated}</p>
          </div>
          <div className="space-y-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
            {children}
          </div>
          <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-4 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <Link to="/terms" className="hover:text-[#82cb15]">
              Terms of Service
            </Link>
            <Link to="/privacy" className="hover:text-[#82cb15]">
              Privacy Policy
            </Link>
            <Link to="/refund-policy" className="hover:text-[#82cb15]">
              Refund &amp; Cancellation Policy
            </Link>
            <div className="ml-auto flex items-center gap-4">
              <a href="tel:+917017936338" className="text-zinc-600 dark:text-zinc-300 hover:text-[#82cb15]">
                +91 70179 36338
              </a>
              <a href="mailto:support@fixia.in" className="text-[#65a30d] dark:text-[#82cb15]">
                support@fixia.in
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms of Service" updated="December 2026">
      <p>
        These Terms of Service govern your use of <strong>Fixia GMS (Gym Management System)</strong>{' '}
        (&ldquo;Fixia GMS&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;), software for fitness studios
        and gyms across India. By creating an account or onboarding a gym workspace, you agree to
        these terms.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        1. Subscriptions &amp; Pricing
      </h2>
      <p>
        Every new gym begins with a <strong>14-day free trial</strong>. Continuing after the trial
        requires a <strong>₹4,999 one-time onboarding fee</strong> (which includes assisted member
        import, custom setup, and your first 30 days of platform access), followed by a flat{' '}
        <strong>₹999 per month</strong> recurring fee. All Fixia GMS subscription prices are final
        with <strong>zero GST added</strong>.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        2. Gym Member Fees &amp; Direct UPI Collections
      </h2>
      <p>
        When a gym configures its own UPI ID (VPA) inside Fixia GMS to collect membership renewals,
        member payments go directly from the member&apos;s UPI app to the gym&apos;s bank account.
        Fixia GMS never holds member membership funds or charges transaction commissions on gym-to-member
        UPI transfers.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        3. Acceptable Use &amp; Account Suspension
      </h2>
      <p>
        Gym owners are responsible for accurate member consent before sending WhatsApp renewal
        messages. Submitting fabricated payment references (UTRs) or abusing platform APIs may result
        in workspace suspension. Contact{' '}
        <a href="mailto:support@fixia.in" className="text-[#65a30d] dark:text-[#82cb15] underline">
          support@fixia.in
        </a>{' '}
        for billing or compliance support.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        4. Google Maps Platform &amp; Location Features
      </h2>
      <p>
        Fixia GymOS integrates Google Maps Platform for gym address search, club discovery maps,
        and member club directions. By using map features inside Fixia GymOS, you
        agree to be bound by the{' '}
        <a
          href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#65a30d] dark:text-[#82cb15] underline"
        >
          Google Maps/Google Earth Additional Terms of Service
        </a>{' '}
        and the{' '}
        <a
          href="https://policies.google.com/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#65a30d] dark:text-[#82cb15] underline"
        >
          Google Privacy Policy
        </a>
        .
      </p>
    </LegalShell>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" updated="December 2026">
      <p>
        <strong>Fixia GMS (Gym Management System)</strong> respects the privacy of gym owners,
        trainers, and gym members. This policy explains what information we store and how it is kept
        private.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        1. Private Gym Workspaces
      </h2>
      <p>
        Each gym&apos;s member roster, attendance records, fee invoices, leads, and workout charts
        are strictly isolated inside that gym&apos;s private workspace. Other gyms using Fixia GMS
        can never see or access your club&apos;s members or revenue data.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        2. Data We Collect
      </h2>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Gym owner, trainer, and member names, email addresses, and phone numbers.</li>
        <li>Membership plans, payment receipts, UTR references, and attendance check-in/check-out times.</li>
        <li>
          Club address and map coordinates configured by gym owners solely for public club discovery
          and directions maps (we do not perform background GPS location tracking for attendance).
        </li>
        <li>
          Cloud SQL ERP accounting records (club expense ledgers, POS counter sales, EMI schedules,
          locker allocations, and equipment tickets) scoped strictly to each gym tenant.
        </li>
        <li>Fitness goals, body metrics, and assigned workout/nutrition plans created by gym coaches.</li>
      </ul>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        3. Google Maps Platform Notice
      </h2>
      <p>
        Club address autocomplete and directions maps are powered by Google Maps Platform. Use of
        embedded Google Maps features is subject to the{' '}
        <a
          href="https://policies.google.com/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#65a30d] dark:text-[#82cb15] underline"
        >
          Google Privacy Policy
        </a>{' '}
        and{' '}
        <a
          href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#65a30d] dark:text-[#82cb15] underline"
        >
          Google Maps End User Terms
        </a>
        .
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        4. Data Deletion &amp; Export
      </h2>
      <p>
        Gym owners can export member lists, GSTR-1 tax sheets, and payment statements anytime. To
        request permanent workspace removal, write to{' '}
        <a href="mailto:support@fixia.in" className="text-[#65a30d] dark:text-[#82cb15] underline">
          support@fixia.in
        </a>
        .
      </p>
    </LegalShell>
  );
}

export function RefundPolicyPage() {
  return (
    <LegalShell title="Refund & Cancellation Policy" updated="December 2026">
      <p>
        We offer a transparent <strong>14-day free trial</strong> so every gym owner can test
        member check-ins, WhatsApp alerts, trainer tools, and UPI invoicing before paying anything.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        1. Monthly Subscription Cancellation
      </h2>
      <p>
        There are no lock-in contracts. You can choose not to renew your ₹999/month subscription at
        any time before the next billing cycle — you retain full access until your paid 30-day cycle
        ends, and you can export your member data cleanly.
      </p>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        2. Refund Eligibility
      </h2>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          If a duplicate payment is debited or a technical charge occurs in error, 100% of the
          duplicate amount is refunded within 5–7 business days to your original payment method.
        </li>
        <li>
          If you are unsatisfied within 7 days of paying the ₹4,999 onboarding fee and assisted setup
          has not yet been completed, contact{' '}
          <a href="mailto:support@fixia.in" className="text-[#65a30d] dark:text-[#82cb15] underline">
            support@fixia.in
          </a>{' '}
          with your order ID / UTR for a full review.
        </li>
      </ul>
      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        3. Member-to-Gym Fee Refunds
      </h2>
      <p>
        Membership fees paid directly by members to a gym&apos;s UPI ID or front desk are governed
        by that specific gym&apos;s refund rules. Please contact your gym front desk directly.
      </p>
    </LegalShell>
  );
}
