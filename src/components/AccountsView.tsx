import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  FileText,
  Info,
  Pencil,
  Plus,
  Scale,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { AccountData, ParsedKhataState, TransactionData } from '../types/khata';
import { computeWalletSummary, fmtExact, fmtMoney, makeUuid, toNum } from '../lib/khataEngine';
import { ConfirmModal } from './ConfirmModal';
import {
  FormActions,
  FormField,
  formInputCls,
  FormModal,
  formSelectCls,
  FormSwitch,
} from './FormPrimitives';

interface AccountsViewProps {
  state: ParsedKhataState;
  onAddAccount: (acc: AccountData) => void;
  onUpdateAccount: (acc: AccountData) => void;
  onDeleteAccount: (uuid: string) => void;
  onOpenTransfer: () => void;
  onOpenAddWallet: () => void;
  onSelectWallet: (uuid: string) => void;
  onToggleWalletClosed: (uuid: string) => void;
  onUpdateWalletOpening: (walletUuid: string, openingBalance: string) => void;
  onSelectTransaction: (tx: TransactionData) => void;
}

type StatementTarget = {
  walletUuid: string;
  accountUuid: string | null; // null = Cash on hand
  title: string;
  subtitle: string;
  currency: string;
  currentBalance: number;
};

interface StatementRow {
  id: string;
  date: string;
  kind: 'income' | 'expense' | 'transfer_in' | 'transfer_out';
  title: string;
  subtitle: string;
  delta: number;
  txRef?: TransactionData;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  state,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onOpenTransfer,
  onOpenAddWallet,
  onSelectWallet,
  onToggleWalletClosed,
  onUpdateWalletOpening,
  onSelectTransaction,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [editingAcc, setEditingAcc] = useState<AccountData | null>(null);
  const [walletUuid, setWalletUuid] = useState(state.currentWalletUuid);
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState(state.profile.name || '');
  const [accountNo, setAccountNo] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [isActive, setIsActive] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<{ acc: AccountData; linkedCount: number } | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<{ acc: AccountData; currentBal: number; cur: string } | null>(null);
  const [cashAdjustTarget, setCashAdjustTarget] = useState<{ walletUuid: string; currentCash: number; opening: number; cur: string } | null>(null);
  const [realBalanceInput, setRealBalanceInput] = useState('');
  const [statementTarget, setStatementTarget] = useState<StatementTarget | null>(null);
  const [statementQuery, setStatementQuery] = useState('');

  const short = state.profile.short_amounts;
  const walletMap = useMemo(
    () => Object.fromEntries(state.wallets.map((w) => [w.uuid, w])),
    [state.wallets]
  );

  const openAdd = (targetWallet?: string) => {
    setEditingAcc(null);
    setWalletUuid(targetWallet || state.currentWalletUuid);
    setBankName('');
    setHolderName(state.profile.name || '');
    setAccountNo('');
    setOpeningBalance('0.00');
    setIsActive(true);
    setShowForm(true);
  };

  const openEdit = (acc: AccountData) => {
    setEditingAcc(acc);
    setWalletUuid(acc.wallet_uuid);
    setBankName(acc.bank_name);
    setHolderName(acc.name);
    setAccountNo(acc.account_no);
    setOpeningBalance(toNum(acc.opening_balance).toFixed(2));
    setIsActive(acc.is_active);
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim()) return;
    if (editingAcc) {
      onUpdateAccount({
        ...editingAcc,
        wallet_uuid: walletUuid,
        name: holderName.trim() || bankName.trim(),
        bank_name: bankName.trim(),
        account_no: accountNo.trim() || '0000',
        opening_balance: toNum(openingBalance).toFixed(2),
        is_active: isActive,
      });
    } else {
      onAddAccount({
        uuid: makeUuid(),
        wallet_uuid: walletUuid,
        name: holderName.trim() || bankName.trim(),
        bank_name: bankName.trim(),
        account_no: accountNo.trim() || '0000',
        opening_balance: toNum(openingBalance).toFixed(2),
        is_active: isActive,
      });
    }
    setShowForm(false);
    setEditingAcc(null);
  };

  const handleReconcileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    const desired = toNum(realBalanceInput);
    const diff = desired - reconcileTarget.currentBal;
    const nextOpening = toNum(reconcileTarget.acc.opening_balance) + diff;
    onUpdateAccount({
      ...reconcileTarget.acc,
      opening_balance: nextOpening.toFixed(2),
    });
    setReconcileTarget(null);
  };

  const statementRows = useMemo((): StatementRow[] => {
    if (!statementTarget) return [];
    const { walletUuid: wUuid, accountUuid } = statementTarget;
    const rows: StatementRow[] = [];

    for (const tx of state.transactions) {
      if (tx.wallet_uuid !== wUuid) continue;
      if (tx.account_uuid !== accountUuid) continue;
      const amt = toNum(tx.amount);
      rows.push({
        id: `tx_${tx.uuid}`,
        date: tx.date,
        kind: tx.type,
        title: tx.note || tx.category,
        subtitle: tx.category,
        delta: tx.type === 'income' ? amt : -amt,
        txRef: tx,
      });
    }

    for (const tr of state.transfers) {
      const fromMatches = tr.from_wallet_uuid === wUuid && tr.from_account_uuid === accountUuid;
      const toMatches = tr.to_wallet_uuid === wUuid && tr.to_account_uuid === accountUuid;
      if (fromMatches) {
        const fee = toNum(tr.fee);
        const outAmt = toNum(tr.from_amount) + fee;
        const toCur = walletMap[tr.to_wallet_uuid]?.currency_code || '';
        rows.push({
          id: `tr_out_${tr.uuid}`,
          date: tr.date,
          kind: 'transfer_out',
          title: tr.note || `Transfer out (${tr.method || 'Transfer'})`,
          subtitle: `To ${toCur}${fee > 0 ? ` · fee ${fee.toFixed(2)}` : ''}${tr.reference ? ` · Ref ${tr.reference}` : ''}`,
          delta: -outAmt,
        });
      }
      if (toMatches) {
        const inAmt = toNum(tr.to_amount);
        const fromCur = walletMap[tr.from_wallet_uuid]?.currency_code || '';
        rows.push({
          id: `tr_in_${tr.uuid}`,
          date: tr.date,
          kind: 'transfer_in',
          title: tr.note || `Transfer in (${tr.method || 'Transfer'})`,
          subtitle: `From ${fromCur}${tr.reference ? ` · Ref ${tr.reference}` : ''}`,
          delta: inAmt,
        });
      }
    }

    const q = statementQuery.trim().toLowerCase();
    return rows
      .filter((r) => !q || `${r.title} ${r.subtitle} ${r.date}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [statementTarget, state.transactions, state.transfers, statementQuery, walletMap]);

  const statementTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const r of statementRows) {
      if (r.delta >= 0) totalIn += r.delta;
      else totalOut += Math.abs(r.delta);
    }
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [statementRows]);

  const activeSummary = computeWalletSummary(state, state.currentWalletUuid);
  const activeCur = activeSummary.wallet.currency_code;
  const activeBanksCount = state.accounts.filter((a) => a.wallet_uuid === state.currentWalletUuid).length;
  const totalBanksBalance = Object.values(activeSummary.accountBalances).reduce((s, v) => s + v, 0);

  return (
    <div className="space-y-5">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 rounded-xl border border-teal-500/20 bg-teal-500/8 px-3.5 py-2.5 text-xs text-teal-100/90 max-w-2xl">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
          <p>
            Manage all bank accounts and cash balances per currency wallet. Edit details, reconcile balances, inspect statements, or transfer funds live without page reloads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAddWallet}
            className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-fuchsia-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Wallet</span>
          </button>
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#121424] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Transfer</span>
          </button>
          <button
            type="button"
            onClick={() => openAdd(state.currentWalletUuid)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Bank</span>
          </button>
        </div>
      </div>

      {/* Active Wallet Bank Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs font-medium text-slate-400">Cash on hand ({activeCur})</p>
          <p className="mt-1 text-base font-extrabold text-emerald-300 tabular-nums">
            {fmtExact(activeSummary.cashBalance, activeCur)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs font-medium text-slate-400">Banks ({activeBanksCount})</p>
          <p className="mt-1 text-base font-extrabold text-sky-300 tabular-nums">
            {fmtExact(totalBanksBalance, activeCur)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs font-medium text-slate-400">Wallet Ledger</p>
          <p className="mt-1 text-base font-extrabold text-white tabular-nums">
            {fmtExact(activeSummary.balance, activeCur)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#121424] p-4">
          <p className="text-xs font-medium text-slate-400">Available after DPS/Savings</p>
          <p className="mt-1 text-base font-extrabold text-teal-300 tabular-nums">
            {fmtExact(activeSummary.availableBalance, activeCur)}
          </p>
        </div>
      </div>

      {state.wallets
        .filter((w) => w.uuid === state.currentWalletUuid)
        .map((w) => {
        const summary = computeWalletSummary(state, w.uuid);
        const accounts = state.accounts.filter((a) => a.wallet_uuid === w.uuid);
        const cur = w.currency_code;
        const isCurrent = true;

        return (
          <section key={w.uuid} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`h-4 w-1 rounded-full ${w.closed ? 'bg-slate-600' : isCurrent ? 'bg-fuchsia-400' : 'bg-emerald-400'}`} />
                <h2 className="text-sm font-bold text-white">{cur} wallet</h2>
                <span className="text-xs text-slate-400">{w.country_code} · {w.country_role}</span>
                {w.closed && <span className="text-xs font-semibold text-amber-300">closed</span>}
                {!isCurrent && !w.closed && (
                  <button
                    type="button"
                    onClick={() => onSelectWallet(w.uuid)}
                    className="rounded-lg border border-fuchsia-400/30 bg-fuchsia-500/12 px-2 py-0.5 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-500/20"
                  >
                    Switch here
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAdd(w.uuid)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-2 py-0.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add {cur} Bank</span>
                </button>
                {state.wallets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onToggleWalletClosed(w.uuid)}
                    className="text-xs font-semibold text-slate-400 hover:text-white"
                  >
                    {w.closed ? 'Reopen' : 'Close'}
                  </button>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs font-bold text-slate-200 tabular-nums" title={fmtExact(summary.balance, cur)}>
                  Ledger {fmtExact(summary.balance, cur)}
                </p>
                {summary.dpsSaved + summary.savingsSaved > 0 && (
                  <p className="text-xs font-semibold text-teal-300 tabular-nums">
                    Available after DPS/Savings: {fmtExact(summary.availableBalance, cur)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Cash on hand */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/8 bg-[#121424] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/40">
                      <Wallet className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">Cash on hand</p>
                      <p className="text-xs text-slate-400">Always active · {cur}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-white tabular-nums">
                      {fmtMoney(summary.cashBalance, cur, short)}
                    </p>
                    {short && Math.abs(summary.cashBalance) >= 1000 && (
                      <p className="font-mono text-xs text-slate-400 tabular-nums">
                        {fmtExact(summary.cashBalance, cur)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-white/6 pt-2.5 text-xs">
                  <span className="font-medium text-emerald-400">Active cash drawer</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStatementQuery('');
                        setStatementTarget({
                          walletUuid: w.uuid,
                          accountUuid: null,
                          title: `Cash on hand (${cur})`,
                          subtitle: `${w.country_code} · Default cash wallet`,
                          currency: cur,
                          currentBalance: summary.cashBalance,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-teal-300 hover:bg-teal-500/15"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Ledger</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCashAdjustTarget({
                          walletUuid: w.uuid,
                          currentCash: summary.cashBalance,
                          opening: summary.openingBalance,
                          cur,
                        });
                        setRealBalanceInput(summary.cashBalance.toFixed(2));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-violet-300 hover:bg-violet-500/15"
                    >
                      <Scale className="h-3.5 w-3.5" />
                      <span>Adjust</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Bank Accounts */}
              {accounts.map((acc) => {
                const bal = summary.accountBalances[acc.uuid] || 0;
                const txCount = state.transactions.filter((t) => t.account_uuid === acc.uuid).length;
                const trCount = state.transfers.filter(
                  (t) => t.from_account_uuid === acc.uuid || t.to_account_uuid === acc.uuid
                ).length;
                const linkedCount = txCount + trCount;
                const flagInactiveBal = !acc.is_active && Math.abs(bal) > 0.001;

                return (
                  <div
                    key={acc.uuid}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
                      flagInactiveBal
                        ? 'border-amber-500/35 bg-amber-500/[0.06]'
                        : 'border-white/8 bg-[#121424]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${
                            acc.is_active ? 'bg-blue-500 shadow-lg shadow-blue-950/40' : 'bg-slate-600/60'
                          }`}
                        >
                          <Building2 className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{acc.bank_name}</p>
                          <p className="truncate text-xs text-slate-400">
                            {acc.name} · <span className="font-mono">{acc.account_no}</span>
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-white tabular-nums">
                          {fmtExact(bal, cur)}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {linkedCount} linked · Opening {fmtExact(toNum(acc.opening_balance), cur)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-2.5 text-xs">
                      <div className="flex items-center gap-2">
                        {flagInactiveBal ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Inactive w/ bal
                          </span>
                        ) : (
                          <span className={acc.is_active ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                            {acc.is_active ? 'Active' : 'Inactive'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onUpdateAccount({ ...acc, is_active: !acc.is_active })}
                          className="font-semibold text-sky-300 hover:text-sky-200"
                        >
                          {acc.is_active ? 'Pause' : 'Activate'}
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setStatementQuery('');
                            setStatementTarget({
                              walletUuid: w.uuid,
                              accountUuid: acc.uuid,
                              title: acc.bank_name,
                              subtitle: `${acc.name} · ${acc.account_no}`,
                              currency: cur,
                              currentBalance: bal,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-teal-300 hover:bg-teal-500/15"
                          title="View bank statement"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Ledger</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReconcileTarget({ acc, currentBal: bal, cur });
                            setRealBalanceInput(bal.toFixed(2));
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-violet-300 hover:bg-violet-500/15"
                          title="Reconcile real bank balance"
                        >
                          <Scale className="h-3.5 w-3.5" />
                          <span>Adjust</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(acc)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                          title="Edit bank account"
                          aria-label={`Edit ${acc.bank_name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ acc, linkedCount })}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          title="Delete bank account"
                          aria-label={`Delete ${acc.bank_name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Add / Edit Bank Account Modal */}
      {showForm && (
        <FormModal
          title={editingAcc ? 'Edit Bank Account' : 'Add Bank Account'}
          subtitle="Track balances and transactions per bank"
          onClose={() => setShowForm(false)}
          onSubmit={handleSave}
          footer={
            <FormActions
              onCancel={() => setShowForm(false)}
              submitLabel={editingAcc ? 'Save Changes' : 'Save Account'}
              tone="emerald"
            />
          }
        >
          <FormField label="Currency Wallet" required>
            <select
              value={walletUuid}
              onChange={(e) => setWalletUuid(e.target.value)}
              className={formSelectCls}
            >
              {state.wallets.map((w) => (
                <option key={w.uuid} value={w.uuid}>
                  {w.currency_code} Wallet ({w.country_code})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Bank Name" required>
            <input
              type="text"
              required
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g. BRAC Bank, Al Rajhi Bank"
              className={formInputCls}
            />
          </FormField>
          <FormField label="Account Holder / Label" hint="Optional">
            <input
              type="text"
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="e.g. Salary Account"
              className={formInputCls}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Account Number">
              <input
                type="text"
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
                placeholder="Last 4 or full no."
                className={`${formInputCls} font-mono`}
              />
            </FormField>
            <FormField label="Opening Balance">
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
          </div>
          <FormSwitch
            label="Account is active"
            description="Pause to hide from quick-entry defaults without deleting history"
            checked={isActive}
            accent="emerald"
            onChange={setIsActive}
          />
        </FormModal>
      )}

      {/* Reconcile / Adjust Balance Modal */}
      {reconcileTarget && (
        <FormModal
          title="Reconcile Balance"
          subtitle={reconcileTarget.acc.bank_name}
          maxWidth="sm"
          onClose={() => setReconcileTarget(null)}
          onSubmit={handleReconcileSubmit}
          footer={
            <FormActions
              onCancel={() => setReconcileTarget(null)}
              submitLabel="Apply Adjustment"
              tone="violet"
            />
          }
        >
          <p className="text-xs text-slate-400">
            Adjust the opening balance so your ledger matches your real bank statement.
          </p>
          <div className="rounded-xl border border-white/10 bg-[#0b0e1c] px-3.5 py-2.5 text-xs flex justify-between">
            <span className="text-slate-400">Current ledger</span>
            <span className="font-bold text-white tabular-nums">
              {fmtExact(reconcileTarget.currentBal, reconcileTarget.cur)}
            </span>
          </div>
          <FormField label={`Actual Bank Balance (${reconcileTarget.cur})`} required>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              required
              value={realBalanceInput}
              onChange={(e) => setRealBalanceInput(e.target.value)}
              className={`${formInputCls} font-bold tabular-nums`}
            />
          </FormField>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Adjustment applied:</span>
            <span className="font-mono font-bold text-teal-300 tabular-nums">
              {toNum(realBalanceInput) - reconcileTarget.currentBal >= 0 ? '+' : ''}
              {(toNum(realBalanceInput) - reconcileTarget.currentBal).toFixed(2)} {reconcileTarget.cur}
            </span>
          </div>
        </FormModal>
      )}

      {/* Bank Statement / Account Ledger Modal */}
      {statementTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#141729] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/8 p-5">
              <div>
                <h3 className="text-sm font-bold text-white">{statementTarget.title} — Statement</h3>
                <p className="text-xs text-slate-400">{statementTarget.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setStatementTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 border-b border-white/8 bg-black/20 p-4 text-xs">
              <div>
                <p className="text-xs text-slate-400">Current Balance</p>
                <p className="font-extrabold text-white tabular-nums">
                  {fmtExact(statementTarget.currentBalance, statementTarget.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Filtered In</p>
                <p className="font-bold text-emerald-400 tabular-nums">
                  +{fmtExact(statementTotals.totalIn, statementTarget.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Filtered Out</p>
                <p className="font-bold text-rose-400 tabular-nums">
                  -{fmtExact(statementTotals.totalOut, statementTarget.currency)}
                </p>
              </div>
            </div>

            <div className="border-b border-white/8 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={statementQuery}
                  onChange={(e) => setStatementQuery(e.target.value)}
                  placeholder="Filter entries by note, category, or date…"
                  className="w-full rounded-xl border border-white/10 bg-[#0d1020] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/6">
              {statementRows.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">No entries recorded for this account yet.</p>
              ) : (
                statementRows.map((row) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between gap-3 px-5 py-3 text-xs ${
                      row.txRef ? 'cursor-pointer hover:bg-white/[0.03]' : ''
                    }`}
                    onClick={() => {
                      if (row.txRef) {
                        setStatementTarget(null);
                        onSelectTransaction(row.txRef);
                      }
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          row.kind === 'income'
                            ? 'bg-emerald-500/18 text-emerald-300'
                            : row.kind === 'expense'
                            ? 'bg-rose-500/18 text-rose-300'
                            : 'bg-sky-500/18 text-sky-300'
                        }`}
                      >
                        {row.kind === 'income' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : row.kind === 'expense' ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowLeftRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{row.title}</p>
                        <p className="truncate text-xs text-slate-400">
                          {row.date} · {row.subtitle}
                        </p>
                      </div>
                    </div>
                    <p
                      className={`shrink-0 font-bold tabular-nums ${
                        row.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {row.delta >= 0 ? '+' : '-'}
                      {fmtExact(Math.abs(row.delta), statementTarget.currency)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Adjust Cash on Hand Modal */}
      {cashAdjustTarget && (
        <FormModal
          title="Reconcile Cash on Hand"
          subtitle={`${cashAdjustTarget.cur} wallet`}
          maxWidth="sm"
          onClose={() => setCashAdjustTarget(null)}
          onSubmit={(e) => {
            e.preventDefault();
            const desired = toNum(realBalanceInput);
            const diff = desired - cashAdjustTarget.currentCash;
            const nextOpening = cashAdjustTarget.opening + diff;
            onUpdateWalletOpening(cashAdjustTarget.walletUuid, nextOpening.toFixed(2));
            setCashAdjustTarget(null);
          }}
          footer={
            <FormActions
              onCancel={() => setCashAdjustTarget(null)}
              submitLabel="Apply Adjustment"
              tone="violet"
            />
          }
        >
          <p className="text-xs text-slate-400">
            Match your <strong className="text-white">{cashAdjustTarget.cur}</strong> wallet&apos;s Cash on hand with the actual cash you hold.
          </p>
          <div className="rounded-xl border border-white/10 bg-[#0b0e1c] px-3.5 py-2.5 text-xs flex justify-between">
            <span className="text-slate-400">Current cash ledger</span>
            <span className="font-bold text-white tabular-nums">
              {fmtExact(cashAdjustTarget.currentCash, cashAdjustTarget.cur)}
            </span>
          </div>
          <FormField label={`Actual Cash (${cashAdjustTarget.cur})`} required>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              required
              value={realBalanceInput}
              onChange={(e) => setRealBalanceInput(e.target.value)}
              className={`${formInputCls} font-bold tabular-nums`}
            />
          </FormField>
        </FormModal>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={!!deleteTarget}
        title={`Delete ${deleteTarget?.acc.bank_name || 'bank account'}?`}
        description={
          deleteTarget && deleteTarget.linkedCount > 0
            ? `This bank has ${deleteTarget.linkedCount} linked transaction(s) or transfer(s). Deleting it will safely move those records to Cash on hand so your history stays intact.`
            : 'This bank account will be permanently removed from this wallet.'
        }
        confirmLabel="Delete Bank"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteAccount(deleteTarget.acc.uuid);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
