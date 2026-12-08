import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Loader2,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import type {
  ExpenseRecord,
  InstallmentRecord,
  PosProductRecord,
  PosSaleRecord,
  PtSettlementRecord,
  WalletTxRecord,
} from '../../types/schema';
import { computeCurrentMonthRevenue, formatLocalDateIso } from '../../utils/gymOperations';
import { loadLocalErpSnapshot, patchLocalErpSnapshot } from '../../utils/erpLocalStore';
import { formatCurrency, hasProFeatureAccess, isTrialExpiredReadOnly } from '../../utils/tenant';
import { ProFeatureGateCard } from '../../components/billing/ProFeatureGateCard';
import {
  FilterBar,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
} from '../../components/ui/LiquidGlass';

type FinanceTab = 'pnl' | 'pt' | 'emi' | 'pos';

export function OwnerFinancePage() {
  const {
    firebaseUser,
    tenant,
    tenantId,
    inspectTenantId,
    inspectSession,
    isInspectReadOnly,
    isDevPreviewSession,
    realRole,
  } = useAuth();
  const { members, payments } = useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';
  const hasErpAccess = hasProFeatureAccess(tenant, 'erpFinance');

  const [activeTab, setActiveTab] = useState<FinanceTab>('pnl');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [ptSettlements, setPtSettlements] = useState<PtSettlementRecord[]>([]);
  const [installments, setInstallments] = useState<InstallmentRecord[]>([]);
  const [posProducts, setPosProducts] = useState<PosProductRecord[]>([]);
  const [posSales, setPosSales] = useState<PosSaleRecord[]>([]);
  const [walletTxs, setWalletTxs] = useState<WalletTxRecord[]>([]);

  // Expense form
  const [expCategory, setExpCategory] = useState('Rent & Utilities');
  const [expTitle, setExpTitle] = useState('');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => formatLocalDateIso());

  // PT settlement form
  const [ptTrainerName, setPtTrainerName] = useState('Coach Vikram');
  const [ptPeriodMonth, setPtPeriodMonth] = useState(() => formatLocalDateIso().slice(0, 7));
  const [ptSessions, setPtSessions] = useState('24');
  const [ptGross, setPtGross] = useState('24000');
  const [ptSplitPct, setPtSplitPct] = useState(String(tenant?.defaultPtSplitPct ?? 50));

  // EMI form
  const [emiMemberId, setEmiMemberId] = useState('');
  const [emiPlanName, setEmiPlanName] = useState('Annual Transformation Pack');
  const [emiTotalAmount, setEmiTotalAmount] = useState('12000');
  const [emiCount, setEmiCount] = useState('3');

  // POS product & sale & wallet forms
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Supplements');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('20');
  const [saleProductId, setSaleProductId] = useState('');
  const [saleMemberId, setSaleMemberId] = useState('');
  const [saleQty, setSaleQty] = useState('1');
  const [saleMethod, setSaleMethod] = useState<'UPI' | 'Cash' | 'Card' | 'Wallet'>('UPI');
  const [walletMemberId, setWalletMemberId] = useState('');
  const [walletType, setWalletType] = useState<'credit' | 'debit'>('credit');
  const [walletAmount, setWalletAmount] = useState('500');
  const [walletReason, setWalletReason] = useState('Shake bar top-up');

  const activeStoreTenantId = inspectTenantId || tenantId || 'ironforge-bengaluru';

  const hydrateFromLocalErp = useCallback(() => {
    const snap = loadLocalErpSnapshot(activeStoreTenantId);
    setExpenses(snap.expenses);
    setPtSettlements(snap.ptSettlements);
    setInstallments(snap.installments);
    setPosProducts(snap.posProducts);
    setPosSales(snap.posSales);
    setWalletTxs(snap.walletTransactions);
  }, [activeStoreTenantId]);

  const loadErp = useCallback(async () => {
    if (!hasErpAccess) {
      setLoading(false);
      return;
    }
    if (isDevPreviewSession) {
      hydrateFromLocalErp();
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
        if (res.status === 404) {
          hydrateFromLocalErp();
          return;
        }
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setError(errData.error || 'Could not load ERP finance data.');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        expenses?: ExpenseRecord[];
        ptSettlements?: PtSettlementRecord[];
        installments?: InstallmentRecord[];
        posProducts?: PosProductRecord[];
        posSales?: PosSaleRecord[];
        walletTransactions?: WalletTxRecord[];
      };
      setExpenses(data.expenses ?? []);
      setPtSettlements(data.ptSettlements ?? []);
      setInstallments(data.installments ?? []);
      setPosProducts(data.posProducts ?? []);
      setPosSales(data.posSales ?? []);
      setWalletTxs(data.walletTransactions ?? []);
    } catch (err) {
      if (err instanceof TypeError) {
        hydrateFromLocalErp();
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load ERP finance data.');
      }
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, hasErpAccess, inspectTenantId, isDevPreviewSession, hydrateFromLocalErp]);

  useEffect(() => {
    void loadErp();
  }, [loadErp]);

  useEffect(() => {
    if (members.length > 0 && !emiMemberId) {
      setEmiMemberId(members[0]!.id);
      setSaleMemberId(members[0]!.id);
      setWalletMemberId(members[0]!.id);
    }
  }, [members, emiMemberId]);

  useEffect(() => {
    if (posProducts.length > 0 && !saleProductId) {
      setSaleProductId(posProducts[0]!.id);
    }
  }, [posProducts, saleProductId]);

  const monthlyRevenue = useMemo(() => computeCurrentMonthRevenue(payments), [payments]);
  const posMonthlyTotal = useMemo(
    () => posSales.reduce((acc, s) => acc + (Number(s.totalInr) || 0), 0),
    [posSales],
  );
  const totalExpenses = useMemo(
    () => expenses.reduce((acc, e) => acc + (Number(e.amountInr) || 0), 0),
    [expenses],
  );
  const netProfit = monthlyRevenue + posMonthlyTotal - totalExpenses;

  const postErpOrFallback = async (
    path: string,
    body: Record<string, unknown>,
    localFallback: () => void,
  ) => {
    if (isInspectReadOnly) {
      throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
    }
    if (isTrialExpiredReadOnly(tenant)) {
      throw new Error('14-Day Free Trial ended. Upgrade your Fixia plan to resume ERP edits.');
    }
    if (!firebaseUser) {
      localFallback();
      return;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
        },
        body: JSON.stringify({
          ...body,
          ...(inspectTenantId ? { tenantId: inspectTenantId } : {}),
        }),
      });
      if (res.ok) {
        await loadErp();
        return;
      }
      if (res.status < 500 && res.status !== 404 && res.status !== 401) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Operation failed.');
      }
    } catch (err) {
      if (err instanceof Error && !(err instanceof TypeError)) {
        throw err;
      }
    }
    localFallback();
  };

  const handleAddExpense = async (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    setError(null);
    const applyLocal = () => {
      const nextEntry: ExpenseRecord = {
        id: `exp_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        category: expCategory,
        title: expTitle.trim(),
        vendor: expVendor.trim() || null,
        amountInr: amt,
        expenseDate: expDate,
        createdAt: new Date().toISOString(),
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        expenses: [nextEntry, ...curr.expenses],
      }));
      setExpenses(next.expenses);
    };
    try {
      if (isInspectReadOnly) {
        throw new Error('Read & Assist Only: Super-admin inspection blocks edits.');
      }
      if (isTrialExpiredReadOnly(tenant)) {
        throw new Error('14-Day Free Trial ended. Upgrade your Fixia plan to resume ERP edits.');
      }
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/expenses',
          {
            action: 'create',
            category: expCategory,
            title: expTitle.trim(),
            vendor: expVendor.trim() || null,
            amountInr: amt,
            expenseDate: expDate,
          },
          applyLocal,
        );
      }
      setExpTitle('');
      setExpVendor('');
      setExpAmount('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    setBusy(true);
    const applyLocal = () => {
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        expenses: curr.expenses.filter((item) => item.id !== expenseId),
      }));
      setExpenses(next.expenses);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback('/api/erp/expenses', { action: 'delete', expenseId }, applyLocal);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleSettlePt = async (e: FormEvent) => {
    e.preventDefault();
    const gross = Number(ptGross) || 0;
    const split = Math.max(0, Math.min(100, Number(ptSplitPct) || 50));
    const share = Math.round((gross * split) / 100);
    setBusy(true);
    setError(null);
    const applyLocal = () => {
      const entry: PtSettlementRecord = {
        id: `pts_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        trainerUid: ptTrainerName.toLowerCase().replace(/\s+/g, '_'),
        trainerName: ptTrainerName.trim(),
        periodMonth: ptPeriodMonth,
        totalSessions: Number(ptSessions) || 0,
        grossRevenueInr: gross,
        trainerShareInr: share,
        status: 'settled',
        settledAt: new Date().toISOString(),
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        ptSettlements: [entry, ...curr.ptSettlements],
      }));
      setPtSettlements(next.ptSettlements);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/pt-settlements',
          {
            trainerUid: ptTrainerName.toLowerCase().replace(/\s+/g, '_'),
            trainerName: ptTrainerName.trim(),
            periodMonth: ptPeriodMonth,
            totalSessions: Number(ptSessions) || 0,
            grossRevenueInr: gross,
            trainerShareInr: share,
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle PT payout.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEmiSchedule = async (e: FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === emiMemberId);
    const total = Number(emiTotalAmount) || 0;
    const count = Math.max(1, Math.min(12, Math.round(Number(emiCount) || 2)));
    if (!member || total <= 0) return;

    const perAmt = Math.round(total / count);
    const baseDate = new Date();
    const items = Array.from({ length: count }, (_, idx) => {
      const due = new Date(baseDate.getFullYear(), baseDate.getMonth() + idx, baseDate.getDate());
      return {
        installmentNo: idx + 1,
        amountInr: idx === count - 1 ? total - perAmt * (count - 1) : perAmt,
        dueDate: formatLocalDateIso(due),
      };
    });

    setBusy(true);
    setError(null);
    const applyLocal = () => {
      const created: InstallmentRecord[] = items.map((it) => ({
        id: `emi_${Date.now().toString(36)}_${it.installmentNo}`,
        tenantId: activeStoreTenantId,
        memberId: member.id,
        memberName: member.name,
        planName: emiPlanName.trim(),
        installmentNo: it.installmentNo,
        totalInstallments: count,
        amountInr: it.amountInr,
        dueDate: it.dueDate,
        status: 'due',
      }));
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        installments: [...created, ...curr.installments],
      }));
      setInstallments(next.installments);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/installments',
          {
            action: 'create_schedule',
            memberId: member.id,
            memberName: member.name,
            planName: emiPlanName.trim(),
            items,
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create EMI schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkEmiPaid = async (installmentId: string) => {
    setBusy(true);
    const applyLocal = () => {
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        installments: curr.installments.map((i) =>
          i.id === installmentId
            ? { ...i, status: 'paid', paidAt: new Date().toISOString(), paymentMethod: 'UPI' }
            : i,
        ),
      }));
      setInstallments(next.installments);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/installments',
          {
            action: 'mark_paid',
            installmentId,
            paymentMethod: 'UPI',
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark EMI paid.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPosProduct = async (e: FormEvent) => {
    e.preventDefault();
    const price = Number(prodPrice);
    const stock = Number(prodStock) || 0;
    if (!prodName.trim() || !Number.isFinite(price) || price < 0) return;
    setBusy(true);
    const applyLocal = () => {
      const item: PosProductRecord = {
        id: `pos_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        name: prodName.trim(),
        category: prodCategory,
        priceInr: price,
        stockQty: stock,
        lowStockThreshold: 5,
        isActive: true,
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        posProducts: [item, ...curr.posProducts],
      }));
      setPosProducts(next.posProducts);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/pos',
          {
            action: 'upsert_product',
            name: prodName.trim(),
            category: prodCategory,
            priceInr: price,
            stockQty: stock,
          },
          applyLocal,
        );
      }
      setProdName('');
      setProdPrice('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add POS item.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPosSale = async (e: FormEvent) => {
    e.preventDefault();
    const product = posProducts.find((p) => p.id === saleProductId);
    const member = members.find((m) => m.id === saleMemberId) ?? null;
    const qty = Math.max(1, Math.round(Number(saleQty) || 1));
    if (!product) return;
    setBusy(true);
    setError(null);
    const applyLocal = () => {
      if (product.stockQty < qty) throw new Error('Insufficient stock.');
      const sale: PosSaleRecord = {
        id: `sale_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        productId: product.id,
        productName: product.name,
        memberId: member?.id ?? null,
        memberName: member?.name ?? 'Walk-in Guest',
        qty,
        unitPriceInr: product.priceInr,
        totalInr: product.priceInr * qty,
        paymentMethod: saleMethod,
        soldAt: new Date().toISOString(),
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        posProducts: curr.posProducts.map((p) =>
          p.id === product.id ? { ...p, stockQty: p.stockQty - qty } : p,
        ),
        posSales: [sale, ...curr.posSales],
      }));
      setPosProducts(next.posProducts);
      setPosSales(next.posSales);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/pos',
          {
            action: 'record_sale',
            productId: product.id,
            memberId: member?.id ?? null,
            memberName: member?.name ?? 'Walk-in Guest',
            qty,
            paymentMethod: saleMethod,
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record POS sale.');
    } finally {
      setBusy(false);
    }
  };

  const handleWalletTx = async (e: FormEvent) => {
    e.preventDefault();
    const member = members.find((m) => m.id === walletMemberId);
    const amt = Number(walletAmount);
    if (!member || !Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    setError(null);
    const applyLocal = () => {
      const tx: WalletTxRecord = {
        id: `wtx_${Date.now().toString(36)}`,
        tenantId: activeStoreTenantId,
        memberId: member.id,
        memberName: member.name,
        txType: walletType,
        amountInr: amt,
        reason: walletReason.trim() || 'Wallet adjustment',
        createdAt: new Date().toISOString(),
      };
      const next = patchLocalErpSnapshot(activeStoreTenantId, (curr) => ({
        ...curr,
        walletTransactions: [tx, ...curr.walletTransactions],
      }));
      setWalletTxs(next.walletTransactions);
    };
    try {
      if (isDevPreviewSession) {
        applyLocal();
      } else {
        await postErpOrFallback(
          '/api/erp/pos',
          {
            action: 'wallet_tx',
            memberId: member.id,
            memberName: member.name,
            txType: walletType,
            amountInr: amt,
            reason: walletReason.trim() || 'Wallet adjustment',
          },
          applyLocal,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post wallet transaction.');
    } finally {
      setBusy(false);
    }
  };

  if (!hasErpAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Financial ERP · Real-Time P&L & Retail Counter"
          title="Finance, PT Payroll, EMIs & POS Store"
          subtitle="Track club expenses, trainer PT commission settlements, installment schedules, and shake bar POS."
        />
        <ProFeatureGateCard
          feature="erpFinance"
          canUpgrade={realRole === 'owner' || realRole === 'super_admin'}
          currentPlanLabel={tenant?.saasPlan === 'starter' ? 'Starter Plan' : 'Current Plan'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Financial ERP · Real-Time P&L & Retail Counter"
        title="Finance, PT Payroll, EMIs & POS Store"
        subtitle="Track club expenses, trainer PT commission settlements, installment schedules, and shake bar POS."
      />

      {/* Top P&L KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Gross Collections (Month + POS)"
          value={formatCurrency(monthlyRevenue + posMonthlyTotal, currency)}
          hint="Membership + retail counter"
          icon={IndianRupee}
          accent
        />
        <MetricCard
          label="Operating Expenses Logged"
          value={formatCurrency(totalExpenses, currency)}
          hint={`${expenses.length} recorded entries`}
          icon={CreditCard}
        />
        <MetricCard
          label="Net Club Profit"
          value={formatCurrency(netProfit, currency)}
          hint={netProfit >= 0 ? 'Positive operating margin' : 'Expenses exceed monthly inflow'}
          delta={netProfit >= 0 ? 'Profitable' : 'Watch'}
          deltaTone={netProfit >= 0 ? 'green' : 'rose'}
          icon={TrendingUp}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <FilterBar<FinanceTab>
        ariaLabel="Finance workspace sections"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { id: 'pnl', label: 'Expense P&L', count: expenses.length },
          { id: 'pt', label: 'PT Payroll', count: ptSettlements.length },
          { id: 'emi', label: 'Member EMIs', count: installments.length },
          { id: 'pos', label: 'POS & Wallets', count: posProducts.length },
        ]}
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : activeTab === 'pnl' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleAddExpense(e)}
            className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold">Log Club Expense</h3>
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value)}
              className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            >
              <option>Rent &amp; Utilities</option>
              <option>Staff Salaries</option>
              <option>Equipment &amp; Maintenance</option>
              <option>Marketing &amp; Meta Ads</option>
              <option>Supplements &amp; Inventory</option>
            </select>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Expense title (e.g. Electricity bill)"
              className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount (INR)"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
            </div>
            <input
              type="text"
              value={expVendor}
              onChange={(e) => setExpVendor(e.target.value)}
              placeholder="Vendor name (optional)"
              className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Save Expense
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 font-semibold text-sm">
              Expense Ledger ({expenses.length})
            </div>
            {expenses.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">No expenses logged yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {expenses.map((exp) => (
                  <div key={exp.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-sm">{exp.title}</p>
                      <p className="text-zinc-500">
                        {exp.category} {exp.vendor ? `· ${exp.vendor}` : ''} · {exp.expenseDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-sm">
                        {formatCurrency(exp.amountInr, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteExpense(exp.id)}
                        className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'pt' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSettlePt(e)}
            className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#82cb15]" />
              <h3 className="text-sm font-bold">Trainer PT Commission Settlement</h3>
            </div>
            <input
              type="text"
              required
              value={ptTrainerName}
              onChange={(e) => setPtTrainerName(e.target.value)}
              placeholder="Trainer name"
              className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="month"
                value={ptPeriodMonth}
                onChange={(e) => setPtPeriodMonth(e.target.value)}
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
              <input
                type="number"
                value={ptSessions}
                onChange={(e) => setPtSessions(e.target.value)}
                placeholder="Completed sessions"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={ptGross}
                onChange={(e) => setPtGross(e.target.value)}
                placeholder="Gross PT Revenue"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={ptSplitPct}
                onChange={(e) => setPtSplitPct(e.target.value)}
                placeholder="Split %"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
            </div>
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 p-3 text-xs flex justify-between">
              <span className="text-zinc-500">Calculated Trainer Payout</span>
              <strong className="font-mono text-[#65a30d] dark:text-[#82cb15]">
                {formatCurrency(
                  Math.round(((Number(ptGross) || 0) * (Number(ptSplitPct) || 50)) / 100),
                  currency,
                )}
              </strong>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
            >
              Record Payout Settlement
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 font-semibold text-sm">
              Settled Trainer Payouts ({ptSettlements.length})
            </div>
            {ptSettlements.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">No PT settlements recorded yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {ptSettlements.map((st) => (
                  <div key={st.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-sm">{st.trainerName}</p>
                      <p className="text-zinc-500">
                        {st.periodMonth} · {st.totalSessions} sessions · Gross {formatCurrency(st.grossRevenueInr, currency)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-sm text-emerald-700 dark:text-lime-400">
                      {formatCurrency(st.trainerShareInr, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'emi' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateEmiSchedule(e)}
            className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold">Split Annual / PT Plan into EMIs</h3>
            <select
              value={emiMemberId}
              onChange={(e) => setEmiMemberId(e.target.value)}
              className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={emiPlanName}
              onChange={(e) => setEmiPlanName(e.target.value)}
              placeholder="Package name"
              className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={emiTotalAmount}
                onChange={(e) => setEmiTotalAmount(e.target.value)}
                placeholder="Total Amount"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
              <input
                type="number"
                min={2}
                max={12}
                value={emiCount}
                onChange={(e) => setEmiCount(e.target.value)}
                placeholder="Installments"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy || members.length === 0}
              className="w-full h-10 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
            >
              Generate EMI Schedule
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 font-semibold text-sm">
              Member Installment Dues ({installments.length})
            </div>
            {installments.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">No EMI schedules created yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {installments.map((inst) => (
                  <div key={inst.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-sm">
                        {inst.memberName} · {inst.planName}
                      </p>
                      <p className="text-zinc-500 font-mono">
                        EMI {inst.installmentNo}/{inst.totalInstallments} · Due {inst.dueDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-sm">
                        {formatCurrency(inst.amountInr, currency)}
                      </span>
                      {inst.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-lime-400 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Paid
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleMarkEmiPaid(inst.id)}
                          className="h-8 px-3 rounded-lg bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 font-semibold cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* POS Sale + Inventory */}
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={(e) => void handleRecordPosSale(e)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#82cb15]" />
                <h3 className="text-sm font-bold">Quick Counter Sale (Shake Bar / Gear)</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={saleProductId}
                  onChange={(e) => setSaleProductId(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
                >
                  {posProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.priceInr, currency)} · {p.stockQty} left)
                    </option>
                  ))}
                </select>
                <select
                  value={saleMemberId}
                  onChange={(e) => setSaleMemberId(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
                >
                  <option value="">Walk-in Customer</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={saleQty}
                  onChange={(e) => setSaleQty(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono"
                />
                <select
                  value={saleMethod}
                  onChange={(e) =>
                    setSaleMethod(e.target.value as 'UPI' | 'Cash' | 'Card' | 'Wallet')
                  }
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Wallet">Club Wallet</option>
                </select>
                <button
                  type="submit"
                  disabled={busy || posProducts.length === 0}
                  className="h-10 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
                >
                  Complete Sale
                </button>
              </div>
            </form>

            <form
              onSubmit={(e) => void handleAddPosProduct(e)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[#82cb15]" />
                <h3 className="text-sm font-bold">Add Inventory SKU</h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product name"
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs sm:col-span-2"
                />
                <input
                  type="number"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Price"
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs font-mono"
                />
                <input
                  type="number"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="Stock"
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs font-mono"
                />
              </div>
              <div className="flex items-center justify-between">
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs"
                >
                  <option>Supplements</option>
                  <option>Shake Bar</option>
                  <option>Gear</option>
                  <option>Apparel</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-lg bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>

          {/* Member Wallet Top-Up & Ledger */}
          <div className="lg:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#82cb15]" />
              <h3 className="text-sm font-bold">Member Wallet Top-Up / Debit</h3>
            </div>
            <form onSubmit={(e) => void handleWalletTx(e)} className="space-y-3">
              <select
                value={walletMemberId}
                onChange={(e) => setWalletMemberId(e.target.value)}
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={walletType}
                  onChange={(e) => setWalletType(e.target.value as 'credit' | 'debit')}
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs"
                >
                  <option value="credit">Credit (+ Top-Up)</option>
                  <option value="debit">Debit (- Deduct)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={walletAmount}
                  onChange={(e) => setWalletAmount(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                value={walletReason}
                onChange={(e) => setWalletReason(e.target.value)}
                placeholder="Reason"
                className="w-full h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-xs"
              />
              <button
                type="submit"
                disabled={busy || members.length === 0}
                className="w-full h-10 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
              >
                Post Wallet Entry
              </button>
            </form>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 pt-2 border-t border-zinc-200 dark:border-zinc-800 max-h-60 overflow-y-auto">
              {walletTxs.map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold">{tx.memberName}</p>
                    <p className="text-zinc-500">{tx.reason}</p>
                  </div>
                  <span
                    className={[
                      'font-mono font-bold',
                      tx.txType === 'credit'
                        ? 'text-emerald-600 dark:text-lime-400'
                        : 'text-red-500',
                    ].join(' ')}
                  >
                    {tx.txType === 'credit' ? '+' : '-'}
                    {formatCurrency(tx.amountInr, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
