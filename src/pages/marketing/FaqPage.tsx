import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

interface FaqItem {
  category: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    category: 'Onboarding & Auto-Link',
    question: 'How do gym members connect to their existing profile when they sign in?',
    answer:
      'When a member signs in via Join Existing Gym using your Gym Code, FIXIA GymOS automatically matches their verified email or normalized 10-digit phone number against your member roster so their QR pass, renewal dates, and assigned workouts appear immediately.',
  },
  {
    category: 'Onboarding & Auto-Link',
    question: 'What happens if a walk-in signs up with our Gym Code before reception adds them?',
    answer:
      'FIXIA GymOS automatically creates a pending member profile under your tenant roster so reception can simply activate a membership plan and collect payment at the front desk.',
  },
  {
    category: 'Pricing & Quotas',
    question: 'What is included in the Starter ₹999/month plan vs Pro ₹2,499/month?',
    answer:
      'Starter supports up to 75 active members and 2 AI Coach workout plans per month—ideal for single-studio launches. Pro removes member and AI plan limits and unlocks full GST/tax invoice customization, Leads CRM, and WhatsApp renewal templates.',
  },
  {
    category: 'Operations & QR',
    question: 'Does QR check-in prevent accidental double scans at the front desk?',
    answer:
      'Yes. Both the webcam QR scanner and manual front-desk check-in verify active membership expiry status and enforce a 2-hour duplicate check-in guard automatically.',
  },
  {
    category: 'Offline & PWA',
    question: 'Can trainers and members install the mobile portal like a native app?',
    answer:
      'Yes. FIXIA GymOS ships as an installable Progressive Web App (PWA) with Workbox asset caching and offline Cloud Firestore persistence, so members can even open their QR pass and assigned workout checklist on Airplane Mode.',
  },
  {
    category: 'Billing & Security',
    question: 'Is each gym’s member and revenue data isolated from other gyms?',
    answer:
      'Yes. Every record lives inside tenants/{tenantId}/... subcollections enforced by default-deny Cloud Firestore security rules and verified-email authentication.',
  },
];

export function FaqPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 space-y-12">
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
          Setup &amp; Architecture FAQ
        </p>
        <h1 className="font-display font-bold tracking-tight leading-[1.08] text-balance text-[clamp(2rem,3.6vw,3rem)]">
          Frequently asked questions
        </h1>
        <p className="text-base text-zinc-600 dark:text-zinc-400">
          Everything owners, trainers, and members need to know before launching on gms.fixia.in.
        </p>
      </div>

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.question} className="py-5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full flex items-start justify-between gap-4 text-left cursor-pointer"
              >
                <div className="space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-lime-400">
                    {item.category}
                  </p>
                  <span className="block text-base font-semibold text-zinc-950 dark:text-zinc-50">
                    {item.question}
                  </span>
                </div>
                <ChevronDown
                  className={[
                    'h-4 w-4 shrink-0 mt-1 text-zinc-500 transition-transform duration-200',
                    isOpen ? 'rotate-180' : '',
                  ].join(' ')}
                  aria-hidden="true"
                />
              </button>
              {isOpen && (
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed pr-8">
                  {item.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <h2 className="text-lg font-bold">Still have questions about rollout or GST setup?</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Reach our onboarding team or launch a workspace immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/contact"
            className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-semibold inline-flex items-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Contact Support
          </Link>
          <button
            type="button"
            onClick={() => openAuthModal('signup', 'starter')}
            className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            Start Free
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
