import { useState } from 'react';
import { Check, type LucideIcon } from 'lucide-react';

interface EmptyStateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel: string;
  nextStepHint?: string;
  onAction?: () => void;
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  actionLabel,
  nextStepHint,
  onAction,
}: EmptyStateCardProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  const handleClick = () => {
    if (onAction) {
      onAction();
      return;
    }
    setAcknowledged(true);
  };

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-10 text-center flex flex-col items-center justify-center max-w-2xl mx-auto">
      <div className="h-12 w-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center mb-4">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">{title}</h2>
      <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-md">
        {description}
      </p>
      <div className="mt-6 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 cursor-pointer whitespace-nowrap"
        >
          {acknowledged && !onAction ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" />
              Ready for Workflow Wiring
            </>
          ) : (
            actionLabel
          )}
        </button>
        {acknowledged && !onAction && (
          <p className="text-xs text-emerald-700 dark:text-lime-400">
            {nextStepHint ||
              'This tenant-scoped Firestore collection is provisioned and ready for the next build step.'}
          </p>
        )}
      </div>
    </div>
  );
}
