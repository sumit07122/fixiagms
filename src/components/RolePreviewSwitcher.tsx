import { Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/schema';
import { getDefaultRouteForRole } from '../utils/tenant';

const ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'owner', label: 'Owner' },
  { value: 'trainer', label: 'Trainer' },
  { value: 'member', label: 'Member' },
];

export function RolePreviewSwitcher({ compact = false }: { compact?: boolean }) {
  const { role, realRole, previewRole, setPreviewRole } = useAuth();
  const navigate = useNavigate();

  if (!(import.meta.env.DEV || realRole === 'super_admin') || !role) {
    return null;
  }

  const handleChange = (nextRole: UserRole) => {
    setPreviewRole(nextRole === realRole ? null : nextRole);
    navigate(getDefaultRouteForRole(nextRole), { replace: true });
  };

  return (
    <div
      className={[
        'inline-flex items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-500/15 shrink-0',
        compact ? 'gap-1 px-2 h-9' : 'gap-2 px-2.5 h-10',
      ].join(' ')}
    >
      <Eye className="h-3.5 w-3.5 text-emerald-700 dark:text-lime-400 shrink-0" aria-hidden="true" />
      {!compact && (
        <label
          htmlFor="preview-role-select"
          className="hidden sm:inline text-xs font-medium text-emerald-900 dark:text-emerald-200 whitespace-nowrap"
        >
          Preview Role
        </label>
      )}
      <select
        id="preview-role-select"
        aria-label="Preview Role"
        value={role}
        onChange={(e) => handleChange(e.target.value as UserRole)}
        className={[
          'bg-transparent font-semibold text-zinc-950 dark:text-zinc-50 focus:outline-none cursor-pointer',
          compact ? 'text-[11px] pr-0.5' : 'text-xs pr-1',
        ].join(' ')}
      >
        {ROLE_OPTIONS.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            className="bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50"
          >
            {opt.label}
            {opt.value === realRole && previewRole ? ' (Actual)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
