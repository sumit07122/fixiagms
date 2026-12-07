import { useState } from 'react';
import { Crosshair, Loader2, MapPin } from 'lucide-react';

export interface ClubLocationValue {
  placeId?: string | null;
  formattedAddress?: string | null;
  lat: number | null;
  lng: number | null;
  locationUpdatedAt?: string | null;
  geofenceRadiusMeters?: number;
}

export function ClubLocationPicker({
  value,
  onChange,
}: {
  value: ClubLocationValue;
  onChange: (next: ClubLocationValue) => void;
  heightClass?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleUseCurrentGps = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation is not supported. Enter GPS coordinates manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({
          ...value,
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          locationUpdatedAt: new Date().toISOString(),
        });
      },
      (err) => {
        setLocating(false);
        setGeoError(err.message || 'Could not retrieve GPS coordinates.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <MapPin className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15]" />
          <span>Club Entrance Coordinates &amp; Address</span>
        </div>
        <button
          type="button"
          onClick={handleUseCurrentGps}
          disabled={locating}
          className="h-8 px-3 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Crosshair className="h-3.5 w-3.5" />
          )}
          <span>Use Current GPS</span>
        </button>
      </div>

      {geoError && (
        <p className="text-xs text-red-600 dark:text-red-400">{geoError}</p>
      )}

      <div className="space-y-2">
        <input
          type="text"
          value={value.formattedAddress ?? ''}
          onChange={(e) => onChange({ ...value, formattedAddress: e.target.value })}
          placeholder="Street address, landmark, city..."
          className="w-full h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] px-3 text-xs text-zinc-950 dark:text-zinc-50"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            step="0.000001"
            value={value.lat ?? ''}
            onChange={(e) =>
              onChange({
                ...value,
                lat: e.target.value === '' ? null : Number(e.target.value),
              })
            }
            placeholder="Latitude (e.g. 12.9716)"
            className="w-full h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] px-3 text-xs font-mono"
          />
          <input
            type="number"
            step="0.000001"
            value={value.lng ?? ''}
            onChange={(e) =>
              onChange({
                ...value,
                lng: e.target.value === '' ? null : Number(e.target.value),
              })
            }
            placeholder="Longitude (e.g. 77.6412)"
            className="w-full h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] px-3 text-xs font-mono"
          />
        </div>
      </div>
    </div>
  );
}
