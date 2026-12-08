import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crosshair,
  Download,
  FileText,
  Flame,
  Gauge,
  Globe,
  Layers,
  Loader2,
  LogOut,
  MapPin,
  Megaphone,
  Navigation,
  PauseCircle,
  Play,
  Plus,
  Printer,
  QrCode,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Trash2,
  Trophy,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useMemberLocale } from '../../context/MemberLocaleContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { MemberClubDirectionsMap } from '../../components/maps/MemberClubDirectionsMap';
import type { MemberOutletContext } from './MemberLayout';
import type { Payment, Plan, StoreOrder } from '../../types/schema';
import { formatCurrency, resolveRolePermissions } from '../../utils/tenant';
import { computeMemberValidity, formatLocalDateIso } from '../../utils/gymOperations';
import {
  computeCheckInStreak,
  computeGstTaxSplit,
  formatGpsVerificationBadge,
} from '../../utils/gstReports';
import {
  calculateDistanceMeters,
  clampGeofenceRadius,
} from '../../utils/geofenceAttendance';
import { computeNutritionTotals } from '../../utils/storeNutrition';
import {
  Badge,
  Dialog,
  GlassCard,
  MetricCard,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';
import { MiniSparkline, RadialProgressRing } from '../../components/ui/AnimatedCharts';
import { useToast } from '../../components/ui/ToastProvider';
import { FitnessRingsCard } from '../../components/member/FitnessRingsCard';
import { CircularDigitalPass } from '../../components/member/CircularDigitalPass';

const SHOW_SIMULATOR = false;

export function MemberPassPage() {
  const { profile, tenant } = useAuth();
  const { t } = useMemberLocale();
  const { pushToast } = useToast();
  const {
    memberRecord,
    attendanceRecords,
    classes,
    nutritionLogs,
    storeOrders,
    storeItems,
    isPreviewFallbackMember,
    loading,
    recordPassCheckIn,
    recordPassCheckOut,
    confirmGpsCheckOut,
    toggleLeaderboardOptIn,
  } = useOutletContext<MemberOutletContext>();

  const [checkBusy, setCheckBusy] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [lastDistanceM, setLastDistanceM] = useState<number | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [gpsStatusNote, setGpsStatusNote] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const gymName = tenant?.name || 'Fixia GMS';
  const qrMode = tenant?.qrMode ?? 'static';
  const [passQrUrl, setPassQrUrl] = useState<string | null>(null);
  const [qrTick, setQrTick] = useState(() => Math.floor(Date.now() / 60000));
  const [qrSecLeft, setQrSecLeft] = useState(() => 60 - (Math.floor(Date.now() / 1000) % 60));
  const clubLat = typeof tenant?.lat === 'number' ? tenant.lat : 12.9716;
  const clubLng = typeof tenant?.lng === 'number' ? tenant.lng : 77.6412;
  const geofenceRadiusM = clampGeofenceRadius(tenant?.geofenceRadiusMeters);
  const gpsEnabled = tenant?.featureFlags?.geofenceAttendance !== false;
  const memberName = memberRecord?.name || profile?.name || 'Member';
  const expiryDate = memberRecord?.expiryDate || '';
  const planName = memberRecord?.planName || 'Membership';
  const todayIso = formatLocalDateIso();

  const validity = expiryDate ? computeMemberValidity(expiryDate, memberRecord?.status) : null;
  const membershipActive =
    !validity || (!validity.isExpired && validity.category !== 'paused' && validity.category !== 'pending');

  const statusLabel =
    validity?.category === 'pending'
      ? t('pass.status.pending')
      : validity?.category === 'paused'
        ? t('pass.status.paused')
        : validity?.isExpired
          ? t('pass.status.expired')
          : validity?.isExpiringSoon
            ? t('pass.status.expiring')
            : t('pass.status.active');

  const statusTone =
    validity?.isExpired
      ? 'danger'
      : validity?.isExpiringSoon || validity?.category === 'pending' || validity?.category === 'paused'
        ? 'warning'
        : 'lime';

  const daysRemainingPct = useMemo(() => {
    if (!validity) return 100;
    if (validity.isExpired) return 0;
    return Math.max(8, Math.min(100, Math.round((validity.daysRemaining / 30) * 100)));
  }, [validity]);

  const sortedAttendance = useMemo(
    () =>
      [...attendanceRecords].sort((a, b) =>
        String(b.checkInTime || b.createdAt || '').localeCompare(
          String(a.checkInTime || a.createdAt || ''),
        ),
      ),
    [attendanceRecords],
  );

  const activeSession = useMemo(
    () =>
      sortedAttendance.find(
        (r) =>
          r.status !== 'checked_out' &&
          (r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso)),
      ) ?? null,
    [sortedAttendance, todayIso],
  );

  const streakDays = useMemo(() => computeCheckInStreak(attendanceRecords), [attendanceRecords]);

  const requestCurrentPosition = (): Promise<GeolocationPosition> =>
    new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new Error('GPS location is not supported by this browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 4500,
        maximumAge: 15000,
      });
    });

  const handleGpsCheckIn = async (simulatedDistanceM?: number) => {
    if (!membershipActive) {
      setBannerError('Your membership is inactive. Renew your plan to check in.');
      return;
    }
    setCheckBusy(true);
    setLocatingGps(gpsEnabled);
    setPermissionDenied(false);
    setBannerError(null);
    setGpsStatusNote(
      gpsEnabled
        ? 'Verifying live GPS coordinates & accuracy against club entrance...'
        : 'Checking in with your club pass...',
    );

    try {
      if (!gpsEnabled) {
        const res = await recordPassCheckIn({ verifiedByGps: false });
        setLastDistanceM(null);
        setLocatingGps(false);
        setGpsStatusNote(`Checked in at ${gymName} (Front-desk / Pass mode)`);
        pushToast({
          tone: 'success',
          title: res.alreadyActive ? 'Already checked in' : 'Checked In',
          detail: `Session active at ${gymName}. Tap the circle when you finish.`,
        });
        return;
      }

      let userLat: number;
      let userLng: number;
      let accuracyM: number;
      let distanceMeters: number;

      if (SHOW_SIMULATOR && typeof simulatedDistanceM === 'number') {
        userLat = Number((clubLat + simulatedDistanceM / 111320).toFixed(6));
        userLng = clubLng;
        accuracyM = 12;
        distanceMeters = Math.round(
          calculateDistanceMeters(
            { lat: userLat, lng: userLng },
            { lat: clubLat, lng: clubLng },
          ),
        );
      } else {
        let pos: GeolocationPosition;
        try {
          pos = await requestCurrentPosition();
        } catch (geoErr) {
          setLocatingGps(false);
          setGpsStatusNote(null);
          if (
            typeof geoErr === 'object' &&
            geoErr !== null &&
            'code' in geoErr &&
            (geoErr as { code?: number }).code === 1
          ) {
            setPermissionDenied(true);
            setBannerError(
              'Location access denied. Allow GPS permission above or ask reception for front-desk check-in.',
            );
          } else {
            setBannerError(
              'Unable to read your live GPS location. Step near the entrance and retry, or check in at reception.',
            );
          }
          return;
        }

        userLat = Number(pos.coords.latitude.toFixed(6));
        userLng = Number(pos.coords.longitude.toFixed(6));
        accuracyM = Number.isFinite(pos.coords.accuracy)
          ? Math.max(1, Math.round(pos.coords.accuracy))
          : 25;

        if (accuracyM > 100) {
          setLocatingGps(false);
          setGpsStatusNote(null);
          setBannerError(
            `GPS accuracy (${accuracyM}m) is weaker than the 100m limit. Wait a moment near the entrance or ask reception to check you in.`,
          );
          return;
        }

        distanceMeters = Math.round(
          calculateDistanceMeters(
            { lat: userLat, lng: userLng },
            { lat: clubLat, lng: clubLng },
          ),
        );
      }

      setLastDistanceM(distanceMeters);
      setLocatingGps(false);

      if (distanceMeters > geofenceRadiusM) {
        setGpsStatusNote(null);
        setBannerError(
          `You are ${distanceMeters}m away from ${gymName}. Move within ${geofenceRadiusM}m of the club entrance to check in.`,
        );
        return;
      }

      const res = await recordPassCheckIn({
        lat: userLat,
        lng: userLng,
        accuracyM,
        distanceMeters,
        verifiedByGps: true,
      });
      const resolvedDist = res.distanceMeters ?? distanceMeters;
      setLastDistanceM(resolvedDist);
      setGpsStatusNote(`GPS Geofence verified · ${resolvedDist}m from club entrance`);
      pushToast({
        tone: 'success',
        title: res.alreadyActive ? 'Already checked in' : `GPS Verified (${resolvedDist}m)`,
        detail: `Session active at ${gymName}. Tap the circle when you finish.`,
      });
    } catch (err) {
      setLocatingGps(false);
      setGpsStatusNote(null);
      setBannerError(err instanceof Error ? err.message : 'Unable to record check-in.');
    } finally {
      setCheckBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!activeSession) return;
    setCheckBusy(true);
    setBannerError(null);
    try {
      let gpsPayload:
        | { lat?: number; lng?: number; accuracyM?: number; verifiedByGps: boolean }
        | undefined;

      if (!gpsEnabled) {
        gpsPayload = { verifiedByGps: false };
      } else if (SHOW_SIMULATOR) {
        gpsPayload = {
          lat: Number((clubLat + 0.0001).toFixed(6)),
          lng: clubLng,
          accuracyM: 12,
          verifiedByGps: true,
        };
      } else {
        let pos: GeolocationPosition;
        try {
          pos = await requestCurrentPosition();
        } catch {
          setBannerError(
            'Unable to verify GPS for check-out. Step near an open area and retry, or ask reception to check you out.',
          );
          return;
        }
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracyM = Number.isFinite(pos.coords.accuracy)
          ? Math.max(1, Math.round(pos.coords.accuracy))
          : 25;
        if (accuracyM > 100) {
          setBannerError(
            `GPS accuracy (${accuracyM}m) is weaker than 100m. Retry in a clearer area or ask reception to check you out.`,
          );
          return;
        }
        gpsPayload = { lat, lng, accuracyM, verifiedByGps: true };
      }

      const res = await recordPassCheckOut(activeSession.id, gpsPayload);
      setGpsStatusNote(null);
      pushToast({
        tone: 'success',
        title: gpsEnabled ? 'GPS Check-Out Confirmed' : 'Checked Out',
        detail: `Session logged (${res.durationMinutes} min). Great work today!`,
      });
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to record check-out.');
    } finally {
      setCheckBusy(false);
    }
  };

  const handleDriftPromptAction = async (
    action: 'confirm_checkout' | 'still_inside' | 'trigger_prompt',
  ) => {
    if (!activeSession) return;
    setCheckBusy(true);
    setBannerError(null);
    try {
      await confirmGpsCheckOut(activeSession.id, action);
      if (action === 'confirm_checkout') {
        pushToast({
          tone: 'success',
          title: 'GPS Check-Out Confirmed',
          detail: 'Workout session completed cleanly.',
        });
      } else if (action === 'still_inside') {
        pushToast({
          tone: 'info',
          title: 'Kept checked in on floor',
          detail: 'GPS drift ignored — your floor session remains active.',
        });
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update GPS session.');
    } finally {
      setCheckBusy(false);
    }
  };

  const memberCode = memberRecord?.id ? memberRecord.id.slice(-8).toUpperCase() : 'MEMBER';
  const passToken = useMemo(() => {
    const scopeId = memberRecord?.id || memberCode;
    return qrMode === 'dynamic_60s'
      ? `FIXIA-PASS:${tenant?.id || 'club'}:${scopeId}:${qrTick}`
      : `FIXIA-PASS:${tenant?.id || 'club'}:${scopeId}`;
  }, [qrMode, tenant?.id, memberRecord?.id, memberCode, qrTick]);

  useEffect(() => {
    if (qrMode !== 'dynamic_60s') return;
    const timer = window.setInterval(() => {
      const nowSec = Math.floor(Date.now() / 1000);
      setQrTick(Math.floor(nowSec / 60));
      setQrSecLeft(60 - (nowSec % 60));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [qrMode]);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(passToken, {
      width: 220,
      margin: 1,
      color: { dark: '#0A0C10', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setPassQrUrl(url);
      })
      .catch(() => {
        if (active) setPassQrUrl(null);
      });
    return () => {
      active = false;
    };
  }, [passToken]);

  return (
    <div className="space-y-5">
      {/* Flagship Liquid Glass Digital Member Pass */}
      <GlassCard
        strong
        glow
        padding="lg"
        className="space-y-5 relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-[#82CB15]/20 blur-3xl"
        />

        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <CreditCard className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15] truncate">
                {gymName}
              </p>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight truncate">
              {memberName}
            </h2>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] flex items-center gap-2">
              <span>{planName}</span>
              <span>·</span>
              <span className="font-mono">ID {memberCode}</span>
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <Badge tone={statusTone}>{statusLabel}</Badge>
              <Badge tone="warning">
                <Flame className="h-3 w-3 mr-1 inline" />
                {t('pass.streak', { days: streakDays })}
              </Badge>
            </div>
          </div>

          <RadialProgressRing
            value={daysRemainingPct}
            size={84}
            stroke={7}
            label={
              validity
                ? validity.isExpired
                  ? '0d'
                  : `${validity.daysRemaining}d`
                : t('pass.status.active')
            }
            sublabel={t('pass.daysLeft')}
            color={validity?.isExpired ? '#ef4444' : '#82CB15'}
          />
        </div>

        {/* Hero 220px 7-State Circular Digital Pass */}
        <CircularDigitalPass
          gymName={gymName}
          geofenceRadiusM={geofenceRadiusM}
          gpsEnabled={gpsEnabled}
          membershipActive={membershipActive}
          isFrozen={validity?.category === 'paused'}
          loading={loading}
          checkBusy={checkBusy}
          locatingGps={locatingGps}
          activeSession={activeSession}
          lastDistanceM={lastDistanceM}
          permissionDenied={permissionDenied}
          onCheckIn={handleGpsCheckIn}
          onCheckOut={handleCheckOut}
          onDriftAction={handleDriftPromptAction}
          onRetryPermission={() => {
            setPermissionDenied(false);
            void handleGpsCheckIn();
          }}
        />

        {gpsStatusNote && !bannerError && (
          <p className="text-xs text-[#446E0B] dark:text-[#C6FF3D] bg-[#C6FF3D]/12 border border-[#C6FF3D]/30 rounded-xl px-3.5 py-2.5">
            {gpsStatusNote}
          </p>
        )}

        {bannerError && (
          <p className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/12 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
            {bannerError}
          </p>
        )}

        <div className="pt-3 border-t border-black/8 dark:border-white/10 flex items-center justify-between text-xs">
          <div>
            <p className="text-[#526071] dark:text-[#8B97A6]">{t('pass.validUntil')}</p>
            <p className="font-mono font-bold text-sm tabular-nums mt-0.5">
              {expiryDate || 'Not set'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[#526071] dark:text-[#8B97A6]">{t('pass.branch')}</p>
            <p className="font-bold text-sm mt-0.5">{tenant?.city || t('pass.mainBranch')}</p>
          </div>
        </div>

        {/* Scannable Entry QR Pass (Static or Dynamic 60s Anti-Screenshot) */}
        <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {passQrUrl ? (
              <img
                src={passQrUrl}
                alt={`Entry QR Pass for ${memberName}`}
                className="h-20 w-20 rounded-xl bg-white p-1.5 border border-black/10 shrink-0"
              />
            ) : (
              <div className="h-20 w-20 rounded-xl bg-white/90 border border-black/10 flex items-center justify-center shrink-0">
                <QrCode className="h-8 w-8 text-[#0A0C10]" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold">Desk Entry QR Pass</span>
                <Badge tone={qrMode === 'dynamic_60s' ? 'lime' : 'neutral'}>
                  {qrMode === 'dynamic_60s' ? `Dynamic · ${qrSecLeft}s` : 'Static Pass'}
                </Badge>
              </div>
              <p className="text-[11px] font-mono text-[#526071] dark:text-[#9AA39C] truncate">
                {passToken}
              </p>
              <p className="text-[11px] text-[#526071] dark:text-[#9AA39C]">
                {qrMode === 'dynamic_60s'
                  ? 'Anti-screenshot token refreshes every 60s at reception.'
                  : 'Show this QR code or Pass ID at reception desk anytime.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(passToken);
              pushToast({ tone: 'info', title: 'Pass token copied' });
            }}
            className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-black/5 dark:hover:bg-white/6"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Pass ID
          </button>
        </div>
      </GlassCard>

      {/* Apple Fitness Concentric Daily Activity Rings */}
      {(() => {
        const todayLog = nutritionLogs.find((l) => l.dateIso === todayIso);
        const macroTotals = computeNutritionTotals(todayLog?.meals ?? []);
        const weekAgoMs = Date.now() - 7 * 86_400_000;
        const weeklyVisits = attendanceRecords.filter((r) => {
          const ts = Date.parse(String(r.checkInTime || r.createdAt || ''));
          return !Number.isNaN(ts) && ts >= weekAgoMs;
        }).length;
        return (
          <FitnessRingsCard
            weeklyVisits={Math.max(weeklyVisits, activeSession ? 1 : 0)}
            weeklyVisitGoal={5}
            proteinLoggedG={macroTotals.proteinG}
            proteinTargetG={todayLog?.proteinTargetG ?? 140}
            streakDays={Math.max(streakDays, activeSession ? 1 : 0)}
            streakGoal={7}
          />
        );
      })()}

      {tenant?.noticeBoard && (
        <GlassCard padding="md" className="flex items-start gap-3">
          <Megaphone className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] mt-0.5 shrink-0" />
          <div className="text-xs space-y-1">
            <p className="font-bold">{t('pass.noticeBoard')}</p>
            <p className="text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
              {tenant.noticeBoard}
            </p>
            {tenant.operatingHours && (
              <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                Hours: {tenant.operatingHours}
              </p>
            )}
          </div>
        </GlassCard>
      )}

      {/* Interactive Muscle Explorer Quick-Launch Card */}
      <Link
        to="/member/muscles"
        className="glass-card rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 group hover:border-[#82CB15]/50 transition-all"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="h-12 w-12 rounded-2xl bg-[#82CB15]/15 border border-[#82CB15]/30 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#4D7C0F] dark:text-[#82CB15]">
              {t('pass.interactiveAnatomy')}
            </p>
            <h3 className="text-sm sm:text-base font-bold tracking-tight truncate">
              {t('pass.muscleExplorerTitle')}
            </h3>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
              {t('pass.muscleExplorerDesc')}
            </p>
          </div>
        </div>
        <span className="h-10 w-10 rounded-2xl bg-[#82CB15] text-[#0A0C10] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform shadow-sm shadow-[#82CB15]/25">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </Link>

      {/* Unified Today Snapshot Hub — Nutrition, Store & Group Classes */}
      {(() => {
        const todayLog = nutritionLogs.find((l) => l.dateIso === todayIso);
        const macroTotals = computeNutritionTotals(todayLog?.meals ?? []);
        const targetProtein = todayLog?.proteinTargetG ?? 140;
        const activeOrder = storeOrders.find(
          (o) => o.fulfillmentStatus === 'ready_for_pickup' || o.fulfillmentStatus === 'placed',
        );
        const nextClass = classes.find((c) => c.dateIso >= todayIso && c.status === 'scheduled');
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              to="/member/nutrition"
              className="solid-surface rounded-2xl p-3.5 hover:border-[#82CB15]/50 transition-colors flex items-center gap-3"
            >
              <span className="h-10 w-10 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                <Utensils className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  {t('pass.nutritionToday')}
                </p>
                <p className="text-sm font-bold font-mono tabular-nums truncate">
                  {macroTotals.proteinG}g / {targetProtein}g P
                </p>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                  {macroTotals.calories} kcal logged
                </p>
              </div>
            </Link>

            <Link
              to="/member/store"
              className="solid-surface rounded-2xl p-3.5 hover:border-[#82CB15]/50 transition-colors flex items-center gap-3"
            >
              <span className="h-10 w-10 rounded-xl bg-[#20D477]/15 text-emerald-700 dark:text-[#20D477] flex items-center justify-center shrink-0">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  {t('pass.gymStore')}
                </p>
                <p className="text-sm font-bold truncate">
                  {activeOrder ? activeOrder.orderCode : `${storeItems.filter((i) => i.isActive).length} Club Items`}
                </p>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                  {activeOrder
                    ? activeOrder.fulfillmentStatus === 'ready_for_pickup'
                      ? 'Ready at front desk'
                      : 'Order placed'
                    : 'Proteins, gear & shakes'}
                </p>
              </div>
            </Link>

            <Link
              to="/member/classes"
              className="solid-surface rounded-2xl p-3.5 hover:border-[#82CB15]/50 transition-colors flex items-center gap-3"
            >
              <span className="h-10 w-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                  {t('pass.nextClass')}
                </p>
                <p className="text-sm font-bold truncate">
                  {nextClass ? nextClass.title : t('pass.bookAClass')}
                </p>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                  {nextClass ? `${nextClass.dateIso} · ${nextClass.startTime}` : 'View club schedule'}
                </p>
              </div>
            </Link>
          </div>
        );
      })()}

      <Link
        to="/member/plans"
        className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-sm shadow-[#82CB15]/25"
      >
        <Layers className="h-4 w-4" aria-hidden="true" />
        <span>Plans, Self-Freeze &amp; Direct UPI</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>

      {/* Club Location & Google Maps Directions (Non-attendance map) */}
      <SolidPanel padding="md" className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15]" />
              Club Location &amp; Directions
            </h3>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              View your branch pin and open turn-by-turn directions in Google Maps.
            </p>
          </div>
        </div>

        <MemberClubDirectionsMap
          gymName={gymName}
          gymAddress={tenant?.formattedAddress || tenant?.address}
          gymLat={tenant?.lat}
          gymLng={tenant?.lng}
        />
      </SolidPanel>

      {/* Consistency Leaderboard Opt-In & Recent Visits */}
      <SolidPanel padding="md" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold">Club Consistency Leaderboard</p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                Current Streak: {streakDays} day{streakDays === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void toggleLeaderboardOptIn(!memberRecord?.leaderboardOptIn);
              pushToast({
                tone: 'info',
                title: memberRecord?.leaderboardOptIn ? 'Left leaderboard' : 'Joined club leaderboard',
              });
            }}
            className={`h-8 px-3 rounded-xl text-[11px] font-bold cursor-pointer border transition-colors ${
              memberRecord?.leaderboardOptIn
                ? 'border-[#82CB15]/50 bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15]'
                : 'border-black/10 dark:border-white/12'
            }`}
          >
            {memberRecord?.leaderboardOptIn ? 'Joined' : 'Opt In'}
          </button>
        </div>

        {sortedAttendance.length > 0 && (
          <div className="pt-3 border-t border-black/8 dark:border-white/10 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
              Recent Visit History
            </p>
            {sortedAttendance.slice(0, 5).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 text-xs py-2 border-b border-black/6 dark:border-white/8 last:border-0"
              >
                <div>
                  <p className="font-bold">{formatGpsVerificationBadge(entry)}</p>
                  <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] font-mono">
                    {entry.dateIso || String(entry.checkInTime || '').slice(0, 10)} · In{' '}
                    {new Date(String(entry.checkInTime || entry.createdAt)).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {entry.checkOutTime
                      ? ` · Out ${new Date(entry.checkOutTime).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })} (${entry.durationMinutes || 1}m)`
                      : ' · Active'}
                  </p>
                </div>
                <Badge tone={entry.status === 'checked_out' ? 'neutral' : 'lime'}>
                  {entry.status === 'checked_out' ? 'Completed' : 'In Club'}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </SolidPanel>

      {validity?.category === 'pending' && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/12 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Your member profile is registered with <span className="font-bold">{gymName}</span>.
            Choose a membership plan or visit the front desk to activate your pass.
          </span>
        </div>
      )}

      {isPreviewFallbackMember && (
        <div className="rounded-2xl border border-[#82CB15]/40 bg-[#82CB15]/10 p-3.5 text-xs">
          Previewing pass for active gym member <span className="font-bold">{memberName}</span>.
        </div>
      )}

      <SolidPanel padding="sm" className="flex items-center gap-3 text-xs text-[#525E56] dark:text-[#9AA39C]">
        <ShieldCheck className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] shrink-0" />
        <span>
          Privacy-first GPS attendance: zero background location tracking. Your Haversine distance
          from the club entrance pin is checked only when you tap Check In or Check Out.
        </span>
      </SolidPanel>
    </div>
  );
}

interface MemberUpiOrder {
  orderId: string;
  planName: string;
  amountInr: number;
  vpa: string;
  payeeName: string;
  upiLink: string;
  deepLinks: { gpay: string; phonepe: string; paytm: string; bhim: string };
  qrDataUrl: string;
}

export function MemberPlansPage() {
  const { firebaseUser, profile, tenant, isDevPreviewSession } = useAuth();
  const { pushToast } = useToast();
  const {
    plans,
    memberRecord,
    memberPayments,
    storeOrders,
    walletBalanceInr,
    installments,
    rolePermissions: contextPermissions,
    loading,
    requestSelfFreeze,
    unfreezeMembership,
  } = useOutletContext<MemberOutletContext>();
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canSelfFreeze =
    rolePermissions.member.canSelfFreeze && (tenant?.selfFreezeMaxDays ?? 21) > 0;
  const activePlans = plans.filter((p) => p.isActive);

  const [checkoutPlan, setCheckoutPlan] = useState<Plan | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [upiOrder, setUpiOrder] = useState<MemberUpiOrder | null>(null);
  const [utr, setUtr] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showFreezeModal, setShowFreezeModal] = useState(false);
  const [freezeDays, setFreezeDays] = useState(7);
  const [freezeReason, setFreezeReason] = useState('');
  const [freezeSaving, setFreezeSaving] = useState(false);
  const [unfreezing, setUnfreezing] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<
    | { kind: 'membership'; payment: Payment }
    | { kind: 'store'; order: StoreOrder }
    | null
  >(null);

  const gymHasUpi = Boolean(tenant?.gymUpiVpa && tenant.gymUpiVpa.includes('@'));
  const pendingVerifications = memberPayments.filter((p) => p.status === 'pending_verification');
  const rejectedSubmissions = memberPayments.filter((p) => p.status === 'rejected');
  const maxSelfFreeze = tenant?.selfFreezeMaxDays ?? 21;
  const isFrozen = memberRecord?.status === 'paused';

  const handleEarlyUnfreeze = async () => {
    setUnfreezing(true);
    setError(null);
    try {
      await unfreezeMembership();
      pushToast({
        tone: 'success',
        title: 'Membership resumed!',
        detail: 'Your GPS Digital Pass is now active again.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resume membership.');
    } finally {
      setUnfreezing(false);
    }
  };

  const startMemberUpiOrder = async (plan: Plan) => {
    setCheckoutPlan(plan);
    setUpiOrder(null);
    setUtr('');
    setSubmittedNotice(null);
    setError(null);

    if (!firebaseUser && !isDevPreviewSession) {
      setError('Sign in with your verified member account to generate a live UPI payment QR.');
      return;
    }

    setCreatingOrder(true);
    try {
      if (!isDevPreviewSession) {
        if (!firebaseUser) {
          throw new Error('Authentication required to start UPI checkout.');
        }
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/member-payments/upi/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ planId: plan.id }),
        });
        if (res.ok) {
          const data = (await res.json()) as MemberUpiOrder;
          setUpiOrder(data);
          return;
        }
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Could not create UPI checkout order.');
      }

      if (!tenant?.gymUpiVpa) {
        throw new Error('This gym has not configured a club UPI ID yet.');
      }

      const orderId = `MEMUPI_${Date.now().toString(36).toUpperCase()}`;
      const payeeName = (tenant.gymPayeeName || tenant.name || 'Fixia Club').slice(0, 60);
      const query = new URLSearchParams({
        pa: tenant.gymUpiVpa,
        pn: payeeName,
        am: plan.price.toFixed(2),
        cu: 'INR',
        tn: `${plan.name}`.replace(/[^a-zA-Z0-9 ._-]/g, ' ').trim().slice(0, 50),
        tr: orderId,
      });
      const qs = query.toString();
      const upiLink = `upi://pay?${qs}`;
      const qrDataUrl = await QRCode.toDataURL(upiLink, {
        width: 300,
        margin: 2,
        errorCorrectionLevel: 'M',
      });

      setUpiOrder({
        orderId,
        planName: plan.name,
        amountInr: plan.price,
        vpa: tenant.gymUpiVpa,
        payeeName,
        upiLink,
        deepLinks: {
          gpay: `tez://upi/pay?${qs}`,
          phonepe: `phonepe://pay?${qs}`,
          paytm: `paytmmp://pay?${qs}`,
          bhim: `bhim://upi/pay?${qs}`,
        },
        qrDataUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start UPI checkout.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!upiOrder) return;
    const cleaned = utr.trim();
    if (!/^\d{12}$/.test(cleaned)) {
      setError('Please enter your exact 12-digit numeric UTR number.');
      return;
    }
    setSubmittingUtr(true);
    setError(null);
    try {
      if (isDevPreviewSession) {
        setSubmittedNotice(
          'UTR submitted in preview mode! Your gym owner will approve and extend your pass shortly.',
        );
        pushToast({ tone: 'success', title: 'UTR submitted for owner approval' });
        return;
      }

      if (!firebaseUser) {
        throw new Error('Authentication required to submit UTR.');
      }

      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/member-payments/upi/verify-utr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: upiOrder.orderId, utr: cleaned }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit UTR.');
      }
      setSubmittedNotice(
        data.message ||
          'UTR submitted! Your gym owner will approve and extend your pass shortly.',
      );
      pushToast({ tone: 'success', title: 'UTR submitted for owner approval' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit UTR.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const handleFreezeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFreezeSaving(true);
    try {
      const res = await requestSelfFreeze(freezeDays, freezeReason);
      setShowFreezeModal(false);
      setFreezeReason('');
      pushToast({
        tone: 'success',
        title: `Membership frozen for ${freezeDays} days`,
        detail: `New expiry shifted to ${res.nextExpiryDate}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not freeze membership.');
    } finally {
      setFreezeSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Membership & Billing"
        title="Plans & Direct UPI"
        description={
          gymHasUpi
            ? `Renew anytime directly via UPI to ${tenant?.gymPayeeName || tenant?.name}`
            : 'Available club packages, wallet credits, and self-service membership freeze.'
        }
        actions={
          memberRecord ? (
            isFrozen ? (
              <button
                type="button"
                disabled={unfreezing}
                onClick={() => void handleEarlyUnfreeze()}
                data-testid="member-unfreeze-btn"
                className="h-9 px-3.5 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                {unfreezing ? 'Resuming...' : 'Resume Plan Now'}
              </button>
            ) : canSelfFreeze ? (
              <button
                type="button"
                onClick={() => setShowFreezeModal(true)}
                data-testid="member-open-freeze-btn"
                className="h-9 px-3.5 rounded-xl border border-black/10 dark:border-white/12 glass-chrome text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                Freeze Plan
              </button>
            ) : (
              <Badge tone="neutral">Freeze via front desk</Badge>
            )
          ) : undefined
        }
      />

      {isFrozen && (
        <GlassCard
          padding="md"
          className="border-sky-500/35 bg-sky-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
              <Snowflake className="h-4 w-4" />
              Membership Currently Frozen
              {memberRecord?.freezeUntil ? ` until ${memberRecord.freezeUntil}` : ''}
            </p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              Your pass will auto-resume on the end date, or you can resume early anytime in 1 tap.
            </p>
          </div>
          <button
            type="button"
            disabled={unfreezing}
            onClick={() => void handleEarlyUnfreeze()}
            data-testid="member-banner-unfreeze-btn"
            className="h-9 px-3.5 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {unfreezing ? 'Resuming...' : 'Resume Membership'}
          </button>
        </GlassCard>
      )}

      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Club Wallet"
          value={formatCurrency(walletBalanceInr, tenant?.currency ?? 'INR')}
          icon={Wallet}
          accent="lime"
        />
        <MetricCard
          label="Upcoming EMIs"
          value={installments.filter((i) => i.status !== 'paid').length}
          icon={PauseCircle}
        />
      </div>

      {pendingVerifications.length > 0 && (
        <GlassCard padding="md" className="border-amber-500/35 space-y-1.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
            <Clock className="h-4 w-4 shrink-0" />
            <span>Pending Owner Verification ({pendingVerifications.length})</span>
          </div>
          {pendingVerifications.map((p) => (
            <p key={p.id} className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              {p.planName} · UTR {p.gatewayPaymentId} · {formatCurrency(p.amount, p.currency)}
            </p>
          ))}
        </GlassCard>
      )}

      {rejectedSubmissions.length > 0 && (
        <GlassCard padding="md" className="border-rose-500/35 space-y-1.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Declined UPI Submissions ({rejectedSubmissions.length})</span>
          </div>
          {rejectedSubmissions.slice(0, 3).map((p) => (
            <p key={p.id} className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              <span className="font-mono font-semibold">UTR {p.gatewayPaymentId || '—'}</span> ·{' '}
              {p.rejectionReason || 'Rejected after bank statement verification.'}
            </p>
          ))}
        </GlassCard>
      )}

      {loading ? (
        <SolidPanel padding="lg" className="text-center text-sm text-[#525E56] dark:text-[#9AA39C]">
          Loading gym plans...
        </SolidPanel>
      ) : activePlans.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {activePlans.map((plan) => {
            const gst = computeGstTaxSplit({
              amount: plan.price,
              taxRate: tenant?.taxRate ?? 0,
              clubStateCode: tenant?.stateCode,
            });
            return (
              <GlassCard
                key={plan.id}
                padding="md"
                className="flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">{plan.name}</h3>
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5 font-mono tabular-nums">
                        {plan.durationDays} days
                        {gst.taxRate > 0 &&
                          ` · Incl. CGST ${formatCurrency(gst.cgst, plan.currency)} + SGST ${formatCurrency(gst.sgst, plan.currency)}`}
                      </p>
                    </div>
                    <span className="text-base font-bold font-mono tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
                      {formatCurrency(plan.price, plan.currency)}
                    </span>
                  </div>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    {plan.description}
                  </p>
                </div>

                {gymHasUpi && (
                  <button
                    type="button"
                    onClick={() => void startMemberUpiOrder(plan)}
                    className="w-full h-10 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-[#82CB15]/20"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Pay via UPI ({formatCurrency(plan.price, plan.currency)})
                  </button>
                )}
              </GlassCard>
            );
          })}
        </div>
      ) : (
        <EmptyStateCard
          icon={Layers}
          title="No plans published yet"
          description="Ask your gym front desk about upcoming membership packages."
          actionLabel="Refresh Plans"
          nextStepHint="Your gym will publish active plans here once configured."
        />
      )}

      {(memberPayments.filter((p) => p.status === 'paid').length > 0 ||
        storeOrders.filter((o) => o.paymentStatus === 'paid').length > 0) && (
        <SolidPanel padding="md" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
              Tax Invoices &amp; Paid Receipts
            </h3>
            <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              Tap any receipt to view or print GST invoice
            </span>
          </div>
          {memberPayments
            .filter((p) => p.status === 'paid')
            .slice(0, 5)
            .map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 text-xs py-2.5 border-b border-black/6 dark:border-white/8 last:border-0"
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">{p.planName || 'Membership'}</p>
                  <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] truncate">
                    {p.invoiceNo || p.id} · {(p.paidAt || '').slice(0, 10)} · {p.method}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                    {formatCurrency(p.amount, p.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedReceipt({ kind: 'membership', payment: p })}
                    data-testid="view-tax-receipt-btn"
                    className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/12 hover:border-[#82CB15]/50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="h-3 w-3 text-[#4D7C0F] dark:text-[#82CB15]" />
                    Receipt
                  </button>
                </div>
              </div>
            ))}
          {storeOrders
            .filter((o) => o.paymentStatus === 'paid')
            .slice(0, 3)
            .map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between gap-3 text-xs py-2.5 border-b border-black/6 dark:border-white/8 last:border-0"
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">
                    Gym Store · {o.items.map((it) => `${it.qty}x ${it.name}`).join(', ')}
                  </p>
                  <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] truncate">
                    {o.orderCode} · {String(o.createdAt).slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                    {formatCurrency(o.subtotalInr, tenant?.currency ?? 'INR')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedReceipt({ kind: 'store', order: o })}
                    data-testid="view-store-receipt-btn"
                    className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/12 hover:border-[#82CB15]/50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="h-3 w-3 text-[#4D7C0F] dark:text-[#82CB15]" />
                    Receipt
                  </button>
                </div>
              </div>
            ))}
        </SolidPanel>
      )}

      {/* Self-Service Membership Freeze Dialog */}
      <Dialog
        open={showFreezeModal}
        onClose={() => setShowFreezeModal(false)}
        title="Freeze Membership"
        subtitle={`Pause access while travelling (up to ${maxSelfFreeze} days). Expiry shifts automatically.`}
      >
        <form onSubmit={(e) => void handleFreezeSubmit(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Freeze Duration (Days, max {maxSelfFreeze})
            </label>
            <input
              type="number"
              min={1}
              max={maxSelfFreeze}
              required
              value={freezeDays}
              onChange={(e) => setFreezeDays(Number(e.target.value) || 1)}
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reason</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={200}
              value={freezeReason}
              onChange={(e) => setFreezeReason(e.target.value)}
              placeholder="Out of station / business travel"
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={freezeSaving}
            className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold cursor-pointer"
          >
            {freezeSaving ? 'Applying...' : 'Confirm Membership Freeze'}
          </button>
        </form>
      </Dialog>

      {/* Member Direct UPI Checkout Dialog */}
      <Dialog
        open={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        title={checkoutPlan?.name || 'Direct Gym UPI Payment'}
        subtitle="Direct Gym UPI Payment · Zero gateway fee"
      >
        <div className="space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {submittedNotice ? (
            <div className="space-y-3 text-center py-4">
              <CheckCircle2 className="h-10 w-10 text-[#82CB15] mx-auto" />
              <p className="text-sm font-bold">{submittedNotice}</p>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="w-full h-10 rounded-xl bg-[#82CB15] text-[#0A0C10] text-sm font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : creatingOrder ? (
            <div className="py-10 flex flex-col items-center gap-2 text-xs text-[#525E56] dark:text-[#9AA39C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#82CB15]" />
              <span>Generating UPI QR...</span>
            </div>
          ) : upiOrder ? (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-3.5 border border-black/10">
                <img src={upiOrder.qrDataUrl} alt="Gym UPI Payment QR" className="h-36 w-36" />
                <div className="flex items-center gap-2 text-xs font-mono text-zinc-900">
                  <span>{upiOrder.vpa}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(upiOrder.vpa);
                      pushToast({ tone: 'info', title: 'UPI ID copied' });
                    }}
                    className="text-[#4D7C0F] inline-flex items-center gap-0.5 cursor-pointer font-bold"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <a
                  href={upiOrder.deepLinks.gpay}
                  className="h-9 rounded-xl border border-black/10 dark:border-white/12 flex items-center justify-center font-semibold"
                >
                  Google Pay
                </a>
                <a
                  href={upiOrder.deepLinks.phonepe}
                  className="h-9 rounded-xl border border-black/10 dark:border-white/12 flex items-center justify-center font-semibold"
                >
                  PhonePe
                </a>
              </div>

              <form onSubmit={(e) => void handleSubmitUtr(e)} className="space-y-2 pt-1">
                <label className="block text-[11px] font-bold">
                  12-Digit UTR Number after paying{' '}
                  {formatCurrency(upiOrder.amountInr, tenant?.currency ?? 'INR')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    required
                    value={utr}
                    onChange={(e) => setUtr(e.target.value.replace(/\D/g, ''))}
                    placeholder="432198765432"
                    className="flex-1 h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={submittingUtr}
                    className="h-10 px-4 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer"
                  >
                    {submittingUtr ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Submit'}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </Dialog>
      {/* Self-Service Printable Tax Receipt Dialog */}
      <Dialog
        open={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        title="Tax Invoice & Payment Receipt"
        subtitle={`${tenant?.name || 'Fixia GymOS'}${tenant?.taxNumber ? ` · GSTIN ${tenant.taxNumber}` : ''}`}
      >
        {selectedReceipt &&
          (() => {
            const totalAmount =
              selectedReceipt.kind === 'membership'
                ? selectedReceipt.payment.amount
                : selectedReceipt.order.subtotalInr;
            const currencyCode =
              selectedReceipt.kind === 'membership'
                ? selectedReceipt.payment.currency
                : (tenant?.currency ?? 'INR');
            const invoiceNo =
              selectedReceipt.kind === 'membership'
                ? selectedReceipt.payment.invoiceNo || selectedReceipt.payment.id
                : selectedReceipt.order.orderCode;
            const paidDate =
              selectedReceipt.kind === 'membership'
                ? (selectedReceipt.payment.paidAt || '').slice(0, 10)
                : String(selectedReceipt.order.createdAt).slice(0, 10);
            const itemTitle =
              selectedReceipt.kind === 'membership'
                ? selectedReceipt.payment.planName || 'Club Membership'
                : selectedReceipt.order.items.map((it) => `${it.qty}x ${it.name}`).join(', ');
            const gstSplit = computeGstTaxSplit({
              amount: totalAmount,
              taxRate: tenant?.taxRate ?? 0,
              clubStateCode: tenant?.stateCode,
            });
            return (
              <div
                data-testid="member-printable-receipt"
                className={
                  tenant?.receiptPrintFormat === 'thermal_80mm'
                    ? 'space-y-4 text-xs max-w-[300px] mx-auto font-mono'
                    : 'space-y-4 text-xs'
                }
              >
                <div className="rounded-2xl border border-black/10 dark:border-white/12 p-4 space-y-3 bg-black/[0.02] dark:bg-white/[0.02]">
                  <div className="flex items-start justify-between gap-3 border-b border-black/8 dark:border-white/10 pb-3">
                    <div>
                      <p className="font-bold text-sm">{tenant?.name || 'Fixia Club'}</p>
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                        {tenant?.address || tenant?.city || ''}
                      </p>
                      {tenant?.taxNumber && (
                        <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                          {tenant.taxLabel || 'GSTIN'}: {tenant.taxNumber}
                        </p>
                      )}
                    </div>
                    <div className="text-right font-mono">
                      <Badge tone="lime">PAID</Badge>
                      <p className="font-bold mt-1">{invoiceNo}</p>
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">{paidDate}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[#525E56] dark:text-[#9AA39C]">Billed To</span>
                    <span className="font-bold">{memberRecord?.name || profile?.name || 'Member'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#525E56] dark:text-[#9AA39C]">Item / Package</span>
                    <span className="font-semibold text-right max-w-[60%]">{itemTitle}</span>
                  </div>
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-[#525E56] dark:text-[#9AA39C]">Taxable Subtotal</span>
                    <span>{formatCurrency(gstSplit.subtotal, currencyCode)}</span>
                  </div>
                  {gstSplit.taxRate > 0 && (
                    <>
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-[#525E56] dark:text-[#9AA39C]">
                          CGST ({gstSplit.taxRate / 2}%)
                        </span>
                        <span>{formatCurrency(gstSplit.cgst, currencyCode)}</span>
                      </div>
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-[#525E56] dark:text-[#9AA39C]">
                          SGST ({gstSplit.taxRate / 2}%)
                        </span>
                        <span>{formatCurrency(gstSplit.sgst, currencyCode)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-black/8 dark:border-white/10 text-sm font-bold font-mono">
                    <span>Total Paid</span>
                    <span className="text-[#4D7C0F] dark:text-[#82CB15]">
                      {formatCurrency(gstSplit.total, currencyCode)}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 h-10 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / Save PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedReceipt(null)}
                    className="h-10 px-4 rounded-xl border border-black/10 dark:border-white/12 text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })()}
      </Dialog>
    </div>
  );
}

export function MemberProfilePage() {
  const {
    firebaseUser,
    profile,
    tenant,
    tenantId,
    isDevPreviewSession,
    switchGymWorkspace,
    joinExistingGym,
    logout,
  } = useAuth();
  const { locale, setLocale, t } = useMemberLocale();
  const { perfPreference, effectivePerfMode, setPerfPreference } = useTheme();
  const { isInstalled, canInstall } = usePWAInstall();
  const { pushToast } = useToast();
  const {
    memberRecord,
    attendanceRecords,
    memberPayments,
    storeOrders,
    bodyMetrics,
    dailyHabits,
    saveBodyMetric,
    saveDailyHabit,
    signWaiver,
    reportEquipmentIssue,
  } = useOutletContext<MemberOutletContext>();

  const todayIso = formatLocalDateIso();
  const todayHabit = dailyHabits.find((h) => h.dateIso === todayIso);

  const [waterLitres, setWaterLitres] = useState(todayHabit?.waterLitres ?? 2.5);
  const [stepsCount, setStepsCount] = useState(todayHabit?.stepsCount ?? 7500);
  const [sleepHours, setSleepHours] = useState(todayHabit?.sleepHours ?? 7);
  const [workoutDone, setWorkoutDone] = useState(todayHabit?.workoutDone ?? true);

  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [squat1RmKg, setSquat1RmKg] = useState('');
  const [bench1RmKg, setBench1RmKg] = useState('');
  const [deadlift1RmKg, setDeadlift1RmKg] = useState('');

  const [equipName, setEquipName] = useState('');
  const [equipIssue, setEquipIssue] = useState('');

  const [showJoinGymModal, setShowJoinGymModal] = useState(false);
  const [newGymCode, setNewGymCode] = useState('');
  const [newGymPhone, setNewGymPhone] = useState('');
  const [switchingGymId, setSwitchingGymId] = useState<string | null>(null);
  const [joiningGymBusy, setJoiningGymBusy] = useState(false);

  const [exportingData, setExportingData] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const joinedClubs = useMemo(() => {
    const list = profile?.joinedTenants ?? [];
    if (list.length > 0) return list;
    if (tenantId) {
      return [
        {
          tenantId,
          gymName: tenant?.name || tenantId,
          gymSlug: tenant?.slug || tenantId,
          role: profile?.role || ('member' as const),
          memberId: memberRecord?.id || null,
        },
      ];
    }
    return [];
  }, [profile?.joinedTenants, profile?.role, tenantId, tenant?.name, tenant?.slug, memberRecord?.id]);

  const handleSwitchClub = async (targetTenantId: string, gymLabel: string) => {
    if (targetTenantId === tenantId) return;
    setSwitchingGymId(targetTenantId);
    try {
      await switchGymWorkspace(targetTenantId);
      pushToast({
        tone: 'success',
        title: `Switched to ${gymLabel}`,
        detail: 'Your Digital Pass, workouts, and store now reflect this club.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to switch club.',
      });
    } finally {
      setSwitchingGymId(null);
    }
  };

  const handleJoinAnotherClub = async (e: FormEvent) => {
    e.preventDefault();
    if (!newGymCode.trim()) return;
    setJoiningGymBusy(true);
    try {
      const joined = await joinExistingGym({
        gymCode: newGymCode.trim(),
        role: 'member',
        phone: newGymPhone.trim() || undefined,
      });
      setShowJoinGymModal(false);
      setNewGymCode('');
      setNewGymPhone('');
      pushToast({
        tone: 'success',
        title: `Joined ${joined.name}`,
        detail: 'Added to your multi-gym switcher and set as active club.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to join club.',
      });
    } finally {
      setJoiningGymBusy(false);
    }
  };

  const referralCode =
    memberRecord?.referralCode ||
    `${(tenant?.slug || 'GYM').slice(0, 4).toUpperCase()}-${(memberRecord?.id || 'MEM').slice(-5).toUpperCase()}`;

  const weightTrend = useMemo(
    () =>
      [...bodyMetrics]
        .sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)))
        .map((m) => m.weightKg)
        .filter((v): v is number => typeof v === 'number' && v > 0),
    [bodyMetrics],
  );

  const handleSaveHabit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveDailyHabit({ waterLitres, stepsCount, sleepHours, workoutDone });
      pushToast({ tone: 'success', title: 'Daily habits saved' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to save daily habits',
      });
    }
  };

  const handleSaveMetric = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await saveBodyMetric({
        weightKg: weightKg ? Number(weightKg) : null,
        bodyFatPct: bodyFatPct ? Number(bodyFatPct) : null,
        squat1RmKg: squat1RmKg ? Number(squat1RmKg) : null,
        bench1RmKg: bench1RmKg ? Number(bench1RmKg) : null,
        deadlift1RmKg: deadlift1RmKg ? Number(deadlift1RmKg) : null,
      });
      setWeightKg('');
      setBodyFatPct('');
      setSquat1RmKg('');
      setBench1RmKg('');
      setDeadlift1RmKg('');
      pushToast({ tone: 'success', title: 'Body stats & 1RM PR logged' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to log body stats',
      });
    }
  };

  const handleEquipReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!equipName.trim() || !equipIssue.trim()) return;
    try {
      await reportEquipmentIssue({ equipmentName: equipName, issueSummary: equipIssue });
      setEquipName('');
      setEquipIssue('');
      pushToast({
        tone: 'success',
        title: 'Maintenance ticket sent',
        detail: 'Club staff will inspect this equipment shortly.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to send maintenance ticket',
      });
    }
  };

  const handleExportMyData = async () => {
    setExportingData(true);
    try {
      let exportPayload: unknown;
      if (isDevPreviewSession || !firebaseUser) {
        exportPayload = {
          exportedAt: new Date().toISOString(),
          dpdpVersion: profile?.dpdpConsentVersion ?? '2026-dpdp-v1',
          account: {
            uid: profile?.uid ?? 'dev-preview-user',
            name: profile?.name ?? 'Member',
            email: profile?.email ?? '',
            dpdpConsentAcceptedAt: profile?.dpdpConsentAcceptedAt ?? null,
            dpdpConsentLocation: Boolean(profile?.dpdpConsentLocation),
            dpdpConsentHealthData: Boolean(profile?.dpdpConsentHealthData),
          },
          memberships: joinedClubs,
          records: {
            members: memberRecord ? [memberRecord] : [],
            attendance: attendanceRecords,
            bodyMetrics,
            dailyHabits,
            payments: memberPayments,
            storeOrders,
          },
          retentionNotice:
            'Statutory GST invoices and payment ledgers remain archived under "Deleted member" even after account deletion.',
        };
      } else {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/privacy/export', {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not export your personal data right now.');
        }
        exportPayload = data;
      }

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `fixia-dpdp-export-${formatLocalDateIso()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      pushToast({
        tone: 'success',
        title: 'Personal data exported (JSON)',
        detail: 'Your profile, consent timestamps, attendance, body stats, and GST receipts were downloaded.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to export personal data.',
      });
    } finally {
      setExportingData(false);
    }
  };

  const handleConfirmDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      if (isDevPreviewSession || !firebaseUser) {
        setShowDeleteAccountModal(false);
        setDeleteConfirmText('');
        pushToast({
          tone: 'info',
          title: 'Account anonymization simulated (Preview)',
          detail:
            'Personal fields cleared to "Deleted member"; statutory GST invoices & payment totals retained.',
        });
        return;
      }

      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/privacy/delete-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not delete account right now.');
      }
      setShowDeleteAccountModal(false);
      pushToast({
        tone: 'success',
        title: 'Account anonymized & deleted',
        detail:
          'Personal details cleared. Statutory GST invoices are retained under "Deleted member".',
      });
      await logout();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: err instanceof Error ? err.message : 'Unable to delete account.',
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={t('profile.eyebrow')}
        title={t('profile.title')}
        description={t('profile.description')}
      />

      <SolidPanel padding="none" className="divide-y divide-black/8 dark:divide-white/10 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">{t('profile.name')}</span>
          <span className="font-bold truncate">{profile?.name || 'Member'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">{t('profile.email')}</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">{t('profile.activeGym')}</span>
          <span className="font-bold truncate">{tenant?.name || '—'}</span>
        </div>
      </SolidPanel>

      {/* App Language (EN / Hindi), PWA Install & Low-End Android Performance Mode */}
      <SolidPanel padding="md" className="space-y-4" data-testid="member-app-preferences-panel">
        <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
          {t('profile.appPreferences')}
        </h3>

        {/* English / Hindi Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-bold">{t('profile.languageLabel')}</p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              {t('profile.languageHint')}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-1 gap-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setLocale('en')}
              data-testid="member-profile-lang-en"
              className={[
                'h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                locale === 'en'
                  ? 'bg-[#3DD6FF] text-[#0B0F14]'
                  : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0B0F14] dark:hover:text-white',
              ].join(' ')}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLocale('hi')}
              data-testid="member-profile-lang-hi"
              className={[
                'h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                locale === 'hi'
                  ? 'bg-[#3DD6FF] text-[#0B0F14]'
                  : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0B0F14] dark:hover:text-white',
              ].join(' ')}
            >
              हिंदी
            </button>
          </div>
        </div>

        {/* Low-End Android GPU / Reduced-Transparency Performance Mode */}
        <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-bold flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              {t('profile.perfLabel')}
              <span className="font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-black/6 dark:bg-white/10">
                {effectivePerfMode}
              </span>
            </p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              {t('profile.perfHint')}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-1 gap-1 self-start sm:self-auto">
            {(
              [
                { id: 'auto', label: t('profile.perfAuto') },
                { id: 'lite', label: t('profile.perfLite') },
                { id: 'full', label: t('profile.perfFull') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPerfPreference(opt.id)}
                data-testid={`perf-mode-${opt.id}`}
                className={[
                  'h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap',
                  perfPreference === opt.id
                    ? 'bg-[#82CB15] text-[#0A0C10]'
                    : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0B0F14] dark:hover:text-white',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* In-App PWA Install Row */}
        <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2">
            <Smartphone className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold">{t('profile.installTitle')}</p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                {t('profile.installHint')}
              </p>
            </div>
          </div>
          <div className="shrink-0">
            {isInstalled ? (
              <Badge tone="lime">{t('profile.installedBadge')}</Badge>
            ) : canInstall ? (
              <PWAInstallButton />
            ) : (
              <span className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                Chrome Menu → Add to Home Screen
              </span>
            )}
          </div>
        </div>
      </SolidPanel>

      {/* Multi-Gym Club Switcher & Join Another Club */}
      <GlassCard padding="md">
        <div data-testid="member-multi-gym-panel" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                {t('profile.myClubs')}
              </h3>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                Switch between branches or join another Fixia-powered gym with one login.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJoinGymModal(true)}
              data-testid="open-join-gym-modal-btn"
              className="h-8 px-3 rounded-xl bg-[#82CB15] text-[#0A0C10] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('profile.joinClub')}
            </button>
          </div>

          <div className="divide-y divide-black/8 dark:divide-white/10">
            {joinedClubs.map((club) => {
              const isCurrent = club.tenantId === tenantId;
              return (
                <div
                  key={club.tenantId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{club.gymName || club.tenantId}</p>
                    <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] truncate">
                      Code: {club.gymSlug || club.tenantId}
                    </p>
                  </div>
                  {isCurrent ? (
                    <Badge tone="lime">Active Pass</Badge>
                  ) : (
                    <button
                      type="button"
                      disabled={switchingGymId === club.tenantId}
                      onClick={() =>
                        void handleSwitchClub(club.tenantId, club.gymName || club.tenantId)
                      }
                      data-testid={`switch-gym-${club.tenantId}`}
                      className="h-8 px-3 rounded-xl border border-black/12 dark:border-white/15 hover:border-[#82CB15]/60 text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      {switchingGymId === club.tenantId ? 'Switching...' : 'Switch'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </GlassCard>

      <Dialog
        open={showJoinGymModal}
        onClose={() => setShowJoinGymModal(false)}
        title="Join Another Gym"
        subtitle="Enter the Gym Code shared by your second club's front desk to link it to your account."
      >
        <form onSubmit={(e) => void handleJoinAnotherClub(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Gym Code or Club Slug</label>
            <input
              type="text"
              required
              value={newGymCode}
              onChange={(e) => setNewGymCode(e.target.value)}
              placeholder="e.g. ironforge-hsr"
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Phone Number Registered at Club (Optional)
            </label>
            <input
              type="tel"
              value={newGymPhone}
              onChange={(e) => setNewGymPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={joiningGymBusy}
            className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold cursor-pointer"
          >
            {joiningGymBusy ? 'Linking Club...' : 'Link & Switch to Gym'}
          </button>
        </form>
      </Dialog>

      {/* Referral Glass Card */}
      <GlassCard padding="md" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <Share2 className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
            {t('profile.referFriend')}
          </h3>
          <span className="font-mono text-xs font-bold text-[#4D7C0F] dark:text-[#82CB15]">
            {referralCode}
          </span>
        </div>
        <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
          Invite friends to join {tenant?.name || 'the club'} and earn buddy perks.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(referralCode);
              pushToast({ tone: 'info', title: `Copied ${referralCode}` });
            }}
            className="flex-1 h-9 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold cursor-pointer"
          >
            {t('profile.copyCode')}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Train with me at ${tenant?.name || 'our gym'}! Use my referral code ${referralCode} when signing up on Fixia GymOS.`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 h-9 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center"
          >
            {t('profile.shareWhatsapp')}
          </a>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Daily Habits */}
        <SolidPanel padding="md">
          <form onSubmit={(e) => void handleSaveHabit(e)} className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              Today&apos;s Habits
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-[#525E56] dark:text-[#9AA39C] mb-1">
                  Water (L)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={waterLitres}
                  onChange={(e) => setWaterLitres(Number(e.target.value) || 0)}
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#525E56] dark:text-[#9AA39C] mb-1">
                  Steps
                </label>
                <input
                  type="number"
                  step="500"
                  value={stepsCount}
                  onChange={(e) => setStepsCount(Number(e.target.value) || 0)}
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#525E56] dark:text-[#9AA39C] mb-1">
                  Sleep (hrs)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={sleepHours}
                  onChange={(e) => setSleepHours(Number(e.target.value) || 0)}
                  className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2 font-mono"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={workoutDone}
                  onChange={(e) => setWorkoutDone(e.target.checked)}
                  className="rounded accent-[#82CB15]"
                />
                Workout done
              </label>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer"
              >
                Save Habits
              </button>
            </div>
          </form>
        </SolidPanel>

        {/* Body Stats & 1RM PRs */}
        <SolidPanel padding="md" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              Body Stats &amp; 1RM PRs
            </h3>
            {weightTrend.length >= 2 && (
              <MiniSparkline values={weightTrend} width={76} height={22} />
            )}
          </div>
          <form onSubmit={(e) => void handleSaveMetric(e)} className="grid grid-cols-2 gap-2 text-xs">
            <input
              type="number"
              step="0.1"
              placeholder="Weight (kg)"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 font-mono"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Body Fat %"
              value={bodyFatPct}
              onChange={(e) => setBodyFatPct(e.target.value)}
              className="h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 font-mono"
            />
            <input
              type="number"
              placeholder="Squat 1RM (kg)"
              value={squat1RmKg}
              onChange={(e) => setSquat1RmKg(e.target.value)}
              className="h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 font-mono"
            />
            <input
              type="number"
              placeholder="Bench 1RM (kg)"
              value={bench1RmKg}
              onChange={(e) => setBench1RmKg(e.target.value)}
              className="h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 font-mono"
            />
            <input
              type="number"
              placeholder="Deadlift 1RM (kg)"
              value={deadlift1RmKg}
              onChange={(e) => setDeadlift1RmKg(e.target.value)}
              className="h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-2.5 font-mono"
            />
            <button
              type="submit"
              className="h-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-white dark:text-[#0A0C10] font-bold cursor-pointer"
            >
              Log PR
            </button>
          </form>

          {bodyMetrics.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-black/8 dark:border-white/10 text-xs">
              {bodyMetrics.slice(0, 3).map((m) => (
                <div key={m.id} className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[#525E56] dark:text-[#9AA39C]">{m.recordedAt}</span>
                  <span>
                    {m.weightKg ? `${m.weightKg}kg` : ''}
                    {m.squat1RmKg ? ` · SQ ${m.squat1RmKg}` : ''}
                    {m.bench1RmKg ? ` · BP ${m.bench1RmKg}` : ''}
                    {m.deadlift1RmKg ? ` · DL ${m.deadlift1RmKg}` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SolidPanel>
      </div>

      {/* PAR-Q Digital Waiver */}
      <SolidPanel padding="md" className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold">PAR-Q Health &amp; Safety Waiver</p>
          <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
            {memberRecord?.waiverSignedAt
              ? `Signed on ${memberRecord.waiverSignedAt.slice(0, 10)}`
              : 'Tap to acknowledge club safety guidelines'}
          </p>
        </div>
        <button
          type="button"
          disabled={Boolean(memberRecord?.waiverSignedAt)}
          onClick={async () => {
            try {
              await signWaiver();
              pushToast({ tone: 'success', title: 'Digital safety waiver signed' });
            } catch (err) {
              pushToast({
                tone: 'error',
                title: err instanceof Error ? err.message : 'Unable to sign waiver',
              });
            }
          }}
          className="h-9 px-3.5 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          {memberRecord?.waiverSignedAt ? 'Signed' : 'Sign Waiver'}
        </button>
      </SolidPanel>

      {/* Equipment Issue Reporter */}
      <SolidPanel padding="md">
        <form onSubmit={(e) => void handleEquipReport(e)} className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5 text-amber-500" />
            Report Equipment Maintenance
          </h3>
          <input
            type="text"
            placeholder="Machine name (e.g. Cable Crossover #2)"
            value={equipName}
            onChange={(e) => setEquipName(e.target.value)}
            className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Issue (e.g. Frayed pulley cable)"
              value={equipIssue}
              onChange={(e) => setEquipIssue(e.target.value)}
              className="flex-1 h-9 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-xs"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-xl border border-black/10 dark:border-white/12 text-xs font-bold cursor-pointer"
            >
              Report
            </button>
          </div>
        </form>
      </SolidPanel>

      {/* DPDP Privacy & Data Rights */}
      <SolidPanel padding="md" className="space-y-3" data-testid="dpdp-privacy-panel">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
              {t('profile.privacyTitle')}
            </h3>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
              {profile?.dpdpConsentAcceptedAt
                ? `Location & health/body data consent recorded on ${String(profile.dpdpConsentAcceptedAt).slice(0, 10)}.`
                : 'Manage your DPDP data export and account anonymization rights.'}
            </p>
          </div>
          <Badge tone="lime">DPDP Ready</Badge>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exportingData}
            data-testid="dpdp-export-data-btn"
            onClick={() => void handleExportMyData()}
            className="h-9 px-3.5 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {exportingData ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {t('profile.downloadData')}
          </button>

          <button
            type="button"
            data-testid="dpdp-delete-account-btn"
            onClick={() => {
              setDeleteConfirmText('');
              setShowDeleteAccountModal(true);
            }}
            className="h-9 px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t('profile.deleteAccount')}
          </button>
        </div>

        <div className="pt-2 border-t border-black/8 dark:border-white/10 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#525E56] dark:text-[#9AA39C]">
          <Link to="/privacy" className="hover:text-[#4D7C0F] dark:hover:text-[#82CB15] underline">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-[#4D7C0F] dark:hover:text-[#82CB15] underline">
            Terms of Service
          </Link>
          <Link
            to="/refund-policy"
            className="hover:text-[#4D7C0F] dark:hover:text-[#82CB15] underline"
          >
            Refund Policy
          </Link>
          <Link to="/contact" className="hover:text-[#4D7C0F] dark:hover:text-[#82CB15] underline">
            Grievance &amp; Contact
          </Link>
        </div>
      </SolidPanel>

      <Dialog
        open={showDeleteAccountModal}
        onClose={() => setShowDeleteAccountModal(false)}
        title="Delete & Anonymize Account"
        subtitle="Personal data is permanently erased; statutory GST tax records are retained as required by Indian law."
      >
        <form onSubmit={(e) => void handleConfirmDeleteAccount(e)} className="space-y-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">What happens when you delete your account:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Your name, email, phone, address, emergency contact, and login link are permanently
                anonymized to <strong>&ldquo;Deleted member&rdquo;</strong>.
              </li>
              <li>
                Historical <strong>GST invoices and payment ledger records</strong> are retained
                with your name replaced by <strong>&ldquo;Deleted member&rdquo;</strong> to meet
                statutory tax retention laws.
              </li>
            </ul>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="dpdp-delete-confirm-input"
              className="block text-xs font-semibold text-[#0B0D0C] dark:text-[#F4F6F4]"
            >
              Type <span className="font-mono text-rose-600 dark:text-rose-400">DELETE</span> to
              confirm
            </label>
            <input
              id="dpdp-delete-confirm-input"
              data-testid="dpdp-delete-confirm-input"
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full h-10 rounded-xl border border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-[#0A0C10] px-3 text-sm font-mono uppercase"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowDeleteAccountModal(false)}
              className="h-9 px-3.5 rounded-xl border border-black/12 dark:border-white/12 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
              data-testid="dpdp-confirm-delete-submit"
              className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {deletingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Permanently Delete Account
            </button>
          </div>
        </form>
      </Dialog>

      <Link
        to="/member/plans"
        className="w-full h-11 rounded-xl solid-surface hover:border-[#82CB15]/50 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <Layers className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15]" />
        {t('profile.viewPlans')}
      </Link>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-rose-500/30 bg-rose-500/8 text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        {t('profile.signOut')}
      </button>
    </div>
  );
}
