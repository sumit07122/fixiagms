import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  CheckCircle2,
  Flame,
  KeySquare,
  Loader2,
  MessageCircle,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import type { EquipmentTicketRecord, LockerRecord } from '../../types/schema';
import { buildWhatsAppUrl } from '../../utils/billing';
import { loadLocalErpSnapshot, patchLocalErpSnapshot } from '../../utils/erpLocalStore';
import { computeChurnRiskMembers } from '../../utils/gstReports';
import { formatCurrency, isTrialExpiredReadOnly } from '../../utils/tenant';
import {
  LoadingSkeleton,
  PageHeader,
  SolidPanel,
} from '../../components/ui/LiquidGlass';

export function OwnerOperationsPage() {
  const { firebaseUser, tenant, tenantId, inspectTenantId, isInspectReadOnly, isDevPreviewSession } = useAuth();
  const { members, attendance } = useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';
  const gymName = tenant?.name || 'our gym';

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [lockers, setLockers] = useState<LockerRecord[]>([]);
  const [tickets, setTickets] = useState<EquipmentTicketRecord[]>([]);

  // Locker form
  const [lockerNumber, setLockerNumber] = useState('L-101');
  const [lockerMemberId, setLockerMemberId] = useState('');
  const [lockerFee, setLockerFee] = useState('499');

  // Equipment ticket form
  const [eqName, setEqName] = useState('');
  const [eqIssue, setEqIssue] = useState('');
  const [eqPriority, setEqPriority] = useState<'low' | 'medium' | 'high'>('medium');

  // Hinglish win-back tone
  const [winBackLang, setWinBackLang] = useState<'hinglish' | 'english'>('hinglish');

  const churnRisks = useMemo(
    () => computeChurnRiskMembers(members, attendance),
    [members, attendance],
  );

  const consistencyLeaders = useMemo(() => {
    const counts = new Map<string, { name: string; visits: number }>();
    for (const att of attendance) {
      const prev = counts.get(att.memberId) ?? { name: att.memberName, visits: 0 };
      prev.visits += 1;
      counts.set(att.memberId, prev);
    }
    return [...counts.values()].sort((a, b) => b.visits - a.visits).slice(0, 5);
  }, [attendance]);

  const activeStoreTenantId = inspectTenantId || tenantId || 'ironforge-bengaluru';

  const hydrateFromLocalOps = useCallback(() => {
    const snap = loadLocalErpSnapshot(activeStoreTenantId);
    setLockers(snap.lockers);
    setTickets(snap.equipmentTickets);
  }, [activeStoreTenantId]);

  const loadOperations = useCallback(async () => {
    if (isDevPreviewSession) {
      hydrateFromLocalOps();
      setLoading(false);
      return;
    }

    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = await firebaseUser.getIdToken();
      const qs = inspectTenantId ? `?tenantId=${encodeURIComponent(inspectTenantId)}` : '';
      const res = await fetch(`/api/erp/overview${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        hydrateFromLocalOps();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        lockers?: LockerRecord[];
        equipmentTickets?: EquipmentTicketRecord[];
      };
      setLockers(data.lockers ?? []);
      setTickets(data.equipmentTickets ?? []);
    } catch {
      hydrateFromLocalOps();
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, inspectTenantId, isDevPreviewSession, hydrateFromLocalOps]);

  useEffect(() => {
    void loadOperations();
  }, [loadOperations]);

  const postOpsOrFallback = async (body: Record<string, unknown>, localFallback: () => void) => {
    if (isInspectReadOnly) {
      throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
    }
    if (isTrialExpiredReadOnly(tenant)) {
      throw new Error('14-Day Free Trial ended. Upgrade your Fixia plan to resume operations edits.');
    }
    if (isDevPreviewSession || !firebaseUser) {
      localFallback();
      return;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/erp/operations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...body,
          ...(inspectTenantId ? { tenantId: inspectTenantId } : {}),
        }),
      });
      if (res.ok) {
        await loadOperations();
        return;
      }
      if (res.status !== 404) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Operations update failed.');
      }
    } catch (err) {
      if (err instanceof Error && !(err instanceof TypeError)) {
        throw err;
      }
    }
    localFallback();
  };

  const handleAssignLocker = async (e: FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === lockerMemberId) ?? null;
    const status = member ? 'occupied' : 'available';
    setBusy(true);
    setError(null);
    const num = lockerNumber.trim().toUpperCase();
    const applyLocal = () => {
      const entry: LockerRecord = {
        id: `loc_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        lockerNumber: num,
        memberId: member?.id ?? null,
        memberName: member?.name ?? null,
        monthlyFeeInr: Number(lockerFee) || 499,
        status,
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        lockers: [entry, ...curr.lockers.filter((l) => l.lockerNumber !== num)],
      }));
      setLockers(next.lockers);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postOpsOrFallback(
          {
            action: 'upsert_locker',
            lockerNumber: num,
            memberId: member?.id ?? null,
            memberName: member?.name ?? null,
            monthlyFeeInr: Number(lockerFee) || 499,
            status,
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save locker.');
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseLocker = async (locker: LockerRecord) => {
    setBusy(true);
    const applyLocal = () => {
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        lockers: curr.lockers.map((l) =>
          l.id === locker.id ? { ...l, memberId: null, memberName: null, status: 'available' } : l,
        ),
      }));
      setLockers(next.lockers);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postOpsOrFallback(
          {
            action: 'upsert_locker',
            id: locker.id,
            lockerNumber: locker.lockerNumber,
            memberId: null,
            memberName: null,
            monthlyFeeInr: locker.monthlyFeeInr,
            status: 'available',
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to release locker.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!eqName.trim() || !eqIssue.trim()) return;
    setBusy(true);
    const applyLocal = () => {
      const entry: EquipmentTicketRecord = {
        id: `tkt_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        equipmentName: eqName.trim(),
        issueSummary: eqIssue.trim(),
        priority: eqPriority,
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        equipmentTickets: [entry, ...curr.equipmentTickets],
      }));
      setTickets(next.equipmentTickets);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postOpsOrFallback(
          {
            action: 'create_ticket',
            equipmentName: eqName.trim(),
            issueSummary: eqIssue.trim(),
            priority: eqPriority,
          },
          applyLocal,
        );
      }
      setEqName('');
      setEqIssue('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveTicket = async (ticketId: string) => {
    setBusy(true);
    const applyLocal = () => {
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        equipmentTickets: curr.equipmentTickets.map((t) =>
          t.id === ticketId ? { ...t, status: 'resolved' } : t,
        ),
      }));
      setTickets(next.equipmentTickets);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postOpsOrFallback(
          {
            action: 'update_ticket',
            ticketId,
            status: 'resolved',
            resolutionNotes: 'Serviced and verified safe on floor.',
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve ticket.');
    } finally {
      setBusy(false);
    }
  };

  const buildWinBackMessage = (name: string, reason: string) => {
    if (winBackLang === 'hinglish') {
      return `Namaste ${name} ji! ${gymName} mein aapko miss kar rahe hain (${reason}). Aaj 30-min power session ke liye aaiye — aapka Digital Member Pass ready hai!`;
    }
    return `Hi ${name}, we missed seeing you at ${gymName} (${reason}). Drop in today for a quick 30-minute workout — your Digital Member Pass is ready at the front desk!`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Floor Assets, Lockers & Member Retention"
        title="Club Operations, Lockers & Churn Win-Back"
        subtitle="Manage locker rentals, equipment maintenance tickets, retention win-backs, and consistency leaders."
      />

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lockers Grid */}
          <SolidPanel className="lg:col-span-6 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeySquare className="h-4 w-4 text-[#82cb15]" />
                <h3 className="text-sm font-bold">Locker Rentals ({lockers.length})</h3>
              </div>
            </div>

            <form onSubmit={(e) => void handleAssignLocker(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={lockerNumber}
                onChange={(e) => setLockerNumber(e.target.value)}
                placeholder="L-101"
                className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs font-mono"
              />
              <select
                value={lockerMemberId}
                onChange={(e) => setLockerMemberId(e.target.value)}
                className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs sm:col-span-2"
              >
                <option value="">Available (Unassigned)</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="h-9 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
              >
                Save Locker
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {lockers.map((loc) => (
                <div
                  key={loc.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-sm">{loc.lockerNumber}</p>
                    <p className="text-zinc-500">
                      {loc.status === 'occupied'
                        ? `${loc.memberName || 'Assigned'} · ${formatCurrency(loc.monthlyFeeInr, currency)}/mo`
                        : 'Available'}
                    </p>
                  </div>
                  {loc.status === 'occupied' && (
                    <button
                      type="button"
                      onClick={() => void handleReleaseLocker(loc)}
                      className="h-7 px-2.5 rounded border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Release
                    </button>
                  )}
                </div>
              ))}
            </div>
          </SolidPanel>

          {/* Equipment Maintenance */}
          <SolidPanel className="lg:col-span-6 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#82cb15]" />
              <h3 className="text-sm font-bold">Equipment Maintenance Tickets</h3>
            </div>

            <form onSubmit={(e) => void handleCreateTicket(e)} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={eqName}
                  onChange={(e) => setEqName(e.target.value)}
                  placeholder="Machine (e.g. Squat Rack #3)"
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs sm:col-span-2"
                />
                <select
                  value={eqPriority}
                  onChange={(e) => setEqPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={eqIssue}
                  onChange={(e) => setEqIssue(e.target.value)}
                  placeholder="Describe repair or safety issue..."
                  className="flex-1 h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-3.5 rounded-lg bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  Log Ticket
                </button>
              </div>
            </form>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
              {tickets.map((t) => (
                <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-sm">{t.equipmentName}</p>
                    <p className="text-zinc-500">
                      {t.issueSummary} · <span className="uppercase">{t.priority}</span>
                    </p>
                  </div>
                  {t.status === 'resolved' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-lime-400 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Resolved
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleResolveTicket(t.id)}
                      className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 font-semibold cursor-pointer"
                    >
                      Mark Fixed
                    </button>
                  )}
                </div>
              ))}
            </div>
          </SolidPanel>

          {/* Retention & Hinglish Win-Back Drafter */}
          <SolidPanel className="lg:col-span-7 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold">
                  Churn Radar &amp; Retention Win-Back ({churnRisks.length})
                </h3>
              </div>
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setWinBackLang('hinglish')}
                  className={[
                    'px-2.5 py-1 rounded-md font-semibold cursor-pointer',
                    winBackLang === 'hinglish'
                      ? 'bg-[#82cb15] text-[#0a0c10]'
                      : 'border border-zinc-200 dark:border-zinc-700',
                  ].join(' ')}
                >
                  Hinglish
                </button>
                <button
                  type="button"
                  onClick={() => setWinBackLang('english')}
                  className={[
                    'px-2.5 py-1 rounded-md font-semibold cursor-pointer',
                    winBackLang === 'english'
                      ? 'bg-[#82cb15] text-[#0a0c10]'
                      : 'border border-zinc-200 dark:border-zinc-700',
                  ].join(' ')}
                >
                  English
                </button>
              </div>
            </div>

            {churnRisks.length === 0 ? (
              <p className="text-xs text-zinc-500">
                All active members have visited within the last 10 days.
              </p>
            ) : (
              <div className="space-y-3">
                {churnRisks.map((risk) => {
                  const draft = buildWinBackMessage(risk.member.name, risk.reason);
                  const waUrl = buildWhatsAppUrl(risk.member.phone, draft);
                  return (
                    <div
                      key={risk.member.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{risk.member.name}</span>
                        <span
                          className={[
                            'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase',
                            risk.riskLevel === 'high'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
                          ].join(' ')}
                        >
                          {risk.riskLevel} · {risk.reason}
                        </span>
                      </div>
                      <p className="text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded-lg">
                        <Sparkles className="h-3 w-3 inline mr-1.5 text-[#82cb15]" />
                        {draft}
                      </p>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Send on WhatsApp
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SolidPanel>

          {/* 6-Week Transformation & Consistency Leaderboard */}
          <SolidPanel className="lg:col-span-5 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#82CB15]" />
              <h3 className="text-sm font-bold">6-Week Transformation Leaderboard</h3>
            </div>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
              Ranked automatically by verified front-desk &amp; Digital Pass check-in consistency.
            </p>
            {consistencyLeaders.length === 0 ? (
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">No visits logged yet for this cycle.</p>
            ) : (
              <div className="divide-y divide-black/6 dark:divide-white/6 text-xs">
                {consistencyLeaders.map((leader, idx) => (
                  <div key={leader.name} className="py-2.5 flex items-center justify-between">
                    <span className="font-semibold">
                      #{idx + 1} {leader.name}
                    </span>
                    <span className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                      {leader.visits} check-in(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </SolidPanel>
        </div>
      )}
    </div>
  );
}
