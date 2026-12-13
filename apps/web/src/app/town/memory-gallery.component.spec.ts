import { HttpClient } from '@angular/common/http';
import { Component, Injector, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SESSION_CONTEXT, ReturnContext } from '@vivek/ui';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { lockFinance } from '../../../../finance/frontend/src/public-api';
import { NoteConnectionService, type NoteIdentity, type NoteRead } from '../platform/note-connection.service';
import { PhotoConnectionService, emptyExclusions, type DayRead } from '../platform/photo-connection.service';
import { SessionService } from '../platform/session.service';
import { MemoryGalleryComponent } from './memory-gallery.component';

const DATE = '2024-03-10';
const NEXT = '2024-03-11';
const ORIGIN = 'https://photos.synthetic.test';
const VAULT = '/tmp/synthetic-note-vault';

@Component({
  standalone: true,
  imports: [MemoryGalleryComponent],
  template: `<app-memory-gallery [place]="place" />`,
})
class GalleryHost {
  private readonly router = inject(Router);
  readonly place: 'home' | 'terminal' = this.router.url.includes('/travel/terminal') ? 'terminal' : 'home';
}

function asset(id: string, clock: string): DayRead['assets'][number] {
  return { id, fileCreatedAt: '2024-03-10T16:15:00.000Z', localOffsetHours: -8, captureClock: clock };
}

function photoPage(date: string, assets: DayRead['assets'], nextCursor: string | null = null): DayRead {
  return {
    published: true,
    keepDate: true,
    state: 'ready',
    date,
    assets,
    nextCursor,
    total: assets.length,
    empty: assets.length === 0,
    missingCaptureDate: 0,
    excluded: emptyExclusions(),
    message: '',
  };
}

function note(index: number, day = DATE): NoteIdentity {
  const name = String(index).padStart(2, '0');
  return {
    id: `notes/cedar-${name}.md`,
    identity: `21:${index}`,
    title: `Cedar note ${name}`,
    excerpt: `Synthetic cedar ${name}`,
    dates: [{ day, source: 'frontmatter' }],
  };
}

function notePage(date: string, notes: NoteIdentity[], truncated = false): NoteRead {
  return {
    published: true,
    keepDraft: true,
    state: 'ready',
    notes,
    excluded: false,
    truncated,
    message: notes.length ? `Notes for ${date}.` : `No note uses ${date}. Nothing was created.`,
  };
}

describe('dated memory gallery', () => {
  const users = new BehaviorSubject<{ id: number; display_name: string }>({ id: 7, display_name: 'Ada' });
  const changed = new Subject<void>();
  const invalidated = new Subject<void>();
  let photoCapability: { ownerId: number; origin: string; version: string; immichUserId: string } | null;
  let noteCapability: { ownerId: number; path: string; daily: string } | null;
  let photos: {
    changed$: Subject<void>;
    capability: () => typeof photoCapability;
    readDay: jasmine.Spy;
    thumbnail: jasmine.Spy;
    rememberPhotos: jasmine.Spy;
    drop: () => void;
  };
  let notes: {
    invalidated$: Subject<void>;
    capability: () => typeof noteCapability;
    openDay: jasmine.Spy;
    drop: () => void;
  };
  let http: { get: jasmine.Spy };

  beforeEach(() => {
    users.next({ id: 7, display_name: 'Ada' });
    localStorage.setItem('finance-dek', 'present');
    localStorage.setItem('finance-vault-present', '7');
    photoCapability = { ownerId: 7, origin: ORIGIN, version: '3.3.5', immichUserId: 'abc' };
    noteCapability = { ownerId: 7, path: VAULT, daily: 'Daily Notes' };
    photos = {
      changed$: changed,
      capability: () => photoCapability,
      readDay: jasmine.createSpy('readDay').and.resolveTo(photoPage(DATE, [])),
      thumbnail: jasmine.createSpy('thumbnail').and.resolveTo({ state: 'failed' }),
      rememberPhotos: jasmine.createSpy('rememberPhotos'),
      drop: () => {
        photoCapability = null;
        changed.next();
      },
    };
    notes = {
      invalidated$: invalidated,
      capability: () => noteCapability,
      openDay: jasmine.createSpy('openDay').and.resolveTo(notePage(DATE, [])),
      drop: () => {
        noteCapability = null;
        invalidated.next();
      },
    };
    http = {
      get: jasmine.createSpy('get').and.returnValue(of({
        in_progress: [{
          id: 4,
          title: 'Paper coast',
          start_date: '2024-03-01',
          end_date: '2024-03-20',
          days: [
            { on_date: DATE, city: 'Harbor' },
            { on_date: NEXT, city: 'Harbor' },
          ],
        }],
        upcoming: [],
        past: [],
      })),
    };
    const session = {
      get currentUser() { return users.value; },
      user$: users.asObservable(),
      cleared$: new Subject<void>(),
      isAdmin: () => false,
      logout: () => undefined,
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'town/home/:room', component: GalleryHost },
          { path: 'travel/terminal', component: GalleryHost },
        ]),
        { provide: HttpClient, useValue: http },
        { provide: PhotoConnectionService, useValue: photos },
        { provide: NoteConnectionService, useValue: notes },
        { provide: SessionService, useValue: session },
        { provide: SESSION_CONTEXT, useValue: session },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem('finance-dek');
    localStorage.removeItem('finance-vault-present');
    localStorage.removeItem('finance-vault-lock');
    TestBed.resetTestingModule();
  });

  async function open(url: string): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create(url);
    await settle(harness);
    return harness;
  }

  async function settle(harness: RouterTestingHarness): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function gallery(harness: RouterTestingHarness): HTMLElement {
    return harness.routeDebugElement!.query(By.directive(MemoryGalleryComponent)).nativeElement as HTMLElement;
  }

  it('pages photos and notes without prefetching and keeps exact links', async () => {
    const notesForDay = Array.from({ length: 9 }, (_, index) => note(index + 1));
    notesForDay.push(note(10, NEXT));
    photos.readDay.and.callFake((date: string, cursor: string | null) => Promise.resolve(
      cursor
        ? photoPage(date, [asset('asset-c', '10:05')])
        : photoPage(date, [asset('asset-a', '08:15'), asset('asset-b', '09:20')], 'page-2'),
    ));
    notes.openDay.and.resolveTo(notePage(DATE, notesForDay, true));
    const harness = await open(`/town/home/living?date=${DATE}`);
    const root = gallery(harness);
    expect(photos.readDay.calls.allArgs()).toEqual([[DATE, null]]);
    expect(notes.openDay.calls.allArgs()).toEqual([[DATE]]);
    expect(root.querySelector('[data-photo-id="asset-c"]')).toBeNull();
    expect(root.querySelector('[data-note-id="notes/cedar-09.md"]')).toBeNull();
    expect(root.querySelector('[data-note-id="notes/cedar-10.md"]')).toBeNull();
    expect(root.textContent).toContain('Not every note was loaded.');
    const photoLink = root.querySelector('[data-photo-id="asset-a"] a');
    const noteLink = root.querySelector('[data-note-id="notes/cedar-01.md"] a');
    expect(photoLink?.getAttribute('href')).toBe(`${ORIGIN}/photos/asset-a`);
    expect(photoLink?.getAttribute('target')).toBe('_blank');
    expect(noteLink?.getAttribute('href')).toBe('obsidian://open?vault=synthetic-note-vault&file=notes%2Fcedar-01.md');
    expect(noteLink?.getAttribute('href')).not.toContain(VAULT);
    const returns = TestBed.inject(ReturnContext);
    spyOn(returns, 'saveView');
    photoLink?.addEventListener('click', event => event.preventDefault(), true);
    photoLink?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(returns.saveView).toHaveBeenCalledWith('/town/home/living', DATE);

    const morePhotos = Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Show more photos');
    morePhotos?.click();
    await settle(harness);
    expect(photos.readDay.calls.allArgs()).toEqual([[DATE, null], [DATE, 'page-2']]);
    expect(root.querySelector('[data-photo-id="asset-c"] a')?.getAttribute('href')).toBe(`${ORIGIN}/photos/asset-c`);
    expect(notes.openDay).toHaveBeenCalledTimes(1);

    const moreNotes = Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Show more notes');
    moreNotes?.click();
    await settle(harness);
    expect(root.querySelector('[data-note-id="notes/cedar-09.md"]')).not.toBeNull();
    expect(root.querySelector('[data-note-id="notes/cedar-10.md"]')).toBeNull();
    expect(notes.openDay).toHaveBeenCalledTimes(1);
  });

  it('keeps the shown page when the next photo page fails', async () => {
    photos.readDay.and.callFake((_date: string, cursor: string | null) => Promise.resolve(
      cursor
        ? { ...photoPage(DATE, []), published: true, state: 'unreachable', message: 'down' }
        : photoPage(DATE, [asset('asset-a', '08:15')], 'page-2'),
    ));
    const harness = await open(`/town/home/living?date=${DATE}`);
    const root = gallery(harness);
    const more = Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Show more photos');
    more?.click();
    await settle(harness);
    expect(root.querySelector('[data-photo-id="asset-a"]')).not.toBeNull();
    expect(root.textContent).toContain('Could not read the next page. Photos already shown stay here.');
    expect(TestBed.inject(Router).url).toContain(`date=${DATE}`);
  });

  it('drops a held day and an owner change without applying the old response', async () => {
    const pending = new Map<string, (page: DayRead) => void>();
    const notePending = new Map<string, (page: NoteRead) => void>();
    photos.readDay.and.callFake((date: string) => new Promise<DayRead>(resolve => pending.set(date, resolve)));
    notes.openDay.and.callFake((date: string) => new Promise<NoteRead>(resolve => notePending.set(date, resolve)));
    const harness = await open(`/town/home/living?date=${DATE}`);
    await harness.navigateByUrl(`/town/home/living?date=${NEXT}`);
    await settle(harness);
    pending.get(DATE)?.(photoPage(DATE, [asset('asset-a', '08:15')]));
    notePending.get(DATE)?.(notePage(DATE, [note(1)]));
    pending.get(NEXT)?.(photoPage(NEXT, [asset('asset-b', '09:20')]));
    notePending.get(NEXT)?.(notePage(NEXT, [note(2, NEXT)]));
    await settle(harness);
    const root = gallery(harness);
    expect(root.textContent).toContain('09:20');
    expect(root.textContent).toContain('Cedar note 02');
    expect(root.textContent).not.toContain('08:15');
    expect(root.textContent).not.toContain('Cedar note 01');

    const releases: ((page: DayRead) => void)[] = [];
    photos.readDay.and.callFake(() => new Promise<DayRead>(resolve => releases.push(resolve)));
    Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Read photos again')?.click();
    await settle(harness);
    const inFlight = releases[0];
    users.next({ id: 8, display_name: 'Bea' });
    await settle(harness);
    inFlight?.(photoPage(NEXT, [asset('asset-secret', '11:11')]));
    await settle(harness);
    expect(gallery(harness).textContent).not.toContain('11:11');
    expect(gallery(harness).textContent).not.toContain('asset-secret');
  });

  it('keeps the selected day and shown frames when a retry fails', async () => {
    photos.readDay.and.resolveTo(photoPage(DATE, [asset('asset-a', '08:15')]));
    notes.openDay.and.resolveTo(notePage(DATE, [note(1)]));
    const harness = await open(`/town/home/living?date=${DATE}&object=living-frame`);
    photos.readDay.and.rejectWith(new Error('down'));
    notes.openDay.and.rejectWith(new Error('down'));
    const root = gallery(harness);
    Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Read photos again')?.click();
    Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Read notes again')?.click();
    await settle(harness);
    expect(gallery(harness).querySelector('[data-photo-id="asset-a"]')).not.toBeNull();
    expect(gallery(harness).querySelector('[data-frame-title]')?.textContent).toBe('Cedar note 01');
    expect(gallery(harness).textContent).toContain('Photos already shown stay here.');
    expect(gallery(harness).textContent).toContain('Notes already shown stay here.');
    expect(TestBed.inject(Router).url).toContain(`date=${DATE}`);
    expect(TestBed.inject(Router).url).toContain('object=living-frame');
  });

  it('turns one source neutral and clears both on lock without a layout write', async () => {
    photos.readDay.and.resolveTo(photoPage(DATE, [asset('asset-a', '08:15')]));
    notes.openDay.and.resolveTo(notePage(DATE, [note(1)]));
    const harness = await open(`/town/home/living?date=${DATE}`);
    photos.drop();
    await settle(harness);
    let root = gallery(harness);
    expect(root.textContent).toContain('Photos are not connected.');
    expect(root.textContent).not.toContain('No photos on this day.');
    expect(root.querySelector('[data-photo-frames] [data-photo-id]')).toBeNull();
    expect(root.querySelector('[data-photo-frames] [data-frame-state="neutral"]')).not.toBeNull();
    expect(root.querySelector('[data-frame-title]')?.textContent).toBe('Cedar note 01');
    expect(http.get).not.toHaveBeenCalledWith(jasmine.stringMatching(/layouts/), jasmine.anything());

    notes.drop();
    await settle(harness);
    root = gallery(harness);
    expect(root.textContent).toContain('Notes are not connected.');
    expect(root.querySelector('[data-frame-title]')).toBeNull();
    expect(root.querySelector('[data-note-frames] [data-frame-state="neutral"]')).not.toBeNull();

    photoCapability = { ownerId: 7, origin: ORIGIN, version: '3.3.5', immichUserId: 'abc' };
    noteCapability = { ownerId: 7, path: VAULT, daily: 'Daily Notes' };
    photos.readDay.and.resolveTo(photoPage(DATE, [asset('asset-a', '08:15')]));
    notes.openDay.and.resolveTo(notePage(DATE, [note(1)]));
    changed.next();
    await settle(harness);
    expect(gallery(harness).querySelector('[data-photo-id="asset-a"]')).not.toBeNull();

    await lockFinance(TestBed.inject(Injector)).catch(() => undefined);
    await settle(harness);
    root = gallery(harness);
    expect(root.textContent).toContain('Finance is locked. Frames stay neutral.');
    expect(root.querySelector('[data-photo-id]')).toBeNull();
    expect(root.querySelector('[data-frame-title]')).toBeNull();
    expect(root.querySelector('[data-frame-excerpt]')).toBeNull();
    expect(root.textContent).not.toContain('Cedar note 01');
    expect(root.textContent).not.toContain('08:15');
  });

  function select(menu: HTMLSelectElement, index: number): void {
    menu.selectedIndex = index;
    menu.dispatchEvent(new Event('change'));
  }

  function longTrip() {
    return {
      id: 5,
      title: 'Lake',
      days: Array.from({ length: 13 }, (_, index) => ({
        on_date: `2024-03-${String(index + 1).padStart(2, '0')}`,
      })),
    };
  }

  it('bounds long trips, jumps to any range and opens a one-day overlap without prefetching', async () => {
    http.get.and.returnValue(of({ past: [
      longTrip(),
      { id: 6, title: 'Hill', days: [{ on_date: DATE }] },
    ] }));
    const harness = await open('/town/home/living?object=living-frame');
    const root = gallery(harness);
    const [trip, ranges] = root.querySelectorAll('select');
    const buttons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('.days button'));
    expect(trip.options.length).toBe(2);
    expect(ranges.options.length).toBe(3);
    expect(buttons().length).toBe(6);
    expect(buttons()[0].textContent).toBe('Mar 1');
    select(ranges, 2);
    await settle(harness);
    expect(buttons().map(day => day.textContent)).toEqual(['Mar 13']);
    select(ranges, 1);
    await settle(harness);
    expect(buttons()[3].getAttribute('aria-label')).toBe('Mar 10, 2024, Lake');
    expect(photos.readDay).not.toHaveBeenCalled();
    expect(photos.thumbnail).not.toHaveBeenCalled();
    expect(notes.openDay).not.toHaveBeenCalled();

    buttons()[3].click();
    await settle(harness);
    expect(TestBed.inject(Router).url).toContain(`date=${DATE}&trip=5`);
    expect(buttons()[3].getAttribute('aria-pressed')).toBe('true');
    select(trip, 1);
    await settle(harness);
    expect(root.querySelectorAll('select').length).toBe(1);
    expect(buttons().length).toBe(1);
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('.selection')?.textContent).toContain('Lake');
    buttons()[0].click();
    await settle(harness);
    const url = TestBed.inject(Router).url;
    expect(url).toContain('trip=6');
    expect(url).toContain('object=living-frame');
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.selection')?.textContent).toContain('Hill');
    expect(photos.readDay.calls.allArgs()).toEqual([[DATE, null]]);
    expect(notes.openDay.calls.allArgs()).toEqual([[DATE]]);
    expect(photos.thumbnail).not.toHaveBeenCalled();

    await harness.navigateByUrl(`/town/home/living?date=${DATE}&trip=5`);
    await settle(harness);
    expect(trip.value).toBe('5');
    expect(root.querySelectorAll('select')[1].selectedIndex).toBe(1);
    expect(buttons()[3].getAttribute('aria-pressed')).toBe('true');

    select(trip, 1);
    await settle(harness);
    await harness.navigateByUrl('/town/home/living?date=2024-03-01&trip=5');
    await settle(harness);
    expect(trip.value).toBe('5');
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('opens a late date from a legacy link, honors Terminal scope and clears a previous owner', async () => {
    http.get.and.returnValue(of({ past: [
      { id: 6, title: 'Hill', days: [{ on_date: DATE }] },
      longTrip(),
    ] }));
    const harness = await open('/town/home/living?date=2024-03-13');
    expect(gallery(harness).querySelector('select')?.value).toBe('5');
    expect(gallery(harness).querySelector('[aria-pressed="true"]')?.textContent).toBe('Mar 13');
    await harness.navigateByUrl(`/travel/terminal?room=gallery&day=${DATE}&trip=5`);
    await settle(harness);
    const root = gallery(harness);
    expect(root.querySelector('select')?.value).toBe('5');
    expect(root.querySelector('[aria-pressed="true"]')?.textContent).toBe('Mar 10');
    http.get.and.returnValue(of({ past: [] }));
    users.next({ id: 8, display_name: 'Bea' });
    await settle(harness);
    expect(root.querySelector('select')).toBeNull();
    expect(root.textContent).not.toContain('Lake');
    expect(root.textContent).toContain('No saved trip days.');
  });

  it('shows specific retry and empty states without offering unavailable dates', async () => {
    http.get.and.returnValue(throwError(() => new Error('down')));
    const harness = await open('/town/home/living');
    const root = gallery(harness);
    expect(root.textContent).toContain('Trip days did not load.');
    expect(root.querySelector('select')).toBeNull();
    const retry = root.querySelector('button')!;
    expect(retry.textContent?.trim()).toBe('Retry trip days');
    http.get.and.returnValue(of({ upcoming: [] }));
    retry.click();
    await settle(harness);
    expect(root.textContent).toContain('No saved trip days.');
    expect(root.textContent).not.toContain('Retry trip days');
    expect(root.querySelector('select')).toBeNull();
    expect(photos.readDay).not.toHaveBeenCalled();
    expect(notes.openDay).not.toHaveBeenCalled();
  });

  it('keeps terminal room and a failed trip reload', async () => {
    const harness = await open('/travel/terminal?room=gallery');
    const root = gallery(harness);
    const button = root.querySelector<HTMLButtonElement>('.days button');
    expect(button?.getAttribute('aria-label')).toBe('Mar 10, 2024, Paper coast, Harbor');
    expect(button?.getAttribute('aria-pressed')).toBe('false');
    button?.click();
    await settle(harness);
    const url = TestBed.inject(Router).url;
    expect(url).toContain('room=gallery');
    expect(url).toContain(`day=${DATE}`);
    expect(url).toContain('trip=4');
    expect(root.querySelector('[aria-pressed="true"]')?.textContent).toBe('Mar 10');
    expect(root.textContent).not.toContain('Retry trip days');
    http.get.and.returnValue(throwError(() => new Error('down')));
    Array.from(root.querySelectorAll('button')).find(item => item.textContent?.trim() === 'Refresh trip days')?.click();
    await settle(harness);
    expect(gallery(harness).textContent).toContain('The saved days stay here.');
    expect(root.textContent).toContain('Retry trip days');
    expect(root.querySelector('[aria-label="Mar 11, 2024, Paper coast, Harbor"]')).not.toBeNull();
    expect(TestBed.inject(Router).url).toContain('room=gallery');
  });
});
