import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  CloudUpload,
  Eye,
  EyeOff,
  HandCoins,
  Image as ImageIcon,
  PiggyBank,
  Repeat,
  ShieldCheck,
} from 'lucide-react';
import { AppView, AuditIssue, ParsedKhataState, TransactionData } from '../types/khata';
import {
  computeMonthlyReport,
  computeWalletSummary,
  fmtExact,
  fmtMoney,
  getAvailableMonths,
  toNum,
} from '../lib/khataEngine';
import { CategoryIcon } from './CategoryIcon';

interface HomeViewProps {
  state: ParsedKhataState;
  auditIssues: AuditIssue[];
  onNavigate: (view: AppView, opts?: { addMode?: 'income' | 'expense' | 'transfer'; txId?: string }) => void;
  onSelectTransaction: (tx: TransactionData) => void;
  lastDriveBackupAt?: string;
}

export const HomeView: React.FC<HomeViewProps> = ({
  state,
  auditIssues,
  onNavigate,
  onSelectTransaction,
  lastDriveBackupAt,
}) => {
  const [hidden, setHidden] = useState(false);
  const [includeLockedSavings, setIncludeLockedSavings] = useState(false);
  const walletUuid = state.currentWalletUuid;
  const summary = computeWalletSummary(state, walletUuid);
  const cur = summary.wallet.currency_code;
  const short = state.profile.short_amounts;

  const months = getAvailableMonths(state, walletUuid);
  const latestMonth = months[months.length - 1];
  const monthStats = computeMonthlyReport(state, walletUuid, latestMonth);

  const activeDpsCount = state.dpsPlans.filter((p) => p.wallet_uuid === walletUuid && !p.closed).length;
  const totalSaved = summary.dpsSaved + summary.savingsSaved;
  const displayedBalance = includeLockedSavings ? summary.balance : summary.availableBalance;
  const warnings = auditIssues.filter((i) => i.severity === 'warning');

  const recentTxs = [...state.transactions]
    .filter((t) => t.wallet_uuid === walletUuid)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''))
    .slice(0, 7);

  const mask = (text: string) => (hidden ? '••••••' : text);

  const quickActions = [
    {
      label: 'Income',
      icon: ArrowDownLeft,
      tile: 'bg-emerald-500 text-white shadow-emerald-500/25',
      onClick: () => onNavigate('add', { addMode: 'income' }),
    },
    {
      label: 'Expense',
      icon: ArrowUpRight,
      tile: 'bg-rose-500 text-white shadow-rose-500/25',
      onClick: () => onNavigate('add', { addMode: 'expense' }),
    },
    {
      label: 'Savings',
      icon: PiggyBank,
      tile: 'bg-teal-500 text-white shadow-teal-500/25',
      onClick: () => onNavigate('savings'),
    },
    {
      label: 'Loans',
      icon: HandCoins,
      tile: 'bg-violet-500 text-white shadow-violet-500/25',
      onClick: () => onNavigate('savings'),
    },
    {
      label: 'Recurring',
      icon: Repeat,
      tile: 'bg-pink-500 text-white shadow-pink-500/25',
      onClick: () => onNavigate('more'),
    },
    {
      label: 'Transfer',
      icon: ArrowLeftRight,
      tile: 'bg-sky-500 text-white shadow-sky-500/25',
      onClick: () => onNavigate('add', { addMode: 'transfer' }),
    },
  ];

  const accountName = (uuid: string | null) => {
    if (!uuid) return 'Cash on hand';
    const acc = state.accounts.find((a) => a.uuid === uuid);
    return acc ? acc.bank_name : 'Bank';
  };

  return (
    <div className="space-y-5">
      {/* Top Row: Aurora Balance Card + Right Summary on wide screens */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="khata-aurora relative overflow-hidden rounded-3xl p-5 sm:p-6 shadow-2xl shadow-purple-950/40">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium tracking-wide text-white/85">
                  {totalSaved > 0 && !includeLockedSavings
                    ? `Available Balance · ${cur} (excl. Savings & DPS)`
                    : `Total Balance · ${cur}`}
                </p>
                <p
                  className="mt-1.5 text-3xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums"
                  title={fmtExact(displayedBalance, cur)}
                >
                  {mask(fmtMoney(displayedBalance, cur, short))}
                </p>
                {!hidden && (
                  <p className="mt-0.5 font-mono text-xs text-white/80 tabular-nums">
                    {totalSaved > 0
                      ? `Wallet ledger: ${fmtExact(summary.balance, cur)} · Savings/DPS: ${fmtExact(totalSaved, cur)}`
                      : `Exact: ${fmtExact(summary.balance, cur)}`}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {totalSaved > 0 && (
                  <button
                    type="button"
                    onClick={() => setIncludeLockedSavings((v) => !v)}
                    className="rounded-xl bg-white/15 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25 whitespace-nowrap"
                  >
                    {includeLockedSavings ? 'Exclude DPS' : 'Show Ledger'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHidden((h) => !h)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
                  aria-label={hidden ? 'Show balance' : 'Hide balance'}
                >
                  {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="khata-glass rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-white/85">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-200" />
                  <span>Income ({monthStats.label.split(' ')[0]})</span>
                </div>
                <p className="mt-1.5 text-base sm:text-lg font-bold text-white tabular-nums">
                  {mask(fmtMoney(monthStats.income, cur, short))}
                </p>
              </div>
              <div className="khata-glass rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-white/85">
                  <ArrowUpRight className="h-3.5 w-3.5 text-rose-200" />
                  <span>Expense ({monthStats.label.split(' ')[0]})</span>
                </div>
                <p className="mt-1.5 text-base sm:text-lg font-bold text-white tabular-nums">
                  {mask(fmtMoney(monthStats.expense, cur, short))}
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="flex items-center justify-between text-left text-white/85 hover:text-white"
              >
                <span>Cash on hand</span>
                <span className="font-bold tabular-nums">{mask(fmtMoney(summary.cashBalance, cur, short))}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="flex items-center justify-between text-left text-white/85 hover:text-white"
              >
                <span>Banks ({Object.keys(summary.accountBalances).length})</span>
                <span className="font-bold tabular-nums">
                  {mask(fmtMoney(Object.values(summary.accountBalances).reduce((a, b) => a + b, 0), cur, short))}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Actions + Savings/DPS */}
        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="grid grid-cols-3 gap-2.5">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/8 bg-[#121424] px-2 py-3.5 transition hover:border-white/18 hover:bg-[#171a2e]"
                >
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-lg ${act.tile}`}>
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-200 group-hover:text-white">
                    {act.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('savings')}
              className="flex items-center gap-3 rounded-2xl border border-white/8 bg-[#121424] p-3.5 text-left transition hover:border-white/18"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                <PiggyBank className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white tabular-nums">
                  {mask(fmtMoney(totalSaved, cur, short))}
                </p>
                <p className="text-xs text-slate-400">Total Savings</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('savings')}
              className="flex items-center gap-3 rounded-2xl border border-white/8 bg-[#121424] p-3.5 text-left transition hover:border-white/18"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white tabular-nums">
                  {activeDpsCount} Active
                </p>
                <p className="text-xs text-slate-400">DPS Plans · {cur}</p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Audit & Backup Status Strip */}
      <div className="grid gap-3 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('audit')}
          className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition ${
            warnings.length > 0
              ? 'border-amber-500/30 bg-amber-500/8 hover:bg-amber-500/12'
              : 'border-emerald-500/25 bg-emerald-500/8 hover:bg-emerald-500/12'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                warnings.length > 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {warnings.length > 0 ? (
                <AlertTriangle className="h-4.5 w-4.5" />
              ) : (
                <ShieldCheck className="h-4.5 w-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">
                {warnings.length > 0
                  ? `${warnings.length} backup issue(s) detected`
                  : 'Backup integrity looks clean'}
              </p>
              <p className="truncate text-xs text-slate-300">
                {warnings.length > 0
                  ? warnings[0].title
                  : 'All transfer rates, accounts, and receipt photos verified.'}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('backups')}
          className="flex items-center justify-between gap-3 rounded-2xl border border-sky-500/25 bg-sky-500/8 p-4 text-left transition hover:bg-sky-500/12"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <CloudUpload className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">Google Drive & File Backup</p>
              <p className="truncate text-xs text-slate-300">
                {lastDriveBackupAt
                  ? `Last Drive backup: ${new Date(lastDriveBackupAt).toLocaleString()}`
                  : 'Saved offline locally · Connect Drive or export JSON'}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
      </div>

      {/* Recent Transactions */}
      <section className="rounded-2xl border border-white/8 bg-[#121424]">
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <h2 className="text-sm font-bold text-white">Recent Transactions · {cur}</h2>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-fuchsia-300 transition hover:text-fuchsia-200 whitespace-nowrap"
          >
            See all
          </button>
        </div>

        {recentTxs.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-xs text-slate-400">No transactions in {cur} wallet yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('add', { addMode: 'expense' })}
              className="mt-3 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500"
            >
              Add First Transaction
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-white/6">
            {recentTxs.map((tx) => (
              <li key={tx.uuid}>
                <button
                  type="button"
                  onClick={() => onSelectTransaction(tx)}
                  className="flex w-full items-center gap-3.5 px-5 py-3 text-left transition hover:bg-white/[0.03]"
                >
                  <CategoryIcon name={tx.category} type={tx.type} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {tx.note || tx.category}
                      </p>
                      {tx.has_receipt && (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0 text-teal-300" aria-label="Has receipt" />
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-400">
                      {tx.category} · {tx.date} · {accountName(tx.account_uuid)}
                    </p>
                  </div>
                  <p
                    className={`shrink-0 text-sm font-bold tabular-nums ${
                      tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {hidden
                      ? '••••'
                      : `${tx.type === 'income' ? '+' : '-'}${fmtMoney(toNum(tx.amount), cur, short)}`}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
