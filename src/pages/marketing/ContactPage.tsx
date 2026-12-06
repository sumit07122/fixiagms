import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, Loader2, Send } from 'lucide-react';
import { db } from '../../lib/firebase';

export function ContactPage() {
  const [name, setName] = useState('');
  const [gymName, setGymName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let savedViaApi = false;
      try {
        const response = await fetch('/api/public/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            gymName,
            city,
            phone,
            email,
            message,
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        if (response.ok) {
          savedViaApi = true;
        } else if (response.status < 500 && response.status !== 404) {
          throw new Error(payload.error || 'Could not submit your inquiry right now.');
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'Could not submit your inquiry right now.') {
          throw err;
        }
      }

      if (!savedViaApi) {
        await addDoc(collection(db, 'onboardingInquiries'), {
          gymName: gymName.trim().slice(0, 120),
          ownerName: name.trim().slice(0, 120),
          city: city.trim().slice(0, 80) || 'India',
          phone: phone.trim().slice(0, 30),
          email: email.trim().toLowerCase().slice(0, 254),
          notes: message.trim().slice(0, 500) || null,
          status: 'new',
          convertedTenantId: null,
          createdAt: serverTimestamp(),
        });
      }

      setSubmitted(true);
      setName('');
      setGymName('');
      setCity('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-16 sm:py-24 bg-[#F4F5F2] dark:bg-[#080A09] text-[#0B0D0C] dark:text-[#F4F6F4]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5 space-y-8">
          <div className="space-y-3">
            <p className="font-mono text-xs font-semibold text-[#446E0B] dark:text-[#82CB15]">
              Onboarding &amp; Migration Desk
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em]">
              Speak with our onboarding team.
            </h1>
            <p className="text-sm sm:text-base text-[#525B55] dark:text-[#939D96] leading-relaxed">
              Need a 10-minute walkthrough, Excel/CSV member import assistance, or direct UPI
              setup? Leave your club details and we will call back the same day.
            </p>
          </div>

          <div className="divide-y divide-black/[0.09] dark:divide-white/[0.09] border-y border-black/[0.09] dark:border-white/[0.09] text-sm">
            <div className="py-4 flex items-baseline justify-between gap-4">
              <span className="text-xs text-[#525B55] dark:text-[#939D96]">Email Desk</span>
              <a
                href="mailto:support@fixia.in"
                className="font-mono font-semibold hover:text-[#446E0B] dark:hover:text-[#82CB15] underline-offset-4 hover:underline"
              >
                support@fixia.in
              </a>
            </div>

            <div className="py-4 flex items-baseline justify-between gap-4">
              <span className="text-xs text-[#525B55] dark:text-[#939D96]">Direct Phone</span>
              <a
                href="tel:+917017936338"
                className="font-mono font-semibold tabular-nums hover:text-[#446E0B] dark:hover:text-[#82CB15] underline-offset-4 hover:underline"
              >
                +91 70179 36338
              </a>
            </div>

            <div className="py-4 flex items-baseline justify-between gap-4">
              <span className="text-xs text-[#525B55] dark:text-[#939D96]">WhatsApp Demo</span>
              <a
                href="https://wa.me/917017936338?text=Hi%20Fixia%20GMS%20team%2C%20I%20would%20like%20help%20onboarding%20my%20gym."
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#15803D] dark:text-[#20D477] underline-offset-4 hover:underline"
              >
                Chat +91 70179 36338 →
              </a>
            </div>
          </div>

          <div
            data-testid="contact-legal-placeholders"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2 text-xs leading-relaxed text-amber-950 dark:text-amber-200"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Corporate &amp; DPDP Grievance Placeholders</span>
            </div>
            <p>
              <strong>Legal Entity:</strong>{' '}
              <span className="font-mono">[PLACEHOLDER: REGISTERED LEGAL ENTITY NAME]</span>
            </p>
            <p>
              <strong>Registered Office:</strong>{' '}
              <span className="font-mono">[PLACEHOLDER: STREET ADDRESS, CITY, STATE, PIN]</span>
            </p>
            <p>
              <strong>DPDP Grievance Officer:</strong>{' '}
              <span className="font-mono">[PLACEHOLDER: OFFICER NAME &amp; GRIEVANCE EMAIL]</span>
            </p>
            <p>
              <strong>Support Hours:</strong>{' '}
              <span className="font-mono">[PLACEHOLDER: MON–SAT 9:00 AM – 7:00 PM IST]</span>
            </p>
            <div className="pt-1 flex flex-wrap gap-3 font-semibold">
              <Link to="/privacy" className="underline">
                Privacy Policy
              </Link>
              <Link to="/terms" className="underline">
                Terms
              </Link>
              <Link to="/refund-policy" className="underline">
                Refund Policy
              </Link>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 rounded-2xl border border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#0D110F] p-6 sm:p-8">
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <div className="mx-auto h-11 w-11 rounded-lg bg-[#82CB15]/15 text-[#446E0B] dark:text-[#82CB15] flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h2 className="font-display text-2xl font-bold">Request received</h2>
              <p className="text-sm text-[#525B55] dark:text-[#939D96] max-w-md mx-auto">
                Our onboarding specialist has received your club details and will reach out shortly
                on your phone or email.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="text-xs font-semibold text-[#446E0B] dark:text-[#82CB15] hover:underline cursor-pointer"
              >
                Submit another inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <h2 className="font-display text-xl font-bold">Request Assisted Setup or Demo</h2>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className="block text-xs font-semibold">
                    Your Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Vikram Desai"
                    className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-[#F4F5F2]/60 dark:bg-[#080A09] px-3.5 text-sm focus:outline-none focus:border-[#82CB15]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-gym" className="block text-xs font-semibold">
                    Gym / Studio Name
                  </label>
                  <input
                    id="contact-gym"
                    type="text"
                    required
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    placeholder="Iron Core Fitness"
                    className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-[#F4F5F2]/60 dark:bg-[#080A09] px-3.5 text-sm focus:outline-none focus:border-[#82CB15]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-phone" className="block text-xs font-semibold">
                    Phone / WhatsApp Number
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-[#F4F5F2]/60 dark:bg-[#080A09] px-3.5 text-sm focus:outline-none focus:border-[#82CB15]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-city" className="block text-xs font-semibold">
                    City
                  </label>
                  <input
                    id="contact-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-[#F4F5F2]/60 dark:bg-[#080A09] px-3.5 text-sm focus:outline-none focus:border-[#82CB15]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="block text-xs font-semibold">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@ironcore.in"
                  className="w-full h-11 rounded-lg border border-black/15 dark:border-white/15 bg-[#F4F5F2]/60 dark:bg-[#080A09] px-3.5 text-sm focus:outline-none focus:border-[#82CB15]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-msg" className="block text-xs font-semibold">
                  Tell us about your gym (optional)
                </label>
                <textarea
                  id="contact-msg"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Approximate active members, trainers, or Excel migration notes..."
                  className="w-full rounded-lg border border-black/15 dark:border-white/15 bg-[#F4F5F2]/60 dark:bg-[#080A09] p-3.5 text-sm focus:outline-none focus:border-[#82CB15]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Request Call Back
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
