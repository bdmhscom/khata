import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ContactData,
  DpsInstallmentData,
  DpsPlanData,
  LoanData,
  ParsedKhataState,
  SavingsGoalData,
} from '../types/khata';
import { computeWalletSummary, fmtExact, makeUuid, toNum } from '../lib/khataEngine';
import { ConfirmModal } from './ConfirmModal';
import { ProgressChartItem, SavingsProgressChart } from './SavingsProgressChart';
import {
  FormActions,
  FormField,
  formInputCls,
  FormModal,
  FormSegmented,
  formSelectCls,
  FormSwitch,
  formTextareaCls,
} from './FormPrimitives';

interface SavingsDpsViewProps {
  state: ParsedKhataState;
  onSaveSavingsGoal: (goal: SavingsGoalData, isEdit: boolean) => void;
  onDeleteSavingsGoal: (uuid: string) => void;
  onSaveDpsPlan: (plan: DpsPlanData, isEdit: boolean) => void;
  onDeleteDpsPlan: (uuid: string) => void;
  onSaveDpsInstallment: (inst: DpsInstallmentData, isEdit: boolean) => void;
  onDeleteDpsInstallment: (uuid: string) => void;
  onSaveLoan: (loan: LoanData, isEdit: boolean) => void;
  onDeleteLoan: (uuid: string) => void;
  onSaveContact: (contact: ContactData, isEdit: boolean) => void;
  onDeleteContact: (uuid: string) => void;
  onSelectWallet?: (walletUuid: string) => void;
}

type TabSection = 'overview' | 'savings' | 'dps' | 'loans' | 'contacts';

type PendingDelete =
  | { kind: 'goal'; uuid: string; label: string }
  | { kind: 'dps_plan'; uuid: string; label: string }
  | { kind: 'dps_inst'; uuid: string; label: string }
  | { kind: 'loan'; uuid: string; label: string }
  | { kind: 'contact'; uuid: string; label: string }
  | null;

export const SavingsDpsView: React.FC<SavingsDpsViewProps> = ({
  state,
  onSaveSavingsGoal,
  onDeleteSavingsGoal,
  onSaveDpsPlan,
  onDeleteDpsPlan,
  onSaveDpsInstallment,
  onDeleteDpsInstallment,
  onSaveLoan,
  onDeleteLoan,
  onSaveContact,
  onDeleteContact,
}) => {
  const [section, setSection] = useState<TabSection>('overview');
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const [goalModal, setGoalModal] = useState<SavingsGoalData | null>(null);
  const [goalIsEdit, setGoalIsEdit] = useState(false);

  const [planModal, setPlanModal] = useState<DpsPlanData | null>(null);
  const [planIsEdit, setPlanIsEdit] = useState(false);

  const [instModal, setInstModal] = useState<DpsInstallmentData | null>(null);
  const [instIsEdit, setInstIsEdit] = useState(false);

  const [loanModal, setLoanModal] = useState<LoanData | null>(null);
  const [loanIsEdit, setLoanIsEdit] = useState(false);

  const [contactModal, setContactModal] = useState<ContactData | null>(null);
  const [contactIsEdit, setContactIsEdit] = useState(false);

  const [quickAction, setQuickAction] = useState<
    | { kind: 'deposit'; goal: SavingsGoalData }
    | { kind: 'repay'; loan: LoanData }
    | null
  >(null);
  const [quickAmount, setQuickAmount] = useState('');

  const todayStr = () => new Date().toISOString().slice(0, 10);
  const walletUuid = state.currentWalletUuid;
  const summary = computeWalletSummary(state, walletUuid);
  const cur = summary.wallet.currency_code;
  const walletMap = Object.fromEntries(state.wallets.map((w) => [w.uuid, w.currency_code]));
  const contactMap = Object.fromEntries(state.contacts.map((c) => [c.uuid, c.name]));

  const walletGoals = state.savingsGoals.filter((g) => g.wallet_uuid === walletUuid);
  const walletDpsPlans = state.dpsPlans.filter((p) => p.wallet_uuid === walletUuid);
  const walletLoans = state.loans.filter((l) => l.wallet_uuid === walletUuid);

  const togglePlan = (uuid: string) =>
    setExpandedPlans((prev) => ({ ...prev, [uuid]: !prev[uuid] }));

  const openNewGoal = () => {
    setAddMenuOpen(false);
    setGoalIsEdit(false);
    setGoalModal({
      uuid: makeUuid(),
      wallet_uuid: walletUuid,
      name: '',
      target_amount: '',
      saved_amount: '0.00',
      target_date: null,
      note: '',
    });
  };

  const openNewPlan = () => {
    setAddMenuOpen(false);
    setPlanIsEdit(false);
    setPlanModal({
      uuid: makeUuid(),
      wallet_uuid: walletUuid,
      name: '',
      monthly_amount: '500.00',
      months: 12,
      rate: '0.00',
      start_date: todayStr(),
      received_on: null,
      received_amount: null,
      payout_interest: null,
      payout_deduction: null,
      closed: false,
    });
  };

  const openNewInst = (plan: DpsPlanData) => {
    setInstIsEdit(false);
    setInstModal({
      uuid: makeUuid(),
      plan_uuid: plan.uuid,
      amount: plan.monthly_amount,
      date: todayStr(),
      note: '',
    });
  };

  const openNewLoan = () => {
    setAddMenuOpen(false);
    setLoanIsEdit(false);
    setLoanModal({
      uuid: makeUuid(),
      wallet_uuid: walletUuid,
      contact_uuid: state.contacts[0]?.uuid || null,
      direction: 'lent',
      amount: '',
      repaid: '0.00',
      date: todayStr(),
      due_date: null,
      note: '',
      closed: false,
    });
  };

  const openNewContact = () => {
    setAddMenuOpen(false);
    setContactIsEdit(false);
    setContactModal({
      uuid: makeUuid(),
      name: '',
      company: null,
      phone: null,
      email: null,
      address: null,
      note: null,
      has_photo: false,
    });
  };

  const handlePrimaryAdd = () => {
    if (section === 'savings') openNewGoal();
    else if (section === 'dps') openNewPlan();
    else if (section === 'loans') openNewLoan();
    else if (section === 'contacts') openNewContact();
    else setAddMenuOpen((v) => !v);
  };

  const primaryAddLabel =
    section === 'savings'
      ? 'Goal'
      : section === 'dps'
      ? 'DPS Plan'
      : section === 'loans'
      ? 'Loan'
      : section === 'contacts'
      ? 'Contact'
      : 'Add';

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'goal') onDeleteSavingsGoal(pendingDelete.uuid);
    else if (pendingDelete.kind === 'dps_plan') onDeleteDpsPlan(pendingDelete.uuid);
    else if (pendingDelete.kind === 'dps_inst') onDeleteDpsInstallment(pendingDelete.uuid);
    else if (pendingDelete.kind === 'loan') onDeleteLoan(pendingDelete.uuid);
    else if (pendingDelete.kind === 'contact') onDeleteContact(pendingDelete.uuid);
    setPendingDelete(null);
  };

  const totalSaved = summary.savingsSaved + summary.dpsSaved;

  return (
    <div className="space-y-3">
      {/* Compact single-strip summary */}
      <div className="khata-aurora flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl px-4 py-3 shadow-lg shadow-purple-950/25">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="text-xs font-medium text-white/80 whitespace-nowrap">
            Saved · {cur}
          </span>
          <span className="text-xl font-extrabold text-white tabular-nums tracking-tight whitespace-nowrap">
            {fmtExact(totalSaved, cur)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/90 tabular-nums">
          <button
            type="button"
            onClick={() => setSection('savings')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            Savings <strong className="font-semibold text-white">{fmtExact(summary.savingsSaved, cur)}</strong>
          </button>
          <span aria-hidden="true" className="text-white/40">·</span>
          <button
            type="button"
            onClick={() => setSection('dps')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            DPS <strong className="font-semibold text-white">{fmtExact(summary.dpsSaved, cur)}</strong>
          </button>
          <span aria-hidden="true" className="text-white/40">·</span>
          <button
            type="button"
            onClick={() => setSection('loans')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            Owe <strong className="font-semibold text-white">{fmtExact(summary.loansBorrowedOutstanding, cur)}</strong>
          </button>
          <span aria-hidden="true" className="text-white/40">·</span>
          <button
            type="button"
            onClick={() => setSection('loans')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            Lent <strong className="font-semibold text-white">{fmtExact(summary.loansLentOutstanding, cur)}</strong>
          </button>
        </div>
      </div>

      {/* Compact single-row filter tabs + contextual Add button */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#121424] p-0.5">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'savings', label: `Savings ${walletGoals.length}` },
            { id: 'dps', label: `DPS ${walletDpsPlans.length}` },
            { id: 'loans', label: `Loans ${walletLoans.length}` },
            { id: 'contacts', label: `Contacts ${state.contacts.length}` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id as TabSection);
                setAddMenuOpen(false);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                section === item.id ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={handlePrimaryAdd}
            className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 transition whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{primaryAddLabel}</span>
          </button>
          {addMenuOpen && section === 'overview' && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setAddMenuOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 top-full z-30 mt-1.5 w-40 overflow-hidden rounded-xl border border-white/12 bg-[#141729] py-1 shadow-xl">
                <button
                  type="button"
                  onClick={openNewGoal}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/8"
                >
                  <span>Savings Goal</span>
                  <Plus className="h-3 w-3 text-teal-400" />
                </button>
                <button
                  type="button"
                  onClick={openNewPlan}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/8"
                >
                  <span>DPS Plan</span>
                  <Plus className="h-3 w-3 text-amber-400" />
                </button>
                <button
                  type="button"
                  onClick={openNewLoan}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/8"
                >
                  <span>Loan / Borrow</span>
                  <Plus className="h-3 w-3 text-violet-400" />
                </button>
                <button
                  type="button"
                  onClick={openNewContact}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/8"
                >
                  <span>Contact</span>
                  <Plus className="h-3 w-3 text-indigo-400" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* INTERACTIVE COMPLETION PROGRESS CHART (active wallet only) */}
      {(section === 'overview' || section === 'savings' || section === 'dps') && (
        <SavingsProgressChart
          currency={cur}
          goals={walletGoals}
          dpsPlans={walletDpsPlans}
          dpsInstallments={state.dpsInstallments}
          mode={section}
          onJumpToItem={(item: ProgressChartItem) => {
            if (item.kind === 'savings') {
              setSection('savings');
            } else {
              const uuid = item.id.slice(4);
              setExpandedPlans((prev) => ({ ...prev, [uuid]: true }));
              setSection('dps');
            }
          }}
          onQuickAdd={(item: ProgressChartItem) => {
            if (item.kind === 'savings') {
              const g = walletGoals.find((x) => `savings:${x.uuid}` === item.id);
              if (g) {
                setQuickAmount('');
                setQuickAction({ kind: 'deposit', goal: g });
              }
            } else {
              const p = walletDpsPlans.find((x) => `dps:${x.uuid}` === item.id);
              if (p) openNewInst(p);
            }
          }}
        />
      )}

      {/* COMPACT OVERVIEW SUMMARY (no full record lists) */}
      {section === 'overview' && (
        <section className="rounded-2xl border border-white/8 bg-[#121424] divide-y divide-white/6 overflow-hidden">
          {[
            {
              id: 'savings' as TabSection,
              title: 'Savings Goals',
              meta: `${walletGoals.length} goal${walletGoals.length === 1 ? '' : 's'} in ${cur}`,
              value: fmtExact(summary.savingsSaved, cur),
              valueCls: 'text-teal-300',
              onAdd: openNewGoal,
            },
            {
              id: 'dps' as TabSection,
              title: 'DPS Plans',
              meta: `${walletDpsPlans.filter((p) => !p.closed).length} active · ${walletDpsPlans.length} total in ${cur}`,
              value: fmtExact(summary.dpsSaved, cur),
              valueCls: 'text-amber-300',
              onAdd: openNewPlan,
            },
            {
              id: 'loans' as TabSection,
              title: 'Loans & Borrow',
              meta: `Owe ${fmtExact(summary.loansBorrowedOutstanding, cur)} · Lent ${fmtExact(summary.loansLentOutstanding, cur)}`,
              value: `${walletLoans.filter((l) => !l.closed).length} open`,
              valueCls: 'text-violet-300',
              onAdd: openNewLoan,
            },
            {
              id: 'contacts' as TabSection,
              title: 'Contacts',
              meta: 'Shared people & companies',
              value: `${state.contacts.length}`,
              valueCls: 'text-slate-200',
              onAdd: openNewContact,
            },
          ].map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/[0.03] transition"
            >
              <button
                type="button"
                onClick={() => setSection(row.id)}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{row.title}</p>
                  <p className="truncate text-xs text-slate-400 tabular-nums">{row.meta}</p>
                </div>
                <span className={`text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${row.valueCls}`}>
                  {row.value}
                </span>
              </button>
              <button
                type="button"
                onClick={row.onAdd}
                className="rounded-md border border-white/10 p-1 text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
                aria-label={`Add ${row.title}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </section>
      )}

      {/* SAVINGS GOALS */}
      {section === 'savings' && (
        <section className="rounded-2xl border border-white/8 bg-[#121424] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/6 px-3.5 py-2">
            <h3 className="text-xs font-semibold text-slate-200">
              Savings Goals <span className="font-normal text-slate-500">· {walletGoals.length}</span>
            </h3>
            <button
              type="button"
              onClick={openNewGoal}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 whitespace-nowrap"
            >
              + Goal
            </button>
          </div>
          {walletGoals.length === 0 ? (
            <p className="px-3.5 py-3 text-xs text-slate-500">
              No savings goals in {cur}.
            </p>
          ) : (
            <div className="divide-y divide-white/6">
              {walletGoals.map((g) => {
                const saved = toNum(g.saved_amount);
                const target = toNum(g.target_amount);
                const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
                return (
                  <div key={g.uuid} className="px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{g.name}</p>
                          {g.target_date && (
                            <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                              Due {g.target_date}
                            </span>
                          )}
                        </div>
                        {g.note && (
                          <p className="truncate text-xs text-slate-500">{g.note}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-semibold text-teal-300 tabular-nums whitespace-nowrap">
                          {fmtExact(saved, cur)}
                          <span className="font-normal text-slate-500"> / {fmtExact(target, cur)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAmount('');
                            setQuickAction({ kind: 'deposit', goal: g });
                          }}
                          className="rounded-md bg-teal-600/20 px-2 py-1 text-xs font-semibold text-teal-200 hover:bg-teal-600/35 whitespace-nowrap"
                        >
                          + Dep
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGoalIsEdit(true);
                            setGoalModal({ ...g });
                          }}
                          className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                          aria-label={`Edit ${g.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete({ kind: 'goal', uuid: g.uuid, label: g.name })}
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          aria-label={`Delete ${g.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/8">
                        <div className="h-full rounded-full bg-teal-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums w-10 text-right">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* DPS PLANS */}
      {section === 'dps' && (
        <section className="rounded-2xl border border-white/8 bg-[#121424] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/6 px-3.5 py-2">
            <h3 className="text-xs font-semibold text-slate-200">
              DPS Plans <span className="font-normal text-slate-500">· {walletDpsPlans.length}</span>
            </h3>
            <button
              type="button"
              onClick={openNewPlan}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap"
            >
              + DPS
            </button>
          </div>
          {walletDpsPlans.length === 0 ? (
            <p className="px-3.5 py-3 text-xs text-slate-500">
              No DPS plans in {cur}.
            </p>
          ) : (
            <div className="divide-y divide-white/6">
              {walletDpsPlans.map((plan) => {
                const pCur = walletMap[plan.wallet_uuid] || cur;
                const insts = state.dpsInstallments
                  .filter((i) => i.plan_uuid === plan.uuid)
                  .sort((a, b) => b.date.localeCompare(a.date));
                const paid = insts.reduce((s, i) => s + toNum(i.amount), 0);
                const target = toNum(plan.monthly_amount) * plan.months;
                const pct = target > 0 ? Math.min(100, (paid / target) * 100) : 0;
                const isOpen = section === 'dps' ? expandedPlans[plan.uuid] !== false : !!expandedPlans[plan.uuid];

                return (
                  <div key={plan.uuid}>
                    <div className="px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => togglePlan(plan.uuid)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-baseline gap-2 min-w-0">
                            <p className="truncate text-sm font-semibold text-white">{plan.name}</p>
                            <span className={`text-xs font-medium shrink-0 ${plan.closed ? 'text-slate-500' : 'text-emerald-400'}`}>
                              {plan.closed ? 'closed' : 'open'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 tabular-nums truncate">
                            {fmtExact(toNum(plan.monthly_amount), pCur)}/mo × {plan.months} · {insts.length}/{plan.months} paid · Started {plan.start_date}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <span className="hidden sm:inline text-xs font-semibold text-amber-300 tabular-nums mr-1 whitespace-nowrap">
                            {fmtExact(paid, pCur)}
                            <span className="font-normal text-slate-500"> / {fmtExact(target, pCur)}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => openNewInst(plan)}
                            className="rounded-md bg-amber-600/25 px-2 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-600/40 whitespace-nowrap"
                          >
                            + Inst
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPlanIsEdit(true);
                              setPlanModal({ ...plan });
                            }}
                            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                            aria-label={`Edit ${plan.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: 'dps_plan',
                                uuid: plan.uuid,
                                label: `${plan.name} (${insts.length} installment(s))`,
                              })
                            }
                            className="rounded-md p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            aria-label={`Delete ${plan.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePlan(plan.uuid)}
                            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                            aria-label={isOpen ? 'Collapse installments' : 'Expand installments'}
                          >
                            {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/8">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="sm:hidden text-xs font-medium text-amber-300 tabular-nums whitespace-nowrap">
                          {fmtExact(paid, pCur)}/{fmtExact(target, pCur)}
                        </span>
                        <span className="text-xs text-slate-400 tabular-nums w-10 text-right">
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-white/6 bg-black/15 divide-y divide-white/5">
                        {insts.length === 0 ? (
                          <p className="px-4 py-2 text-xs text-slate-500">No installments yet.</p>
                        ) : (
                          insts.map((inst) => (
                            <div
                              key={inst.uuid}
                              className="flex items-center justify-between gap-2 px-4 py-1.5"
                            >
                              <div className="min-w-0 flex-1 flex items-baseline gap-2">
                                <span className="text-xs font-medium text-slate-300 tabular-nums whitespace-nowrap shrink-0">
                                  {inst.date}
                                </span>
                                {inst.note && (
                                  <span className="truncate text-xs text-slate-500">
                                    {inst.note}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-xs font-semibold text-emerald-400 tabular-nums mr-1">
                                  +{fmtExact(toNum(inst.amount), pCur)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInstIsEdit(true);
                                    setInstModal({ ...inst });
                                  }}
                                  className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                                  aria-label="Edit installment"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingDelete({
                                      kind: 'dps_inst',
                                      uuid: inst.uuid,
                                      label: `${inst.date} · ${fmtExact(toNum(inst.amount), pCur)}`,
                                    })
                                  }
                                  className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                                  aria-label="Delete installment"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* LOANS */}
      {section === 'loans' && (
        <section className="rounded-2xl border border-white/8 bg-[#121424] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/6 px-3.5 py-2">
            <h3 className="text-xs font-semibold text-slate-200">
              Loans & Borrow <span className="font-normal text-slate-500">· {walletLoans.length}</span>
            </h3>
            <button
              type="button"
              onClick={openNewLoan}
              className="text-xs font-medium text-violet-400 hover:text-violet-300 whitespace-nowrap"
            >
              + Loan
            </button>
          </div>
          {walletLoans.length === 0 ? (
            <p className="px-3.5 py-3 text-xs text-slate-500">
              No loan records in {cur}.
            </p>
          ) : (
            <div className="divide-y divide-white/6">
              {walletLoans.map((l) => {
                const total = toNum(l.amount);
                const repaid = toNum(l.repaid);
                const remaining = Math.max(0, total - repaid);
                const pct = total > 0 ? Math.min(100, (repaid / total) * 100) : 0;
                const who = l.contact_uuid ? contactMap[l.contact_uuid] || 'Unknown' : 'No contact';

                return (
                  <div key={l.uuid} className="px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{who}</p>
                          <span
                            className={`text-xs font-medium shrink-0 ${
                              l.closed
                                ? 'text-slate-500'
                                : l.direction === 'lent'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {l.closed ? 'settled' : l.direction === 'lent' ? 'lent' : 'borrowed'}
                          </span>
                        </div>
                        <p className="truncate text-xs text-slate-500 tabular-nums">
                          {l.date}
                          {l.due_date ? ` · Due ${l.due_date}` : ''}
                          {l.note ? ` · ${l.note}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-semibold text-white tabular-nums whitespace-nowrap">
                          {fmtExact(remaining, cur)}
                          <span className="hidden sm:inline font-normal text-slate-500">
                            {' '}left / {fmtExact(total, cur)}
                          </span>
                        </span>
                        {!l.closed && remaining > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuickAmount(remaining.toFixed(2));
                              setQuickAction({ kind: 'repay', loan: l });
                            }}
                            className="rounded-md bg-violet-600/25 px-2 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-600/40 whitespace-nowrap"
                          >
                            Repay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setLoanIsEdit(true);
                            setLoanModal({ ...l });
                          }}
                          className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                          aria-label={`Edit loan with ${who}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              kind: 'loan',
                              uuid: l.uuid,
                              label: `${l.direction} ${fmtExact(total, cur)} (${who})`,
                            })
                          }
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          aria-label={`Delete loan with ${who}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/8">
                        <div className="h-full rounded-full bg-violet-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums w-10 text-right">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* CONTACTS */}
      {section === 'contacts' && (
        <section className="rounded-2xl border border-white/8 bg-[#121424] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/6 px-3.5 py-2">
            <h3 className="text-xs font-semibold text-slate-200">
              Contacts <span className="font-normal text-slate-500">· {state.contacts.length}</span>
            </h3>
            <button
              type="button"
              onClick={openNewContact}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
            >
              + Contact
            </button>
          </div>
          {state.contacts.length === 0 ? (
            <p className="px-3.5 py-3 text-xs text-slate-500">No contacts yet.</p>
          ) : (
            <div className="divide-y divide-white/6">
              {state.contacts.map((c) => {
                const details = [c.company, c.phone, c.email, c.address].filter(Boolean).join(' · ');
                return (
                  <div
                    key={c.uuid}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-xs font-bold text-indigo-200">
                        {c.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{c.name}</p>
                        {(details || c.note) && (
                          <p className="truncate text-xs text-slate-400">
                            {details || c.note}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setContactIsEdit(true);
                          setContactModal({ ...c });
                        }}
                        className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                        aria-label={`Edit ${c.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: 'contact', uuid: c.uuid, label: c.name })}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                        aria-label={`Delete ${c.name}`}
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
      )}

      {/* SAVINGS GOAL MODAL */}
      {goalModal && (
        <FormModal
          title={goalIsEdit ? 'Edit Savings Goal' : 'New Savings Goal'}
          subtitle={`${cur} wallet`}
          maxWidth="sm"
          onClose={() => setGoalModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (!goalModal.name.trim()) return;
            onSaveSavingsGoal(
              {
                ...goalModal,
                name: goalModal.name.trim(),
                target_amount: toNum(goalModal.target_amount).toFixed(2),
                saved_amount: toNum(goalModal.saved_amount).toFixed(2),
              },
              goalIsEdit
            );
            setGoalModal(null);
          }}
          footer={<FormActions onCancel={() => setGoalModal(null)} submitLabel="Save Goal" tone="teal" />}
        >
          <FormField label="Goal Name" required>
            <input
              type="text"
              required
              value={goalModal.name}
              onChange={(e) => setGoalModal({ ...goalModal, name: e.target.value })}
              placeholder="e.g. Emergency Fund"
              className={formInputCls}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Target (${cur})`} required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={goalModal.target_amount}
                onChange={(e) => setGoalModal({ ...goalModal, target_amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label={`Saved (${cur})`}>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={goalModal.saved_amount}
                onChange={(e) => setGoalModal({ ...goalModal, saved_amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Target Date" hint="Optional">
              <input
                type="date"
                value={goalModal.target_date || ''}
                onChange={(e) => setGoalModal({ ...goalModal, target_date: e.target.value || null })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Note" hint="Optional">
              <input
                type="text"
                value={goalModal.note}
                onChange={(e) => setGoalModal({ ...goalModal, note: e.target.value })}
                className={formInputCls}
              />
            </FormField>
          </div>
        </FormModal>
      )}

      {/* DPS PLAN MODAL */}
      {planModal && (
        <FormModal
          title={planIsEdit ? 'Edit DPS Plan' : 'New DPS Plan'}
          subtitle="Recurring monthly deposit plan"
          maxWidth="sm"
          onClose={() => setPlanModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (!planModal.name.trim()) return;
            onSaveDpsPlan(
              {
                ...planModal,
                name: planModal.name.trim(),
                monthly_amount: toNum(planModal.monthly_amount).toFixed(2),
                months: Math.max(1, Number(planModal.months) || 1),
                rate: toNum(planModal.rate).toFixed(2),
              },
              planIsEdit
            );
            setPlanModal(null);
          }}
          footer={<FormActions onCancel={() => setPlanModal(null)} submitLabel="Save Plan" tone="amber" />}
        >
          <FormField label="Plan Name" required>
            <input
              type="text"
              required
              value={planModal.name}
              onChange={(e) => setPlanModal({ ...planModal, name: e.target.value })}
              placeholder="e.g. Monthly Committee"
              className={formInputCls}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Monthly Amount" required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={planModal.monthly_amount}
                onChange={(e) => setPlanModal({ ...planModal, monthly_amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Months" required>
              <input
                type="number"
                min={1}
                required
                value={planModal.months}
                onChange={(e) => setPlanModal({ ...planModal, months: Number(e.target.value) })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Start Date" required>
              <input
                type="date"
                required
                value={planModal.start_date}
                onChange={(e) => setPlanModal({ ...planModal, start_date: e.target.value })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Wallet">
              <select
                value={planModal.wallet_uuid}
                onChange={(e) => setPlanModal({ ...planModal, wallet_uuid: e.target.value })}
                className={formSelectCls}
              >
                {state.wallets.map((w) => (
                  <option key={w.uuid} value={w.uuid}>{w.currency_code} Wallet</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormSwitch
            label="Mark plan as closed / matured"
            checked={planModal.closed}
            accent="amber"
            onChange={(closed) => setPlanModal({ ...planModal, closed })}
          />
        </FormModal>
      )}

      {/* DPS INSTALLMENT MODAL */}
      {instModal && (
        <FormModal
          title={instIsEdit ? 'Edit Installment' : 'Record Installment'}
          subtitle="Added directly to DPS total"
          maxWidth="sm"
          onClose={() => setInstModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (toNum(instModal.amount) <= 0) return;
            onSaveDpsInstallment(
              { ...instModal, amount: toNum(instModal.amount).toFixed(2), note: instModal.note.trim() },
              instIsEdit
            );
            setInstModal(null);
          }}
          footer={<FormActions onCancel={() => setInstModal(null)} submitLabel="Save" tone="amber" />}
        >
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Amount" required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={instModal.amount}
                onChange={(e) => setInstModal({ ...instModal, amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Date" required>
              <input
                type="date"
                required
                value={instModal.date}
                onChange={(e) => setInstModal({ ...instModal, date: e.target.value })}
                className={formInputCls}
              />
            </FormField>
          </div>
          <FormField label="Note / Reference" hint="Optional">
            <textarea
              rows={2}
              value={instModal.note}
              onChange={(e) => setInstModal({ ...instModal, note: e.target.value })}
              className={formTextareaCls}
            />
          </FormField>
        </FormModal>
      )}

      {/* LOAN MODAL */}
      {loanModal && (
        <FormModal
          title={loanIsEdit ? 'Edit Loan' : 'Add Loan / Borrow'}
          subtitle={`${cur} wallet`}
          maxWidth="sm"
          onClose={() => setLoanModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (toNum(loanModal.amount) <= 0) return;
            onSaveLoan(
              {
                ...loanModal,
                amount: toNum(loanModal.amount).toFixed(2),
                repaid: toNum(loanModal.repaid).toFixed(2),
                note: loanModal.note.trim(),
              },
              loanIsEdit
            );
            setLoanModal(null);
          }}
          footer={<FormActions onCancel={() => setLoanModal(null)} submitLabel="Save Loan" tone="violet" />}
        >
          <FormSegmented
            value={loanModal.direction}
            onChange={(direction) => setLoanModal({ ...loanModal, direction })}
            options={[
              { value: 'lent', label: 'You lent', activeClass: 'bg-emerald-600' },
              { value: 'borrowed', label: 'You borrowed', activeClass: 'bg-rose-600' },
            ]}
          />
          <FormField label="Contact">
            <select
              value={loanModal.contact_uuid || ''}
              onChange={(e) => setLoanModal({ ...loanModal, contact_uuid: e.target.value || null })}
              className={formSelectCls}
            >
              <option value="">No contact selected</option>
              {state.contacts.map((c) => (
                <option key={c.uuid} value={c.uuid}>{c.name}{c.company ? ` (${c.company})` : ''}</option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Amount (${cur})`} required>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={loanModal.amount}
                onChange={(e) => setLoanModal({ ...loanModal, amount: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label={`Repaid (${cur})`}>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                value={loanModal.repaid}
                onChange={(e) => setLoanModal({ ...loanModal, repaid: e.target.value })}
                className={`${formInputCls} tabular-nums`}
              />
            </FormField>
            <FormField label="Date" required>
              <input
                type="date"
                required
                value={loanModal.date}
                onChange={(e) => setLoanModal({ ...loanModal, date: e.target.value })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Due Date" hint="Optional">
              <input
                type="date"
                value={loanModal.due_date || ''}
                onChange={(e) => setLoanModal({ ...loanModal, due_date: e.target.value || null })}
                className={formInputCls}
              />
            </FormField>
          </div>
          <FormField label="Note" hint="Optional">
            <input
              type="text"
              value={loanModal.note}
              onChange={(e) => setLoanModal({ ...loanModal, note: e.target.value })}
              className={formInputCls}
            />
          </FormField>
          <FormSwitch
            label="Mark as settled / closed"
            checked={loanModal.closed}
            accent="violet"
            onChange={(closed) => setLoanModal({ ...loanModal, closed })}
          />
        </FormModal>
      )}

      {/* CONTACT MODAL */}
      {contactModal && (
        <FormModal
          title={contactIsEdit ? 'Edit Contact' : 'New Contact'}
          subtitle="Shared across all currency wallets"
          maxWidth="sm"
          onClose={() => setContactModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (!contactModal.name.trim()) return;
            onSaveContact(
              {
                ...contactModal,
                name: contactModal.name.trim(),
                company: contactModal.company?.trim() || null,
                phone: contactModal.phone?.trim() || null,
                email: contactModal.email?.trim() || null,
                address: contactModal.address?.trim() || null,
                note: contactModal.note?.trim() || null,
              },
              contactIsEdit
            );
            setContactModal(null);
          }}
          footer={<FormActions onCancel={() => setContactModal(null)} submitLabel="Save Contact" tone="indigo" />}
        >
          <FormField label="Name" required>
            <input
              type="text"
              required
              value={contactModal.name}
              onChange={(e) => setContactModal({ ...contactModal, name: e.target.value })}
              className={formInputCls}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Phone">
              <input
                type="text"
                value={contactModal.phone || ''}
                onChange={(e) => setContactModal({ ...contactModal, phone: e.target.value })}
                className={`${formInputCls} font-mono`}
              />
            </FormField>
            <FormField label="Company">
              <input
                type="text"
                value={contactModal.company || ''}
                onChange={(e) => setContactModal({ ...contactModal, company: e.target.value })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Email">
              <input
                type="email"
                value={contactModal.email || ''}
                onChange={(e) => setContactModal({ ...contactModal, email: e.target.value })}
                className={formInputCls}
              />
            </FormField>
            <FormField label="Address">
              <input
                type="text"
                value={contactModal.address || ''}
                onChange={(e) => setContactModal({ ...contactModal, address: e.target.value })}
                className={formInputCls}
              />
            </FormField>
          </div>
          <FormField label="Note" hint="Optional">
            <input
              type="text"
              value={contactModal.note || ''}
              onChange={(e) => setContactModal({ ...contactModal, note: e.target.value })}
              className={formInputCls}
            />
          </FormField>
        </FormModal>
      )}

      {/* QUICK DEPOSIT / REPAY MODAL */}
      {quickAction && (
        <FormModal
          title={quickAction.kind === 'deposit' ? 'Add Deposit' : 'Record Repayment'}
          subtitle={
            quickAction.kind === 'deposit'
              ? `${quickAction.goal.name} · saved ${fmtExact(toNum(quickAction.goal.saved_amount), cur)}`
              : `Remaining ${fmtExact(Math.max(0, toNum(quickAction.loan.amount) - toNum(quickAction.loan.repaid)), cur)}`
          }
          maxWidth="xs"
          onClose={() => setQuickAction(null)}
          onSubmit={(e) => {
            e.preventDefault();
            const addAmt = toNum(quickAmount);
            if (addAmt <= 0) return;
            if (quickAction.kind === 'deposit') {
              const nextSaved = toNum(quickAction.goal.saved_amount) + addAmt;
              onSaveSavingsGoal(
                { ...quickAction.goal, saved_amount: nextSaved.toFixed(2) },
                true
              );
            } else {
              const total = toNum(quickAction.loan.amount);
              const nextRepaid = Math.min(total, toNum(quickAction.loan.repaid) + addAmt);
              onSaveLoan(
                {
                  ...quickAction.loan,
                  repaid: nextRepaid.toFixed(2),
                  closed: nextRepaid >= total - 0.001,
                },
                true
              );
            }
            setQuickAction(null);
            setQuickAmount('');
          }}
          footer={
            <FormActions
              onCancel={() => setQuickAction(null)}
              submitLabel="Save"
              tone={quickAction.kind === 'deposit' ? 'teal' : 'violet'}
            />
          }
        >
          <FormField label={`Amount (${cur})`} required>
            <input
              type="number"
              step="0.01"
              min="0.01"
              inputMode="decimal"
              required
              value={quickAmount}
              onChange={(e) => setQuickAmount(e.target.value)}
              className={`${formInputCls} font-bold tabular-nums`}
            />
          </FormField>
        </FormModal>
      )}

      <ConfirmModal
        open={pendingDelete !== null}
        danger
        title="Delete record?"
        description={
          pendingDelete
            ? `Permanently delete "${pendingDelete.label}" from your offline Khata data?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
