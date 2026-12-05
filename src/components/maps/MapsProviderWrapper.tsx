import { type ReactNode } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';

export function getGoogleMapsApiKey(): string {
  return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
}

export function MapsProviderWrapper({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    return (
      <>
        {fallback ?? (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 text-xs text-zinc-500">
            Interactive map unavailable — configure Google Maps API key to enable club map pins and routes.
          </div>
        )}
      </>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="IN">
      {children}
    </APIProvider>
  );
}
