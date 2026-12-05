import { useState, type FormEvent } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Loader2, Mail, Phone, Send } from 'lucide-react';
import { WhatsAppIcon } from '../../components/WhatsAppIcon';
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
    <section className="py-16 sm:py-24 bg-[#EEF2EF] dark:bg-[#080B0A]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Info Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
              Onboarding &amp; Support
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F7F5]">
              Talk to the Fixia GMS team
            </h1>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-[#9AA39C] leading-relaxed">
              Want a live walkthrough, help importing your current Excel member list, or assistance
              setting up your club&apos;s UPI renewals? Leave your details and we will call back the
              same day.
            </p>
          </div>

          <div className="space-y-3">
            <a
              href="mailto:support@fixia.in"
              className="flex items-center gap-3.5 rounded-2xl solid-surface p-4 hover:border-[#82CB15]/60 transition-colors"
            >
              <span className="h-10 w-10 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">Email Support</p>
                <p className="text-sm font-semibold text-zinc-950 dark:text-[#F5F7F5]">
                  support@fixia.in
                </p>
              </div>
            </a>

            <a
              href="tel:+917017936338"
              className="flex items-center gap-3.5 rounded-2xl solid-surface p-4 hover:border-[#82CB15]/60 transition-colors"
            >
              <span className="h-10 w-10 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                <Phone className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">Call Onboarding Desk</p>
                <p className="text-sm font-semibold font-mono text-zinc-950 dark:text-[#F5F7F5]">
                  +91 70179 36338
                </p>
              </div>
            </a>

            <a
              href="https://wa.me/917017936338?text=Hi%20Fixia%20GMS%20team%2C%20I%20would%20like%20help%20onboarding%20my%20gym."
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3.5 rounded-2xl border border-[#20D477]/35 bg-[#20D477]/10 p-4 hover:border-[#20D477] transition-colors"
            >
              <span className="h-10 w-10 rounded-xl bg-[#20D477] text-[#080B0A] flex items-center justify-center shrink-0">
                <WhatsAppIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs text-[#0F8A4B] dark:text-[#20D477] font-medium">
                  Fastest Response on WhatsApp
                </p>
                <p className="text-sm font-semibold text-zinc-950 dark:text-[#F5F7F5]">
                  Chat +91 70179 36338 for a 10-min Demo
                </p>
              </div>
            </a>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 rounded-2xl solid-surface p-6 sm:p-8 shadow-sm">
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold text-zinc-950 dark:text-white">
                Request received!
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
                Our Fixia GMS onboarding specialist has received your gym details and will reach out
                shortly on your phone or email.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="text-sm font-semibold text-[#65a30d] dark:text-[#82cb15] hover:underline cursor-pointer"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <h2 className="text-xl font-bold text-zinc-950 dark:text-white">
                Request Assisted Setup or Demo
              </h2>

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
                  <label htmlFor="contact-name" className="text-sm font-medium">
                    Your Full Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Vikram Desai"
                    className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#f8fafc] dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-gym" className="text-sm font-medium">
                    Gym / Studio Name
                  </label>
                  <input
                    id="contact-gym"
                    type="text"
                    required
                    value={gymName}
                    onChange={(e) => setGymName(e.target.value)}
                    placeholder="Iron Core Fitness"
                    className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#f8fafc] dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-phone" className="text-sm font-medium">
                    Phone / WhatsApp Number
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#f8fafc] dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-city" className="text-sm font-medium">
                    City
                  </label>
                  <input
                    id="contact-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#f8fafc] dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="text-sm font-medium">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@ironcore.in"
                  className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#f8fafc] dark:bg-[#0a0c10] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-msg" className="text-sm font-medium">
                  Tell us about your gym (optional)
                </label>
                <textarea
                  id="contact-msg"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Approximate active members, trainers, or Excel migration notes..."
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#f8fafc] dark:bg-[#0a0c10] p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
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
