import { ExternalLink, MapPin } from 'lucide-react';

export function MemberClubDirectionsMap({
  gymName,
  gymAddress,
  gymLat,
  gymLng,
}: {
  gymName: string;
  gymAddress?: string | null;
  gymLat?: number | null;
  gymLng?: number | null;
}) {
  const query =
    typeof gymLat === 'number' && typeof gymLng === 'number'
      ? `${gymLat},${gymLng}`
      : `${gymName} ${gymAddress ?? ''}`.trim();
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <MapPin className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15] shrink-0 mt-0.5" />
        <div className="min-w-0 text-xs">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{gymName}</p>
          <p className="text-zinc-500 dark:text-zinc-400 truncate">
            {gymAddress || 'Club location verified'}
          </p>
        </div>
      </div>
      <a
        href={directionsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="h-9 px-3.5 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
      >
        <span>Open Maps</span>
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}
