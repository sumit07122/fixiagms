import { Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/schema';
import { getDefaultRouteForRole } from '../utils/tenant';

const ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'owner', label: 'Owner' },
  { value: 'receptionist', label: 'Receptionist' },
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
        'inline-flex items-center rounded-xl glass-chrome border-[#82CB15]/35 shrink-0',
        compact ? 'gap-1 px-2 h-9' : 'gap-2 px-2.5 h-10',
      ].join(' ')}
    >
      <Eye className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15] shrink-0" aria-hidden="true" />
      {!compact && (
        <label
          htmlFor="preview-role-select"
          className="hidden xl:inline text-xs font-semibold text-[#525E56] dark:text-[#9AA39C] whitespace-nowrap"
        >
          View as
        </label>
      )}
      <select
        id="preview-role-select"
        aria-label="Preview Role"
        value={role}
        onChange={(e) => handleChange(e.target.value as UserRole)}
        className={[
          'bg-transparent font-semibold text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none cursor-pointer',
          compact ? 'text-[11px] pr-0.5' : 'text-xs pr-1',
        ].join(' ')}
      >
        {ROLE_OPTIONS.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            className="bg-white dark:bg-[#151A18] text-[#0A0C10] dark:text-[#F5F7F5]"
          >
            {opt.label}
            {opt.value === realRole && previewRole ? ' (Actual)' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
