import { fakeAsync,flush,TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { todayIsoDate } from '@vivek/browser';
import { type DayChannels } from '@vivek/ui';
import { Subject } from 'rxjs';
import { LifePageComponent } from './life-page.component';
import { PixelsDataService } from './pixels-data.service';
import { PixelsPreferences } from './pixels-preferences';
import type { DayFactsResult, PixelDayFacts, PixelDayView, PixelsLoadRequest, PixelsSnapshot } from './pixels.types';

describe('Life page', () => {
  const financeCleared$ = new Subject<void>();
  const userChanged$ = new Subject<void>();
  let requests: PixelsLoadRequest[];
  let mode: 'life' | 'missing' | 'future' | 'invalid' | 'expired' | 'unavailable' | 'town-down' | 'town-absent' | 'elder';
  let showAge: boolean;
  let financeReady: boolean;

  function channels(fin: number | null): DayChannels {
    return { town: 1, media: 2, trip: 0, fin };
  }

  function view(date: string, fin: number | null): PixelDayView {
    return {
      date,
      channels: channels(fin),
      score: 0,
      level: 0,
      dominant: null,
      trip: null,
      future: false,
      planned: false,
      today: date === todayIsoDate(),
    };
  }

  function snap(request: PixelsLoadRequest, birthday: string | null, days: PixelDayView[] = []): PixelsSnapshot {
    return {
      from: request.from,
      to: request.to,
      days,
      sources: {
        town: mode === 'town-down' ? 'unavailable' : mode === 'town-absent' ? 'absent' : 'ok',
        media: 'ok',
        travel: 'ok',
      },
      firstActivityOn: days[0]?.date ?? null,
      profile: { birthday, showAge },
      financeStatus: financeReady ? 'ready' : 'locked',
      trips: [{ id: 7, title: 'Portland', start: '2026-08-14', end: '2026-08-17' }],
      fetchedAt: 1_700_000_000_000,
    };
  }

  beforeEach(() => {
    localStorage.clear();
    requests = [];
    mode = 'life';
    showAge = false;
    financeReady = true;
    TestBed.configureTestingModule({
      imports: [LifePageComponent],
      providers: [
        provideRouter([]),
        {
          provide: PixelsDataService,
          useValue: {
            financeCleared$,
            userChanged$,
            loadDay: () => Promise.resolve({ status: 'unavailable' as const }),
            load: (request: PixelsLoadRequest) => {
              requests.push(request);
              if (mode === 'expired') return Promise.resolve({ status: 'expired' as const });
              if (mode === 'unavailable') return Promise.resolve({ status: 'unavailable' as const });
              const today = request.today;
              const birthday = mode === 'missing'
                ? null
                : mode === 'invalid'
                  ? 'nope'
                  : mode === 'future'
                    ? `${Number(today.slice(0, 4)) + 1}-01-01`
                    : mode === 'elder'
                      ? '1930-06-01'
                      : '1990-05-04';
              if (request.from === request.to) return Promise.resolve({ status: 'ready' as const, snapshot: snap(request, birthday) });
              return Promise.resolve({
                status: 'ready' as const,
                snapshot: snap(request, birthday, [view(today, 1)]),
              });
            },
          },
        },
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  function render() {
    const fixture = TestBed.createComponent(LifePageComponent);
    fixture.detectChanges();
    flush();
    fixture.detectChanges();
    return fixture;
  }

  it('switches to the week table through the saved view and drops finance when the vault locks', fakeAsync(() => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Finance · 1 day kept');
    [...el.querySelectorAll('button')].find(button => button.textContent?.trim() === 'View as table')!.click();
    fixture.detectChanges();
    expect(TestBed.inject(PixelsPreferences).view()).toBe('table');
    expect(localStorage.getItem('pixels.view')).toBe('table');
    const decade = Number(todayIsoDate().slice(0, 4)) - (todayIsoDate().slice(5) < '05-04' ? 1 : 0);
    const firstYear = Math.floor(decade / 10) * 10;
    expect(el.querySelector('table')?.textContent).toContain(`May ${firstYear} – May ${firstYear + 1}`);
    expect(el.querySelector('svg')).toBeNull();
    expect(el.textContent).not.toContain('1990-05-04');

    financeCleared$.next();
    fixture.detectChanges();
    expect(el.textContent).toContain('Finance is locked. Unlock to include budget kept.');
    expect(el.textContent).not.toContain('1 day kept');
  }));

  it('shows source failure, session expiry, and retry without a town row when town is absent', fakeAsync(() => {
    mode = 'expired';
    let fixture = render();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Your session ended. Sign in again to see your pixels.');

    mode = 'unavailable';
    requests = [];
    fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain("Couldn't load your pixels.");
    mode = 'town-down';
    el.querySelector('button')!.click();
    flush();
    fixture.detectChanges();
    expect(el.textContent).toContain('Town data unavailable. Squares show Media and Travel.');
    expect(requests.at(-1)?.profile).toBeTrue();

    mode = 'town-absent';
    requests = [];
    fixture = render();
    const absent = fixture.nativeElement as HTMLElement;
    expect(absent.textContent).not.toContain('Town is not set up');
    expect(absent.textContent).not.toContain('Town ·');
  }));
});

describe('Life span query', () => {
  let loadDay: jasmine.Spy<(date: string) => Promise<DayFactsResult>>;
  let userChanged$: Subject<void>;

  beforeEach(() => {
    userChanged$ = new Subject<void>();
    loadDay = jasmine.createSpy('loadDay').and.resolveTo({ status: 'unavailable' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{
          path: 'pixels',
          children: [{ path: 'life', component: LifePageComponent }],
        }]),
        {
          provide: PixelsDataService,
          useValue: {
            financeCleared$: new Subject<void>(),
            userChanged$,
            loadDay,
            load: (request: PixelsLoadRequest) => Promise.resolve({
              status: 'ready' as const,
              snapshot: {
                from: request.from,
                to: request.to,
                days: [],
                sources: { town: 'ok', media: 'ok', travel: 'ok' },
                firstActivityOn: '2024-02-28',
                profile: request.profile ? { birthday: '1990-05-04', showAge: false } : null,
                financeStatus: 'locked',
                trips: [],
                fetchedAt: 1,
              },
            }),
          },
        },
      ],
    });
  });

  it('restores the life week that contains the leap day', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/pixels/life?span=2024-02-29');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    const link = [...el.querySelectorAll('a')].find(item => item.textContent?.includes('Open Thu, Feb 29, 2024'));
    expect(link).toBeDefined();
    const href = decodeURIComponent(link?.getAttribute('href') ?? '');
    expect(href).toContain('/pixels/day');
    expect(href).toContain('date=2024-02-29');
    expect(href).toContain('from=life');
    expect(href).toContain('span=2024-02-29');
    expect(TestBed.inject(Router).url).toContain('span=2024-02-29');
    expect(el.querySelector('[data-life-span]')?.getAttribute('data-life-span')).toBe('2024-02-29/2024-03-06');
    expect(el.querySelector('[data-sunday-span]')?.getAttribute('data-sunday-span')).not.toBe('2024-02-29/2024-03-06');
    expect(el.textContent).toContain('not a lifespan');
    expect(el.textContent?.toLowerCase()).not.toContain('death');
  });

  it('drops a losing day response and keeps the span when that read fails', async () => {
    const pending: Array<(result: DayFactsResult) => void> = [];
    loadDay.and.callFake(() => new Promise(resolve => { pending.push(resolve); }));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/pixels/life?span=2024-02-29&focus=2024-02-29');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    expect(pending.length).toBeGreaterThan(0);
    expect(el.textContent).toContain('Open Thu, Feb 29, 2024');
    userChanged$.next();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(pending.length).toBeGreaterThan(1);
    pending[0]!({ status: 'ready', facts: foreignDay('2024-02-29') });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(el.textContent ?? '').not.toContain('Foreign concept');
    expect(TestBed.inject(Router).url).toContain('span=2024-02-29');
    pending[pending.length - 1]!({ status: 'unavailable' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(el.textContent).toContain('Open Thu, Feb 29, 2024');
    expect(el.textContent).toContain('unavailable');
    expect(el.textContent).not.toContain('Foreign concept');
    expect(TestBed.inject(Router).url).toContain('span=2024-02-29');
    expect(TestBed.inject(Router).url).toContain('focus=2024-02-29');
    expect(el.querySelector('[data-life-span]')?.getAttribute('data-life-span')).toBe('2024-02-29/2024-03-06');
  });
});

function foreignDay(date: string): PixelDayFacts {
  const row = { status: 'ok' as const, included: 1, total: 1, truncated: false };
  return {
    date,
    facts: [{
      id: 'habit_checkin:99',
      namespace: 'habit_checkin',
      occurrenceId: 99,
      kind: 'checkin',
      date,
      spanStart: null,
      spanEnd: null,
      coverage: 'complete',
      provenance: 'Another owner.',
      title: 'Foreign concept',
      route: '/town',
    }],
    annotations: [],
    coverage: { town: row, media: row, travel: row, concepts: row },
    differences: [],
    counts: { town: 1 },
  };
}
