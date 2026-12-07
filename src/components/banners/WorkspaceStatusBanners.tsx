import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Clock, Eye, Lock, Megaphone, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isTrialExpiredReadOnly } from '../../utils/tenant';

export function formatInspectCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function WorkspaceStatusBanners() {
  const {
    tenant,
    role,
    inspectSession,
    inspectRemainingSeconds,
    isInspectReadOnly,
    stopInspectSession,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const showTrialReadOnly = Boolean(tenant && isTrialExpiredReadOnly(tenant));
  const isOwnerSide =
    role === 'owner' || role === 'manager' || role === 'receptionist';
  const [maintenanceBanner, setMaintenanceBanner] = useState<string>(() => {
    try {
      return window.localStorage.getItem('fixia_platform_maintenance_banner') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    const syncBanner = () => {
      try {
        setMaintenanceBanner(window.localStorage.getItem('fixia_platform_maintenance_banner') || '');
      } catch {
        // Ignore storage restrictions
      }
    };
    window.addEventListener('storage', syncBanner);
    return () => window.removeEventListener('storage', syncBanner);
  }, [location.pathname]);

  if (!isInspectReadOnly && !showTrialReadOnly && !maintenanceBanner) {
    return null;
  }

  return (
    <div className="space-y-2">
      {maintenanceBanner && (
        <div
          role="status"
          className="rounded-2xl border border-[#82CB15]/40 bg-[#82CB15]/10 px-4 py-2 flex items-center gap-2.5 text-xs"
        >
          <Megaphone className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15] shrink-0" />
          <span className="font-medium text-[#0B0F14] dark:text-[#F5F7FA]">
            {maintenanceBanner}
          </span>
        </div>
      )}
      {isInspectReadOnly && (
        <div
          role="status"
          data-testid="inspect-readonly-banner"
          className="rounded-2xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/12 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-xl bg-[#7C5CFF] text-white inline-flex items-center justify-center shrink-0">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-[#0B0F14] dark:text-[#F5F7FA] truncate">
                Read &amp; Assist Only · Inspecting{' '}
                {inspectSession?.tenantName || tenant?.name || 'Gym Workspace'}
              </p>
              <p className="text-[11px] text-[#526071] dark:text-[#9AA39C] truncate">
                Changes are blocked during support inspection. Every session is audited and auto-expires after 30 minutes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="inspect-countdown"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0B0F14]/8 dark:bg-white/10 font-mono font-bold tabular-nums text-[#4C2DD6] dark:text-[#C4B5FD]"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatInspectCountdown(inspectRemainingSeconds)}
            </span>
            <button
              type="button"
              onClick={() => {
                void stopInspectSession('manual').then(() => {
                  navigate(`/super-admin/tenants${location.search}`);
                });
              }}
              className="h-8 px-3 rounded-xl bg-[#7C5CFF] hover:bg-[#6A48F5] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Exit Inspection
            </button>
          </div>
        </div>
      )}

      {showTrialReadOnly && (
        <div
          role="alert"
          data-testid="trial-readonly-banner"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/12 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-xl bg-amber-500 text-[#0B0F14] inline-flex items-center justify-center shrink-0">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-[#0B0F14] dark:text-[#F5F7FA]">
                14-Day Free Trial Ended · Workspace in Read-Only Mode
              </p>
              <p className="text-[11px] text-[#526071] dark:text-[#9AA39C]">
                {isOwnerSide
                  ? 'You can view all records and export GST invoices. Upgrade to Fixia All-Inclusive to resume enrollments, payments, and check-ins.'
                  : 'Your gym trial has ended. Editing and check-ins are paused until your gym owner activates their Fixia GMS subscription.'}
              </p>
            </div>
          </div>

          {isOwnerSide && (
            <button
              type="button"
              onClick={() => navigate(`/owner/subscription${location.search}`)}
              className="h-8 px-3.5 rounded-xl bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              Upgrade Plan
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
