import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const FAQ_ITEMS = [
  {
    q: 'How does pricing work? Is GST added on top?',
    a: 'Start with a full 14-day free trial. When ready, pay ₹4,999 one-time onboarding (includes CSV migration and Month 1), then ₹999/month flat. Zero GST and zero per-member fees.',
  },
  {
    q: 'How do members pay renewal fees online?',
    a: 'Enter your club UPI ID in Settings. Members scan your QR inside their app, submit the 12-digit UTR, and you approve in one tap — 100% lands directly in your bank account.',
  },
  {
    q: 'Do we need fingerprint or biometric hardware?',
    a: 'No. Reception phone search and 1-tap Digital Pass check-ins work out of the box, and an optional biometric webhook bridge is ready if you already own turnstiles.',
  },
  {
    q: 'Can we import existing members from Excel or another tool?',
    a: 'Yes. Upload a standard CSV file inside the Owner Desk to import active members, phone numbers, plans, and expiry dates in minutes.',
  },
  {
    q: 'How do trainers and personal training splits work?',
    a: 'Generate private invite codes for coaches in Settings. Trainers log sessions, build Indian diet and workout charts, and track automatic 60/40 payouts.',
  },
  {
    q: 'How does the Interactive Muscle Explorer work?',
    a: 'Members select any of 20 front or back muscles to browse guided exercises, animated movement diagrams, and save personal routines without touching trainer-assigned plans.',
  },
  {
    q: 'Does it work on mobile phones and front-desk laptops?',
    a: 'Yes. Fixia GymOS runs smoothly on iOS, Android, tablets, and desktops — and installs cleanly to home screens as a fast web app.',
  },
] as const;

export function FaqPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-[#F4F5F2] dark:bg-[#080A09] text-[#0B0D0C] dark:text-[#F4F6F4]">
        <section className="py-16 sm:py-24">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="space-y-3">
              <p className="font-mono text-xs font-semibold text-[#446E0B] dark:text-[#82CB15]">
                Frequently Asked Questions
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06]">
                Straight answers.
              </h1>
              <p className="text-base text-[#525B55] dark:text-[#939D96]">
                Everything gym owners ask before moving off paper registers or legacy software.
              </p>
            </div>

            <div className="divide-y divide-black/[0.09] dark:divide-white/[0.09] border-y border-black/[0.09] dark:border-white/[0.09]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.q} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="font-display font-semibold text-base">{item.q}</span>
                      <ChevronDown
                        className={[
                          'h-4 w-4 shrink-0 text-[#525B55] dark:text-[#939D96] transition-transform duration-150',
                          isOpen ? 'rotate-180 text-[#446E0B] dark:text-[#82CB15]' : '',
                        ].join(' ')}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.16 }}
                          className="overflow-hidden pt-2.5 text-sm leading-relaxed text-[#525B55] dark:text-[#939D96] pr-8"
                        >
                          {item.a}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl bg-[#080A09] border border-white/12 text-[#F4F6F4] p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold">Still have a question?</h2>
                <p className="text-sm text-[#939D96]">
                  Start a free 14-day trial or speak directly with our onboarding desk.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/contact"
                  className="h-11 px-4 rounded-lg border border-white/15 text-sm font-medium inline-flex items-center justify-center hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  Contact Team
                </Link>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="h-11 px-5 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
