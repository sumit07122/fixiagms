import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Layers,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import {
  ActionButton,
  BottomSheet,
  GlassCard,
  MetricCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { FitnessRingsCard } from '../../components/member/FitnessRingsCard';
import { MiniSparkline } from '../../components/ui/AnimatedCharts';

interface SampleRow {
  id: string;
  member: string;
  plan: string;
  utr: string;
  amount: string;
  status: 'paid' | 'pending' | 'rejected';
}

const SAMPLE_ROWS: SampleRow[] = [
  { id: '1', member: 'Rohan Sharma', plan: 'Quarterly Pro', utr: '4328 9104 5612', amount: '₹6,499', status: 'paid' },
  { id: '2', member: 'Neha Kapoor', plan: 'Monthly Pass', utr: '4329 8812 0041', amount: '₹2,499', status: 'pending' },
  { id: '3', member: 'Vikram Singh', plan: 'PT 8-Pack', utr: '4327 7710 9982', amount: '₹8,000', status: 'rejected' },
];

const BRAND_TOKENS = [
  { name: 'Volt Lime', hex: '#C6FF3D', text: '#0B0F14', role: 'Primary CTA / Owner' },
  { name: 'Volt Pressed', hex: '#A8E01F', text: '#0B0F14', role: 'Hover / Active' },
  { name: 'Ink 950', hex: '#0B0F14', text: '#F5F7FA', role: 'Dark Canvas' },
  { name: 'Ink 900', hex: '#111722', text: '#F5F7FA', role: 'Elevated Surface' },
  { name: 'Ink 50', hex: '#F5F7FA', text: '#0B0F14', role: 'Light Canvas' },
];

const ROLE_ACCENTS = [
  { name: 'Super Admin', hex: '#7C5CFF', desc: 'SaaS Command Centre' },
  { name: 'Gym Owner', hex: '#C6FF3D', desc: 'Business Operations' },
  { name: 'Trainer', hex: '#FF8A3D', desc: 'Mobile Coaching' },
  { name: 'Member', hex: '#3DD6FF', desc: 'Apple Fitness Pass' },
];

function formatGroupedUtr(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function DevKitPage() {
  const { theme, toggleTheme } = useTheme();
  const [utrRaw, setUtrRaw] = useState('432891045612');
  const [sheetOpen, setSheetOpen] = useState(false);

  const formattedUtr = useMemo(() => formatGroupedUtr(utrRaw), [utrRaw]);
  const utrDigits = utrRaw.replace(/\D/g, '');
  const utrValid = utrDigits.length === 12;

  const columns: DataTableColumn<SampleRow>[] = [
    { key: 'member', header: 'Member', sortBy: (r) => r.member, render: (r) => <span className="font-bold">{r.member}</span> },
    { key: 'plan', header: 'Plan', render: (r) => <span className="text-xs">{r.plan}</span> },
    { key: 'utr', header: 'UTR Reference', render: (r) => <span className="font-mono text-xs tabular-nums">{r.utr}</span> },
    { key: 'amount', header: 'Amount', align: 'right', render: (r) => <span className="font-mono font-bold tabular-nums">{r.amount}</span> },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (r) => (
        <StatusBadge
          label={r.status.toUpperCase()}
          tone={r.status === 'paid' ? 'green' : r.status === 'pending' ? 'amber' : 'rose'}
        />
      ),
    },
  ];

  return (
    <div
      data-testid="dev-kit-page"
      className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B0F14] text-[#0B0F14] dark:text-[#F5F7FA] px-4 sm:px-6 lg:px-8 py-8"
    >
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6778] dark:text-[#8B97A8] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Fixia Home
          </Link>
          <ActionButton
            variant="glass"
            size="sm"
            icon={theme === 'dark' ? Sun : Moon}
            onClick={toggleTheme}
          >
            Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
          </ActionButton>
        </div>

        <PageHeader
          eyebrow="Fixia GymOS Design System · /dev/kit"
          title="Component & Token Showcase"
          subtitle="Volt Lime + Ink tokens, 4 role accents, Apple Liquid Glass, Fintech 4-4-4 UTR input, and Apple Fitness rings."
          actions={
            <ActionButton variant="primary" size="sm" icon={Layers} onClick={() => setSheetOpen(true)}>
              Open Liquid Glass Sheet
            </ActionButton>
          }
        />

        {/* Brand & Ink Tokens */}
        <SolidPanel title="Brand & Neutral Palette" subtitle="High-contrast dark ink on Volt Lime for WCAG AA legibility">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {BRAND_TOKENS.map((t) => (
              <div key={t.name} className="rounded-xl overflow-hidden border border-black/8 dark:border-white/10">
                <div
                  className="h-16 px-3 py-2 flex items-end justify-between font-mono text-xs font-bold"
                  style={{ backgroundColor: t.hex, color: t.text }}
                >
                  <span>{t.hex}</span>
                </div>
                <div className="p-2.5 text-xs">
                  <p className="font-bold">{t.name}</p>
                  <p className="text-[11px] text-[#5A6778] dark:text-[#8B97A8]">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </SolidPanel>

        {/* 4 Role Accents */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLE_ACCENTS.map((r) => (
            <GlassCard key={r.name} className="p-4 flex items-center gap-3">
              <span
                className="h-10 w-10 rounded-xl shrink-0 border border-black/10"
                style={{ backgroundColor: r.hex }}
              />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{r.name}</p>
                <p className="text-xs font-mono text-[#5A6778] dark:text-[#8B97A8]">{r.hex}</p>
                <p className="text-[11px] text-[#5A6778] dark:text-[#8B97A8] truncate">{r.desc}</p>
              </div>
            </GlassCard>
          ))}
        </div>

        {/* Fintech 4-4-4 UTR Input + Button Hierarchy */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SolidPanel title="4-4-4 Grouped 12-Digit UTR Input" subtitle="Fintech clarity for manual UPI verification">
            <div className="space-y-3">
              <label htmlFor="devkit-utr" className="block text-xs font-semibold">
                UPI Transaction Reference (12 Digits)
              </label>
              <div className="relative">
                <CreditCard className="h-4 w-4 text-[#5A6778] dark:text-[#8B97A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="devkit-utr"
                  type="text"
                  inputMode="numeric"
                  value={formattedUtr}
                  onChange={(e) => setUtrRaw(e.target.value)}
                  placeholder="4328 9104 5612"
                  className="w-full h-12 pl-10 pr-24 rounded-xl bg-white dark:bg-[#0B0F14] border border-black/10 dark:border-white/15 font-mono text-base tracking-[0.14em] tabular-nums focus:outline-none focus:border-[#C6FF3D]"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  <StatusBadge
                    label={utrValid ? '12/12 Valid' : `${utrDigits.length}/12`}
                    tone={utrValid ? 'green' : 'amber'}
                  />
                </span>
              </div>
              <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">
                Auto-strips spaces & non-digits before sending canonical 12-digit UTR to server transaction locks.
              </p>
            </div>
          </SolidPanel>

          <SolidPanel title="Button & Glass Hierarchy" subtitle="Primary Volt Lime, Secondary Ink, Glass Chrome, Danger">
            <div className="flex flex-wrap items-center gap-2.5">
              <ActionButton variant="primary" icon={Sparkles}>Primary Volt</ActionButton>
              <ActionButton variant="secondary">Secondary Ink</ActionButton>
              <ActionButton variant="glass">Liquid Glass</ActionButton>
              <ActionButton variant="ghost">Ghost</ActionButton>
              <ActionButton variant="danger">Danger</ActionButton>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <StatusBadge label="Active" tone="green" />
              <StatusBadge label="Expiring ≤7d" tone="amber" />
              <StatusBadge label="Overdue" tone="rose" />
              <StatusBadge label="GPS Checked In" tone="sky" />
              <StatusBadge label="Volt Highlight" tone="lime" />
            </div>
          </SolidPanel>
        </div>

        {/* Metrics + Fitness Rings */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MetricCard
              label="Monthly Collections"
              value="₹4,82,900"
              delta="+18.4%"
              deltaTone="green"
              hint="INR tabular figures with sparkline"
              accent
              sparkline={<MiniSparkline values={[32, 41, 38, 49, 55, 62, 74]} color="#C6FF3D" />}
            />
            <MetricCard
              label="Active Members"
              value="312"
              delta="94% retention"
              deltaTone="lime"
              hint="Across 2 Indiranagar & HSR branches"
              sparkline={<MiniSparkline values={[240, 256, 270, 281, 294, 303, 312]} color="#3DD6FF" />}
            />
          </div>

          <FitnessRingsCard
            weeklyVisits={4}
            weeklyVisitGoal={5}
            proteinLoggedG={128}
            proteinTargetG={150}
            streakDays={9}
            streakGoal={14}
          />
        </div>

        {/* Solid Fintech DataTable */}
        <SolidPanel title="Fintech Ledger Table" subtitle="Crisp solid surface for scan-speed payment approvals" padded={false}>
          <div className="p-4">
            <DataTable
              rows={SAMPLE_ROWS}
              columns={columns}
              pageSize={5}
              emptyState={<p className="text-xs text-[#5A6778] py-4 text-center">No sample ledger entries.</p>}
              renderMobileCard={(row) => (
                <div className="rounded-xl border border-black/8 dark:border-white/10 p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold">{row.member}</p>
                    <p className="font-mono text-[#5A6778] dark:text-[#8B97A8]">{row.utr}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold tabular-nums">{row.amount}</p>
                    <StatusBadge
                      label={row.status.toUpperCase()}
                      tone={row.status === 'paid' ? 'green' : row.status === 'pending' ? 'amber' : 'rose'}
                    />
                  </div>
                </div>
              )}
            />
          </div>
        </SolidPanel>
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Apple Liquid Glass Bottom Sheet"
        subtitle="16px blur cap with solid fallback for low-end Android & reduced-transparency"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#5A6778] dark:text-[#8B97A8]">
            Glass surfaces are reserved for chrome, overlays, and confirmation sheets while dense ledger tables stay crisp and opaque.
          </p>
          <ActionButton
            variant="primary"
            icon={CheckCircle2}
            className="w-full"
            onClick={() => setSheetOpen(false)}
          >
            Got It
          </ActionButton>
        </div>
      </BottomSheet>
    </div>
  );
}
