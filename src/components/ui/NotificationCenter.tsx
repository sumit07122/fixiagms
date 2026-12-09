import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, CalendarCheck2, CheckCheck, CreditCard, Sparkles, Wrench } from 'lucide-react';
import type { AppNotificationItem, NotificationCategory } from '../../utils/dashboardAnalytics';
import { BottomSheet, Drawer, IconButton, StatusBadge } from './LiquidGlass';

const CATEGORY_META: Record<NotificationCategory, { label: string; icon: typeof Bell }> = {
  renewals: { label: 'Renewals', icon: AlertTriangle },
  payments: { label: 'Payments', icon: CreditCard },
  attendance: { label: 'Attendance', icon: CalendarCheck2 },
  operations: { label: 'Operations', icon: Wrench },
};

export function NotificationCenter({
  items,
}: {
  items: AppNotificationItem[];
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState<'all' | NotificationCategory>('all');
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.has(item.id)).length,
    [items, readIds],
  );

  const visibleItems = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.category === filter)),
    [items, filter],
  );

  const markAllRead = () => {
    setReadIds(new Set(items.map((i) => i.id)));
  };

  const handleOpenItem = (item: AppNotificationItem) => {
    setReadIds((prev) => new Set(prev).add(item.id));
    setOpen(false);
    navigate(item.to);
  };

  const content = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['all', 'renewals', 'payments', 'attendance', 'operations'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={[
                'h-8 px-2.5 rounded-xl text-xs font-semibold capitalize whitespace-nowrap shrink-0 cursor-pointer border transition-colors',
                filter === cat
                  ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                  : 'bg-white/70 dark:bg-[#151A18] text-[#525E56] dark:text-[#9AA39C] border-black/10 dark:border-white/10',
              ].join(' ')}
            >
              {cat}
            </button>
          ))}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer hover:underline"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Mark read
          </button>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <div className="solid-surface rounded-2xl p-8 text-center space-y-2">
          <div className="h-10 w-10 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center mx-auto">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">All caught up</p>
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
            No active operational alerts in this category right now.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;
            const isUnread = !readIds.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleOpenItem(item)}
                className={[
                  'w-full solid-surface rounded-2xl p-3.5 text-left flex items-start gap-3 transition-all duration-150 cursor-pointer hover:border-[#82CB15]/45',
                  isUnread ? 'border-[#82CB15]/30' : 'opacity-80',
                ].join(' ')}
              >
                <div
                  className={[
                    'h-9 w-9 rounded-xl flex items-center justify-center shrink-0',
                    item.severity === 'urgent'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : item.severity === 'warning'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15]',
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0A0C10] dark:text-[#F5F7F5] leading-snug">
                      {item.title}
                    </p>
                    <StatusBadge
                      label={meta.label}
                      tone={
                        item.severity === 'urgent'
                          ? 'rose'
                          : item.severity === 'warning'
                            ? 'amber'
                            : 'lime'
                      }
                    />
                  </div>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      <IconButton
        icon={Bell}
        label="Open notification center"
        badgeCount={unreadCount}
        onClick={() => setOpen(true)}
      />

      {!isMobile ? (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          title="Notification Center"
          subtitle="Live renewals, payment proofs, attendance & operations"
          widthClass="sm:max-w-md"
        >
          {content}
        </Drawer>
      ) : (
        <BottomSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Notification Center"
          subtitle="Live operational alerts"
        >
          {content}
        </BottomSheet>
      )}
    </>
  );
}
