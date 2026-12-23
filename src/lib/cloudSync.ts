import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AccountData,
  CategoryData,
  ContactData,
  DpsInstallmentData,
  DpsPlanData,
  LoanData,
  ParsedKhataState,
  ProfileCountry,
  RecurringRule,
  SavingsGoalData,
  TransactionData,
  TransferData,
  WalletData,
} from '../types/khata';

const MAX_FETCH = 500;
const MAX_BATCH_OPS = 420;

const clip = (v: string | null | undefined, max: number): string =>
  String(v ?? '').slice(0, max);

const clipOpt = (v: string | null | undefined, max: number): string | null =>
  v === null || v === undefined || v === '' ? null : String(v).slice(0, max);

const sanitizeId = (raw: string): string =>
  raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 128) || 'item';

// Track which document keys already exist in Firestore for this session/user
// so writes cleanly use set(+createdAt) for new docs and update(preserving createdAt) for existing ones.
const knownDocPaths = new Map<string, Set<string>>();

function getKnownSet(uid: string): Set<string> {
  let set = knownDocPaths.get(uid);
  if (!set) {
    set = new Set<string>();
    knownDocPaths.set(uid, set);
  }
  return set;
}

export function clearCloudSyncCache(uid?: string): void {
  if (uid) knownDocPaths.delete(uid);
  else knownDocPaths.clear();
}

export function canWriteCloud(uid: string): boolean {
  const user = auth.currentUser;
  return Boolean(user && user.uid === uid && user.emailVerified);
}

// Payload builders matching firestore.rules field allowlists verbatim
function buildProfilePayload(uid: string, state: ParsedKhataState, override?: { name?: string; email?: string }) {
  return {
    ownerId: uid,
    name: clip((override?.name ?? state.profile.name).trim() || 'Khata User', 120),
    email: clip((override?.email ?? state.profile.email).trim(), 200),
    homeCountry: clip(state.profile.home_country || 'BD', 8),
    workCountry: clip(state.profile.work_country || 'SA', 8),
    shortAmounts: Boolean(state.profile.short_amounts),
    timezone: clip(state.profile.timezone || 'UTC', 80),
    currentWalletUuid: clip(state.currentWalletUuid || state.wallets[0]?.uuid || '', 128),
    recurringSeq: Math.max(0, Math.min(1000000, Math.round(Number(state.recurringSeq) || 0))),
  };
}

function buildWalletPayload(uid: string, w: WalletData, countryName?: string) {
  return {
    ownerId: uid,
    uuid: sanitizeId(w.uuid),
    currency_code: clip(w.currency_code || 'USD', 10),
    opening_balance: clip(w.opening_balance || '0', 40),
    country_code: clip(w.country_code || '', 10),
    country_role: clip(w.country_role || 'home', 30),
    closed: Boolean(w.closed),
    country_name: clipOpt(countryName ?? w.country_code, 100),
  };
}

function buildAccountPayload(uid: string, a: AccountData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(a.uuid),
    wallet_uuid: clip(a.wallet_uuid, 128),
    name: clip(a.name || '', 160),
    bank_name: clip((a.bank_name || 'Bank').trim(), 160),
    account_no: clip(a.account_no || '', 80),
    opening_balance: clip(a.opening_balance || '0', 40),
    is_active: Boolean(a.is_active),
  };
}

function buildCategoryPayload(uid: string, c: CategoryData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(c.uuid),
    type: c.type === 'income' ? 'income' : 'expense',
    name: clip((c.name || 'Category').trim(), 80),
    icon: clip(c.icon || 'tag', 40),
  };
}

function buildContactPayload(uid: string, c: ContactData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(c.uuid),
    name: clip((c.name || 'Contact').trim(), 160),
    company: clipOpt(c.company, 160),
    phone: clipOpt(c.phone, 50),
    email: clipOpt(c.email, 200),
    address: clipOpt(c.address, 300),
    note: clipOpt(c.note, 2000),
    has_photo: Boolean(c.has_photo),
  };
}

function buildTransactionPayload(uid: string, t: TransactionData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(t.uuid),
    wallet_uuid: clip(t.wallet_uuid, 128),
    account_uuid: clipOpt(t.account_uuid, 128),
    type: t.type === 'income' ? 'income' : 'expense',
    amount: clip(t.amount || '0', 40),
    category: clip(t.category || 'Other', 100),
    note: clip(t.note || '', 2000),
    date: clip(t.date || new Date().toISOString().slice(0, 10), 32),
    has_receipt: Boolean(t.has_receipt),
    created_at: clip(t.created_at || new Date().toISOString(), 64),
  };
}

function buildTransferPayload(uid: string, tr: TransferData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(tr.uuid),
    from_wallet_uuid: clip(tr.from_wallet_uuid, 128),
    to_wallet_uuid: clip(tr.to_wallet_uuid, 128),
    from_account_uuid: clipOpt(tr.from_account_uuid, 128),
    to_account_uuid: clipOpt(tr.to_account_uuid, 128),
    from_amount: clip(tr.from_amount || '0', 40),
    to_amount: clip(tr.to_amount || '0', 40),
    fee: clip(tr.fee || '0', 40),
    rate: clip(tr.rate || '1', 40),
    method: clip(tr.method || '', 80),
    reference: clip(tr.reference || '', 160),
    date: clip(tr.date || new Date().toISOString().slice(0, 10), 32),
    note: clip(tr.note || '', 2000),
  };
}

function buildSavingsGoalPayload(uid: string, g: SavingsGoalData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(g.uuid),
    wallet_uuid: clip(g.wallet_uuid, 128),
    name: clip((g.name || 'Goal').trim(), 200),
    target_amount: clip(g.target_amount || '0', 40),
    saved_amount: clip(g.saved_amount || '0', 40),
    target_date: clipOpt(g.target_date, 32),
    note: clip(g.note || '', 2000),
  };
}

function buildDpsPlanPayload(uid: string, p: DpsPlanData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(p.uuid),
    wallet_uuid: clip(p.wallet_uuid, 128),
    name: clip((p.name || 'DPS Plan').trim(), 200),
    monthly_amount: clip(p.monthly_amount || '0', 40),
    months: Math.max(1, Math.min(600, Math.round(Number(p.months) || 12))),
    rate: clip(p.rate || '0', 40),
    start_date: clip(p.start_date || new Date().toISOString().slice(0, 10), 32),
    received_on: clipOpt(p.received_on, 32),
    received_amount: clipOpt(p.received_amount, 40),
    payout_interest: clipOpt(p.payout_interest, 40),
    payout_deduction: clipOpt(p.payout_deduction, 40),
    closed: Boolean(p.closed),
  };
}

function buildDpsInstallmentPayload(uid: string, i: DpsInstallmentData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(i.uuid),
    plan_uuid: clip(i.plan_uuid, 128),
    amount: clip(i.amount || '0', 40),
    date: clip(i.date || new Date().toISOString().slice(0, 10), 32),
    note: clip(i.note || '', 2000),
  };
}

function buildLoanPayload(uid: string, l: LoanData) {
  return {
    ownerId: uid,
    uuid: sanitizeId(l.uuid),
    wallet_uuid: clip(l.wallet_uuid, 128),
    contact_uuid: clipOpt(l.contact_uuid, 128),
    direction: l.direction === 'borrowed' ? 'borrowed' : 'lent',
    amount: clip(l.amount || '0', 40),
    repaid: clip(l.repaid || '0', 40),
    date: clip(l.date || new Date().toISOString().slice(0, 10), 32),
    due_date: clipOpt(l.due_date, 32),
    note: clip(l.note || '', 2000),
    closed: Boolean(l.closed),
  };
}

function buildRecurringPayload(uid: string, r: RecurringRule) {
  const freq = ['daily', 'weekly', 'monthly', 'yearly'].includes(r.frequency)
    ? r.frequency
    : 'monthly';
  return {
    ownerId: uid,
    id: Math.max(0, Math.min(1000000, Math.round(Number(r.id) || 0))),
    wallet_uuid: clip(r.wallet_uuid, 128),
    type: r.type === 'income' ? 'income' : 'expense',
    amount: clip(r.amount || '0', 40),
    category: clip(r.category || 'Other', 100),
    note: clip(r.note || '', 2000),
    frequency: freq,
    mode: r.mode === 'auto' ? 'auto' : 'remind',
    end_date: clipOpt(r.end_date, 32),
    account_uuid: clipOpt(r.account_uuid, 128),
    start_date: clip(r.start_date || new Date().toISOString().slice(0, 10), 32),
    next_date: clip(r.next_date || new Date().toISOString().slice(0, 10), 32),
    is_active: Boolean(r.is_active),
  };
}

type Op =
  | { kind: 'upsert'; path: string; data: Record<string, unknown> }
  | { kind: 'delete'; path: string };

async function commitOps(uid: string, ops: Op[]): Promise<void> {
  if (ops.length === 0 || !canWriteCloud(uid)) return;
  const known = getKnownSet(uid);

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch: WriteBatch = writeBatch(db);
    const newlyCreated: string[] = [];
    const deleted: string[] = [];

    for (const op of chunk) {
      const ref = doc(db, op.path);
      if (op.kind === 'delete') {
        if (known.has(op.path)) {
          batch.delete(ref);
          deleted.push(op.path);
        }
      } else if (known.has(op.path)) {
        const { ownerId: _o, ...rest } = op.data;
        void _o;
        batch.update(ref, { ...rest, updatedAt: serverTimestamp() });
      } else {
        batch.set(ref, {
          ...op.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        newlyCreated.push(op.path);
      }
    }

    try {
      await batch.commit();
      for (const p of newlyCreated) known.add(p);
      for (const p of deleted) known.delete(p);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }
}

export async function loadUserCloudData(uid: string): Promise<ParsedKhataState | null> {
  const userPath = `users/${uid}`;
  const known = getKnownSet(uid);

  let userSnap;
  try {
    userSnap = await getDoc(doc(db, userPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
  if (!userSnap.exists()) return null;

  known.add(userPath);
  const profileDoc = userSnap.data();

  const subNames = [
    'wallets',
    'accounts',
    'categories',
    'contacts',
    'transactions',
    'transfers',
    'savingsGoals',
    'dpsPlans',
    'dpsInstallments',
    'loans',
    'recurring',
  ] as const;

  const snaps = await Promise.all(
    subNames.map(async (name) => {
      const subPath = `${userPath}/${name}`;
      try {
        return await getDocs(
          query(collection(db, userPath, name), where('ownerId', '==', uid), limit(MAX_FETCH))
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, subPath);
      }
    })
  );

  const byName = Object.fromEntries(subNames.map((n, idx) => [n, snaps[idx]]));

  for (const name of subNames) {
    for (const d of byName[name].docs) {
      known.add(`${userPath}/${name}/${d.id}`);
    }
  }

    const walletDocs = byName.wallets.docs.map((d) => d.data());
    if (walletDocs.length === 0) return null;

    const wallets: WalletData[] = walletDocs.map((d) => ({
      uuid: String(d.uuid),
      currency_code: String(d.currency_code || 'USD'),
      opening_balance: String(d.opening_balance || '0'),
      country_code: String(d.country_code || ''),
      country_role: String(d.country_role || 'home'),
      closed: Boolean(d.closed),
    }));

    const countries: ProfileCountry[] = walletDocs.map((d) => ({
      code: String(d.country_code || ''),
      name: String(d.country_name || d.country_code || ''),
      role: String(d.country_role || 'home'),
      currency: String(d.currency_code || 'USD'),
      wallet_uuid: String(d.uuid),
      closed: Boolean(d.closed),
    }));

    const accounts: AccountData[] = byName.accounts.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        wallet_uuid: String(x.wallet_uuid),
        name: String(x.name || ''),
        bank_name: String(x.bank_name || ''),
        account_no: String(x.account_no || ''),
        opening_balance: String(x.opening_balance || '0'),
        is_active: Boolean(x.is_active),
      };
    });

    const categories: CategoryData[] = byName.categories.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        type: x.type === 'income' ? 'income' : 'expense',
        name: String(x.name || ''),
        icon: String(x.icon || 'tag'),
      };
    });

    const contacts: ContactData[] = byName.contacts.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        name: String(x.name || ''),
        company: x.company ?? null,
        phone: x.phone ?? null,
        email: x.email ?? null,
        address: x.address ?? null,
        note: x.note ?? null,
        has_photo: Boolean(x.has_photo),
      };
    });

    const transactions: TransactionData[] = byName.transactions.docs
      .map((d) => {
        const x = d.data();
        return {
          uuid: String(x.uuid),
          wallet_uuid: String(x.wallet_uuid),
          account_uuid: x.account_uuid ?? null,
          type: x.type === 'income' ? ('income' as const) : ('expense' as const),
          amount: String(x.amount || '0'),
          category: String(x.category || 'Other'),
          note: String(x.note || ''),
          date: String(x.date || ''),
          has_receipt: Boolean(x.has_receipt),
          created_at: String(x.created_at || ''),
        };
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

    const transfers: TransferData[] = byName.transfers.docs
      .map((d) => {
        const x = d.data();
        return {
          uuid: String(x.uuid),
          from_wallet_uuid: String(x.from_wallet_uuid),
          to_wallet_uuid: String(x.to_wallet_uuid),
          from_account_uuid: x.from_account_uuid ?? null,
          to_account_uuid: x.to_account_uuid ?? null,
          from_amount: String(x.from_amount || '0'),
          to_amount: String(x.to_amount || '0'),
          fee: String(x.fee || '0'),
          rate: String(x.rate || '1'),
          method: String(x.method || ''),
          reference: String(x.reference || ''),
          date: String(x.date || ''),
          note: String(x.note || ''),
        };
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const savingsGoals: SavingsGoalData[] = byName.savingsGoals.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        wallet_uuid: String(x.wallet_uuid),
        name: String(x.name || ''),
        target_amount: String(x.target_amount || '0'),
        saved_amount: String(x.saved_amount || '0'),
        target_date: x.target_date ?? null,
        note: String(x.note || ''),
      };
    });

    const dpsPlans: DpsPlanData[] = byName.dpsPlans.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        wallet_uuid: String(x.wallet_uuid),
        name: String(x.name || ''),
        monthly_amount: String(x.monthly_amount || '0'),
        months: Number(x.months || 12),
        rate: String(x.rate || '0'),
        start_date: String(x.start_date || ''),
        received_on: x.received_on ?? null,
        received_amount: x.received_amount ?? null,
        payout_interest: x.payout_interest ?? null,
        payout_deduction: x.payout_deduction ?? null,
        closed: Boolean(x.closed),
      };
    });

    const dpsInstallments: DpsInstallmentData[] = byName.dpsInstallments.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        plan_uuid: String(x.plan_uuid),
        amount: String(x.amount || '0'),
        date: String(x.date || ''),
        note: String(x.note || ''),
      };
    });

    const loans: LoanData[] = byName.loans.docs.map((d) => {
      const x = d.data();
      return {
        uuid: String(x.uuid),
        wallet_uuid: String(x.wallet_uuid),
        contact_uuid: x.contact_uuid ?? null,
        direction: x.direction === 'borrowed' ? 'borrowed' : 'lent',
        amount: String(x.amount || '0'),
        repaid: String(x.repaid || '0'),
        date: String(x.date || ''),
        due_date: x.due_date ?? null,
        note: String(x.note || ''),
        closed: Boolean(x.closed),
      };
    });

    const recurring: RecurringRule[] = byName.recurring.docs.map((d) => {
      const x = d.data();
      return {
        id: Number(x.id),
        wallet_uuid: String(x.wallet_uuid),
        type: x.type === 'income' ? 'income' : 'expense',
        amount: String(x.amount || '0'),
        category: String(x.category || 'Other'),
        note: String(x.note || ''),
        frequency: String(x.frequency || 'monthly'),
        mode: x.mode === 'auto' ? 'auto' : 'remind',
        end_date: x.end_date ?? null,
        account_uuid: x.account_uuid ?? null,
        start_date: String(x.start_date || ''),
        next_date: String(x.next_date || ''),
        is_active: Boolean(x.is_active),
      };
    });

    const curUuid = String(profileDoc.currentWalletUuid || '');
    const resolvedWallet =
      wallets.find((w) => w.uuid === curUuid)?.uuid ||
      wallets.find((w) => !w.closed)?.uuid ||
      wallets[0].uuid;

    return {
      meta: {
        kind: 'khata-offline-backup',
        format: 1,
        app_version: 'cloud',
        made_at: new Date().toISOString(),
        name: 'Khata Cloud Sync',
      },
      profile: {
        name: String(profileDoc.name || 'Khata User'),
        email: String(profileDoc.email || ''),
        countries,
        home_country: String(profileDoc.homeCountry || 'BD'),
        work_country: String(profileDoc.workCountry || 'SA'),
        short_amounts: Boolean(profileDoc.shortAmounts),
        timezone: String(profileDoc.timezone || 'UTC'),
      },
      recurring,
      recurringSeq: Number(profileDoc.recurringSeq || 0),
      currentWalletUuid: resolvedWallet,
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
      photos: {},
      avatar: '',
      extraKv: {},
    };
}

export async function pushFullStateToCloud(
  uid: string,
  state: ParsedKhataState,
  override?: { name?: string; email?: string }
): Promise<void> {
  if (!canWriteCloud(uid)) return;
  const userPath = `users/${uid}`;
  const countryMap = Object.fromEntries(state.profile.countries.map((c) => [c.wallet_uuid, c.name]));

  const ops: Op[] = [
    { kind: 'upsert', path: userPath, data: buildProfilePayload(uid, state, override) },
    ...state.wallets.map((w) => ({
      kind: 'upsert' as const,
      path: `${userPath}/wallets/${sanitizeId(w.uuid)}`,
      data: buildWalletPayload(uid, w, countryMap[w.uuid]),
    })),
    ...state.accounts.map((a) => ({
      kind: 'upsert' as const,
      path: `${userPath}/accounts/${sanitizeId(a.uuid)}`,
      data: buildAccountPayload(uid, a),
    })),
    ...state.categories.map((c) => ({
      kind: 'upsert' as const,
      path: `${userPath}/categories/${sanitizeId(c.uuid)}`,
      data: buildCategoryPayload(uid, c),
    })),
    ...state.contacts.map((c) => ({
      kind: 'upsert' as const,
      path: `${userPath}/contacts/${sanitizeId(c.uuid)}`,
      data: buildContactPayload(uid, c),
    })),
    ...state.transactions.map((t) => ({
      kind: 'upsert' as const,
      path: `${userPath}/transactions/${sanitizeId(t.uuid)}`,
      data: buildTransactionPayload(uid, t),
    })),
    ...state.transfers.map((tr) => ({
      kind: 'upsert' as const,
      path: `${userPath}/transfers/${sanitizeId(tr.uuid)}`,
      data: buildTransferPayload(uid, tr),
    })),
    ...state.savingsGoals.map((g) => ({
      kind: 'upsert' as const,
      path: `${userPath}/savingsGoals/${sanitizeId(g.uuid)}`,
      data: buildSavingsGoalPayload(uid, g),
    })),
    ...state.dpsPlans.map((p) => ({
      kind: 'upsert' as const,
      path: `${userPath}/dpsPlans/${sanitizeId(p.uuid)}`,
      data: buildDpsPlanPayload(uid, p),
    })),
    ...state.dpsInstallments.map((i) => ({
      kind: 'upsert' as const,
      path: `${userPath}/dpsInstallments/${sanitizeId(i.uuid)}`,
      data: buildDpsInstallmentPayload(uid, i),
    })),
    ...state.loans.map((l) => ({
      kind: 'upsert' as const,
      path: `${userPath}/loans/${sanitizeId(l.uuid)}`,
      data: buildLoanPayload(uid, l),
    })),
    ...state.recurring.map((r) => ({
      kind: 'upsert' as const,
      path: `${userPath}/recurring/${sanitizeId(String(r.id))}`,
      data: buildRecurringPayload(uid, r),
    })),
  ];

  await commitOps(uid, ops);
}

function diffCollection<T>(
  subPath: string,
  prevItems: T[],
  nextItems: T[],
  getId: (item: T) => string,
  toPayload: (item: T) => Record<string, unknown>,
  ops: Op[]
) {
  const prevMap = new Map<string, string>();
  for (const item of prevItems) {
    const id = sanitizeId(getId(item));
    prevMap.set(id, JSON.stringify(toPayload(item)));
  }
  const nextIds = new Set<string>();
  for (const item of nextItems) {
    const id = sanitizeId(getId(item));
    nextIds.add(id);
    const payload = toPayload(item);
    const serialized = JSON.stringify(payload);
    if (prevMap.get(id) !== serialized) {
      ops.push({ kind: 'upsert', path: `${subPath}/${id}`, data: payload });
    }
  }
  for (const id of prevMap.keys()) {
    if (!nextIds.has(id)) {
      ops.push({ kind: 'delete', path: `${subPath}/${id}` });
    }
  }
}

export async function syncStateDiffToCloud(
  uid: string,
  prev: ParsedKhataState,
  next: ParsedKhataState
): Promise<void> {
  if (!canWriteCloud(uid)) return;
  const userPath = `users/${uid}`;
  const ops: Op[] = [];

  const prevProfile = buildProfilePayload(uid, prev);
  const nextProfile = buildProfilePayload(uid, next);
  if (JSON.stringify(prevProfile) !== JSON.stringify(nextProfile)) {
    ops.push({ kind: 'upsert', path: userPath, data: nextProfile });
  }

  const prevCountryMap = Object.fromEntries(prev.profile.countries.map((c) => [c.wallet_uuid, c.name]));
  const nextCountryMap = Object.fromEntries(next.profile.countries.map((c) => [c.wallet_uuid, c.name]));

  diffCollection(
    `${userPath}/wallets`,
    prev.wallets,
    next.wallets,
    (w) => w.uuid,
    (w) => buildWalletPayload(uid, w, nextCountryMap[w.uuid] ?? prevCountryMap[w.uuid]),
    ops
  );
  diffCollection(`${userPath}/accounts`, prev.accounts, next.accounts, (a) => a.uuid, (a) => buildAccountPayload(uid, a), ops);
  diffCollection(`${userPath}/categories`, prev.categories, next.categories, (c) => c.uuid, (c) => buildCategoryPayload(uid, c), ops);
  diffCollection(`${userPath}/contacts`, prev.contacts, next.contacts, (c) => c.uuid, (c) => buildContactPayload(uid, c), ops);
  diffCollection(`${userPath}/transactions`, prev.transactions, next.transactions, (t) => t.uuid, (t) => buildTransactionPayload(uid, t), ops);
  diffCollection(`${userPath}/transfers`, prev.transfers, next.transfers, (tr) => tr.uuid, (tr) => buildTransferPayload(uid, tr), ops);
  diffCollection(`${userPath}/savingsGoals`, prev.savingsGoals, next.savingsGoals, (g) => g.uuid, (g) => buildSavingsGoalPayload(uid, g), ops);
  diffCollection(`${userPath}/dpsPlans`, prev.dpsPlans, next.dpsPlans, (p) => p.uuid, (p) => buildDpsPlanPayload(uid, p), ops);
  diffCollection(`${userPath}/dpsInstallments`, prev.dpsInstallments, next.dpsInstallments, (i) => i.uuid, (i) => buildDpsInstallmentPayload(uid, i), ops);
  diffCollection(`${userPath}/loans`, prev.loans, next.loans, (l) => l.uuid, (l) => buildLoanPayload(uid, l), ops);
  diffCollection(`${userPath}/recurring`, prev.recurring, next.recurring, (r) => String(r.id), (r) => buildRecurringPayload(uid, r), ops);

  if (ops.length > 0) {
    await commitOps(uid, ops);
  }
}

export function createFreshCloudState(name: string, email: string): ParsedKhataState {
  const walletUuid =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `w_${Date.now()}`;
  return {
    meta: {
      kind: 'khata-offline-backup',
      format: 1,
      app_version: 'cloud',
      made_at: new Date().toISOString(),
      name: 'Khata Workspace',
    },
    profile: {
      name: name || 'Khata User',
      email,
      countries: [
        {
          code: 'BD',
          name: 'Bangladesh',
          role: 'home',
          currency: 'BDT',
          wallet_uuid: walletUuid,
          closed: false,
        },
      ],
      home_country: 'BD',
      work_country: 'SA',
      short_amounts: false,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    },
    recurring: [],
    recurringSeq: 0,
    currentWalletUuid: walletUuid,
    wallets: [
      {
        uuid: walletUuid,
        currency_code: 'BDT',
        opening_balance: '0',
        country_code: 'BD',
        country_role: 'home',
        closed: false,
      },
    ],
    accounts: [],
    categories: [],
    contacts: [],
    transactions: [],
    transfers: [],
    dpsPlans: [],
    dpsInstallments: [],
    loans: [],
    savingsGoals: [],
    photos: {},
    avatar: '',
    extraKv: {},
  };
}
