import React, { useMemo, useState } from 'react';
import { DpsInstallmentData, DpsPlanData, SavingsGoalData } from '../types/khata';
import { fmtExact, toNum } from '../lib/khataEngine';

export interface ProgressChartItem {
  id: string;
  kind: 'savings' | 'dps';
  name: string;
  saved: number;
  target: number;
  pct: number;
  closed?: boolean;
  meta: string;
}

interface SavingsProgressChartProps {
  currency: string;
  goals: SavingsGoalData[];
  dpsPlans: DpsPlanData[];
  dpsInstallments: DpsInstallmentData[];
  mode: 'overview' | 'savings' | 'dps';
  onJumpToItem?: (item: ProgressChartItem) => void;
  onQuickAdd?: (item: ProgressChartItem) => void;
}

type ChartFilter = 'all' | 'savings' | 'dps';

export const SavingsProgressChart: React.FC<SavingsProgressChartProps> = ({
  currency,
  goals,
  dpsPlans,
  dpsInstallments,
  mode,
  onJumpToItem,
  onQuickAdd,
}) => {
  const [filter, setFilter] = useState<ChartFilter>('all');
  const [activeId, setActiveId] = useState<string | null>(null);

  const effectiveFilter: ChartFilter =
    mode === 'savings' ? 'savings' : mode === 'dps' ? 'dps' : filter;

  const items = useMemo<ProgressChartItem[]>(() => {
    const out: ProgressChartItem[] = [];

    if (effectiveFilter === 'all' || effectiveFilter === 'savings') {
      for (const g of goals) {
        const saved = toNum(g.saved_amount);
        const target = toNum(g.target_amount);
        const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
        out.push({
          id: `savings:${g.uuid}`,
          kind: 'savings',
          name: g.name,
          saved,
          target,
          pct,
          meta: g.target_date ? `Due ${g.target_date}` : 'Savings goal',
        });
      }
    }

    if (effectiveFilter === 'all' || effectiveFilter === 'dps') {
      for (const p of dpsPlans) {
        const insts = dpsInstallments.filter((i) => i.plan_uuid === p.uuid);
        const saved = insts.reduce((s, i) => s + toNum(i.amount), 0);
        const target = toNum(p.monthly_amount) * p.months;
        const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
        out.push({
          id: `dps:${p.uuid}`,
          kind: 'dps',
          name: p.name,
          saved,
          target,
          pct,
          closed: p.closed,
          meta: `${insts.length}/${p.months} paid${p.closed ? ' · closed' : ' · open'}`,
        });
      }
    }

    return out.sort((a, b) => b.pct - a.pct);
  }, [effectiveFilter, goals, dpsPlans, dpsInstallments]);

  if (items.length === 0 && goals.length === 0 && dpsPlans.length === 0) {
    return null;
  }

  const totalSaved = items.reduce((s, i) => s + i.saved, 0);
  const totalTarget = items.reduce((s, i) => s + i.target, 0);
  const overallPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;

  const activeItem = activeId ? items.find((i) => i.id === activeId) || null : null;

  const displayPct = activeItem ? activeItem.pct : overallPct;
  const displaySaved = activeItem ? activeItem.saved : totalSaved;
  const displayTarget = activeItem ? activeItem.target : totalTarget;
  const displayRemaining = Math.max(0, displayTarget - displaySaved);
  const displayLabel = activeItem
    ? activeItem.name
    : effectiveFilter === 'savings'
    ? 'Savings Completion'
    : effectiveFilter === 'dps'
    ? 'DPS Completion'
    : 'Combined Completion';

  const ringColor = activeItem
    ? activeItem.kind === 'savings'
      ? '#14b8a6'
      : '#f59e0b'
    : effectiveFilter === 'savings'
    ? '#14b8a6'
    : effectiveFilter === 'dps'
    ? '#f59e0b'
    : '#2dd4bf';

  // SVG donut math
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - displayPct / 100);

  return (
    <section
      className="rounded-2xl border border-white/8 bg-[#121424] p-3.5"
      aria-label="Goal completion progress chart"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/6">
        <div className="flex items-baseline gap-2 min-w-0">
          <h3 className="text-xs font-semibold text-slate-200 whitespace-nowrap">
            Completion Progress
          </h3>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {items.length} item{items.length === 1 ? '' : 's'} · {currency}
          </span>
        </div>

        {mode === 'overview' && goals.length > 0 && dpsPlans.length > 0 && (
          <div className="inline-flex rounded-lg border border-white/10 bg-[#0d1020] p-0.5">
            {([
              { id: 'all', label: 'All' },
              { id: 'savings', label: 'Savings' },
              { id: 'dps', label: 'DPS' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setActiveId(null);
                }}
                className={`rounded-md px-2 py-0.5 text-xs font-semibold transition whitespace-nowrap ${
                  effectiveFilter === tab.id
                    ? 'bg-white/12 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="pt-3 text-xs text-slate-400">
          No {effectiveFilter === 'savings' ? 'savings goals' : 'DPS plans'} in {currency} yet.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
          {/* Interactive radial completion ring */}
          <div className="flex items-center gap-3.5 sm:w-56 sm:shrink-0">
            <button
              type="button"
              onClick={() => setActiveId(null)}
              title={activeItem ? 'Click to reset to overall completion' : 'Overall completion'}
              className="relative h-24 w-24 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-full"
            >
              <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="9"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  style={{ transition: 'stroke-dashoffset 220ms cubic-bezier(0.16, 1, 0.3, 1), stroke 180ms ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-base font-bold text-white tabular-nums leading-none">
                  {displayPct.toFixed(0)}%
                </span>
                <span className="mt-0.5 text-xs text-slate-400 leading-none">
                  {activeItem ? (activeItem.kind === 'savings' ? 'Goal' : 'DPS') : 'Total'}
                </span>
              </div>
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm font-semibold text-white">{displayLabel}</p>
              <p className="text-xs text-slate-300 tabular-nums">
                {fmtExact(displaySaved, currency)}
                <span className="text-slate-500"> / {fmtExact(displayTarget, currency)}</span>
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                {displayRemaining > 0
                  ? `${fmtExact(displayRemaining, currency)} left`
                  : 'Target reached'}
              </p>
              {activeItem && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {onQuickAdd && (
                    <button
                      type="button"
                      onClick={() => onQuickAdd(activeItem)}
                      className={`text-xs font-semibold hover:underline whitespace-nowrap ${
                        activeItem.kind === 'savings' ? 'text-teal-300' : 'text-amber-300'
                      }`}
                    >
                      {activeItem.kind === 'savings' ? '+ Deposit' : '+ Installment'}
                    </button>
                  )}
                  {mode === 'overview' && onJumpToItem && (
                    <button
                      type="button"
                      onClick={() => onJumpToItem(activeItem)}
                      className="text-xs font-medium text-slate-300 hover:text-white hover:underline whitespace-nowrap"
                    >
                      Open
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive percentage bars */}
          <div className="min-w-0 flex-1 space-y-2">
            {/* Axis ticks */}
            <div className="relative flex justify-between text-xs text-slate-500 tabular-nums px-0.5">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>

            <div className="space-y-1.5">
              {items.map((item) => {
                const isSelected = activeItem?.id === item.id;
                const dimmed = activeItem !== null && !isSelected;
                const barBg =
                  item.kind === 'savings'
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-400'
                    : 'bg-gradient-to-r from-amber-500 to-orange-400';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveId(item.id)}
                    onFocus={() => setActiveId(item.id)}
                    onClick={() => setActiveId(isSelected ? null : item.id)}
                    className={`w-full rounded-lg px-2 py-1.5 text-left transition ${
                      isSelected
                        ? 'bg-white/10 ring-1 ring-white/20'
                        : 'hover:bg-white/6'
                    } ${dimmed ? 'opacity-55' : 'opacity-100'}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="truncate text-xs font-medium text-slate-100">
                        {item.name}
                        <span className="ml-1.5 text-slate-500 font-normal">
                          · {item.meta}
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-white tabular-nums shrink-0">
                        {item.pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/8">
                      {/* Quarter tick lines */}
                      <div className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-white/10" />
                      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/10" />
                      <div className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-white/10" />
                      <div
                        className={`h-full rounded-full ${barBg}`}
                        style={{
                          width: `${item.pct}%`,
                          transition: 'width 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
