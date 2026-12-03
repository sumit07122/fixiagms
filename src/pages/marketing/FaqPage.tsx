import { useState } from 'react';
import { ChevronDown, ArrowRight } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const FAQ_ITEMS = [
  {
    q: 'How does the pricing work? Is there any GST on top?',
    a: 'Every gym starts with a free 14-day trial. After the trial, there is a one-time onboarding fee of ₹4,999 (includes guided setup, Excel member import, and your first 30 days active), followed by a flat ₹999/month. Zero GST and zero hidden per-member charges.',
  },
  {
    q: 'How do my gym members pay me membership fees online?',
    a: 'Simply enter your gym UPI ID (for example yourgym@okicici) inside Settings. Members see an instant Pay via UPI QR code right inside their Fixia GMS Member app, submit their 12-digit UTR number, and you approve it in one click so money lands directly in your bank account.',
  },
  {
    q: 'Do I need to buy fingerprint or biometric hardware?',
    a: 'No expensive hardware is needed. Every member receives a personal Digital QR Pass on their phone, and your front desk can scan it with any phone or webcam—or check members in with one tap by searching their name or phone number.',
  },
  {
    q: 'Can I import my existing gym members from Excel or another software?',
    a: 'Yes! Fixia GMS has a built-in Excel / CSV Member Importer inside your owner dashboard. Upload your member sheet in seconds, and our team is also happy to help during onboarding.',
  },
  {
    q: 'How do trainers and personal coaching work?',
    a: 'You can create secure invite codes for your trainers in Settings. Trainers get their own mobile app to manage their clients, generate custom Indian workout and meal charts in seconds, schedule PT sessions, and track 60/40 commission splits.',
  },
  {
    q: 'Can we run Fixia GMS on phones and front-desk laptops?',
    a: 'Yes. Fixia GMS works smoothly on any Android phone, iPhone, tablet, or front-desk desktop browser—and you can install it straight to your home screen for one-tap access.',
  },
] as const;

export function FaqPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section className="py-16 sm:py-24 bg-[#f8fafc] dark:bg-[#0a0c10]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
            Common Questions
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Frequently Asked Questions
          </h1>
          <p className="text-base text-zinc-600 dark:text-zinc-400">
            Clear answers for gym owners switching from paper registers, spreadsheets, or legacy software.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="font-semibold text-base text-zinc-950 dark:text-zinc-50">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-zinc-500 transition-transform ${
                      isOpen ? 'rotate-180 text-[#82cb15]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800/80 pt-4">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#0a0c10] text-white p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center sm:text-left">
            <h2 className="text-xl font-bold">Still have questions before trying?</h2>
            <p className="text-sm text-zinc-400">
              Start a free 14-day trial or talk directly with our onboarding team.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/contact"
              className="h-11 px-4 rounded-xl border border-zinc-700 text-sm font-medium inline-flex items-center justify-center hover:bg-zinc-900"
            >
              Contact Team
            </Link>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="h-11 px-5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              Start Free Trial
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
