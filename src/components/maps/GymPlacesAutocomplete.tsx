import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search } from 'lucide-react';
import { isMapsQuotaError } from '../../utils/geofenceAttendance';

export interface SelectedPlaceLocation {
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  locationUpdatedAt: string;
}

export function GymPlacesAutocomplete({
  value,
  onSelect,
  placeholder = 'Search gym street address, landmark, or area...',
  className = '',
}: {
  value?: string;
  onSelect: (place: SelectedPlaceLocation) => void;
  placeholder?: string;
  className?: string;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(value || '');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof value === 'string' && value !== query && !open) {
      setQuery(value);
    }
  }, [value, open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!placesLib || trimmed.length < 3 || !open) {
      if (trimmed.length < 3) {
        setSuggestions([]);
      }
      return;
    }

    if (lastFetchedRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setLoading(true);
      setErrorMsg(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['in'],
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res?.suggestions ?? []);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setLoading(false);
          setSuggestions([]);
          if (isMapsQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setErrorMsg('Unable to search places right now. Enter coordinates or pick on map.');
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, query, open]);

  const handleChoose = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
        });
        const loc = place.location;
        if (!loc) {
          setErrorMsg('Selected place has no GPS coordinates.');
          setLoading(false);
          return;
        }
        const formatted = place.formattedAddress || pred.text.text;
        const picked: SelectedPlaceLocation = {
          placeId: place.id || pred.placeId || '',
          name: place.displayName || pred.mainText?.text || formatted,
          formattedAddress: formatted,
          lat: loc.lat(),
          lng: loc.lng(),
          locationUpdatedAt: new Date().toISOString(),
        };
        setQuery(formatted);
        setOpen(false);
        setSuggestions([]);
        sessionTokenRef.current = null;
        lastFetchedRef.current = null;
        onSelect(picked);
      } catch (err: unknown) {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg('Could not fetch place coordinates.');
      } finally {
        setLoading(false);
      }
    },
    [onSelect],
  );

  return (
    <div className={`relative ${className}`}>
      <div className="relative">
        <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label="Search gym address"
          className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
        />
        {loading && (
          <Loader2 className="h-4 w-4 animate-spin text-[#82cb15] absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {errorMsg && <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">{errorMsg}</p>}

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-30 mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl max-h-60 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800"
        >
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleChoose(suggestion)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 flex items-start gap-2.5 text-xs"
                >
                  <MapPin className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-zinc-900 dark:text-white">
                      {pred.mainText?.text || pred.text.text}
                    </div>
                    {pred.secondaryText?.text && (
                      <div className="text-zinc-500 dark:text-zinc-400">{pred.secondaryText.text}</div>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
