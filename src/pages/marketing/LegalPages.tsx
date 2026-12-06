import { Link } from 'react-router-dom';
import { AlertTriangle, ShieldCheck } from 'lucide-react';

interface LegalShellProps {
  title: string;
  updated: string;
  children: React.ReactNode;
}

function PlaceholderTag({ label }: { label: string }) {
  return (
    <span className="inline-block rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
      [PLACEHOLDER: {label}]
    </span>
  );
}

function LegalShell({ title, updated, children }: LegalShellProps) {
  return (
    <section className="py-16 sm:py-20 bg-[#f8fafc] dark:bg-[#0a0c10]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-10 space-y-6">
          <div className="space-y-2 border-b border-zinc-200 dark:border-zinc-800 pb-6">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
              <ShieldCheck className="h-4 w-4" />
              Fixia GymOS Legal &amp; DPDP Compliance
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {title}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Last updated: {updated}</p>
          </div>

          <div
            data-testid="legal-placeholder-notice"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-start gap-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <strong>Legal Review Placeholder Notice:</strong> Highlighted{' '}
              <span className="font-mono font-semibold">[PLACEHOLDER: ...]</span> fields below
              mark statutory entity details, DPDP Grievance Officer contacts, and retention clauses
              that must be finalized and reviewed by qualified Indian legal counsel prior to
              commercial launch.
            </div>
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
            <Link to="/contact" className="hover:text-[#82cb15]">
              Contact &amp; Grievance Desk
            </Link>
            <div className="ml-auto flex items-center gap-4">
              <a
                href="tel:+917017936338"
                className="text-zinc-600 dark:text-zinc-300 hover:text-[#82cb15]"
              >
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
        These Terms of Service govern your use of <strong>Fixia GymOS</strong> operated by{' '}
        <PlaceholderTag label="LEGAL ENTITY NAME, e.g. FIXIA TECHNOLOGIES PRIVATE LIMITED" />{' '}
        (CIN: <PlaceholderTag label="CORPORATE IDENTIFICATION NUMBER" />, Registered Office:{' '}
        <PlaceholderTag label="REGISTERED OFFICE STREET, CITY, STATE, PIN" />
        ). By creating an account or onboarding a gym workspace, you agree to these terms.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        1. Subscriptions &amp; Pricing
      </h2>
      <p>
        Every new gym begins with a <strong>14-day free trial</strong>. Continuing after the trial
        requires a <strong>₹4,999 one-time onboarding fee</strong> (which includes assisted member
        import, custom setup, and your first 30 days of platform access), followed by a recurring
        plan starting at <strong>₹999/month (Starter)</strong> or{' '}
        <strong>₹2,499/month (Pro)</strong>. Tax treatment:{' '}
        <PlaceholderTag label="APPLICABLE GSTIN & SAC CODE CLAUSE" />.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        2. Gym Member Fees &amp; Direct UPI Collections
      </h2>
      <p>
        When a gym configures its own UPI ID (VPA) inside Fixia GymOS to collect membership
        renewals or gym store orders, member payments go directly from the member&apos;s UPI app to
        the gym&apos;s bank account. Fixia GymOS never holds member membership funds or charges
        transaction commissions on gym-to-member UPI transfers.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        3. Acceptable Use, Security &amp; Account Suspension
      </h2>
      <p>
        Gym owners are responsible for obtaining accurate member consent before sending WhatsApp
        renewal reminders. Submitting fabricated payment references (UTRs), attempting brute-force
        member claim attacks, or abusing platform APIs may result in workspace suspension.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        4. Google Maps Platform &amp; Location Features
      </h2>
      <p>
        Fixia GymOS integrates Google Maps Platform for gym address search, club discovery maps,
        and member club directions. By using map features inside Fixia GymOS, you agree to be bound
        by the{' '}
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

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        5. Governing Law &amp; Dispute Resolution
      </h2>
      <p>
        These Terms are governed by the laws of India, with exclusive jurisdiction vested in the
        courts at <PlaceholderTag label="CITY / HIGH COURT JURISDICTION" />.
      </p>
    </LegalShell>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy (DPDP Act, 2023)" updated="December 2026">
      <p>
        <strong>Fixia GymOS</strong>, operated by <PlaceholderTag label="LEGAL ENTITY NAME" />{' '}
        (&ldquo;Data Processor / Platform&rdquo;), respects the privacy of gym owners, trainers,
        and gym members in accordance with India&apos;s{' '}
        <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong>. Each fitness club acts
        as the primary Data Fiduciary for its enrolled members.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        1. Explicit Signup Consent (Location &amp; Health/Body Data)
      </h2>
      <p>
        At account creation, every user provides explicit, timestamped consent covering:
      </p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong>Optional Location Data:</strong> Front-desk manual check-in is the default. When
          a gym optionally enables foreground Digital Pass geofence verification, location
          coordinates are read only when you actively tap Check In/Check Out — we never perform
          silent background GPS tracking.
        </li>
        <li>
          <strong>Health &amp; Body Data:</strong> Weight, body fat percentage, 1RM strength logs,
          daily habits, workout routines, nutrition logs, and PAR-Q safety waivers entered by you
          or your assigned gym coach.
        </li>
      </ul>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        2. Multi-Tenant Data Isolation
      </h2>
      <p>
        Each gym&apos;s member roster, attendance records, fee invoices, leads, and workout charts
        are strictly isolated inside that gym&apos;s private tenant workspace. Other gyms can never
        view or access your personal records.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        3. Self-Service Data Export &amp; Account Deletion (Anonymization)
      </h2>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong>JSON Data Export:</strong> Signed-in members can download a complete machine-readable
          JSON copy of their account profile, consent timestamps, attendance history, body metrics,
          workouts, and payment receipts at any time from <strong>Member Profile → Privacy &amp; Data Rights</strong>.
        </li>
        <li>
          <strong>Account Deletion &amp; Statutory GST Retention:</strong> Deleting your account
          immediately anonymizes your personal identifiers (name, email, phone, address, emergency
          contact, and phone lookup index) to <strong>&ldquo;Deleted member&rdquo;</strong>. To
          comply with Indian GST and Income Tax record-keeping statutes (
          <PlaceholderTag label="LEGAL COUNSEL REVIEWED RETENTION PERIOD, e.g. 6–8 FINANCIAL YEARS" />
          ), historical GST invoices, UTR verification locks, and payment ledger entries are
          retained strictly under the anonymized label <strong>&ldquo;Deleted member&rdquo;</strong>.
        </li>
      </ul>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        4. Google Maps Platform Notice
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
        5. Data Protection / Grievance Officer (DPDP Redressal)
      </h2>
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 space-y-1.5 text-xs">
        <p>
          <strong>Officer Name:</strong> <PlaceholderTag label="GRIEVANCE OFFICER FULL NAME" />
        </p>
        <p>
          <strong>Grievance Email:</strong>{' '}
          <PlaceholderTag label="grievance@domain.in / dpo@domain.in" />
        </p>
        <p>
          <strong>Contact Phone:</strong> <PlaceholderTag label="+91 XXXXX XXXXX" />
        </p>
        <p>
          <strong>Postal Address:</strong>{' '}
          <PlaceholderTag label="REGISTERED OFFICE ADDRESS FOR DPDP NOTICES" />
        </p>
        <p>
          <strong>Response SLA:</strong>{' '}
          <PlaceholderTag label="ACKNOWLEDGEMENT & RESOLUTION TIMELINE PER DPDP RULES" />
        </p>
      </div>
    </LegalShell>
  );
}

export function RefundPolicyPage() {
  return (
    <LegalShell title="Refund & Cancellation Policy" updated="December 2026">
      <p>
        This policy applies to SaaS subscriptions billed by{' '}
        <PlaceholderTag label="LEGAL ENTITY NAME" /> (GSTIN:{' '}
        <PlaceholderTag label="ENTITY GSTIN OR EXEMPT STATUS" />) for Fixia GymOS. We offer a
        transparent <strong>14-day free trial</strong> so every gym owner can test member
        check-ins, WhatsApp alerts, trainer tools, and UPI invoicing before paying anything.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        1. Monthly Subscription Cancellation
      </h2>
      <p>
        There are no lock-in contracts. You can choose not to renew your monthly subscription at any
        time before the next billing cycle — you retain full access until your paid 30-day cycle
        ends, and you can export your member and GST ledger data cleanly.
      </p>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        2. Refund Eligibility &amp; Processing Timeline
      </h2>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          If a duplicate payment is debited or a technical charge occurs in error, 100% of the
          duplicate amount is refunded within <strong>5–7 business days</strong> to your original
          payment method.
        </li>
        <li>
          If you are unsatisfied within <strong>7 days</strong> of paying the ₹4,999 onboarding fee
          and assisted setup has not yet been completed, write to{' '}
          <PlaceholderTag label="BILLING ESCALATION EMAIL" /> (or{' '}
          <a href="mailto:support@fixia.in" className="text-[#65a30d] dark:text-[#82cb15] underline">
            support@fixia.in
          </a>
          ) with your order ID and UTR reference for review.
        </li>
        <li>
          Statutory credit note issuance:{' '}
          <PlaceholderTag label="GST CREDIT NOTE & REFUND ACCOUNTING CLAUSE" />.
        </li>
      </ul>

      <h2 className="text-lg font-bold text-zinc-950 dark:text-white pt-2">
        3. Member-to-Gym Fee Refunds
      </h2>
      <p>
        Membership fees and store purchases paid directly by gym members to a club&apos;s UPI ID or
        front desk are governed solely by that gym&apos;s own refund rules. Please contact your
        gym&apos;s front desk directly for member fee disputes.
      </p>
    </LegalShell>
  );
}
