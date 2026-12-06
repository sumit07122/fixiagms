import { Flame, Target, Utensils } from 'lucide-react';

interface FitnessRingsCardProps {
  weeklyVisits: number;
  weeklyVisitGoal?: number;
  proteinLoggedG: number;
  proteinTargetG: number;
  streakDays: number;
  streakGoal?: number;
}

function clampPct(value: number, goal: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(goal) || goal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / goal) * 100)));
}

export function FitnessRingsCard({
  weeklyVisits,
  weeklyVisitGoal = 5,
  proteinLoggedG,
  proteinTargetG,
  streakDays,
  streakGoal = 7,
}: FitnessRingsCardProps) {
  const visitsPct = clampPct(weeklyVisits, weeklyVisitGoal);
  const proteinPct = clampPct(proteinLoggedG, proteinTargetG);
  const streakPct = clampPct(streakDays, streakGoal);

  const rings = [
    {
      id: 'visits',
      label: 'Weekly Visits',
      value: `${weeklyVisits}/${weeklyVisitGoal}`,
      unit: 'sessions',
      pct: visitsPct,
      color: '#C6FF3D',
      radius: 56,
      icon: Target,
    },
    {
      id: 'protein',
      label: 'Daily Protein',
      value: `${Math.round(proteinLoggedG)}/${Math.round(proteinTargetG)}g`,
      unit: `${proteinPct}%`,
      pct: proteinPct,
      color: '#3DD6FF',
      radius: 42,
      icon: Utensils,
    },
    {
      id: 'streak',
      label: 'Active Streak',
      value: `${streakDays}d`,
      unit: `goal ${streakGoal}d`,
      pct: streakPct,
      color: '#FF8A3D',
      radius: 28,
      icon: Flame,
    },
  ];

  return (
    <section
      data-testid="fitness-rings-card"
      aria-label="Daily fitness activity rings"
      className="glass-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5"
    >
      {/* Concentric Apple Fitness-Inspired SVG Rings */}
      <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90" aria-hidden="true">
          {rings.map((ring) => {
            const circumference = 2 * Math.PI * ring.radius;
            const dashOffset = circumference - (ring.pct / 100) * circumference;
            return (
              <g key={ring.id}>
                <circle
                  cx="70"
                  cy="70"
                  r={ring.radius}
                  fill="none"
                  stroke={ring.color}
                  strokeOpacity={0.18}
                  strokeWidth={10}
                />
                <circle
                  cx="70"
                  cy="70"
                  r={ring.radius}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-display text-lg font-extrabold tabular-nums leading-none">
            {Math.round((visitsPct + proteinPct + streakPct) / 3)}%
          </span>
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#526071] dark:text-[#8B97A6] mt-0.5">
            Rings
          </span>
        </div>
      </div>

      {/* Ring Legend & Metrics */}
      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {rings.map((ring) => {
          const Icon = ring.icon;
          return (
            <div
              key={ring.id}
              className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/6 dark:border-white/8 p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#526071] dark:text-[#8B97A6]">
                  {ring.label}
                </span>
                <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: ring.color }} aria-hidden="true" />
              </div>
              <p className="font-display text-lg font-extrabold tabular-nums leading-tight">
                {ring.value}
              </p>
              <p className="font-mono text-[10px] text-[#526071] dark:text-[#8B97A6] tabular-nums">
                {ring.unit}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
