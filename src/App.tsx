import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  CheckCircle2,
  CloudUpload,
  Home,
  Menu,
  PiggyBank,
  Plus,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  AccountData,
  AppView,
  AuditIssue,
  CategoryData,
  ContactData,
  DpsInstallmentData,
  DpsPlanData,
  KhataBackup,
  LoanData,
  ParsedKhataState,
  PhotoEntry,
  RecurringRule,
  SavingsGoalData,
  TransactionData,
  TransferData,
  UserProfile,
  WalletData,
} from './types/khata';
import {
  advanceRecurringDate,
  analyzeBackupAudit,
  applyAllSafeAuditFixes,
  extractSmsDate,
  makeUuid,
  parseBackup,
  photoDataUri,
  processDueRecurring,
  serializeBackup,
  toNum,
} from './lib/khataEngine';
import {
  getOfflineMeta,
  loadBackupLocally,
  OfflineBackupMeta,
  recordDriveBackupMeta,
  saveBackupLocally,
  subscribeLiveSync,
} from './lib/offlineStore';
import {
  AutomationPrefs,
  getAutomationPrefs,
  saveAutomationPrefs,
} from './lib/automation';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, testConnection } from './lib/firebase';
import {
  clearCloudSyncCache,
  createFreshCloudState,
  loadUserCloudData,
  pushFullStateToCloud,
  syncStateDiffToCloud,
} from './lib/cloudSync';
import { getDriveAccessToken, uploadDriveBackup } from './lib/googleDrive';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { HomeView } from './components/HomeView';
import { TransactionsView } from './components/TransactionsView';
import { AddTransactionView } from './components/AddTransactionView';
import { AccountsView } from './components/AccountsView';
import { SavingsDpsView } from './components/SavingsDpsView';
import { ReportsView } from './components/ReportsView';
import { BackupAuditView } from './components/BackupAuditView';
import { BackupsView } from './components/BackupsView';
import { MoreView } from './components/MoreView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AddWalletModal } from './components/AddWalletModal';
import { AuthScreen } from './components/AuthScreen';
import { FormModal } from './components/FormPrimitives';

const SEED_BACKUP_URL = '/assets/aistudio/Khata-backup-2026-12-22_bc6b356f.json';

const VIEW_TITLES: Record<AppView, string> = {
  home: 'Dashboard',
  transactions: 'Transactions',
  add: 'Add Entry',
  accounts: 'Bank Accounts & Wallets',
  savings: 'Savings, DPS & Loans',
  reports: 'Monthly Reports',
  audit: 'Backup Audit',
  backups: 'Backups & Drive',
  more: 'More',
};

export default function App() {
  const isOnline = useOnlineStatus();
  const [state, setState] = useState<ParsedKhataState | null>(null);
  const [offlineMeta, setOfflineMeta] = useState<OfflineBackupMeta | null>(() => getOfflineMeta());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<AppView>('home');
  const [addMode, setAddMode] = useState<'income' | 'expense' | 'transfer'>('expense');
  const [selectedTx, setSelectedTx] = useState<TransactionData | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [showAddWallet, setShowAddWallet] = useState(false);
  const [automationPrefs, setAutomationPrefs] = useState<AutomationPrefs>(() => getAutomationPrefs());
  const autoDriveTimerRef = React.useRef<number | null>(null);
  const autoCloudTimerRef = React.useRef<number | null>(null);
  const stateRef = React.useRef<ParsedKhataState | null>(null);
  const cloudSnapshotRef = React.useRef<ParsedKhataState | null>(null);
  const cloudLoadedUidRef = React.useRef<string | null>(null);
  const cloudSyncReadyRef = React.useRef(false);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authTick, setAuthTick] = useState(0);
  const [offlineGuest, setOfflineGuest] = useState(
    () => typeof window !== 'undefined' && window.localStorage.getItem('khata_offline_guest') === '1'
  );
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [showCloudSetupPrompt, setShowCloudSetupPrompt] = useState(false);
  const [cloudSetupBusy, setCloudSetupBusy] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Startup Firestore connectivity check & Firebase Auth listener
  useEffect(() => {
    void testConnection();
    return onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setOfflineGuest(false);
        try {
          window.localStorage.removeItem('khata_offline_guest');
        } catch {
          // ignore storage restrictions
        }
      } else {
        cloudLoadedUidRef.current = null;
        cloudSyncReadyRef.current = false;
        cloudSnapshotRef.current = null;
        setCloudStatus('idle');
        setShowCloudSetupPrompt(false);
      }
    });
  }, []);

  // Live cross-tab sync: immediately apply edits/adds/deletes/restores from other open tabs
  useEffect(() => {
    return subscribeLiveSync((evt) => {
      if (evt.type === 'backup_updated') {
        const parsed = parseBackup(evt.backup);
        stateRef.current = parsed;
        setState(parsed);
        setOfflineMeta(evt.meta);
      } else if (evt.type === 'meta_updated') {
        setOfflineMeta(evt.meta);
      }
    });
  }, []);

  const handleUpdateAutomationPrefs = useCallback((patch: Partial<AutomationPrefs>) => {
    setAutomationPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveAutomationPrefs(next);
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadSeedBackup = useCallback(async () => {
    const res = await fetch(SEED_BACKUP_URL);
    if (!res.ok) throw new Error(`Failed to fetch attached backup (${res.status}).`);
    const json = (await res.json()) as KhataBackup;
    const parsed = parseBackup(json);
    const meta = await saveBackupLocally(json, 'Attached Khata backup');
    setOfflineMeta(meta);
    setState(parsed);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const local = await loadBackupLocally();
        if (!active) return;
        let loaded: ParsedKhataState;
        if (local) {
          loaded = parseBackup(local);
          setOfflineMeta(getOfflineMeta());
        } else {
          const res = await fetch(SEED_BACKUP_URL);
          if (!res.ok) throw new Error(`Failed to fetch attached backup (${res.status}).`);
          const json = (await res.json()) as KhataBackup;
          loaded = parseBackup(json);
          const meta = await saveBackupLocally(json, 'Attached Khata backup');
          if (active) setOfflineMeta(meta);
        }

        const prefs = getAutomationPrefs();
        if (prefs.autoRunRecurring) {
          const { nextState, autoPostedCount } = processDueRecurring(loaded);
          if (autoPostedCount > 0) {
            loaded = nextState;
            const meta = await saveBackupLocally(serializeBackup(loaded), `Auto-posted ${autoPostedCount} recurring`);
            if (active) {
              setOfflineMeta(meta);
              showToast(`Auto-posted ${autoPostedCount} due recurring entry(ies).`);
            }
          }
        }
        if (active) setState(loaded);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load backup data.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Load private cloud workspace once per verified signed-in user
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || !state) return;
    if (cloudLoadedUidRef.current === authUser.uid) return;
    cloudLoadedUidRef.current = authUser.uid;
    let active = true;
    setCloudStatus('syncing');

    (async () => {
      try {
        await authUser.getIdToken();
        if (!active) return;
        const cloudState = await loadUserCloudData(authUser.uid);
        if (!active) return;
        if (cloudState) {
          // Preserve local receipt photos for matching transaction UUIDs
          const localPhotos = stateRef.current?.photos || {};
          const merged: ParsedKhataState = {
            ...cloudState,
            photos: localPhotos,
            avatar: stateRef.current?.avatar || '',
          };
          stateRef.current = merged;
          cloudSnapshotRef.current = merged;
          cloudSyncReadyRef.current = true;
          setState(merged);
          const meta = await saveBackupLocally(serializeBackup(merged), 'Synced from cloud');
          if (active) {
            setOfflineMeta(meta);
            setCloudStatus('synced');
          }
        } else {
          // New cloud account: let user choose whether to import device data or start fresh
          cloudSyncReadyRef.current = false;
          setCloudStatus('idle');
          setShowCloudSetupPrompt(true);
        }
      } catch (err) {
        if (!active) return;
        setCloudStatus('error');
        showToast(
          err instanceof Error ? err.message : 'Unable to sync with cloud right now.',
          'err'
        );
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, authUser, authTick, state, showToast]);

  const commitState = useCallback(
    (updater: (prev: ParsedKhataState) => ParsedKhataState, label = 'Updated offline') => {
      const prev = stateRef.current;
      if (!prev) return;
      const next = updater(prev);
      stateRef.current = next;
      setState(next);

      const serialized = serializeBackup(next);
      void saveBackupLocally(serialized, label).then((meta) => {
        setOfflineMeta(meta);
      });

      // Debounced incremental cloud sync while signed in with verified email
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified && cloudSyncReadyRef.current && navigator.onLine) {
        if (autoCloudTimerRef.current) window.clearTimeout(autoCloudTimerRef.current);
        setCloudStatus('syncing');
        autoCloudTimerRef.current = window.setTimeout(() => {
          const prevSnap = cloudSnapshotRef.current || prev;
          const nextSnap = stateRef.current || next;
          void syncStateDiffToCloud(currentUser.uid, prevSnap, nextSnap)
            .then(() => {
              cloudSnapshotRef.current = nextSnap;
              setCloudStatus('synced');
            })
            .catch(() => {
              setCloudStatus('error');
            });
        }, 1500);
      }

      // Optional debounced Google Drive auto-backup while signed in & online
      const prefs = getAutomationPrefs();
      const token = getDriveAccessToken();
      if (prefs.autoDriveBackup && token && navigator.onLine) {
        if (autoDriveTimerRef.current) window.clearTimeout(autoDriveTimerRef.current);
        autoDriveTimerRef.current = window.setTimeout(() => {
          const activeToken = getDriveAccessToken();
          if (!activeToken || !navigator.onLine) return;
          void uploadDriveBackup(activeToken, serialized, 'Khata-auto-backup.json')
            .then((uploaded) => {
              const updated = recordDriveBackupMeta(uploaded.name);
              if (updated) setOfflineMeta(updated);
            })
            .catch(() => {
              // Silent retry next edit; manual backup still available in Backups & Drive
            });
        }, 5000);
      }
    },
    []
  );

  const auditIssues = useMemo(() => (state ? analyzeBackupAudit(state) : []), [state]);
  const warningCount = useMemo(
    () => auditIssues.filter((i) => i.severity === 'warning').length,
    [auditIssues]
  );

  const handleNavigate = (
    next: AppView,
    opts?: { addMode?: 'income' | 'expense' | 'transfer' }
  ) => {
    if (opts?.addMode) setAddMode(opts.addMode);
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTx = (tx: TransactionData) => {
    setSelectedTx(tx);
    setView('transactions');
  };

  const handleAddTransaction = (
    tx: TransactionData,
    photo?: PhotoEntry,
    recurring?: Omit<RecurringRule, 'id'>
  ) => {
    commitState(
      (prev) => {
        const nextSeq = recurring ? prev.recurringSeq + 1 : prev.recurringSeq;
        return {
          ...prev,
          transactions: [tx, ...prev.transactions],
          photos: photo ? { ...prev.photos, [tx.uuid]: photo } : prev.photos,
          recurring: recurring ? [...prev.recurring, { ...recurring, id: nextSeq }] : prev.recurring,
          recurringSeq: nextSeq,
        };
      },
      `Added ${tx.type}`
    );
    showToast(
      recurring
        ? `${tx.type === 'income' ? 'Income' : 'Expense'} saved with ${recurring.frequency} automation.`
        : `${tx.type === 'income' ? 'Income' : 'Expense'} saved offline.`
    );
  };

  const handleAddWallet = (wallet: WalletData, countryName: string) => {
    commitState(
      (prev) => ({
        ...prev,
        wallets: [...prev.wallets, wallet],
        currentWalletUuid: wallet.uuid,
        profile: {
          ...prev.profile,
          countries: [
            ...prev.profile.countries,
            {
              code: wallet.country_code,
              name: countryName,
              role: wallet.country_role,
              currency: wallet.currency_code,
              wallet_uuid: wallet.uuid,
              closed: false,
            },
          ],
        },
      }),
      `Added ${wallet.currency_code} wallet`
    );
    showToast(`Created separate ${wallet.currency_code} wallet.`);
  };

  const handleToggleWalletClosed = (uuid: string) => {
    commitState(
      (prev) => {
        const nextWallets = prev.wallets.map((w) =>
          w.uuid === uuid ? { ...w, closed: !w.closed } : w
        );
        const curStillOpen = nextWallets.find((w) => w.uuid === prev.currentWalletUuid && !w.closed);
        const fallback = nextWallets.find((w) => !w.closed) || nextWallets[0];
        return {
          ...prev,
          wallets: nextWallets,
          currentWalletUuid: curStillOpen ? curStillOpen.uuid : fallback?.uuid || prev.currentWalletUuid,
        };
      },
      'Updated wallet status'
    );
    showToast('Wallet status updated.');
  };

  const handleRunAutomationNow = () => {
    if (!state) return;
    const { nextState, autoPostedCount, dueReminders } = processDueRecurring(state);
    if (autoPostedCount > 0) {
      commitState(() => nextState, `Auto-posted ${autoPostedCount} recurring`);
      showToast(`Auto-posted ${autoPostedCount} due recurring entry(ies).`);
    } else if (dueReminders.length > 0) {
      showToast(`${dueReminders.length} reminder(s) are due — click Post now.`);
    } else {
      showToast('All recurring rules are up to date.');
    }
    handleUpdateAutomationPrefs({
      lastAutoRunAt: new Date().toISOString(),
      lastAutoRunCount: autoPostedCount,
    });
  };

  const handlePostReminderNow = (rule: RecurringRule) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const postDate = rule.next_date <= todayStr ? rule.next_date : todayStr;
    commitState(
      (prev) => ({
        ...prev,
        transactions: [
          {
            uuid: makeUuid(),
            wallet_uuid: rule.wallet_uuid,
            account_uuid: rule.account_uuid,
            type: rule.type,
            amount: toNum(rule.amount).toFixed(2),
            category: rule.category,
            note: rule.note || `Posted from recurring rule (${rule.frequency})`,
            date: postDate,
            has_receipt: false,
            created_at: new Date().toISOString(),
          },
          ...prev.transactions,
        ],
        recurring: prev.recurring.map((r) =>
          r.id === rule.id
            ? { ...r, next_date: advanceRecurringDate(postDate, r.frequency) }
            : r
        ),
      }),
      `Posted recurring ${rule.category}`
    );
    showToast(`Posted ${rule.category} (${rule.amount}) and scheduled next date.`);
  };

  const handleAutoFixAll = () => {
    if (!state) return;
    const { nextState, fixedCount } = applyAllSafeAuditFixes(state);
    if (fixedCount > 0) {
      commitState(() => nextState, `Auto-fixed ${fixedCount} backup issues`);
      showToast(`Auto-fixed ${fixedCount} backup item(s).`);
    } else {
      showToast('No safe issues left to auto-fix.');
    }
  };

  const handleDuplicateTx = (tx: TransactionData, photo?: PhotoEntry) => {
    commitState(
      (prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions],
        photos: photo ? { ...prev.photos, [tx.uuid]: photo } : prev.photos,
      }),
      'Duplicated transaction'
    );
    showToast('Transaction duplicated.');
  };

  const handleUpdateTx = (
    tx: TransactionData,
    photoAction?: { kind: 'keep' } | { kind: 'set'; photo: PhotoEntry } | { kind: 'remove' }
  ) => {
    commitState(
      (prev) => {
        const photos = { ...prev.photos };
        if (photoAction?.kind === 'set') {
          photos[tx.uuid] = photoAction.photo;
        } else if (photoAction?.kind === 'remove') {
          delete photos[tx.uuid];
        }
        return {
          ...prev,
          transactions: prev.transactions.map((t) => (t.uuid === tx.uuid ? tx : t)),
          photos,
        };
      },
      'Updated transaction'
    );
    showToast('Transaction updated live.');
  };

  const handleDeleteTx = (tx: TransactionData) => {
    commitState((prev) => {
      const photos = { ...prev.photos };
      delete photos[tx.uuid];
      return {
        ...prev,
        transactions: prev.transactions.filter((t) => t.uuid !== tx.uuid),
        photos,
      };
    }, 'Deleted transaction');
    setSelectedTx(null);
    showToast('Transaction deleted.');
  };

  const handleAddTransfer = (tr: TransferData) => {
    commitState(
      (prev) => ({ ...prev, transfers: [tr, ...prev.transfers] }),
      'Added transfer'
    );
    showToast('Transfer saved offline.');
  };

  const handleUpdateTransfer = (tr: TransferData) => {
    commitState(
      (prev) => ({
        ...prev,
        transfers: prev.transfers.map((x) => (x.uuid === tr.uuid ? tr : x)),
      }),
      'Updated transfer'
    );
    showToast('Transfer updated live.');
  };

  const handleDeleteTransfer = (tr: TransferData) => {
    commitState(
      (prev) => ({ ...prev, transfers: prev.transfers.filter((x) => x.uuid !== tr.uuid) }),
      'Deleted transfer'
    );
    showToast('Transfer deleted.');
  };

  const handleAddAccount = (acc: AccountData) => {
    commitState(
      (prev) => ({ ...prev, accounts: [...prev.accounts, acc] }),
      'Added bank account'
    );
    showToast(`Added ${acc.bank_name}.`);
  };

  const handleUpdateAccount = (acc: AccountData) => {
    commitState(
      (prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.uuid === acc.uuid ? acc : a)),
      }),
      `Updated ${acc.bank_name}`
    );
    showToast(`Updated ${acc.bank_name}.`);
  };

  const handleUpdateWalletOpening = (walletUuid: string, openingBalance: string) => {
    commitState(
      (prev) => ({
        ...prev,
        wallets: prev.wallets.map((w) =>
          w.uuid === walletUuid ? { ...w, opening_balance: openingBalance } : w
        ),
      }),
      'Reconciled cash balance'
    );
    showToast('Cash on hand balance reconciled.');
  };

  const handleSaveRecurring = (rule: Omit<RecurringRule, 'id'> & { id?: number }) => {
    const isEdit = typeof rule.id === 'number';
    commitState(
      (prev) => {
        if (isEdit && typeof rule.id === 'number') {
          return {
            ...prev,
            recurring: prev.recurring.map((r) => (r.id === rule.id ? { ...rule, id: rule.id } : r)),
          };
        }
        const nextId = prev.recurringSeq + 1;
        return {
          ...prev,
          recurring: [...prev.recurring, { ...rule, id: nextId }],
          recurringSeq: nextId,
        };
      },
      isEdit ? 'Updated recurring rule' : 'Added recurring rule'
    );
    showToast(isEdit ? 'Recurring rule updated.' : 'Recurring rule added.');
  };

  const handleDeleteRecurring = (id: number) => {
    commitState(
      (prev) => ({
        ...prev,
        recurring: prev.recurring.filter((r) => r.id !== id),
      }),
      'Deleted recurring rule'
    );
    showToast('Recurring rule deleted.');
  };

  const handleUpdateProfile = (patch: Partial<UserProfile>) => {
    commitState(
      (prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }),
      'Updated profile'
    );
    showToast('Profile updated.');
  };

  const handleUpdateCategory = (cat: CategoryData) => {
    commitState(
      (prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.uuid === cat.uuid ? cat : c)),
      }),
      'Updated category'
    );
    showToast('Category updated.');
  };

  const handleDeleteAccount = (uuid: string) => {
    commitState(
      (prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.uuid !== uuid),
        transactions: prev.transactions.map((t) =>
          t.account_uuid === uuid ? { ...t, account_uuid: null } : t
        ),
        transfers: prev.transfers.map((tr) => ({
          ...tr,
          from_account_uuid: tr.from_account_uuid === uuid ? null : tr.from_account_uuid,
          to_account_uuid: tr.to_account_uuid === uuid ? null : tr.to_account_uuid,
        })),
        recurring: prev.recurring.map((r) =>
          r.account_uuid === uuid ? { ...r, account_uuid: null } : r
        ),
      }),
      'Deleted bank account'
    );
    showToast('Bank account deleted (linked records moved to Cash).');
  };

  const handleSaveSavingsGoal = (goal: SavingsGoalData, isEdit: boolean) => {
    commitState(
      (prev) => ({
        ...prev,
        savingsGoals: isEdit
          ? prev.savingsGoals.map((g) => (g.uuid === goal.uuid ? goal : g))
          : [goal, ...prev.savingsGoals],
      }),
      isEdit ? 'Updated savings goal' : 'Added savings goal'
    );
    showToast(isEdit ? 'Savings goal updated.' : 'Savings goal added.');
  };

  const handleDeleteSavingsGoal = (uuid: string) => {
    commitState(
      (prev) => ({ ...prev, savingsGoals: prev.savingsGoals.filter((g) => g.uuid !== uuid) }),
      'Deleted savings goal'
    );
    showToast('Savings goal deleted.');
  };

  const handleSaveDpsPlan = (plan: DpsPlanData, isEdit: boolean) => {
    commitState(
      (prev) => ({
        ...prev,
        dpsPlans: isEdit
          ? prev.dpsPlans.map((p) => (p.uuid === plan.uuid ? plan : p))
          : [plan, ...prev.dpsPlans],
      }),
      isEdit ? 'Updated DPS plan' : 'Added DPS plan'
    );
    showToast(isEdit ? 'DPS plan updated.' : 'DPS plan added.');
  };

  const handleDeleteDpsPlan = (uuid: string) => {
    commitState(
      (prev) => ({
        ...prev,
        dpsPlans: prev.dpsPlans.filter((p) => p.uuid !== uuid),
        dpsInstallments: prev.dpsInstallments.filter((i) => i.plan_uuid !== uuid),
      }),
      'Deleted DPS plan'
    );
    showToast('DPS plan and its installments deleted.');
  };

  const handleSaveDpsInstallment = (inst: DpsInstallmentData, isEdit: boolean) => {
    commitState(
      (prev) => ({
        ...prev,
        dpsInstallments: isEdit
          ? prev.dpsInstallments.map((i) => (i.uuid === inst.uuid ? inst : i))
          : [...prev.dpsInstallments, inst],
      }),
      isEdit ? 'Updated DPS installment' : 'Recorded DPS installment'
    );
    showToast(isEdit ? 'DPS installment updated.' : 'DPS installment recorded.');
  };

  const handleDeleteDpsInstallment = (uuid: string) => {
    commitState(
      (prev) => ({
        ...prev,
        dpsInstallments: prev.dpsInstallments.filter((i) => i.uuid !== uuid),
      }),
      'Deleted DPS installment'
    );
    showToast('DPS installment deleted.');
  };

  const handleSaveLoan = (loan: LoanData, isEdit: boolean) => {
    commitState(
      (prev) => ({
        ...prev,
        loans: isEdit
          ? prev.loans.map((l) => (l.uuid === loan.uuid ? loan : l))
          : [loan, ...prev.loans],
      }),
      isEdit ? 'Updated loan' : 'Added loan'
    );
    showToast(isEdit ? 'Loan updated.' : 'Loan added.');
  };

  const handleDeleteLoan = (uuid: string) => {
    commitState(
      (prev) => ({ ...prev, loans: prev.loans.filter((l) => l.uuid !== uuid) }),
      'Deleted loan'
    );
    showToast('Loan deleted.');
  };

  const handleSaveContact = (contact: ContactData, isEdit: boolean) => {
    commitState(
      (prev) => ({
        ...prev,
        contacts: isEdit
          ? prev.contacts.map((c) => (c.uuid === contact.uuid ? contact : c))
          : [...prev.contacts, contact],
      }),
      isEdit ? 'Updated contact' : 'Added contact'
    );
    showToast(isEdit ? 'Contact updated.' : 'Contact added.');
  };

  const handleDeleteContact = (uuid: string) => {
    commitState(
      (prev) => ({ ...prev, contacts: prev.contacts.filter((c) => c.uuid !== uuid) }),
      'Deleted contact'
    );
    showToast('Contact deleted.');
  };

  const handleFixIssue = (issue: AuditIssue) => {
    if (!state) return;
    if (issue.fixType === 'fix_fx_rates') {
      commitState(
        (prev) => ({
          ...prev,
          transfers: prev.transfers.map((tr) => {
            if (tr.from_wallet_uuid !== tr.to_wallet_uuid && Math.abs(toNum(tr.rate) - 1) < 0.0001) {
              const from = toNum(tr.from_amount);
              const to = toNum(tr.to_amount);
              const implied = from > 0 ? (to / from).toFixed(8) : tr.rate;
              return { ...tr, rate: implied };
            }
            return tr;
          }),
        }),
        'Fixed FX rates'
      );
      showToast('Updated cross-currency transfer FX rates.');
    } else if (issue.fixType === 'activate_ucb') {
      commitState((prev) => {
        const balanceMap: Record<string, number> = {};
        for (const a of prev.accounts) balanceMap[a.uuid] = toNum(a.opening_balance);
        for (const t of prev.transactions) {
          if (t.account_uuid && t.account_uuid in balanceMap) {
            balanceMap[t.account_uuid] += t.type === 'income' ? toNum(t.amount) : -toNum(t.amount);
          }
        }
        for (const tr of prev.transfers) {
          if (tr.from_account_uuid && tr.from_account_uuid in balanceMap) {
            balanceMap[tr.from_account_uuid] -= toNum(tr.from_amount) + toNum(tr.fee);
          }
          if (tr.to_account_uuid && tr.to_account_uuid in balanceMap) {
            balanceMap[tr.to_account_uuid] += toNum(tr.to_amount);
          }
        }
        return {
          ...prev,
          accounts: prev.accounts.map((a) =>
            !a.is_active && Math.abs(balanceMap[a.uuid] || 0) > 0.001
              ? { ...a, is_active: true }
              : a
          ),
        };
      }, 'Activated account with balance');
      showToast('Activated inactive account(s) holding balances.');
    } else if (issue.fixType === 'recategorize_salary') {
      commitState(
        (prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.type === 'income' && t.category === 'Other' && /راتب|salary/i.test(t.note || '')
              ? { ...t, category: 'Salary' }
              : t
          ),
          recurring: prev.recurring.map((r) =>
            r.type === 'income' && r.category === 'Other' && /راتب|salary/i.test(r.note || '')
              ? { ...r, category: 'Salary' }
              : r
          ),
        }),
        'Recategorized Salary'
      );
      showToast('Salary entry and recurring reminder updated to Salary.');
    } else if (issue.fixType === 'sync_sms_dates') {
      commitState(
        (prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => {
            const smsDate = extractSmsDate(t.note || '');
            return smsDate && smsDate !== t.date ? { ...t, date: smsDate } : t;
          }),
        }),
        'Synced dates from SMS'
      );
      showToast('Synced transaction dates with bank SMS notes.');
    } else if (issue.fixType === 'view_receipt' && issue.targetUuid) {
      const tx = state.transactions.find((t) => t.uuid === issue.targetUuid);
      if (tx) {
        setSelectedTx(tx);
        setView('transactions');
      }
    }
  };

  const handleReplaceBackup = async (backup: KhataBackup, sourceLabel: string) => {
    const parsed = parseBackup(backup);
    const meta = await saveBackupLocally(backup, sourceLabel);
    setOfflineMeta(meta);
    setState(parsed);
    setSelectedTx(null);
  };

  const handleResetOriginal = async () => {
    await loadSeedBackup();
    setSelectedTx(null);
  };

  const handleDriveBackupSuccess = (fileName: string) => {
    const updated = recordDriveBackupMeta(fileName);
    if (updated) setOfflineMeta(updated);
  };

  const handleContinueOffline = () => {
    setOfflineGuest(true);
    try {
      window.localStorage.setItem('khata_offline_guest', '1');
    } catch {
      // ignore
    }
  };

  const handleSwitchToAccount = () => {
    setOfflineGuest(false);
    try {
      window.localStorage.removeItem('khata_offline_guest');
    } catch {
      // ignore
    }
  };

  const handleSignOutAccount = async () => {
    if (autoCloudTimerRef.current) window.clearTimeout(autoCloudTimerRef.current);
    const uid = auth.currentUser?.uid;
    clearCloudSyncCache(uid);
    cloudLoadedUidRef.current = null;
    cloudSyncReadyRef.current = false;
    cloudSnapshotRef.current = null;
    await signOut(auth);
    setShowCloudSetupPrompt(false);
    setCloudStatus('idle');
    showToast('Signed out.');
  };

  const handleSyncNow = async () => {
    const user = auth.currentUser;
    const current = stateRef.current;
    if (!user || !user.emailVerified || !current) return;
    setCloudStatus('syncing');
    try {
      await pushFullStateToCloud(user.uid, current, {
        name: user.displayName || current.profile.name,
        email: user.email || current.profile.email,
      });
      cloudSnapshotRef.current = current;
      cloudSyncReadyRef.current = true;
      setCloudStatus('synced');
      showToast('Synced to cloud successfully.');
    } catch (err) {
      setCloudStatus('error');
      showToast(err instanceof Error ? err.message : 'Cloud sync failed.', 'err');
    }
  };

  const handleImportDeviceToCloud = async () => {
    const user = auth.currentUser;
    const current = stateRef.current;
    if (!user || !current) return;
    setCloudSetupBusy(true);
    try {
      const updated: ParsedKhataState = {
        ...current,
        profile: {
          ...current.profile,
          name: user.displayName || current.profile.name,
          email: user.email || current.profile.email,
        },
      };
      await pushFullStateToCloud(user.uid, updated);
      stateRef.current = updated;
      cloudSnapshotRef.current = updated;
      cloudSyncReadyRef.current = true;
      setState(updated);
      const meta = await saveBackupLocally(serializeBackup(updated), 'Imported to cloud account');
      setOfflineMeta(meta);
      setCloudStatus('synced');
      setShowCloudSetupPrompt(false);
      showToast('Device data imported to your private cloud account.');
    } catch (err) {
      setCloudStatus('error');
      showToast(err instanceof Error ? err.message : 'Import failed.', 'err');
    } finally {
      setCloudSetupBusy(false);
    }
  };

  const handleStartFreshCloud = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setCloudSetupBusy(true);
    try {
      const fresh = createFreshCloudState(
        user.displayName || user.email?.split('@')[0] || 'Khata User',
        user.email || ''
      );
      await pushFullStateToCloud(user.uid, fresh);
      stateRef.current = fresh;
      cloudSnapshotRef.current = fresh;
      cloudSyncReadyRef.current = true;
      setState(fresh);
      const meta = await saveBackupLocally(serializeBackup(fresh), 'Fresh cloud workspace');
      setOfflineMeta(meta);
      setCloudStatus('synced');
      setShowCloudSetupPrompt(false);
      showToast('Fresh workspace created.');
    } catch (err) {
      setCloudStatus('error');
      showToast(err instanceof Error ? err.message : 'Setup failed.', 'err');
    } finally {
      setCloudSetupBusy(false);
    }
  };

  if (loading || !authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090a14] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-teal-400 border-t-transparent" />
          <p className="text-xs font-medium">Loading Khata…</p>
        </div>
      </div>
    );
  }

  if (!offlineGuest && !authUser) {
    return <AuthScreen onContinueOffline={handleContinueOffline} />;
  }

  if (!offlineGuest && authUser && !authUser.emailVerified) {
    return (
      <AuthScreen
        unverifiedUser={authUser}
        onVerified={() => setAuthTick((t) => t + 1)}
        onSignOut={() => {
          void handleSignOutAccount();
        }}
        onContinueOffline={handleContinueOffline}
      />
    );
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090a14] p-6">
        <div className="max-w-sm rounded-2xl border border-rose-500/30 bg-[#121424] p-6 text-center">
          <XCircle className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="mt-3 text-base font-bold text-white">Failed to load backup</h1>
          <p className="mt-1.5 text-xs text-slate-400">{loadError || 'No data available.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const avatarSrc = photoDataUri(state.avatar, 'jpg');

  const navItems: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
    { id: 'accounts', label: 'Banks & Accounts', icon: Building2 },
    { id: 'savings', label: 'Savings & DPS', icon: PiggyBank },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'audit', label: 'Backup Audit', icon: ShieldAlert, badge: warningCount || undefined },
    { id: 'backups', label: 'Backups & Drive', icon: CloudUpload },
    { id: 'more', label: 'More', icon: Menu },
  ];

  return (
    <div className="min-h-screen bg-[#090a14] text-slate-100">
      {/* Subtle top ambient glow matching Khata */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,_rgba(168,85,247,0.16),_rgba(45,212,191,0.08)_40%,_transparent_75%)]" />

      <div className="relative flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden w-60 shrink-0 flex-col border-r border-white/8 bg-[#0b0d1a]/95 px-3.5 py-5 lg:flex sticky top-0 h-screen">
          <div className="flex items-center gap-3 px-2">
            <img src="/icon.svg" alt="Khata" className="h-9 w-9 rounded-xl shadow-lg" />
            <div className="min-w-0">
              <p className="text-base font-extrabold tracking-tight text-white">Khata</p>
              <p className="text-xs text-slate-400 truncate">Offline personal finance</p>
            </div>
          </div>

          <nav className="mt-6 flex-1 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-teal-500/20 to-purple-500/20 text-white border border-white/12'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-teal-300' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="rounded-md bg-amber-500/25 px-1.5 py-0.5 font-mono text-xs font-bold text-amber-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2.5 border-t border-white/8 pt-4">
            <button
              type="button"
              onClick={() => handleNavigate('add', { addMode: 'expense' })}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-purple-600 py-2.5 text-xs font-bold text-white shadow-lg transition hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              <span>Add Entry</span>
            </button>
            <PWAInstallButton />
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header */}
          <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/8 bg-[#090a14]/90 px-4 py-3 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={state.profile.name}
                  className="h-8 w-8 rounded-full border border-white/15 object-cover lg:hidden"
                />
              ) : (
                <img src="/icon.svg" alt="Khata" className="h-8 w-8 rounded-lg lg:hidden" />
              )}
              <div className="min-w-0">
                <h1 className="truncate text-sm sm:text-base font-extrabold text-white">
                  {view === 'home' ? `Welcome, ${state.profile.name}` : VIEW_TITLES[view]}
                </h1>
                <p className="hidden text-xs text-slate-400 sm:block">
                  {authUser && authUser.emailVerified
                    ? cloudStatus === 'syncing'
                      ? 'Syncing to cloud…'
                      : cloudStatus === 'error'
                      ? 'Cloud sync paused — saved locally'
                      : 'Cloud synced · Offline-first'
                    : isOnline
                    ? 'Offline-first · Ready to sync with Drive'
                    : 'Offline mode · Saving locally on device'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Wallet Currency Switcher */}
              <div className="inline-flex max-w-[240px] items-center overflow-x-auto rounded-xl border border-white/10 bg-[#121424] p-1 sm:max-w-none">
                {state.wallets
                  .filter((w) => !w.closed || w.uuid === state.currentWalletUuid)
                  .map((w) => {
                    const active = w.uuid === state.currentWalletUuid;
                    return (
                      <button
                        key={w.uuid}
                        type="button"
                        onClick={() =>
                          commitState((prev) => ({ ...prev, currentWalletUuid: w.uuid }), 'Switched wallet')
                        }
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {w.currency_code}
                      </button>
                    );
                  })}
                <button
                  type="button"
                  onClick={() => setShowAddWallet(true)}
                  className="ml-0.5 rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white shrink-0"
                  title="Add currency wallet"
                  aria-label="Add currency wallet"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="hidden sm:block lg:hidden">
                <PWAInstallButton compact />
              </div>

              <button
                type="button"
                onClick={() => handleNavigate('backups')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/12 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20 whitespace-nowrap shrink-0"
                title="Backups & Google Drive"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Backup</span>
              </button>
            </div>
          </header>

          {/* View Body */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:pb-8">
            {view === 'home' && (
              <HomeView
                state={state}
                auditIssues={auditIssues}
                onNavigate={handleNavigate}
                onSelectTransaction={handleSelectTx}
                lastDriveBackupAt={offlineMeta?.lastDriveBackupAt}
              />
            )}
            {view === 'transactions' && (
              <TransactionsView
                state={state}
                selectedTx={selectedTx}
                onSelectTx={setSelectedTx}
                onDuplicateTx={handleDuplicateTx}
                onUpdateTx={handleUpdateTx}
                onDeleteTx={handleDeleteTx}
                onUpdateTransfer={handleUpdateTransfer}
                onDeleteTransfer={handleDeleteTransfer}
                onOpenAdd={(m) => handleNavigate('add', { addMode: m })}
              />
            )}
            {view === 'add' && (
              <AddTransactionView
                state={state}
                initialMode={addMode}
                onAddTransaction={handleAddTransaction}
                onAddTransfer={handleAddTransfer}
                onDone={() => handleNavigate('home')}
              />
            )}
            {view === 'accounts' && (
              <AccountsView
                state={state}
                onAddAccount={handleAddAccount}
                onUpdateAccount={handleUpdateAccount}
                onDeleteAccount={handleDeleteAccount}
                onOpenTransfer={() => handleNavigate('add', { addMode: 'transfer' })}
                onOpenAddWallet={() => setShowAddWallet(true)}
                onSelectWallet={(uuid) => {
                  commitState((prev) => ({ ...prev, currentWalletUuid: uuid }), 'Switched wallet');
                  showToast('Switched active wallet.');
                }}
                onToggleWalletClosed={handleToggleWalletClosed}
                onUpdateWalletOpening={handleUpdateWalletOpening}
                onSelectTransaction={handleSelectTx}
              />
            )}
            {view === 'savings' && (
              <SavingsDpsView
                state={state}
                onSaveSavingsGoal={handleSaveSavingsGoal}
                onDeleteSavingsGoal={handleDeleteSavingsGoal}
                onSaveDpsPlan={handleSaveDpsPlan}
                onDeleteDpsPlan={handleDeleteDpsPlan}
                onSaveDpsInstallment={handleSaveDpsInstallment}
                onDeleteDpsInstallment={handleDeleteDpsInstallment}
                onSaveLoan={handleSaveLoan}
                onDeleteLoan={handleDeleteLoan}
                onSaveContact={handleSaveContact}
                onDeleteContact={handleDeleteContact}
                onSelectWallet={(uuid) => {
                  commitState((prev) => ({ ...prev, currentWalletUuid: uuid }), 'Switched wallet');
                  showToast('Switched active wallet.');
                }}
              />
            )}
            {view === 'reports' && <ReportsView state={state} />}
            {view === 'audit' && (
              <BackupAuditView
                state={state}
                issues={auditIssues}
                onFixIssue={handleFixIssue}
                onAutoFixAll={handleAutoFixAll}
              />
            )}
            {view === 'backups' && (
              <BackupsView
                state={state}
                offlineMeta={offlineMeta}
                automationPrefs={automationPrefs}
                onUpdateAutomationPrefs={handleUpdateAutomationPrefs}
                onReplaceBackup={handleReplaceBackup}
                onResetOriginal={handleResetOriginal}
                onDriveBackupSuccess={handleDriveBackupSuccess}
                onToast={showToast}
              />
            )}
            {view === 'more' && (
              <MoreView
                state={state}
                automationPrefs={automationPrefs}
                onUpdateAutomationPrefs={handleUpdateAutomationPrefs}
                onRunAutomationNow={handleRunAutomationNow}
                onPostReminderNow={handlePostReminderNow}
                onToggleRecurringMode={(id) =>
                  commitState(
                    (prev) => ({
                      ...prev,
                      recurring: prev.recurring.map((r) =>
                        r.id === id ? { ...r, mode: r.mode === 'auto' ? 'remind' : 'auto' } : r
                      ),
                    }),
                    'Updated recurring mode'
                  )
                }
                onSaveRecurring={handleSaveRecurring}
                onDeleteRecurring={handleDeleteRecurring}
                onUpdateProfile={handleUpdateProfile}
                onOpenAddWallet={() => setShowAddWallet(true)}
                onToggleWalletClosed={handleToggleWalletClosed}
                onNavigate={handleNavigate}
                onToggleShortAmounts={() =>
                  commitState(
                    (prev) => ({
                      ...prev,
                      profile: { ...prev.profile, short_amounts: !prev.profile.short_amounts },
                    }),
                    'Updated display preference'
                  )
                }
                onToggleRecurring={(id) =>
                  commitState(
                    (prev) => ({
                      ...prev,
                      recurring: prev.recurring.map((r) =>
                        r.id === id ? { ...r, is_active: !r.is_active } : r
                      ),
                    }),
                    'Updated recurring rule'
                  )
                }
                onAddCategory={(cat: CategoryData) =>
                  commitState(
                    (prev) => ({ ...prev, categories: [...prev.categories, cat] }),
                    'Added category'
                  )
                }
                onUpdateCategory={handleUpdateCategory}
                onDeleteCategory={(uuid: string) =>
                  commitState(
                    (prev) => ({
                      ...prev,
                      categories: prev.categories.filter((c) => c.uuid !== uuid),
                    }),
                    'Removed category'
                  )
                }
                accountEmail={authUser?.email ?? null}
                accountName={authUser?.displayName ?? null}
                accountVerified={Boolean(authUser?.emailVerified)}
                cloudStatus={cloudStatus}
                onSyncNow={() => {
                  void handleSyncNow();
                }}
                onSignOut={() => {
                  void handleSignOutAccount();
                }}
                onSwitchToAccount={handleSwitchToAccount}
              />
            )}
          </main>
        </div>
      </div>

      <AddWalletModal
        open={showAddWallet}
        existingCurrencies={state.wallets.map((w) => w.currency_code)}
        onAdd={handleAddWallet}
        onClose={() => setShowAddWallet(false)}
      />

      {showCloudSetupPrompt && (
        <FormModal
          title="Welcome to Khata Cloud"
          subtitle="Choose how to initialize your new private account"
          maxWidth="sm"
          onClose={() => setShowCloudSetupPrompt(false)}
          onSubmit={(e) => {
            e.preventDefault();
            void handleImportDeviceToCloud();
          }}
          footer={
            <>
              <button
                type="button"
                disabled={cloudSetupBusy}
                onClick={() => {
                  void handleStartFreshCloud();
                }}
                className="h-9 rounded-xl border border-white/12 px-4 text-xs font-semibold text-slate-300 transition hover:bg-white/6 hover:text-white disabled:opacity-50"
              >
                Start Fresh
              </button>
              <button
                type="submit"
                disabled={cloudSetupBusy}
                className="h-9 rounded-xl bg-gradient-to-r from-teal-500 to-purple-600 px-4 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
              >
                {cloudSetupBusy ? 'Importing…' : 'Import Device Data'}
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-300 leading-relaxed">
            Your cloud account has no records yet. Would you like to copy the existing wallets and ledger on this device into your private cloud account, or start with a blank workspace?
          </p>
          <p className="text-xs text-slate-400">
            Receipt photos remain on this device and in Google Drive JSON backups.
          </p>
        </FormModal>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center border-t border-white/10 bg-[#0b0d1a]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          className={`flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${
            view === 'home' ? 'text-teal-300' : 'text-slate-400'
          }`}
        >
          <Home className="h-4.5 w-4.5" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavigate('transactions')}
          className={`flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${
            view === 'transactions' ? 'text-teal-300' : 'text-slate-400'
          }`}
        >
          <ArrowLeftRight className="h-4.5 w-4.5" />
          <span>Ledger</span>
        </button>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => handleNavigate('add', { addMode: 'expense' })}
            aria-label="Add transaction"
            className="-mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 via-purple-500 to-pink-500 text-white shadow-xl shadow-purple-900/50"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => handleNavigate('accounts')}
          className={`flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${
            view === 'accounts' ? 'text-teal-300' : 'text-slate-400'
          }`}
        >
          <Building2 className="h-4.5 w-4.5" />
          <span>Banks</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavigate('more')}
          className={`flex flex-col items-center gap-1 py-2.5 text-xs font-semibold ${
            view === 'more' || view === 'audit' || view === 'backups' || view === 'reports' || view === 'savings'
              ? 'text-teal-300'
              : 'text-slate-400'
          }`}
        >
          <Menu className="h-4.5 w-4.5" />
          <span>More</span>
        </button>
      </nav>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="no-print fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/95 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-lg lg:bottom-4">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline Mode — Changes saved locally</span>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-20 right-4 z-50 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-2xl lg:bottom-5 ${
            toast.tone === 'ok'
              ? 'border-emerald-400/30 bg-[#142322] text-emerald-200'
              : 'border-rose-400/30 bg-[#2a151b] text-rose-200'
          }`}
        >
          {toast.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <XCircle className="h-4 w-4 text-rose-400" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
