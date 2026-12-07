import { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { Attendance } from '../../types/schema';
import { BottomSheet } from '../ui/LiquidGlass';
import { useMemberLocale } from '../../context/MemberLocaleContext';

const DevDistanceSimulator =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_SIMULATOR === 'true'
    ? lazy(() =>
        import('./DevDistanceSimulator').then((mod) => ({
          default: mod.DevDistanceSimulator,
        })),
      )
    : null;

export type PassVisualState =
  | 'locating'
  | 'out_of_range'
  | 'in_range'
  | 'checked_in'
  | 'drift_prompt'
  | 'permission_denied'
  | 'blocked';

interface CircularDigitalPassProps {
  gymName: string;
  geofenceRadiusM: number;
  gpsEnabled: boolean;
  membershipActive: boolean;
  isFrozen: boolean;
  loading: boolean;
  checkBusy: boolean;
  locatingGps: boolean;
  activeSession: Attendance | null;
  lastDistanceM: number | null;
  permissionDenied: boolean;
  onCheckIn: (simulatedDistanceM?: number) => Promise<void>;
  onCheckOut: () => Promise<void>;
  onDriftAction: (action: 'confirm_checkout' | 'still_inside' | 'trigger_prompt') => Promise<void>;
  onRetryPermission: () => void;
}

function formatElapsedHms(startIso: string | undefined, nowMs: number): string {
  if (!startIso) return '00:00:00';
  const startMs = Date.parse(startIso);
  if (Number.isNaN(startMs) || nowMs <= startMs) return '00:00:00';
  const totalSec = Math.floor((nowMs - startMs) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function CircularDigitalPass({
  gymName,
  geofenceRadiusM,
  gpsEnabled,
  membershipActive,
  isFrozen,
  loading,
  checkBusy,
  locatingGps,
  activeSession,
  lastDistanceM,
  permissionDenied,
  onCheckIn,
  onCheckOut,
  onDriftAction,
  onRetryPermission,
}: CircularDigitalPassProps) {
  const { t } = useMemberLocale();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [simDistanceM, setSimDistanceM] = useState<number>(18);
  const [simPermissionDenied, setSimPermissionDenied] = useState(false);

  // Live HH:MM:SS session timer when checked in
  useEffect(() => {
    if (!activeSession) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  const showSimulator =
    import.meta.env.DEV || import.meta.env.VITE_ENABLE_SIMULATOR === 'true';
  const effectiveDistanceM =
    showSimulator && gpsEnabled ? simDistanceM : lastDistanceM;
  const isDenied = permissionDenied || (showSimulator && gpsEnabled && simPermissionDenied);
  const isDriftPending = activeSession?.checkOutConfirmationStatus === 'pending';

  const passState: PassVisualState = !membershipActive
    ? 'blocked'
    : isDriftPending
      ? 'drift_prompt'
      : activeSession
        ? 'checked_in'
        : locatingGps
          ? 'locating'
          : isDenied && gpsEnabled
            ? 'permission_denied'
            : gpsEnabled &&
                effectiveDistanceM !== null &&
                effectiveDistanceM > geofenceRadiusM
              ? 'out_of_range'
              : 'in_range';

  const elapsedLabel = formatElapsedHms(
    activeSession ? String(activeSession.checkInTime || activeSession.createdAt || '') : undefined,
    nowMs,
  );

  const handlePrimaryCircleClick = () => {
    if (checkBusy || loading) return;
    if (passState === 'checked_in') {
      void onCheckOut();
      return;
    }
    if (passState === 'in_range') {
      void onCheckIn(showSimulator ? simDistanceM : undefined);
      return;
    }
    if (passState === 'out_of_range') {
      void onCheckIn(showSimulator ? simDistanceM : undefined);
      return;
    }
    if (passState === 'permission_denied') {
      setSimPermissionDenied(false);
      onRetryPermission();
    }
  };

  return (
    <div
      data-testid="digital-pass-checkin-card"
      data-pass-state={passState}
      className="relative rounded-3xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/10 p-5 sm:p-6 flex flex-col items-center gap-5"
    >
      {/* Top Status Mode Indicator */}
      <div className="w-full flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#526071] dark:text-[#8B97A6]">
          <Navigation className="h-3.5 w-3.5 text-[#3DD6FF]" aria-hidden="true" />
          {gpsEnabled
            ? t('pass.gpsGeofence', { radius: geofenceRadiusM })
            : t('pass.frontDeskMode')}
        </span>
        {effectiveDistanceM !== null && gpsEnabled && (
          <span
            className={[
              'font-mono text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-lg',
              effectiveDistanceM <= geofenceRadiusM
                ? 'bg-[#C6FF3D]/20 text-[#446E0B] dark:text-[#C6FF3D]'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
            ].join(' ')}
          >
            {t('pass.awayMeters', { distance: effectiveDistanceM })}
          </span>
        )}
      </div>

      {/* Hero 220px 7-State Circular Pass Button */}
      <div className="relative flex items-center justify-center py-2">
        {/* State 1: Locating Radar Ring */}
        {passState === 'locating' && (
          <div
            aria-hidden="true"
            className="absolute h-[238px] w-[238px] rounded-full border-2 border-dashed border-[#3DD6FF]/60 animate-radar-spin"
          />
        )}

        <button
          type="button"
          onClick={handlePrimaryCircleClick}
          disabled={passState === 'blocked' || passState === 'locating' || checkBusy || loading}
          data-testid={
            passState === 'checked_in' ? 'pass-checkout-btn' : 'pass-gps-checkin-btn'
          }
          aria-label={
            passState === 'checked_in'
              ? `Check out of ${gymName}. Active session ${elapsedLabel}`
              : passState === 'blocked'
                ? 'Membership inactive'
                : passState === 'out_of_range'
                  ? `Out of range, ${effectiveDistanceM ?? 0} meters away`
                  : passState === 'permission_denied'
                    ? 'Enable location permission'
                    : `Check in to ${gymName}`
          }
          className={[
            'relative h-[220px] w-[220px] rounded-full flex flex-col items-center justify-center text-center px-5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C6FF3D]/50',
            passState === 'in_range'
              ? 'bg-gradient-to-br from-[#C6FF3D] via-[#B4F22B] to-[#8CE012] text-[#0B0F14] animate-pass-pulse cursor-pointer active:scale-[0.97]'
              : passState === 'checked_in'
                ? 'bg-[#0B0F14] text-[#F5F7FA] border-[4px] border-[#3DD6FF] shadow-[0_0_36px_-6px_rgba(61,214,255,0.45)] cursor-pointer active:scale-[0.97]'
                : passState === 'out_of_range'
                  ? 'bg-[#11171F] text-[#F5F7FA] border-[3px] border-amber-400/75 cursor-pointer'
                  : passState === 'locating'
                    ? 'bg-[#11171F] text-[#F5F7FA] border-[3px] border-[#3DD6FF]/50'
                    : passState === 'permission_denied'
                      ? 'bg-[#11171F] text-[#F5F7FA] border-[3px] border-amber-500/70 cursor-pointer'
                      : passState === 'drift_prompt'
                        ? 'bg-[#11171F] text-[#F5F7FA] border-[3px] border-amber-400'
                        : 'bg-rose-950/85 text-rose-100 border-[3px] border-rose-500/60 cursor-not-allowed',
          ].join(' ')}
        >
          {passState === 'locating' && (
            <>
              <Loader2 className="h-9 w-9 text-[#3DD6FF] animate-spin mb-2" aria-hidden="true" />
              <span className="font-display text-base font-bold">{t('pass.locatingTitle')}</span>
              <span className="text-[11px] text-[#8B97A6] mt-1">
                {t('pass.locatingSubtitle')}
              </span>
            </>
          )}

          {passState === 'in_range' && (
            <>
              {checkBusy ? (
                <Loader2 className="h-9 w-9 animate-spin mb-2" aria-hidden="true" />
              ) : (
                <Crosshair className="h-9 w-9 mb-2 stroke-[2.25]" aria-hidden="true" />
              )}
              <span className="font-display text-xl font-extrabold tracking-tight leading-tight">
                {gpsEnabled ? t('pass.tapToCheckIn') : t('pass.instantCheckIn')}
              </span>
              <span className="text-[11px] font-mono font-bold opacity-80 mt-1">
                {gpsEnabled
                  ? t('pass.insideZone', { radius: geofenceRadiusM })
                  : t('pass.passReady')}
              </span>
            </>
          )}

          {passState === 'out_of_range' && (
            <>
              <MapPin className="h-8 w-8 text-amber-400 mb-2" aria-hidden="true" />
              <span className="font-display text-lg font-extrabold tabular-nums">
                {t('pass.outOfRange', { distance: effectiveDistanceM ?? 0 })}
              </span>
              <span className="text-[11px] text-[#A9B4C2] mt-1">
                {t('pass.moveWithin', { radius: geofenceRadiusM, gymName })}
              </span>
            </>
          )}

          {passState === 'checked_in' && (
            <>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-widest text-[#3DD6FF]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t('pass.onFloor')}
              </span>
              <span
                data-testid="live-session-timer"
                className="font-mono text-3xl font-extrabold tabular-nums tracking-tight my-1.5"
              >
                {elapsedLabel}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C6FF3D]">
                {checkBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                {t('pass.tapToCheckOut')}
              </span>
            </>
          )}

          {passState === 'drift_prompt' && (
            <>
              <AlertTriangle className="h-8 w-8 text-amber-400 mb-2" aria-hidden="true" />
              <span className="font-display text-base font-bold">{t('pass.exitDetected')}</span>
              <span className="text-[11px] text-[#A9B4C2] mt-1">
                {t('pass.confirmBelow')}
              </span>
            </>
          )}

          {passState === 'permission_denied' && (
            <>
              <ShieldAlert className="h-8 w-8 text-amber-400 mb-2" aria-hidden="true" />
              <span className="font-display text-base font-bold">{t('pass.locationBlocked')}</span>
              <span className="text-[11px] text-[#A9B4C2] mt-1 inline-flex items-center gap-1">
                <RefreshCw className="h-3 w-3" /> {t('pass.tapToRetryGps')}
              </span>
            </>
          )}

          {passState === 'blocked' && (
            <>
              <Lock className="h-8 w-8 text-rose-400 mb-2" aria-hidden="true" />
              <span className="font-display text-lg font-extrabold">
                {isFrozen ? t('pass.passFrozen') : t('pass.passExpired')}
              </span>
              <span className="text-[11px] text-rose-200/80 mt-1">
                {isFrozen ? t('pass.resumeToUnlock') : t('pass.renewToCheckIn')}
              </span>
            </>
          )}
        </button>
      </div>

      {/* State 6: Step-by-step Permission Recovery Card */}
      {passState === 'permission_denied' && (
        <div className="w-full rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs space-y-1.5">
          <p className="font-bold text-amber-800 dark:text-amber-200">
            Enable GPS Location to Check In
          </p>
          <ol className="list-decimal list-inside space-y-1 text-[#526071] dark:text-[#D3DCE6]">
            <li>Tap the lock / tune icon beside your browser address bar.</li>
            <li>Set Location permission to Allow for this gym app.</li>
            <li>Tap the circle above to retry, or ask reception for manual check-in.</li>
          </ol>
        </div>
      )}

      {/* State 7: 1-Tap Renew / Resume CTA */}
      {passState === 'blocked' && (
        <Link
          to="/member/plans"
          className="w-full h-11 rounded-xl bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] font-bold text-sm inline-flex items-center justify-center gap-2"
        >
          {isFrozen ? t('pass.resumeCta') : t('pass.renewCta')}
        </Link>
      )}

      {/* Active Session Helper Bar (Exit Drift Trigger) */}
      {activeSession && !isDriftPending && (
        <div className="w-full flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[#526071] dark:text-[#8B97A6]">
            Checked in at{' '}
            {new Date(
              String(activeSession.checkInTime || activeSession.createdAt),
            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          <button
            type="button"
            disabled={checkBusy}
            onClick={() => void onDriftAction('trigger_prompt')}
            data-testid="pass-trigger-drift-btn"
            className="h-9 px-3 rounded-xl border border-black/12 dark:border-white/15 text-[11px] font-bold text-[#526071] dark:text-[#A9B4C2] hover:text-[#0B0F14] dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Prompt ({geofenceRadiusM + 25}m)
          </button>
        </div>
      )}

      {/* DEV-ONLY Distance Simulator — Strictly stripped from production builds */}
      {DevDistanceSimulator && gpsEnabled && (
        <Suspense fallback={null}>
          <DevDistanceSimulator
            simDistanceM={simDistanceM}
            geofenceRadiusM={geofenceRadiusM}
            simPermissionDenied={simPermissionDenied}
            onDistanceChange={setSimDistanceM}
            onTogglePermissionDenied={() => setSimPermissionDenied((prev) => !prev)}
          />
        </Suspense>
      )}

      {/* State 5: Drift Prompt Liquid Glass BottomSheet */}
      <BottomSheet
        open={isDriftPending}
        onClose={() => void onDriftAction('still_inside')}
        title={t('pass.driftTitle')}
        subtitle={`Moved beyond ${geofenceRadiusM + 25}m from ${gymName}`}
      >
        <div data-testid="gps-drift-prompt-banner" className="space-y-4">
          <p className="text-sm text-[#526071] dark:text-[#A9B4C2] leading-relaxed">
            {activeSession?.checkOutPromptMessage ||
              `Your phone drifted outside the ${geofenceRadiusM + 25}m exit zone. Confirm check-out to log your session duration, or stay checked in if GPS drifted indoors.`}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={checkBusy}
              onClick={() => void onDriftAction('confirm_checkout')}
              data-testid="pass-confirm-checkout-btn"
              className="h-12 rounded-xl bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] text-sm font-bold cursor-pointer"
            >
              {t('pass.driftConfirm')}
            </button>
            <button
              type="button"
              disabled={checkBusy}
              onClick={() => void onDriftAction('still_inside')}
              data-testid="pass-still-inside-btn"
              className="h-12 rounded-xl border border-black/15 dark:border-white/20 text-sm font-bold cursor-pointer"
            >
              {t('pass.driftStillInside')}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
