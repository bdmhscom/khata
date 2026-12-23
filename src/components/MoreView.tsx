import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  CloudUpload,
  Globe2,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Tag,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import {
  AppView,
  CategoryData,
  ParsedKhataState,
  RecurringRule,
  TransactionType,
  UserProfile,
} from '../types/khata';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  fmtExact,
  makeUuid,
  photoDataUri,
  toNum,
} from '../lib/khataEngine';
import { AutomationPrefs } from '../lib/automation';
import { CategoryIcon } from './CategoryIcon';
import { ConfirmModal } from './ConfirmModal';
import {
  FormActions,
  FormField,
  formInputCls,
  FormModal,
  FormSegmented,
  formSelectCls,
} from './FormPrimitives';

interface MoreViewProps {
  state: ParsedKhataState;
  automationPrefs: AutomationPrefs;
  onUpdateAutomationPrefs: (patch: Partial<AutomationPrefs>) => void;
  onRunAutomationNow: () => void;
  onPostReminderNow: (rule: RecurringRule) => void;
  onToggleRecurringMode: (id: number) => void;
  onSaveRecurring: (rule: Omit<RecurringRule, 'id'> & { id?: number }) => void;
  onDeleteRecurring: (id: number) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onOpenAddWallet: () => void;
  onToggleWalletClosed: (uuid: string) => void;
  onNavigate: (view: AppView) => void;
  onToggleShortAmounts: () => void;
  onToggleRecurring: (id: number) => void;
  onAddCategory: (cat: CategoryData) => void;
  onUpdateCategory: (cat: CategoryData) => void;
  onDeleteCategory: (uuid: string) => void;
  accountEmail?: string | null;
  accountName?: string | null;
  accountVerified?: boolean;
  cloudStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  onSyncNow?: () => void;
  onSignOut?: () => void;
  onSwitchToAccount?: () => void;
}

export const MoreView: React.FC<MoreViewProps> = ({
  state,
  automationPrefs,
  onUpdateAutomationPrefs,
  onRunAutomationNow,
  onPostReminderNow,
  onToggleRecurringMode,
  onSaveRecurring,
  onDeleteRecurring,
  onUpdateProfile,
  onOpenAddWallet,
  onToggleWalletClosed,
  onNavigate,
  onToggleShortAmounts,
  onToggleRecurring,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  accountEmail,
  accountName,
  accountVerified,
  cloudStatus = 'idle',
  onSyncNow,
  onSignOut,
  onSwitchToAccount,
}) => {
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<TransactionType>('expense');
  const [editingCat, setEditingCat] = useState<CategoryData | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    name: state.profile.name,
    email: state.profile.email || '',
    home_country: state.profile.home_country || 'BD',
    work_country: state.profile.work_country || 'SA',
  });

  const [ruleModal, setRuleModal] = useState<(Omit<RecurringRule, 'id'> & { id?: number }) | null>(null);
  const [deleteRuleId, setDeleteRuleId] = useState<number | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const avatarSrc = photoDataUri(state.avatar, 'jpg');
  const walletMap = Object.fromEntries(state.wallets.map((w) => [w.uuid, w.currency_code]));
  const curCode = walletMap[state.currentWalletUuid] || '';
  const walletRecurring = state.recurring.filter((r) => r.wallet_uuid === state.currentWalletUuid);
  const walletAccounts = state.accounts.filter((a) => a.wallet_uuid === state.currentWalletUuid);
  const closedWallets = state.wallets.filter((w) => w.closed);

  const handleAddOrUpdateCat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    if (editingCat) {
      onUpdateCategory({ ...editingCat, name: catName.trim(), type: catType });
      setEditingCat(null);
    } else {
      onAddCategory({
        uuid: makeUuid(),
        type: catType,
        name: catName.trim(),
        icon: 'tag',
      });
    }
    setCatName('');
  };

  const openNewRule = () => {
    setRuleModal({
      wallet_uuid: state.currentWalletUuid,
      account_uuid: null,
      type: 'expense',
      amount: '',
      category: 'Bills',
      note: '',
      frequency: 'monthly',
      mode: 'remind',
      start_date: todayStr,
      next_date: todayStr,
      end_date: null,
      is_active: true,
    });
  };

  const ruleCategoryChoices = (type: TransactionType) => {
    const base = type === 'income' ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;
    const custom = state.categories.filter((c) => c.type === type).map((c) => c.name);
    return Array.from(new Set([...base, ...custom]));
  };

  return (
    <div className="space-y-5">
      {/* Profile card */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#121424] p-5">
        <div className="flex items-center gap-4">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={state.profile.name}
              className="h-14 w-14 rounded-2xl border border-white/15 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-purple-500 text-xl font-extrabold text-white">
              {state.profile.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white">{state.profile.name}</h2>
              <button
                type="button"
                onClick={() => {
                  setProfileDraft({
                    name: state.profile.name,
                    email: state.profile.email || '',
                    home_country: state.profile.home_country || 'BD',
                    work_country: state.profile.work_country || 'SA',
                  });
                  setShowProfileModal(true);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Edit profile"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-400">{state.profile.email || 'Offline profile'}</p>
            <p className="mt-0.5 text-xs text-teal-300">
              Home: {state.profile.home_country} · Work: {state.profile.work_country}
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-4 py-2.5 text-xs">
          <span className="font-semibold text-slate-200">Short amounts (e.g. 161.35 K)</span>
          <input
            type="checkbox"
            checked={state.profile.short_amounts}
            onChange={onToggleShortAmounts}
            className="h-4 w-4 accent-teal-500"
          />
        </label>
      </section>

      {/* Account & Cloud Sync */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#121424] px-5 py-4">
        {accountEmail ? (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                {cloudStatus === 'syncing' ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : cloudStatus === 'error' ? (
                  <CloudOff className="h-5 w-5 text-rose-300" />
                ) : (
                  <Cloud className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-bold text-white">{accountName || accountEmail}</p>
                  {accountVerified && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/18 px-1.5 py-0.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Verified
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-slate-400">
                  {accountEmail} ·{' '}
                  {cloudStatus === 'syncing'
                    ? 'Syncing to cloud…'
                    : cloudStatus === 'error'
                    ? 'Sync error — tap Sync Now'
                    : cloudStatus === 'synced'
                    ? 'Cloud synced'
                    : 'Private cloud account'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onSyncNow && (
                <button
                  type="button"
                  disabled={cloudStatus === 'syncing'}
                  onClick={onSyncNow}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/30 bg-teal-500/15 px-3 py-2 text-xs font-semibold text-teal-200 transition hover:bg-teal-500/25 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-rose-500/15 hover:border-rose-400/30 hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/18 text-amber-300">
                <CloudOff className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Offline Guest Mode</p>
                <p className="text-xs text-slate-400">
                  Data is saved only on this device. Sign in to sync privately across devices.
                </p>
              </div>
            </div>
            {onSwitchToAccount && (
              <button
                type="button"
                onClick={onSwitchToAccount}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-purple-600 px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-95"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In / Sign Up
              </button>
            )}
          </>
        )}
      </section>

      {/* Shortcuts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Banks & Accounts',
            desc: `${walletAccounts.length} banks in ${curCode}`,
            icon: Building2,
            color: 'bg-emerald-500',
            view: 'accounts' as AppView,
          },
          { label: 'Monthly Reports', desc: 'KPI & 6-month trend', icon: BarChart3, color: 'bg-sky-500', view: 'reports' as AppView },
          { label: 'Savings, DPS & Contacts', desc: `${state.contacts.length} contacts`, icon: Users, color: 'bg-violet-500', view: 'savings' as AppView },
          { label: 'Drive & File Backups', desc: 'Cloud & JSON/CSV export', icon: CloudUpload, color: 'bg-pink-500', view: 'backups' as AppView },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.view)}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#121424] p-4 text-left transition hover:border-white/20"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${item.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{item.label}</p>
                  <p className="truncate text-xs text-slate-400">{item.desc}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </button>
          );
        })}
      </div>

      {/* Closed Wallets Recovery */}
      {closedWallets.length > 0 && (
        <section className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
            <Globe2 className="h-4 w-4" />
            <span>Closed Currency Wallets ({closedWallets.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {closedWallets.map((w) => (
              <div
                key={w.uuid}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#121424] px-3 py-1.5 text-xs"
              >
                <span className="font-bold text-white">{w.currency_code}</span>
                <span className="text-slate-400">{w.country_code}</span>
                <button
                  type="button"
                  onClick={() => onToggleWalletClosed(w.uuid)}
                  className="font-semibold text-teal-300 hover:text-teal-200"
                >
                  Reopen
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Automation Hub */}
      <section className="rounded-2xl border border-teal-500/25 bg-gradient-to-br from-teal-500/[0.08] to-[#121424] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
              <Zap className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Automation Center</h3>
              <p className="text-xs text-slate-400">
                Runs offline on this device · Auto-posts due entries and keeps backups synced
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenAddWallet}
              className="inline-flex items-center gap-1 rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Wallet
            </button>
            <button
              type="button"
              onClick={onRunAutomationNow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Run Now
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/20 px-4 py-3 text-xs">
            <div>
              <p className="font-semibold text-white">Auto-post due recurring rules</p>
              <p className="text-xs text-slate-400">Posts income/expenses set to &ldquo;auto&rdquo; on app open</p>
            </div>
            <input
              type="checkbox"
              checked={automationPrefs.autoRunRecurring}
              onChange={(e) => onUpdateAutomationPrefs({ autoRunRecurring: e.target.checked })}
              className="h-4 w-4 accent-teal-500"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/20 px-4 py-3 text-xs">
            <div>
              <p className="font-semibold text-white">Auto-backup to Google Drive</p>
              <p className="text-xs text-slate-400">Uploads changes automatically while signed in &amp; online</p>
            </div>
            <input
              type="checkbox"
              checked={automationPrefs.autoDriveBackup}
              onChange={(e) => onUpdateAutomationPrefs({ autoDriveBackup: e.target.checked })}
              className="h-4 w-4 accent-sky-500"
            />
          </label>
        </div>
      </section>

      {/* Recurring Rules (Active Wallet Only) */}
      <section className="rounded-2xl border border-white/8 bg-[#121424] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-pink-300" />
            <h3 className="text-sm font-bold text-white">Recurring Rules · {curCode} ({walletRecurring.length})</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openNewRule}
              className="inline-flex items-center gap-1 rounded-lg bg-pink-600/85 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-pink-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Rule
            </button>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Audit
            </button>
          </div>
        </div>

        {walletRecurring.length === 0 ? (
          <p className="p-5 text-xs text-slate-400">No recurring rules in {curCode} wallet yet. Click &ldquo;Add Rule&rdquo; or enable &ldquo;Repeat automatically&rdquo; when adding an entry.</p>
        ) : (
          <div className="divide-y divide-white/6">
            {walletRecurring.map((r) => {
              const cur = walletMap[r.wallet_uuid] || '';
              const isDue = r.is_active && r.next_date <= todayStr;
              return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon name={r.category} type={r.type} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">
                        {r.category} · {fmtExact(toNum(r.amount), cur)} ({r.frequency})
                        {isDue && <span className="ml-2 text-xs text-amber-300">DUE</span>}
                      </p>
                      <p className="truncate text-xs text-slate-400">
                        Next: {r.next_date} · Mode: {r.mode} {r.note ? `· ${r.note}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isDue && (
                      <button
                        type="button"
                        onClick={() => onPostReminderNow(r)}
                        className="rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-500"
                      >
                        Post now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleRecurringMode(r.id)}
                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-white/10"
                    >
                      {r.mode === 'auto' ? 'Auto-post' : 'Remind'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleRecurring(r.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        r.is_active
                          ? 'bg-emerald-500/18 text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-white/8 text-slate-400 hover:text-white'
                      }`}
                    >
                      {r.is_active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRuleModal({ ...r })}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                      aria-label="Edit recurring rule"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteRuleId(r.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      aria-label="Delete recurring rule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Custom Categories */}
      <section className="rounded-2xl border border-white/8 bg-[#121424] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-fuchsia-300" />
          <h3 className="text-sm font-bold text-white">Custom Categories ({state.categories.length})</h3>
        </div>

        <form onSubmit={handleAddOrUpdateCat} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder={editingCat ? 'Rename category…' : 'New category name'}
            className={`${formInputCls} flex-1 min-w-[160px]`}
          />
          <select
            value={catType}
            onChange={(e) => setCatType(e.target.value as TransactionType)}
            className={`${formSelectCls} w-32`}
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-fuchsia-600 px-4 text-xs font-semibold text-white transition hover:bg-fuchsia-500"
          >
            <Plus className="h-3.5 w-3.5" />
            {editingCat ? 'Save' : 'Add'}
          </button>
          {editingCat && (
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatName('');
              }}
              className="h-10 rounded-xl border border-white/12 px-3.5 text-xs font-semibold text-slate-300 hover:bg-white/6 hover:text-white"
            >
              Cancel
            </button>
          )}
        </form>

        <div className="grid gap-2 sm:grid-cols-2">
          {state.categories.map((cat) => (
            <div key={cat.uuid} className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.02] px-3.5 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <CategoryIcon name={cat.name} type={cat.type} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{cat.name}</p>
                  <p className="text-xs capitalize text-slate-400">{cat.type}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCat(cat);
                    setCatName(cat.name);
                    setCatType(cat.type);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label={`Edit ${cat.name}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCategory(cat.uuid)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                  aria-label={`Remove ${cat.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Edit Profile Modal */}
      {showProfileModal && (
        <FormModal
          title="Edit Profile"
          subtitle="Displayed in your Khata workspace"
          onClose={() => setShowProfileModal(false)}
          onSubmit={(e) => {
            e.preventDefault();
            if (!profileDraft.name.trim()) return;
            onUpdateProfile({
              name: profileDraft.name.trim(),
              email: profileDraft.email.trim(),
              home_country: profileDraft.home_country.trim().toUpperCase() || 'BD',
              work_country: profileDraft.work_country.trim().toUpperCase() || 'SA',
            });
            setShowProfileModal(false);
          }}
          footer={
            <FormActions
              onCancel={() => setShowProfileModal(false)}
              submitLabel="Save Profile"
              tone="teal"
            />
          }
        >
          <FormField label="Full Name" required>
            <input
              type="text"
              required
              value={profileDraft.name}
              onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })}
              className={formInputCls}
            />
          </FormField>
          <FormField label="Email" hint="Optional">
            <input
              type="email"
              value={profileDraft.email}
              onChange={(e) => setProfileDraft({ ...profileDraft, email: e.target.value })}
              className={formInputCls}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Home Country Code">
              <input
                type="text"
                maxLength={3}
                value={profileDraft.home_country}
                onChange={(e) => setProfileDraft({ ...profileDraft, home_country: e.target.value.toUpperCase() })}
                className={`${formInputCls} font-mono uppercase`}
              />
            </FormField>
            <FormField label="Work Country Code">
              <input
                type="text"
                maxLength={3}
                value={profileDraft.work_country}
                onChange={(e) => setProfileDraft({ ...profileDraft, work_country: e.target.value.toUpperCase() })}
                className={`${formInputCls} font-mono uppercase`}
              />
            </FormField>
          </div>
        </FormModal>
      )}

      {/* Add / Edit Recurring Rule Modal */}
      {ruleModal && (
        <FormModal
          title={ruleModal.id ? 'Edit Recurring Rule' : `New Recurring Rule (${curCode})`}
          subtitle="Auto-post or remind on schedule"
          onClose={() => setRuleModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (toNum(ruleModal.amount) <= 0) return;
            onSaveRecurring({
              ...ruleModal,
              amount: toNum(ruleModal.amount).toFixed(2),
              note: ruleModal.note.trim(),
            });
            setRuleModal(null);
          }}
          footer={
            <FormActions
              onCancel={() => setRuleModal(null)}
              submitLabel="Save Rule"
              tone="pink"
            />
          }
        >
          <FormSegmented
            value={ruleModal.type}
            onChange={(tp) =>
              setRuleModal({
                ...ruleModal,
                type: tp,
                category: tp === 'income' ? 'Salary' : 'Bills',
              })
            }
            options={[
              { value: 'expense', label: 'Expense', activeClass: 'bg-rose-600' },
              { value: 'income', label: 'Income', activeClass: 'bg-emerald-600' },
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Amount (${curCode})`} required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={ruleModal.amount}
                onChange={(e) => setRuleModal({ ...ruleModal, amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Category">
              <select
                value={ruleModal.category}
                onChange={(e) => setRuleModal({ ...ruleModal, category: e.target.value })}
                className={formSelectCls}
              >
                {ruleCategoryChoices(ruleModal.type).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Frequency">
              <select
                value={ruleModal.frequency}
                onChange={(e) => setRuleModal({ ...ruleModal, frequency: e.target.value as RecurringRule['frequency'] })}
                className={formSelectCls}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </FormField>
            <FormField label="Mode">
              <select
                value={ruleModal.mode}
                onChange={(e) => setRuleModal({ ...ruleModal, mode: e.target.value as 'auto' | 'remind' })}
                className={formSelectCls}
              >
                <option value="auto">Auto-post when due</option>
                <option value="remind">Remind only</option>
              </select>
            </FormField>
            <FormField label="Next Date" required>
              <input
                type="date"
                required
                value={ruleModal.next_date}
                onChange={(e) => setRuleModal({ ...ruleModal, next_date: e.target.value })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Account">
              <select
                value={ruleModal.account_uuid || ''}
                onChange={(e) => setRuleModal({ ...ruleModal, account_uuid: e.target.value || null })}
                className={formSelectCls}
              >
                <option value="">Cash on hand</option>
                {walletAccounts.map((a) => (
                  <option key={a.uuid} value={a.uuid}>{a.bank_name}</option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Note" hint="Optional">
            <input
              type="text"
              value={ruleModal.note}
              onChange={(e) => setRuleModal({ ...ruleModal, note: e.target.value })}
              placeholder="e.g. Monthly salary or rent"
              className={formInputCls}
            />
          </FormField>
        </FormModal>
      )}

      <ConfirmModal
        open={deleteRuleId !== null}
        title="Delete recurring rule?"
        description="Future automatic entries or reminders from this rule will stop. Past posted transactions remain untouched."
        confirmLabel="Delete Rule"
        danger
        onCancel={() => setDeleteRuleId(null)}
        onConfirm={() => {
          if (deleteRuleId !== null) {
            onDeleteRecurring(deleteRuleId);
            setDeleteRuleId(null);
          }
        }}
      />
    </div>
  );
};
