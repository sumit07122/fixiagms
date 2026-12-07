import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useMemberLocale } from '../context/MemberLocaleContext';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { canInstall, isIosGuide, promptInstall } = usePWAInstall();
  const { t } = useMemberLocale();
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
        aria-label={isIosGuide ? 'How to install Fixia GymOS app' : 'Install Fixia GymOS app'}
        title="Install Fixia GymOS App"
        className={[
          'inline-flex items-center justify-center gap-1.5 rounded-xl glass-chrome hover:border-[#82CB15]/50 text-[#0A0C10] dark:text-[#F5F7F5] font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97]',
          compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3.5 text-xs sm:text-sm',
          className,
        ].join(' ')}
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" />
        <span>{compact ? t('pwa.install') : t('pwa.installApp')}</span>
      </button>

      {showIosModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl glass-chrome-strong p-6 space-y-4 pb-safe">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="ios-install-title" className="font-display text-base font-bold tracking-tight text-[#0A0C10] dark:text-[#F5F7F5]">
                  Install Fixia GymOS on iPhone
                </h3>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-1">
                  Add Fixia GymOS to your Home Screen for native full-screen speed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                aria-label="Close install instructions"
                className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-[#0A0C10] dark:text-[#F5F7F5]">
              <li className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-lg bg-[#82CB15]/20 text-[#4D7C0F] dark:text-[#82CB15] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Tap the <Share className="inline h-4 w-4 mx-0.5 text-[#4D7C0F] dark:text-[#82CB15]" aria-hidden="true" /> Share button in Safari.
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-lg bg-[#82CB15]/20 text-[#4D7C0F] dark:text-[#82CB15] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>Scroll down and select &ldquo;Add to Home Screen&rdquo;.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-6 w-6 rounded-lg bg-[#82CB15]/20 text-[#4D7C0F] dark:text-[#82CB15] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>Tap &ldquo;Add&rdquo; to launch Fixia GymOS like an app.</span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="w-full h-10 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-sm font-bold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
