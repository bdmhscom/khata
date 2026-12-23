import {
  AccountData,
  AuditIssue,
  CategoryData,
  ContactData,
  DpsInstallmentData,
  DpsPlanData,
  KhataBackup,
  KhataRecord,
  LoanData,
  ParsedKhataState,
  RecurringRule,
  SavingsGoalData,
  TransactionData,
  TransferData,
  UserProfile,
  WalletData,
} from '../types/khata';

export const DEFAULT_INCOME_CATEGORIES = [
  'Salary',
  'Business',
  'Freelance',
  'Gift',
  'Interest',
  'Rent',
  'Bonus',
  'Other',
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills',
  'Health',
  'Education',
  'Entertainment',
  'Rent',
  'Family',
  'Mobile',
  'Other',
];

export function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function toNum(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === '') return 0;
  const n = typeof val === 'number' ? val : parseFloat(String(val).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export interface MigrantCurrencyOption {
  code: string;
  symbol: string;
  name: string;
  countryCode: string;
  countryName: string;
}

export const MIGRANT_CURRENCIES: MigrantCurrencyOption[] = [
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', countryCode: 'BD', countryName: 'Bangladesh' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', countryCode: 'SA', countryName: 'Saudi Arabia' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', countryCode: 'AE', countryName: 'United Arab Emirates' },
  { code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', countryCode: 'QA', countryName: 'Qatar' },
  { code: 'OMR', symbol: 'OMR', name: 'Omani Rial', countryCode: 'OM', countryName: 'Oman' },
  { code: 'KWD', symbol: 'KWD', name: 'Kuwaiti Dinar', countryCode: 'KW', countryName: 'Kuwait' },
  { code: 'BHD', symbol: 'BHD', name: 'Bahraini Dinar', countryCode: 'BH', countryName: 'Bahrain' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', countryCode: 'MY', countryName: 'Malaysia' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', countryCode: 'SG', countryName: 'Singapore' },
  { code: 'USD', symbol: '$', name: 'US Dollar', countryCode: 'US', countryName: 'United States' },
  { code: 'EUR', symbol: '€', name: 'Euro', countryCode: 'EU', countryName: 'European Union' },
  { code: 'GBP', symbol: '£', name: 'British Pound', countryCode: 'GB', countryName: 'United Kingdom' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', countryCode: 'IN', countryName: 'India' },
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', countryCode: 'PK', countryName: 'Pakistan' },
  { code: 'NPR', symbol: 'Rs', name: 'Nepalese Rupee', countryCode: 'NP', countryName: 'Nepal' },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', countryCode: 'PH', countryName: 'Philippines' },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', countryCode: 'ID', countryName: 'Indonesia' },
];

export function currencySymbol(currency: string): string {
  const found = MIGRANT_CURRENCIES.find((c) => c.code === currency.toUpperCase());
  return found ? found.symbol : currency;
}

export function fmtMoney(
  value: number,
  currency: string,
  shortAmounts = false,
  signed = false
): string {
  const abs = Math.abs(value);
  let numStr: string;
  if (shortAmounts && abs >= 1000) {
    if (abs >= 1_000_000) {
      numStr = `${(abs / 1_000_000).toFixed(2)} M`;
    } else {
      numStr = `${(abs / 1000).toFixed(2)} K`;
    }
  } else {
    numStr = abs.toLocaleString('en-US', {
      minimumFractionDigits: abs % 1 === 0 && abs < 1000 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  const sym = currencySymbol(currency);
  const spaced = sym.length > 1 || sym === 'Rs' || sym === 'RM' ? `${sym} ` : sym;
  const sign = value < 0 ? '-' : signed && value > 0 ? '+' : '';
  return `${sign}${spaced}${numStr}`;
}

export function fmtExact(value: number, currency: string): string {
  const formatted = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sym = currencySymbol(currency);
  const spaced = sym.length > 1 || sym === 'Rs' || sym === 'RM' ? `${sym} ` : sym;
  return `${value < 0 ? '-' : ''}${spaced}${formatted}`;
}

export function photoDataUri(raw: string | undefined | null, ext = 'jpg'): string | null {
  if (!raw) return null;
  if (raw.startsWith('data:')) return raw;
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${raw}`;
}

export function parseBackup(backup: KhataBackup): ParsedKhataState {
  if (!backup || !Array.isArray(backup.records)) {
    throw new Error('Invalid Khata backup file: missing records array.');
  }

  const kv = backup.kv || {};
  let profile: UserProfile = {
    name: backup.name || kv.user_name || kv.offline_name || 'Khata User',
    email: '',
    countries: [],
    home_country: 'BD',
    work_country: 'SA',
    short_amounts: true,
    timezone: '',
  };
  if (kv.profile) {
    try {
      profile = { ...profile, ...(JSON.parse(kv.profile) as Partial<UserProfile>) };
    } catch {
      // keep defaults
    }
  }

  let recurring: RecurringRule[] = [];
  if (kv.off_recurring) {
    try {
      const parsed = JSON.parse(kv.off_recurring);
      if (Array.isArray(parsed)) recurring = parsed;
    } catch {
      recurring = [];
    }
  }

  const recurringSeq = parseInt(kv.off_recurring_seq || '0', 10) || recurring.length;

  const wallets: WalletData[] = [];
  const accounts: AccountData[] = [];
  const categories: CategoryData[] = [];
  const contacts: ContactData[] = [];
  const transactions: TransactionData[] = [];
  const transfers: TransferData[] = [];
  const dpsPlans: DpsPlanData[] = [];
  const dpsInstallments: DpsInstallmentData[] = [];
  const loans: LoanData[] = [];
  const savingsGoals: SavingsGoalData[] = [];

  for (const r of backup.records) {
    switch (r.entity) {
      case 'wallet':
        wallets.push(r.data);
        break;
      case 'account':
        accounts.push(r.data);
        break;
      case 'category':
        categories.push(r.data);
        break;
      case 'contact':
        contacts.push(r.data);
        break;
      case 'transaction':
        transactions.push(r.data);
        break;
      case 'transfer':
        transfers.push(r.data);
        break;
      case 'dps_plan':
        dpsPlans.push(r.data);
        break;
      case 'dps_installment':
        dpsInstallments.push(r.data);
        break;
      case 'loan':
        loans.push(r.data);
        break;
      case 'savings_goal':
        savingsGoals.push(r.data);
        break;
    }
  }

  const knownKvKeys = new Set([
    'profile',
    'user_name',
    'offline_name',
    'off_recurring',
    'off_recurring_seq',
    'current_wallet',
  ]);
  const extraKv: Record<string, string> = {};
  for (const [k, v] of Object.entries(kv)) {
    if (!knownKvKeys.has(k)) extraKv[k] = v;
  }

  const currentWalletUuid =
    kv.current_wallet && wallets.some((w) => w.uuid === kv.current_wallet)
      ? kv.current_wallet
      : wallets[0]?.uuid || '';

  return {
    meta: {
      kind: backup.kind || 'khata-offline-backup',
      format: backup.format || 1,
      app_version: backup.app_version || '1.0.0',
      made_at: backup.made_at || new Date().toISOString(),
      name: backup.name || profile.name,
    },
    profile,
    recurring,
    recurringSeq,
    currentWalletUuid,
    wallets,
    accounts,
    categories,
    contacts,
    transactions,
    transfers,
    dpsPlans,
    dpsInstallments,
    loans,
    savingsGoals,
    photos: { ...(backup.photos || {}) },
    avatar: backup.avatar || '',
    extraKv,
  };
}

export function serializeBackup(state: ParsedKhataState): KhataBackup {
  const records: KhataRecord[] = [
    ...state.wallets.map((data) => ({ entity: 'wallet' as const, data })),
    ...state.accounts.map((data) => ({ entity: 'account' as const, data })),
    ...state.categories.map((data) => ({ entity: 'category' as const, data })),
    ...state.contacts.map((data) => ({ entity: 'contact' as const, data })),
    ...state.transactions.map((data) => ({ entity: 'transaction' as const, data })),
    ...state.transfers.map((data) => ({ entity: 'transfer' as const, data })),
    ...state.dpsPlans.map((data) => ({ entity: 'dps_plan' as const, data })),
    ...state.dpsInstallments.map((data) => ({ entity: 'dps_installment' as const, data })),
    ...state.loans.map((data) => ({ entity: 'loan' as const, data })),
    ...state.savingsGoals.map((data) => ({ entity: 'savings_goal' as const, data })),
  ];

  const syncedCountries = state.wallets.map((w) => {
    const existing = state.profile.countries.find((c) => c.wallet_uuid === w.uuid);
    const meta = MIGRANT_CURRENCIES.find((m) => m.code === w.currency_code);
    return (
      existing
        ? { ...existing, currency: w.currency_code, country: undefined, closed: w.closed, code: w.country_code, role: w.country_role }
        : {
            code: w.country_code,
            name: meta?.countryName || w.country_code,
            role: w.country_role,
            currency: w.currency_code,
            wallet_uuid: w.uuid,
            closed: w.closed,
          }
    );
  });

  const cleanCountries = syncedCountries.map((c) => ({
    code: c.code,
    name: c.name,
    role: c.role,
    currency: c.currency,
    wallet_uuid: c.wallet_uuid,
    closed: c.closed,
  }));

  const kv: Record<string, string> = {
    ...state.extraKv,
    profile: JSON.stringify({ ...state.profile, countries: cleanCountries }),
    user_name: state.profile.name,
    offline_name: state.profile.name,
    off_recurring: JSON.stringify(state.recurring),
    off_recurring_seq: String(state.recurringSeq),
    current_wallet: state.currentWalletUuid,
  };

  return {
    kind: 'khata-offline-backup',
    format: 1,
    app_version: state.meta.app_version || '1.0.0',
    made_at: new Date().toISOString(),
    name: state.profile.name,
    kv,
    records,
    photos: state.photos,
    ...(state.avatar ? { avatar: state.avatar } : {}),
  };
}

export interface WalletSummary {
  wallet: WalletData;
  openingBalance: number;
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  transferFees: number;
  balance: number;
  availableBalance: number;
  cashBalance: number;
  accountBalances: Record<string, number>;
  dpsSaved: number;
  savingsSaved: number;
  loansLentOutstanding: number;
  loansBorrowedOutstanding: number;
}

export function computeWalletSummary(state: ParsedKhataState, walletUuid: string): WalletSummary {
  const wallet = state.wallets.find((w) => w.uuid === walletUuid) || {
    uuid: walletUuid,
    currency_code: 'BDT',
    opening_balance: '0.00',
    country_code: 'BD',
    country_role: 'home',
    closed: false,
  };

  const openingBalance = toNum(wallet.opening_balance);
  let income = 0;
  let expense = 0;
  let transferIn = 0;
  let transferOut = 0;
  let transferFees = 0;
  let cashBalance = openingBalance;

  const accountBalances: Record<string, number> = {};
  for (const acc of state.accounts) {
    if (acc.wallet_uuid === walletUuid) {
      accountBalances[acc.uuid] = toNum(acc.opening_balance);
    }
  }

  for (const tx of state.transactions) {
    if (tx.wallet_uuid !== walletUuid) continue;
    const amt = toNum(tx.amount);
    if (tx.type === 'income') {
      income += amt;
      if (tx.account_uuid && tx.account_uuid in accountBalances) {
        accountBalances[tx.account_uuid] += amt;
      } else {
        cashBalance += amt;
      }
    } else {
      expense += amt;
      if (tx.account_uuid && tx.account_uuid in accountBalances) {
        accountBalances[tx.account_uuid] -= amt;
      } else {
        cashBalance -= amt;
      }
    }
  }

  for (const tr of state.transfers) {
    const fromAmt = toNum(tr.from_amount);
    const toAmt = toNum(tr.to_amount);
    const fee = toNum(tr.fee);

    if (tr.from_wallet_uuid === walletUuid) {
      transferOut += fromAmt;
      transferFees += fee;
      if (tr.from_account_uuid && tr.from_account_uuid in accountBalances) {
        accountBalances[tr.from_account_uuid] -= fromAmt + fee;
      } else {
        cashBalance -= fromAmt + fee;
      }
    }
    if (tr.to_wallet_uuid === walletUuid) {
      transferIn += toAmt;
      if (tr.to_account_uuid && tr.to_account_uuid in accountBalances) {
        accountBalances[tr.to_account_uuid] += toAmt;
      } else {
        cashBalance += toAmt;
      }
    }
  }

  const totalAccounts = Object.values(accountBalances).reduce((s, v) => s + v, 0);
  const balance = cashBalance + totalAccounts;

  const planIds = new Set(
    state.dpsPlans.filter((p) => p.wallet_uuid === walletUuid && !p.closed).map((p) => p.uuid)
  );
  const dpsSaved = state.dpsInstallments
    .filter((i) => planIds.has(i.plan_uuid))
    .reduce((s, i) => s + toNum(i.amount), 0);

  const savingsSaved = state.savingsGoals
    .filter((g) => g.wallet_uuid === walletUuid)
    .reduce((s, g) => s + toNum(g.saved_amount), 0);

  const loansLentOutstanding = state.loans
    .filter((l) => l.wallet_uuid === walletUuid && l.direction === 'lent' && !l.closed)
    .reduce((s, l) => s + Math.max(0, toNum(l.amount) - toNum(l.repaid)), 0);

  const loansBorrowedOutstanding = state.loans
    .filter((l) => l.wallet_uuid === walletUuid && l.direction === 'borrowed' && !l.closed)
    .reduce((s, l) => s + Math.max(0, toNum(l.amount) - toNum(l.repaid)), 0);

  const availableBalance = balance - dpsSaved - savingsSaved;

  return {
    wallet,
    openingBalance,
    income,
    expense,
    transferIn,
    transferOut,
    transferFees,
    balance,
    availableBalance,
    cashBalance,
    accountBalances,
    dpsSaved,
    savingsSaved,
    loansLentOutstanding,
    loansBorrowedOutstanding,
  };
}

export interface MonthlyReport {
  monthKey: string; // YYYY-MM
  label: string;
  income: number;
  prevIncome: number;
  incomeDeltaPct: number | null;
  expense: number;
  prevExpense: number;
  expenseDeltaPct: number | null;
  net: number;
  savingsRate: number;
  incomeCount: number;
  expenseCount: number;
  txCount: number;
  avgExpense: number;
  avgDailySpend: number;
  daysInMonth: number;
  daysElapsed: number;
  noSpendDays: number;
  projectedSpend: number;
  largestExpense: TransactionData | null;
  topCategory: { name: string; amount: number; pct: number } | null;
  expenseByCategory: { name: string; amount: number; pct: number }[];
  incomeByCategory: { name: string; amount: number; pct: number }[];
  transfersIn: number;
  transfersOut: number;
}

export function getAvailableMonths(state: ParsedKhataState, walletUuid: string): string[] {
  const months = new Set<string>();
  for (const tx of state.transactions) {
    if (tx.wallet_uuid === walletUuid && tx.date?.length >= 7) {
      months.add(tx.date.slice(0, 7));
    }
  }
  for (const tr of state.transfers) {
    if (
      (tr.from_wallet_uuid === walletUuid || tr.to_wallet_uuid === walletUuid) &&
      tr.date?.length >= 7
    ) {
      months.add(tr.date.slice(0, 7));
    }
  }
  if (months.size === 0) {
    const now = new Date();
    months.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  }
  return Array.from(months).sort();
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function prevMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function computeMonthlyReport(
  state: ParsedKhataState,
  walletUuid: string,
  monthKey: string
): MonthlyReport {
  const [year, month] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevKey = prevMonthKey(monthKey);

  const curTxs = state.transactions.filter(
    (t) => t.wallet_uuid === walletUuid && t.date?.startsWith(monthKey)
  );
  const prevTxs = state.transactions.filter(
    (t) => t.wallet_uuid === walletUuid && t.date?.startsWith(prevKey)
  );

  let income = 0;
  let expense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let largestExpense: TransactionData | null = null;
  const spendDays = new Set<string>();
  const expCat: Record<string, number> = {};
  const incCat: Record<string, number> = {};
  let maxDay = 1;

  for (const t of curTxs) {
    const amt = toNum(t.amount);
    const dayNum = parseInt(t.date.slice(8, 10), 10) || 1;
    if (dayNum > maxDay) maxDay = dayNum;
    if (t.type === 'income') {
      income += amt;
      incomeCount++;
      incCat[t.category] = (incCat[t.category] || 0) + amt;
    } else {
      expense += amt;
      expenseCount++;
      spendDays.add(t.date);
      expCat[t.category] = (expCat[t.category] || 0) + amt;
      if (!largestExpense || amt > toNum(largestExpense.amount)) {
        largestExpense = t;
      }
    }
  }

  const prevIncome = prevTxs
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + toNum(t.amount), 0);
  const prevExpense = prevTxs
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + toNum(t.amount), 0);

  const transfersIn = state.transfers
    .filter((tr) => tr.to_wallet_uuid === walletUuid && tr.date?.startsWith(monthKey))
    .reduce((s, tr) => s + toNum(tr.to_amount), 0);
  const transfersOut = state.transfers
    .filter((tr) => tr.from_wallet_uuid === walletUuid && tr.date?.startsWith(monthKey))
    .reduce((s, tr) => s + toNum(tr.from_amount), 0);

  const net = income - expense;
  const savingsRate = income > 0 ? Math.max(-100, ((income - expense) / income) * 100) : 0;
  const today = new Date();
  const isCurrentMonth =
    today.getFullYear() === year && today.getMonth() + 1 === month;
  const daysElapsed = isCurrentMonth ? Math.max(1, today.getDate()) : Math.max(1, Math.min(daysInMonth, maxDay > 25 ? daysInMonth : Math.max(daysInMonth, maxDay)));
  const avgDailySpend = expense / daysElapsed;
  const projectedSpend = isCurrentMonth ? avgDailySpend * daysInMonth : expense;
  const noSpendDays = Math.max(0, daysInMonth - spendDays.size);

  const expenseByCategory = Object.entries(expCat)
    .map(([name, amount]) => ({ name, amount, pct: expense > 0 ? (amount / expense) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);

  const incomeByCategory = Object.entries(incCat)
    .map(([name, amount]) => ({ name, amount, pct: income > 0 ? (amount / income) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);

  return {
    monthKey,
    label: monthLabel(monthKey),
    income,
    prevIncome,
    incomeDeltaPct: prevIncome > 0 ? ((income - prevIncome) / prevIncome) * 100 : null,
    expense,
    prevExpense,
    expenseDeltaPct: prevExpense > 0 ? ((expense - prevExpense) / prevExpense) * 100 : null,
    net,
    savingsRate,
    incomeCount,
    expenseCount,
    txCount: curTxs.length,
    avgExpense: expenseCount > 0 ? expense / expenseCount : 0,
    avgDailySpend,
    daysInMonth,
    daysElapsed,
    noSpendDays,
    projectedSpend,
    largestExpense,
    topCategory: expenseByCategory[0] || null,
    expenseByCategory,
    incomeByCategory,
    transfersIn,
    transfersOut,
  };
}

export interface MonthlyTrendPoint {
  monthKey: string;
  shortLabel: string;
  income: number;
  expense: number;
  net: number;
}

export function computeMonthlyTrend(
  state: ParsedKhataState,
  walletUuid: string,
  limit = 6
): MonthlyTrendPoint[] {
  const months = getAvailableMonths(state, walletUuid).slice(-limit);
  return months.map((monthKey) => {
    const txs = state.transactions.filter(
      (t) => t.wallet_uuid === walletUuid && t.date?.startsWith(monthKey)
    );
    let income = 0;
    let expense = 0;
    for (const t of txs) {
      if (t.type === 'income') income += toNum(t.amount);
      else expense += toNum(t.amount);
    }
    const [y, m] = monthKey.split('-').map(Number);
    const shortLabel = new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
    });
    return { monthKey, shortLabel, income, expense, net: income - expense };
  });
}

export function extractSmsDate(note: string): string | null {
  const iso = note.match(/(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const dmy = note.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

export function extractSmsSarAmount(note: string): number | null {
  const m1 = note.match(/SAR\s*([\d,]+\.\d{2})/i);
  if (m1) return toNum(m1[1]);
  const m2 = note.match(/([\d,]+\.\d{2})\s*SAR/i);
  if (m2) return toNum(m2[1]);
  return null;
}

export function analyzeBackupAudit(state: ParsedKhataState): AuditIssue[] {
  const issues: AuditIssue[] = [];

  // 1. Cross-currency transfers stored with rate = 1
  const badRateTransfers = state.transfers.filter(
    (tr) => tr.from_wallet_uuid !== tr.to_wallet_uuid && Math.abs(toNum(tr.rate) - 1) < 0.0001
  );
  if (badRateTransfers.length > 0) {
    const details = badRateTransfers
      .map((tr) => {
        const implied = toNum(tr.from_amount) > 0 ? (toNum(tr.to_amount) / toNum(tr.from_amount)).toFixed(4) : '0';
        return `${tr.date} (${tr.from_amount} → ${tr.to_amount}, implied ${implied})`;
      })
      .join('; ');
    issues.push({
      id: 'fx-rate-one',
      severity: 'warning',
      category: 'FX Rate',
      title: `${badRateTransfers.length} cross-currency transfers saved with rate = 1`,
      description: `Stored exchange rate is 1.0 instead of the actual FX rate: ${details}.`,
      affectedCount: badRateTransfers.length,
      fixLabel: 'Fix FX rates',
      fixType: 'fix_fx_rates',
    });
  } else {
    issues.push({
      id: 'fx-rate-ok',
      severity: 'ok',
      category: 'FX Rate',
      title: 'All cross-currency transfer rates match implied FX ratios',
      description: 'Every cross-wallet transfer records a valid exchange rate.',
      affectedCount: 0,
    });
  }

  // 2. Inactive accounts holding balance
  const inactiveWithBalance: { acc: AccountData; bal: number; cur: string }[] = [];
  const inactiveLinked: string[] = [];
  for (const acc of state.accounts) {
    if (acc.is_active) continue;
    const summary = computeWalletSummary(state, acc.wallet_uuid);
    const bal = summary.accountBalances[acc.uuid] || 0;
    const txCount = state.transactions.filter((t) => t.account_uuid === acc.uuid).length;
    const trCount = state.transfers.filter(
      (t) => t.from_account_uuid === acc.uuid || t.to_account_uuid === acc.uuid
    ).length;
    if (Math.abs(bal) > 0.001) {
      inactiveWithBalance.push({ acc, bal, cur: summary.wallet.currency_code });
    }
    if (txCount > 0 || trCount > 0) {
      inactiveLinked.push(`${acc.bank_name} (${txCount + trCount})`);
    }
  }
  if (inactiveWithBalance.length > 0) {
    issues.push({
      id: 'inactive-balance',
      severity: 'warning',
      category: 'Accounts',
      title: `${inactiveWithBalance.map((i) => i.acc.bank_name).join(', ')} inactive with balance`,
      description: `Inactive account(s) still hold funds: ${inactiveWithBalance
        .map((i) => `${i.acc.bank_name} (${fmtExact(i.bal, i.cur)})`)
        .join(', ')}. ${inactiveLinked.length ? `Linked inactive accounts: ${inactiveLinked.join(', ')}.` : ''}`,
      affectedCount: inactiveWithBalance.length,
      fixLabel: 'Activate account(s)',
      fixType: 'activate_ucb',
    });
  } else {
    issues.push({
      id: 'inactive-balance-ok',
      severity: 'ok',
      category: 'Accounts',
      title: 'No inactive accounts hold non-zero balances',
      description: 'Every account with funds is currently active.',
      affectedCount: 0,
    });
  }

  // 3. Salary categorized as Other
  const salaryTxs = state.transactions.filter(
    (t) =>
      t.type === 'income' &&
      t.category === 'Other' &&
      (/راتب|salary/i.test(t.note || ''))
  );
  const salaryRec = state.recurring.filter(
    (r) => r.type === 'income' && r.category === 'Other' && /راتب|salary/i.test(r.note || '')
  );
  if (salaryTxs.length + salaryRec.length > 0) {
    issues.push({
      id: 'salary-category',
      severity: 'warning',
      category: 'Categories',
      title: `Salary entry and reminder categorized as "Other"`,
      description: `${salaryTxs.length} salary transaction(s) and ${salaryRec.length} recurring reminder(s) mention "راتب" (salary) in the bank SMS note but are filed under "Other".`,
      affectedCount: salaryTxs.length + salaryRec.length,
      fixLabel: 'Recategorize as Salary',
      fixType: 'recategorize_salary',
    });
  }

  // 4. Date mismatches between tx.date and SMS note
  const dateMismatches = state.transactions.filter((t) => {
    const smsDate = extractSmsDate(t.note || '');
    return smsDate && smsDate !== t.date;
  });
  if (dateMismatches.length > 0) {
    const summary = dateMismatches
      .slice(0, 4)
      .map((t) => `${t.category} ${t.amount}: saved ${t.date}, SMS ${extractSmsDate(t.note)}`)
      .join('; ');
    issues.push({
      id: 'sms-date-mismatch',
      severity: 'info',
      category: 'Dates',
      title: `${dateMismatches.length} transaction date(s) differ from SMS note`,
      description: `Entry date does not match embedded bank SMS date: ${summary}.`,
      affectedCount: dateMismatches.length,
      fixLabel: 'Sync dates from SMS',
      fixType: 'sync_sms_dates',
    });
  }

  // 5. Amount mismatches vs SMS note
  const amountMismatches: string[] = [];
  for (const t of state.transactions) {
    const smsAmt = extractSmsSarAmount(t.note || '');
    if (smsAmt !== null && Math.abs(smsAmt - toNum(t.amount)) >= 0.01 && Math.abs(smsAmt - toNum(t.amount)) < 10) {
      amountMismatches.push(`${t.date} ${t.category}: saved ${t.amount} vs SMS ${smsAmt.toFixed(2)}`);
    }
  }
  for (const tr of state.transfers) {
    const smsAmt = extractSmsSarAmount(tr.note || '');
    if (smsAmt !== null && Math.abs(smsAmt - toNum(tr.from_amount)) >= 0.01 && Math.abs(smsAmt - toNum(tr.from_amount)) < 10) {
      amountMismatches.push(`${tr.date} Transfer: saved ${tr.from_amount} vs SMS ${smsAmt.toFixed(2)}`);
    }
  }
  if (amountMismatches.length > 0) {
    issues.push({
      id: 'sms-amount-mismatch',
      severity: 'info',
      category: 'Amounts',
      title: `${amountMismatches.length} small rounding difference(s) vs SMS note`,
      description: amountMismatches.join('; '),
      affectedCount: amountMismatches.length,
    });
  }

  // 6. Missing created_at timestamps
  const missingCreatedAt = state.transactions.filter((t) => !t.created_at).length;
  if (missingCreatedAt > 0) {
    issues.push({
      id: 'missing-created-at',
      severity: 'info',
      category: 'Metadata',
      title: `${missingCreatedAt} of ${state.transactions.length} transactions lack created_at`,
      description: 'Legacy entries imported before timestamps were recorded use empty created_at strings.',
      affectedCount: missingCreatedAt,
    });
  }

  // 7. Receipt integrity
  const receiptTxs = state.transactions.filter((t) => t.has_receipt);
  const missingPhotos = receiptTxs.filter((t) => !state.photos[t.uuid]);
  if (missingPhotos.length > 0) {
    issues.push({
      id: 'missing-receipts',
      severity: 'warning',
      category: 'Receipts',
      title: `${missingPhotos.length} receipt photo(s) missing from backup`,
      description: 'Transactions marked with has_receipt=true are missing base64 image data.',
      affectedCount: missingPhotos.length,
    });
  } else if (receiptTxs.length > 0) {
    const first = receiptTxs[0];
    issues.push({
      id: 'receipts-ok',
      severity: 'ok',
      category: 'Receipts',
      title: `All ${receiptTxs.length} receipt photo(s) intact`,
      description: `Embedded photo verified for "${first.note || first.category}" (${first.date}, ${first.amount}).`,
      affectedCount: receiptTxs.length,
      fixLabel: 'View receipt',
      fixType: 'view_receipt',
      targetUuid: first.uuid,
    });
  }

  // 8. Duplicate transaction detector
  const seenKey = new Map<string, number>();
  for (const t of state.transactions) {
    const k = `${t.wallet_uuid}|${t.date}|${t.type}|${toNum(t.amount).toFixed(2)}|${t.category}`;
    seenKey.set(k, (seenKey.get(k) || 0) + 1);
  }
  const dupGroups = Array.from(seenKey.entries()).filter(([, count]) => count > 1);
  if (dupGroups.length > 0) {
    const totalDupRows = dupGroups.reduce((s, [, c]) => s + (c - 1), 0);
    const sample = dupGroups
      .slice(0, 3)
      .map(([k, c]) => {
        const [, dt, tp, amt, cat] = k.split('|');
        return `${dt} ${cat} ${tp} ${amt} (×${c})`;
      })
      .join('; ');
    issues.push({
      id: 'possible-duplicates',
      severity: 'info',
      category: 'Duplicates',
      title: `${totalDupRows} possible duplicate transaction(s) detected`,
      description: `Entries share exact same date, wallet, type, category, and amount: ${sample}. Review in Transactions if unintended.`,
      affectedCount: totalDupRows,
    });
  } else {
    issues.push({
      id: 'duplicates-ok',
      severity: 'ok',
      category: 'Duplicates',
      title: 'No duplicate transactions detected',
      description: 'Every transaction is unique by date, wallet, type, category, and amount.',
      affectedCount: 0,
    });
  }

  // 9. DPS separation note
  if (state.dpsInstallments.length > 0) {
    const totalDps = state.dpsInstallments.reduce((s, i) => s + toNum(i.amount), 0);
    issues.push({
      id: 'dps-separate',
      severity: 'info',
      category: 'DPS',
      title: `${state.dpsInstallments.length} DPS installments (${totalDps.toLocaleString('en-US', { minimumFractionDigits: 2 })}) tracked separately`,
      description: 'DPS installments are stored in their own table and are not deducted from cash wallet balance.',
      affectedCount: state.dpsInstallments.length,
    });
  }

  return issues;
}

export function downloadJsonFile(backup: KhataBackup, fileName?: string): void {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const name = fileName || `Khata-backup-${stamp}.json`;
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTransactionsCsv(state: ParsedKhataState, onlyWalletUuid?: string): void {
  const walletMap = Object.fromEntries(state.wallets.map((w) => [w.uuid, w.currency_code]));
  const accMap = Object.fromEntries(state.accounts.map((a) => [a.uuid, a.bank_name]));
  const header = ['Date', 'Type', 'Wallet', 'Account', 'Category', 'Amount', 'Note', 'Receipt'];
  const rows = state.transactions
    .filter((t) => !onlyWalletUuid || t.wallet_uuid === onlyWalletUuid)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((t) => [
      t.date,
      t.type,
      walletMap[t.wallet_uuid] || '',
      t.account_uuid ? accMap[t.account_uuid] || 'Bank' : 'Cash on hand',
      t.category,
      t.amount,
      `"${(t.note || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`,
      t.has_receipt ? 'Yes' : 'No',
    ]);
  const suffix = onlyWalletUuid ? `-${walletMap[onlyWalletUuid] || 'wallet'}` : '-all';
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Khata-transactions${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTransfersCsv(state: ParsedKhataState, onlyWalletUuid?: string): void {
  const walletMap = Object.fromEntries(state.wallets.map((w) => [w.uuid, w.currency_code]));
  const accMap = Object.fromEntries(state.accounts.map((a) => [a.uuid, a.bank_name]));
  const header = ['Date', 'From Wallet', 'From Account', 'From Amount', 'To Wallet', 'To Account', 'To Amount', 'Fee', 'FX Rate', 'Method', 'Reference', 'Note'];
  const rows = state.transfers
    .filter((tr) => !onlyWalletUuid || tr.from_wallet_uuid === onlyWalletUuid || tr.to_wallet_uuid === onlyWalletUuid)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tr) => [
      tr.date,
      walletMap[tr.from_wallet_uuid] || '',
      tr.from_account_uuid ? accMap[tr.from_account_uuid] || 'Bank' : 'Cash on hand',
      tr.from_amount,
      walletMap[tr.to_wallet_uuid] || '',
      tr.to_account_uuid ? accMap[tr.to_account_uuid] || 'Bank' : 'Cash on hand',
      tr.to_amount,
      tr.fee,
      tr.rate,
      tr.method || '',
      tr.reference || '',
      `"${(tr.note || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`,
    ]);
  const suffix = onlyWalletUuid ? `-${walletMap[onlyWalletUuid] || 'wallet'}` : '-all';
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Khata-transfers${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function fmtBytes(bytes?: number | string): string {
  const n = typeof bytes === 'string' ? parseInt(bytes, 10) : bytes || 0;
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function advanceRecurringDate(dateStr: string, frequency: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  if (frequency === 'daily') d.setDate(d.getDate() + 1);
  else if (frequency === 'weekly') d.setDate(d.getDate() + 7);
  else if (frequency === 'yearly') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function processDueRecurring(
  state: ParsedKhataState,
  todayStr = new Date().toISOString().slice(0, 10)
): {
  nextState: ParsedKhataState;
  autoPostedCount: number;
  dueReminders: RecurringRule[];
} {
  let autoPostedCount = 0;
  const newTransactions: TransactionData[] = [];
  const dueReminders: RecurringRule[] = [];

  const nextRecurring = state.recurring.map((rule) => {
    if (!rule.is_active) return rule;
    if (rule.end_date && rule.next_date > rule.end_date) {
      return { ...rule, is_active: false };
    }
    if (rule.next_date > todayStr) return rule;

    if (rule.mode === 'remind') {
      dueReminders.push(rule);
      return rule;
    }

    // mode === 'auto': catch up up to 12 occurrences safely
    let curDate = rule.next_date;
    let guard = 0;
    while (curDate <= todayStr && (!rule.end_date || curDate <= rule.end_date) && guard < 12) {
      newTransactions.push({
        uuid: makeUuid(),
        wallet_uuid: rule.wallet_uuid,
        account_uuid: rule.account_uuid,
        type: rule.type,
        amount: toNum(rule.amount).toFixed(2),
        category: rule.category,
        note: rule.note || `Auto-posted recurring (${rule.frequency})`,
        date: curDate,
        has_receipt: false,
        created_at: new Date().toISOString(),
      });
      autoPostedCount++;
      curDate = advanceRecurringDate(curDate, rule.frequency);
      guard++;
    }
    return {
      ...rule,
      next_date: curDate,
      is_active: rule.end_date ? curDate <= rule.end_date : true,
    };
  });

  if (autoPostedCount === 0) {
    return { nextState: state, autoPostedCount: 0, dueReminders };
  }

  return {
    nextState: {
      ...state,
      recurring: nextRecurring,
      transactions: [...newTransactions, ...state.transactions],
    },
    autoPostedCount,
    dueReminders,
  };
}

export interface ParsedSmsResult {
  mode: 'income' | 'expense' | 'transfer';
  amount?: string;
  currencyCode?: string;
  toAmount?: string;
  toCurrencyCode?: string;
  date?: string;
  category?: string;
  method?: string;
  reference?: string;
}

export function parseBankSms(text: string, wallets: WalletData[]): ParsedSmsResult | null {
  const clean = text.trim();
  if (!clean) return null;

  const codes = Array.from(
    new Set([...wallets.map((w) => w.currency_code), ...MIGRANT_CURRENCIES.map((c) => c.code)])
  );
  const codePattern = codes.join('|');

  // Also handle Arabic Riyal labels (ريال / ر.س) as SAR
  const normalized = clean.replace(/ريال\s*سعودي|ر\.?\s*س\.?|ريال/g, ' SAR ');

  // Collect all currency+amount pairs
  const pairs: { currency: string; amount: number; index: number }[] = [];
  const reAfter = new RegExp(`([\\d,]+(?:\\.\\d{1,2})?)\\s*(${codePattern})\\b`, 'gi');
  const reBefore = new RegExp(`\\b(${codePattern})\\s*([\\d,]+(?:\\.\\d{1,2})?)`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = reBefore.exec(normalized)) !== null) {
    const val = toNum(m[2]);
    if (val > 0) pairs.push({ currency: m[1].toUpperCase(), amount: val, index: m.index });
  }
  while ((m = reAfter.exec(normalized)) !== null) {
    const val = toNum(m[1]);
    if (val > 0 && !pairs.some((p) => Math.abs(p.index - m!.index) < 4)) {
      pairs.push({ currency: m[2].toUpperCase(), amount: val, index: m.index });
    }
  }
  pairs.sort((a, b) => a.index - b.index);

  const date = extractSmsDate(clean) || undefined;

  const refMatch = clean.match(/(?:ref(?:erence)?[:#\s]*)([A-Za-z0-9]{6,})/i);
  const reference = refMatch?.[1];

  const isIntlTransfer =
    /international transfer|remittance|thunes|western union|stcpay|urpay|mobily pay|تحويل دولي/i.test(
      clean
    );

  if (isIntlTransfer && pairs.length >= 2) {
    const uniqueCurs = Array.from(new Set(pairs.map((p) => p.currency)));
    if (uniqueCurs.length >= 2) {
      const bdtPair = pairs.find((p) => p.currency === 'BDT');
      const otherPair = pairs.find((p) => p.currency !== 'BDT');
      const from = otherPair || pairs[0];
      const to = bdtPair || pairs[1];
      return {
        mode: 'transfer',
        amount: from.amount.toFixed(2),
        currencyCode: from.currency,
        toAmount: to.amount.toFixed(2),
        toCurrencyCode: to.currency,
        date,
        method: /thunes/i.test(clean) ? 'THUNES' : 'Bank transfer',
        reference,
      };
    }
  }

  const primary = pairs[0];
  const isIncome =
    /راتب|حوالة واردة|salary|credit(?:ed)?|deposit|received|bonus|refund|cashback|freelance/i.test(
      clean
    );
  const mode: 'income' | 'expense' = isIncome ? 'income' : 'expense';

  let category = mode === 'income' ? 'Other' : 'Shopping';
  if (/راتب|salary/i.test(clean)) category = 'Salary';
  else if (/nesto|keemart|lulu|panda|othaim|danube|supermarket|grocery|market/i.test(clean))
    category = 'Groceries';
  else if (/restaurant|food|albaik|kfc|mcdonald|shawarma|cafe|coffee|tea|bakery/i.test(clean))
    category = 'Food';
  else if (/uber|careem|petrol|fuel|taxi|bus|metro|transport/i.test(clean)) category = 'Transport';
  else if (/stc|mobily|zain|mobile|internet|bill|electric|water|tamara|tabby/i.test(clean))
    category = 'Bills';
  else if (/pharmacy|hospital|clinic|doctor|medical|health/i.test(clean)) category = 'Health';

  return {
    mode,
    amount: primary ? primary.amount.toFixed(2) : undefined,
    currencyCode: primary?.currency,
    date,
    category,
    reference,
  };
}

export function applyAllSafeAuditFixes(state: ParsedKhataState): {
  nextState: ParsedKhataState;
  fixedCount: number;
} {
  let fixedCount = 0;

  const balanceMap: Record<string, number> = {};
  for (const a of state.accounts) balanceMap[a.uuid] = toNum(a.opening_balance);
  for (const t of state.transactions) {
    if (t.account_uuid && t.account_uuid in balanceMap) {
      balanceMap[t.account_uuid] += t.type === 'income' ? toNum(t.amount) : -toNum(t.amount);
    }
  }
  for (const tr of state.transfers) {
    if (tr.from_account_uuid && tr.from_account_uuid in balanceMap) {
      balanceMap[tr.from_account_uuid] -= toNum(tr.from_amount) + toNum(tr.fee);
    }
    if (tr.to_account_uuid && tr.to_account_uuid in balanceMap) {
      balanceMap[tr.to_account_uuid] += toNum(tr.to_amount);
    }
  }

  const transfers = state.transfers.map((tr) => {
    if (tr.from_wallet_uuid !== tr.to_wallet_uuid && Math.abs(toNum(tr.rate) - 1) < 0.0001) {
      const from = toNum(tr.from_amount);
      const to = toNum(tr.to_amount);
      if (from > 0 && to > 0) {
        fixedCount++;
        return { ...tr, rate: (to / from).toFixed(8) };
      }
    }
    return tr;
  });

  const accounts = state.accounts.map((a) => {
    if (!a.is_active && Math.abs(balanceMap[a.uuid] || 0) > 0.001) {
      fixedCount++;
      return { ...a, is_active: true };
    }
    return a;
  });

  const transactions = state.transactions.map((t) => {
    let next = t;
    if (t.type === 'income' && t.category === 'Other' && /راتب|salary/i.test(t.note || '')) {
      next = { ...next, category: 'Salary' };
      fixedCount++;
    }
    const smsDate = extractSmsDate(t.note || '');
    if (smsDate && smsDate !== t.date) {
      next = { ...next, date: smsDate };
      fixedCount++;
    }
    return next;
  });

  const recurring = state.recurring.map((r) => {
    if (r.type === 'income' && r.category === 'Other' && /راتب|salary/i.test(r.note || '')) {
      fixedCount++;
      return { ...r, category: 'Salary' };
    }
    return r;
  });

  return {
    nextState: {
      ...state,
      transfers,
      accounts,
      transactions,
      recurring,
    },
    fixedCount,
  };
}
