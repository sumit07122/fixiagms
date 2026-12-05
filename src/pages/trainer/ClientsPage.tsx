import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Dumbbell,
  MessageCircle,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import type { TrainerOutletContext } from './TrainerLayout';
import { buildWorkoutWhatsAppSummary, getActiveWorkoutForMember } from '../../utils/aiCoach';
import { buildWhatsAppUrl } from '../../utils/billing';
import { computeMemberValidity } from '../../utils/gymOperations';

export function ClientsPage() {
  const { tenant } = useAuth();
  const { members, workouts, loading } = useOutletContext<TrainerOutletContext>();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter((m) => {
      const hay = `${m.name} ${m.email} ${m.phone ?? ''} ${m.planName ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [members, searchQuery]);

  const activeAssignedCount = useMemo(() => {
    return members.filter((m) => Boolean(getActiveWorkoutForMember(workouts, m.id))).length;
  }, [members, workouts]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Clients</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Gym roster synced from your club with active AI workout &amp; nutrition status.
        </p>
      </div>

      {/* Compact Trainer Roster Summary & Search */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Total Members
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
              {members.length}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Active AI Plans
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-lime-400">
              {activeAssignedCount}
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="lg:col-span-7 relative flex items-center">
          <Search
            className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search client by name, phone, or plan..."
            aria-label="Search clients"
            className="w-full h-11 lg:h-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-10 pr-3.5 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:focus:ring-lime-400"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse"
            />
          ))}
        </div>
      ) : filteredMembers.length === 0 ? (
        <EmptyStateCard
          icon={Users}
          title={members.length === 0 ? 'No gym members added yet' : 'No matching clients'}
          description={
            members.length === 0
              ? 'Once the gym owner adds members or members join using the gym code, you can build AI training & diet plans for them here.'
              : 'Try adjusting your search query to find the member.'
          }
          actionLabel="Open AI Coach"
          nextStepHint="Head to AI Coach to explore split and nutrition programming."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredMembers.map((member) => {
            const activePlan = getActiveWorkoutForMember(workouts, member.id);
            const validity = computeMemberValidity(member.expiryDate, member.status);
            const waUrl = activePlan
              ? buildWhatsAppUrl(
                  member.phone,
                  buildWorkoutWhatsAppSummary(
                    activePlan,
                    member.name,
                    tenant?.name || 'Fixia GMS',
                  ),
                )
              : null;

            return (
              <article
                key={member.id}
                data-testid={`trainer-client-${member.id}`}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                        {member.name}
                      </h3>
                      <span
                        className={[
                          'text-[11px] font-semibold',
                          validity.isExpired
                            ? 'text-red-600 dark:text-red-400'
                            : validity.isExpiringSoon
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-lime-400',
                        ].join(' ')}
                      >
                        {validity.isExpired
                          ? 'Expired'
                          : validity.isExpiringSoon
                            ? 'Expiring'
                            : 'Active'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {member.planName || 'Gym Member'}
                      {member.phone ? ` · ${member.phone}` : ''}
                    </p>
                  </div>

                  {activePlan ? (
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-600 dark:text-lime-400 shrink-0 mt-0.5"
                      aria-label="Active AI plan assigned"
                    />
                  ) : (
                    <Dumbbell
                      className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5"
                      aria-label="No AI plan assigned"
                    />
                  )}
                </div>

                {/* Active Plan Status Strip */}
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 px-3 py-2.5">
                  {activePlan ? (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {activePlan.planTitle}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        <span className="whitespace-nowrap">
                          {activePlan.dailyCalories} kcal · {activePlan.workoutDays.length}-Day Split
                        </span>
                        <span className="whitespace-nowrap">
                          P {activePlan.macros.proteinG}g / C {activePlan.macros.carbsG}g / F{' '}
                          {activePlan.macros.fatsG}g
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      No active workout &amp; diet plan assigned yet.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/trainer/ai-coach?memberId=${encodeURIComponent(member.id)}`}
                    className={[
                      'flex-1 min-h-[44px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 px-3 transition-colors',
                      activePlan
                        ? 'border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                        : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-lime-400 dark:hover:bg-lime-300 text-white dark:text-zinc-950',
                    ].join(' ')}
                  >
                    {activePlan ? (
                      <>
                        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Update Plan</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Create Plan</span>
                      </>
                    )}
                  </Link>

                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Send ${member.name}'s plan via WhatsApp`}
                      className="min-h-[44px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
