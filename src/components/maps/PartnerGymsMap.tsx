import { MapPin } from 'lucide-react';
import type { Tenant } from '../../types/schema';

export function PartnerGymsMap({
  tenants,
  onSelectTenant,
}: {
  tenants: Tenant[];
  onSelectTenant?: (tenant: Tenant) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {tenants.map((t) => {
        const pinned = typeof t.lat === 'number' && typeof t.lng === 'number';
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelectTenant?.(t)}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] hover:border-[#82cb15]/55 p-3.5 text-left space-y-1.5 cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                {t.name}
              </p>
              <span
                className={[
                  'text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold',
                  pinned
                    ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500',
                ].join(' ')}
              >
                {pinned ? 'GPS Pinned' : 'No Pin'}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0 text-[#82cb15]" />
              <span className="truncate">{t.formattedAddress || t.city}</span>
            </p>
          </button>
        );
      })}
    </div>
  );
}
