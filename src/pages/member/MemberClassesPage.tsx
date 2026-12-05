import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, Users, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { computeMemberValidity } from '../../utils/gymOperations';
import type { MemberOutletContext } from './MemberLayout';

export function MemberClassesPage() {
  const { firebaseUser } = useAuth();
  const { memberRecord, classes, classBookings } = useOutletContext<MemberOutletContext>();

  const [busyClassId, setBusyClassId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const upcomingClasses = [...classes]
    .filter((c) => c.status !== 'cancelled')
    .sort((a, b) => `${a.dateIso} ${a.startTime}`.localeCompare(`${b.dateIso} ${b.startTime}`));

  const bookedClassIds = new Set(
    classBookings.filter((b) => b.status === 'booked').map((b) => b.classId),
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
    setNotice(null);
    if (!firebaseUser) {
      setError('Sign in with your verified member account to book a class spot.');
      return;
    }

    setBusyClassId(classId);
    try {
      const token = await firebaseUser.getIdToken();
      const endpoint = currentlyBooked ? '/api/classes/cancel' : '/api/classes/book';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ classId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not update your class booking.');
      }
      setNotice(currentlyBooked ? 'Booking cancelled.' : 'Spot reserved! See you in class.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update booking.');
    } finally {
      setBusyClassId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Group Classes</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Reserve your spot in upcoming strength, HIIT, yoga, or conditioning batches.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-[#82cb15]/10 border border-[#82cb15]/40 px-3.5 py-2.5 text-xs text-zinc-800 dark:text-zinc-100">
          {notice}
        </div>
      )}

      {membershipInactive && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Your gym pass is inactive or expired. Renew to book new classes.</span>
          </div>
          <Link
            to="/member/plans"
            className="shrink-0 font-semibold text-amber-950 dark:text-amber-100 underline"
          >
            Renew
          </Link>
        </div>
      )}

      {upcomingClasses.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-8 text-center space-y-2">
          <CalendarClock className="h-8 w-8 mx-auto text-[#82cb15]" />
          <p className="text-sm font-bold">No group classes scheduled yet</p>
          <p className="text-xs text-zinc-500">
            Check back soon once your gym owner publishes this week&apos;s class batches.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {upcomingClasses.map((cls) => {
            const isBooked = bookedClassIds.has(cls.id);
            const spotsLeft = Math.max(0, cls.capacity - cls.bookedCount);
            const isFull = spotsLeft <= 0 && !isBooked;
            const isBusy = busyClassId === cls.id;

            return (
              <div
                key={cls.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-md bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] text-[10px] font-semibold">
                      {cls.category}
                    </span>
                    <h3 className="text-sm font-bold mt-1">{cls.title}</h3>
                    <p className="text-xs text-zinc-500">with {cls.instructorName}</p>
                  </div>
                  <div className="text-right text-xs font-mono">
                    <p className="font-semibold">{cls.startTime}</p>
                    <p className="text-zinc-500">{cls.dateIso}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  <span className="text-xs text-zinc-500 inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-[#82cb15]" />
                    {spotsLeft} spots left
                  </span>

                  <button
                    type="button"
                    disabled={isBusy || isFull || (membershipInactive && !isBooked)}
                    onClick={() => void handleToggleBooking(cls.id, isBooked)}
                    className={[
                      'h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50',
                      isBooked
                        ? 'border border-zinc-200 dark:border-zinc-700 text-red-600 dark:text-red-400'
                        : 'bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10]',
                    ].join(' ')}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isBooked ? (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Spot
                      </>
                    ) : isFull ? (
                      'Class Full'
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Book Spot
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
