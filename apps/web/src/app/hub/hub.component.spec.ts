import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, from, of, throwError } from 'rxjs';
import { SessionService as AuthService } from '../platform/session.service';
import { AuthUser } from '../platform/auth/auth.models';
import { DEK_STORE, LOCK_SIGNAL, VAULT_PRESENCE } from '../../../../finance/frontend/src/testing';
import { VaultService } from '../../../../finance/frontend/src/testing';
import { Asset, Holding, Liability } from '../../../../finance/frontend/src/testing';
import { FinanceService } from '../../../../finance/frontend/src/testing';
import { acceptLockNotice, financeTabId, loadMarketRefreshCoordinatorService } from '../../../../finance/frontend/src/public-api';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SESSION_CONTEXT, ThemeService } from '@vivek/ui';
import { HubComponent } from './hub.component';

function person(id: number, name = 'Ada'): AuthUser {
  return {
    id,
    email: `${name.toLowerCase()}@pending.local`,
    username: name.toLowerCase(),
    display_name: name,
    role: 'user',
    is_active: true,
    must_change_password: false,
    created_at: '2026-10-14T00:00:00',
    updated_at: '2026-10-14T00:00:00',
  };
}

function trip(title: string) {
  return {
    id: 7,
    title,
    destination: title,
    start_date: '2026-11-02',
    end_date: '2026-11-06',
    phase: 'upcoming',
    days_until: 4,
    next_action: 'Open the trip',
    href: '/travel/#/trips/7',
  };
}

function townBody() {
  return {
    name: 'Terraria-on-Sea',
    founded_on: '2026-09-30',
    level: 3,
    xp: 260,
    level_xp_start: 250,
    next_level_xp: 500,
    today: '2026-10-29',
    today_done: 1,
    today_total: 2,
    longest_streak: 3,
    longest_streak_unit: 'days',
  };
}

function mediaBody() {
  return {
    currently: [{ id: 3, kind: 'tv', title: 'The Wire', progress_label: 'S1 E2' }],
    recent_reviews: [],
    upcoming: [{ id: 9, kind: 'movie', title: 'Later', when: 'upcoming', precision: 'day', release_on: '2026-12-02' }],
    next_episodes: [{ entry_id: 3, show_title: 'The Wire', season: 1, episode: 3 }],
  };
}

interface PendingCall {
  url: string;
  resolve: (value: Response) => void;
}

describe('HubComponent', () => {
  let fixture: ComponentFixture<HubComponent>;
  let users: BehaviorSubject<AuthUser | null>;
  let auth: {
    user$: BehaviorSubject<AuthUser | null>;
    readonly currentUser: AuthUser | null;
    logout: jasmine.Spy;
    updateDisplayName: jasmine.Spy;
  };
  let vaultReads: number;
  let vaultUnlocked: boolean;
  let vaultLocks: number;
  let financeCalls: number;
  let financeError: unknown;
  let assets$: BehaviorSubject<Asset[]>;
  let liabilities$: BehaviorSubject<Liability[]>;
  let holdings$: BehaviorSubject<Holding[]>;
  const pending: PendingCall[] = [];
  let holdFinance: Promise<void> | null = null;
  let releaseFinance: () => void = () => undefined;

  function json(status: number, body: unknown): Response {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(body),
    } as Response;
  }

  function takeCall(urlPart: string): PendingCall {
    const index = pending.findIndex(call => call.url.includes(urlPart));
    if (index < 0) throw new Error(`missing fetch ${urlPart}; have ${pending.map(call => call.url).join(', ')}`);
    return pending.splice(index, 1)[0];
  }

  function resolveTown(body: unknown = townBody()): void {
    takeCall('/api/town/summary').resolve(json(200, body));
  }

  function unlockLinks(): HTMLAnchorElement[] {
    return [...fixture.nativeElement.querySelectorAll('a')].filter(node => node.textContent?.trim() === 'Unlock');
  }

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(HubComponent);
    fixture.detectChanges();
    await Promise.resolve();
  }

  async function paint(): Promise<void> {
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    pending.length = 0;
    vaultReads = 0;
    vaultUnlocked = false;
    vaultLocks = 0;
    financeCalls = 0;
    financeError = null;
    localStorage.removeItem(DEK_STORE);
    users = new BehaviorSubject<AuthUser | null>(person(1));
    holdFinance = null;
    auth = {
      user$: users,
      get currentUser() { return users.value; },
      logout: jasmine.createSpy('logout'),
      updateDisplayName: jasmine.createSpy('updateDisplayName').and.resolveTo(person(1)),
    };
    assets$ = new BehaviorSubject<Asset[]>([]);
    liabilities$ = new BehaviorSubject<Liability[]>([]);
    holdings$ = new BehaviorSubject<Holding[]>([]);
    spyOn(window, 'fetch').and.callFake((input: RequestInfo | URL) => new Promise<Response>(resolve => {
      if (String(input).includes('/media/api/calendar')) { resolve(json(200, { days: [] })); return; }
      if (String(input).includes('/api/town/habits')) { resolve(json(200, { items: [] })); return; }
      pending.push({ url: String(input), resolve });
    }));
    const MarketRefreshCoordinatorService = await loadMarketRefreshCoordinatorService();
    await TestBed.configureTestingModule({
      imports: [HubComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: SESSION_CONTEXT, useExisting: AuthService },
        {
          provide: ThemeService,
          useValue: { current: 'system', choice$: new BehaviorSubject('system'), set: jasmine.createSpy('set') },
        },
        {
          provide: VaultService,
          useValue: {
            whenReady: () => {
              vaultReads += 1;
              return Promise.resolve();
            },
            get isUnlocked() {
              vaultReads += 1;
              return vaultUnlocked;
            },
            lock: () => {
              vaultLocks += 1;
              vaultUnlocked = false;
            },
          },
        },
        {
          provide: FinanceService,
          useValue: {
            loadDashboard: () => {
              financeCalls += 1;
              if (financeError) return throwError(() => financeError);
              if (holdFinance) return from(holdFinance.then(() => null));
              return of(null);
            },
            clearSessionState: () => {
              assets$.next([]);
              liabilities$.next([]);
              holdings$.next([]);
            },
            assets$,
            liabilities$,
            holdings$,
            fixedExpenses$: of([]),
            subscriptions$: of([]),
          },
        },
        {
          provide: MarketRefreshCoordinatorService,
          useValue: { broadcastLock: () => undefined, endSession: () => undefined },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem(DEK_STORE);
    localStorage.removeItem(VAULT_PRESENCE);
    localStorage.removeItem('hub.pins.v1.1');
    localStorage.removeItem('hub.pins.v1.2');
  });

  it('sends the account query to settings', async () => {
    const query = new BehaviorSubject(convertToParamMap({}));
    TestBed.overrideProvider(ActivatedRoute, {useValue: {queryParamMap: query}});
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await render();
    expect(navigate).not.toHaveBeenCalled();
    takeCall('/travel/').resolve(json(200, {next_trip: null}));
    takeCall('/media/').resolve(json(200, {currently: [], recent_reviews: [], upcoming: [], next_episodes: []}));
    resolveTown();
    query.next(convertToParamMap({settings: 'account'}));
    expect(navigate).toHaveBeenCalledWith('/settings/account', { replaceUrl: true });
  });

  it('recovers one failed summary without loading the vault or signing out', async () => {
    await render();
    expect(pending.map(call => call.url.split('?')[0]).sort()).toEqual(['/api/town/summary', '/media/api/summary', '/travel/api/summary']);
    takeCall('/travel/').resolve(json(503, {}));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown();
    await paint();

    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain("Couldn't load trips.");
    expect(text).toContain('The Wire');
    expect(text).toContain('Series');
    expect(text).toContain('Finance is locked. Unlock to see net worth.');
    expect(text).not.toMatch(/\$\d/);
    expect(text).not.toContain('Open Travel');
    expect(text).not.toContain('Open Media');
    expect(text).not.toContain('Open Finance');
    expect(unlockLinks().length).toBe(1);
    expect(vaultReads).toBe(0);
    expect(financeCalls).toBe(0);
    expect(auth.logout).not.toHaveBeenCalled();

    fixture.nativeElement.querySelector('section[aria-labelledby="travel-heading"] button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section[aria-labelledby="travel-heading"]')?.getAttribute('aria-busy')).toBe('true');
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: trip('Lisbon') }));
    await paint();
    expect(fixture.nativeElement.textContent).toContain('Lisbon');
    expect(fixture.nativeElement.textContent).toContain('The Wire');
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('keeps the other cards when a session rejection is not a sign-out', async () => {
    await render();
    takeCall('/travel/').resolve(json(401, { detail: 'expired' }));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Your session ended. Sign in again to see trips.');
    expect(text).toContain('The Wire');
    expect(auth.logout).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="menu"]:not([hidden])')).toBeNull();
  });

  it('keeps a stale snapshot when a retry fails and clears it on sign-out', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: trip('Lisbon') }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    expect(fixture.nativeElement.textContent).toContain('Lisbon');

    fixture.componentInstance.retryTravel();
    fixture.detectChanges();
    takeCall('/travel/').resolve(json(503, {}));
    await paint();
    expect(fixture.nativeElement.textContent).toContain('Lisbon');
    expect(fixture.nativeElement.textContent).toContain('Updated');

    users.next(null);
    await paint();
    expect(fixture.nativeElement.textContent).not.toContain('Lisbon');
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('drops the previous owner’s pins, open editor and late summaries', async () => {
    localStorage.setItem('hub.pins.v1.1', JSON.stringify(['town', 'pixels']));
    await render();
    const hub = fixture.nativeElement as HTMLElement;
    const firstShortcut = () => hub.querySelector('app-hub-destinations nav a')?.textContent?.trim();
    expect(firstShortcut()).toBe('Town');
    hub.querySelector<HTMLButtonElement>('app-hub-destinations nav button')!.click();
    fixture.detectChanges();
    expect(hub.querySelector('[role="dialog"]')).not.toBeNull();
    const firstTravel = takeCall('/travel/');
    const firstMedia = takeCall('/media/');
    const firstTown = takeCall('/api/town/summary');
    users.next(person(2, 'Bea'));
    await Promise.resolve();
    firstTravel.resolve(json(200, { up_next: [], next_trip: trip('Secret') }));
    firstMedia.resolve(json(200, mediaBody()));
    firstTown.resolve(json(200, { ...townBody(), level: 99, xp: 9999 }));
    resolveTown();
    await paint();
    expect(firstShortcut()).toBe('Holdings');
    expect(hub.querySelector('[role="dialog"]')).toBeNull();
    expect(localStorage.getItem('hub.pins.v1.1')).toBe('["town","pixels"]');
    expect(localStorage.getItem('hub.pins.v1.2')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Secret');
    expect(fixture.nativeElement.textContent).not.toContain('Lv 99');

    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: trip('Kyoto') }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Kyoto');
    expect(text).toContain('Bea');
    expect(text).not.toContain('Secret');
    expect(text).not.toContain('The Wire');
  });

  it('reads finance only after the vault key is present and still shows travel when finance fails', async () => {
    localStorage.setItem(DEK_STORE, 'present');
    vaultUnlocked = true;
    financeError = new Error('finance down');
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: trip('Lisbon') }));
    takeCall('/media/').resolve(json(503, {}));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Lisbon');
    expect(text).toContain("Couldn't load in-progress items.");
    expect(text).toContain("Couldn't load net worth.");
    expect(vaultReads).toBeGreaterThan(0);
    expect(financeCalls).toBe(1);
    expect(auth.logout).not.toHaveBeenCalled();
    expect(text).not.toContain('Open Finance');
    expect(unlockLinks()).toEqual([]);
  });

  it('shows an unlocked finance snapshot without blocking an empty travel card', async () => {
    localStorage.setItem(DEK_STORE, 'present');
    vaultUnlocked = true;
    assets$.next([{ id: 1, name: 'House', category: 'property', current_value: 500, as_of_date: '2026-10-15' } as Asset]);
    liabilities$.next([{ id: 1, name: 'Card', category: 'credit', balance_owed: 25, as_of_date: '2026-10-15' } as Liability]);
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).not.toContain('No trips yet');
    expect(fixture.nativeElement.querySelector('#travel-heading')).toBeNull();
    expect(text).toContain('The Wire');
    expect(text).toMatch(/\$475/);
    expect(text).not.toContain('Finance is locked');
  });

  it('shows an empty finance card instead of $0.00 when the vault has no records', async () => {
    localStorage.setItem(DEK_STORE, 'present');
    vaultUnlocked = true;
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('No accounts yet');
    expect(text).toContain('Add an account');
    expect(text).not.toContain('$0.00');
    expect(text).not.toContain('Finance is locked');
  });

  it('keeps a zero-balance account out of the empty state', async () => {
    localStorage.setItem(DEK_STORE, 'present');
    vaultUnlocked = true;
    assets$.next([{ id: 1, name: 'Cash', category: 'cash', current_value: 0, as_of_date: '2026-10-15' } as Asset]);
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).not.toContain('No accounts yet');
    expect(text).toMatch(/\$0/);
    expect(text).not.toContain('Finance is locked');
  });

  it('labels trips and dates and clears summaries on sign-out', async () => {
    await render();
    const component = fixture.componentInstance;
    expect(component.tripWhen({ ...trip('Now'), phase: 'in_progress', days_until: 0 })).toBe('Underway');
    expect(component.tripWhen({ ...trip('Now'), phase: 'upcoming', days_until: 0 })).toBe('Leaves today');
    expect(component.tripWhen({ ...trip('Now'), phase: 'upcoming', days_until: 1 })).toBe('Tomorrow');
    expect(component.tripPlace({ ...trip('Named'), destination: null })).toBe('Named');
    expect(component.formatDay(null)).toBe('No date');
    expect(component.formatDay('nope')).toBe('nope');
    expect(component.formatDay('2026-11-02')).toContain('2026');
    expect(component.formatRange('2026-12-12', '2026-12-15')).toBe('Dec 12\u2009\u2013\u200915, 2026');
    expect(component.mediaWhen({ id: 1, kind: 'book', title: 'Dune', when: 'unknown' })).toBe('No date');
    expect(component.mediaWhen({ id: 2, kind: 'movie', title: 'Later', when: 'upcoming', precision: 'day', release_on: '2026-12-02' })).toContain('2026');
    expect(component.kindLabel('album')).toBe('Album');
    users.next(null);
    expect(component.financeState).toBe('locked');
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
  });

  function postLock(userId: number, kind = 'lock'): BroadcastChannel {
    const channel = new BroadcastChannel('finance-vault-sync-v1');
    channel.postMessage({ version: 1, userId, kind });
    return channel;
  }

  async function waitForVaultLock(): Promise<void> {
    for (let i = 0; i < 20 && vaultLocks === 0; i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }

  async function showHarbor(): Promise<void> {
    localStorage.setItem(DEK_STORE, 'present');
    vaultUnlocked = true;
    assets$.next([{ id: 1, name: 'Harbor Checking', category: 'cash', current_value: 1500, as_of_date: '2026-10-01' } as Asset]);
    holdings$.next([{
      id: 10,
      symbol: 'HBRX',
      shares: 2,
      current_price: 25,
      account_display: 'Harbor Brokerage',
      lifecycle_status: 'active',
    } as Holding]);
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
  }

  it('clears numbers when a later read finds the vault locked', async () => {
    await showHarbor();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toMatch(/\$[\s]*\d/);
    expect(text).toContain('HBRX');
    vaultUnlocked = false;
    fixture.componentInstance.retryFinance();
    await paint();
    const locked = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(locked).toContain('Finance is locked.');
    expect(locked).not.toMatch(/\$[\s]*\d/);
    expect(locked).not.toContain('HBRX');
    expect(locked).not.toContain('Harbor');
    expect(fixture.componentInstance.netWorth).toBeNull();
    expect(fixture.componentInstance.accounts).toEqual([]);
    expect(fixture.componentInstance.positions).toEqual([]);
  });

  it('clears a loaded card when another tab broadcasts a lock', async () => {
    await showHarbor();
    const user = fixture.componentInstance['auth'].currentUser;
    expect(acceptLockNotice({ version: 1, userId: 1, kind: 'lock' }, user?.id ?? null))
      .withContext(`currentUser=${JSON.stringify(user)}`)
      .toEqual({ version: 1, userId: 1, kind: 'lock' });
    const heard: unknown[] = [];
    const ear = new BroadcastChannel('finance-vault-sync-v1');
    ear.addEventListener('message', event => heard.push(event.data));
    const channel = postLock(1);
    for (let i = 0; i < 10 && fixture.componentInstance['financeGeneration'] === 0; i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
    }
    channel.close();
    ear.close();
    expect(heard).withContext('side channel').not.toEqual([]);
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Finance is locked.');
    expect(text).not.toMatch(/\$[\s]*\d/);
    expect(text).not.toContain('HBRX');
    expect(text).not.toContain('Harbor');
    expect(fixture.componentInstance.netWorth).toBeNull();
    expect(fixture.componentInstance.accounts).toEqual([]);
    expect(fixture.componentInstance.positions).toEqual([]);
    expect(fixture.componentInstance['financeGeneration']).toBe(1);
    const echo = postLock(1);
    await new Promise(resolve => setTimeout(resolve, 20));
    echo.close();
    expect(fixture.componentInstance['financeGeneration']).toBe(1);
    await waitForVaultLock();
    expect(vaultLocks).toBe(1);
  });

  it('keeps a loaded card on this tab echo and locks when sign-out names this tab', async () => {
    await showHarbor();
    const echo = new BroadcastChannel('finance-vault-sync-v1');
    echo.postMessage({ version: 1, userId: 1, kind: 'lock', tabId: financeTabId() });
    await new Promise(resolve => setTimeout(resolve, 30));
    echo.close();
    expect(fixture.componentInstance['financeGeneration']).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('HBRX');
    const signout = new BroadcastChannel('finance-vault-sync-v1');
    signout.postMessage({ version: 1, userId: 1, kind: 'signout', tabId: financeTabId() });
    for (let i = 0; i < 10 && fixture.componentInstance.financeState !== 'locked'; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
    }
    signout.close();
    expect(fixture.componentInstance.financeState).toBe('locked');
    expect(fixture.componentInstance.netWorth).toBeNull();
    await waitForVaultLock();
    expect(vaultLocks).toBe(1);
  });

  it('keeps a loaded card when the lock broadcast is for someone else or is not a lock', async () => {
    await showHarbor();
    const other = postLock(2);
    const invalidate = postLock(1, 'invalidate');
    await paint();
    other.close();
    invalidate.close();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('HBRX');
    expect(text).not.toContain('Finance is locked.');
    expect(fixture.componentInstance['financeGeneration']).toBe(0);
  });

  it('hides the finance breakdown while locked, loading, or expired', async () => {
    await showHarbor();
    expect(fixture.nativeElement.textContent).toContain('Breakdown');
    for (const state of ['locked', 'loading', 'expired'] as const) {
      fixture.componentInstance.financeState = state;
      fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Breakdown');
    }
  });

  it('clears a loaded card when localStorage is cleared', async () => {
    await showHarbor();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    fixture.detectChanges();
    expect([fixture.componentInstance.financeState, fixture.componentInstance.netWorth, fixture.nativeElement.textContent.includes('Breakdown')]).toEqual(['locked', null, false]);
  });

  it('clears a loaded card on a sign-out broadcast', async () => {
    await showHarbor();
    const channel = postLock(1, 'signout');
    for (let i = 0; i < 10 && fixture.componentInstance.financeState !== 'locked'; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
    }
    channel.close();
    expect([fixture.componentInstance.financeState, fixture.componentInstance.netWorth, fixture.nativeElement.textContent.includes('Breakdown')]).toEqual(['locked', null, false]);
    await waitForVaultLock();
    expect(vaultLocks).toBe(1);
  });

  it('clears a loaded card when another tab signals a vault lock', async () => {
    await showHarbor();
    window.dispatchEvent(new StorageEvent('storage', { key: LOCK_SIGNAL, newValue: '1', oldValue: null }));
    fixture.detectChanges();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Finance is locked.');
    expect(text).not.toMatch(/\$[\s]*\d/);
    expect(text).not.toContain('Harbor');
    expect(fixture.componentInstance.netWorth).toBeNull();
    expect(fixture.componentInstance.accounts).toEqual([]);
    expect(fixture.componentInstance.positions).toEqual([]);
    expect(fixture.componentInstance['financeGeneration']).toBe(1);
    await waitForVaultLock();
    expect(vaultLocks).toBe(1);
  });

  it('clears a loaded card when another tab removes finance-vault-present', async () => {
    await showHarbor();
    window.dispatchEvent(new StorageEvent('storage', { key: VAULT_PRESENCE, newValue: null, oldValue: '1' }));
    fixture.detectChanges();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Finance is locked.');
    expect(text).not.toMatch(/\$[\s]*\d/);
    expect(text).not.toContain('Harbor');
    expect(fixture.componentInstance.netWorth).toBeNull();
    expect(fixture.componentInstance.accounts).toEqual([]);
    expect(fixture.componentInstance.positions).toEqual([]);
    expect(fixture.componentInstance['financeGeneration']).toBe(1);
    await waitForVaultLock();
    expect(vaultLocks).toBe(1);
  });

  it('does not lock when another tab migrates finance-dek', async () => {
    await showHarbor();
    window.dispatchEvent(new StorageEvent('storage', { key: DEK_STORE, newValue: null, oldValue: 'present' }));
    await new Promise(resolve => setTimeout(resolve, 50));
    fixture.detectChanges();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('HBRX');
    expect(text).not.toContain('Finance is locked.');
    expect(fixture.componentInstance.netWorth).not.toBeNull();
    expect(vaultLocks).toBe(0);
    expect(fixture.componentInstance['financeGeneration']).toBe(0);
  });

  it('drops an in-flight finance load that resolves after a lock', async () => {
    localStorage.setItem(DEK_STORE, 'present');
    vaultUnlocked = true;
    holdFinance = new Promise<void>(resolve => { releaseFinance = resolve; });
    assets$.next([{ id: 1, name: 'Harbor Checking', category: 'cash', current_value: 1500, as_of_date: '2026-10-01' } as Asset]);
    holdings$.next([{
      id: 10, symbol: 'HBRX', shares: 2, current_price: 25, account_display: 'Harbor Brokerage', lifecycle_status: 'active',
    } as Holding]);
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    for (let i = 0; i < 20 && financeCalls === 0; i++) await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(financeCalls).toBeGreaterThan(0);
    expect((fixture.nativeElement.textContent as string).replaceAll('\u2060', '')).not.toContain('HBRX');
    const channel = postLock(1);
    for (let i = 0; i < 10 && fixture.componentInstance['financeGeneration'] === 0; i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    releaseFinance();
    await paint();
    channel.close();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Finance is locked.');
    expect(text).not.toMatch(/\$[\s]*\d/);
    expect(text).not.toContain('HBRX');
    expect(text).not.toContain('Harbor');
    expect(fixture.componentInstance['financeGeneration']).toBeGreaterThan(0);
  });

  it('refreshes both Media views after an episode action and drops a read started before the mutation', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown(); await paint();
    const component = fixture.componentInstance;
    const episode = component.media!.next_episodes[0];
    component.onMediaNextReload();
    const oldRead = takeCall('/media/');
    component.onMediaNextDone({ marked: { episode_id: 1, season_number: 1, episode_number: 3, title: 'Pilot', label: 'S1E3' }, next: null }, episode);
    const freshRead = takeCall('/media/');
    oldRead.resolve(json(200, { ...mediaBody(), currently: [{ id: 3, kind: 'tv', title: 'Stale before mutation' }] }));
    freshRead.resolve(json(200, { ...mediaBody(), next_episodes: [] }));
    await paint();
    expect(component.media!.next_episodes).toEqual([]);
    expect(component.media!.calendars).toBeDefined();
    expect(fixture.nativeElement.textContent).not.toContain('Stale before mutation');
  });

  it('keeps account settings off the hub', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Save name');
    expect(fixture.nativeElement.textContent).not.toContain('Change username');
  });

  it('keeps the other cards when the travel summary has the wrong shape', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: { id: '7', title: 'Lisbon', days_until: '0' } }));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain("Couldn't load trips.");
    expect(text).toContain('The Wire');
    expect(text).toContain('Terraria-on-Sea');
    expect(text).not.toContain('Lisbon');
    expect(text).not.toMatch(/\$0/);
  });

  it('shows a null trip date count, an unknown release, and a maxed town without inventing numbers', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, {
      up_next: [],
      next_trip: {
        id: 7,
        title: 'Lisbon',
        destination: null,
        start_date: '2026-11-02',
        end_date: '2026-11-06',
        phase: 'upcoming',
        days_until: 0,
        next_action: 'Open the trip',
      },
    }));
    takeCall('/media/').resolve(json(200, {
      currently: [],
      recent_reviews: [{ id: 4, kind: 'book', title: 'Kindred', rating: null, review_excerpt: null }],
      upcoming: [{ id: 9, kind: 'movie', title: 'Later', when: 'unknown', precision: 'unknown', release_on: null }],
      next_episodes: [],
    }));
    resolveTown({ ...townBody(), next_level_xp: null, founded_on: null });
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Lisbon');
    expect(text).toContain('Leaves today');
    expect(text).toContain('Unrated');
    expect(text).toContain('No date');
    expect(text).toContain('Lv 3 · Max');
    expect(text).not.toContain('NaN');
    expect(text).not.toMatch(/\$0/);
  });

  it('shows the town card with level, today, and streak while finance stays locked', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Terraria-on-Sea');
    expect(text).toContain('Lv 3 · 260 / 500 XP');
    expect(text).toContain('1 of 2 habits done today');
    expect(text).toContain('Longest streak: 3-day streak');
    expect(fixture.nativeElement.querySelector('a[aria-label="Open Town"]')?.getAttribute('href')).toBe('/town');
    expect(text).toContain('Finance is locked. Unlock to see net worth.');
    expect(vaultReads).toBe(0);
    expect(fixture.nativeElement.querySelector('progress')).toBeNull();
    expect(fixture.nativeElement.querySelector('.pixel-strip')).toBeNull();
    expect(unlockLinks().length).toBe(1);
  });

  it('shows the town empty state for a town with no habits', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown({ ...townBody(), founded_on: null, level: 1, xp: 0, level_xp_start: 0, next_level_xp: 100, today_done: 0, today_total: 0, longest_streak: 0, longest_streak_unit: null });
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).not.toContain('Start your town');
    expect(text).not.toContain('Choose a first habit');
    expect(text).not.toContain('habits done today');
    expect(fixture.nativeElement.querySelector('#town-heading')).toBeNull();
  });

  it('omits the streak line when every streak is 0 but habits exist', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown({ ...townBody(), longest_streak: 0, longest_streak_unit: null });
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('1 of 2 habits done today');
    expect(text).not.toContain('Longest streak');
  });

  it('recovers the town card when a failed summary is retried', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    takeCall('/api/town/summary').resolve(json(503, {}));
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain("Couldn't load your town.");

    fixture.nativeElement.querySelector('section[aria-labelledby="town-heading"] button').click();
    fixture.detectChanges();
    resolveTown();
    await paint();
    expect(fixture.nativeElement.textContent).toContain('Lv 3 · 260 / 500 XP');
  });

  it('shows the session-ended copy when the town summary is rejected', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    takeCall('/api/town/summary').resolve(json(401, { detail: 'expired' }));
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Your session ended. Sign in again to see your town.');
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('leaves date exploration on Pixels and does not read the year strip', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    const sections = [...fixture.nativeElement.querySelectorAll('.pair > section')].map(section => section.getAttribute('aria-labelledby'));
    expect(sections).toEqual(['town-heading', 'finance-heading']);
    expect(fixture.nativeElement.querySelector('.pixel-strip')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Year in Pixels');
    expect(fixture.nativeElement.textContent).not.toContain('1990-05-04');
    expect(TestBed.inject(HttpTestingController).match(request => request.url === '/api/pixels')).toEqual([]);
  });

  it('opens the daily edition with a serif date, shoreline, week ruler and yesterday in Pixels', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: trip('Lisbon') }));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown();
    await paint();
    const hub = fixture.nativeElement as HTMLElement;
    const heading = hub.querySelector('h1');
    expect(heading?.textContent?.trim()).toBe(fixture.componentInstance.dateLabel);
    expect(heading?.textContent?.trim()).toBe('Thursday, October 29');
    expect(hub.querySelector('.shoreline')?.getAttribute('aria-label')).toContain(fixture.componentInstance.shore);
    expect(hub.querySelector('.shoreline img')?.getAttribute('src')).toBe('/hub/shoreline-' + fixture.componentInstance.shore + '.svg');
    expect(hub.querySelector('.shoreline source')?.getAttribute('srcset')).toBe('/hub/shoreline-' + fixture.componentInstance.shore + '-phone.svg');
    expect(hub.querySelector('.shoreline source')?.getAttribute('media')).toBe('(max-width: 759px)');
    expect([...hub.querySelectorAll('.pin-strip a')].map(link => link.textContent?.trim())).toEqual(['Holdings', 'Trips', 'Library']);
    const ruler = hub.querySelector('nav[aria-label="Seven-day ruler"]');
    expect(ruler?.querySelectorAll('.week-day').length).toBe(7);
    const todayLink = ruler?.querySelector('.week-day.today');
    expect(todayLink?.querySelector('.soundings-cut')).not.toBeNull();
    expect(todayLink?.getAttribute('aria-label')).toContain(todayLink?.textContent?.replace(/\s+/g, ' ').trim() ?? '');
    expect(todayLink?.getAttribute('aria-label')).toContain('today');
    const other = [...(ruler?.querySelectorAll<HTMLAnchorElement>('.week-day') ?? [])]
      .find(link => !link.classList.contains('today'));
    expect(other?.getAttribute('href')).toContain('/hub/agenda');
    expect(other?.getAttribute('href')).toContain('date=');
    expect(hub.querySelector('.pixels-link')?.getAttribute('href')).toContain('/pixels/day');
    expect(hub.querySelector('.pixels-link')?.getAttribute('href')).toContain(fixture.componentInstance.yesterdayIso);
    expect(hub.querySelector('.week-day.yesterday')?.getAttribute('href')).toContain(fixture.componentInstance.yesterdayIso);
    expect(hub.querySelector('.arrival')?.classList.contains('lead-agenda')).toBeTrue();
    expect(TestBed.inject(HttpTestingController).match(request => request.url === '/api/pixels')).toEqual([]);
  });

  it('keeps habit check-in first on a free day and leads with Up next when a trip is present', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    await paint();
    expect(fixture.nativeElement.querySelector('.arrival')?.classList.contains('lead-agenda')).toBeFalse();
    expect(fixture.componentInstance.habitDay).toBe('2026-10-29');
    expect(fixture.nativeElement.textContent).toContain('Today’s habits');
  });

  it('publishes Town today, Check in, and an answered Up next after the summary 200s', async () => {
    (window.fetch as jasmine.Spy).and.callFake((input: RequestInfo | URL) => new Promise<Response>(resolve => {
      if (String(input).includes('/media/api/calendar')) { resolve(json(200, { days: [] })); return; }
      pending.push({ url: String(input), resolve });
    }));
    await render();
    expect(fixture.nativeElement.textContent).toContain('Checking dates');
    expect(fixture.nativeElement.querySelector('.ui-page-header--title')).toBeNull();
    expect(fixture.componentInstance.habitDay).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Check in');
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown();
    takeCall('/api/town/habits').resolve(json(200, {
      items: [
        { id: 1, name: 'Walk', slot: 0, checked_today: false },
        { id: 2, name: 'Read', slot: 1, checked_today: true },
      ],
    }));
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(fixture.componentInstance.todayIso).toBe('2026-10-29');
    expect(fixture.componentInstance.habitDay).toBe('2026-10-29');
    expect(fixture.componentInstance.dateLabel).toBe('Thursday, October 29');
    expect(fixture.nativeElement.querySelector('h1')?.textContent?.trim()).toBe('Thursday, October 29');
    expect(fixture.nativeElement.querySelector('.ui-page-header--title')).not.toBeNull();
    expect(text).not.toContain('Checking dates');
    expect(text).toContain('No Travel or Media events in the next 14 days.');
    expect(text).toContain('Walk');
    expect(text).toContain('Check in');
    expect(fixture.componentInstance.travelState).not.toBe('loading');
    expect(fixture.componentInstance.mediaState).not.toBe('loading');
    expect(fixture.componentInstance.habitsState).toBe('ready');
    expect(fixture.componentInstance.townState).toBe('ready');
  });

  it('still publishes habits and Town today when the session arrives after the first loads start', async () => {
    users.next(null);
    (window.fetch as jasmine.Spy).and.callFake((input: RequestInfo | URL) => new Promise<Response>(resolve => {
      if (String(input).includes('/media/api/calendar')) { resolve(json(200, { days: [] })); return; }
      pending.push({ url: String(input), resolve });
    }));
    await render();
    users.next(person(1));
    await Promise.resolve();
    for (const call of pending.splice(0)) {
      if (call.url.includes('/travel/')) call.resolve(json(200, { up_next: [], next_trip: null }));
      else if (call.url.includes('/media/api/summary')) call.resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
      else if (call.url.includes('/api/town/summary')) call.resolve(json(200, townBody()));
      else if (call.url.includes('/api/town/habits')) {
        call.resolve(json(200, { items: [{ id: 4, name: 'Walk', slot: 1, checked_today: false }] }));
      } else call.resolve(json(200, {}));
    }
    await paint();
    expect(fixture.componentInstance.todayIso).toBe('2026-10-29');
    expect(fixture.nativeElement.querySelector('h1')?.textContent?.trim()).toBe('Thursday, October 29');
    expect(fixture.nativeElement.textContent).not.toContain('Checking dates');
    expect(fixture.nativeElement.textContent).toContain('Check in');
  });

  it('names a free day only after Travel and Media answer, and offers three starts on a new account', async () => {
    await render();
    expect(fixture.nativeElement.textContent).not.toContain('Nothing scheduled through');
    expect(fixture.nativeElement.querySelector('.starts')).toBeNull();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown({ ...townBody(), founded_on: null, level: 1, xp: 0, level_xp_start: 0, next_level_xp: 100, today_done: 0, today_total: 0, longest_streak: 0, longest_streak_unit: null });
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('Nothing scheduled through');
    expect(fixture.nativeElement.querySelector('.starts')?.textContent).toContain('Plan a trip');
    expect(fixture.nativeElement.querySelector('.starts')?.textContent).toContain('Add media');
    expect(fixture.nativeElement.querySelector('.starts')?.textContent).toContain('Choose a habit');
  });

  it('reloads Town summary after habit Undo so today count and longest streak both restore', async () => {
    (window.fetch as jasmine.Spy).and.callFake((input: RequestInfo | URL) => new Promise<Response>(resolve => {
      if (String(input).includes('/media/api/calendar')) { resolve(json(200, { days: [] })); return; }
      pending.push({ url: String(input), resolve });
    }));
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: null }));
    takeCall('/media/').resolve(json(200, { currently: [], recent_reviews: [], upcoming: [], next_episodes: [] }));
    resolveTown({ ...townBody(), today_done: 4, today_total: 6, longest_streak: 4 });
    takeCall('/api/town/habits').resolve(json(200, {
      items: [
        { id: 1, name: 'Synthetic habit 0', slot: 0, checked_today: true },
        { id: 2, name: 'Synthetic habit 1', slot: 1, checked_today: false },
      ],
    }));
    await paint();
    expect(fixture.nativeElement.textContent).toContain('4 of 6 habits done today');
    expect(fixture.nativeElement.textContent).toContain('Longest streak: 4-day streak');

    const check = [...fixture.nativeElement.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === 'Check in Synthetic habit 1') as HTMLButtonElement;
    check.click();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(request => request.url.startsWith('/api/town/habits/2/checkins') && request.method === 'POST')
      .flush({ day: '2026-10-29', checked: true, habit: { id: 2 }, town: { xp: 1, level: 1, level_xp_start: 0, next_level_xp: 10 } });
    await paint();
    takeCall('/api/town/summary').resolve(json(200, { ...townBody(), today_done: 5, today_total: 6, longest_streak: 5 }));
    takeCall('/api/town/habits').resolve(json(200, {
      items: [
        { id: 1, name: 'Synthetic habit 0', slot: 0, checked_today: true },
        { id: 2, name: 'Synthetic habit 1', slot: 1, checked_today: true },
      ],
    }));
    await paint();
    expect(fixture.nativeElement.textContent).toContain('5 of 6 habits done today');
    expect(fixture.nativeElement.textContent).toContain('Longest streak: 5-day streak');

    const undo = [...fixture.nativeElement.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === 'Undo Synthetic habit 1') as HTMLButtonElement;
    undo.click();
    http.expectOne(request => request.url.startsWith('/api/town/habits/2/checkins/2026-10-29') && request.method === 'DELETE')
      .flush({ day: '2026-10-29', checked: false, habit: { id: 2 }, town: { xp: 1, level: 1, level_xp_start: 0, next_level_xp: 10 } });
    await paint();
    takeCall('/api/town/summary').resolve(json(200, { ...townBody(), today_done: 4, today_total: 6, longest_streak: 4 }));
    takeCall('/api/town/habits').resolve(json(200, {
      items: [
        { id: 1, name: 'Synthetic habit 0', slot: 0, checked_today: true },
        { id: 2, name: 'Synthetic habit 1', slot: 1, checked_today: false },
      ],
    }));
    await paint();
    const text = (fixture.nativeElement.textContent as string).replaceAll('\u2060', '');
    expect(text).toContain('4 of 6 habits done today');
    expect(text).toContain('Longest streak: 4-day streak');
    expect(text).not.toContain('Longest streak: 5-day streak');
  });

  it('keeps heading focus when a later Hub load refreshes the OnPush view', async () => {
    await render();
    takeCall('/travel/').resolve(json(200, { up_next: [], next_trip: trip('Lisbon') }));
    takeCall('/media/').resolve(json(200, mediaBody()));
    resolveTown();
    await paint();
    const heading = fixture.nativeElement.querySelector('h1') as HTMLElement;
    heading.focus();
    expect(document.activeElement).toBe(heading);
    fixture.componentInstance.retryTown();
    resolveTown();
    await paint();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('h1'));
  });

});
