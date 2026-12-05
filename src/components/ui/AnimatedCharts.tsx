import { useId, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { BarChart3 } from 'lucide-react';
import type { DailySeriesPoint, DonutSlice, HourlyBucket } from '../../utils/dashboardAnalytics';

export function ChartPanel({
  title,
  subtitle,
  toolbar,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={['glass-card rounded-2xl p-4 sm:p-5 flex flex-col gap-4', className].join(' ')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">{subtitle}</p>
          )}
        </div>
        {toolbar && <div className="flex items-center gap-1.5 shrink-0">{toolbar}</div>}
      </div>
      <div>{children}</div>
    </section>
  );
}

export function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="h-44 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-dashed border-black/10 dark:border-white/10 flex flex-col items-center justify-center gap-2 text-center px-4">
      <BarChart3 className="h-5 w-5 text-[#525E56] dark:text-[#9AA39C]" aria-hidden="true" />
      <p className="text-xs text-[#525E56] dark:text-[#9AA39C] max-w-xs">{message}</p>
    </div>
  );
}

export interface AreaSeriesPoint {
  label: string;
  value: number;
  isoDate?: string;
  count?: number;
}

export function AnimatedAreaChart({
  data,
  formatValue,
  valueFormatter,
  emptyMessage = 'No data recorded for this period yet.',
  color = '#82CB15',
  height = 190,
}: {
  data: Array<DailySeriesPoint | AreaSeriesPoint>;
  formatValue?: (val: number) => string;
  valueFormatter?: (val: number) => string;
  emptyMessage?: string;
  color?: string;
  height?: number;
}) {
  const gradId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const fmt = formatValue ?? valueFormatter ?? ((v: number) => String(v));

  const hasAnyValue = data.some((d) => d.value > 0);
  if (data.length === 0 || !hasAnyValue) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const width = 620;
  const padX = 16;
  const padTop = 18;
  const padBottom = 26;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  const coords = data.map((d, i) => {
    const x =
      data.length === 1
        ? padX + chartW / 2
        : padX + (i / (data.length - 1)) * chartW;
    const y = padTop + chartH - (d.value / maxVal) * chartH;
    return { x, y, ...d };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`;

  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : null;
  const labelStride = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className="relative select-none">
      {activePoint && (
        <div
          className="absolute -top-2 right-0 z-10 pointer-events-none glass-chrome-strong rounded-xl px-2.5 py-1.5 text-right"
        >
          <p className="text-[10px] font-medium text-[#525E56] dark:text-[#9AA39C]">
            {activePoint.label}
          </p>
          <p className="font-mono text-xs font-bold tabular-nums text-[#0A0C10] dark:text-[#F5F7F5]">
            {fmt(activePoint.value)}
          </p>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Trend area chart"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal subtle grid */}
        {[0, 0.5, 1].map((t) => {
          const y = padTop + chartH * (1 - t);
          return (
            <line
              key={t}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              className="text-black/8 dark:text-white/8"
              strokeDasharray="3 4"
            />
          );
        })}

        <motion.path
          d={areaPath}
          fill={`url(#${gradId})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25 }}
        />

        <motion.path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0.15, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        />

        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padTop}
            y2={padTop + chartH}
            stroke={color}
            strokeOpacity={0.45}
            strokeDasharray="3 3"
          />
        )}

        {coords.map((c, idx) => (
          <g key={c.isoDate ?? `${c.label}-${idx}`}>
            <circle
              cx={c.x}
              cy={c.y}
              r={hoveredIdx === idx ? 5 : 2.5}
              fill={color}
              className="transition-all duration-150"
            />
            <rect
              x={c.x - Math.max(10, chartW / data.length / 2)}
              y={padTop}
              width={Math.max(20, chartW / data.length)}
              height={chartH + padBottom}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => setHoveredIdx(idx)}
            />
            {idx % labelStride === 0 && (
              <text
                x={c.x}
                y={height - 6}
                textAnchor="middle"
                className="fill-[#525E56] dark:fill-[#9AA39C] text-[10px] font-mono"
              >
                {c.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function AnimatedBarChart({
  data,
  emptyMessage = 'No hourly check-ins logged yet.',
  color = '#82CB15',
  height = 170,
}: {
  data: HourlyBucket[];
  emptyMessage?: string;
  color?: string;
  height?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxCount = Math.max(...data.map((d) => d.count), 0);

  if (data.length === 0 || maxCount === 0) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const width = 560;
  const padX = 10;
  const padTop = 14;
  const padBottom = 24;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;
  const slotW = chartW / data.length;
  const barW = Math.max(8, Math.min(22, slotW * 0.62));

  const active = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative select-none">
      {active && (
        <div className="absolute -top-2 right-0 z-10 pointer-events-none glass-chrome-strong rounded-xl px-2.5 py-1 text-right">
          <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">{active.label}</p>
          <p className="font-mono text-xs font-bold tabular-nums text-[#0A0C10] dark:text-[#F5F7F5]">
            {active.count} check-ins
          </p>
        </div>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Hourly activity bar chart"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {data.map((bucket, idx) => {
          const barH = Math.max(3, (bucket.count / maxCount) * chartH);
          const x = padX + idx * slotW + (slotW - barW) / 2;
          const y = padTop + chartH - barH;
          const isPeak = bucket.count === maxCount && maxCount > 0;
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={bucket.hour}
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => setHoveredIdx(idx)}
              className="cursor-pointer"
            >
              <motion.rect
                x={x}
                width={barW}
                rx={5}
                initial={{ y: padTop + chartH, height: 0 }}
                animate={{ y, height: barH }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.012, 0.15) }}
                fill={isPeak || isHovered ? color : '#20D477'}
                fillOpacity={isPeak || isHovered ? 0.95 : 0.45}
              />
              {idx % 3 === 0 && (
                <text
                  x={x + barW / 2}
                  y={height - 5}
                  textAnchor="middle"
                  className="fill-[#525E56] dark:fill-[#9AA39C] text-[10px] font-mono"
                >
                  {bucket.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface DonutSegmentInput {
  id?: string;
  label: string;
  value: number;
  color: string;
}

export function AnimatedDonutChart({
  slices,
  segments,
  centerLabel,
  centerValue,
  formatValue = (v) => String(v),
  emptyMessage = 'No records to break down yet.',
}: {
  slices?: Array<DonutSlice | DonutSegmentInput>;
  segments?: Array<DonutSlice | DonutSegmentInput>;
  centerLabel: string;
  centerValue: string;
  formatValue?: (val: number) => string;
  emptyMessage?: string;
}) {
  const items = (slices ?? segments ?? []).map((s, idx) => ({
    id: s.id ?? `${s.label}-${idx}`,
    label: s.label,
    value: s.value,
    color: s.color,
  }));
  const total = items.reduce((acc, s) => acc + s.value, 0);
  if (items.length === 0 || total <= 0) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const size = 148;
  const stroke = 16;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative h-[148px] w-[148px] shrink-0">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" role="img" aria-label={centerLabel}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-black/8 dark:text-white/8"
            strokeWidth={stroke}
          />
          {items.map((slice) => {
            const pct = slice.value / total;
            const dash = pct * circumference;
            const dashOffset = -offsetAcc;
            offsetAcc += dash;
            return (
              <motion.circle
                key={slice.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={stroke}
                strokeLinecap="butt"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={dashOffset}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25 }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="font-display text-lg font-bold tabular-nums text-[#0A0C10] dark:text-[#F5F7F5] leading-tight">
            {centerValue}
          </span>
          <span className="text-[10px] font-medium text-[#525E56] dark:text-[#9AA39C] mt-0.5">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {items.map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          return (
            <div key={slice.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-[#0A0C10] dark:text-[#F5F7F5] font-medium truncate">
                  {slice.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="font-semibold text-[#0A0C10] dark:text-[#F5F7F5]">
                  {formatValue(slice.value)}
                </span>
                <span className="text-[#525E56] dark:text-[#9AA39C] w-9 text-right">
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RadialProgressRing({
  percent,
  value,
  label,
  valueLabel,
  sublabel,
  size = 96,
  stroke = 9,
  color = '#82CB15',
}: {
  percent?: number;
  value?: number;
  label?: string;
  valueLabel?: string;
  sublabel?: string;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent ?? value ?? 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const topText = valueLabel ?? label ?? `${Math.round(clamped)}%`;
  const bottomText = valueLabel ? label ?? sublabel : sublabel;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" role="img" aria-label={bottomText || topText}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-black/8 dark:text-white/10"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
        <span className="font-display text-sm font-bold tabular-nums text-[#0A0C10] dark:text-[#F5F7F5] leading-tight">
          {topText}
        </span>
        {bottomText && (
          <span className="text-[10px] text-[#525E56] dark:text-[#9AA39C] leading-none mt-0.5">
            {bottomText}
          </span>
        )}
      </div>
    </div>
  );
}

export function MiniSparkline({
  values,
  color = '#82CB15',
  width = 120,
  height = 28,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}
