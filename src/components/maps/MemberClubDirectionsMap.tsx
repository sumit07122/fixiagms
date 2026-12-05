import { useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';
import { MapsProviderWrapper } from './MapsProviderWrapper';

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
  const [showInfo, setShowInfo] = useState(false);

  if (typeof gymLat !== 'number' || typeof gymLng !== 'number') {
    return (
      <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4 text-xs text-[#525E56] dark:text-[#9AA39C]">
        Club coordinates are not pinned yet. Ask the front desk to set the club location under Settings.
      </div>
    );
  }

  const googleMapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${gymLat},${gymLng}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 text-[#525E56] dark:text-[#9AA39C] min-w-0">
          <MapPin className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15] shrink-0" />
          <span className="truncate">{gymAddress || gymName}</span>
        </div>

        <a
          href={googleMapsDirUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-bold shrink-0 shadow-sm shadow-[#82CB15]/20"
        >
          Google Maps Directions
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      <MapsProviderWrapper>
        <div className="w-full h-60 rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 relative">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: gymLat, lng: gymLng }}
            defaultZoom={16}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          >
            <AdvancedMarker
              position={{ lat: gymLat, lng: gymLng }}
              onClick={() => setShowInfo(true)}
            >
              <Pin background="#82CB15" borderColor="#14532d" glyphColor="#0A0C10" />
            </AdvancedMarker>

            {showInfo && (
              <InfoWindow
                position={{ lat: gymLat, lng: gymLng }}
                onCloseClick={() => setShowInfo(false)}
              >
                <div className="text-xs text-zinc-900 p-0.5 space-y-0.5">
                  <p className="font-bold">{gymName}</p>
                  {gymAddress && <p className="text-zinc-600">{gymAddress}</p>}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>
      </MapsProviderWrapper>
    </div>
  );
}
