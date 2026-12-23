export type TransactionType = 'income' | 'expense';

export interface ProfileCountry {
  code: string;
  name: string;
  role: 'home' | 'migrant' | string;
  currency: string;
  wallet_uuid: string;
  closed: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
  countries: ProfileCountry[];
  home_country: string;
  work_country: string;
  google?: {
    enabled: boolean;
    linked: boolean;
    email: string;
    name: string;
    picture?: string;
  };
  short_amounts: boolean;
  timezone: string;
}

export interface RecurringRule {
  id: number;
  wallet_uuid: string;
  type: TransactionType;
  amount: string;
  category: string;
  note: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly' | string;
  mode: 'remind' | 'auto' | string;
  end_date: string | null;
  account_uuid: string | null;
  start_date: string;
  next_date: string;
  is_active: boolean;
}

export interface WalletData {
  uuid: string;
  currency_code: string;
  opening_balance: string;
  country_code: string;
  country_role: string;
  closed: boolean;
}

export interface AccountData {
  uuid: string;
  wallet_uuid: string;
  name: string;
  bank_name: string;
  account_no: string;
  opening_balance: string;
  is_active: boolean;
}

export interface CategoryData {
  uuid: string;
  type: TransactionType;
  name: string;
  icon: string;
}

export interface ContactData {
  uuid: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  has_photo: boolean;
}

export interface TransactionData {
  uuid: string;
  wallet_uuid: string;
  account_uuid: string | null;
  type: TransactionType;
  amount: string;
  category: string;
  note: string;
  date: string;
  has_receipt: boolean;
  created_at: string;
}

export interface TransferData {
  uuid: string;
  from_wallet_uuid: string;
  to_wallet_uuid: string;
  from_account_uuid: string | null;
  to_account_uuid: string | null;
  from_amount: string;
  to_amount: string;
  fee: string;
  rate: string;
  method: string;
  reference: string;
  date: string;
  note: string;
}

export interface DpsPlanData {
  uuid: string;
  wallet_uuid: string;
  name: string;
  monthly_amount: string;
  months: number;
  rate: string;
  start_date: string;
  received_on: string | null;
  received_amount: string | null;
  payout_interest: string | null;
  payout_deduction: string | null;
  closed: boolean;
}

export interface DpsInstallmentData {
  uuid: string;
  plan_uuid: string;
  amount: string;
  date: string;
  note: string;
}

export interface LoanData {
  uuid: string;
  wallet_uuid: string;
  contact_uuid: string | null;
  direction: 'lent' | 'borrowed';
  amount: string;
  repaid: string;
  date: string;
  due_date: string | null;
  note: string;
  closed: boolean;
}

export interface SavingsGoalData {
  uuid: string;
  wallet_uuid: string;
  name: string;
  target_amount: string;
  saved_amount: string;
  target_date: string | null;
  note: string;
}

export type KhataRecord =
  | { entity: 'wallet'; data: WalletData }
  | { entity: 'account'; data: AccountData }
  | { entity: 'category'; data: CategoryData }
  | { entity: 'contact'; data: ContactData }
  | { entity: 'transaction'; data: TransactionData }
  | { entity: 'transfer'; data: TransferData }
  | { entity: 'dps_plan'; data: DpsPlanData }
  | { entity: 'dps_installment'; data: DpsInstallmentData }
  | { entity: 'loan'; data: LoanData }
  | { entity: 'savings_goal'; data: SavingsGoalData };

export interface PhotoEntry {
  ext: string;
  data: string; // raw base64 without data: prefix
}

export interface KhataBackup {
  kind: 'khata-offline-backup' | string;
  format: number;
  app_version: string;
  made_at: string;
  name: string;
  kv: Record<string, string>;
  records: KhataRecord[];
  photos: Record<string, PhotoEntry>;
  avatar?: string;
}

export interface ParsedKhataState {
  meta: {
    kind: string;
    format: number;
    app_version: string;
    made_at: string;
    name: string;
  };
  profile: UserProfile;
  recurring: RecurringRule[];
  recurringSeq: number;
  currentWalletUuid: string;
  wallets: WalletData[];
  accounts: AccountData[];
  categories: CategoryData[];
  contacts: ContactData[];
  transactions: TransactionData[];
  transfers: TransferData[];
  dpsPlans: DpsPlanData[];
  dpsInstallments: DpsInstallmentData[];
  loans: LoanData[];
  savingsGoals: SavingsGoalData[];
  photos: Record<string, PhotoEntry>;
  avatar: string;
  extraKv: Record<string, string>;
}

export type AuditSeverity = 'warning' | 'info' | 'ok';

export interface AuditIssue {
  id: string;
  severity: AuditSeverity;
  category: string;
  title: string;
  description: string;
  affectedCount: number;
  fixLabel?: string;
  fixType?: 'fix_fx_rates' | 'recategorize_salary' | 'activate_ucb' | 'view_receipt' | 'sync_sms_dates';
  targetUuid?: string;
}

export type AppView =
  | 'home'
  | 'transactions'
  | 'add'
  | 'accounts'
  | 'savings'
  | 'reports'
  | 'audit'
  | 'backups'
  | 'more';

export interface DriveBackupFile {
  id: string;
  name: string;
  size?: string;
  modifiedTime?: string;
  createdTime?: string;
  description?: string;
}
