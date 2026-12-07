import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Dumbbell,
  Loader2,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { computeMemberValidity } from '../../utils/gymOperations';
import { buildClassIcsContent } from '../../utils/gstReports';
import { resolveRolePermissions } from '../../utils/tenant';
import type { MemberOutletContext } from './MemberLayout';
import { Badge, PageHeader, SolidPanel } from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

export function MemberClassesPage() {
  const { tenant } = useAuth();
  const { pushToast } = useToast();
  const {
    memberRecord,
    classes,
    classBookings,
    classWaitlists,
    ptSessions,
    rolePermissions: contextPermissions,
    toggleClassBooking,
    joinClassWaitlist,
  } = useOutletContext<MemberOutletContext>();

  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canJoinWaitlist = rolePermissions.member.canJoinWaitlist;

  const [busyClassId, setBusyClassId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upcomingClasses = [...classes]
    .filter((c) => c.status !== 'cancelled')
    .sort((a, b) => `${a.dateIso} ${a.startTime}`.localeCompare(`${b.dateIso} ${b.startTime}`));

  const bookedClassIds = new Set(
    classBookings.filter((b) => b.status === 'booked').map((b) => b.classId),
  );
  const waitlistedClassIds = new Set(
    classWaitlists.filter((w) => w.status === 'waiting').map((w) => w.classId),
  );

  const validity = memberRecord
    ? computeMemberValidity(memberRecord.expiryDate, memberRecord.status)
    : null;
  const membershipInactive = Boolean(
    memberRecord &&
      validity &&
      validity.category !== 'active' &&
      validity.category !== 'expiring',
  );

  const handleToggleBooking = async (classId: string, currentlyBooked: boolean) => {
    setError(null);
    setBusyClassId(classId);
    try {
      await toggleClassBooking(classId, currentlyBooked);
      pushToast({
        tone: currentlyBooked ? 'info' : 'success',
        title: currentlyBooked ? 'Booking cancelled' : 'Spot reserved! See you in class.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update booking.');
    } finally {
      setBusyClassId(null);
    }
  };

  const handleJoinWaitlist = async (classId: string) => {
    setError(null);
    setBusyClassId(classId);
    try {
      const res = await joinClassWaitlist(classId);
      pushToast({
        tone: 'info',
        title: res.alreadyWaiting ? 'Already on waitlist' : 'Added to FIFO waitlist',
        detail: 'You will be auto-enrolled if a spot opens.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join waitlist.');
    } finally {
      setBusyClassId(null);
    }
  };

  const handleDownloadIcs = (cls: (typeof upcomingClasses)[number]) => {
    const ics = buildClassIcsContent(
      cls,
      tenant?.name || 'Fixia GMS',
      tenant?.formattedAddress || tenant?.address,
    );
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cls.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: 'info', title: 'Calendar invite (.ics) downloaded' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Club Schedule"
        title="Group Classes & PT"
        description="Reserve class spots, join waitlists when full, export calendar invites, or view upcoming 1-on-1 PT."
      />

      {error && (
        <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {membershipInactive && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Your gym pass is inactive or expired. Renew to book new classes.</span>
          </div>
          <Link to="/member/plans" className="shrink-0 font-bold underline">
            Renew
          </Link>
        </div>
      )}

      {upcomingClasses.length === 0 ? (
        <SolidPanel padding="lg" className="text-center space-y-2">
          <CalendarClock className="h-8 w-8 mx-auto text-[#82CB15]" />
          <p className="text-sm font-bold">No group classes scheduled yet</p>
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
            Check back soon once your gym publishes this week&apos;s class batches.
          </p>
        </SolidPanel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {upcomingClasses.map((cls) => {
            const isBooked = bookedClassIds.has(cls.id);
            const isWaitlisted = waitlistedClassIds.has(cls.id);
            const spotsLeft = Math.max(0, cls.capacity - cls.bookedCount);
            const isFull = spotsLeft <= 0 && !isBooked;
            const isBusy = busyClassId === cls.id;
            const fillPct = Math.min(100, Math.round((cls.bookedCount / Math.max(1, cls.capacity)) * 100));

            return (
              <SolidPanel key={cls.id} padding="md" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge tone="lime">{cls.category}</Badge>
                      <h3 className="text-sm font-bold mt-1.5">{cls.title}</h3>
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                        with {cls.instructorName}
                      </p>
                    </div>
                    <div className="text-right text-xs font-mono">
                      <p className="font-bold">{cls.startTime}</p>
                      <p className="text-[#525E56] dark:text-[#9AA39C]">{cls.dateIso}</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                        {spotsLeft} spots left
                      </span>
                      <span>
                        {cls.bookedCount}/{cls.capacity}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          fillPct >= 100 ? 'bg-amber-500' : 'bg-[#82CB15]'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => handleDownloadIcs(cls)}
                    title="Export to Calendar (.ics)"
                    className="h-9 px-2.5 rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    .ICS
                  </button>

                  {isFull ? (
                    canJoinWaitlist ? (
                      <button
                        type="button"
                        disabled={isBusy || isWaitlisted || membershipInactive}
                        onClick={() => void handleJoinWaitlist(cls.id)}
                        className="h-9 px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isWaitlisted ? (
                          'Waitlisted'
                        ) : (
                          'Join Waitlist'
                        )}
                      </button>
                    ) : (
                      <span className="h-9 px-3 rounded-xl border border-black/10 dark:border-white/10 text-[11px] font-semibold text-[#525E56] dark:text-[#9AA39C] inline-flex items-center">
                        Class Full
                      </span>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || (membershipInactive && !isBooked)}
                      onClick={() => void handleToggleBooking(cls.id, isBooked)}
                      className={[
                        'h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50',
                        isBooked
                          ? 'border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] shadow-sm shadow-[#82CB15]/20',
                      ].join(' ')}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isBooked ? (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Spot
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Book Spot
                        </>
                      )}
                    </button>
                  )}
                </div>
              </SolidPanel>
            );
          })}
        </div>
      )}

      {ptSessions.length > 0 && (
        <SolidPanel padding="md" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] flex items-center gap-1.5">
            <Dumbbell className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
            Upcoming 1-on-1 PT Sessions
          </h3>
          {ptSessions.slice(0, 5).map((pt) => (
            <div
              key={pt.id}
              className="flex items-center justify-between text-xs py-2 border-b border-black/6 dark:border-white/8 last:border-0"
            >
              <div>
                <p className="font-bold">{pt.focus}</p>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                  {pt.trainerName || 'Personal Trainer'} · {pt.durationMin || pt.durationMins || 60} min
                </p>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <Clock className="h-3 w-3 text-[#4D7C0F] dark:text-[#82CB15]" />
                {pt.sessionDate || pt.scheduledDate} {pt.startTime || pt.scheduledTime}
              </span>
            </div>
          ))}
        </SolidPanel>
      )}
    </div>
  );
}
