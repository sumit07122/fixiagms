interface DevDistanceSimulatorProps {
  simDistanceM: number;
  geofenceRadiusM: number;
  simPermissionDenied: boolean;
  onDistanceChange: (distanceM: number) => void;
  onTogglePermissionDenied: () => void;
}

export function DevDistanceSimulator({
  simDistanceM,
  geofenceRadiusM,
  simPermissionDenied,
  onDistanceChange,
  onTogglePermissionDenied,
}: DevDistanceSimulatorProps) {
  return (
    <div
      data-testid="dev-distance-simulator"
      className="w-full rounded-2xl border border-dashed border-[#3DD6FF]/40 bg-[#3DD6FF]/[0.06] p-3.5 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono font-bold uppercase tracking-wider text-[#0284C7] dark:text-[#3DD6FF]">
          DEV GPS Simulator (Stripped in Prod)
        </span>
        <span className="font-mono font-bold tabular-nums">{simDistanceM}m</span>
      </div>
      <input
        type="range"
        min={0}
        max={400}
        step={5}
        aria-label="Simulate distance from gym entrance in meters"
        value={simDistanceM}
        onChange={(e) => onDistanceChange(Number(e.target.value))}
        className="w-full accent-[#C6FF3D] cursor-pointer"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-[#526071] dark:text-[#8B97A6]">
          0m = entrance · {geofenceRadiusM}m = boundary · 400m = outside
        </span>
        <button
          type="button"
          onClick={onTogglePermissionDenied}
          className="px-2.5 py-1 rounded-lg border border-black/12 dark:border-white/15 font-semibold cursor-pointer"
        >
          {simPermissionDenied ? 'Clear Denied State' : 'Test Denied GPS'}
        </button>
      </div>
    </div>
  );
}
