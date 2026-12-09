import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { NoteConnectionService, type NoteRead } from '../platform/note-connection.service';
import { PhotoConnectionService, emptyExclusions, type DayRead } from '../platform/photo-connection.service';
import { DayDetailComponent } from './day-detail.component';
import { buildDay, dayScoreVector } from './pixels-model';
import type { PixelDayFacts, PixelDayView } from './pixels.types';

describe('Day detail', () => {
  const photos = {
    changed$: new Subject<void>(),
    capability: () => null as { ownerId: number; origin: string; version: string; immichUserId: string } | null,
    readDay: jasmine.createSpy('readDay'),
    thumbnail: jasmine.createSpy('thumbnail').and.resolveTo({ state: 'disconnected' }),
    rememberPhotos: jasmine.createSpy('rememberPhotos'),
  };
  const noteConnection = {
    invalidated$: new Subject<void>(),
    capability: () => null as { ownerId: number; path: string; daily: string } | null,
    openDay: jasmine.createSpy('openDay'),
  };

  beforeEach(() => {
    photos.capability = () => null;
    photos.readDay.calls.reset();
    photos.readDay.and.callFake(async (date: string) => ({
      date, state: 'disconnected', published: true, message: 'Photos are not connected.',
    }));
    noteConnection.capability = () => null;
    noteConnection.openDay.calls.reset();
    TestBed.configureTestingModule({
      imports: [DayDetailComponent],
      providers: [
        provideRouter([]),
        { provide: PhotoConnectionService, useValue: photos },
        { provide: NoteConnectionService, useValue: noteConnection },
      ],
    });
  });

  afterEach(() => {
    document.body.querySelector('app-day-detail')?.remove();
  });

  function render(day: PixelDayView | null, extra: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(DayDetailComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.componentRef.setInput('day', day);
    for (const [key, value] of Object.entries(extra)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('uses the locked copy and the unlock link when Finance is not ready', () => {
    const { el } = render(view({ channels: { town: 1, media: 0, trip: 0, fin: 0 } }), { financeStatus: 'locked' });
    expect(el.textContent).toContain('Finance is locked. Unlock to include budget kept.');
    expect(el.textContent).not.toContain('over budget');
    const href = el.querySelector('a')?.getAttribute('href') ?? '';
    const unlock = [...el.querySelectorAll('a')].find(link => link.getAttribute('href')?.includes('vault/unlock'));
    expect(decodeURIComponent(unlock?.getAttribute('href') ?? '')).toContain('/finance/vault/unlock?next=/pixels');
    expect(href).not.toContain('over');
  });

  it('keeps the score vector when fact counts differ and keeps a failed redate', async () => {
    const day = view();
    const loaded = factsFor(day.date);
    const { fixture, el } = render(day, { facts: loaded, factsStatus: 'ready' });
    await fixture.whenStable();
    fixture.detectChanges();
    const vector = dayScoreVector(day);
    expect(el.querySelector('.day-detail')?.getAttribute('data-score-vector')).toBe(vector);
    expect(el.querySelectorAll('[data-fact-id]')).toHaveSize(1);
    expect(el.querySelectorAll('[data-annotation-id]')).toHaveSize(1);
    expect(el.textContent).not.toContain('Occurrence world_concept:7');
    expect(el.textContent).not.toContain('synthetic private note');
    expect(el.querySelector('[data-source="photos"]')?.getAttribute('data-source-state')).toBe('absent');
    expect(el.querySelector('[data-source="photos"] a')).toBeNull();
    expect(el.querySelector('[data-source="notes"] a')).toBeNull();
    const input = el.querySelector('input');
    expect(input).not.toBeNull();
    input!.value = '2026-02-31';
    input!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const redated: { conceptId: number; understoodOn: string }[] = [];
    fixture.componentInstance.redate.subscribe(value => { redated.push(value); });
    el.querySelector('form.redate')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(redated).toEqual([{ conceptId: 7, understoodOn: '2026-02-31' }]);
    fixture.componentRef.setInput('annotationError', 'Enter a real date.');
    fixture.componentRef.setInput('facts', { ...loaded, counts: { town: 99 } });
    fixture.detectChanges();
    expect(input!.value).toBe('2026-02-31');
    expect(el.textContent).toContain('Enter a real date.');
    expect(el.querySelector('.day-detail')?.getAttribute('data-score-vector')).toBe(vector);
    fixture.componentRef.setInput('draftEpoch', 1);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el.querySelector('input') as HTMLInputElement).value).toBe('');
    fixture.componentRef.setInput('day', view({ date: '2026-08-16' }));
    const again = el.querySelector('input') as HTMLInputElement;
    again.value = '2026-08-16';
    again.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(again.value).toBe('2026-08-16');
    fixture.componentRef.setInput('day', view({ date: '2026-08-17' }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el.querySelector('input') as HTMLInputElement).value).toBe('');
  });

  it('returns focus to the learning heading when the annotation retracts', async () => {
    const loaded = factsFor('2026-08-15');
    const { fixture, el } = render(view(), { facts: loaded, factsStatus: 'ready' });
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentRef.setInput('facts', { ...loaded, annotations: [] });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#day-learning-heading'));
  });

  it('says Finance is unavailable when the join fails and keeps the year origin on the day page', () => {
    const failed = render(view(), { financeStatus: 'unavailable' });
    const finance = failed.el.querySelector('[data-source="finance"]');
    expect(finance?.getAttribute('data-source-state')).toBe('unavailable');
    expect(finance?.textContent).toContain('Finance is unavailable.');
    expect(finance?.textContent).not.toContain('no data');
    expect(failed.el.querySelector('a[href*="vault/unlock"]')).toBeNull();

    const page = render(view({ date: '2024-02-29' }), {
      pageMode: true,
      originView: 'year',
      originYear: '2024',
    });
    const href = decodeURIComponent(page.el.querySelector('a.back')?.getAttribute('href') ?? '');
    expect(href).toContain('/pixels?year=2024');
    expect(href).toContain('day=2024-02-29');
    expect(page.el.querySelector('.open-day')).toBeNull();
    expect(page.el.querySelector('.day-detail')?.getAttribute('data-origin')).toBe('year');
    expect(page.el.querySelector('.day-detail')?.getAttribute('data-origin-year')).toBe('2024');

    const life = render(view({ date: '2024-02-29' }), {
      pageMode: true,
      originView: 'life',
      originYear: '2024',
      originSpan: '2024-02-29',
    });
    const lifeHref = decodeURIComponent(life.el.querySelector('a.back')?.getAttribute('href') ?? '');
    expect(lifeHref).toContain('/pixels/life?span=2024-02-29');
    expect(life.el.querySelector('.day-detail')?.getAttribute('data-origin')).toBe('life');
    expect(life.el.querySelector('.day-detail')?.getAttribute('data-origin-span')).toBe('2024-02-29');
  });

  it('disables the annotation actions while a change is in flight and leaves the date editable', () => {
    const { el } = render(view(), { facts: factsFor('2026-08-15'), factsStatus: 'ready', mutating: true });
    const archive = [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Archive'));
    expect(archive?.hasAttribute('disabled')).toBeTrue();
    expect(el.querySelector('input')?.hasAttribute('disabled')).toBeFalse();
  });

  it('shows dated photos on a quiet day without changing the activity score', async () => {
    const day = buildDay('2024-03-10', { town: 0, media: 0, trip: 0, fin: null }, '2026-12-03', []);
    const vector = dayScoreVector(day);
    expect(vector).toContain('"score":0');
    expect(vector).not.toContain('photo');
    photos.capability = () => ({ ownerId: 1, origin: 'https://photos.synthetic.test', version: '3.3.5', immichUserId: 'user-a' });
    const page: DayRead = {
      published: true,
      keepDate: true,
      state: 'ready',
      date: '2024-03-10',
      assets: [{ id: 'asset-a', fileCreatedAt: '2024-03-10T08:30:00.000Z', localOffsetHours: -8, captureClock: '00:30' }],
      nextCursor: null,
      total: 1,
      empty: false,
      missingCaptureDate: 0,
      excluded: emptyExclusions(),
      message: '',
    };
    photos.readDay.and.resolveTo(page);
    const { fixture, el } = render(day, {
      pageMode: true,
      originYear: '2024',
      facts: quietFacts('2024-03-10'),
      factsStatus: 'ready',
      shelf: quietShelf(),
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.day-detail')?.getAttribute('data-score-vector')).toBe(vector);
    expect(el.textContent).toContain('0 activities');
    expect(el.textContent).toContain('Photos on 2024-03-10.');
    expect(el.textContent).toContain('00:30');
    expect(el.querySelector('[data-photo-filter="timeline"]')).not.toBeNull();
    expect(el.querySelector('a[href="https://photos.synthetic.test/photos/asset-a"]')?.textContent).toContain(
      'Open photo at 00:30 in Immich',
    );
    expect(el.querySelector('a[href="https://photos.synthetic.test/photos/asset-a"]')?.getAttribute('href')).toBe(
      'https://photos.synthetic.test/photos/asset-a',
    );
    expect(el.textContent).not.toContain('No photos on this day.');
    expect(day.score).toBe(0);
    expect(day.level).toBe(0);
  });

  it('shows a selected note excerpt without scoring it or mixing it into concepts', async () => {
    const day = buildDay('2024-03-10', { town: 0, media: 0, trip: 0, fin: null }, '2026-12-03', []);
    const vector = dayScoreVector(day);
    const page: NoteRead = {
      published: true,
      keepDraft: true,
      state: 'ready',
      notes: [{
        id: 'notes/trip.md',
        identity: '4:8',
        title: 'Trip',
        excerpt: 'See the page',
        dates: [{ day: '2024-03-10', source: 'frontmatter' }],
      }],
      excluded: false,
      truncated: false,
      message: 'Notes for 2024-03-10.',
    };
    noteConnection.capability = () => ({ ownerId: 1, path: '/tmp/synthetic-note-vault', daily: 'Daily Notes' });
    noteConnection.openDay.and.resolveTo(page);
    const { fixture, el } = render(day, {
      pageMode: true,
      originYear: '2024',
      facts: factsFor('2024-03-10'),
      factsStatus: 'ready',
      shelf: quietShelf(),
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.day-detail')?.getAttribute('data-score-vector')).toBe(vector);
    expect(vector).not.toContain('See the page');
    expect(el.querySelector('[data-source="notes"]')?.getAttribute('data-source-state')).toBe('ready');
    const notes = el.querySelector('app-day-notes');
    const learning = el.querySelector('#day-learning-heading')?.parentElement;
    (notes?.querySelector('button') as HTMLButtonElement | null)?.click();
    fixture.detectChanges();
    expect(notes?.querySelector('[data-note-excerpt]')?.textContent).toBe('See the page');
    expect(notes?.textContent).not.toContain('Understood');
    expect(notes?.textContent).not.toContain('Synthetic concept');
    expect(learning?.textContent).not.toContain('See the page');
    expect(learning?.textContent).not.toContain('notes/trip.md');
    expect(el.querySelector('a[href^="obsidian://open?"]')?.getAttribute('href')).toBe(
      'obsidian://open?vault=synthetic-note-vault&file=notes%2Ftrip.md',
    );
    expect(el.querySelector('.day-detail')?.getAttribute('data-score-vector')).toBe(vector);
  });

});

function quietFacts(date: string): PixelDayFacts {
  const row = { status: 'ok' as const, included: 0, total: 0, truncated: false };
  return {
    date,
    facts: [],
    annotations: [],
    coverage: { town: row, media: row, travel: row, concepts: row },
    differences: [],
    counts: {},
  };
}

function quietShelf() {
  const none = { status: 'ok' as const, included: 0, total: 0, truncated: false };
  return {
    on: '2024-03-10',
    cap: 50,
    media: none,
    travel: { status: 'ok' as const, souvenirs: none, planned: none, ineligible: none },
    keepsakes: [],
    souvenirs: [],
    planned: [],
    ineligible: [],
    differences: [],
  };
}

function factsFor(date: string): PixelDayFacts {
  const row = { status: 'ok' as const, included: 1, total: 1, truncated: false };
  return {
    date,
    facts: [{
      id: 'habit_checkin:1',
      namespace: 'habit_checkin',
      occurrenceId: 1,
      kind: 'checkin',
      date,
      spanStart: null,
      spanEnd: null,
      coverage: 'complete',
      provenance: 'Pixels counts this habit check-in on its civil day.',
      title: 'Read synthetic',
      route: '/town/',
    }],
    annotations: [{
      id: 'world_concept:7',
      conceptId: 7,
      name: 'Synthetic concept',
      understoodOn: date,
      provenance: 'It does not change the Pixels score.',
    }],
    coverage: { town: row, media: row, travel: row, concepts: row },
    differences: [{ id: 'concept-not-score', text: 'It does not change the Pixels score.' }],
    counts: { town: 1 },
  };
}

function view(partial: Partial<PixelDayView> = {}): PixelDayView {
  return {
    date: '2026-08-15',
    score: 1,
    level: 1,
    dominant: 'town',
    trip: null,
    future: false,
    planned: false,
    today: false,
    ...partial,
    channels: { town: 1, media: 0, trip: 0, fin: null, ...partial.channels },
  };
}
