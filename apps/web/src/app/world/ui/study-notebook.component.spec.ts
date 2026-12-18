import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { NoteConnectionService, type NoteIdentity, type NoteRead } from '../../platform/note-connection.service';
import { StudyNotebookComponent } from './study-notebook.component';

const DATE = '2024-03-10';
const PATH = '/tmp/synthetic-note-vault';
const OPEN = 'obsidian://open?vault=synthetic-note-vault&file=notes%2Ftrip.md';
const EXCERPT = 'See the page';
const SECRET = 'do not excerpt the secret';

function note(partial: Partial<NoteIdentity> & Pick<NoteIdentity, 'id' | 'identity' | 'title'>): NoteIdentity {
  return { excerpt: EXCERPT, dates: [{ day: DATE, source: 'frontmatter' }], ...partial };
}

function ready(notes: NoteIdentity[], extras: Partial<NoteRead> = {}): NoteRead {
  return {
    published: true,
    keepDraft: true,
    state: 'ready',
    notes,
    excluded: false,
    truncated: false,
    message: `Notes for ${DATE}.`,
    ...extras,
  };
}

describe('Study notebook desk', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(connected = true) {
    const invalidated = new Subject<void>();
    let capability = connected ? { ownerId: 1, path: PATH, daily: 'Daily Notes' } : null;
    const notes = {
      invalidated$: invalidated.asObservable(),
      capability: () => capability,
      openDay: jasmine.createSpy('openDay'),
      disconnect() {
        capability = null;
        invalidated.next();
      },
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: NoteConnectionService, useValue: notes }],
    });
    const fixture = TestBed.createComponent(StudyNotebookComponent);
    return { fixture, notes, component: fixture.componentInstance, invalidated };
  }

  it('keeps a typed date when notes are not connected and does not open a file', async () => {
    const { fixture, notes } = setup(false);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#notebook-day') as HTMLInputElement;
    input.value = '1999-01-01';
    input.dispatchEvent(new Event('input'));
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#notebook-status')?.textContent).toContain('Notes are not connected.');
    expect(input.value).toBe('1999-01-01');
    expect(notes.openDay).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('a[href^="obsidian://"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
    expect(fixture.nativeElement.querySelector('#review-obsidian')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/town/review"]')?.textContent).toContain('Weekly review');
    expect(fixture.nativeElement.textContent).not.toContain('Obsidian');
    fixture.destroy();
  });

  it('validates a civil day and retries a failed leap-day read without changing the date', async () => {
    const { fixture, notes, component } = setup();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#notebook-day') as HTMLInputElement;
    expect(input.type).toBe('date');
    component.day.set('2023-02-29');
    await component.lookup();
    expect(component.status()).toContain('Use a real date');
    expect(notes.openDay).not.toHaveBeenCalled();
    input.value = '2024-02-29';
    input.dispatchEvent(new Event('input'));
    notes.openDay.and.rejectWith(new Error('offline'));
    await component.lookup();
    fixture.detectChanges();
    expect(component.status()).toContain('Could not read notes');
    const retry = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(retry.textContent).toContain('Try this date again');
    notes.openDay.and.resolveTo(ready([]));
    retry.click();
    await fixture.whenStable();
    expect(notes.openDay.calls.allArgs()).toEqual([['2024-02-29'], ['2024-02-29']]);
    expect(component.kind()).toBe('missing');
    expect(component.retryable()).toBeFalse();
  });

  it('shows an explicit open link and hides excluded notes', async () => {
    const { fixture, notes } = setup();
    const trip = note({ id: 'notes/trip.md', identity: '9:2', title: 'Trip page' });
    const daily = note({
      id: 'Daily Notes/2024-03-10.md',
      identity: '9:3',
      title: 'Daily page',
      dates: [{ day: DATE, source: 'daily-filename' }],
    });
    const secret = note({ id: 'Excluded/secret.md', identity: '1:9', title: 'Secret', excerpt: SECRET });
    const config = note({ id: '.obsidian/app.json', identity: '1:8', title: 'Config', excerpt: 'do not excerpt the config' });
    notes.openDay.and.resolveTo(ready([trip, daily, secret, config]));
    fixture.detectChanges();
    fixture.componentInstance.day.set(DATE);
    await fixture.componentInstance.lookup();
    fixture.detectChanges();
    expect(notes.openDay).toHaveBeenCalledOnceWith(DATE);
    const tripRow = fixture.nativeElement.querySelector('[data-note-id="notes/trip.md"]') as HTMLElement;
    const dailyRow = fixture.nativeElement.querySelector('[data-note-id="Daily Notes/2024-03-10.md"]') as HTMLElement;
    expect(tripRow.querySelector('[data-note-source="frontmatter"]')?.textContent).toContain('Date property');
    expect(dailyRow.querySelector('[data-note-source="daily-filename"]')?.textContent).toContain('Daily note');
    expect(tripRow.querySelector('a')?.getAttribute('href')).toBe(OPEN);
    expect(tripRow.querySelector('a')?.textContent).toContain('Open Trip page in Obsidian');
    expect(fixture.nativeElement.textContent).toContain(EXCERPT);
    expect(fixture.nativeElement.textContent).not.toContain(SECRET);
    expect(fixture.nativeElement.textContent).not.toContain('do not excerpt the config');
    expect(fixture.nativeElement.querySelector('[data-note-id="Excluded/secret.md"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
    fixture.destroy();
  });

  it('keeps the date when a day is missing or the read fails, and drops a late response', async () => {
    const { fixture, notes, component, invalidated } = setup();
    notes.openDay.and.resolveTo({
      published: true,
      keepDraft: true,
      state: 'missing-note',
      notes: [],
      excluded: false,
      truncated: false,
      message: 'No note uses 1999-01-01. Nothing was created.',
    });
    fixture.detectChanges();
    component.day.set('1999-01-01');
    await component.lookup();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#notebook-status')?.textContent).toContain('Nothing was created.');
    expect(component.day()).toBe('1999-01-01');
    expect(fixture.nativeElement.querySelector('a[href^="obsidian://"]')).toBeNull();

    const trip = note({ id: 'notes/trip.md', identity: '9:2', title: 'Trip page' });
    notes.openDay.and.resolveTo(ready([trip]));
    component.day.set(DATE);
    await component.lookup();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(EXCERPT);

    notes.openDay.and.rejectWith(new Error('down'));
    await component.lookup();
    fixture.detectChanges();
    expect(component.day()).toBe(DATE);
    expect(fixture.nativeElement.textContent).toContain(EXCERPT);
    expect(fixture.nativeElement.querySelector('#notebook-status')?.textContent).toContain('Notes already shown stay here.');

    let release: ((value: NoteRead) => void) | undefined;
    notes.openDay.and.callFake(() => new Promise(resolve => { release = resolve; }));
    component.day.set('2024-03-11');
    const pending = component.lookup();
    invalidated.next();
    release?.(ready([note({ id: 'notes/late.md', identity: '9:4', title: 'Late', excerpt: 'Late private excerpt' })]));
    await pending;
    fixture.detectChanges();
    expect(component.day()).toBe('');
    expect(fixture.nativeElement.textContent).not.toContain('Late private excerpt');
    expect(fixture.nativeElement.textContent).not.toContain(EXCERPT);
    expect(fixture.nativeElement.querySelector('#notebook-status')?.textContent).toContain('Notes are not connected.');
    fixture.destroy();
  });
});
