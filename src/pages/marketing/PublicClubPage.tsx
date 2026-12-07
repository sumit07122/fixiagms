import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck2,
  Clock,
  Dumbbell,
  Loader2,
  MapPin,
  Megaphone,
  Phone,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import type { CurrencyCode } from '../../types/schema';
import { sanitizePhoneHref } from '../../utils/securityHelpers';
import { formatCurrency } from '../../utils/tenant';

interface PublicClubPlan {
  id: string;
  name: string;
  durationDays: number;
  price: number;
  currency: CurrencyCode;
  description: string;
}

interface PublicClubProfile {
  id: string;
  name: string;
  slug: string;
  city: string;
  currency: CurrencyCode;
  primaryColor: string;
  address?: string | null;
  formattedAddress?: string | null;
  placeId?: string | null;
  lat?: number | null;
  lng?: number | null;
  phone?: string | null;
  operatingHours?: string | null;
  noticeBoard?: string | null;
  plans: PublicClubPlan[];
}

const DEV_FALLBACK_PUBLIC_CLUB: PublicClubProfile = {
  id: 'ironforge-bengaluru',
  name: 'IronForge Athletic Club',
  slug: 'ironforge-bengaluru',
  city: 'Bengaluru',
  currency: 'INR',
  primaryColor: '#82cb15',
  address: '100 Feet Road, Indiranagar, Bengaluru 560038',
  formattedAddress: '100 Feet Road, Indiranagar, Bengaluru 560038',
  lat: 12.9716,
  lng: 77.6412,
  phone: '+91 80 4123 8899',
  operatingHours: '5:30 AM – 10:30 PM (Mon–Sat) · 7:00 AM – 2:00 PM (Sun)',
  noticeBoard: 'Sunday Mobility Workshop at 8:00 AM • Free trial passes include trainer floor tour.',
  plans: [
    {
      id: 'monthly',
      name: 'Monthly Membership',
      durationDays: 30,
      price: 2499,
      currency: 'INR',
      description: 'Full gym floor access, locker usage, and Smart Location check-in for 30 days.',
    },
    {
      id: 'quarterly',
      name: 'Quarterly Membership',
      durationDays: 90,
      price: 6499,
      currency: 'INR',
      description: '90-day unrestricted gym access with 1 complimentary fitness assessment.',
    },
  ],
};

export function PublicClubPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [club, setClub] = useState<PublicClubProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/clubs/public?slug=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          club?: PublicClubProfile;
          error?: string;
        };
        if (!res.ok || !data.club) {
          throw new Error(data.error || 'Fitness club microsite not found.');
        }
        if (!cancelled) {
          setClub(data.club);
          setSelectedPlanId(data.club.plans[0]?.id || '');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (import.meta.env.DEV && slug === DEV_FALLBACK_PUBLIC_CLUB.slug) {
          setClub(DEV_FALLBACK_PUBLIC_CLUB);
          setSelectedPlanId(DEV_FALLBACK_PUBLIC_CLUB.plans[0]?.id || '');
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load gym microsite.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleSubmitTrial = async (e: FormEvent) => {
    e.preventDefault();
    if (!club) return;
    setSubmitting(true);
    setSubmitError(null);
    setSubmittedMsg(null);

    const matchedPlan = club.plans.find((p) => p.id === selectedPlanId);

    try {
      const res = await fetch('/api/clubs/trial-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: club.slug,
          name: leadName.trim(),
          phone: leadPhone.trim(),
          email: leadEmail.trim(),
          interestPlanId: matchedPlan?.id || undefined,
          interestPlanName: matchedPlan?.name || undefined,
          notes: leadNotes.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        if (import.meta.env.DEV && club.slug === DEV_FALLBACK_PUBLIC_CLUB.slug) {
          setSubmittedMsg(
            `Preview confirmation: Free trial pass booked for ${leadName.trim()} at ${club.name}!`,
          );
          setLeadName('');
          setLeadPhone('');
          setLeadEmail('');
          setLeadNotes('');
          return;
        }
        throw new Error(data.error || 'Could not submit trial request.');
      }
      setSubmittedMsg(data.message || 'Free trial pass request received! Our front desk will contact you shortly.');
      setLeadName('');
      setLeadPhone('');
      setLeadEmail('');
      setLeadNotes('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not book free day pass.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-[#0a0c10] text-zinc-700 dark:text-zinc-300">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[#82cb15]" />
          <span>Loading club page...</span>
        </div>
      </div>
    );
  }

  if (error || !club) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8fafc] dark:bg-[#0a0c10] px-4 text-center space-y-4">
        <Dumbbell className="h-10 w-10 text-zinc-400" />
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {error || 'Club page not found'}
        </h1>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Fixia GMS
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EEF2EF] dark:bg-[#080B0A] fixia-ambient-canvas text-[#0A0C10] dark:text-[#F5F7F5]">
      <header className="sticky top-0 z-30 pt-safe px-3 sm:px-6 pt-2.5 pb-1">
        <div className="max-w-6xl mx-auto glass-chrome rounded-2xl h-14 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0">
              <Dumbbell className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm sm:text-base truncate">{club.name}</p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                {club.city} · Club Code <span className="font-mono">{club.slug}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to={`/login?club=${encodeURIComponent(club.slug)}`}
              className="inline-flex items-center h-9 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold transition-colors whitespace-nowrap shadow-sm shadow-[#82CB15]/25"
            >
              Member Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-8">
        <section className="glass-card rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              Official Club Page · {club.city}
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight">
              {club.name}
            </h1>

            <div className="space-y-2.5 text-sm text-zinc-600 dark:text-zinc-300">
              {(club.formattedAddress || club.address) && (
                <p className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15] mt-0.5 shrink-0" />
                  <span>{club.formattedAddress || club.address}</span>
                </p>
              )}
              {club.operatingHours && (
                <p className="flex items-start gap-2">
                  <Clock className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15] mt-0.5 shrink-0" />
                  <span>{club.operatingHours}</span>
                </p>
              )}
              {club.phone && sanitizePhoneHref(club.phone) && (
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15] shrink-0" />
                  <a href={`tel:${sanitizePhoneHref(club.phone)}`} className="hover:underline font-mono">
                    {club.phone}
                  </a>
                </p>
              )}
            </div>

            {club.noticeBoard && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex items-start gap-3">
                <Megaphone className="h-4 w-4 text-emerald-700 dark:text-lime-400 mt-0.5 shrink-0" />
                <div className="text-xs text-emerald-950 dark:text-emerald-100 leading-relaxed">
                  <p className="font-semibold mb-0.5">Club Notice Board</p>
                  <p>{club.noticeBoard}</p>
                </div>
              </div>
            )}

            <div className="pt-2">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs space-y-0.5 min-w-0">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">Club Location</p>
                  <p className="text-zinc-500 dark:text-zinc-400 truncate">
                    {club.formattedAddress || club.address || club.city}
                  </p>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    club.lat && club.lng
                      ? `${club.lat},${club.lng}`
                      : `${club.name} ${club.address || club.city}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <span>Get Directions</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <CalendarCheck2 className="h-5 w-5 text-[#65a30d] dark:text-[#82cb15]" />
                Book a Free Day Trial Pass
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Leave your contact details and our front desk will confirm your floor tour and workout trial.
              </p>
            </div>

            {submittedMsg && (
              <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                {submittedMsg}
              </div>
            )}

            {submitError && (
              <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300">
                {submitError}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitTrial(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151c] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Phone / WhatsApp Number
                </label>
                <input
                  type="tel"
                  required
                  minLength={7}
                  maxLength={30}
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151c] px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  maxLength={254}
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="rohan@example.com"
                  className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151c] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                />
              </div>

              {club.plans.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Preferred Plan
                  </label>
                  <select
                    value={selectedPlanId}
                    onChange={(e) => setSelectedPlanId(e.target.value)}
                    className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151c] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                  >
                    {club.plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrency(p.price, p.currency)} / {p.durationDays}d
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Fitness Goal or Preferred Time
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="Evening 6:30 PM trial · Fat loss & strength"
                  className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151c] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Request Free Day Pass
              </button>
            </form>
          </div>
        </section>

        {club.plans.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold tracking-tight">Membership Plans</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {club.plans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      {plan.durationDays} Days Access
                    </p>
                    <h3 className="text-lg font-bold">{plan.name}</h3>
                    <p className="text-2xl font-display font-bold text-[#65a30d] dark:text-[#82cb15]">
                      {formatCurrency(plan.price, plan.currency)}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {plan.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(plan.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Inquire for this Plan
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
