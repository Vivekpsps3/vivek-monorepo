import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Observable, Subject, map, of, throwError } from 'rxjs';
import { isoDateInZone } from '@vivek/browser';
import { SESSION_CONTEXT, authNavigation, type SessionPort } from '@vivek/ui';
import { financeTabId, hasDek, holdDek, readLockEpoch, wipeDek } from '../crypto/dek-holder';
import { createVaultMaterial } from '../crypto/vault-crypto';
import { clearFinanceSessionStorage } from '../crypto/dek-store';
import { VaultService } from '../crypto/vault.service';
import type { SessionUser } from '@vivek/auth';
import type { MarketPriceQuote } from '../models/transaction.model';
import { FinancePricePrefsService } from '../core/finance-price-prefs.service';
import { FinanceService, type FinanceDataChange } from './finance.service';
import { MarketRefreshCoordinatorService } from './market-refresh-coordinator.service';

function pauseNextOpen(): { ready: Promise<void>; release: () => void; restore: () => void } {
  const realOpen = indexedDB.open.bind(indexedDB);
  let release!: () => void;
  let markReady!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const ready = new Promise<void>(resolve => { markReady = resolve; });
  let armed = true;
  spyOn(indexedDB, 'open').and.callFake((name: string, version?: number) => {
    if (!armed) return realOpen(name, version);
    armed = false;
    const real = realOpen(name, version);
    let db: IDBDatabase | null = null;
    let failure: DOMException | null = null;
    let onsuccess: ((ev: Event) => void) | null = null;
    let onerror: ((ev: Event) => void) | null = null;
    let onupgradeneeded: ((ev: Event) => void) | null = null;
    let upgrade: Event | null = null;
    const fake = {} as IDBOpenDBRequest;
    const replayUpgrade = () => { if (upgrade && onupgradeneeded) onupgradeneeded.call(fake, upgrade); };
    Object.defineProperties(fake, {
      result: { configurable: true, get: () => db },
      error: { configurable: true, get: () => failure },
      onsuccess: { configurable: true, get: () => onsuccess, set: (fn: (ev: Event) => void) => { onsuccess = fn; } },
      onerror: { configurable: true, get: () => onerror, set: (fn: (ev: Event) => void) => { onerror = fn; } },
      onupgradeneeded: { configurable: true, get: () => onupgradeneeded, set: (fn: (ev: Event) => void) => { onupgradeneeded = fn; replayUpgrade(); } },
    });
    real.onupgradeneeded = ev => { db = real.result; upgrade = ev; replayUpgrade(); };
    real.onsuccess = () => { db = real.result; markReady(); void gate.then(() => onsuccess?.call(fake, new Event('success'))); };
    real.onerror = () => { failure = real.error; markReady(); void gate.then(() => onerror?.call(fake, new Event('error'))); };
    return fake;
  });
  return { ready, release, restore: () => { delete (indexedDB as unknown as { open?: unknown }).open; } };
}

describe('MarketRefreshCoordinatorService', () => {
  let coordinator: MarketRefreshCoordinatorService;
  let users: BehaviorSubject<any>;
  let finance: jasmine.SpyObj<FinanceService> & { sessionToken: number; dataChanges$: Subject<any> };
  let vault: { isUnlocked: boolean };
  let router: jasmine.SpyObj<Router>;
  let auth: any;

  const quote = (symbol: string, values: Record<string, unknown> = {}) => ({
    symbol, price: 125, price_source: 'live_eod', quote_date: isoDateInZone(new Date(), 'America/Los_Angeles'), valid: true, ...values,
  });

  beforeEach(() => {
    users = new BehaviorSubject<any>({ id: 7, username: 'sam' });
    finance = jasmine.createSpyObj<FinanceService>('FinanceService', [
      'getConfiguredMarketSymbols', 'lookupSharePrice', 'applyMarketQuoteForSymbol', 'refreshCollectionsFromAnotherTab', 'clearSessionState',
    ]) as any;
    finance.sessionToken = 11;
    finance.dataChanges$ = new Subject<any>();
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL', 'AAPL', 'FORMERCO']);
    finance.lookupSharePrice.and.callFake((symbol: string) => of(quote(symbol)) as any);
    finance.applyMarketQuoteForSymbol.and.callFake(async (symbol: string) => ({
      holdingsUpdated: symbol === 'AAPL' ? 2 : 0,
      employerValuationsUpdated: symbol === 'FORMERCO' ? 1 : 0,
      failedRecords: [],
    } as any));
    finance.refreshCollectionsFromAnotherTab.and.resolveTo();
    auth = { user$: users.asObservable(), currentUser: users.value, clearLocalSession: jasmine.createSpy('clearLocalSession') };
    vault = { isUnlocked: true };
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    TestBed.configureTestingModule({
      providers: [
        MarketRefreshCoordinatorService,
        { provide: SESSION_CONTEXT, useValue: auth },
        { provide: FinanceService, useValue: finance },
        { provide: VaultService, useValue: vault },
        { provide: Router, useValue: router },
      ],
    });
    coordinator = TestBed.inject(MarketRefreshCoordinatorService);
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  async function waitForFinished(): Promise<any> {
    return new Promise(resolve => {
      const subscription = coordinator.status$.subscribe(state => {
        if (state.phase === 'complete' || state.phase === 'partial' || state.phase === 'failed') {
          subscription.unsubscribe();
          resolve(state);
        }
      });
    });
  }

  it('starts once per authenticated unlocked session and deduplicates holding and former-employer tickers', async () => {
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    const state = await finished;

    expect(state.phase).toBe('complete');
    expect(finance.lookupSharePrice.calls.count()).toBe(2);
    expect(finance.lookupSharePrice).toHaveBeenCalledWith('AAPL', true);
    expect(finance.lookupSharePrice).toHaveBeenCalledWith('FORMERCO', true);
    expect(finance.applyMarketQuoteForSymbol).toHaveBeenCalledWith('FORMERCO', jasmine.any(Object), 11);
    coordinator.startForSession(7, 11);
    expect(finance.lookupSharePrice.calls.count()).toBe(2);
  });

  it('skips the automatic check when the user turned it off, but manual refresh still works', async () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    prefs.setAutoCheck(7, false);
    let autoCheckEmissions = 0;
    coordinator.firstAutoCheck$.subscribe(() => { autoCheckEmissions += 1; });
    coordinator.startForSession(7, 11);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(finance.getConfiguredMarketSymbols).not.toHaveBeenCalled();
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
    expect(autoCheckEmissions).toBe(0);
    expect(coordinator.currentState.phase).toBe('idle');
    expect(coordinator.automaticCheckAnnounced).toBeFalse();

    const state = await coordinator.refreshNow();
    expect(state.phase).toBe('complete');
    expect(finance.lookupSharePrice.calls.count()).toBe(2);
    expect(finance.lookupSharePrice.calls.allArgs()).toEqual([['AAPL', true], ['FORMERCO', true]]);
    expect(coordinator.disclosedSymbols).toEqual([]);
    expect(localStorage.getItem('finance-auto-price-check:7')).toBe('off');
    expect(prefs.autoCheck(8)).toBeTrue();
  });

  it('does not refresh on the next unlock while that user stays off (PRICE1)', async () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    prefs.setAutoCheck(7, false);
    coordinator.startForSession(7, 11);
    await Promise.resolve();
    coordinator.endSession();
    finance.sessionToken = 12;
    coordinator.startForSession(7, 12);
    await Promise.resolve();
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
    expect(prefs.autoCheck(7)).toBeFalse();
  });

  it('keeps the off preference for one user and checks prices for another (PRICE1)', async () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    prefs.setAutoCheck(7, false);
    coordinator.startForSession(7, 11);
    await Promise.resolve();
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
    coordinator.endSession();
    finance.sessionToken = 12;
    const finished = waitForFinished();
    coordinator.startForSession(8, 12);
    const state = await finished;
    expect(state.phase).toBe('complete');
    expect(finance.lookupSharePrice.calls.count()).toBe(2);
    expect(prefs.autoCheck(7)).toBeFalse();
    expect(prefs.autoCheck(8)).toBeTrue();
    expect(coordinator.disclosedSymbols).toEqual(['AAPL', 'FORMERCO']);
  });

  it('keeps a temporary opt-out through a lock but drops it at sign-out', async () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    spyOn(Storage.prototype, 'setItem').and.throwError('quota');
    prefs.setAutoCheck(7, false);
    coordinator.startForSession(7, 11);
    coordinator.endSession();
    finance.sessionToken = 12;
    coordinator.startForSession(7, 12);
    expect(finance.getConfiguredMarketSymbols).not.toHaveBeenCalled();
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
    users.next(null);
    users.next({ id: 7, username: 'sam' });
    const finished = waitForFinished();
    coordinator.startForSession(7, 12);
    await finished;
    expect(prefs.problem(7)).toBe('');
    expect(finance.lookupSharePrice).toHaveBeenCalledTimes(2);
  });

  it('clears unsaved choices when the signed-in owner changes directly', () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    spyOn(Storage.prototype, 'setItem').and.throwError('quota');
    prefs.setAutoCheck(7, false);
    users.next({ id: 8, username: 'other' });
    users.next({ id: 7, username: 'sam' });
    expect(prefs.autoCheck(7)).toBeTrue();
    expect(prefs.problem(7)).toBe('');
  });

  it('rechecks permission after a delayed symbol read before sending anything', async () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    let release!: (symbols: string[]) => void;
    const pending = new Promise<string[]>(resolve => { release = resolve; });
    finance.getConfiguredMarketSymbols.and.returnValue(pending);
    coordinator.startForSession(7, 11);
    prefs.setAutoCheck(7, false);
    release(['AAPL']);
    await pending;
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
    expect(coordinator.automaticCheckAnnounced).toBeFalse();
    expect(coordinator.currentState.phase).toBe('idle');
  });

  it('stops queued automatic quotes at opt-out and discloses only dispatched tickers', async () => {
    const prefs = TestBed.inject(FinancePricePrefsService);
    const symbols = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE'];
    finance.getConfiguredMarketSymbols.and.resolveTo(symbols);
    const held = new Subject<void>();
    finance.lookupSharePrice.and.callFake(symbol => held.pipe(map(() => quote(symbol) as MarketPriceQuote)));
    const started = new Promise<void>(resolve => coordinator.firstAutoCheck$.subscribe(() => resolve()));
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    await started;
    expect(finance.lookupSharePrice).toHaveBeenCalledTimes(4);
    spyOn(Storage.prototype, 'setItem').and.throwError('blocked');
    prefs.setAutoCheck(7, false);
    held.next();
    const state = await finished;
    expect(finance.lookupSharePrice).toHaveBeenCalledTimes(4);
    expect(coordinator.disclosedSymbols).toEqual(['AAA', 'BBB', 'CCC', 'DDD']);
    expect(state.completedSymbols).toBe(4);
    expect(state.totalSymbols).toBe(4);
  });

  it('checks prices when preference storage throws, because the default stays on', async () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('blocked');
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    const state = await finished;
    expect(state.phase).toBe('complete');
    expect(finance.lookupSharePrice.calls.count()).toBe(2);
  });

  it('emits firstAutoCheck$ once with the held symbols when the automatic check starts', async () => {
    const seen: string[][] = [];
    coordinator.firstAutoCheck$.subscribe(symbols => seen.push([...symbols]));
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    await finished;
    coordinator.startForSession(7, 11);
    expect(seen).toEqual([['AAPL', 'FORMERCO']]);
    expect(coordinator.disclosedSymbols).toEqual(['AAPL', 'FORMERCO']);
    expect(coordinator.automaticCheckAnnounced).toBeTrue();
    coordinator.endSession();
    expect(coordinator.disclosedSymbols).toEqual([]);
    expect(coordinator.automaticCheckAnnounced).toBeFalse();
  });

  it('continues after one symbol fails and reports a partial outcome', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL', 'MSFT']);
    finance.lookupSharePrice.and.callFake((symbol: string) => symbol === 'MSFT'
      ? throwError(() => new Error('provider unavailable'))
      : of(quote(symbol)) as any);
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    const state = await finished;

    expect(state.phase).toBe('partial');
    expect(state.completedSymbols).toBe(2);
    expect(state.updatedHoldings).toBe(2);
    expect(state.failures).toEqual([jasmine.objectContaining({ symbol: 'MSFT' })]);
    expect(finance.applyMarketQuoteForSymbol).toHaveBeenCalledTimes(1);
  });

  it('clears a prior failure and returns to complete when an explicit retry succeeds', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
    finance.lookupSharePrice.and.returnValue(throwError(() => new Error('provider unavailable')) as any);
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    await finished;

    finance.lookupSharePrice.and.returnValue(of(quote('AAPL')) as any);
    const result = await coordinator.refreshSymbol('AAPL');

    expect(result.error).toBeUndefined();
    expect(coordinator.currentState.phase).toBe('complete');
    expect(coordinator.currentState.failures).toEqual([]);
  });

  it('does not count a manual request twice when it shares the active aggregate quote', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
    const pending = new Subject<any>();
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    finance.lookupSharePrice.and.callFake(() => {
      markStarted();
      return pending as Observable<any>;
    });
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    await started;
    const manual = coordinator.refreshSymbol('AAPL');
    pending.next(quote('AAPL'));
    pending.complete();
    await manual;
    const state = await finished;

    expect(state.phase).toBe('complete');
    expect(state.completedSymbols).toBe(1);
    expect(state.updatedHoldings).toBe(2);
  });

  it('keeps a one-off ticker out of the session refresh progress while it is active', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
    const aggregateQuote = new Subject<any>();
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    finance.lookupSharePrice.and.callFake((symbol: string) => {
      if (symbol === 'AAPL') {
        markStarted();
        return aggregateQuote as any;
      }
      return of(quote(symbol)) as any;
    });
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    await started;

    await coordinator.refreshSymbol('META');
    expect(coordinator.currentState.phase).toBe('refreshing');
    expect(coordinator.currentState.totalSymbols).toBe(1);
    expect(coordinator.currentState.completedSymbols).toBe(0);

    aggregateQuote.next(quote('AAPL'));
    aggregateQuote.complete();
    const state = await finished;
    expect(state.phase).toBe('complete');
    expect(state.completedSymbols).toBe(1);
    expect(state.updatedHoldings).toBe(2);
  });

  it('keeps a successful holding update when one employer record save fails', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
    finance.applyMarketQuoteForSymbol.and.resolveTo({
      holdingsUpdated: 1, employerValuationsUpdated: 0, failedRecords: ['employer valuation 9'],
    } as any);
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    const state = await finished;

    expect(state.phase).toBe('partial');
    expect(state.updatedHoldings).toBe(1);
    expect(state.failures[0].symbol).toBe('AAPL');
  });

  it('rejects a future trading date and preserves the prior saved quote', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
    finance.lookupSharePrice.and.returnValue(of(quote('AAPL', { quote_date: '2999-01-01' })) as any);
    const finished = waitForFinished();
    coordinator.startForSession(7, 11);
    const state = await finished;

    expect(state.phase).toBe('failed');
    expect(state.failures[0].message).toContain('future trading date');
    expect(finance.applyMarketQuoteForSymbol).not.toHaveBeenCalled();
  });

  it('reads the future-quote guard on the Los Angeles day, not the UTC day', async () => {
    // Monday 2026-10-12 17:30 in Los Angeles: Los Angeles is on 2026-10-12
    // while UTC is already on 2026-10-13, so a quote dated 2026-10-13 is a
    // future trading date even though it matches the UTC day.
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-10-12T17:30:00-07:00'));
    try {
      const futureQuote: MarketPriceQuote = {
        symbol: 'AAPL', price: 125, price_source: 'live_eod', quote_date: '2026-10-13', valid: true,
      };
      finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
      finance.lookupSharePrice.and.returnValue(of(futureQuote));
      const finished = waitForFinished();
      coordinator.startForSession(7, 11);
      const state = await finished;

      expect(state.phase).toBe('failed');
      expect(state.failures[0].message).toContain('future trading date');
      expect(finance.applyMarketQuoteForSymbol).not.toHaveBeenCalled();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('applies a quote dated the Los Angeles day during the Los Angeles evening', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-10-12T17:30:00-07:00'));
    try {
      const laQuote: MarketPriceQuote = {
        symbol: 'AAPL', price: 125, price_source: 'live_eod', quote_date: '2026-10-12', valid: true,
      };
      finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
      finance.lookupSharePrice.and.returnValue(of(laQuote));
      const finished = waitForFinished();
      coordinator.startForSession(7, 11);
      const state = await finished;

      expect(state.phase).toBe('complete');
      expect(finance.applyMarketQuoteForSymbol).toHaveBeenCalledWith('AAPL', jasmine.objectContaining({ quote_date: '2026-10-12' }), 11);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('does not apply a quote after the vault session changes while the request is pending', async () => {
    finance.getConfiguredMarketSymbols.and.resolveTo(['AAPL']);
    const pending = new Subject<any>();
    const cancelled = jasmine.createSpy('cancelled');
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    finance.lookupSharePrice.and.callFake(() => {
      markStarted();
      return new Observable<any>(subscriber => {
        const subscription = pending.subscribe(subscriber);
        return () => {
          cancelled();
          subscription.unsubscribe();
        };
      });
    });
    coordinator.startForSession(7, 11);
    await started;
    coordinator.endSession();
    finance.sessionToken = 12;
    expect(cancelled).toHaveBeenCalled();
    pending.next(quote('AAPL'));
    pending.complete();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(finance.applyMarketQuoteForSymbol).not.toHaveBeenCalled();
  });

  it('reloads only scoped encrypted snapshots from a matching tab invalidation', async () => {
    await (coordinator as any).receiveTabMessage({ version: 1, userId: 7, kind: 'invalidate', collections: ['holdings'] });
    await (coordinator as any).receiveTabMessage({ version: 1, userId: 8, kind: 'invalidate', collections: ['assets'] });

    expect(finance.refreshCollectionsFromAnotherTab).toHaveBeenCalledOnceWith(['holdings']);
  });
  it('ignores a lock from this tab and opens unlock for another tab', async () => {
    holdDek({} as CryptoKey);
    const receive = (tabId: string) => (coordinator as unknown as { receiveTabMessage(m: object): Promise<void> }).receiveTabMessage({ version: 1, userId: 7, kind: 'lock', tabId });
    await receive(financeTabId());
    await receive('other-tab');
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith('/finance/vault/unlock');
    router.navigateByUrl.calls.reset();
    wipeDek();
    await receive('other-tab');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('advances the lock epoch when a lock broadcast arrives while this tab is locked', async () => {
    wipeDek();
    const epoch = readLockEpoch();
    await (coordinator as unknown as { receiveTabMessage(message: object): Promise<void> }).receiveTabMessage({ version: 1, userId: 7, kind: 'lock', tabId: 'other-tab' });
    expect(readLockEpoch()).toBe(epoch + 1);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(finance.clearSessionState).not.toHaveBeenCalled();
  });

  it('does not call goToLogin until the delete is released for a sign-out broadcast', async () => {
    auth.clearLocalSession.and.callFake(() => clearFinanceSessionStorage());
    const goToLogin = spyOn(authNavigation, 'goToLogin');
    const paused = pauseNextOpen();
    try {
      const pending = (coordinator as unknown as { receiveTabMessage(message: object): Promise<void> }).receiveTabMessage({ version: 1, userId: 7, kind: 'signout' });
      await paused.ready;
      await new Promise(resolve => setTimeout(resolve, 30));
      expect(auth.clearLocalSession).toHaveBeenCalled();
      expect(goToLogin).not.toHaveBeenCalled();
      paused.release();
      await pending;
      expect(goToLogin).toHaveBeenCalledOnceWith(false);
    } finally {
      paused.release();
      paused.restore();
    }
  });
});

describe('cross-tab lock during unlock', () => {
  afterEach(() => { localStorage.removeItem('finance-dek'); TestBed.resetTestingModule(); });

  it('discards an in-progress unlock when another tab broadcasts a lock', async () => {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 7 });
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [
      MarketRefreshCoordinatorService, provideRouter([]),
      { provide: SESSION_CONTEXT, useValue: { user$: users, currentUser: { id: 7 } } as unknown as SessionPort },
      { provide: FinanceService, useValue: { sessionToken: 1, dataChanges$: new Subject<unknown>(), clearSessionState(): void { /* already locked */ } } as unknown as FinanceService },
    ] });
    const vault = TestBed.inject(VaultService);
    const coordinator = TestBed.inject(MarketRefreshCoordinatorService);
    await vault.whenReady();
    const payload = (await createVaultMaterial('correct-horse-battery', 1000)).setupPayload;
    vault.loadPublicStatus({ exists: true, kdf_salt_b64: payload.kdf_salt_b64, kdf_iterations: payload.kdf_iterations, wrapped_dek_b64: payload.wrapped_dek_b64 });
    wipeDek();
    let open: () => void = () => undefined;
    const gate = new Promise<void>(resolve => { open = () => resolve(); });
    let parked = false;
    const real = crypto.subtle.deriveKey.bind(crypto.subtle) as (...args: never[]) => Promise<unknown>;
    spyOn(crypto.subtle, 'deriveKey').and.callFake(((...args: never[]) => real(...args).then(async result => { parked = true; await gate; return result; })) as never);
    const pending = vault.unlock('correct-horse-battery');
    while (!parked) await new Promise(resolve => setTimeout(resolve, 0));
    const epoch = readLockEpoch();
    await (coordinator as unknown as { receiveTabMessage(message: object): Promise<void> }).receiveTabMessage({ version: 1, userId: 7, kind: 'lock', tabId: 'other-tab' });
    expect(readLockEpoch()).toBe(epoch + 1);
    open();
    expect(await pending).toBeFalse();
    expect([localStorage.getItem('finance-dek'), hasDek(), vault.isUnlocked]).toEqual([null, false, false]);
  });
});

describe('ST-03 zero-symbol refresh (F10)', () => {
  let coordinator: MarketRefreshCoordinatorService;
  let finance: jasmine.SpyObj<FinanceService> & { sessionToken: number; dataChanges$: Subject<FinanceDataChange> };

  function setup(symbols: string[]): void {
    const user: SessionUser = {
      id: 7, email: 'sam@example.com', username: 'sam', display_name: 'Sam', role: 'user',
      is_active: true, must_change_password: false,
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    };
    const users = new BehaviorSubject<SessionUser | null>(user);
    finance = jasmine.createSpyObj<FinanceService>('FinanceService', [
      'getConfiguredMarketSymbols', 'lookupSharePrice', 'applyMarketQuoteForSymbol', 'refreshCollectionsFromAnotherTab', 'clearSessionState',
    ]) as unknown as jasmine.SpyObj<FinanceService> & { sessionToken: number; dataChanges$: Subject<FinanceDataChange> };
    finance.sessionToken = 11;
    finance.dataChanges$ = new Subject<FinanceDataChange>();
    finance.getConfiguredMarketSymbols.and.resolveTo(symbols);
    finance.lookupSharePrice.and.callFake((symbol: string) => of({
      symbol, price: 125, price_source: 'live_eod', quote_date: '2026-11-06', valid: true,
    }));
    finance.applyMarketQuoteForSymbol.and.resolveTo({ holdingsUpdated: 1, employerValuationsUpdated: 0, failedRecords: [] });
    finance.refreshCollectionsFromAnotherTab.and.resolveTo();
    const auth = { user$: users.asObservable(), currentUser: users.value, clearLocalSession: jasmine.createSpy('clearLocalSession') };
    TestBed.configureTestingModule({
      providers: [
        MarketRefreshCoordinatorService,
        { provide: SESSION_CONTEXT, useValue: auth },
        { provide: FinanceService, useValue: finance },
        { provide: VaultService, useValue: { isUnlocked: true } },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigateByUrl']) },
      ],
    });
    coordinator = TestBed.inject(MarketRefreshCoordinatorService);
  }

  afterEach(() => TestBed.resetTestingModule());

  it('announces an empty ticker list and does not request a quote', async () => {
    setup([]);
    const seen: string[][] = [];
    coordinator.firstAutoCheck$.subscribe(symbols => seen.push([...symbols]));
    coordinator.startForSession(7, 11);
    for (let i = 0; i < 5 && seen.length === 0; i += 1) await Promise.resolve();
    expect(seen).toEqual([[]]);
    expect(coordinator.disclosedSymbols).toEqual([]);
    expect(coordinator.automaticCheckAnnounced).toBeTrue();
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
  });

  it('zero configured symbols → never emits refreshing, ends idle, no quote request', async () => {
    setup([]);
    coordinator.startForSession(7, 11);
    await Promise.resolve();
    const phases: string[] = [];
    const sub = coordinator.status$.subscribe(state => phases.push(state.phase));
    const result = await coordinator.refreshNow();
    sub.unsubscribe();
    expect(phases).not.toContain('refreshing');
    expect(result.phase).toBe('idle');
    expect(result.finishedAt).toBeNull();
    expect(finance.lookupSharePrice).not.toHaveBeenCalled();
  });

  it('one symbol → emits refreshing first (unchanged)', async () => {
    setup(['AAPL']);
    coordinator.startForSession(7, 11);
    await Promise.resolve();
    const phases: string[] = [];
    const sub = coordinator.status$.subscribe(state => phases.push(state.phase));
    const result = await coordinator.refreshNow();
    sub.unsubscribe();
    expect(phases).toContain('refreshing');
    expect(result.phase).toBe('complete');
    expect(finance.lookupSharePrice).toHaveBeenCalledWith('AAPL', true);
  });
});
