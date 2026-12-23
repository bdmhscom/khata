import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Copy,
  Download,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ParsedKhataState, PhotoEntry, TransactionData, TransactionType, TransferData } from '../types/khata';
import {
  downloadTransactionsCsv,
  downloadTransfersCsv,
  fmtExact,
  makeUuid,
  photoDataUri,
  toNum,
} from '../lib/khataEngine';
import { CategoryIcon } from './CategoryIcon';
import { ConfirmModal } from './ConfirmModal';
import {
  FormActions,
  FormField,
  formInputCls,
  FormModal,
  FormSegmented,
  formSelectCls,
  formTextareaCls,
} from './FormPrimitives';

interface TransactionsViewProps {
  state: ParsedKhataState;
  selectedTx: TransactionData | null;
  onSelectTx: (tx: TransactionData | null) => void;
  onDuplicateTx: (tx: TransactionData, photo?: PhotoEntry) => void;
  onUpdateTx: (tx: TransactionData, photoAction?: { kind: 'keep' } | { kind: 'set'; photo: PhotoEntry } | { kind: 'remove' }) => void;
  onDeleteTx: (tx: TransactionData) => void;
  onUpdateTransfer: (tr: TransferData) => void;
  onDeleteTransfer: (tr: TransferData) => void;
  onOpenAdd: (mode: 'income' | 'expense' | 'transfer') => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  state,
  selectedTx,
  onSelectTx,
  onDuplicateTx,
  onUpdateTx,
  onDeleteTx,
  onUpdateTransfer,
  onDeleteTransfer,
  onOpenAdd,
}) => {
  const [tab, setTab] = useState<'entries' | 'transfers'>('entries');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'oldest' | 'high' | 'low'>('latest');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [editingTx, setEditingTx] = useState<TransactionData | null>(null);
  const [editPhotoAction, setEditPhotoAction] = useState<
    { kind: 'keep' } | { kind: 'set'; photo: PhotoEntry } | { kind: 'remove' }
  >({ kind: 'keep' });
  const [txDraft, setTxDraft] = useState<{
    type: TransactionType;
    amount: string;
    category: string;
    wallet_uuid: string;
    account_uuid: string;
    date: string;
    note: string;
  } | null>(null);
  const [editingTransfer, setEditingTransfer] = useState<TransferData | null>(null);
  const [trDraft, setTrDraft] = useState<{
    from_wallet_uuid: string;
    from_account_uuid: string;
    from_amount: string;
    to_wallet_uuid: string;
    to_account_uuid: string;
    to_amount: string;
    rate: string;
    fee: string;
    method: string;
    reference: string;
    date: string;
    note: string;
  } | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<TransactionData | null>(null);
  const [confirmDeleteTr, setConfirmDeleteTr] = useState<TransferData | null>(null);

  const openEditTx = (tx: TransactionData) => {
    setEditingTx(tx);
    setEditPhotoAction({ kind: 'keep' });
    setTxDraft({
      type: tx.type,
      amount: toNum(tx.amount).toFixed(2),
      category: tx.category,
      wallet_uuid: tx.wallet_uuid,
      account_uuid: tx.account_uuid || '',
      date: tx.date,
      note: tx.note || '',
    });
  };

  const openEditTransfer = (tr: TransferData) => {
    setEditingTransfer(tr);
    setTrDraft({
      from_wallet_uuid: tr.from_wallet_uuid,
      from_account_uuid: tr.from_account_uuid || '',
      from_amount: toNum(tr.from_amount).toFixed(2),
      to_wallet_uuid: tr.to_wallet_uuid,
      to_account_uuid: tr.to_account_uuid || '',
      to_amount: toNum(tr.to_amount).toFixed(2),
      rate: tr.rate || '1',
      fee: toNum(tr.fee).toFixed(2),
      method: tr.method || '',
      reference: tr.reference || '',
      date: tr.date,
      note: tr.note || '',
    });
  };

  const categoryChoices = useMemo(() => {
    if (!txDraft) return [];
    const set = new Set<string>();
    for (const c of state.categories) {
      if (c.type === txDraft.type) set.add(c.name);
    }
    for (const t of state.transactions) {
      if (t.type === txDraft.type && t.category) set.add(t.category);
    }
    if (txDraft.category) set.add(txDraft.category);
    set.add('Other');
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.categories, state.transactions, txDraft]);

  const walletMap = useMemo(
    () => Object.fromEntries(state.wallets.map((w) => [w.uuid, w.currency_code])),
    [state.wallets]
  );
  const accMap = useMemo(
    () => Object.fromEntries(state.accounts.map((a) => [a.uuid, a])),
    [state.accounts]
  );

  const curCurrency = walletMap[state.currentWalletUuid] || 'BDT';

  const filteredTxs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = state.transactions.filter((t) => {
      if (t.wallet_uuid !== state.currentWalletUuid) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (accountFilter === 'cash' && t.account_uuid !== null) return false;
      if (accountFilter !== 'all' && accountFilter !== 'cash' && t.account_uuid !== accountFilter) {
        return false;
      }
      if (q) {
        const hay = `${t.category} ${t.note} ${t.date} ${t.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'latest') return b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || '');
      if (sortBy === 'oldest') return a.date.localeCompare(b.date);
      if (sortBy === 'high') return toNum(b.amount) - toNum(a.amount);
      return toNum(a.amount) - toNum(b.amount);
    });
  }, [state.transactions, state.currentWalletUuid, typeFilter, accountFilter, query, sortBy]);

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filteredTxs) {
      if (t.type === 'income') income += toNum(t.amount);
      else expense += toNum(t.amount);
    }
    return { income, expense, net: income - expense };
  }, [filteredTxs]);

  const walletTxCount = useMemo(
    () => state.transactions.filter((t) => t.wallet_uuid === state.currentWalletUuid).length,
    [state.transactions, state.currentWalletUuid]
  );

  const walletTransfers = useMemo(
    () =>
      state.transfers.filter(
        (tr) =>
          tr.from_wallet_uuid === state.currentWalletUuid ||
          tr.to_wallet_uuid === state.currentWalletUuid
      ),
    [state.transfers, state.currentWalletUuid]
  );

  const filteredTransfers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...walletTransfers]
      .filter((tr) => {
        if (!q) return true;
        return `${tr.note} ${tr.method} ${tr.reference} ${tr.date} ${tr.from_amount} ${tr.to_amount}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [walletTransfers, query]);

  const selectedPhoto = selectedTx ? state.photos[selectedTx.uuid] : undefined;
  const selectedPhotoSrc = selectedPhoto ? photoDataUri(selectedPhoto.data, selectedPhoto.ext) : null;

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/10 bg-[#121424] p-1">
          <button
            type="button"
            onClick={() => setTab('entries')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              tab === 'entries' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Transactions ({walletTxCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('transfers')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              tab === 'transfers' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Transfers ({walletTransfers.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              tab === 'transfers'
                ? downloadTransfersCsv(state, state.currentWalletUuid)
                : downloadTransactionsCsv(state, state.currentWalletUuid)
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#121424] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{curCurrency} CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenAdd(tab === 'transfers' ? 'transfer' : 'expense')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tab === 'transfers' ? 'New Transfer' : 'Add Entry'}</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'entries' ? 'Search category, note, SMS or date…' : 'Search transfer note, ref, method…'}
            className="w-full rounded-xl border border-white/10 bg-[#121424] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none"
          />
        </div>

        {tab === 'entries' && (
          <>
            <div className="inline-flex rounded-xl border border-white/10 bg-[#121424] p-1 lg:col-span-3">
              {(['all', 'income', 'expense'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setTypeFilter(tp)}
                  className={`flex-1 rounded-lg py-1 text-xs font-semibold capitalize transition ${
                    typeFilter === tp
                      ? tp === 'income'
                        ? 'bg-emerald-600 text-white'
                        : tp === 'expense'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white/15 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-xl border border-white/10 bg-[#121424] px-3 py-2 text-xs text-slate-200 focus:border-sky-500/60 focus:outline-none lg:col-span-2"
            >
              <option value="latest">Latest first</option>
              <option value="oldest">Oldest first</option>
              <option value="high">Amount: High → Low</option>
              <option value="low">Amount: Low → High</option>
            </select>

            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#121424] px-3 py-2 text-xs text-slate-200 focus:border-sky-500/60 focus:outline-none lg:col-span-2"
            >
              <option value="all">{curCurrency} · All accounts</option>
              <option value="cash">{curCurrency} · Cash on hand</option>
              {state.accounts
                .filter((a) => a.wallet_uuid === state.currentWalletUuid)
                .map((a) => (
                  <option key={a.uuid} value={a.uuid}>
                    {a.bank_name}
                  </option>
                ))}
            </select>
          </>
        )}
      </div>

      {/* Summary bar */}
      {tab === 'entries' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#121424] px-4 py-2.5 text-xs">
          <span className="text-slate-400">
            Showing <strong className="text-white tabular-nums">{filteredTxs.length}</strong> entry(ies) in {curCurrency}
          </span>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span className="text-emerald-400">+{fmtExact(filteredTotals.income, curCurrency)}</span>
            <span className="text-rose-400">-{fmtExact(filteredTotals.expense, curCurrency)}</span>
            <span className="font-bold text-white">
              Net {fmtExact(filteredTotals.net, curCurrency)}
            </span>
          </div>
        </div>
      )}

      {/* Ledger list */}
      {tab === 'entries' ? (
        <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#121424]">
          {filteredTxs.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-300">No matching transactions</p>
              <p className="mt-1 text-xs text-slate-500">Try clearing your search or switching wallets.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {filteredTxs.map((tx) => {
                const cur = walletMap[tx.wallet_uuid] || '';
                const acc = tx.account_uuid ? accMap[tx.account_uuid] : null;
                return (
                  <button
                    key={tx.uuid}
                    type="button"
                    onClick={() => onSelectTx(tx)}
                    className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition hover:bg-white/[0.03] sm:px-5"
                  >
                    <CategoryIcon name={tx.category} type={tx.type} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs sm:text-sm font-semibold text-slate-100">
                          {tx.note || tx.category}
                        </p>
                        {tx.has_receipt && (
                          <ImageIcon className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-400">
                        {tx.category} · {tx.date} · {acc ? acc.bank_name : 'Cash on hand'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs sm:text-sm font-bold tabular-nums ${
                          tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {fmtExact(toNum(tx.amount), cur)}
                      </p>
                      {!tx.created_at && (
                        <p className="text-xs text-slate-500">legacy</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#121424]">
          {filteredTransfers.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-400">No transfers found.</div>
          ) : (
            <div className="divide-y divide-white/6">
              {filteredTransfers.map((tr) => {
                const fromCur = walletMap[tr.from_wallet_uuid] || '';
                const toCur = walletMap[tr.to_wallet_uuid] || '';
                const isCross = tr.from_wallet_uuid !== tr.to_wallet_uuid;
                const badRate = isCross && Math.abs(toNum(tr.rate) - 1) < 0.0001;
                const implied =
                  toNum(tr.from_amount) > 0 ? toNum(tr.to_amount) / toNum(tr.from_amount) : 1;
                const fromAcc = tr.from_account_uuid ? accMap[tr.from_account_uuid]?.bank_name : 'Cash';
                const toAcc = tr.to_account_uuid ? accMap[tr.to_account_uuid]?.bank_name : 'Cash';

                return (
                  <div key={tr.uuid} className="flex items-start gap-3.5 px-5 py-3.5 hover:bg-white/[0.02]">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/18 text-sky-300">
                      <ArrowLeftRight className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs sm:text-sm font-bold text-white tabular-nums">
                          {fmtExact(toNum(tr.from_amount), fromCur)} → {fmtExact(toNum(tr.to_amount), toCur)}
                        </p>
                        {badRate && (
                          <span className="text-xs font-semibold text-amber-300">
                            rate=1 (implied {implied.toFixed(2)})
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {tr.date} · {tr.method || 'Transfer'} · {fromAcc} → {toAcc}
                        {tr.reference ? ` · Ref ${tr.reference}` : ''}
                      </p>
                      {tr.note && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-300/80">{tr.note}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isCross && (
                        <span className="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums">
                          @{toNum(tr.rate).toFixed(4)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditTransfer(tr)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                        aria-label="Edit transfer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTr(tr)}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                        aria-label="Delete transfer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Transaction Detail & Receipt Drawer Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/12 bg-[#141729] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <CategoryIcon name={selectedTx.category} type={selectedTx.type} />
                <div>
                  <h3 className="text-sm font-bold text-white">{selectedTx.category}</h3>
                  <p className="text-xs text-slate-400">{selectedTx.date}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectTx(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-white/8 bg-black/25 p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                {selectedTx.type === 'income' ? 'Income Amount' : 'Expense Amount'}
              </p>
              <p
                className={`mt-1 text-2xl font-extrabold tabular-nums ${
                  selectedTx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {selectedTx.type === 'income' ? '+' : '-'}
                {fmtExact(toNum(selectedTx.amount), walletMap[selectedTx.wallet_uuid] || '')}
              </p>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/6 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Account</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {selectedTx.account_uuid
                    ? accMap[selectedTx.account_uuid]?.bank_name || 'Bank'
                    : 'Cash on hand'}
                </dd>
              </div>
              <div className="rounded-xl border border-white/6 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Wallet</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {walletMap[selectedTx.wallet_uuid] || '—'}
                </dd>
              </div>
              <div className="col-span-2 rounded-xl border border-white/6 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Note / Bank SMS</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-slate-200">
                  {selectedTx.note || 'No note attached.'}
                </dd>
              </div>
              <div className="col-span-2 rounded-xl border border-white/6 bg-white/[0.02] p-3">
                <dt className="text-slate-400">Record ID & Created</dt>
                <dd className="mt-0.5 font-mono text-xs text-slate-400 break-all">
                  {selectedTx.uuid} · {selectedTx.created_at || 'legacy (empty)'}
                </dd>
              </div>
            </dl>

            {selectedPhotoSrc && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-teal-300">Attached Receipt Photo</p>
                <img
                  src={selectedPhotoSrc}
                  alt="Transaction receipt"
                  className="max-h-72 w-full rounded-xl border border-white/10 object-contain bg-black/40"
                />
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTx(selectedTx)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const cloned: TransactionData = {
                      ...selectedTx,
                      uuid: makeUuid(),
                      date: new Date().toISOString().slice(0, 10),
                      created_at: new Date().toISOString(),
                    };
                    const existingPhoto = state.photos[selectedTx.uuid];
                    onDuplicateTx(cloned, existingPhoto);
                    onSelectTx(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditTx(selectedTx)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Entry</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTx(null)}
                  className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editingTx && txDraft && (
        <FormModal
          title="Edit Transaction"
          subtitle="Changes update balances immediately"
          zIndexClass="z-[60]"
          onClose={() => {
            setEditingTx(null);
            setTxDraft(null);
          }}
          onSubmit={(e) => {
            e.preventDefault();
            const hasReceipt =
              editPhotoAction.kind === 'set'
                ? true
                : editPhotoAction.kind === 'remove'
                ? false
                : editingTx.has_receipt;
            const updated: TransactionData = {
              ...editingTx,
              type: txDraft.type,
              amount: toNum(txDraft.amount).toFixed(2),
              category: txDraft.category.trim() || 'Other',
              wallet_uuid: txDraft.wallet_uuid,
              account_uuid: txDraft.account_uuid || null,
              date: txDraft.date,
              note: txDraft.note.trim(),
              has_receipt: hasReceipt,
            };
            onUpdateTx(updated, editPhotoAction);
            onSelectTx(updated);
            setEditingTx(null);
            setTxDraft(null);
            setEditPhotoAction({ kind: 'keep' });
          }}
          footer={
            <FormActions
              onCancel={() => {
                setEditingTx(null);
                setTxDraft(null);
              }}
              submitLabel="Save Changes"
              tone="teal"
            />
          }
        >
          <FormSegmented
            value={txDraft.type}
            onChange={(tp) => setTxDraft({ ...txDraft, type: tp })}
            options={[
              { value: 'income', label: 'Income', activeClass: 'bg-emerald-600' },
              { value: 'expense', label: 'Expense', activeClass: 'bg-rose-600' },
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Amount" required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={txDraft.amount}
                onChange={(e) => setTxDraft({ ...txDraft, amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Date" required>
              <input
                type="date"
                required
                value={txDraft.date}
                onChange={(e) => setTxDraft({ ...txDraft, date: e.target.value })}
                className={formInputCls}
              />
            </FormField>
          </div>

          <FormField label="Category">
            <select
              value={txDraft.category}
              onChange={(e) => setTxDraft({ ...txDraft, category: e.target.value })}
              className={formSelectCls}
            >
              {categoryChoices.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Wallet">
              <select
                value={txDraft.wallet_uuid}
                onChange={(e) => setTxDraft({ ...txDraft, wallet_uuid: e.target.value, account_uuid: '' })}
                className={formSelectCls}
              >
                {state.wallets.map((w) => (
                  <option key={w.uuid} value={w.uuid}>{w.currency_code}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Account">
              <select
                value={txDraft.account_uuid}
                onChange={(e) => setTxDraft({ ...txDraft, account_uuid: e.target.value })}
                className={formSelectCls}
              >
                <option value="">Cash on hand</option>
                {state.accounts
                  .filter((a) => a.wallet_uuid === txDraft.wallet_uuid)
                  .map((a) => (
                    <option key={a.uuid} value={a.uuid}>{a.bank_name}</option>
                  ))}
              </select>
            </FormField>
          </div>

          <FormField label="Note / Bank SMS" hint="Optional">
            <textarea
              rows={3}
              value={txDraft.note}
              onChange={(e) => setTxDraft({ ...txDraft, note: e.target.value })}
              className={formTextareaCls}
            />
          </FormField>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b0e1c] p-3 text-xs">
            <span className="text-slate-300">
              Receipt:{' '}
              <strong className="text-white">
                {editPhotoAction.kind === 'set'
                  ? 'New photo ready'
                  : editPhotoAction.kind === 'remove'
                  ? 'Will remove'
                  : editingTx.has_receipt
                  ? 'Attached'
                  : 'None'}
              </strong>
            </span>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600/25 px-3 py-1.5 text-xs font-semibold text-teal-200 hover:bg-teal-600/35">
                <Camera className="h-3.5 w-3.5" />
                <span>{editingTx.has_receipt ? 'Replace' : 'Attach'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file || file.size > 3 * 1024 * 1024) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const result = String(reader.result || '');
                      const base64 = result.includes(',') ? result.split(',')[1] : result;
                      const ext = file.type.includes('png') ? 'png' : file.type.includes('webp') ? 'webp' : 'jpg';
                      setEditPhotoAction({ kind: 'set', photo: { ext, data: base64 } });
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {(editingTx.has_receipt || editPhotoAction.kind === 'set') && (
                <button
                  type="button"
                  onClick={() => setEditPhotoAction({ kind: 'remove' })}
                  className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/15"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </FormModal>
      )}

      {/* Edit Transfer Modal */}
      {editingTransfer && trDraft && (
        <FormModal
          title="Edit Transfer"
          subtitle="Adjust wallets, amounts, FX rate, or fee"
          maxWidth="lg"
          zIndexClass="z-[60]"
          onClose={() => {
            setEditingTransfer(null);
            setTrDraft(null);
          }}
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateTransfer({
              ...editingTransfer,
              from_wallet_uuid: trDraft.from_wallet_uuid,
              from_account_uuid: trDraft.from_account_uuid || null,
              from_amount: toNum(trDraft.from_amount).toFixed(2),
              to_wallet_uuid: trDraft.to_wallet_uuid,
              to_account_uuid: trDraft.to_account_uuid || null,
              to_amount: toNum(trDraft.to_amount).toFixed(2),
              rate: trDraft.rate || '1',
              fee: toNum(trDraft.fee).toFixed(2),
              method: trDraft.method.trim(),
              reference: trDraft.reference.trim(),
              date: trDraft.date,
              note: trDraft.note.trim(),
            });
            setEditingTransfer(null);
            setTrDraft(null);
          }}
          footer={
            <FormActions
              onCancel={() => {
                setEditingTransfer(null);
                setTrDraft(null);
              }}
              submitLabel="Save Transfer"
              tone="teal"
            />
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From Wallet">
              <select
                value={trDraft.from_wallet_uuid}
                onChange={(e) => setTrDraft({ ...trDraft, from_wallet_uuid: e.target.value, from_account_uuid: '' })}
                className={formSelectCls}
              >
                {state.wallets.map((w) => (
                  <option key={w.uuid} value={w.uuid}>{w.currency_code}</option>
                ))}
              </select>
            </FormField>
            <FormField label="From Account">
              <select
                value={trDraft.from_account_uuid}
                onChange={(e) => setTrDraft({ ...trDraft, from_account_uuid: e.target.value })}
                className={formSelectCls}
              >
                <option value="">Cash on hand</option>
                {state.accounts
                  .filter((a) => a.wallet_uuid === trDraft.from_wallet_uuid)
                  .map((a) => (
                    <option key={a.uuid} value={a.uuid}>{a.bank_name}</option>
                  ))}
              </select>
            </FormField>
            <FormField label="To Wallet">
              <select
                value={trDraft.to_wallet_uuid}
                onChange={(e) => setTrDraft({ ...trDraft, to_wallet_uuid: e.target.value, to_account_uuid: '' })}
                className={formSelectCls}
              >
                {state.wallets.map((w) => (
                  <option key={w.uuid} value={w.uuid}>{w.currency_code}</option>
                ))}
              </select>
            </FormField>
            <FormField label="To Account">
              <select
                value={trDraft.to_account_uuid}
                onChange={(e) => setTrDraft({ ...trDraft, to_account_uuid: e.target.value })}
                className={formSelectCls}
              >
                <option value="">Cash on hand</option>
                {state.accounts
                  .filter((a) => a.wallet_uuid === trDraft.to_wallet_uuid)
                  .map((a) => (
                    <option key={a.uuid} value={a.uuid}>{a.bank_name}</option>
                  ))}
              </select>
            </FormField>
            <FormField label="From Amount" required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={trDraft.from_amount}
                onChange={(e) => setTrDraft({ ...trDraft, from_amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="To Amount" required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={trDraft.to_amount}
                onChange={(e) => setTrDraft({ ...trDraft, to_amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="FX Rate">
              <input
                type="text"
                value={trDraft.rate}
                onChange={(e) => setTrDraft({ ...trDraft, rate: e.target.value })}
                className={`${formInputCls} font-mono`}
              />
            </FormField>
            <FormField label="Fee">
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={trDraft.fee}
                onChange={(e) => setTrDraft({ ...trDraft, fee: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Date" required>
              <input
                type="date"
                required
                value={trDraft.date}
                onChange={(e) => setTrDraft({ ...trDraft, date: e.target.value })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Method">
              <input
                type="text"
                value={trDraft.method}
                onChange={(e) => setTrDraft({ ...trDraft, method: e.target.value })}
                className={formInputCls}
              />
            </FormField>
          </div>

          <FormField label="Reference" hint="Optional">
            <input
              type="text"
              value={trDraft.reference}
              onChange={(e) => setTrDraft({ ...trDraft, reference: e.target.value })}
              className={`${formInputCls} font-mono`}
            />
          </FormField>

          <FormField label="Note" hint="Optional">
            <textarea
              rows={2}
              value={trDraft.note}
              onChange={(e) => setTrDraft({ ...trDraft, note: e.target.value })}
              className={formTextareaCls}
            />
          </FormField>
        </FormModal>
      )}

      <ConfirmModal
        open={!!confirmDeleteTx}
        title="Delete transaction?"
        description="This transaction and any attached receipt photo will be permanently removed from your ledger."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteTx(null)}
        onConfirm={() => {
          if (confirmDeleteTx) {
            onDeleteTx(confirmDeleteTx);
            setConfirmDeleteTx(null);
          }
        }}
      />

      <ConfirmModal
        open={!!confirmDeleteTr}
        title="Delete transfer?"
        description="This transfer will be removed and your affected bank/cash balances will recalculate immediately."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteTr(null)}
        onConfirm={() => {
          if (confirmDeleteTr) {
            onDeleteTransfer(confirmDeleteTr);
            setConfirmDeleteTr(null);
          }
        }}
      />
    </div>
  );
};
