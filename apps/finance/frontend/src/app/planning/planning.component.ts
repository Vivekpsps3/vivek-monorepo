import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, auditTime, finalize, takeUntil } from 'rxjs';
import { formatEstimate as formatEstimateMoney, formatStoredMoney } from '../shared/stored-money';
import { FinanceDataChange, FinanceService } from '../services/finance.service';
import { PlanningService } from '../services/planning.service';
import { ConfirmService, ToastService, failureCopy } from '@vivek/ui';
import {
  DEFAULT_MC_ASSUMPTIONS,
  MC_FAN_PATHS_PERSIST_MAX,
  MC_HORIZON_MAX,
  MC_SEED_MAX,
  MC_N_PATHS_MIN,
  MC_N_PATHS_MAX,
  PLANNING_DISCLAIMER,
  PlanningCashflowEvent,
  PlanningCheckpoint,
  PlanningInputsPreview,
  PlanningToolId,
  PlanningProfile,
  PlanningRun,
  ProfilePayload,
  SpendingComponents,
} from '../models/planning.model';
import { McChartData } from './monte-carlo-fan-chart.component';
import { PlanningResultsComponent } from './planning-results.component';
import {
  UiButtonComponent,
  UiCardComponent,
  UiEmptyStateComponent,
  UiPageHeaderComponent,
  UiSkeletonComponent,
} from '@vivek/ui';
import {
  EvidenceCard,
  evidenceKindLabel,
  planningEvidenceCards,
} from '../utils/evidence-labels.util';
import { BankAccountRecord, ImportReceipt, Transaction } from '../models/transaction.model';
import {
  buildSpendingSuggestion,
  lastThreeCompletedMonths,
  spendingCategories,
} from '../utils/planning-spending.util';
import { inferredPortfolioAllocation } from '../utils/planning-allocation.util';
import { PlanningQuickToolsComponent } from './planning-quick-tools.component';
import { PlanningToolIndexComponent } from './planning-tool-index.component';
import { PlanningWorkflow } from './planning-workflow';
import {
  cleanPlanningCheckpoints,
  cleanPlanningEvents,
  normalizePlanningAssumptions,
  restorePlanningProfilePayload,
} from './planning-assumptions.util';
import { bindLockSnapshots } from '../crypto/lock-finance';
import { spendingModeInference } from './spending-mode';
import {
  clearPlanningDrafts,
  readSimulationDraft,
  readSpendingSelection,
  retainPlanningDraftsUntilLock,
  writeSpendingSelection,
  writeSimulationDraft,
} from './planning-session';
import {
  dateWarnings as dateWarningsFor,
  formatPlanningPct,
  planningFactsCopy,
  planningSourceLabel,
  spendingBasisSentence as spendingBasisSentenceFor,
  type DateWarning,
  type PlanningFactsCopy,
} from './planning-copy';
import { focusErrorSummary } from '../shared/form-validation';
import { AppDatePipe } from '@vivek/ui';

@Component({
  selector: 'app-planning',
  standalone: true,
  imports: [
    AppDatePipe,
    CommonModule,
    FormsModule,
    RouterLink,
    UiPageHeaderComponent,
    UiCardComponent,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiSkeletonComponent,
    PlanningQuickToolsComponent,
    PlanningResultsComponent,
    PlanningToolIndexComponent,
  ],
  templateUrl: './planning.component.html',
  styleUrl: './planning.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanningComponent implements OnInit, OnChanges, OnDestroy {
  @Input() embedded = false;
  @Input() tool: PlanningToolId = 'overview';
  readonly disclaimer = PLANNING_DISCLAIMER;
  readonly evidenceKindLabel = evidenceKindLabel;
  activeTool: PlanningToolId = 'overview';

  loading = true;
  running = false;
  error: string | null = null;

  get hasPlanningInputs(): boolean {
    const inputs = this.inputs;
    if (!inputs) return false;
    return inputs.net_worth_total !== 0
      || inputs.net_worth_portfolio !== 0
      || inputs.avg_monthly_income !== 0
      || (inputs.recurring_annual_spending ?? 0) !== 0
      || inputs.asset_count > 0
      || inputs.debt_count > 0
      || inputs.holding_count > 0
      || inputs.active_job_count > 0
      || inputs.active_bill_count > 0
      || inputs.active_subscription_count > 0;
  }

  goToEmptyAction(kind: 'balance' | 'pay'): void {
    if (kind === 'balance') {
      void this.router?.navigate(['/finance/have']);
    } else {
      void this.router?.navigate(['/finance/pay']);
    }
  }

  inputs: PlanningInputsPreview | null = null;
  assumptions: ProfilePayload = structuredClone(DEFAULT_MC_ASSUMPTIONS);

  useTxSpending = true;
  spendingMode: 'recurring' | 'components' | 'manual' = 'recurring';
  /** Category amounts count only after the user edits them or saves that mode. */
  private spendingComponentsChosen = false;
  useTxIncome = true;
  useNetCashflowOverride = false;
  useInferredAllocation = true;
  useLedgerStartingNetWorth = true;
  startingNetWorth: number | null = null;

  readonly mcHorizonMax = MC_HORIZON_MAX;
  readonly mcSeedMax = MC_SEED_MAX;
  readonly mcNPathsMin = MC_N_PATHS_MIN;
  readonly mcNPathsMax = MC_N_PATHS_MAX;
  readonly mcFanPathsPersistMax = MC_FAN_PATHS_PERSIST_MAX;

  horizonYears = 30;
  nPaths = 500;
  seed = 1;

  get evidenceCards(): EvidenceCard[] {
    return planningEvidenceCards({
      usesLedgerNetWorth: this.useLedgerStartingNetWorth,
      usesRecurringSpending: this.useTxSpending,
      usesRecurringIncome: this.useTxIncome,
      horizonYears: this.horizonYears,
      nPaths: this.nPaths,
    });
  }

  lastRun: PlanningRun | null = null;
  baselineRun: PlanningRun | null = null;
  scenarioRun: PlanningRun | null = null;
  chartData: McChartData | null = null;
  private lastRunFingerprint: string | null = null;
  private failedRunFingerprint: string | null = null;
  private factsChangedMessage = '';
  sourceRefreshError: string | null = null;

  spendingTransactions: Transaction[] = [];
  spendingReceipts: ImportReceipt[] = [];
  spendingAccounts: BankAccountRecord[] = [];
  selectedSpendingAccountKeys: string[] = [];
  selectedSpendingCategories: string[] = [];
  excludedRecurringTransactionIds: number[] = [];
  acceptingSpendingSuggestion = false;

  profiles: PlanningProfile[] = [];
  selectedProfileId: number | null = null;
  savedInputName = '';
  savedInputError = '';
  /** Load/save/delete failure for the Saved inputs card (F23): rendered in
   * the card as an alert, never as the page-level error. */
  savedInputsError: string | null = null;
  savingProfile = false;

  private destroy$ = new Subject<void>();
  private inputRefreshRequest = 0;
  private financeChangeVersion = 0;
  private simulationClosed = false;
  private releaseDraftLock: (() => void) | null = null;
  readonly workflow: PlanningWorkflow;

  private readonly router = inject(Router, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });

  constructor(
    private planning: PlanningService,
    private confirm: ConfirmService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    private finance: FinanceService,
  ) {
    this.workflow = new PlanningWorkflow(this.planning);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tool']) this.activeTool = this.validTool(this.tool);
  }

  get pageTitle(): string {
    switch (this.activeTool) {
      case 'retirement-target': return 'Retirement';
      case 'simulation': return 'Simulation';
      case 'savings-goal': return 'Savings';
      case 'debt-payoff': return 'Debt';
      default: return 'Planning';
    }
  }

  ngOnInit(): void {
    const routed = this.route?.snapshot.data['planningTool'];
    this.activeTool = this.validTool(routed ?? this.tool);
    retainPlanningDraftsUntilLock();
    this.releaseDraftLock = bindLockSnapshots(() => {
      this.simulationClosed = true;
      clearPlanningDrafts();
    });
    this.randomizeSeed(false);
    this.restoreSimulationDraft();
    this.workflow.listProfiles().pipe(takeUntil(this.destroy$)).subscribe({
      next: list => {
        this.profiles = list;
        this.cdr.markForCheck();
      },
      error: () => {
        // Announced by the card's role="alert"; focus is not stolen on load.
        this.savedInputsError = failureCopy('load', 'your saved inputs');
        this.cdr.markForCheck();
      },
    });
    this.workflow
      .loadInputs()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: inp => {
          this.inputs = inp;
          this.assumptions.annual_spending = null;
          this.assumptions.spending_mode = 'recurring';
          this.assumptions.spending_components = this.defaultSpendingComponents(inp);
          this.spendingMode = 'recurring';
          this.spendingComponentsChosen = false;
          this.assumptions.monthly_income = inp.avg_monthly_income || null;
          this.assumptions.portfolio_allocation = this.inferredAllocation();
          this.assumptions.checkpoints = this.defaultCheckpoints(inp);
          this.startingNetWorth = inp.net_worth_total;
          this.restoreSimulationDraft();
          this.restoreSpendingSelection();
        },
        error: err => {
          this.error = err?.message ?? 'Could not load planning inputs.';
        },
      });

    this.workflow.loadSpendingContext().pipe(takeUntil(this.destroy$)).subscribe({
      next: context => {
        this.spendingTransactions = context.transactions;
        this.spendingReceipts = context.receipts;
        this.spendingAccounts = context.accounts.filter(account => account.confirmed);
        this.cdr.markForCheck();
      },
      error: () => {
        // Planning remains usable with manual inputs when no receipt history is available.
        this.spendingTransactions = [];
        this.spendingReceipts = [];
        this.spendingAccounts = [];
        this.cdr.markForCheck();
      },
    });

    this.finance.dataChanges$.pipe(
      auditTime(120),
      takeUntil(this.destroy$),
    ).subscribe(change => this.onFinanceDataChange(change));

  }

  private defaultSpendingComponents(inp: PlanningInputsPreview): SpendingComponents {
    return {
      fixed_annual: Number(inp.recurring_annual_spending ?? inp.implied_annual_spending) || 0,
      variable_annual: 0,
      irregular_annual: 0,
    };
  }

  get spendingPeriod() {
    return lastThreeCompletedMonths();
  }

  get availableSpendingCategories(): string[] {
    return spendingCategories(
      this.spendingTransactions,
      this.selectedSpendingAccountKeys,
      this.spendingPeriod
    );
  }

  get spendingSuggestion() {
    return buildSpendingSuggestion({
      transactions: this.spendingTransactions,
      receipts: this.spendingReceipts,
      accounts: this.spendingAccounts,
      selectedAccountKeys: this.selectedSpendingAccountKeys,
      selectedCategories: this.selectedSpendingCategories,
      excludedRecurringTransactionIds: this.excludedRecurringTransactionIds,
    });
  }

  get recurringExclusionCandidates(): Transaction[] {
    return buildSpendingSuggestion({
      transactions: this.spendingTransactions,
      receipts: this.spendingReceipts,
      accounts: this.spendingAccounts,
      selectedAccountKeys: this.selectedSpendingAccountKeys,
      selectedCategories: this.selectedSpendingCategories,
    }).eligibleTransactions;
  }

  get effectiveSpendingComponents(): SpendingComponents {
    const parts = this.assumptions.spending_components || this.defaultSpendingComponents(this.inputs || {
      recurring_annual_spending: 0, implied_annual_spending: 0,
    } as PlanningInputsPreview);
    return {
      fixed_annual: Number(parts.fixed_annual) || 0,
      variable_annual: Number(parts.variable_annual) || 0,
      irregular_annual: Number(parts.irregular_annual) || 0,
    };
  }

  get invalidCategories(): boolean {
    return Object.values(this.effectiveSpendingComponents).some(value => value < 0 || !Number.isFinite(value));
  }

  get componentAnnualSpending(): number {
    const parts = this.effectiveSpendingComponents;
    return parts.fixed_annual + parts.variable_annual + parts.irregular_annual;
  }

  toggleSpendingAccount(key: string, checked: boolean): void {
    this.selectedSpendingAccountKeys = checked
      ? [...new Set([...this.selectedSpendingAccountKeys, key])]
      : this.selectedSpendingAccountKeys.filter(value => value !== key);
    this.selectedSpendingCategories = this.selectedSpendingCategories.filter(category =>
      this.availableSpendingCategories.includes(category)
    );
    this.cdr.markForCheck();
  }

  toggleSpendingCategory(category: string, checked: boolean): void {
    this.selectedSpendingCategories = checked
      ? [...new Set([...this.selectedSpendingCategories, category])]
      : this.selectedSpendingCategories.filter(value => value !== category);
    this.cdr.markForCheck();
  }

  toggleRecurringExclusion(id: number, checked: boolean): void {
    this.excludedRecurringTransactionIds = checked
      ? [...new Set([...this.excludedRecurringTransactionIds, id])]
      : this.excludedRecurringTransactionIds.filter(value => value !== id);
    this.cdr.markForCheck();
  }

  isSelected(values: number[] | string[], value: number | string): boolean {
    return (values as Array<number | string>).includes(value);
  }

  asPercent(value: number | null | undefined): number | null {
    return value == null || !Number.isFinite(Number(value)) ? null : Number(value) * 100;
  }

  fromPercent(value: number | string | null): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed / 100 : 0;
  }

  toggleAnnualEventScope(event: PlanningCashflowEvent, scope: 'baseline' | 'scenario' | 'both'): void {
    event.applies_to = scope;
  }

  eventsForCase(
    events: PlanningCashflowEvent[],
    scenario: 'baseline' | 'scenario'
  ): PlanningCashflowEvent[] {
    return events.filter(event => {
      const scope = event.applies_to || 'both';
      return scope === 'both' || scope === scenario;
    });
  }

  onSpendingModeChange(mode: 'recurring' | 'components' | 'manual'): void {
    const previousBaseline = this.spendingBaseline;
    const previousAmount = this.effectiveAnnualSpending();
    this.spendingMode = mode;
    this.assumptions.spending_mode = mode;
    this.useTxSpending = mode === 'recurring';
    if (mode === 'components' && !this.assumptions.spending_components) {
      this.assumptions.spending_components = this.defaultSpendingComponents(this.inputs || {
        recurring_annual_spending: 0, implied_annual_spending: 0,
      } as PlanningInputsPreview);
    }
    if (mode === 'components') {
      this.spendingComponentsChosen ||= this.componentAnnualSpending > 0;
    }
    if (mode === 'manual' && this.assumptions.annual_spending == null) {
      this.assumptions.annual_spending = previousBaseline === 'missing' ? null : previousAmount;
    }
    this.rememberSpendingSelection();
    this.rememberSimulationDraft();
    this.cdr.markForCheck();
  }

  async acceptSpendingSuggestion(): Promise<void> {
    const suggestion = this.spendingSuggestion;
    if (!suggestion.canSuggest || suggestion.annualSuggestion == null || this.invalidCategories) return;
    this.acceptingSpendingSuggestion = true;
    const acceptedPayload: ProfilePayload = {
      ...structuredClone(this.assumptions),
      spending_mode: 'components',
      spending_components: {
      ...this.effectiveSpendingComponents,
      variable_annual: suggestion.annualSuggestion,
      },
      spending_acceptance: {
        accepted_at: new Date().toISOString(),
        period_start: suggestion.period.start,
        period_end: suggestion.period.end,
        account_keys: [...this.selectedSpendingAccountKeys],
        categories: [...this.selectedSpendingCategories],
        excluded_recurring_transaction_ids: [...this.excludedRecurringTransactionIds],
        receipt_ids: suggestion.includedReceiptIds,
        annual_suggestion: suggestion.annualSuggestion,
      },
    };
    const normalizedAcceptedPayload = this.normalizedAssumptions('components', acceptedPayload);
    const current = this.profiles.find(profile => profile.id === this.selectedProfileId);
    const name = current?.name || this.savedInputName.trim() || `Planning estimate ${suggestion.period.end}`;
    const body = { name, payload: normalizedAcceptedPayload };
    const request = this.workflow.saveProfile(this.selectedProfileId, body);
    request.pipe(takeUntil(this.destroy$), finalize(() => {
      this.acceptingSpendingSuggestion = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: profile => {
        this.assumptions = normalizedAcceptedPayload;
        this.spendingMode = 'components';
        this.spendingComponentsChosen = true;
        this.useTxSpending = false;
        this.rememberSpendingSelection();
        if (this.selectedProfileId != null) {
          this.profiles = this.profiles.map(row => row.id === profile.id ? profile : row);
        } else {
          this.profiles = [...this.profiles, profile];
          this.selectedProfileId = profile.id;
        }
        this.savedInputName = profile.name;
        this.toast.success('Covered spending estimate accepted and saved.');
        this.cdr.markForCheck();
      },
      error: () => {
        this.error = failureCopy('save', 'the spending estimate');
      },
    });
  }

  showSpendingFallbackBanner(): boolean {
    if (!this.useTxSpending) return false;
    const src = this.inputs?.annual_spending_source ?? '';
    return src === 'default_fallback_40000' || src.includes('default_fallback');
  }

  private validTool(tool: unknown): PlanningToolId {
    return tool === 'simulation' || tool === 'retirement-target' || tool === 'savings-goal' || tool === 'debt-payoff'
      ? tool
      : 'overview';
  }

  /**
   * Missing means no recorded schedule and no entered amount.
   * An entered zero stays explicit-zero so the retirement math can show a zero target.
   */
  get spendingBaseline(): 'missing' | 'explicit-zero' | 'known' {
    if (this.spendingMode === 'manual') {
      const amount = this.assumptions.annual_spending;
      if (amount == null || !Number.isFinite(Number(amount)) || amount < 0) return 'missing';
      return Number(amount) === 0 ? 'explicit-zero' : 'known';
    }
    if (this.spendingMode === 'components') {
      if (!this.spendingComponentsChosen || this.invalidCategories) return 'missing';
      return this.componentAnnualSpending === 0 ? 'explicit-zero' : 'known';
    }
    const schedules = (this.inputs?.active_bill_count ?? 0) + (this.inputs?.active_subscription_count ?? 0);
    if (schedules === 0) return 'missing';
    const amount = Number(this.inputs?.recurring_annual_spending ?? this.inputs?.implied_annual_spending ?? 0);
    return amount === 0 ? 'explicit-zero' : 'known';
  }

  get spendingLeadsTool(): boolean {
    return this.activeTool === 'retirement-target' && this.spendingBaseline === 'missing';
  }

  get retirementResultsReady(): boolean {
    return this.spendingBaseline !== 'missing';
  }

  get retirementBasisNote(): string {
    if (this.spendingBaseline === 'explicit-zero') {
      if (this.spendingMode === 'manual') return 'Using the $0 yearly spending you entered.';
      if (this.spendingMode === 'components') return 'Using the $0 yearly total from the categories you entered.';
      return 'Your bills and subscriptions total $0 a year.';
    }
    return this.spendingBasisSentence;
  }

  get deepTool(): boolean {
    return this.activeTool !== 'overview';
  }

  showAdvancedEvidence(): boolean {
    return this.activeTool === 'overview' || this.activeTool === 'simulation' || this.activeTool === 'retirement-target';
  }

  /** Renders the preview contract. Record counts are not recomputed here. */
  get factsCopy(): PlanningFactsCopy {
    return planningFactsCopy(this.inputs);
  }

  get dateWarnings(): DateWarning[] {
    return dateWarningsFor(this.inputs);
  }

  get spendingBasisSentence(): string {
    if (this.spendingMode === 'recurring' && this.spendingBaseline === 'missing') {
      return 'No active bills or subscriptions. Choose one yearly total or add up categories.';
    }
    return spendingBasisSentenceFor(this.spendingMode, this.inputs?.recurring_annual_spending || 0);
  }

  /** Tool-breakdown source line; components/manual spending plans aren't schedule-derived. */
  get spendingSourceLine(): string {
    return (this.inputs?.annual_spending_source || 'active-recurring-schedules') === 'active-recurring-schedules'
      ? planningSourceLabel('spending')
      : 'From your spending plan';
  }

  sourceLabel(kind: 'net_worth' | 'income'): string {
    return planningSourceLabel(kind);
  }

  private onFinanceDataChange(change: FinanceDataChange): void {
    const changed = new Set<string>(change.collections);
    const sourceInputsChanged = [
      'assets', 'liabilities', 'holdings', 'job_incomes', 'fixed_expenses', 'subscriptions',
    ].some(collection => changed.has(collection));
    const spendingHistoryChanged = [
      'transactions', 'bank_accounts', 'import_batches',
    ].some(collection => changed.has(collection));
    if (!sourceInputsChanged && !spendingHistoryChanged) return;
    this.financeChangeVersion += 1;

    if (this.lastRun) {
      this.factsChangedMessage = change.source === 'remote'
        ? 'Your finance facts changed in another tab. These results still use the earlier facts.'
        : 'Your finance facts changed. These results still use the earlier facts.';
    }
    if (sourceInputsChanged || spendingHistoryChanged) this.refreshSourceFacts();
    if (spendingHistoryChanged) this.refreshSpendingHistory();
  }

  refreshSourceFacts(): void {
    const request = ++this.inputRefreshRequest;
    this.sourceRefreshError = null;
    this.workflow.loadInputs().pipe(takeUntil(this.destroy$)).subscribe({
      next: inputs => {
        if (request !== this.inputRefreshRequest) return;
        this.inputs = inputs;
        if (this.useLedgerStartingNetWorth) this.startingNetWorth = inputs.net_worth_total;
        this.cdr.markForCheck();
      },
      error: err => {
        if (request !== this.inputRefreshRequest) return;
        this.sourceRefreshError = err?.message ?? 'Could not refresh planning facts.';
        this.cdr.markForCheck();
      },
    });
  }

  private refreshSpendingHistory(): void {
    this.workflow.loadSpendingContext().pipe(takeUntil(this.destroy$)).subscribe({
      next: context => {
        this.spendingTransactions = context.transactions;
        this.spendingReceipts = context.receipts;
        this.spendingAccounts = context.accounts.filter(account => account.confirmed);
        this.cdr.markForCheck();
      },
      error: () => {
        this.spendingTransactions = [];
        this.spendingReceipts = [];
        this.spendingAccounts = [];
        this.cdr.markForCheck();
      },
    });
  }

  private applyRunResult(run: PlanningRun): void {
    this.lastRun = run;
    const art = run.result_artifacts;
    if (art.years && art.percentiles_by_year) {
      this.chartData = {
        years: art.years,
        percentiles: art.percentiles_by_year,
        fanPaths: art.fan_paths,
      };
    }
    if (run.horizon_years != null) this.horizonYears = run.horizon_years;
    if (run.n_paths != null) this.nPaths = run.n_paths;
    if (run.seed != null) this.seed = run.seed;
    this.cdr.markForCheck();
  }

  saveSavedInputs(): void {
    const name = this.savedInputName.trim();
    if (!name) {
      this.savedInputError = 'Enter a name for these inputs.';
      this.cdr.markForCheck();
      return;
    }
    this.savedInputError = '';
    if (this.spendingMode !== 'recurring' && this.spendingBaseline === 'missing') {
      this.savedInputsError = 'Enter yearly spending of $0 or more before saving these inputs.';
      this.cdr.markForCheck();
      this.focusSavedInputsError();
      return;
    }
    this.savedInputsError = null;
    this.savingProfile = true;
    const body = { name, payload: this.normalizedAssumptions() };
    const req = this.workflow.saveProfile(this.selectedProfileId, body);
    req
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.savingProfile = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: p => {
          if (this.selectedProfileId != null) {
            this.profiles = this.profiles.map(x => (x.id === p.id ? p : x));
          } else {
            this.profiles = [...this.profiles, p];
            this.selectedProfileId = p.id;
          }
          this.savedInputName = p.name;
          this.savedInputsError = null;
          this.toast.success('Saved inputs updated.');
        },
        error: () => {
          this.savedInputsError = failureCopy('save', 'these inputs');
          this.cdr.markForCheck();
          this.focusSavedInputsError();
        },
      });
  }

  /** Move keyboard/screen-reader focus to the Saved inputs card alert. */
  private focusSavedInputsError(): void {
    setTimeout(() => focusErrorSummary(document.getElementById('saved-inputs-card')));
  }

  onProfileSelected(id: string): void {
    const pid = id === '' ? null : Number.parseInt(id, 10);
    this.selectedProfileId = Number.isFinite(pid as number) ? (pid as number) : null;
    const profile = this.profiles.find(p => p.id === this.selectedProfileId);
    if (!profile?.payload) {
      this.savedInputName = '';
      this.resetAssumptionTogglesToDefaults();
      this.cdr.markForCheck();
      return;
    }
    this.savedInputName = profile.name;
    this.assumptions = restorePlanningProfilePayload(profile.payload, this.inputs);
    this.syncTogglesFromProfile(profile.payload);
    this.cdr.markForCheck();
  }

  /** Align UI toggles with saved profile (matches server merge_profile / run overrides). */
  private syncTogglesFromProfile(payload: ProfilePayload): void {
    this.spendingMode = payload.spending_mode || spendingModeInference.inferMissing(payload);
    this.assumptions.spending_mode = this.spendingMode;
    this.spendingComponentsChosen = this.spendingMode === 'components' && !!payload.spending_components;
    this.useTxSpending = this.spendingMode === 'recurring';
    this.rememberSpendingSelection();
    this.useTxIncome = payload.monthly_income == null;
    this.useNetCashflowOverride = payload.net_annual_cashflow_override != null;
    this.useInferredAllocation = payload.portfolio_allocation == null;
    this.useLedgerStartingNetWorth = payload.start_net_worth == null;
    if (!this.useLedgerStartingNetWorth && payload.start_net_worth != null) {
      this.startingNetWorth = payload.start_net_worth;
    } else if (this.inputs) {
      this.startingNetWorth = this.inputs.net_worth_total;
    }
  }

  private resetAssumptionTogglesToDefaults(): void {
    this.spendingMode = 'recurring';
    this.assumptions.spending_mode = 'recurring';
    this.assumptions.annual_spending = null;
    this.spendingComponentsChosen = false;
    this.assumptions.spending_components = this.defaultSpendingComponents(this.inputs || {
      recurring_annual_spending: 0, implied_annual_spending: 0,
    } as PlanningInputsPreview);
    this.useTxSpending = true;
    this.useTxIncome = true;
    this.useNetCashflowOverride = false;
    this.useInferredAllocation = true;
    this.useLedgerStartingNetWorth = true;
    if (this.inputs) {
      this.startingNetWorth = this.inputs.net_worth_total;
    }
    this.rememberSpendingSelection();
  }

  async deleteSelectedProfile(): Promise<void> {
    if (this.selectedProfileId == null) return;
    const profile = this.profiles.find(p => p.id === this.selectedProfileId);
    const ok = await this.confirm.ask(
      'Delete profile?',
      `Remove saved inputs "${profile?.name ?? 'preset'}"?`,
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    const id = this.selectedProfileId;
    this.workflow
      .deleteProfile(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.profiles = this.profiles.filter(p => p.id !== id);
          this.selectedProfileId = null;
          this.savedInputName = '';
          this.savedInputsError = null;
          this.cdr.markForCheck();
        },
        error: () => {
          this.savedInputsError = failureCopy('delete', 'these saved inputs');
          this.cdr.markForCheck();
          this.focusSavedInputsError();
        },
      });
  }

  ngOnDestroy(): void {
    this.simulationClosed = true;
    this.releaseDraftLock?.();
    this.releaseDraftLock = null;
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Shown in the annual spending field when “Use transaction spending” is on. */
  txImpliedAnnualSpending(): number | null {
    const v = this.inputs?.implied_annual_spending;
    return v == null || Number.isNaN(v) ? null : v;
  }

  /** Shown in the monthly income field when “Use transaction income” is on. */
  txImpliedMonthlyIncome(): number | null {
    const v = this.inputs?.avg_monthly_income;
    return v == null || Number.isNaN(v) ? null : v;
  }

  onAnnualSpendingInput(value: number | null): void {
    const parsed = value == null || (value as unknown) === '' ? null : Number(value);
    this.assumptions.annual_spending = parsed != null && Number.isFinite(parsed) ? parsed : null;
    this.rememberSpendingSelection();
    this.rememberSimulationDraft();
  }

  setHorizonYears(value: number | null): void {
    this.horizonYears = Number(value);
    this.rememberSimulationDraft();
  }

  setPathCount(value: number | null): void {
    this.nPaths = Number(value);
    this.rememberSimulationDraft();
  }

  setSeed(value: number | null): void {
    this.seed = Number(value);
    this.rememberSimulationDraft();
  }

  setSpendingComponent(key: keyof SpendingComponents, value: number | null): void {
    this.assumptions.spending_components = {
      ...this.effectiveSpendingComponents,
      [key]: value ?? 0,
    };
    this.spendingComponentsChosen = this.componentAnnualSpending > 0 || value === 0;
    this.rememberSpendingSelection();
    this.cdr.markForCheck();
  }

  onMonthlyIncomeInput(value: number | null): void {
    if (!this.useTxIncome) {
      this.assumptions.monthly_income = value;
    }
  }

  onStartingNetWorthInput(value: number | null): void {
    if (!this.useLedgerStartingNetWorth) this.startingNetWorth = value;
  }

  onNetCashflowInput(value: number | null): void {
    if (this.useNetCashflowOverride) this.assumptions.net_annual_cashflow_override = value;
  }

  onAllocationInput(value: number | null): void {
    if (!this.useInferredAllocation) this.assumptions.portfolio_allocation = this.fromPercent(value);
  }

  setUseTxIncome(useCurrent: boolean): void {
    if (!useCurrent && this.assumptions.monthly_income == null) {
      this.assumptions.monthly_income = this.inputs?.avg_monthly_income ?? 0;
    }
    this.useTxIncome = useCurrent;
  }

  setUseInferredAllocation(useInferred: boolean): void {
    if (!useInferred && this.assumptions.portfolio_allocation == null) {
      this.assumptions.portfolio_allocation = this.inferredAllocation();
    }
    this.useInferredAllocation = useInferred;
  }

  effectiveAnnualSpending(): number {
    if (this.spendingMode === 'recurring') return Number(this.inputs?.implied_annual_spending) || 0;
    if (this.spendingMode === 'components') return this.componentAnnualSpending;
    return Number(this.assumptions.annual_spending) || 0;
  }

  effectiveAnnualIncome(): number {
    if (this.useTxIncome) return (this.inputs?.avg_monthly_income ?? 0) * 12;
    return Number(this.assumptions.monthly_income ?? 0) * 12;
  }

  effectiveNetCashflow(): number {
    if (this.useNetCashflowOverride) {
      return Number(this.assumptions.net_annual_cashflow_override ?? 0);
    }
    return this.effectiveAnnualIncome()
      - this.effectiveAnnualSpending()
      + Number(this.assumptions.extra_contributions?.annual_contribution ?? 0);
  }

  effectiveCashflowDescription(): string {
    if (this.useNetCashflowOverride) return 'Manual total replaces income less spending and any legacy additional contribution';
    return Number(this.assumptions.extra_contributions?.annual_contribution ?? 0) !== 0
      ? 'Job income less selected spending, plus saved additional contribution'
      : 'Job income less selected spending';
  }

  private normalizedAssumptions(
    spendingMode = this.spendingMode,
    base: ProfilePayload = this.assumptions,
  ): ProfilePayload {
    return normalizePlanningAssumptions({
      spendingMode,
      base,
      useTransactionIncome: this.useTxIncome,
      useCashflowOverride: this.useNetCashflowOverride,
      useInferredAllocation: this.useInferredAllocation,
      useLedgerNetWorth: this.useLedgerStartingNetWorth,
      startingNetWorth: this.startingNetWorth,
      currentNetWorth: this.inputs?.net_worth_total,
      effectiveSpendingComponents: this.effectiveSpendingComponents,
    });
  }

  inferredAllocation(): number {
    const inp = this.inputs;
    if (!inp) return 0;
    return inferredPortfolioAllocation(inp.net_worth_total, inp.net_worth_portfolio, inp.net_worth_liabilities);
  }

  addCheckpoint(): void {
    this.assumptions.checkpoints = [
      ...this.assumptions.checkpoints,
      {
        label: `Goal ${this.assumptions.checkpoints.length + 1}`,
        year: Math.min(this.horizonYears, 10),
        target_date: null,
        target_net_worth: Math.max(0, (this.inputs?.net_worth_total ?? 0) * 1.5),
        min_success_probability: 0.7,
      },
    ];
  }

  removeCheckpoint(index: number): void {
    this.assumptions.checkpoints = this.assumptions.checkpoints.filter((_, i) => i !== index);
  }

  addEvent(): void {
    this.assumptions.annual_cashflow_events = [
      ...this.assumptions.annual_cashflow_events,
      {
        label: `Event ${this.assumptions.annual_cashflow_events.length + 1}`,
        amount: 0,
        year: 5,
        start_year: null,
        end_year: null,
        recurring: false,
        interval_years: 1,
        inflation_adjusted: true,
        applies_to: 'scenario',
      },
    ];
  }

  addScenarioTemplate(template: 'car-purchase' | 'time-off'): void {
    const timeOff = template === 'time-off';
    this.assumptions.annual_cashflow_events = [
      ...this.assumptions.annual_cashflow_events,
      {
        label: timeOff ? 'Time off' : 'Car purchase',
        amount: 0,
        year: 1,
        start_year: null,
        end_year: null,
        recurring: false,
        interval_years: 1,
        inflation_adjusted: true,
        applies_to: 'scenario',
      },
    ];
    this.cdr.markForCheck();
  }

  removeEvent(index: number): void {
    this.assumptions.annual_cashflow_events = this.assumptions.annual_cashflow_events.filter(
      (_, i) => i !== index
    );
  }

  get runBlocker(): string | null {
    if (!this.inputs) return 'Planning inputs are unavailable. Reload to try again.';
    if (this.spendingMode === 'components' && this.invalidCategories) return 'Enter $0 or more in each category.';
    if (this.spendingMode === 'manual' && (this.assumptions.annual_spending ?? 0) < 0) {
      return 'Enter yearly spending of $0 or more.';
    }
    if (this.spendingBaseline === 'missing') return 'Yearly spending is required. Enter $0 if you expect none.';
    if (!Number.isInteger(this.horizonYears) || this.horizonYears < 1 || this.horizonYears > MC_HORIZON_MAX) {
      return `Choose a horizon of 1 to ${MC_HORIZON_MAX} whole years.`;
    }
    if (!Number.isInteger(this.nPaths) || this.nPaths < MC_N_PATHS_MIN || this.nPaths > MC_N_PATHS_MAX) {
      return `Under Advanced, choose ${MC_N_PATHS_MIN} to ${MC_N_PATHS_MAX} whole paths.`;
    }
    if (!Number.isInteger(this.seed) || this.seed < 1 || this.seed > MC_SEED_MAX) {
      return `Under Advanced, enter a whole seed from 1 to ${MC_SEED_MAX}.`;
    }
    if (this.useNetCashflowOverride && this.assumptions.net_annual_cashflow_override == null) {
      return 'Under Advanced, enter your total annual cashflow or turn off the override.';
    }
    return null;
  }

  get runFailed(): boolean {
    return this.failedRunFingerprint !== null && this.failedRunFingerprint === this.simulationFingerprint();
  }

  get staleMessage(): string {
    if (this.factsChangedMessage) return this.factsChangedMessage;
    return this.lastRunFingerprint !== null && this.lastRunFingerprint !== this.simulationFingerprint()
      ? 'Inputs changed. Run again to update these results.'
      : '';
  }

  runSimulation(): void {
    if (this.simulationClosed || this.running || this.runBlocker) return;
    this.running = true;
    this.failedRunFingerprint = null;
    const runChangeVersion = this.financeChangeVersion;
    const normalized = this.normalizedAssumptions();
    const fingerprint = this.simulationFingerprint();
    this.cdr.markForCheck();

    this.workflow.runComparison({
      profileId: this.selectedProfileId,
      assumptions: normalized,
      spendingMode: this.spendingMode,
      checkpoints: this.cleanedCheckpoints(),
      events: this.cleanedEvents(),
      seed: this.seed,
      nPaths: this.nPaths,
      horizonYears: this.horizonYears,
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.running = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: runs => {
          if (this.simulationClosed || this.simulationFingerprint() !== fingerprint) return;
          this.baselineRun = runs.baseline;
          this.scenarioRun = runs.scenario;
          this.applyRunResult(runs.scenario);
          this.lastRunFingerprint = fingerprint;
          this.factsChangedMessage = this.financeChangeVersion !== runChangeVersion
            ? 'Your finance facts changed while this run was in progress. These results use the earlier facts.'
            : '';
          const p50 = runs.scenario.result_summary?.terminal_p50;
          const baselineP50 = runs.baseline.result_summary?.terminal_p50;
          const delta = p50 == null || baselineP50 == null ? null : p50 - baselineP50;
          const msg =
            p50 != null
              ? `Comparison complete — scenario median ${this.formatMoney(p50)}${delta == null ? '' : ` (${this.formatSignedMoney(delta)} vs baseline)`}.`
              : 'Simulation complete.';
          this.toast.success(msg);
        },
        error: () => {
          if (!this.simulationClosed) this.failedRunFingerprint = fingerprint;
        },
      });
  }

  formatMoney(n: number | undefined | null): string {
    return formatStoredMoney(n);
  }

  formatEstimate(n: number | undefined | null): string {
    return formatEstimateMoney(n);
  }

  formatSignedMoney(n: number | undefined | null): string {
    return formatEstimateMoney(n, 'always');
  }

  formatPct(n: number | undefined | null, source: 'decimal' | 'percent' = 'decimal'): string {
    if (n == null || Number.isNaN(n)) return '-';
    return formatPlanningPct(n, source);
  }

  trackByIndex(index: number): number {
    return index;
  }

  randomizeSeed(remember = true): void {
    const max = MC_SEED_MAX;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      this.seed = (buf[0] % max) + 1;
    } else {
      this.seed = Math.floor(Math.random() * max) + 1;
    }
    if (remember) this.rememberSimulationDraft();
    this.cdr.markForCheck();
  }

  private simulationFingerprint(): string {
    return JSON.stringify({
      horizonYears: Number(this.horizonYears),
      nPaths: Number(this.nPaths),
      seed: Number(this.seed),
      spendingMode: this.spendingMode,
      assumptions: this.assumptions,
      spendingComponentsChosen: this.spendingComponentsChosen,
      useTxIncome: this.useTxIncome,
      useNetCashflowOverride: this.useNetCashflowOverride,
      useInferredAllocation: this.useInferredAllocation,
      useLedgerStartingNetWorth: this.useLedgerStartingNetWorth,
      startingNetWorth: this.useLedgerStartingNetWorth ? null : this.startingNetWorth,
    });
  }

  private rememberSimulationDraft(): void {
    if (this.activeTool !== 'simulation' || this.simulationClosed) return;
    writeSimulationDraft({
      horizonYears: this.horizonYears,
      nPaths: this.nPaths,
      seed: this.seed,
      spendingMode: this.spendingMode,
      annualSpending: this.assumptions.annual_spending ?? null,
    });
  }

  private restoreSimulationDraft(): void {
    if (this.activeTool !== 'simulation' || this.simulationClosed) return;
    const draft = readSimulationDraft();
    if (!draft) return;
    this.horizonYears = draft.horizonYears;
    this.nPaths = draft.nPaths;
    this.seed = draft.seed;
    this.spendingMode = draft.spendingMode;
    this.assumptions.spending_mode = draft.spendingMode;
    this.useTxSpending = draft.spendingMode === 'recurring';
    this.assumptions.annual_spending = draft.annualSpending;
    // The simulation draft has no category amounts. Only the spending selection can restore them.
    this.spendingComponentsChosen = false;
  }

  private rememberSpendingSelection(): void {
    const parts = this.effectiveSpendingComponents;
    writeSpendingSelection({
      spendingMode: this.spendingMode,
      annualSpending: this.assumptions.annual_spending ?? null,
      componentsChosen: this.spendingComponentsChosen,
      fixedAnnual: parts.fixed_annual,
      variableAnnual: parts.variable_annual,
      irregularAnnual: parts.irregular_annual,
    });
  }

  private restoreSpendingSelection(): void {
    const saved = readSpendingSelection();
    if (!saved) return;
    this.spendingMode = saved.spendingMode;
    this.assumptions.spending_mode = saved.spendingMode;
    this.useTxSpending = saved.spendingMode === 'recurring';
    this.assumptions.annual_spending = saved.annualSpending;
    this.spendingComponentsChosen = saved.componentsChosen;
    this.assumptions.spending_components = {
      fixed_annual: saved.fixedAnnual,
      variable_annual: saved.variableAnnual,
      irregular_annual: saved.irregularAnnual,
    };
  }

  private defaultCheckpoints(inp: PlanningInputsPreview): PlanningCheckpoint[] {
    const spend = Math.max(1, inp.implied_annual_spending || 40000);
    return [
      {
        label: 'Five-year checkpoint',
        year: 5,
        target_date: null,
        target_net_worth: Math.max(0, inp.net_worth_total + inp.implied_annual_savings * 5),
        min_success_probability: 0.7,
      },
      {
        label: 'FI target',
        year: Math.min(20, this.horizonYears),
        target_date: null,
        target_net_worth: spend * 25,
        min_success_probability: 0.75,
      },
    ];
  }

  private cleanedCheckpoints(): PlanningCheckpoint[] {
    return cleanPlanningCheckpoints(this.assumptions.checkpoints);
  }

  get comparisonEvents(): PlanningCashflowEvent[] {
    return this.cleanedEvents();
  }

  private cleanedEvents(): PlanningCashflowEvent[] {
    return cleanPlanningEvents(this.assumptions.annual_cashflow_events);
  }
}
