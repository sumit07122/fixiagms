import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Mail, MapPin, MessageSquare } from 'lucide-react';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

export function ContactPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [gymName, setGymName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [memberScale, setMemberScale] = useState('Under 75 members (Starter)');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!gymName.trim() || !ownerName.trim() || !email.trim()) {
      return;
    }
    setSubmitted(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left info */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
              Demo &amp; Onboarding Support
            </p>
            <h1 className="font-display font-bold tracking-tight leading-[1.08] text-balance text-[clamp(2rem,3.6vw,3rem)]">
              Bring FIXIA GymOS to your gym floor.
            </h1>
            <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Whether you run a single strength studio or multiple city branches, we can help you
              migrate active member rosters, configure GSTIN invoicing, and set up front-desk QR
              check-ins.
            </p>
          </div>

          <div className="space-y-4 border-t border-zinc-200 dark:border-zinc-800 pt-6 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Direct Onboarding Email</p>
                <p className="text-zinc-600 dark:text-zinc-400">support@fixia.in</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">WhatsApp &amp; Reception Setup</p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Live migration assistance for Starter &amp; Pro gym workspaces
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Built for Indian &amp; Global Gyms</p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  INR (₹), USD ($), AED, GBP, and EUR tenant currency support
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
            <p className="text-sm font-semibold">Prefer self-serve onboarding?</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Create your account right now and register your gym workspace in under 60 seconds.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'starter')}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              Launch Self-Serve Setup
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right form */}
        <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-xs">
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-lime-400 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">Inquiry Prepared</h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
                Thanks, <span className="font-semibold text-zinc-900 dark:text-zinc-100">{ownerName}</span>.
                Your inquiry for <span className="font-semibold text-zinc-900 dark:text-zinc-100">{gymName}</span>{' '}
                is ready. You can email our team directly or launch your workspace now.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <a
                  href={`mailto:support@fixia.in?subject=${encodeURIComponent(`FIXIA GymOS Demo — ${gymName}`)}&body=${encodeURIComponent(`Owner: ${ownerName}\nPhone: ${phone || 'N/A'}\nSize: ${memberScale}\n\n${notes}`)}`}
                  className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-semibold inline-flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Send via Email App
                </a>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'pro')}
                  className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  Create Workspace Now
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold tracking-tight">Request a Gym Onboarding Call</h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Share your club details and we&apos;ll prepare your migration checklist.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-gym" className="block text-sm font-medium">
                    Gym / Studio Name
                  </label>
                  <input
                    id="contact-gym"
                    type="text"
                    required
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    placeholder="IronForge Athletic Club"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="contact-owner" className="block text-sm font-medium">
                    Your Name
                  </label>
                  <input
                    id="contact-owner"
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Krishna Thakur"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-email" className="block text-sm font-medium">
                    Work Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@gym.in"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="contact-phone" className="block text-sm font-medium">
                    Phone / WhatsApp
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-scale" className="block text-sm font-medium">
                  Active Member Count
                </label>
                <select
                  id="contact-scale"
                  value={memberScale}
                  onChange={(e) => setMemberScale(e.target.value)}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Under 75 members (Starter)">Under 75 members (Starter)</option>
                  <option value="75–300 members (Pro)">75–300 members (Pro)</option>
                  <option value="300+ members / Multi-branch">300+ members / Multi-branch</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-notes" className="block text-sm font-medium">
                  Questions or Migration Notes
                </label>
                <textarea
                  id="contact-notes"
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tell us about your current member roster, GST billing needs, or trainer setup..."
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Submit Onboarding Request
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
