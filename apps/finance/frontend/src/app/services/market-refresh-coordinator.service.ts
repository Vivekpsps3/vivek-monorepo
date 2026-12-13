import { vaultUnlockHref } from '@vivek/ui';
import { Injectable, inject } from '@angular/core';
import { OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, firstValueFrom, takeUntil, timeout } from 'rxjs';
import { isoDateInZone } from '@vivek/browser';
import { authNavigation } from '@vivek/ui';
import { SESSION_CONTEXT } from '@vivek/ui';
import { FINANCE_COLLECTIONS } from '../crypto/encrypted-store.persistence';
import { EncryptedCollection } from '../crypto/encrypted-store.service';
import { financeTabId, lockedHere, wipeDek } from '../crypto/dek-holder';
import { acceptLockNotice, VAULT_SYNC_CHANNEL, type LockSessionNotice } from '../crypto/lock-notice';
import { VaultService } from '../crypto/vault.service';
import { FinancePricePrefsService } from '../core/finance-price-prefs.service';
import { MarketPriceQuote } from '../models/transaction.model';
import { FinanceService } from './finance.service';
import { ToastService, failureCopy } from '@vivek/ui';

export type MarketRefreshPhase = 'idle' | 'refreshing' | 'complete' | 'partial' | 'failed';

export interface MarketRefreshFailure {
  symbol: string;
  message: string;
}

export interface MarketRefreshState {
  phase: MarketRefreshPhase;
  automatic: boolean;
  totalSymbols: number;
  completedSymbols: number;
  updatedHoldings: number;
  updatedEmployerValuations: number;
  failures: MarketRefreshFailure[];
  startedAt: string | null;
  finishedAt: string | null;
}

export interface MarketSymbolRefreshResult {
  symbol: string;
  holdingsUpdated: number;
  employerValuationsUpdated: number;
  failedRecords: string[];
  error?: string;
}

interface TabMessage {
  version: 1;
  userId: number;
  kind: 'invalidate' | 'lock' | 'signout';
  collections?: EncryptedCollection[];
  tabId?: string;
}

const EMPTY_STATE: MarketRefreshState = {
  phase: 'idle',
  automatic: false,
  totalSymbols: 0,
  completedSymbols: 0,
  updatedHoldings: 0,
  updatedEmployerValuations: 0,
  failures: [],
  startedAt: null,
  finishedAt: null,
};

const SYMBOL_PATTERN = /^[A-Z][A-Z0-9.-]*$/;
const MAX_CONCURRENT_QUOTES = 4;
const QUOTE_TIMEOUT_MS = 12_000;

@Injectable({ providedIn: 'root' })
export class MarketRefreshCoordinatorService implements OnDestroy {
  private readonly auth = inject(SESSION_CONTEXT);
  private readonly finance = inject(FinanceService);
  private readonly vault = inject(VaultService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly pricePrefs = inject(FinancePricePrefsService);
  private readonly stateSubject = new BehaviorSubject<MarketRefreshState>({ ...EMPTY_STATE });
  private readonly destroy$ = new Subject<void>();
  private sessionCancel$ = new Subject<void>();
  readonly status$ = this.stateSubject.asObservable();
  readonly disclosure = 'Price checks send ticker symbols only. Shares, balances and plans stay encrypted in this browser.';
  /**
   * Announce the first batch once, including an empty list when there are no tickers.
   * disclosedSymbols includes later batches as they start.
   */
  private readonly firstAutoCheckSubject = new Subject<readonly string[]>();
  readonly firstAutoCheck$ = this.firstAutoCheckSubject.asObservable();
  private sentSymbols: string[] = [];
  private announcedAutomaticCheck = false;

  private channel: BroadcastChannel | null = null;
  private activeUserId: number | null = null;
  private observedUserId: number | null = null;
  private activeSessionKey: string | null = null;
  private activeSessionToken: number | null = null;
  private automaticSessionKey: string | null = null;
  private operationId = 0;
  private inFlightSymbols = new Map<string, Promise<MarketSymbolRefreshResult>>();
  private pendingInvalidations = new Set<EncryptedCollection>();
  private invalidationTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(VAULT_SYNC_CHANNEL);
      this.channel.onmessage = event => void this.receiveTabMessage(event.data);
    }
    this.auth.user$.pipe(takeUntil(this.destroy$)).subscribe(user => {
      const nextUserId = user?.id ?? null;
      if (this.observedUserId !== nextUserId) {
        this.pricePrefs.clearOwner();
        this.clearPendingInvalidations();
        this.endSession();
      }
      this.observedUserId = nextUserId;
      this.activeUserId = user?.id ?? null;
    });
    this.finance.dataChanges$.pipe(takeUntil(this.destroy$)).subscribe(change => {
      if (change.source === 'local') this.queueInvalidation(change.collections);
    });
  }

  get currentState(): MarketRefreshState {
    return this.stateSubject.value;
  }

  /** Symbols requested by the automatic check in this session. */
  get disclosedSymbols(): readonly string[] {
    return this.sentSymbols;
  }

  /** True after this session has announced its automatic symbol list. */
  get automaticCheckAnnounced(): boolean {
    return this.announcedAutomaticCheck;
  }

  ngOnDestroy(): void {
    this.endSession();
    this.clearPendingInvalidations();
    this.channel?.close();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Called by the authenticated shell after both account validation and vault unlock. */
  startForSession(userId: number, sessionToken = this.finance.sessionToken): void {
    const key = `${userId}:${sessionToken}`;
    if (this.activeSessionKey !== key) {
      this.operationId += 1;
      this.cancelSessionWork();
      this.clearPendingInvalidations();
      this.activeSessionKey = key;
      this.activeSessionToken = sessionToken;
      this.automaticSessionKey = null;
      this.inFlightSymbols.clear();
      this.sentSymbols = [];
      this.announcedAutomaticCheck = false;
      this.stateSubject.next({ ...EMPTY_STATE });
    }
    this.activeUserId = userId;
    if (!this.pricePrefs.autoCheck(userId)) return;
    if (this.automaticSessionKey === key) return;
    this.automaticSessionKey = key;
    void this.refreshConfiguredSymbols(true);
  }

  endSession(): void {
    this.operationId += 1;
    this.cancelSessionWork();
    this.activeSessionKey = null;
    this.activeSessionToken = null;
    this.automaticSessionKey = null;
    this.inFlightSymbols.clear();
    this.sentSymbols = [];
    this.announcedAutomaticCheck = false;
    this.clearPendingInvalidations();
    if (this.stateSubject.value.phase !== 'idle') this.stateSubject.next({ ...EMPTY_STATE });
  }

  refreshNow(): Promise<MarketRefreshState> {
    return this.refreshConfiguredSymbols(false);
  }

  async refreshSymbol(rawSymbol: string): Promise<MarketSymbolRefreshResult> {
    const symbol = rawSymbol.trim().toUpperCase();
    if (!SYMBOL_PATTERN.test(symbol)) throw new Error('Enter a valid ticker symbol.');
    this.assertActiveSession();
    const token = this.activeSessionToken!;
    const operation = this.operationId;
    const refreshing = this.stateSubject.value.phase === 'refreshing';
    const alreadyInFlight = this.inFlightSymbols.has(symbol);
    const result = await this.fetchAndApply(symbol, token);
    if (operation !== this.operationId) return result;
    // The shell aggregate owns progress while a session refresh is active. A
    // concurrent one-off request may share a ticker or add another ticker, but
    // neither should inflate or prematurely finish the aggregate counters.
    if (!refreshing && !alreadyInFlight) this.recordManualSymbolResult(result);
    return result;
  }

  broadcastSignOut(): void {
    this.broadcastSessionMessage('signout');
  }

  private async refreshConfiguredSymbols(automatic: boolean): Promise<MarketRefreshState> {
    this.assertActiveSession();
    const operation = ++this.operationId;
    const sessionKey = this.activeSessionKey!;
    const token = this.activeSessionToken!;
    try {
      // ST-03 (F10): read the symbols before announcing anything. With no
      // valid tickers there is no refresh: never emit 'refreshing', never
      // set finishedAt, never toast — the state just ends idle.
      const symbols = [...new Set((await this.finance.getConfiguredMarketSymbols())
        .map(value => value.trim().toUpperCase())
        .filter(value => SYMBOL_PATTERN.test(value)))].sort();
      this.assertCurrentOperation(sessionKey, token, operation);
      const allowed = () => !automatic || (this.activeUserId != null && this.pricePrefs.autoCheck(this.activeUserId));
      if (!allowed()) return this.currentState;
      if (!symbols.length) {
        if (automatic) this.announceAutomaticCheck();
        const idle = { ...EMPTY_STATE, phase: 'idle' as const, automatic };
        this.stateSubject.next(idle);
        return idle;
      }
      this.stateSubject.next({
        ...EMPTY_STATE,
        phase: 'refreshing',
        automatic,
        startedAt: new Date().toISOString(),
      });
      this.stateSubject.next({ ...this.stateSubject.value, totalSymbols: symbols.length });
      const results: MarketSymbolRefreshResult[] = [];
      let index = 0;
      const worker = async (): Promise<void> => {
        while (index < symbols.length) {
          this.assertCurrentOperation(sessionKey, token, operation);
          // Opting out during an earlier batch must keep queued symbols private.
          if (!allowed()) return;
          const symbol = symbols[index++];
          if (automatic) this.sentSymbols.push(symbol);
          const result = await this.fetchAndApply(symbol, token);
          results.push(result);
          this.publishProgress(operation, result, symbols.length);
        }
      };
      const workers = Array.from({ length: Math.min(MAX_CONCURRENT_QUOTES, symbols.length) }, () => worker());
      if (automatic) this.announceAutomaticCheck();
      await Promise.all(workers);
      this.assertCurrentOperation(sessionKey, token, operation);
      const failures = results.flatMap(result => [
        ...(result.error ? [{ symbol: result.symbol, message: result.error }] : []),
        ...(result.failedRecords.length ? [{ symbol: result.symbol, message: 'Some saved records could not be updated; their prior values remain.' }] : []),
      ]);
      const current = this.stateSubject.value;
      const savedRecords = results.reduce(
        (total, result) => total + result.holdingsUpdated + result.employerValuationsUpdated,
        0
      );
      const complete: MarketRefreshState = {
        ...current,
        totalSymbols: results.length,
        phase: failures.length ? (savedRecords ? 'partial' : 'failed') : 'complete',
        failures,
        finishedAt: new Date().toISOString(),
      };
      this.stateSubject.next(complete);
      return complete;
    } catch (error) {
      if (this.activeSessionKey !== sessionKey || this.activeSessionToken !== token || operation !== this.operationId) return this.stateSubject.value;
      const current = this.stateSubject.value;
      const failed: MarketRefreshState = {
        ...current,
        phase: 'failed',
        failures: [{ symbol: 'Prices', message: this.errorMessage(error) }],
        finishedAt: new Date().toISOString(),
      };
      this.stateSubject.next(failed);
      return failed;
    }
  }

  private announceAutomaticCheck(): void {
    this.announcedAutomaticCheck = true;
    this.firstAutoCheckSubject.next(this.sentSymbols);
  }

  private fetchAndApply(symbol: string, sessionToken: number): Promise<MarketSymbolRefreshResult> {
    const current = this.inFlightSymbols.get(symbol);
    if (current) return current;
    const sessionCancel = this.sessionCancel$;
    const request = (async (): Promise<MarketSymbolRefreshResult> => {
      try {
        this.assertActiveSession();
        if (sessionToken !== this.activeSessionToken || sessionToken !== this.finance.sessionToken) throw new Error('Vault session changed');
        const quote = await firstValueFrom(
          this.finance.lookupSharePrice(symbol, true).pipe(timeout(QUOTE_TIMEOUT_MS), takeUntil(sessionCancel))
        );
        this.assertUsableQuote(quote, symbol);
        if (sessionToken !== this.activeSessionToken || sessionToken !== this.finance.sessionToken) throw new Error('Vault session changed');
        const applied = await this.finance.applyMarketQuoteForSymbol(symbol, quote, sessionToken);
        if (sessionToken !== this.activeSessionToken || sessionToken !== this.finance.sessionToken) throw new Error('Vault session changed');
        return { symbol, ...applied };
      } catch (error) {
        if (sessionToken !== this.activeSessionToken || sessionToken !== this.finance.sessionToken) {
          return { symbol, holdingsUpdated: 0, employerValuationsUpdated: 0, failedRecords: [], error: 'Refresh stopped because the vault session changed.' };
        }
        return { symbol, holdingsUpdated: 0, employerValuationsUpdated: 0, failedRecords: [], error: this.errorMessage(error) };
      }
    })().finally(() => {
      if (this.inFlightSymbols.get(symbol) === request) this.inFlightSymbols.delete(symbol);
    });
    this.inFlightSymbols.set(symbol, request);
    return request;
  }

  private assertUsableQuote(quote: MarketPriceQuote, symbol: string): void {
    if (!quote?.valid || quote.symbol?.trim().toUpperCase() !== symbol) throw new Error('Market service returned a different or unavailable ticker.');
    if (!Number.isFinite(quote.price) || quote.price <= 0) throw new Error('Market service returned an invalid price.');
    const date = quote.quote_date || '';
    if (!isValidDate(date) || date > isoDateInZone(new Date(), 'America/Los_Angeles')) throw new Error('Market service returned an invalid or future trading date.');
  }

  private publishProgress(operation: number, result: MarketSymbolRefreshResult, total: number): void {
    if (operation !== this.operationId || this.stateSubject.value.phase !== 'refreshing') return;
    const current = this.stateSubject.value;
    const failures = current.failures.filter(item => item.symbol !== result.symbol);
    if (result.error) failures.push({ symbol: result.symbol, message: result.error });
    else if (result.failedRecords.length) failures.push({ symbol: result.symbol, message: 'Some saved records could not be updated; their prior values remain.' });
    this.stateSubject.next({
      ...current,
      totalSymbols: total,
      completedSymbols: current.completedSymbols + 1,
      updatedHoldings: current.updatedHoldings + result.holdingsUpdated,
      updatedEmployerValuations: current.updatedEmployerValuations + result.employerValuationsUpdated,
      failures,
      phase: 'refreshing',
    });
  }

  private recordManualSymbolResult(result: MarketSymbolRefreshResult): void {
    const current = this.stateSubject.value;
    const failures = result.error
      ? [...current.failures.filter(item => item.symbol !== result.symbol), { symbol: result.symbol, message: result.error }]
      : result.failedRecords.length
        ? [...current.failures.filter(item => item.symbol !== result.symbol), { symbol: result.symbol, message: 'Some saved records could not be updated; their prior values remain.' }]
        : current.failures.filter(item => item.symbol !== result.symbol);
    const refreshing = current.phase === 'refreshing';
    const totalSymbols = refreshing
      ? current.totalSymbols
      : Math.max(current.totalSymbols, current.completedSymbols + 1, 1);
    this.stateSubject.next({
      ...current,
      phase: refreshing ? 'refreshing' : failures.length ? 'partial' : 'complete',
      totalSymbols,
      completedSymbols: refreshing
        ? current.completedSymbols
        : Math.min(totalSymbols, Math.max(current.completedSymbols + 1, 1)),
      updatedHoldings: current.updatedHoldings + result.holdingsUpdated,
      updatedEmployerValuations: current.updatedEmployerValuations + result.employerValuationsUpdated,
      failures,
      finishedAt: refreshing ? current.finishedAt : new Date().toISOString(),
    });
  }

  private assertActiveSession(): void {
    if (!this.activeSessionKey || this.activeSessionToken == null || !this.vault.isUnlocked) {
      throw new Error('Unlock the vault before refreshing prices.');
    }
  }

  private assertCurrentOperation(sessionKey: string, token: number, operation: number): void {
    if (this.activeSessionKey !== sessionKey || this.activeSessionToken !== token || this.finance.sessionToken !== token || operation !== this.operationId) {
      throw new Error('Market refresh stopped because the vault session changed.');
    }
  }

  private errorMessage(error: unknown): string {
    if ((error as any)?.name === 'TimeoutError') return 'Market service timed out. Saved prices remain available.';
    if (error instanceof Error && error.message && error.message !== 'Vault session changed') return `${error.message} Saved prices remain available.`;
    return 'Market quote could not be refreshed. Saved prices remain available.';
  }

  private queueInvalidation(collections: EncryptedCollection[]): void {
    if (this.activeUserId == null || !this.channel) return;
    for (const collection of collections) this.pendingInvalidations.add(collection);
    if (this.invalidationTimer) return;
    this.invalidationTimer = setTimeout(() => {
      this.invalidationTimer = null;
      const pending = [...this.pendingInvalidations];
      this.pendingInvalidations.clear();
      if (pending.length && this.activeUserId != null) {
        this.channel?.postMessage({ version: 1, userId: this.activeUserId, kind: 'invalidate', collections: pending } satisfies TabMessage);
      }
    }, 40);
  }

  private clearPendingInvalidations(): void {
    if (this.invalidationTimer) clearTimeout(this.invalidationTimer);
    this.invalidationTimer = null;
    this.pendingInvalidations.clear();
  }

  private cancelSessionWork(): void {
    this.sessionCancel$.next();
    this.sessionCancel$.complete();
    this.sessionCancel$ = new Subject<void>();
  }

  private broadcastSessionMessage(kind: 'lock' | 'signout', originTabId?: string): void {
    if (this.activeUserId == null || !this.channel) return;
    const tabId = kind === 'lock' ? originTabId ?? financeTabId() : undefined;
    this.channel.postMessage({ version: 1, userId: this.activeUserId, kind, tabId } satisfies TabMessage);
  }

  private async receiveTabMessage(message: unknown): Promise<void> {
    const notice = acceptLockNotice(message, this.auth.currentUser?.id ?? null);
    if (notice) {
      await this.applyRemoteLifecycle(notice);
      return;
    }
    if (!isInvalidateMessage(message) || message.userId !== this.auth.currentUser?.id) return;
    if (!this.vault.isUnlocked || !message.collections?.length) return;
    try {
      await this.finance.refreshCollectionsFromAnotherTab(message.collections);
    } catch {
      if (this.vault.isUnlocked) {
        this.toast.error(failureCopy('refresh', 'this vault'), {
          label: 'Reload',
          run: () => window.location.reload(),
        });
      }
    }
  }

  /** Finance's own reaction. Shell subscribers keep theirs. Lock acceptance lives in acceptLockNotice. */
  private async applyRemoteLifecycle(notice: LockSessionNotice): Promise<void> {
    if (notice.kind === 'lock' && lockedHere()) {
      wipeDek();
      return;
    }
    this.endSession();
    this.finance.clearSessionState();
    if (notice.kind === 'signout') {
      await Promise.resolve()
        .then(() => this.auth.clearLocalSession())
        .then(() => { authNavigation.goToLogin(false); })
        .catch(() => undefined);
      return;
    }
    // Remote lock (F5 §1): on a Finance route, go to unlock keeping the
    // return path; on Hub/Settings don't navigate — those surfaces read
    // vault.isUnlocked themselves. An unknown URL means the embedded
    // Finance context, which always lands on the unlock screen.
    const url = this.router.url || '';
    if (url.split('?')[0] === '/finance' || (url.startsWith('/finance/') && !url.startsWith('/finance/vault/'))) {
      await this.router.navigateByUrl(vaultUnlockHref(url));
    } else if (url === '' || url.startsWith('/finance/vault/')) {
      await this.router.navigateByUrl('/finance/vault/unlock');
    }
  }
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isInvalidateMessage(value: unknown): value is TabMessage {
  const item = value as Partial<TabMessage> | null;
  return !!item && item.version === 1 && Number.isInteger(item.userId) && item.kind === 'invalidate'
    && Array.isArray(item.collections) && item.collections.every(collection =>
      (FINANCE_COLLECTIONS as readonly string[]).includes(collection));
}
