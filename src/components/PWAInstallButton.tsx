import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { canInstall, isIosGuide, promptInstall } = usePWAInstall();
  const [showIosModal, setShowIosModal] = useState(false);

  if (!canInstall) {
    return null;
  }

  const handleClick = async () => {
    const result = await promptInstall();
    if (result === 'ios') {
      setShowIosModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={isIosGuide ? 'How to install FIXIA GymOS app' : 'Install FIXIA GymOS app'}
        title="Install FIXIA GymOS App"
        className={[
          'inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0',
          compact ? 'h-9 px-2.5 text-xs' : 'h-9 px-3 text-xs sm:text-sm',
          className,
        ].join(' ')}
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showIosModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="ios-install-title" className="text-base font-bold tracking-tight">
                  Install FIXIA GymOS on iOS
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Add FIXIA GymOS to your Home Screen for full-screen access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                aria-label="Close install instructions"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300">
              <li className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Tap the <Share className="inline h-4 w-4 mx-0.5 text-emerald-600 dark:text-lime-400" aria-hidden="true" /> Share button in Safari.
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>Scroll down and select &ldquo;Add to Home Screen&rdquo;.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>Tap &ldquo;Add&rdquo; to launch FIXIA GymOS anytime.</span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
