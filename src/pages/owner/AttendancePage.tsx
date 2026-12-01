import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  CalendarCheck2,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  QrCode,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { RenewMembershipModal } from '../../components/owner/RenewMembershipModal';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Member } from '../../types/schema';
import {
  computeMemberValidity,
  findMemberByScanInput,
  findRecentCheckIn,
  formatTimeShort,
  getAttendanceDate,
  getTodaysAttendance,
} from '../../utils/gymOperations';

type CheckInFeedback =
  | {
      kind: 'success';
      memberName: string;
      daysRemaining: number;
      method: 'QR' | 'Manual';
    }
  | {
      kind: 'duplicate';
      memberName: string;
      lastCheckInLabel: string;
    }
  | {
      kind: 'expired';
      member: Member;
      daysOverdue: number;
    }
  | {
      kind: 'inactive';
      member: Member;
      statusLabel: string;
    }
  | {
      kind: 'not_found';
      message: string;
    };

const SCANNER_REGION_ID = 'frontdesk-qr-reader';

export function AttendancePage() {
  const { tenant } = useAuth();
  const { plans, members, attendance, loading, recordCheckIn, renewMember } =
    useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [feedback, setFeedback] = useState<CheckInFeedback | null>(null);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [renewTarget, setRenewTarget] = useState<Member | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const membersRef = useRef<Member[]>(members);
  const attendanceRef = useRef(attendance);

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  useEffect(() => {
    attendanceRef.current = attendance;
  }, [attendance]);

  const todaysCheckIns = useMemo(() => getTodaysAttendance(attendance), [attendance]);

  const manualMatches = useMemo(() => {
    const query = manualQuery.trim().toLowerCase();
    if (!query) {
      return members.slice(0, 6);
    }
    return members
      .filter((m) => {
        const haystack = [m.name, m.phone ?? '', m.email ?? '', m.qrCodeToken ?? '', m.id]
          .join(' ')
          .toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 8);
  }, [members, manualQuery]);

  const handleMemberCheckIn = useCallback(
    async (member: Member, method: 'QR' | 'Manual') => {
      const validity = computeMemberValidity(member.expiryDate, member.status);

      if (validity.category === 'pending' || validity.category === 'paused') {
        setFeedback({
          kind: 'inactive',
          member,
          statusLabel: validity.category === 'pending' ? 'Pending Activation' : 'Paused',
        });
        return;
      }

      if (validity.isExpired) {
        setFeedback({
          kind: 'expired',
          member,
          daysOverdue: validity.daysOverdue,
        });
        return;
      }

      const recent = findRecentCheckIn(attendanceRef.current, member.id);
      if (recent) {
        setFeedback({
          kind: 'duplicate',
          memberName: member.name,
          lastCheckInLabel: formatTimeShort(getAttendanceDate(recent)?.toISOString()),
        });
        return;
      }

      setCheckingInId(member.id);
      try {
        await recordCheckIn(member, method);
        setFeedback({
          kind: 'success',
          memberName: member.name,
          daysRemaining: validity.daysRemaining,
          method,
        });
      } catch (err) {
        setFeedback({
          kind: 'not_found',
          message: err instanceof Error ? err.message : 'Unable to record check-in.',
        });
      } finally {
        setCheckingInId(null);
      }
    },
    [recordCheckIn],
  );

  const handleQrDecoded = useCallback(
    async (decodedText: string) => {
      const cleaned = decodedText.trim();
      const nowMs = Date.now();
      if (
        cleaned === lastScanRef.current.token &&
        nowMs - lastScanRef.current.at < 2500
      ) {
        return;
      }
      lastScanRef.current = { token: cleaned, at: nowMs };

      const matched = findMemberByScanInput(membersRef.current, cleaned);
      if (!matched) {
        setFeedback({
          kind: 'not_found',
          message: `No gym member matches QR code "${cleaned}".`,
        });
        return;
      }

      await handleMemberCheckIn(matched, 'QR');
    },
    [handleMemberCheckIn],
  );

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        await instance.stop();
      } catch {
        // Ignore if scanner was already stopped
      }
      try {
        instance.clear();
      } catch {
        // Ignore clear errors
      }
    }
    setCameraActive(false);
    setCameraBusy(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraBusy(true);
    try {
      const scanner = new Html5Qrcode(SCANNER_REGION_ID);
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void handleQrDecoded(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        },
      );
      setCameraActive(true);
    } catch (err) {
      scannerRef.current = null;
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Use Manual Check-In below.`
          : 'Camera permission unavailable. Use Manual Check-In below.',
      );
    } finally {
      setCameraBusy(false);
    }
  }, [handleQrDecoded]);

  useEffect(() => {
    return () => {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        void instance
          .stop()
          .then(() => instance.clear())
          .catch(() => {});
      }
    };
  }, []);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualQuery.trim();
    if (!trimmed) return;

    const exact = findMemberByScanInput(members, trimmed);
    if (exact) {
      await handleMemberCheckIn(exact, 'Manual');
      return;
    }

    if (manualMatches.length === 1) {
      await handleMemberCheckIn(manualMatches[0], 'Manual');
      return;
    }

    setFeedback({
      kind: 'not_found',
      message: `No unique member found for "${trimmed}". Select a member from the list below.`,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {todaysCheckIns.length} check-ins today · 2-hour duplicate guard active
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-0.5">
          QR Check-In &amp; Attendance
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Scan member QR passes with your front-desk webcam or search manually to log entry.
        </p>
      </div>

      {/* Status Feedback Banner */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={[
            'rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
            feedback.kind === 'success'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100'
              : feedback.kind === 'duplicate'
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100'
                : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-100',
          ].join(' ')}
        >
          <div className="flex items-start gap-3">
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-lime-400 shrink-0 mt-0.5" />
            ) : feedback.kind === 'duplicate' ? (
              <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            )}

            <div className="text-sm">
              {feedback.kind === 'success' && (
                <>
                  <p className="font-bold">
                    Checked in: {feedback.memberName} ({feedback.method})
                  </p>
                  <p className="text-xs opacity-90 mt-0.5 font-mono tabular-nums">
                    {feedback.daysRemaining} days remaining on active membership
                  </p>
                </>
              )}
              {feedback.kind === 'duplicate' && (
                <>
                  <p className="font-bold">
                    Already checked in: {feedback.memberName}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    Duplicate check-ins are blocked within 2 hours (last entry at{' '}
                    {feedback.lastCheckInLabel}).
                  </p>
                </>
              )}
              {feedback.kind === 'expired' && (
                <>
                  <p className="font-bold">
                    Membership expired: {feedback.member.name}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5 font-mono tabular-nums">
                    {feedback.daysOverdue} days overdue (expired {feedback.member.expiryDate}). Check-in
                    blocked until renewed.
                  </p>
                </>
              )}
              {feedback.kind === 'inactive' && (
                <>
                  <p className="font-bold">
                    {feedback.statusLabel}: {feedback.member.name}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    Assign or renew a membership plan before allowing front-desk check-in.
                  </p>
                </>
              )}
              {feedback.kind === 'not_found' && (
                <p className="font-semibold">{feedback.message}</p>
              )}
            </div>
          </div>

          {(feedback.kind === 'expired' || feedback.kind === 'inactive') && (
            <button
              type="button"
              onClick={() => setRenewTarget(feedback.member)}
              className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {feedback.kind === 'inactive' ? 'Activate Plan' : 'Renew Now'}
            </button>
          )}
        </div>
      )}

      {/* 2-Column Front-Desk Scanner + Today's Check-Ins Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Front-Desk Scanner */}
        <section className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">Front-Desk Scanner</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Webcam QR reader or quick member search fallback
              </p>
            </div>

            <button
              type="button"
              disabled={cameraBusy}
              onClick={() => void (cameraActive ? stopCamera() : startCamera())}
              className={[
                'h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0',
                cameraActive
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950',
              ].join(' ')}
            >
              {cameraActive ? (
                <>
                  <CameraOff className="h-4 w-4" aria-hidden="true" />
                  Stop Camera
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  Start Camera
                </>
              )}
            </button>
          </div>

          {/* Webcam QR Viewport */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden relative min-h-[240px] flex flex-col items-center justify-center">
            <div id={SCANNER_REGION_ID} className="w-full" />
            {!cameraActive && (
              <div className="p-6 text-center space-y-2 max-w-sm">
                <div className="h-12 w-12 rounded-xl bg-zinc-900 border border-zinc-800 text-lime-400 flex items-center justify-center mx-auto">
                  <QrCode className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold">Camera scanner is paused</p>
                <p className="text-xs text-zinc-400">
                  {cameraError ||
                    'Click Start Camera to scan a member pass, or use Manual Check-In below.'}
                </p>
              </div>
            )}
          </div>

          {/* Manual Check-In Fallback */}
          <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="manual-checkin-search" className="sr-only">
                  Manual check-in search by name, phone, or QR token
                </label>
                <input
                  id="manual-checkin-search"
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Manual Check-In: search name, phone, or paste QR token..."
                  className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Lookup &amp; Check In
              </button>
            </form>

            {loading ? (
              <p className="text-xs text-zinc-500 py-2">Loading members...</p>
            ) : manualMatches.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
                No members found matching your search.
              </p>
            ) : (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                {manualMatches.map((member) => {
                  const validity = computeMemberValidity(member.expiryDate, member.status);
                  const isBusy = checkingInId === member.id;
                  return (
                    <div
                      key={member.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{member.name}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono tabular-nums">
                          {member.qrCodeToken || member.id} ·{' '}
                          {validity.category === 'pending'
                            ? 'Pending activation'
                            : validity.category === 'paused'
                              ? 'Paused'
                              : validity.isExpired
                                ? `Expired (${validity.daysOverdue}d ago)`
                                : `${validity.daysRemaining}d left`}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleMemberCheckIn(member, 'Manual')}
                        aria-label={`Check in ${member.name}`}
                        className={[
                          'h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap',
                          validity.isExpired
                            ? 'border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                            : 'bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950',
                        ].join(' ')}
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Check In
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Today's Check-Ins Live Feed */}
        <section className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Today&apos;s Check-Ins</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Live front-desk &amp; QR attendance stream
              </p>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-lime-400">
              {todaysCheckIns.length}
            </span>
          </div>

          {todaysCheckIns.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <div className="h-10 w-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center mx-auto">
                <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold">No check-ins recorded today</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Scan a QR pass or click Check In on a member to record today&apos;s first visit.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-[540px] overflow-y-auto">
              {todaysCheckIns.map((entry) => (
                <div
                  key={entry.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{entry.memberName}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Method: {entry.method === 'qr' ? 'QR' : entry.method === 'staff' ? 'Manual' : entry.method}
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-300 shrink-0">
                    {formatTimeShort(entry.checkInTime ?? entry.checkedInAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <RenewMembershipModal
        open={Boolean(renewTarget)}
        member={renewTarget}
        plans={plans}
        currency={currency}
        onClose={() => setRenewTarget(null)}
        onConfirm={async (input) => {
          const updated = await renewMember(input);
          const validity = computeMemberValidity(updated.expiryDate, updated.status);
          await recordCheckIn(updated, 'Manual');
          setFeedback({
            kind: 'success',
            memberName: updated.name,
            daysRemaining: validity.daysRemaining,
            method: 'Manual',
          });
        }}
      />
    </div>
  );
}
