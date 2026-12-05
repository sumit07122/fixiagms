import { useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { Crosshair, Loader2, MapPin } from 'lucide-react';
import { MapsProviderWrapper } from './MapsProviderWrapper';
import { GymPlacesAutocomplete, type SelectedPlaceLocation } from './GymPlacesAutocomplete';

export interface ClubLocationValue {
  placeId?: string | null;
  formattedAddress?: string | null;
  lat: number | null;
  lng: number | null;
  locationUpdatedAt?: string | null;
  geofenceRadiusMeters?: number;
}

const DEFAULT_INDIA_CENTER = { lat: 12.9716, lng: 77.5946 };

export function ClubLocationPicker({
  value,
  onChange,
  heightClass = 'h-72',
}: {
  value: ClubLocationValue;
  onChange: (next: ClubLocationValue) => void;
  heightClass?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const effectiveLat = typeof value.lat === 'number' ? value.lat : DEFAULT_INDIA_CENTER.lat;
  const effectiveLng = typeof value.lng === 'number' ? value.lng : DEFAULT_INDIA_CENTER.lng;
  const hasPin = typeof value.lat === 'number' && typeof value.lng === 'number';
  const radiusLabel = `${value.geofenceRadiusMeters ?? 100}m geofence`;

  const handleUseCurrentGps = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation is not supported on this device. Enter coordinates manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChange({
          ...value,
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          locationUpdatedAt: new Date().toISOString(),
        });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Allow location access in browser settings or enter coordinates manually.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('GPS lookup timed out. Step near a window and try again, or enter coordinates manually.');
        } else {
          setGeoError('Could not detect GPS location right now. Enter latitude & longitude manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const handlePlaceSelect = (place: SelectedPlaceLocation) => {
    setGeoError(null);
    onChange({
      ...value,
      placeId: place.placeId,
      formattedAddress: place.formattedAddress,
      lat: place.lat,
      lng: place.lng,
      locationUpdatedAt: place.locationUpdatedAt,
    });
  };

  const gpsCaptureBar = (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <button
        type="button"
        disabled={locating}
        onClick={handleUseCurrentGps}
        data-testid="capture-club-gps-btn"
        className="h-10 px-3.5 rounded-xl bg-[#82CB15]/15 hover:bg-[#82CB15]/25 border border-[#82CB15]/40 text-[#4D7C0F] dark:text-[#82CB15] text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
      >
        {locating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Crosshair className="h-3.5 w-3.5" />
        )}
        {locating ? 'Detecting Club GPS...' : 'Use My Current GPS Location'}
      </button>

      {hasPin && (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">
          <MapPin className="h-3.5 w-3.5 text-[#82CB15] shrink-0" />
          {effectiveLat.toFixed(5)}, {effectiveLng.toFixed(5)} · {radiusLabel}
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {gpsCaptureBar}

      {geoError && (
        <p className="rounded-xl bg-rose-500/12 border border-rose-500/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {geoError}
        </p>
      )}

      <MapsProviderWrapper
        fallback={
          <div className="space-y-3 rounded-xl border border-black/10 dark:border-white/10 p-4 bg-black/[0.02] dark:bg-white/[0.03]">
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
              Stand inside your club and tap <strong>Use My Current GPS Location</strong> above, or enter exact latitude &amp; longitude coordinates for live GPS Geofence Check-In and Google Maps directions.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-[#525E56] dark:text-[#9AA39C]">
                  Latitude
                </span>
                <input
                  type="number"
                  step="0.000001"
                  value={value.lat ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      lat: e.target.value ? Number(e.target.value) : null,
                      locationUpdatedAt: new Date().toISOString(),
                    })
                  }
                  placeholder="e.g. 12.971600"
                  className="w-full h-10 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] text-xs font-mono"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-semibold text-[#525E56] dark:text-[#9AA39C]">
                  Longitude
                </span>
                <input
                  type="number"
                  step="0.000001"
                  value={value.lng ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      lng: e.target.value ? Number(e.target.value) : null,
                      locationUpdatedAt: new Date().toISOString(),
                    })
                  }
                  placeholder="e.g. 77.641200"
                  className="w-full h-10 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] text-xs font-mono"
                />
              </label>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <GymPlacesAutocomplete
            value={value.formattedAddress ?? ''}
            onSelect={handlePlaceSelect}
            className="w-full"
          />

          <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 relative`}>
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: effectiveLat, lng: effectiveLng }}
              center={{ lat: effectiveLat, lng: effectiveLng }}
              defaultZoom={hasPin ? 17 : 12}
              gestureHandling="greedy"
              disableDefaultUI={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={(ev) => {
                const latLng = ev.detail?.latLng;
                if (!latLng) return;
                onChange({
                  ...value,
                  lat: Number(latLng.lat.toFixed(6)),
                  lng: Number(latLng.lng.toFixed(6)),
                  locationUpdatedAt: new Date().toISOString(),
                });
              }}
            >
              {hasPin && (
                <AdvancedMarker
                  position={{ lat: effectiveLat, lng: effectiveLng }}
                  draggable
                  onDragEnd={(ev) => {
                    const pos = ev.latLng;
                    if (!pos) return;
                    onChange({
                      ...value,
                      lat: Number(pos.lat().toFixed(6)),
                      lng: Number(pos.lng().toFixed(6)),
                      locationUpdatedAt: new Date().toISOString(),
                    });
                  }}
                >
                  <Pin background="#82CB15" borderColor="#14532d" glyphColor="#0A0C10" />
                </AdvancedMarker>
              )}
            </GoogleMap>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525E56] dark:text-[#9AA39C]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#82CB15] shrink-0" />
              {hasPin
                ? `Entrance Pin: ${effectiveLat.toFixed(5)}, ${effectiveLng.toFixed(5)} · Drag pin to fine-tune`
                : 'Search address, click map, or tap Use My Current GPS Location.'}
            </span>
            <span className="font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
              GPS Geofence ({radiusLabel})
            </span>
          </div>
        </div>
      </MapsProviderWrapper>
    </div>
  );
}
