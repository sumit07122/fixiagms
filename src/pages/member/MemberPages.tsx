import { useMemo, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crosshair,
  Flame,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Navigation,
  PauseCircle,
  QrCode,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Snowflake,
  Trophy,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import QRCode from 'qrcode';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { MemberClubDirectionsMap } from '../../components/maps/MemberClubDirectionsMap';
import type { MemberOutletContext } from './MemberLayout';
import type { Plan } from '../../types/schema';
import { formatCurrency } from '../../utils/tenant';
import { computeMemberValidity, formatLocalDateIso } from '../../utils/gymOperations';
import {
  computeCheckInStreak,
  computeGstTaxSplit,
  formatAttendanceMethodLabel,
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

export function MemberPassPage() {
  const { profile, tenant } = useAuth();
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
    toggleLeaderboardOptIn,
  } = useOutletContext<MemberOutletContext>();

  const [checkBusy, setCheckBusy] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [lastDistanceM, setLastDistanceM] = useState<number | null>(null);
  const [gpsStatusNote, setGpsStatusNote] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const gymName = tenant?.name || 'Fixia GymOS';
  const clubHasGpsPin = typeof tenant?.lat === 'number' && typeof tenant?.lng === 'number';
  const geofenceRadiusM = clampGeofenceRadius(tenant?.geofenceRadiusMeters);
  const geofenceEnabled = clubHasGpsPin && tenant?.geofenceAutoPrompt !== false;
  const memberName = memberRecord?.name || profile?.name || 'Member';
  const expiryDate = memberRecord?.expiryDate || '';
  const planName = memberRecord?.planName || 'Membership';
  const todayIso = formatLocalDateIso();

  const validity = expiryDate ? computeMemberValidity(expiryDate, memberRecord?.status) : null;
  const membershipActive =
    !validity || (!validity.isExpired && validity.category !== 'paused' && validity.category !== 'pending');

  const statusLabel =
    validity?.category === 'pending'
      ? 'Pending Activation'
      : validity?.category === 'paused'
        ? 'Paused / Frozen'
        : validity?.isExpired
          ? 'Expired'
          : validity?.isExpiringSoon
            ? 'Expiring Soon'
            : 'Active';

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
        timeout: 10000,
        maximumAge: 15000,
      });
    });

  const handleGpsCheckIn = async () => {
    if (!membershipActive) {
      setBannerError('Your membership is inactive. Renew your plan to check in.');
      return;
    }
    if (!clubHasGpsPin || typeof tenant?.lat !== 'number' || typeof tenant?.lng !== 'number') {
      await handleManualPassCheckIn();
      return;
    }
    setCheckBusy(true);
    setLocatingGps(true);
    setBannerError(null);
    setGpsStatusNote('Checking your GPS distance from the club...');

    try {
      const pos = await requestCurrentPosition();
      const userLat = Number(pos.coords.latitude.toFixed(6));
      const userLng = Number(pos.coords.longitude.toFixed(6));
      const distanceMeters = Math.round(
        calculateDistanceMeters(
          { lat: userLat, lng: userLng },
          { lat: tenant.lat, lng: tenant.lng },
        ),
      );
      setLastDistanceM(distanceMeters);
      setLocatingGps(false);

      if (distanceMeters > geofenceRadiusM) {
        setGpsStatusNote(null);
        setBannerError(
          `You are ${distanceMeters}m away from ${gymName}. Move within ${geofenceRadiusM}m of the club entrance to GPS check in.`,
        );
        return;
      }

      const res = await recordPassCheckIn({
        lat: userLat,
        lng: userLng,
        distanceMeters,
        verifiedByGps: true,
      });
      setGpsStatusNote(`GPS verified · ${distanceMeters}m from entrance`);
      pushToast({
        tone: 'success',
        title: res.alreadyActive ? 'Already checked in' : `GPS Verified (${distanceMeters}m)`,
        detail: `Checked in at ${gymName}. Tap Check Out when you finish.`,
      });
    } catch (err) {
      setLocatingGps(false);
      setGpsStatusNote(null);
      const geoErr = err as GeolocationPositionError | Error;
      if ('code' in geoErr && typeof geoErr.code === 'number') {
        if (geoErr.code === 1) {
          setBannerError(
            'Location permission denied. Allow browser location for GPS Check-In, or use Digital Pass / Front Desk below.',
          );
        } else if (geoErr.code === 3) {
          setBannerError('GPS signal timed out indoors. Try again near the entrance or use Digital Pass below.');
        } else {
          setBannerError('Unable to read GPS coordinates right now. Try again or use Digital Pass below.');
        }
      } else {
        setBannerError(err instanceof Error ? err.message : 'Unable to record GPS check-in.');
      }
    } finally {
      setCheckBusy(false);
    }
  };

  const handleManualPassCheckIn = async () => {
    if (!membershipActive) {
      setBannerError('Your membership is inactive. Renew your plan to check in.');
      return;
    }
    setCheckBusy(true);
    setBannerError(null);
    try {
      const res = await recordPassCheckIn();
      pushToast({
        tone: 'success',
        title: res.alreadyActive ? 'Already checked in' : `Checked in at ${gymName}`,
        detail: 'Tap Check Out when you finish your workout.',
      });
    } catch (err) {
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
        | { lat: number; lng: number; distanceMeters: number; verifiedByGps: boolean }
        | undefined;
      if (clubHasGpsPin && typeof tenant?.lat === 'number' && typeof tenant?.lng === 'number') {
        try {
          const pos = await requestCurrentPosition();
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const distanceMeters = Math.round(
            calculateDistanceMeters(
              { lat, lng },
              { lat: tenant.lat, lng: tenant.lng },
            ),
          );
          gpsPayload = { lat, lng, distanceMeters, verifiedByGps: true };
        } catch {
          // Non-blocking: allow checkout even if indoor GPS is weak
        }
      }
      const res = await recordPassCheckOut(activeSession.id, gpsPayload);
      setGpsStatusNote(null);
      pushToast({
        tone: 'success',
        title: 'Checked out cleanly',
        detail: `Session logged (${res.durationMinutes} min). Great work today!`,
      });
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to record check-out.');
    } finally {
      setCheckBusy(false);
    }
  };

  const memberCode = memberRecord?.id ? memberRecord.id.slice(-8).toUpperCase() : 'MEMBER';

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
                {streakDays}d Streak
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
                : 'Active'
            }
            sublabel="left"
            color={validity?.isExpired ? '#ef4444' : '#82CB15'}
          />
        </div>

        {/* Live GPS Geofence & Digital Pass Check-In / Check-Out */}
        <div
          data-testid="digital-pass-checkin-card"
          className="relative rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/8 dark:border-white/10 p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-bold">
                  {activeSession
                    ? 'Checked In on Floor'
                    : geofenceEnabled
                      ? 'GPS Geofence Check-In'
                      : 'Digital Pass Check-In'}
                </p>
                {geofenceEnabled && (
                  <Badge tone={lastDistanceM !== null && lastDistanceM <= geofenceRadiusM ? 'lime' : 'neutral'}>
                    <Navigation className="h-3 w-3 mr-1 inline" />
                    {lastDistanceM !== null
                      ? `${lastDistanceM}m away · ${geofenceRadiusM}m zone`
                      : `${geofenceRadiusM}m GPS zone`}
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-1">
                {loading
                  ? 'Verifying membership...'
                  : activeSession
                    ? `Checked in at ${new Date(
                        String(activeSession.checkInTime || activeSession.createdAt),
                      ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${
                        typeof activeSession.checkInDistanceM === 'number'
                          ? ` · GPS ${activeSession.checkInDistanceM}m`
                          : ''
                      }`
                    : geofenceEnabled
                      ? `Tap below at ${gymName} to verify your GPS location within ${geofenceRadiusM}m.`
                      : 'Tap below when you arrive at the club, or check in at the front desk.'}
              </p>
            </div>
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 mt-1 ${
                activeSession
                  ? 'bg-[#20D477] shadow-[0_0_10px_#20D477]'
                  : 'bg-[#82CB15]/50'
              }`}
            />
          </div>

          {gpsStatusNote && !bannerError && (
            <p className="text-xs text-[#4D7C0F] dark:text-[#82CB15] bg-[#82CB15]/10 border border-[#82CB15]/25 rounded-xl px-3 py-2">
              {gpsStatusNote}
            </p>
          )}

          {bannerError && (
            <p className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/12 border border-rose-500/25 rounded-xl px-3 py-2">
              {bannerError}
            </p>
          )}

          {activeSession ? (
            <button
              type="button"
              disabled={checkBusy}
              onClick={() => void handleCheckOut()}
              data-testid="pass-checkout-btn"
              className="w-full h-11 rounded-xl bg-[#0A0C10] dark:bg-white text-white dark:text-[#0A0C10] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {checkBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Check Out Now
            </button>
          ) : geofenceEnabled ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={checkBusy || !membershipActive || loading}
                onClick={() => void handleGpsCheckIn()}
                data-testid="pass-gps-checkin-btn"
                className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm shadow-[#82CB15]/30"
              >
                {checkBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Crosshair className="h-4 w-4" />
                )}
                {locatingGps ? 'Verifying GPS Location...' : 'Verify GPS & Check In'}
              </button>
              <button
                type="button"
                disabled={checkBusy || !membershipActive || loading}
                onClick={() => void handleManualPassCheckIn()}
                data-testid="pass-checkin-btn"
                className="w-full h-9 rounded-xl border border-black/10 dark:border-white/12 text-[11px] font-semibold text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5" />
                Indoor / Front Desk Digital Pass Check-In
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={checkBusy || !membershipActive || loading}
              onClick={() => void handleManualPassCheckIn()}
              data-testid="pass-checkin-btn"
              className="w-full h-11 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm shadow-[#82CB15]/30"
            >
              {checkBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              Tap to Check In
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-black/8 dark:border-white/10 flex items-center justify-between text-xs">
          <div>
            <p className="text-[#525E56] dark:text-[#9AA39C]">Valid Until</p>
            <p className="font-mono font-bold text-sm tabular-nums mt-0.5">
              {expiryDate || 'Not set'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[#525E56] dark:text-[#9AA39C]">Branch</p>
            <p className="font-bold text-sm mt-0.5">{tenant?.city || 'Main Branch'}</p>
          </div>
        </div>
      </GlassCard>

      {tenant?.noticeBoard && (
        <GlassCard padding="md" className="flex items-start gap-3">
          <Megaphone className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] mt-0.5 shrink-0" />
          <div className="text-xs space-y-1">
            <p className="font-bold">Club Notice Board</p>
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
              Interactive Anatomy
            </p>
            <h3 className="text-sm sm:text-base font-bold tracking-tight truncate">
              Muscle Explorer &amp; Workout Builder
            </h3>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
              Tap 20 muscle regions, watch animated form guides &amp; log personal routines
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
                  Nutrition Today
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
                  Gym Store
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
                  Next Class
                </p>
                <p className="text-sm font-bold truncate">
                  {nextClass ? nextClass.title : 'Book a Class'}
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
                  <p className="font-bold">{formatAttendanceMethodLabel(entry.method)}</p>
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
          Privacy-first attendance: zero background GPS or location tracking. Visits are logged only
          when you tap Check In on your Digital Pass or verify at the front desk.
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
  const { firebaseUser, profile, tenant, tenantId, isDevPreviewSession } = useAuth();
  const { pushToast } = useToast();
  const {
    plans,
    memberRecord,
    memberPayments,
    walletBalanceInr,
    installments,
    loading,
    requestSelfFreeze,
  } = useOutletContext<MemberOutletContext>();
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

  const gymHasUpi = Boolean(tenant?.gymUpiVpa && tenant.gymUpiVpa.includes('@'));
  const pendingVerifications = memberPayments.filter((p) => p.status === 'pending_verification');
  const maxSelfFreeze = tenant?.selfFreezeMaxDays ?? 21;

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
      if (firebaseUser) {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/member-payments/upi/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ planId: plan.id }),
        }).catch(() => null);
        if (res?.ok) {
          const data = (await res.json()) as MemberUpiOrder;
          setUpiOrder(data);
          return;
        }
        if (res && res.status < 500 && res.status !== 404) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Could not create UPI checkout order.');
        }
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

      if (firebaseUser && tenantId) {
        const targetMemberId = memberRecord?.id || firebaseUser.uid;
        await setDoc(doc(db, 'tenants', tenantId, 'payments', orderId), {
          tenantId,
          memberId: targetMemberId,
          memberName: memberRecord?.name || profile?.name || 'Member',
          planId: plan.id,
          planName: plan.name,
          amount: plan.price,
          currency: plan.currency,
          method: 'UPI',
          status: 'pending',
          gateway: 'direct_upi',
          gatewayOrderId: orderId,
          createdAt: serverTimestamp(),
        });
      }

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
      let submittedViaApi = false;
      if (firebaseUser) {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/member-payments/upi/verify-utr', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderId: upiOrder.orderId, utr: cleaned }),
        }).catch(() => null);
        if (res?.ok) {
          const data = (await res.json().catch(() => ({}))) as { message?: string };
          submittedViaApi = true;
          setSubmittedNotice(
            data.message ||
              'UTR submitted! Your gym owner will approve and extend your pass shortly.',
          );
        } else if (res && res.status < 500 && res.status !== 404) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Could not submit UTR.');
        }
      }

      if (!submittedViaApi) {
        if (firebaseUser && tenantId) {
          await updateDoc(doc(db, 'tenants', tenantId, 'payments', upiOrder.orderId), {
            status: 'pending_verification',
            gatewayPaymentId: cleaned,
          });
        }
        setSubmittedNotice(
          'UTR submitted! Your gym owner will approve and extend your pass shortly.',
        );
      }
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
            <button
              type="button"
              onClick={() => setShowFreezeModal(true)}
              className="h-9 px-3.5 rounded-xl border border-black/10 dark:border-white/12 glass-chrome text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Snowflake className="h-3.5 w-3.5 text-sky-500" />
              Freeze Plan
            </button>
          ) : undefined
        }
      />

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

      {memberPayments.filter((p) => p.status === 'paid').length > 0 && (
        <SolidPanel padding="md" className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
            Recent Receipts
          </h3>
          {memberPayments
            .filter((p) => p.status === 'paid')
            .slice(0, 5)
            .map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between text-xs py-2 border-b border-black/6 dark:border-white/8 last:border-0"
              >
                <div>
                  <p className="font-bold">{p.planName || 'Membership'}</p>
                  <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                    {p.invoiceNo || p.id} · {(p.paidAt || '').slice(0, 10)}
                  </p>
                </div>
                <span className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                  {formatCurrency(p.amount, p.currency)}
                </span>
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
    </div>
  );
}

export function MemberProfilePage() {
  const { profile, tenant, logout } = useAuth();
  const { pushToast } = useToast();
  const {
    memberRecord,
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
    await saveDailyHabit({ waterLitres, stepsCount, sleepHours, workoutDone });
    pushToast({ tone: 'success', title: 'Daily habits saved' });
  };

  const handleSaveMetric = async (e: FormEvent) => {
    e.preventDefault();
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
  };

  const handleEquipReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!equipName.trim() || !equipIssue.trim()) return;
    await reportEquipmentIssue({ equipmentName: equipName, issueSummary: equipIssue });
    setEquipName('');
    setEquipIssue('');
    pushToast({
      tone: 'success',
      title: 'Maintenance ticket sent',
      detail: 'Club staff will inspect this equipment shortly.',
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Member Account"
        title="Profile & Progress"
        description="Personal details, daily habits, 1RM records, referral pass, and safety waiver."
      />

      <SolidPanel padding="none" className="divide-y divide-black/8 dark:divide-white/10 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Name</span>
          <span className="font-bold truncate">{profile?.name || 'Member'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Email</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-[#525E56] dark:text-[#9AA39C]">Gym</span>
          <span className="font-bold truncate">{tenant?.name || '—'}</span>
        </div>
      </SolidPanel>

      {/* Referral Glass Card */}
      <GlassCard padding="md" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <Share2 className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
            Refer a Friend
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
            Copy Code
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Train with me at ${tenant?.name || 'our gym'}! Use my referral code ${referralCode} when signing up on Fixia GymOS.`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 h-9 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold inline-flex items-center justify-center"
          >
            Share on WhatsApp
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
          onClick={() => {
            void signWaiver();
            pushToast({ tone: 'success', title: 'Digital safety waiver signed' });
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

      <Link
        to="/member/plans"
        className="w-full h-11 rounded-xl solid-surface hover:border-[#82CB15]/50 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <Layers className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15]" />
        View Plans, Freeze &amp; Renewals
      </Link>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-rose-500/30 bg-rose-500/8 text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign Out
      </button>
    </div>
  );
}
