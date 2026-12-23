import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  Info,
  Wrench,
} from 'lucide-react';
import { AuditIssue, ParsedKhataState } from '../types/khata';
import { computeWalletSummary, fmtExact } from '../lib/khataEngine';

interface BackupAuditViewProps {
  state: ParsedKhataState;
  issues: AuditIssue[];
  onFixIssue: (issue: AuditIssue) => void;
  onAutoFixAll: () => void;
}

export const BackupAuditView: React.FC<BackupAuditViewProps> = ({
  state,
  issues,
  onFixIssue,
  onAutoFixAll,
}) => {
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const okCount = issues.filter((i) => i.severity === 'ok').length;
  const hasAutoFixable = issues.some(
    (i) => i.fixType && i.fixType !== 'view_receipt'
  );

  return (
    <div className="space-y-5">
      {/* Backup metadata header */}
      <section className="rounded-2xl border border-white/10 bg-[#121424] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <FileJson className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Backup Schema & Integrity Audit</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {state.meta.kind} · Format v{state.meta.format} · App v{state.meta.app_version} · Profile: {state.profile.name}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                Made at: {state.meta.made_at}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <div className="text-center">
              <p className="text-lg font-extrabold text-amber-300">{warningCount}</p>
              <p className="text-xs text-slate-400">Warnings</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-extrabold text-sky-300">{infoCount}</p>
              <p className="text-xs text-slate-400">Notes</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-extrabold text-emerald-300">{okCount}</p>
              <p className="text-xs text-slate-400">Passed</p>
            </div>
            {hasAutoFixable && (
              <button
                type="button"
                onClick={onAutoFixAll}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-teal-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg transition hover:opacity-95 whitespace-nowrap"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Auto-Fix All</span>
              </button>
            )}
          </div>
        </div>

        {/* Record count grid */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: 'Wallets', value: state.wallets.length },
            { label: 'Accounts', value: state.accounts.length },
            { label: 'Transactions', value: state.transactions.length },
            { label: 'Transfers', value: state.transfers.length },
            { label: 'DPS Plans', value: state.dpsPlans.length },
            { label: 'DPS Paid', value: state.dpsInstallments.length },
            { label: 'Contacts', value: state.contacts.length },
            { label: 'Photos', value: Object.keys(state.photos).length },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-white/6 bg-black/20 p-2.5 text-center">
              <p className="text-sm font-bold text-white tabular-nums">{stat.value}</p>
              <p className="text-xs text-slate-400">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Computed balances per wallet */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {state.wallets.map((w) => {
            const s = computeWalletSummary(state, w.uuid);
            return (
              <div key={w.uuid} className="rounded-xl border border-white/8 bg-white/[0.02] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{w.currency_code} Wallet ({w.country_code})</span>
                  <span className="font-bold text-teal-300 tabular-nums">{fmtExact(s.balance, w.currency_code)}</span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                  In: {fmtExact(s.income, w.currency_code)} · Out: {fmtExact(s.expense, w.currency_code)} · TrIn: {fmtExact(s.transferIn, w.currency_code)} · TrOut: {fmtExact(s.transferOut, w.currency_code)}
                </p>
                {s.dpsSaved + s.savingsSaved > 0 && (
                  <p className="mt-1 text-xs font-semibold text-amber-300 tabular-nums">
                    Available after Savings/DPS ({fmtExact(s.dpsSaved + s.savingsSaved, w.currency_code)}): {fmtExact(s.availableBalance, w.currency_code)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Audit Findings List */}
      <section className="space-y-2.5">
        {issues.map((issue) => {
          const isWarn = issue.severity === 'warning';
          const isOk = issue.severity === 'ok';
          return (
            <div
              key={issue.id}
              className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                isWarn
                  ? 'border-amber-500/30 bg-amber-500/[0.06]'
                  : isOk
                  ? 'border-emerald-500/25 bg-emerald-500/[0.05]'
                  : 'border-white/8 bg-[#121424]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isWarn
                      ? 'bg-amber-500/20 text-amber-300'
                      : isOk
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {isWarn ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : isOk ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Info className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    <span className="mr-2 font-mono text-xs uppercase tracking-wider text-slate-400">
                      {issue.category}
                    </span>
                    {issue.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{issue.description}</p>
                </div>
              </div>

              {issue.fixLabel && (
                <button
                  type="button"
                  onClick={() => onFixIssue(issue)}
                  className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition whitespace-nowrap ${
                    isWarn ? 'bg-amber-600 hover:bg-amber-500' : 'bg-teal-600 hover:bg-teal-500'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>{issue.fixLabel}</span>
                </button>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
};
