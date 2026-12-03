import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CalendarClock, Loader2, Plus, Users, X, XCircle } from 'lucide-react';
import type { GymClass, GymClassCategory } from '../../types/schema';
import { formatLocalDateIso } from '../../utils/gymOperations';
import type { OwnerOutletContext } from './OwnerLayout';

const CATEGORIES: GymClassCategory[] = ['Strength', 'HIIT', 'Yoga', 'CrossFit', 'MMA', 'Cardio'];

export function ClassesPage() {
  const { classes, classBookings, saveClass, cancelClass } =
    useOutletContext<OwnerOutletContext>();

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<GymClass | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GymClassCategory>('HIIT');
  const [instructorName, setInstructorName] = useState('');
  const [dateIso, setDateIso] = useState(formatLocalDateIso());
  const [startTime, setStartTime] = useState('18:30');
  const [durationMin, setDurationMin] = useState(45);
  const [capacity, setCapacity] = useState(15);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreateModal = () => {
    setSelectedClass(null);
    setTitle('');
    setCategory('HIIT');
    setInstructorName('');
    setDateIso(formatLocalDateIso());
    setStartTime('18:30');
    setDurationMin(45);
    setCapacity(15);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveClass({
        id: selectedClass?.id,
        title,
        category,
        instructorName,
        dateIso,
        startTime,
        durationMin,
        capacity,
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save class.');
    } finally {
      setSaving(false);
    }
  };

  const sortedClasses = [...classes].sort((a, b) =>
    `${a.dateIso} ${a.startTime}`.localeCompare(`${b.dateIso} ${b.startTime}`),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Group Classes &amp; Batch Schedule</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Create classes with strict capacity caps so members can reserve spots from their phone.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Schedule Class
        </button>
      </div>

      {sortedClasses.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-12 text-center space-y-3">
          <CalendarClock className="h-8 w-8 mx-auto text-[#82cb15]" />
          <h3 className="text-lg font-bold">No classes scheduled yet</h3>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            Add morning Yoga, evening HIIT, or weekend Strength batches so your members can reserve spots in advance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedClasses.map((cls) => {
            const bookedList = classBookings.filter(
              (b) => b.classId === cls.id && b.status === 'booked',
            );
            return (
              <div
                key={cls.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] text-xs font-semibold">
                      {cls.category}
                    </span>
                    <span
                      className={[
                        'text-xs font-semibold capitalize',
                        cls.status === 'cancelled' ? 'text-red-500' : 'text-zinc-500',
                      ].join(' ')}
                    >
                      {cls.status}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-zinc-950 dark:text-white">{cls.title}</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Coach: <span className="font-medium text-zinc-800 dark:text-zinc-200">{cls.instructorName}</span>
                    </p>
                  </div>

                  <div className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                    {cls.dateIso} · {cls.startTime} ({cls.durationMin} mins)
                  </div>

                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Users className="h-3.5 w-3.5 text-[#82cb15]" />
                      {cls.bookedCount} / {cls.capacity} spots booked
                    </span>
                    {bookedList.length > 0 && (
                      <span className="text-zinc-500 truncate max-w-[140px]">
                        {bookedList.map((b) => b.memberName).join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                {cls.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => void cancelClass(cls.id)}
                    className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Class
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Schedule Group Class</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium">Class Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Evening Kettlebell HIIT"
                  className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GymClassCategory)}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Instructor</label>
                  <input
                    type="text"
                    required
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder="Coach Vikram"
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Date</label>
                  <input
                    type="date"
                    required
                    value={dateIso}
                    onChange={(e) => setDateIso(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Duration (mins)</label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    required
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Capacity (spots)</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full h-11 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Publish Class'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
