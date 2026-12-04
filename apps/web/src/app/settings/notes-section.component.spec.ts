import { provideRouter } from '@angular/router';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmService } from '@vivek/ui';
import { SessionService } from '../platform/session.service';
import { NoteConnectionService, type NoteRead } from '../platform/note-connection.service';
import { NoteVaultGate, NotesSectionComponent } from './notes-section.component';

const PATH = '/tmp/synthetic-note-vault';
const SECRET = 'must not be excerpted';

describe('Notes settings section', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(exists: boolean | null, unlocked = true) {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 7 });
    const cleared = new Subject<void>();
    const invalidated = new Subject<void>();
    const unlocked$ = new BehaviorSubject(unlocked);
    const session = { user$: users, cleared$: cleared, get currentUser() { return users.value; } };
    const connection = {
      invalidated$: invalidated,
      capability: () => null as { path: string; daily: string } | null,
      notes: () => [],
      summary: () => 'Not connected.',
      savedPath: () => Promise.resolve(null as string | null),
      savedDaily: () => Promise.resolve(''),
      probe: jasmine.createSpy('probe'),
      read: jasmine.createSpy('read'),
      openDay: jasmine.createSpy('openDay'),
      disconnect: jasmine.createSpy('disconnect').and.callFake(async () => {
        invalidated.next();
        return { removed: true };
      }),
    };
    const gate = {
      exists: () => Promise.resolve(exists),
      open: () => Promise.resolve({
        get isUnlocked() { return unlocked$.value; },
        whenReady: () => Promise.resolve(),
        unlocked$,
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: session },
        { provide: NoteConnectionService, useValue: connection },
        { provide: NoteVaultGate, useValue: gate },
        { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
      ],
    });
    const fixture = TestBed.createComponent(NotesSectionComponent);
    fixture.detectChanges();
    return { fixture, connection, invalidated, unlocked$, users };
  }

  it('shows a locked vault without a directory field or excerpts', fakeAsync(() => {
    const { fixture } = setup(true, false);
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Finance is locked.');
    expect(text).toContain('Unlock Finance');
    expect(fixture.nativeElement.querySelector('#note-path')).toBeNull();
    expect(text).not.toContain(SECRET);
    const link = fixture.nativeElement.querySelector('a[href*="/finance/vault/unlock"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toContain('next');
    fixture.destroy();
  }));

  it('offers vault setup when Finance has no vault', fakeAsync(() => {
    const { fixture } = setup(false);
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Create a Finance vault');
    expect(fixture.nativeElement.querySelector('#note-path')).toBeNull();
    fixture.destroy();
  }));

  it('keeps a failed draft and renders safe text without markup elements', fakeAsync(() => {
    const { fixture, connection } = setup(true, true);
    flushMicrotasks();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.status()).toBe('Not connected.');
    component.path.set(PATH);
    connection.probe.and.resolveTo({
      published: true,
      keepDraft: true,
      state: 'unreadable',
      path: PATH,
      message: 'The vault directory could not be read. This is not an empty vault.',
    });
    void component.connect();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.path()).toBe(PATH);
    expect(component.showRetry()).toBeTrue();
    expect(component.notes()).toEqual([]);
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#note-status'));
    const ready: NoteRead = {
      published: true,
      keepDraft: false,
      state: 'ready',
      excluded: true,
      truncated: false,
      notes: [{
        id: 'notes/markup.md',
        identity: '1:2',
        title: 'Markup',
        excerpt: '<script>alert(1)</script>',
        dates: [
          { day: '2024-03-10', source: 'daily-filename' },
          { day: '2024-03-11', source: 'frontmatter' },
        ],
      }],
      message: 'Connected. 1 note. No daily folder is confirmed. A filename is not a date. Excluded folders stay out.',
    };
    connection.probe.and.resolveTo({
      published: true,
      keepDraft: false,
      state: 'connected',
      path: PATH,
      message: 'Directory saved. Notes are not loaded.',
    });
    connection.read.and.resolveTo(ready);
    void component.connect();
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('script')).toBeNull();
    expect(fixture.nativeElement.querySelector('iframe, img')).toBeNull();
    const excerpt = fixture.nativeElement.querySelector('.note-excerpt') as HTMLElement;
    expect(excerpt.innerHTML).not.toContain('<script>');
    expect(excerpt.textContent).toContain('<script>alert(1)</script>');
    expect(fixture.nativeElement.textContent).toContain('No daily folder is confirmed. A filename is not a date.');
    expect(fixture.nativeElement.textContent).toContain('2024-03-10');
    expect(fixture.nativeElement.textContent).toContain('2024-03-11');
    expect(fixture.nativeElement.textContent).toContain('Daily note');
    expect(fixture.nativeElement.textContent).toContain('Date property');
    expect(fixture.nativeElement.textContent).toContain('File');
    void component.disconnect();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.path()).toBe('');
    expect(component.notes()).toEqual([]);
    expect(component.status()).toBe('Not connected.');
    expect(fixture.nativeElement.textContent).not.toContain('alert(1)');
    expect(document.activeElement?.id).toBe('note-path');
    fixture.destroy();
  }));

  it('ignores a late read after disconnect and clears excerpts on lock', fakeAsync(() => {
    const { fixture, connection, unlocked$ } = setup(true, true);
    flushMicrotasks();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.path.set(PATH);
    let resolveRead: (value: NoteRead) => void = () => undefined;
    connection.probe.and.resolveTo({
      published: true,
      keepDraft: false,
      state: 'connected',
      path: PATH,
      message: 'Directory saved. Notes are not loaded.',
    });
    connection.read.and.returnValue(new Promise<NoteRead>(resolve => { resolveRead = resolve; }));
    void component.connect();
    flushMicrotasks();
    expect(component.busy()).toBeTrue();
    void component.disconnect();
    flushMicrotasks();
    fixture.detectChanges();
    resolveRead({
      published: true,
      keepDraft: false,
      state: 'ready',
      excluded: false,
      truncated: false,
      notes: [{ id: 'Excluded/secret.md', identity: '9:9', title: 'Secret', excerpt: SECRET, dates: [] }],
      message: 'Connected. 1 note. No daily folder is confirmed. A filename is not a date.',
    });
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain(SECRET);
    expect(component.notes()).toEqual([]);
    expect(component.status()).toBe('Not connected.');
    component.path.set(PATH);
    component.notes.set([{
      id: 'notes/trip.md',
      identity: '4:8',
      title: 'Trip',
      excerpt: 'Synthetic note',
      dates: [{ day: '2024-03-10', source: 'frontmatter' }, { day: '2024-03-11', source: 'frontmatter' }],
    }]);
    fixture.detectChanges();
    unlocked$.next(false);
    fixture.detectChanges();
    expect(component.phase()).toBe('locked');
    expect(component.notes()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('Synthetic note');
    expect(fixture.nativeElement.querySelector('#note-path')).toBeNull();
    fixture.destroy();
  }));

  it('keeps a missing date truthful and clears the date draft on lock', fakeAsync(() => {
    const { fixture, connection, unlocked$ } = setup(true, true);
    flushMicrotasks();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.path.set(PATH);
    component.daily.set('Daily Notes');
    component.day.set('1999-01-01');
    component.notes.set([{
      id: 'notes/trip.md',
      identity: '4:8',
      title: 'Trip',
      excerpt: 'Synthetic note',
      dates: [
        { day: '2024-03-10', source: 'frontmatter' },
        { day: '2024-03-11', source: 'frontmatter' },
      ],
    }]);
    connection.openDay.and.resolveTo({
      published: true,
      keepDraft: true,
      state: 'missing-note',
      excluded: false,
      truncated: false,
      notes: [],
      message: 'No note uses 1999-01-01. Nothing was created.',
    });
    void component.openDate();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.day()).toBe('1999-01-01');
    expect(component.daily()).toBe('Daily Notes');
    expect(component.notes().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('No note uses 1999-01-01. Nothing was created.');
    expect(fixture.nativeElement.textContent).toContain('2024-03-10');
    expect(fixture.nativeElement.textContent).toContain('2024-03-11');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#note-status'));
    connection.openDay.and.resolveTo({
      published: true,
      keepDraft: true,
      state: 'invalid',
      excluded: false,
      truncated: false,
      notes: [],
      message: 'The date did not respond. The saved date is still here.',
    });
    void component.openDate();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.day()).toBe('1999-01-01');
    expect(component.notes().length).toBe(1);
    unlocked$.next(false);
    fixture.detectChanges();
    expect(component.day()).toBe('');
    expect(component.daily()).toBe('');
    expect(component.notes()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('Synthetic note');
    fixture.destroy();
  }));
});
