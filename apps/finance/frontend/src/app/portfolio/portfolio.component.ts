import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { hasDek, readLockEpoch } from '../crypto/dek-holder';
import { FinanceService } from '../services/finance.service';
import {
  Holding,
  HoldingCreate,
  MarketPriceQuote,
  FidelityPreviewResult,
  FidelityCommitResult,
} from '../models/transaction.model';
import { ToastService } from '@vivek/ui';
import { MarketRefreshCoordinatorService } from '../services/market-refresh-coordinator.service';
import { ConfirmService } from '@vivek/ui';
import { downloadCsv, formatDate, formatMoney, fromDollars, isoDateInZone, plural, todayIsoDate } from '@vivek/browser';
import { unitPriceToNumber, validateHolding, validateUnitPrice, type FieldIssue } from '../utils/validators';
import { failureCopy, successCopy } from '@vivek/ui';
import { dialogSaveAlert, focusDialogAlert, focusFirstInvalid } from '../shared/form-validation';
import {
  holdingGain,
  holdingGainPercent,
  holdingMarketValue,
  hasUnvaluedPositions,
  actualQuoteDate,
  portfolioDateSummary,
  quoteFreshness,
  quoteFreshnessLabel,
  totalPortfolioGain,
  totalPortfolioValue,
} from '../utils/portfolio.util';
import {
  FidelityAccountReplacementPreview,
  FidelityStageRecord,
  isFidelityAccount,
  replacementPreviewForAccounts,
} from '../utils/fidelity-import.util';
import { formatAsOf, quoteBook } from '../utils/quote-book';
import {
  fidelityConfirmBody,
  fidelityImportError,
  fidelityImportToast,
  fidelityReplaceLine,
} from '../utils/fidelity-import-copy';
import {
  UiBadgeComponent,
  UiBadgeVariant,
  UiButtonComponent,
  UiCardComponent,
  UiEmptyStateComponent,
  UiMenuComponent,
  UiMenuItemDirective,
  UiPageHeaderComponent,
  UiDataTableComponent,
  UiDialogComponent,
} from '@vivek/ui';
import { MoneyPipe } from '@vivek/ui';
import { PluralPipe } from '../shared/pipes/plural.pipe';
import { bindLockSnapshots } from '../crypto/lock-finance';

@Component({
  selector: 'app-portfolio',
  standalone: true,
  imports: [
    PluralPipe,
    MoneyPipe,
    CommonModule,
    FormsModule,
    UiPageHeaderComponent,
    UiButtonComponent,
    UiCardComponent,
    UiBadgeComponent,
    UiEmptyStateComponent,
    UiMenuComponent,
    UiMenuItemDirective,
    UiDataTableComponent,
    UiDialogComponent,
    RouterLink,
  ],
  templateUrl: './portfolio.component.html',
  styleUrl: './portfolio.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortfolioComponent implements OnInit, OnChanges, OnDestroy {
  @Input() embedded = false;
  /** Resume and import actions without the positions table. */
  @Input() importSurface = false;
  @Input() openFidelity = false;
  holdings: Holding[] = [];
  filteredHoldings: Holding[] = [];
  searchTerm = '';
  readonly manualGroupLabel = 'Manual / Unassigned';
  showModal = false;
  saving = false;
  loading = false;
  refreshingPrices = false;
  holdingsLoadError: string | null = null;
  checkingPrice = false;
  priceCheck: MarketPriceQuote | null = null;
  priceCheckError = '';

  // Fidelity import state (modeled on Transactions import)
  showFidelityImportModal = false;
  fidelityImportStep: 'upload' | 'preview' = 'upload';
  fidelityImportFile: File | null = null;
  fidelityImportError = '';
  fidelityImportPreview: FidelityPreviewResult | null = null;
  fidelityImportParsing = false;
  fidelityImportCommitting = false;
  selectedFidelityAccounts = new Set<string>();  // use account_mask for selected replaces
  fidelityAccountReplacements: FidelityAccountReplacementPreview[] = [];
  knownBrokerageAccounts: Array<{ id: number; broker_slug: string; broker_name: string; account_mask: string; account_name?: string; nickname?: string | null; label?: string | null }> = [];
  resumableFidelityStages: FidelityStageRecord[] = [];
  editingId: number | null = null;
  newHolding: HoldingCreate = this.emptyHolding();

  // Nickname editing
  editingNicknameFor: number | null = null;
  nicknameDraft = '';
  nicknameSaveError = '';
  savingNickname = false;

  private destroy$ = new Subject<void>();
  private destroyed = false;
  private openedFidelityLink = false;
  private readonly releaseLockSnapshots = bindLockSnapshots(() => this.clearFidelityDraft());

  private readonly openedLock = readLockEpoch();
  private readonly exportSession: number;

  constructor(
    private financeService: FinanceService,
    private marketRefresh: MarketRefreshCoordinatorService,
    private toastService: ToastService,
    private confirmService: ConfirmService,
    private cdr: ChangeDetectorRef
  ) {
    this.exportSession = financeService.sessionToken;
  }

  ngOnInit() {
    this.marketRefresh.status$.pipe(takeUntil(this.destroy$)).subscribe(state => {
      this.refreshingPrices = state.phase === 'refreshing';
      this.cdr.markForCheck();
    });
    this.financeService.holdings$.pipe(takeUntil(this.destroy$)).subscribe(data => {
      this.holdings = data;
      this.applyFilter();
      this.cdr.markForCheck();
    });
    this.retryLoadHoldings();
    this.loadResumableFidelityStages();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['openFidelity'] && !this.openFidelity) this.openedFidelityLink = false;
    if (!this.importSurface || !this.openFidelity || this.openedFidelityLink || this.showFidelityImportModal) return;
    this.openedFidelityLink = true;
    this.openFidelityImportModal();
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.releaseLockSnapshots();
    this.destroy$.next();
    this.destroy$.complete();
  }

  private clearFidelityDraft(): void {
    this.closeFidelityImportModal();
    this.fidelityImportParsing = false;
    this.fidelityImportCommitting = false;
    this.fidelityAccountReplacements = [];
    this.cdr.markForCheck();
  }

  private sameSession(session: number): boolean {
    return !this.destroyed && session === this.financeService.sessionToken;
  }

  private emptyHolding(): HoldingCreate {
    return {
      symbol: '',
      shares: 0,
      purchase_price: 0,
      purchase_date: todayIsoDate(),
    };
  }

  openAddModal() {
    this.editingId = null;
    this.originalPurchasePrice = undefined;
    this.purchasePriceDirty = false;
    this.holdingSaveError = '';
    this.newHolding = this.emptyHolding();
    this.priceCheck = null;
    this.showModal = true;
    this.cdr.markForCheck();
  }

  async refreshAllPrices(): Promise<void> {
    const session = this.financeService.sessionToken;
    this.refreshingPrices = true;
    try {
      const result = await this.marketRefresh.refreshNow();
      if (this.destroyed || session !== this.financeService.sessionToken) return;
      if (result.phase === 'complete') {
        this.toastService.success(
          `Updated ${plural(result.updatedHoldings, 'holding price')} and ${plural(result.updatedEmployerValuations, 'employer valuation')}`
        );
      } else {
        this.toastService.error('Some prices could not be refreshed.');
      }
    } catch {
      if (!this.destroyed && session === this.financeService.sessionToken) {
        this.toastService.error('Prices could not be refreshed.');
      }
    } finally {
      if (!this.destroyed && session === this.financeService.sessionToken) {
        this.refreshingPrices = false;
        this.cdr.markForCheck();
      }
    }
  }

  refreshHoldingPrice(h: Holding) {
    return this.refreshSavedPrice(h.symbol);
  }

  private async refreshSavedPrice(symbol: string): Promise<void> {
    const session = this.financeService.sessionToken;
    const failure = symbol + ' price could not be refreshed.';
    try {
      const result = await this.marketRefresh.refreshSymbol(symbol);
      // The coordinator publishes eligible results to holdings$ itself.
      if (this.destroyed || session !== this.financeService.sessionToken) return;
      if (result.error) this.toastService.error(failure);
      else if (result.failedRecords.length) this.toastService.error(symbol + ' quote could not be saved for every position.');
      else this.toastService.success(symbol + ' price refreshed');
    } catch {
      if (!this.destroyed && session === this.financeService.sessionToken) this.toastService.error(failure);
    }
  }

  retryLoadHoldings(): void {
    this.holdingsLoadError = null;
    this.loading = true;
    this.cdr.markForCheck();
    this.financeService.getHoldings().pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.loading = false;
        this.holdingsLoadError = null;
        this.cdr.markForCheck();
      },
      error: error => {
        this.loading = false;
        this.holdingsLoadError = error?.message || 'The app could not load holdings. Try again.';
        this.cdr.markForCheck();
      },
    });
  }

  /** Saved quote for the symbol in the form, from the one shared book. */
  checkPrice(): { price: number; asOfText: string } | null {
    const symbol = this.newHolding.symbol.trim().toUpperCase();
    if (!symbol) return null;
    const entry = quoteBook(this.holdings).get(symbol);
    return entry ? { price: entry.price, asOfText: formatAsOf(entry.asOf) } : null;
  }

  asOfText(h: Holding): string {
    return formatAsOf(h.price_as_of);
  }

  checkSharePrice() {
    const symbol = this.newHolding.symbol.trim().toUpperCase();
    if (!symbol) {
      this.priceCheckError = 'Enter a symbol to check price.';
      this.cdr.markForCheck();
      return;
    }
    const held = this.holdings.some(holding => (holding.symbol ?? '').trim().toUpperCase() === symbol);
    if (held) {
      // Held symbols already have a saved quote: refresh it through the
      // coordinator so the book, the table and this line stay in agreement.
      this.checkingPrice = true;
      this.priceCheckError = '';
      void this.refreshSavedPrice(symbol).finally(() => {
        if (this.destroyed) return;
        this.checkingPrice = false;
        this.cdr.markForCheck();
      });
      return;
    }
    this.priceCheckError = '';
    this.checkingPrice = true;
    this.priceCheck = null;
    this.financeService.lookupSharePrice(symbol, true).pipe(takeUntil(this.destroy$)).subscribe({
      next: quote => {
        this.checkingPrice = false;
        this.priceCheck = quote;
        const quoteDate = quote.quote_date || '';
        const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(quoteDate) ? new Date(`${quoteDate}T00:00:00Z`) : null;
        const validDate = !!parsedDate && !Number.isNaN(parsedDate.getTime())
          && parsedDate.toISOString().slice(0, 10) === quoteDate
          && quoteDate <= isoDateInZone(new Date(), 'America/Los_Angeles');
        const usable = quote.valid
          && quote.symbol?.trim().toUpperCase() === symbol
          && Number.isFinite(quote.price)
          && quote.price > 0
          && validDate;
        if (!usable) {
          this.toastService.error('Market service returned an invalid quote. Your saved prices and cost basis remain unchanged.');
          this.cdr.markForCheck();
          return;
        }
        if (this.newHolding.purchase_price == null || this.newHolding.purchase_price <= 0) {
          this.newHolding.purchase_price = quote.price;
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.checkingPrice = false;
      },
    });
  }

  formatPriceTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleString();
  }

  holdingErrors: FieldIssue[] = [];
  holdingSubmitted = false;
  holdingSaveError = '';
  private originalPurchasePrice: number | null | undefined = undefined;
  private purchasePriceDirty = false;

  holdingFieldError(field: string): string | null {
    return this.holdingSubmitted ? this.holdingErrors.find(error => error.field === field)?.message ?? null : null;
  }

  markPurchasePriceDirty(): void {
    this.purchasePriceDirty = true;
  }

  addOrUpdateHolding() {
    if (this.saving) return;
    const keepStoredPrice = this.editingId !== null && !this.purchasePriceDirty;
    const issues = validateHolding({
      symbol: this.newHolding.symbol,
      shares: this.newHolding.shares,
      costBasis: keepStoredPrice ? null : this.newHolding.purchase_price,
      purchaseDate: this.newHolding.purchase_date,
      requirePurchaseDate: this.editingId === null,
    });
    this.holdingErrors = issues;
    this.holdingSubmitted = true;
    if (issues.length) {
      this.cdr.markForCheck();
      setTimeout(() => focusFirstInvalid(document.querySelector('.holding-form')));
      return;
    }
    const symbol = this.newHolding.symbol.trim().toUpperCase();
    if (!keepStoredPrice) {
      const priceError = validateUnitPrice(this.newHolding.purchase_price);
      if (priceError) {
        this.holdingErrors = [...issues, { field: 'costBasis', label: 'Cost basis', message: priceError }];
        this.cdr.markForCheck();
        setTimeout(() => focusFirstInvalid(document.querySelector('.holding-form')));
        return;
      }
    }

    this.saving = true;
    this.holdingSaveError = '';
    const payload: HoldingCreate = {
      ...this.newHolding,
      symbol,
      purchase_price: keepStoredPrice
        ? this.originalPurchasePrice ?? null
        : unitPriceToNumber(this.newHolding.purchase_price),
    };
    if (this.editingId !== null && !payload.purchase_date) delete (payload as Partial<HoldingCreate>).purchase_date;

    const req =
      this.editingId !== null
        ? this.financeService.updateHolding(this.editingId, payload, true)
        : this.financeService.addHolding(payload, true);

    req.pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.saving = false;
        const wasEditing = this.editingId !== null;
        this.closeModal();
        this.toastService.success(successCopy('Holding', wasEditing ? 'saved' : 'added'));
        this.cdr.markForCheck();
      },
      error: () => {
        this.saving = false;
        this.holdingSaveError = dialogSaveAlert();
        this.cdr.markForCheck();
        setTimeout(() => focusDialogAlert(document.querySelector('.holding-form')));
      },
    });
  }

  editHolding(h: Holding) {
    this.editingId = h.id;
    const purchaseDate = h.purchase_date ? String(h.purchase_date).split('T')[0] : '';
    this.originalPurchasePrice = h.purchase_price;
    this.purchasePriceDirty = false;
    this.holdingSaveError = '';
    this.newHolding = {
      symbol: h.symbol,
      shares: h.shares,
      purchase_price: h.purchase_price,
      purchase_date: purchaseDate,
    };
    this.showModal = true;
    this.cdr.markForCheck();
  }

  closeModal() {
    this.showModal = false;
    this.editingId = null;
    this.holdingSaveError = '';
    this.newHolding = this.emptyHolding();
    this.priceCheck = null;
  }

  canSave(): boolean {
    const s = (this.newHolding?.symbol || '').trim();
    return s.length > 0 &&
           (this.newHolding?.shares || 0) > 0 &&
           (this.editingId !== null || (this.newHolding?.purchase_price != null && this.newHolding.purchase_price > 0 && !!this.newHolding?.purchase_date));
  }

  getTotalValue = () => totalPortfolioValue(this.holdings);
  getTotalGain = () => totalPortfolioGain(this.holdings);
  getGain = (h: Holding) => holdingGain(h);
  getGainPercent = (h: Holding) => holdingGainPercent(h);

  gainIsPositive(h: Holding): boolean { const value = this.getGain(h); return value != null && value >= 0; }
  gainIsNegative(h: Holding): boolean { const value = this.getGain(h); return value != null && value < 0; }
  gainDisplay(h: Holding): string {
    const value = this.getGain(h);
    return value == null ? 'Unavailable' : formatMoney(fromDollars(value), { sign: 'always' });
  }
  gainPercentIsPositive(h: Holding): boolean { const value = this.getGainPercent(h); return value != null && value >= 0; }
  gainPercentIsNegative(h: Holding): boolean { const value = this.getGainPercent(h); return value != null && value < 0; }
  gainPercentDisplay(h: Holding): string {
    const value = this.getGainPercent(h);
    return value == null ? 'Unavailable' : `${value.toFixed(1)}%`;
  }
  totalGainIsPositive(): boolean { const value = this.getTotalGain(); return value != null && value >= 0; }
  totalGainIsNegative(): boolean { const value = this.getTotalGain(); return value != null && value < 0; }
  totalGainDisplay(): string {
    const value = this.getTotalGain();
    return value == null ? 'Unavailable' : formatMoney(fromDollars(value), { sign: 'always' });
  }

  get accountGroups() {
    const accounts = new Map<number, Holding[]>();
    const manual: Holding[] = [];
    for (const holding of this.filteredHoldings) {
      if (holding.brokerage_account_id == null) {
        manual.push(holding);
      } else {
        const id = Number(holding.brokerage_account_id);
        const group = accounts.get(id);
        if (group) group.push(holding);
        else accounts.set(id, [holding]);
      }
    }

    const brokerage = Array.from(accounts, ([brokerageAccountId, holdings]) => ({
      brokerageAccountId,
      label: holdings[0].account_display || 'Brokerage account',
      ...this.summarizeGroup(holdings),
    })).sort((a, b) => a.label.localeCompare(b.label));
    return { brokerage, manual: this.summarizeGroup(manual) };
  }

  private summarizeGroup(holdings: Holding[]) {
    return {
      holdings,
      hasUnvalued: hasUnvaluedPositions(holdings),
      totalValue: holdings.some(holding => holdingMarketValue(holding) != null)
        ? totalPortfolioValue(holdings) : null,
    };
  }

  priceSourceBadgeVariant(h: Holding): UiBadgeVariant {
    const state = quoteFreshness(h);
    if (state === 'Live') return 'success';
    if (state === 'Cached') return 'default';
    if (state === 'Unavailable') return 'danger';
    if (state === 'Unknown') return 'default';
    return 'warning';
  }

  priceFreshness(h: Holding): string {
    return quoteFreshnessLabel(h);
  }

  priceSourceHint(h: Holding): string | null {
    const src = h.price_source ?? '';
    if (src === 'provisional_cost_basis' || src === 'fallback_purchase') return 'Provisional value from cost basis; refresh the quote.';
    if (src === 'non_ticker') return 'Symbol is not a market ticker (e.g. CUSIP or sweep).';
    if (src === 'error' || src === 'unavailable') return 'No market value is available for this position.';
    return null;
  }

  dateLabel(value: string | null | undefined): string {
    return formatDate(value, 'table');
  }

  positionDateSummary(): string {
    return portfolioDateSummary(this.holdings.map(h => h.position_as_of));
  }

  quoteDateSummary(): string {
    return portfolioDateSummary(this.holdings.map(h => this.quoteDate(h)));
  }

  quoteDate(h: Holding): string | null {
    return actualQuoteDate(h);
  }

  quoteDateLabel(h: Holding): string {
    return this.dateLabel(this.quoteDate(h));
  }

  get missingValueCount(): number {
    return this.holdings.filter(h => holdingMarketValue(h) == null).length;
  }

  get staleQuoteCount(): number {
    return this.holdings.filter(holding => quoteFreshness(holding) === 'Stale').length;
  }

  get provisionalPositionCount(): number {
    return this.holdings.filter(h => h.price_source === 'provisional_cost_basis' || h.price_source === 'fallback_purchase').length;
  }

  loadResumableFidelityStages() {
    this.financeService.getHoldingImportStages().pipe(takeUntil(this.destroy$)).subscribe({
      next: stages => {
        this.resumableFidelityStages = stages.filter(stage => ['staged', 'verified', 'interrupted'].includes(stage.status));
        this.cdr.markForCheck();
      },
      error: () => {
        this.resumableFidelityStages = [];
        this.cdr.markForCheck();
      },
    });
  }

  resumeFidelityStage(stage: FidelityStageRecord) {
    const session = this.financeService.sessionToken;
    this.fidelityImportCommitting = true;
    this.financeService.resumeFidelityImportStage(stage.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: result => {
        if (!this.sameSession(session)) return;
        this.fidelityImportCommitting = false;
        this.toastService.success(fidelityImportToast(result.inserted));
        this.loadResumableFidelityStages();
        this.cdr.markForCheck();
      },
      error: () => {
        if (!this.sameSession(session)) return;
        this.fidelityImportCommitting = false;
        this.toastService.error('Fidelity import is still staged. Resume it after resolving the issue.');
        this.loadResumableFidelityStages();
        this.cdr.markForCheck();
      },
    });
  }

  applyFilter(searchTerm = this.searchTerm): void {
    this.searchTerm = searchTerm;
    const term = searchTerm.trim().toLowerCase();
    this.filteredHoldings = term ? this.holdings.filter(holding => [
      holding.symbol,
      holding.company_name,
      holding.account_display,
      holding.brokerage_account_id == null ? this.manualGroupLabel : null,
    ].some(label => label?.toLowerCase().includes(term))) : this.holdings;
  }

  holdingSource(h: Holding): string {
    return h.brokerage_account_id != null ? 'Brokerage position' : 'Manual';
  }

  async deleteHolding(h: Holding) {
    const ok = await this.confirmService.ask(
      `Delete ${h.symbol}?`,
      'This removes it from your portfolio. You can undo right after.',
      'Delete',
      'Cancel'
    );
    if (!ok) return;

    const backup: HoldingCreate = {
      symbol: h.symbol,
      shares: h.shares,
      purchase_price: h.purchase_price,
      purchase_date: h.purchase_date,
    };

    this.removeHolding(h, backup);
  }

  private removeHolding(h: Holding, backup: HoldingCreate): void {
    this.financeService.deleteHolding(h.id, true).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.toastService.success(`${h.symbol} deleted`, () => this.restoreHolding(backup));
      },
      error: () => {
        this.toastService.error(failureCopy('delete', 'this holding'), {
          label: 'Try again',
          run: () => this.removeHolding(h, backup),
        });
      },
    });
  }

  private restoreHolding(backup: HoldingCreate): void {
    // Keep the error toast if the user leaves this page while the restore is in flight.
    this.financeService.addHolding(backup, true).subscribe({
      error: () => {
        this.toastService.error(failureCopy('restore', 'this holding'), {
          label: 'Try again',
          run: () => this.restoreHolding(backup),
        });
      },
    });
  }

  exportToCsv() {
    if (!hasDek() || this.openedLock !== readLockEpoch() || !this.sameSession(this.exportSession)
      || this.loading || this.holdingsLoadError) return;
    downloadCsv(
      'holdings.csv',
      ['Symbol', 'Shares', 'Cost Basis', 'Current Price', 'Market Value', 'Gain', 'Price Source', 'Position As Of', 'Quote Date'],
      this.filteredHoldings.map(h => [
        h.symbol,
        h.shares,
        h.purchase_price ?? 'Unknown',
        h.current_price ?? 'Unknown',
        h.value ?? 'Unavailable',
        this.getGain(h) ?? 'Unavailable',
        h.price_source ?? '',
        this.dateLabel(h.position_as_of),
        this.quoteDateLabel(h),
      ])
    );
  }

  startEditNickname(accountId: number, currentLabel: string): void {
    this.editingNicknameFor = accountId;
    this.nicknameDraft = currentLabel;
    this.nicknameSaveError = '';
  }

  cancelEditNickname(): void {
    if (this.savingNickname) return;
    this.editingNicknameFor = null;
    this.nicknameDraft = '';
    this.nicknameSaveError = '';
  }

  saveNickname(): void {
    const id = this.editingNicknameFor;
    if (id === null || this.savingNickname) return;
    this.savingNickname = true;
    this.nicknameSaveError = '';
    this.financeService.setAccountNickname(id, this.nicknameDraft.trim() || null)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: () => {
          this.savingNickname = false;
          this.cancelEditNickname();
          this.cdr.markForCheck();
        },
        error: () => {
          this.savingNickname = false;
          this.nicknameSaveError = 'The nickname could not be saved. Try again.';
          this.cdr.markForCheck();
        },
      });
  }

  // Fidelity import (replaces positions for accounts in CSV)
  openFidelityImportModal() {
    this.showFidelityImportModal = true;
    this.fidelityImportStep = 'upload';
    this.fidelityImportFile = null;
    this.fidelityImportPreview = null;
    this.fidelityImportError = '';
    this.fidelityAccountReplacements = [];
    this.selectedFidelityAccounts.clear();
    this.cdr.markForCheck();
  }

  closeFidelityImportModal() {
    this.showFidelityImportModal = false;
    this.fidelityImportFile = null;
    this.fidelityImportPreview = null;
    this.fidelityImportError = '';
    this.selectedFidelityAccounts.clear();
  }

  onFidelityFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.fidelityImportFile = file;
    this.fidelityImportError = '';
    this.cdr.markForCheck();
  }

  runFidelityPreview() {
    if (this.fidelityImportParsing) return;
    if (!this.fidelityImportFile) {
      this.showFidelityImportError('Choose a Fidelity positions CSV file first.');
      return;
    }
    this.fidelityImportError = '';
    this.fidelityImportParsing = true;
    this.financeService
      .previewFidelityImport(this.fidelityImportFile)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (preview) => {
          if (!preview.rows.length) {
            this.fidelityImportParsing = false;
            this.showFidelityImportError(fidelityImportError('No positions'));
            return;
          }
          this.selectedFidelityAccounts.clear();
          // select all for replace
          for (const row of preview.rows) {
            this.selectedFidelityAccounts.add(row.account_mask);
          }
          this.financeService.getBrokerageAccounts().pipe(takeUntil(this.destroy$)).subscribe({
            next: accounts => {
              this.fidelityImportParsing = false;
              this.fidelityImportPreview = preview;
              this.fidelityImportStep = 'preview';
              this.knownBrokerageAccounts = accounts;
              this.fidelityAccountReplacements = replacementPreviewForAccounts(
                preview.rows,
                this.holdings,
                this.selectedFidelityAccounts,
                accounts,
              );
              this.cdr.markForCheck();
            },
            error: () => {
              this.fidelityImportParsing = false;
              this.showFidelityImportError("Couldn't load your Fidelity accounts. Try again.");
            },
          });
          this.cdr.markForCheck();
        },
        error: (error: unknown) => {
          this.fidelityImportParsing = false;
          this.showFidelityImportError(fidelityImportError(error instanceof Error ? error.message : null));
        },
      });
  }

  private showFidelityImportError(message: string) {
    this.fidelityImportError = message;
    this.cdr.markForCheck();
    setTimeout(() => {
      if (!this.destroyed && this.showFidelityImportModal) {
        document.getElementById('fidelity-import-error')?.focus();
      }
    });
  }

  get selectedFidelityRows() {
    return this.fidelityImportPreview?.rows.filter(row => this.selectedFidelityAccounts.has(row.account_mask)) ?? [];
  }

  get existingFidelityHoldingCount(): number {
    const accountIds = new Set(this.knownBrokerageAccounts
      .filter(account => isFidelityAccount(account, this.holdings) && this.selectedFidelityAccounts.has(account.account_mask.trim()))
      .map(account => Number(account.id)));
    const masks = new Set(Array.from(this.selectedFidelityAccounts, mask => mask.trim().toLocaleLowerCase()));
    return this.holdings.filter(holding => {
      if (holding.brokerage_account_id != null) {
        if (accountIds.has(Number(holding.brokerage_account_id))) return true;
        if (this.knownBrokerageAccounts.some(account => Number(account.id) === Number(holding.brokerage_account_id))) return false;
      }
      // Activation also recognizes old imported positions without a linked account.
      const label = String(holding.account_display || '').trim().toLocaleLowerCase();
      if (!label.startsWith('fidelity')) return false;
      const suffix = label.split('···').at(-1)?.trim().split(/[\s(]/, 1)[0] || '';
      return masks.has(suffix);
    }).length;
  }

  get fidelityReplaceSummary(): string {
    const rows = this.selectedFidelityRows;
    const value = rows.some(row => row.market_value == null) ? null
      : rows.reduce((total, row) => total + (row.market_value ?? 0), 0);
    return fidelityReplaceLine(rows.length, value, this.existingFidelityHoldingCount);
  }

  async commitFidelityImport() {
    if (!this.fidelityImportPreview || !this.fidelityImportFile) return;
    const selectedMasks = Array.from(this.selectedFidelityAccounts);
    if (!selectedMasks.length) {
      this.fidelityImportError = 'No accounts selected to replace.';
      this.cdr.markForCheck();
      return;
    }
    const rowsToSend = this.fidelityImportPreview.rows.filter(r =>
      this.selectedFidelityAccounts.has(r.account_mask)
    );
    if (!rowsToSend.length) {
      this.fidelityImportError = 'Select accounts to import.';
      this.cdr.markForCheck();
      return;
    }
    this.fidelityImportError = '';

    const ok = await this.confirmService.ask(
      'Replace Fidelity holdings?',
      fidelityConfirmBody(rowsToSend.length, this.existingFidelityHoldingCount),
      'Replace',
      'Cancel'
    );
    if (!ok || this.destroyed) return;

    const session = this.financeService.sessionToken;
    this.fidelityImportCommitting = true;
    this.cdr.markForCheck();
    this.financeService
      .commitFidelityImport(this.fidelityImportPreview.filename, rowsToSend, selectedMasks)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: FidelityCommitResult) => {
          if (!this.sameSession(session)) return;
          this.fidelityImportCommitting = false;
          this.closeFidelityImportModal();
          this.toastService.success(fidelityImportToast(res.inserted));
          this.loadResumableFidelityStages();
          this.cdr.markForCheck();
        },
        error: () => {
          if (!this.sameSession(session)) return;
          this.fidelityImportCommitting = false;
          this.toastService.error('Replacement is staged and can be resumed after the interruption.');
          this.loadResumableFidelityStages();
          this.cdr.markForCheck();
        },
      });
  }

  isFidelityAccountSelected(mask: string): boolean {
    return this.selectedFidelityAccounts.has(mask);
  }

  toggleFidelityAccount(mask: string) {
    if (this.selectedFidelityAccounts.has(mask)) {
      this.selectedFidelityAccounts.delete(mask);
    } else {
      this.selectedFidelityAccounts.add(mask);
    }
    if (this.fidelityImportPreview) {
      this.fidelityAccountReplacements = replacementPreviewForAccounts(
        this.fidelityImportPreview.rows,
        this.holdings,
        this.selectedFidelityAccounts,
        this.knownBrokerageAccounts,
      );
    }
    this.cdr.markForCheck();
  }

  // Helpers for modal using display string (simple parse for demo)
  isFidelityAccountSelectedForDisplay(display: string): boolean {
    const mask = this.extractMaskFromDisplay(display);
    return this.selectedFidelityAccounts.has(mask);
  }

  toggleFidelityAccountFromDisplay(display: string) {
    const mask = this.extractMaskFromDisplay(display);
    this.toggleFidelityAccount(mask);
  }

  private extractMaskFromDisplay(display: string): string {
    // "Fidelity ···Z21741448 (Individual)" -> "Z21741448"
    const m = display.match(/···([^ (]+)/);
    return m ? m[1] : display;
  }
}
