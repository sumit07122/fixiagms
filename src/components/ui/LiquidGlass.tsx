import { useEffect, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, X, type LucideIcon } from 'lucide-react';

export function GlassSurface({
  children,
  className = '',
  strong = false,
}: {
  children: ReactNode;
  className?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={[
        strong ? 'glass-chrome-strong' : 'glass-chrome',
        'rounded-2xl',
        className,
      ].join(' ')}
    >
      {children}
    </div>
  );
}

const PANEL_PADDING = {
  none: '',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
} as const;

export function GlassCard({
  children,
  className = '',
  interactive = false,
  strong = false,
  glow = false,
  padding,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  strong?: boolean;
  glow?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg' | string;
  onClick?: () => void;
}) {
  const padClass =
    padding && padding in PANEL_PADDING
      ? PANEL_PADDING[padding as keyof typeof PANEL_PADDING]
      : padding ?? '';
  const surfaceClass = strong ? 'glass-chrome-strong' : 'glass-card';
  const glowClass = glow ? 'border-[#82CB15]/35 shadow-sm shadow-[#82CB15]/10' : '';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={[
          surfaceClass,
          'rounded-2xl text-left w-full transition-all duration-200 cursor-pointer',
          interactive ? 'hover:-translate-y-0.5 hover:border-[#82CB15]/40' : '',
          glowClass,
          padClass,
          className,
        ].join(' ')}
      >
        {children}
      </button>
    );
  }

  return (
    <div
      className={[
        surfaceClass,
        'rounded-2xl transition-all duration-200',
        interactive ? 'hover:-translate-y-0.5 hover:border-[#82CB15]/35' : '',
        glowClass,
        padClass,
        className,
      ].join(' ')}
    >
      {children}
    </div>
  );
}

/** Crisp solid surface for data-heavy tables, multi-field forms, and operational lists */
export function SolidPanel({
  children,
  className = '',
  title,
  subtitle,
  action,
  padded,
  padding,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  padded?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg' | string;
} & Omit<HTMLAttributes<HTMLDivElement>, 'title'>) {
  const padClass =
    padding && padding in PANEL_PADDING
      ? PANEL_PADDING[padding as keyof typeof PANEL_PADDING]
      : padding
        ? padding
        : padded === false
          ? ''
          : padded === true
            ? 'p-4 sm:p-5'
            : '';

  if (title || subtitle || action) {
    return (
      <div {...rest} className={['solid-surface rounded-2xl overflow-hidden', className].join(' ')}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07]">
          <div className="min-w-0">
            {title && (
              <h3 className="font-display text-sm sm:text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
        <div className={padded === false ? '' : padClass || 'p-4 sm:p-5'}>{children}</div>
      </div>
    );
  }

  return (
    <div {...rest} className={['solid-surface rounded-2xl', padClass, className].join(' ')}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  description,
  eyebrow,
  actions,
}: {
  title: string;
  subtitle?: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
}) {
  const sub = subtitle ?? description;
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B8500] dark:text-[#C6FF3D] mb-1">
            {eyebrow}
          </p>
        )}
        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0B0F14] dark:text-[#F5F7FA] truncate">
          {title}
        </h2>
        {sub && (
          <p className="text-xs sm:text-sm text-[#525E56] dark:text-[#9AA39C] mt-0.5 leading-relaxed">
            {sub}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export type BadgeTone =
  | 'lime'
  | 'green'
  | 'emerald'
  | 'amber'
  | 'warning'
  | 'rose'
  | 'danger'
  | 'sky'
  | 'neutral';

const BADGE_STYLES: Record<BadgeTone, string> = {
  lime: 'text-[#4D7200] dark:text-[#C6FF3D]',
  green: 'text-[#15803D] dark:text-[#22C55E]',
  emerald: 'text-[#15803D] dark:text-[#22C55E]',
  amber: 'text-amber-700 dark:text-amber-300',
  warning: 'text-amber-700 dark:text-amber-300',
  rose: 'text-rose-700 dark:text-rose-400',
  danger: 'text-rose-700 dark:text-rose-400',
  sky: 'text-sky-700 dark:text-[#3DD6FF]',
  neutral: 'text-[#525E56] dark:text-[#8B97A8]',
};

export function StatusBadge({
  label,
  children,
  tone = 'neutral',
}: {
  label?: string;
  children?: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
}) {
  return (
    <span
      className={[
        'inline-flex items-center font-mono text-[11px] font-semibold tracking-tight whitespace-nowrap shrink-0 tabular-nums',
        BADGE_STYLES[tone] ?? BADGE_STYLES.neutral,
      ].join(' ')}
    >
      {children ?? label}
    </span>
  );
}

export const Badge = StatusBadge;

export function MetricCard({
  label,
  value,
  hint,
  delta,
  deltaTone = 'green',
  accent = false,
  sparkline,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  delta?: string;
  deltaTone?: BadgeTone;
  icon?: LucideIcon;
  accent?: boolean | 'lime' | 'emerald' | 'green' | 'amber' | 'neutral' | string;
  sparkline?: ReactNode;
  onClick?: () => void;
}) {
  const isLimeAccent = accent === true || accent === 'lime';
  const isAmberAccent = accent === 'amber';

  const inner = (
    <div className="flex flex-col justify-between h-full gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-[#525E56] dark:text-[#9AA39C] truncate">
          {label}
        </p>
        {delta && <StatusBadge label={delta} tone={deltaTone} />}
      </div>

      <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[#0A0C10] dark:text-[#F5F7F5]">
        {value}
      </p>

      {sparkline && <div className="pt-0.5">{sparkline}</div>}

      {hint && (
        <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
          <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C] block truncate">
            {hint}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <GlassCard
      interactive={Boolean(onClick)}
      onClick={onClick}
      className={[
        'p-4 sm:p-5',
        isLimeAccent ? 'border-[#82CB15]/35 dark:border-[#82CB15]/30' : '',
        isAmberAccent ? 'border-amber-500/35' : '',
      ].join(' ')}
    >
      {inner}
    </GlassCard>
  );
}

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass';
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
}

const BUTTON_VARIANTS = {
  primary:
    'bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] font-semibold shadow-sm shadow-[#C6FF3D]/20 border border-[#C6FF3D]',
  secondary:
    'bg-[#E6ECF2] hover:bg-[#DAE2EC] dark:bg-[#1E2733] dark:hover:bg-[#273241] text-[#0B0F14] dark:text-[#F5F7FA] font-medium border border-black/10 dark:border-white/10',
  glass:
    'glass-chrome hover:border-[#C6FF3D]/50 text-[#0B0F14] dark:text-[#F5F7FA] font-medium',
  ghost:
    'bg-transparent hover:bg-black/5 dark:hover:bg-white/8 text-[#5A6778] dark:text-[#8B97A8] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA] font-medium border border-transparent',
  danger:
    'bg-rose-600 hover:bg-rose-700 text-white font-semibold border border-rose-600',
};

const BUTTON_SIZES = {
  sm: 'h-9 px-3 text-xs gap-1.5 rounded-xl',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
};

export function ActionButton({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className = '',
  children,
  type = 'button',
  ...rest
}: ActionButtonProps) {
  return (
    <button
      type={type}
      className={[
        'inline-flex items-center justify-center transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  variant = 'glass',
  className = '',
  badgeCount,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  label: string;
  variant?: 'glass' | 'ghost' | 'secondary';
  badgeCount?: number;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={[
        'relative h-10 w-10 rounded-xl inline-flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 active:scale-[0.96]',
        variant === 'glass'
          ? 'glass-chrome hover:border-[#82CB15]/45 text-[#0A0C10] dark:text-[#F5F7F5]'
          : variant === 'secondary'
            ? 'bg-[#E8EEEA] dark:bg-[#242B27] text-[#0A0C10] dark:text-[#F5F7F5]'
            : 'hover:bg-black/5 dark:hover:bg-white/8 text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
        className,
      ].join(' ')}
      {...rest}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {typeof badgeCount === 'number' && badgeCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#82CB15] text-[#0A0C10] text-[10px] font-bold tabular-nums flex items-center justify-center shadow-sm">
          {badgeCount > 9 ? '9+' : badgeCount}
        </span>
      )}
    </button>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={['relative flex items-center', className].join(' ')}>
      <Search
        className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3 pointer-events-none"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full h-10 pl-9 pr-8 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 text-sm text-[#0A0C10] dark:text-[#F5F7F5] placeholder:text-[#525E56]/70 dark:placeholder:text-[#9AA39C]/70 focus:outline-none focus:border-[#82CB15] transition-colors"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 h-6 w-6 rounded-lg inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface FilterChipOption<T extends string = string> {
  id?: T;
  value?: T;
  label: string;
  count?: number;
}

export function FilterBar<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter options',
}: {
  options: FilterChipOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1.5 overflow-x-auto pb-1 -mb-1"
    >
      {options.map((opt) => {
        const key = (opt.id ?? opt.value) as T;
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={[
              'h-9 px-3 rounded-xl text-xs font-semibold transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border',
              active
                ? 'bg-[#C6FF3D] text-[#0B0F14] border-[#C6FF3D] shadow-xs shadow-[#C6FF3D]/25'
                : 'bg-white/75 dark:bg-[#161D27] text-[#5A6778] dark:text-[#8B97A8] border-black/8 dark:border-white/10 hover:border-[#C6FF3D]/45 hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]',
            ].join(' ')}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={[
                  'px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums',
                  active ? 'bg-black/15 text-[#0A0C10]' : 'bg-black/6 dark:bg-white/10',
                ].join(' ')}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
  maxWidthClass,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={[
              'relative z-10 w-full glass-chrome-strong rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden pb-safe',
              maxWidthClass ?? maxWidth,
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-black/8 dark:border-white/10">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  widthClass = 'sm:max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex justify-end"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={[
              'relative z-10 w-full h-full glass-chrome-strong border-l border-black/10 dark:border-white/10 flex flex-col overflow-hidden pb-safe',
              widthClass,
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-black/8 dark:border-white/10 pt-safe">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold tracking-tight text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex items-end justify-center"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-lg glass-chrome-strong rounded-t-3xl max-h-[86dvh] flex flex-col overflow-hidden pb-safe"
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <span className="h-1 w-10 rounded-full bg-black/15 dark:bg-white/20" />
            </div>
            <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1 border-b border-black/8 dark:border-white/10">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-[#0A0C10] dark:text-[#F5F7F5]"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">{hint}</p>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="solid-surface rounded-2xl p-8 text-center flex flex-col items-center justify-center gap-3">
      <div className="h-12 w-12 rounded-2xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="max-w-sm space-y-1">
        <h3 className="font-display text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-[#525E56] dark:text-[#9AA39C]">
          {description}
        </p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({
  rows = 4,
  className = '',
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={['space-y-3 animate-pulse', className].join(' ')} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 rounded-2xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.05]"
        />
      ))}
    </div>
  );
}

export interface QuickActionItem {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  onClick: () => void;
  accent?: boolean;
}

export function QuickActionGrid({ items }: { items: QuickActionItem[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={[
              'group rounded-2xl p-3.5 text-left transition-all duration-150 cursor-pointer border flex flex-col justify-between gap-2.5 active:scale-[0.98]',
              item.accent
                ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15] shadow-sm shadow-[#82CB15]/25 hover:bg-[#73b610]'
                : 'solid-surface hover:border-[#82CB15]/45 text-[#0A0C10] dark:text-[#F5F7F5]',
            ].join(' ')}
          >
            <div
              className={[
                'h-8 w-8 rounded-xl flex items-center justify-center',
                item.accent
                  ? 'bg-black/15 text-[#0A0C10]'
                  : 'bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15]',
              ].join(' ')}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{item.label}</p>
              {item.hint && (
                <p
                  className={[
                    'text-[11px] truncate mt-0.5',
                    item.accent ? 'text-[#0A0C10]/75' : 'text-[#525E56] dark:text-[#9AA39C]',
                  ].join(' ')}
                >
                  {item.hint}
                </p>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function ProfileCard({
  name,
  email,
  roleLabel,
  subtitle,
  action,
}: {
  name: string;
  email: string;
  roleLabel?: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'FX';

  return (
    <GlassCard className="p-4 sm:p-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="h-12 w-12 rounded-2xl bg-[#82CB15] text-[#0A0C10] font-display font-bold text-base flex items-center justify-center shrink-0 shadow-sm shadow-[#82CB15]/25">
          {initials}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
              {name}
            </h3>
            {roleLabel && <StatusBadge label={roleLabel} tone="lime" />}
          </div>
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">{email}</p>
          {subtitle && (
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </GlassCard>
  );
}
