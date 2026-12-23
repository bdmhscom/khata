import React, { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, ChevronDown, ChevronUp, Repeat, Wallet, Wand2, X } from 'lucide-react';
import { ParsedKhataState, PhotoEntry, RecurringRule, TransactionData, TransferData } from '../types/khata';
import {
  advanceRecurringDate,
  computeWalletSummary,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  fmtExact,
  makeUuid,
  parseBankSms,
  toNum,
} from '../lib/khataEngine';
import { getCategoryStyle } from './CategoryIcon';
import {
  FormError,
  FormField,
  formInputCls,
  FormSegmented,
  formSelectCls,
  FormSwitch,
  formTextareaCls,
} from './FormPrimitives';

interface AddTransactionViewProps {
  state: ParsedKhataState;
  initialMode?: 'income' | 'expense' | 'transfer';
  onAddTransaction: (tx: TransactionData, photo?: PhotoEntry, recurring?: Omit<RecurringRule, 'id'>) => void;
  onAddTransfer: (tr: TransferData) => void;
  onDone: () => void;
}

export const AddTransactionView: React.FC<AddTransactionViewProps> = ({
  state,
  initialMode = 'expense',
  onAddTransaction,
  onAddTransfer,
  onDone,
}) => {
  const [mode, setMode] = useState<'income' | 'expense' | 'transfer'>(initialMode);
  const [walletUuid, setWalletUuid] = useState(state.currentWalletUuid);
  const [toWalletUuid, setToWalletUuid] = useState(
    state.wallets.find((w) => w.uuid !== state.currentWalletUuid)?.uuid || state.currentWalletUuid
  );
  const [accountUuid, setAccountUuid] = useState<string>('');
  const [toAccountUuid, setToAccountUuid] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [fee, setFee] = useState('0.00');
  const [method, setMethod] = useState('Bank transfer');
  const [reference, setReference] = useState('');
  const [category, setCategory] = useState(initialMode === 'income' ? 'Salary' : 'Food');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<PhotoEntry | null>(null);
  const [error, setError] = useState('');
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsNotice, setSmsNotice] = useState('');
  const [makeRecurring, setMakeRecurring] = useState(false);
  const [recFreq, setRecFreq] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [recMode, setRecMode] = useState<'auto' | 'remind'>('auto');

  useEffect(() => {
    setWalletUuid(state.currentWalletUuid);
    setAccountUuid('');
    const other = state.wallets.find((w) => w.uuid !== state.currentWalletUuid);
    if (other) {
      setToWalletUuid(other.uuid);
      setToAccountUuid('');
    }
  }, [state.currentWalletUuid, state.wallets]);

  useEffect(() => {
    setMode(initialMode);
    if (initialMode === 'income') setCategory('Salary');
    else if (initialMode === 'expense') setCategory('Food');
  }, [initialMode]);

  const walletSummary = useMemo(
    () => computeWalletSummary(state, walletUuid),
    [state, walletUuid]
  );
  const walletCur = walletSummary.wallet.currency_code;
  const toWalletCur =
    state.wallets.find((w) => w.uuid === toWalletUuid)?.currency_code || walletCur;

  const categories = useMemo(() => {
    const base = mode === 'income' ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;
    const custom = state.categories
      .filter((c) => c.type === (mode === 'income' ? 'income' : 'expense'))
      .map((c) => c.name);
    return Array.from(new Set([...base, ...custom]));
  }, [mode, state.categories]);

  const walletAccounts = state.accounts.filter((a) => a.wallet_uuid === walletUuid);
  const toWalletAccounts = state.accounts.filter((a) => a.wallet_uuid === toWalletUuid);

  const selectedBalance = accountUuid
    ? walletSummary.accountBalances[accountUuid] || 0
    : walletSummary.cashBalance;

  const handleModeChange = (next: 'income' | 'expense' | 'transfer') => {
    setMode(next);
    setError('');
    if (next === 'income') setCategory('Salary');
    if (next === 'expense') setCategory('Food');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Receipt image must be under 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      const ext = file.type.includes('png') ? 'png' : file.type.includes('webp') ? 'webp' : 'jpg';
      setPhoto({ ext, data: base64 });
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmt = toNum(amount);
    if (!numAmt || numAmt <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }

    if (mode === 'transfer') {
      const destAmt = walletUuid === toWalletUuid ? numAmt : toNum(toAmount);
      if (!destAmt || destAmt <= 0) {
        setError('Please enter the received amount for this cross-currency transfer.');
        return;
      }
      const computedRate = numAmt > 0 ? (destAmt / numAmt).toFixed(8) : '1';
      onAddTransfer({
        uuid: makeUuid(),
        from_wallet_uuid: walletUuid,
        to_wallet_uuid: toWalletUuid,
        from_account_uuid: accountUuid || null,
        to_account_uuid: toAccountUuid || null,
        from_amount: numAmt.toFixed(2),
        to_amount: destAmt.toFixed(2),
        fee: toNum(fee).toFixed(2),
        rate: computedRate,
        method,
        reference: reference.trim(),
        date,
        note: note.trim(),
      });
      onDone();
      return;
    }

    const recurringPayload: Omit<RecurringRule, 'id'> | undefined = makeRecurring
      ? {
          wallet_uuid: walletUuid,
          type: mode,
          amount: numAmt.toFixed(2),
          category,
          note: note.trim(),
          frequency: recFreq,
          mode: recMode,
          end_date: null,
          account_uuid: accountUuid || null,
          start_date: date,
          next_date: advanceRecurringDate(date, recFreq),
          is_active: true,
        }
      : undefined;

    onAddTransaction(
      {
        uuid: makeUuid(),
        wallet_uuid: walletUuid,
        account_uuid: accountUuid || null,
        type: mode,
        amount: numAmt.toFixed(2),
        category,
        note: note.trim(),
        date,
        has_receipt: Boolean(photo),
        created_at: new Date().toISOString(),
      },
      photo || undefined,
      recurringPayload
    );
    onDone();
  };

  const handleAutoParseSms = () => {
    setSmsNotice('');
    setError('');
    const parsed = parseBankSms(smsText, state.wallets);
    if (!parsed) {
      setSmsNotice('Paste a bank SMS containing an amount and currency (SAR, BDT, AED, etc.).');
      return;
    }
    setMode(parsed.mode);
    if (parsed.amount) setAmount(parsed.amount);
    if (parsed.date) setDate(parsed.date);
    if (parsed.category) setCategory(parsed.category);
    if (parsed.reference) setReference(parsed.reference);
    if (parsed.method) setMethod(parsed.method);
    if (parsed.currencyCode) {
      const w = state.wallets.find((x) => x.currency_code === parsed.currencyCode);
      if (w) {
        setWalletUuid(w.uuid);
        setAccountUuid('');
      }
    }
    if (parsed.mode === 'transfer') {
      if (parsed.toAmount) setToAmount(parsed.toAmount);
      if (parsed.toCurrencyCode) {
        const tw = state.wallets.find((x) => x.currency_code === parsed.toCurrencyCode);
        if (tw) {
          setToWalletUuid(tw.uuid);
          setToAccountUuid('');
        }
      }
    }
    setNote(smsText.trim());
    setSmsNotice(
      `Auto-filled ${parsed.mode}${parsed.amount ? ` · ${parsed.currencyCode || ''} ${parsed.amount}` : ''}${
        parsed.date ? ` · ${parsed.date}` : ''
      }${parsed.category ? ` · ${parsed.category}` : ''}. Review before saving.`
    );
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-4">
      {/* Mode Segmented Toggle */}
      <FormSegmented
        value={mode}
        onChange={handleModeChange}
        options={[
          { value: 'income', label: 'Income', activeClass: 'bg-emerald-600' },
          { value: 'expense', label: 'Expense', activeClass: 'bg-rose-600' },
          { value: 'transfer', label: 'Transfer', activeClass: 'bg-sky-600' },
        ]}
      />

      {/* Hero Amount Card */}
      <div
        className={`rounded-2xl border px-5 py-4 text-center ${
          mode === 'income'
            ? 'border-emerald-500/25 bg-gradient-to-b from-emerald-500/12 to-[#121424]'
            : mode === 'expense'
            ? 'border-rose-500/25 bg-gradient-to-b from-rose-500/12 to-[#121424]'
            : 'border-sky-500/25 bg-gradient-to-b from-sky-500/12 to-[#121424]'
        }`}
      >
        <p className="text-xs font-medium text-slate-300">
          {mode === 'transfer' ? `Send Amount · ${walletCur}` : `Amount · ${walletCur}`}
        </p>
        <input
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          className="mt-1 w-full bg-transparent text-center text-4xl font-extrabold text-white placeholder:text-slate-600 focus:outline-none tabular-nums"
        />
        <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Wallet className="h-3.5 w-3.5 text-teal-400" />
          <span className="tabular-nums">
            Available: {fmtExact(selectedBalance, walletCur)}
          </span>
        </div>
      </div>

      {/* Collapsible Smart Bank SMS Auto-Fill */}
      <div className="rounded-2xl border border-white/10 bg-[#121424] overflow-hidden">
        <button
          type="button"
          onClick={() => setSmsOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-teal-300">
            <Wand2 className="h-4 w-4" />
            <span>Auto-fill from Bank SMS (English / Arabic)</span>
          </span>
          {smsOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {smsOpen && (
          <div className="border-t border-white/8 p-4 space-y-2.5">
            <textarea
              rows={2}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder="Paste bank SMS, e.g. حوالة واردة راتب مبلغ: 2,000.00 SAR في: 2026-12-01"
              className={formTextareaCls}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-teal-200/90 flex-1">{smsNotice}</p>
              <button
                type="button"
                onClick={handleAutoParseSms}
                className="h-9 rounded-xl bg-teal-600 px-3.5 text-xs font-semibold text-white hover:bg-teal-500 whitespace-nowrap"
              >
                Auto-Detect
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Transfer Fields */}
      {mode === 'transfer' && (
        <div className="rounded-2xl border border-white/10 bg-[#121424] p-4 grid gap-3.5 sm:grid-cols-2">
          <FormField label="From Wallet" required>
            <select
              value={walletUuid}
              onChange={(e) => {
                setWalletUuid(e.target.value);
                setAccountUuid('');
              }}
              className={formSelectCls}
            >
              {state.wallets.map((w) => (
                <option key={w.uuid} value={w.uuid}>
                  {w.currency_code} Wallet ({w.country_code})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="To Wallet" required>
            <select
              value={toWalletUuid}
              onChange={(e) => {
                setToWalletUuid(e.target.value);
                setToAccountUuid('');
              }}
              className={formSelectCls}
            >
              {state.wallets.map((w) => (
                <option key={w.uuid} value={w.uuid}>
                  {w.currency_code} Wallet ({w.country_code})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="From Account">
            <select
              value={accountUuid}
              onChange={(e) => setAccountUuid(e.target.value)}
              className={formSelectCls}
            >
              <option value="">Cash on hand</option>
              {walletAccounts.map((a) => (
                <option key={a.uuid} value={a.uuid}>
                  {a.bank_name} ({a.account_no})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="To Account">
            <select
              value={toAccountUuid}
              onChange={(e) => setToAccountUuid(e.target.value)}
              className={formSelectCls}
            >
              <option value="">Cash on hand</option>
              {toWalletAccounts.map((a) => (
                <option key={a.uuid} value={a.uuid}>
                  {a.bank_name} ({a.account_no})
                </option>
              ))}
            </select>
          </FormField>
          {walletUuid !== toWalletUuid && (
            <FormField
              label={`Received Amount (${toWalletCur})`}
              hint={
                toNum(amount) > 0 && toNum(toAmount) > 0
                  ? `Rate ${(toNum(toAmount) / toNum(amount)).toFixed(4)}`
                  : undefined
              }
              required
              className="sm:col-span-2"
            >
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={toAmount}
                onChange={(e) => setToAmount(e.target.value)}
                placeholder="e.g. 33000.00"
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
          )}
          <FormField label="Method">
            <input
              type="text"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className={formInputCls}
            />
          </FormField>
          <FormField label={`Fee (${walletCur})`}>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className={`${formInputCls} tabular-nums`}
            />
          </FormField>
          <FormField label="Reference" hint="Optional" className="sm:col-span-2">
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Transaction ref number"
              className={`${formInputCls} font-mono`}
            />
          </FormField>
        </div>
      )}

      {/* Income / Expense Details */}
      {mode !== 'transfer' && (
        <div className="rounded-2xl border border-white/10 bg-[#121424] p-4 space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <FormField label={mode === 'income' ? 'Receive into' : 'Pay from'}>
              <select
                value={accountUuid}
                onChange={(e) => setAccountUuid(e.target.value)}
                className={formSelectCls}
              >
                <option value="">Cash on hand</option>
                {walletAccounts.map((a) => (
                  <option key={a.uuid} value={a.uuid}>
                    {a.bank_name} ({a.account_no}){a.is_active ? '' : ' · inactive'}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Wallet">
              <select
                value={walletUuid}
                onChange={(e) => {
                  setWalletUuid(e.target.value);
                  setAccountUuid('');
                }}
                className={formSelectCls}
              >
                {state.wallets.map((w) => (
                  <option key={w.uuid} value={w.uuid}>
                    {w.currency_code} Wallet
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">Category</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {categories.map((cat) => {
                const st = getCategoryStyle(cat, mode);
                const Icon = st.icon;
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center transition ${
                      active
                        ? `border-white/50 bg-gradient-to-br ${st.tileBg} text-white shadow-md`
                        : 'border-white/8 bg-[#0b0e1c] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="line-clamp-1 text-xs font-semibold">{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Meta: Date, Receipt, Note */}
      <div className="rounded-2xl border border-white/10 bg-[#121424] p-4 space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField label="Date" required>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={formInputCls}
            />
          </FormField>
          {mode !== 'transfer' && (
            <FormField label="Receipt Photo" hint="Optional, max 3 MB">
              <div className="flex items-center gap-2">
                <label className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-[#0b0e1c] px-3 text-xs font-semibold text-slate-300 transition hover:border-teal-400/60 hover:text-white">
                  {photo ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>Receipt attached</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-4 w-4 text-slate-400" />
                      <span>Attach photo</span>
                    </>
                  )}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {photo && (
                  <button
                    type="button"
                    onClick={() => setPhoto(null)}
                    aria-label="Remove receipt photo"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </FormField>
          )}
        </div>

        <FormField label="Note" hint="Optional">
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note or bank SMS text"
            className={formTextareaCls}
          />
        </FormField>
      </div>

      {/* Recurring Switch */}
      {mode !== 'transfer' && (
        <div className="rounded-2xl border border-white/10 bg-[#121424] p-4 space-y-3">
          <FormSwitch
            label="Repeat automatically"
            description="Create a recurring rule from this transaction"
            checked={makeRecurring}
            accent="pink"
            onChange={setMakeRecurring}
          />
          {makeRecurring && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <FormField label="Frequency">
                <select
                  value={recFreq}
                  onChange={(e) => setRecFreq(e.target.value as typeof recFreq)}
                  className={formSelectCls}
                >
                  <option value="monthly">Every month</option>
                  <option value="weekly">Every week</option>
                  <option value="daily">Every day</option>
                  <option value="yearly">Every year</option>
                </select>
              </FormField>
              <FormField label="Mode">
                <select
                  value={recMode}
                  onChange={(e) => setRecMode(e.target.value as typeof recMode)}
                  className={formSelectCls}
                >
                  <option value="auto">Auto-post when due</option>
                  <option value="remind">Remind only</option>
                </select>
              </FormField>
            </div>
          )}
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Repeat className="h-3.5 w-3.5" />
            <span>Manage or pause rules anytime under More → Recurring Rules.</span>
          </p>
        </div>
      )}

      <FormError message={error} />

      <div className="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onDone}
          className="h-11 rounded-xl border border-white/12 px-5 text-sm font-semibold text-slate-300 transition hover:bg-white/6 hover:text-white"
        >
          Cancel
        </button>
        <button
          type="submit"
          className={`h-11 flex-1 rounded-xl text-sm font-bold text-white shadow-lg transition ${
            mode === 'income'
              ? 'bg-emerald-600 hover:bg-emerald-500'
              : mode === 'expense'
              ? 'bg-rose-600 hover:bg-rose-500'
              : 'bg-sky-600 hover:bg-sky-500'
          }`}
        >
          Save {mode === 'income' ? 'Income' : mode === 'expense' ? 'Expense' : 'Transfer'}
        </button>
      </div>
    </form>
  );
};
