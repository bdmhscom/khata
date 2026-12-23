import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Info, Printer } from 'lucide-react';
import { ParsedKhataState } from '../types/khata';
import {
  computeMonthlyReport,
  computeMonthlyTrend,
  downloadTransactionsCsv,
  fmtExact,
  fmtMoney,
  getAvailableMonths,
  toNum,
} from '../lib/khataEngine';

interface ReportsViewProps {
  state: ParsedKhataState;
}

const BAR_COLORS = [
  '#f43f5e',
  '#f59e0b',
  '#2dd4bf',
  '#a855f7',
  '#38bdf8',
  '#ec4899',
  '#84cc16',
  '#94a3b8',
];

export const ReportsView: React.FC<ReportsViewProps> = ({ state }) => {
  const walletUuid = state.currentWalletUuid;
  const wallet = state.wallets.find((w) => w.uuid === walletUuid);
  const cur = wallet?.currency_code || 'BDT';
  const short = state.profile.short_amounts;

  const months = useMemo(() => getAvailableMonths(state, walletUuid), [state, walletUuid]);
  const [monthIdx, setMonthIdx] = useState(() => Math.max(0, months.length - 1));

  useEffect(() => {
    setMonthIdx(Math.max(0, months.length - 1));
  }, [walletUuid, months.length]);

  const activeIdx = Math.min(monthIdx, Math.max(0, months.length - 1));
  const activeMonth = months[activeIdx];
  const report = useMemo(
    () => computeMonthlyReport(state, walletUuid, activeMonth),
    [state, walletUuid, activeMonth]
  );
  const trend = useMemo(() => computeMonthlyTrend(state, walletUuid, 6), [state, walletUuid]);
  const maxTrendVal = Math.max(
    1,
    ...trend.flatMap((pt) => [pt.income, pt.expense])
  );

  return (
    <div className="space-y-5">
      {/* Header banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/8 px-3.5 py-2 text-xs text-indigo-100/90">
          <Info className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
          <span>Showing {cur} wallet only. Other currencies are kept separate.</span>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadTransactionsCsv(state, walletUuid)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#121424] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{cur} CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#121424] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Month Navigator */}
      <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#121424] px-3 py-2.5">
        <button
          type="button"
          disabled={activeIdx <= 0}
          onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 disabled:opacity-30"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4.5 w-4.5" />
        </button>
        <p className="text-sm font-bold text-white">{report.label}</p>
        <button
          type="button"
          disabled={activeIdx >= months.length - 1}
          onClick={() => setMonthIdx((i) => Math.min(months.length - 1, i + 1))}
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 disabled:opacity-30"
          aria-label="Next month"
        >
          <ChevronRight className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Net This Month Hero */}
      <div className="khata-aurora rounded-3xl p-6 shadow-2xl shadow-purple-950/35">
        <p className="text-center text-xs font-medium text-white/85">
          Net this month · {cur}
        </p>
        <p className="mt-1 text-center text-4xl font-extrabold tracking-tight text-white tabular-nums">
          {fmtMoney(report.net, cur, short, report.net > 0)}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="khata-glass rounded-2xl p-3.5">
            <p className="text-xs text-white/85">Income</p>
            <p className="mt-1 text-lg font-bold text-white tabular-nums">
              {fmtMoney(report.income, cur, short)}
            </p>
          </div>
          <div className="khata-glass rounded-2xl p-3.5">
            <p className="text-xs text-white/85">Expense</p>
            <p className="mt-1 text-lg font-bold text-white tabular-nums">
              {fmtMoney(report.expense, cur, short)}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Grid matching play-02 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Income</p>
          <p className="mt-1 text-base font-bold text-emerald-400 tabular-nums">
            {fmtMoney(report.income, cur, short)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {report.incomeDeltaPct !== null
              ? `${report.incomeDeltaPct >= 0 ? '▲' : '▼'} ${Math.abs(report.incomeDeltaPct).toFixed(1)}% vs prev`
              : 'no earlier data'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Expense</p>
          <p className="mt-1 text-base font-bold text-rose-400 tabular-nums">
            {fmtMoney(report.expense, cur, short)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {report.expenseDeltaPct !== null
              ? `${report.expenseDeltaPct >= 0 ? '▲' : '▼'} ${Math.abs(report.expenseDeltaPct).toFixed(1)}% vs prev`
              : 'no earlier data'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Savings rate</p>
          <p className="mt-1 text-base font-bold text-white tabular-nums">
            {report.savingsRate.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-xs text-slate-400">of income kept</p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Avg daily spend</p>
          <p className="mt-1 text-base font-bold text-white tabular-nums">
            {fmtExact(report.avgDailySpend, cur)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">over {report.daysElapsed} days</p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Transactions</p>
          <p className="mt-1 text-base font-bold text-white tabular-nums">{report.txCount}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {report.expenseCount} out · {report.incomeCount} in
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Avg expense</p>
          <p className="mt-1 text-base font-bold text-white tabular-nums">
            {fmtExact(report.avgExpense, cur)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">per expense</p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">No-spend days</p>
          <p className="mt-1 text-base font-bold text-white tabular-nums">{report.noSpendDays}</p>
          <p className="mt-0.5 text-xs text-slate-400">of {report.daysInMonth} days</p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Projected spend</p>
          <p className="mt-1 text-base font-bold text-white tabular-nums">
            {fmtMoney(report.projectedSpend, cur, short)}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">month total</p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Largest expense</p>
          <p className="mt-1 text-base font-bold text-rose-300 tabular-nums">
            {report.largestExpense ? fmtExact(toNum(report.largestExpense.amount), cur) : '—'}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {report.largestExpense?.category || 'none'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs text-slate-400">Top category</p>
          <p className="mt-1 truncate text-base font-bold text-white">
            {report.topCategory?.name || '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
            {report.topCategory ? `${report.topCategory.pct.toFixed(1)}% of expenses` : 'no expenses'}
          </p>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/8 bg-[#121424] p-5">
          <h3 className="text-sm font-bold text-white mb-4">Expense Breakdown</h3>
          {report.expenseByCategory.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No expenses recorded in {report.label}.</p>
          ) : (
            <div className="space-y-3">
              {report.expenseByCategory.map((cat, idx) => (
                <div key={cat.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-200">{cat.name}</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {fmtExact(cat.amount, cur)} ({cat.pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/8">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(2, cat.pct)}%`,
                        backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/8 bg-[#121424] p-5">
          <h3 className="text-sm font-bold text-white mb-4">Income & Transfers Summary</h3>
          <div className="space-y-3">
            {report.incomeByCategory.map((cat) => (
              <div key={cat.name}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-200">{cat.name}</span>
                  <span className="font-mono text-emerald-300 tabular-nums">
                    {fmtExact(cat.amount, cur)} ({cat.pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/8">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.max(2, cat.pct)}%` }}
                  />
                </div>
              </div>
            ))}
            {report.incomeByCategory.length === 0 && (
              <p className="text-xs text-slate-400 py-4 text-center">No income entries in {report.label}.</p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/8 pt-4">
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-xs text-slate-400">Transfers In</p>
                <p className="mt-1 text-sm font-bold text-sky-300 tabular-nums">
                  {fmtExact(report.transfersIn, cur)}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-xs text-slate-400">Transfers Out</p>
                <p className="mt-1 text-sm font-bold text-amber-300 tabular-nums">
                  {fmtExact(report.transfersOut, cur)}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 6-Month Income vs Expense Trend */}
      {trend.length > 0 && (
        <section className="rounded-2xl border border-white/8 bg-[#121424] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">6-Month Cash Flow · {cur}</h3>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                Expense
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {trend.map((pt) => {
              const incH = Math.max(4, Math.round((pt.income / maxTrendVal) * 100));
              const expH = Math.max(4, Math.round((pt.expense / maxTrendVal) * 100));
              const isSelected = pt.monthKey === activeMonth;
              return (
                <button
                  key={pt.monthKey}
                  type="button"
                  onClick={() => {
                    const idx = months.indexOf(pt.monthKey);
                    if (idx >= 0) setMonthIdx(idx);
                  }}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${
                    isSelected
                      ? 'border-teal-400/50 bg-teal-500/10'
                      : 'border-white/6 bg-white/[0.02] hover:border-white/15'
                  }`}
                >
                  <div className="flex h-24 w-full items-end justify-center gap-2">
                    <div
                      className="w-5 rounded-t-md bg-emerald-500/90 transition-all"
                      style={{ height: `${pt.income > 0 ? incH : 2}%` }}
                      title={`Income: ${fmtExact(pt.income, cur)}`}
                    />
                    <div
                      className="w-5 rounded-t-md bg-rose-500/90 transition-all"
                      style={{ height: `${pt.expense > 0 ? expH : 2}%` }}
                      title={`Expense: ${fmtExact(pt.expense, cur)}`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-white">{pt.shortLabel}</p>
                    <p className={`text-xs font-mono tabular-nums ${pt.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {fmtMoney(pt.net, cur, true, pt.net > 0)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
