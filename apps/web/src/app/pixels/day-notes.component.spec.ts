import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { NoteConnectionService, type NoteIdentity, type NoteRead } from '../platform/note-connection.service';
import { DayNotesComponent } from './day-notes.component';

const DATE = '2024-03-10';
const PATH = '/tmp/synthetic-note-vault';
const EXCERPT = 'See the page';

function note(partial: Partial<NoteIdentity> & Pick<NoteIdentity, 'id' | 'identity' | 'title'>): NoteIdentity {
  return {
    excerpt: EXCERPT,
    dates: [{ day: DATE, source: 'frontmatter' }],
    ...partial,
  };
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

describe('Pixels day notes', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(connected = true) {
    const invalidated = new Subject<void>();
    let capability = connected
      ? { ownerId: 1, path: PATH, daily: 'Daily Notes' }
      : null;
    const notes = {
      invalidated$: invalidated,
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
    const fixture = TestBed.createComponent(DayNotesComponent);
    fixture.componentRef.setInput('date', DATE);
    const render = () => {
      fixture.detectChanges();
      TestBed.flushEffects();
    };
    return { fixture, notes, component: fixture.componentInstance, render };
  }

  it('keeps a disconnected source distinct from a missing day', fakeAsync(() => {
    const { fixture, notes, render } = setup(false);
    render();
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Notes are not connected.');
    expect(text).not.toContain('Nothing was created.');
    expect(text).not.toContain(EXCERPT);
    expect(notes.openDay).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[data-source="notes"]')?.getAttribute('data-source-state')).toBe('absent');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    fixture.destroy();
  }));

  it('shows the list, exact path, source, and only the selected excerpt', fakeAsync(() => {
    const { fixture, notes, component, render } = setup();
    const daily = note({
      id: 'Daily Notes/2024-03-10.md',
      identity: '9:2',
      title: 'Tenth',
      excerpt: 'Daily page',
      dates: [{ day: DATE, source: 'daily-filename' }],
    });
    const trip = note({ id: 'notes/trip.md', identity: '4:8', title: 'Trip' });
    notes.openDay.and.resolveTo(ready([daily, trip]));
    render();
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain(`Notes for ${DATE}.`);
    expect(text).toContain('Daily Notes/2024-03-10.md');
    expect(text).toContain('notes/trip.md');
    expect(text).toContain('Daily note');
    expect(text).toContain('Date property');
    expect(text).not.toContain('Daily page');
    expect(text).not.toContain(EXCERPT);
    expect(fixture.nativeElement.querySelector('[data-note-excerpt]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    component.select('4:8');
    fixture.detectChanges();
    const excerpt = fixture.nativeElement.querySelector('[data-note-excerpt]');
    expect(excerpt?.textContent).toBe(EXCERPT);
    expect(fixture.nativeElement.textContent).not.toContain('Daily page');
    const open = fixture.nativeElement.querySelector('a');
    expect(open?.getAttribute('href')).toBe('obsidian://open?vault=synthetic-note-vault&file=notes%2Ftrip.md');
    expect(open?.getAttribute('href')).not.toContain(PATH);
    expect(open?.getAttribute('href')).not.toContain('path=');
    expect(fixture.nativeElement.querySelector('[data-source="notes"]')?.getAttribute('data-selected-source')).toBe('frontmatter');
    expect(fixture.nativeElement.querySelector('[data-source="notes"]')?.getAttribute('data-selected-file')).toBe('notes/trip.md');
    component.remember();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-note-excerpt]')?.textContent).toBe(EXCERPT);
    expect(component.date()).toBe(DATE);
    fixture.destroy();
  }));

  it('clears a pending excerpt on lock and ignores the late response', fakeAsync(() => {
    const { fixture, notes, component, render } = setup();
    let resolve: (page: NoteRead) => void = () => undefined;
    notes.openDay.and.returnValue(new Promise<NoteRead>(done => { resolve = done; }));
    render();
    flushMicrotasks();
    expect(fixture.nativeElement.textContent).toContain('Reading this day.');
    notes.disconnect();
    fixture.detectChanges();
    expect(component.notes()).toEqual([]);
    expect(component.selected()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Notes are not connected.');
    expect(fixture.nativeElement.textContent).not.toContain(EXCERPT);
    resolve(ready([note({ id: 'notes/trip.md', identity: '4:8', title: 'Trip' })]));
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.notes()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain(EXCERPT);
    expect(fixture.nativeElement.textContent).not.toContain('notes/trip.md');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    fixture.destroy();
  }));

  it('drops a late page when the day changes and keeps a failed retry', fakeAsync(() => {
    const { fixture, notes, component, render } = setup();
    const pending: Record<string, (page: NoteRead) => void> = {};
    notes.openDay.and.callFake((date: string) => new Promise<NoteRead>(done => { pending[date] = done; }));
    render();
    flushMicrotasks();
    pending[DATE]!(ready([note({ id: 'notes/trip.md', identity: '4:8', title: 'Trip' })]));
    flushMicrotasks();
    fixture.detectChanges();
    component.select('4:8');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-note-excerpt]')?.textContent).toBe(EXCERPT);
    fixture.componentRef.setInput('date', '2024-03-11');
    fixture.detectChanges();
    TestBed.flushEffects();
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain(EXCERPT);
    pending[DATE]!(ready([note({ id: 'notes/late.md', identity: '1:1', title: 'Late', excerpt: 'Late page' })]));
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Late page');
    pending['2024-03-11']!({
      published: true,
      keepDraft: true,
      state: 'missing-note',
      notes: [],
      excluded: false,
      truncated: false,
      message: 'No note uses 2024-03-11. Nothing was created.',
    });
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nothing was created.');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-source-state]')?.getAttribute('data-source-state')).toBe('missing');
    fixture.componentRef.setInput('date', DATE);
    fixture.detectChanges();
    TestBed.flushEffects();
    flushMicrotasks();
    pending[DATE]!(ready([note({ id: 'notes/trip.md', identity: '4:8', title: 'Trip' })]));
    flushMicrotasks();
    fixture.detectChanges();
    component.select('4:8');
    fixture.detectChanges();
    notes.openDay.and.resolveTo({
      published: true,
      keepDraft: true,
      state: 'unreadable',
      notes: [],
      excluded: false,
      truncated: false,
      message: 'The vault directory could not be read. This is not an empty vault.',
    });
    component.retry();
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-note-excerpt]')?.textContent).toBe(EXCERPT);
    expect(fixture.nativeElement.textContent).toContain('Notes already shown stay here.');
    expect(fixture.nativeElement.textContent).not.toContain('Nothing was created.');
    fixture.destroy();
  }));
});
