import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CalendarClock, Loader2, Pencil, Plus, Users, XCircle } from 'lucide-react';
import type { GymClass, GymClassCategory } from '../../types/schema';
import { formatLocalDateIso } from '../../utils/gymOperations';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FormField,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

const CATEGORIES: GymClassCategory[] = ['Strength', 'HIIT', 'Yoga', 'CrossFit', 'MMA', 'Cardio'];
const INPUT_CLASS =
  'w-full h-10 rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 px-3.5 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15]';

export function ClassesPage() {
  const toast = useToast();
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

  const openEditModal = (cls: GymClass) => {
    setSelectedClass(cls);
    setTitle(cls.title);
    setCategory(cls.category);
    setInstructorName(cls.instructorName);
    setDateIso(cls.dateIso);
    setStartTime(cls.startTime);
    setDurationMin(cls.durationMin);
    setCapacity(cls.capacity);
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
      toast.success(`Scheduled ${title}.`);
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
      <PageHeader
        eyebrow="Group Fitness & Capacity"
        title="Group Classes & Batch Schedule"
        subtitle="Create capacity-capped batches so members reserve spots and check in cleanly."
        actions={
          <ActionButton variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
            Schedule Class
          </ActionButton>
        }
      />

      {sortedClasses.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No classes scheduled yet"
          description="Add morning Yoga, evening HIIT, or Strength batches so members can reserve spots."
          action={
            <ActionButton variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
              Schedule First Class
            </ActionButton>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {sortedClasses.map((cls) => {
            const bookedList = classBookings.filter(
              (b) => b.classId === cls.id && b.status === 'booked',
            );
            const fillPct = Math.min(100, Math.round((cls.bookedCount / Math.max(1, cls.capacity)) * 100));
            return (
              <SolidPanel key={cls.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge label={cls.category} tone="lime" />
                    <StatusBadge
                      label={cls.status}
                      tone={cls.status === 'cancelled' ? 'rose' : 'green'}
                      dot
                    />
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold">{cls.title}</h3>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      Coach: <strong className="text-[#0A0C10] dark:text-[#F5F7F5]">{cls.instructorName}</strong>
                    </p>
                  </div>

                  <p className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">
                    {cls.dateIso} · {cls.startTime} ({cls.durationMin} min)
                  </p>

                  <div className="space-y-1.5 pt-2 border-t border-black/6 dark:border-white/6">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Users className="h-3.5 w-3.5 text-[#82CB15]" />
                        {cls.bookedCount} / {cls.capacity} spots
                      </span>
                      <span className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                        {fillPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#82CB15] transition-all duration-200"
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                    {bookedList.length > 0 && (
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                        Booked: {bookedList.map((b) => b.memberName).join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                {cls.status !== 'cancelled' && (
                  <div className="flex items-center gap-2">
                    <ActionButton
                      variant="secondary"
                      size="sm"
                      icon={Pencil}
                      onClick={() => openEditModal(cls)}
                    >
                      Edit
                    </ActionButton>
                    <ActionButton
                      variant="secondary"
                      size="sm"
                      icon={XCircle}
                      onClick={() =>
                        void cancelClass(cls.id)
                          .then(() => toast.info(`Cancelled ${cls.title}.`))
                          .catch((err) =>
                            toast.error(err instanceof Error ? err.message : 'Unable to cancel class.'),
                          )
                      }
                    >
                      Cancel
                    </ActionButton>
                  </div>
                )}
              </SolidPanel>
            );
          })}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Group Class"
        subtitle="Publish immediately to the Member Portal class booking calendar"
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <FormField label="Class Title" htmlFor="cls-title">
            <input
              id="cls-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Evening Kettlebell HIIT"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Category" htmlFor="cls-cat">
              <select
                id="cls-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as GymClassCategory)}
                className={INPUT_CLASS}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Instructor" htmlFor="cls-inst">
              <input
                id="cls-inst"
                type="text"
                required
                value={instructorName}
                onChange={(e) => setInstructorName(e.target.value)}
                placeholder="Coach Vikram"
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" htmlFor="cls-date">
              <input
                id="cls-date"
                type="date"
                required
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
            <FormField label="Start Time" htmlFor="cls-time">
              <input
                id="cls-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Duration (min)" htmlFor="cls-dur">
              <input
                id="cls-dur"
                type="number"
                min={15}
                max={240}
                required
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
            <FormField label="Capacity (spots)" htmlFor="cls-cap">
              <input
                id="cls-cap"
                type="number"
                min={1}
                max={200}
                required
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
            <ActionButton variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              variant="primary"
              size="sm"
              icon={saving ? Loader2 : Plus}
              disabled={saving}
            >
              Publish Class
            </ActionButton>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
