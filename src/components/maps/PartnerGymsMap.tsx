import { useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import type { Tenant } from '../../types/schema';
import { MapsProviderWrapper } from './MapsProviderWrapper';

export function PartnerGymsMap({
  tenants,
  onSelectTenant,
}: {
  tenants: Tenant[];
  onSelectTenant?: (tenant: Tenant) => void;
}) {
  const pinnedGyms = tenants.filter(
    (t) => typeof t.lat === 'number' && typeof t.lng === 'number',
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedGym = pinnedGyms.find((t) => t.id === selectedId) ?? null;

  const center =
    pinnedGyms[0] && typeof pinnedGyms[0].lat === 'number' && typeof pinnedGyms[0].lng === 'number'
      ? { lat: pinnedGyms[0].lat, lng: pinnedGyms[0].lng }
      : { lat: 20.5937, lng: 78.9629 };

  return (
    <MapsProviderWrapper>
      <div className="w-full h-[460px] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={center}
          defaultZoom={pinnedGyms.length <= 1 ? 12 : 5}
          gestureHandling="greedy"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          {pinnedGyms.map((gym) => {
            const isSuspended = gym.status === 'suspended' || gym.subscriptionStatus === 'expired';
            const isTrial = gym.subscriptionStatus === 'trialing';
            const bg = isSuspended ? '#ef4444' : isTrial ? '#f59e0b' : '#82cb15';
            const border = isSuspended ? '#7f1d1d' : isTrial ? '#78350f' : '#14532d';

            return (
              <AdvancedMarker
                key={gym.id}
                position={{ lat: gym.lat!, lng: gym.lng! }}
                onClick={() => setSelectedId(gym.id)}
              >
                <Pin background={bg} borderColor={border} glyphColor="#09090b" />
              </AdvancedMarker>
            );
          })}

          {selectedGym && typeof selectedGym.lat === 'number' && typeof selectedGym.lng === 'number' && (
            <InfoWindow
              position={{ lat: selectedGym.lat, lng: selectedGym.lng }}
              onCloseClick={() => setSelectedId(null)}
            >
              <div className="p-1 min-w-[190px] text-zinc-900">
                <p className="font-bold text-sm">{selectedGym.name}</p>
                <p className="text-xs text-zinc-600 mt-0.5">
                  {selectedGym.formattedAddress || selectedGym.city}
                </p>
                <p className="text-xs mt-1.5 font-medium">
                  Status:{' '}
                  <span className="uppercase font-semibold">
                    {selectedGym.status === 'suspended'
                      ? 'Suspended'
                      : selectedGym.subscriptionStatus || 'Active'}
                  </span>
                  {' · '}₹{selectedGym.monthlyRateInr ?? 999}/mo
                </p>
                {onSelectTenant && (
                  <button
                    type="button"
                    onClick={() => onSelectTenant(selectedGym)}
                    className="mt-2 w-full py-1.5 px-2.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800"
                  >
                    Manage Gym
                  </button>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </MapsProviderWrapper>
  );
}
