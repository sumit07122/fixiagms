import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { MapPin } from 'lucide-react';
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
  const effectiveLat = typeof value.lat === 'number' ? value.lat : DEFAULT_INDIA_CENTER.lat;
  const effectiveLng = typeof value.lng === 'number' ? value.lng : DEFAULT_INDIA_CENTER.lng;
  const hasPin = typeof value.lat === 'number' && typeof value.lng === 'number';

  const handlePlaceSelect = (place: SelectedPlaceLocation) => {
    onChange({
      ...value,
      placeId: place.placeId,
      formattedAddress: place.formattedAddress,
      lat: place.lat,
      lng: place.lng,
      locationUpdatedAt: place.locationUpdatedAt,
    });
  };

  return (
    <MapsProviderWrapper
      fallback={
        <div className="space-y-3 rounded-xl border border-black/10 dark:border-white/10 p-4 bg-black/[0.02] dark:bg-white/[0.03]">
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
            Enter club latitude &amp; longitude coordinates for your Public Club Microsite and Google Maps directions.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="number"
              step="0.000001"
              value={value.lat ?? ''}
              onChange={(e) =>
                onChange({ ...value, lat: e.target.value ? Number(e.target.value) : null })
              }
              placeholder="Latitude (e.g. 12.9716)"
              className="h-10 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] text-xs font-mono"
            />
            <input
              type="number"
              step="0.000001"
              value={value.lng ?? ''}
              onChange={(e) =>
                onChange({ ...value, lng: e.target.value ? Number(e.target.value) : null })
              }
              placeholder="Longitude (e.g. 77.6412)"
              className="h-10 px-3 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] text-xs font-mono"
            />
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
              ? `Pinned Coordinates: ${effectiveLat.toFixed(5)}, ${effectiveLng.toFixed(5)} · Click or drag pin to adjust entrance`
              : 'Search address or click map to drop your club entrance pin.'}
          </span>
          <span className="font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
            Club Directions &amp; Microsite Pin
          </span>
        </div>
      </div>
    </MapsProviderWrapper>
  );
}
