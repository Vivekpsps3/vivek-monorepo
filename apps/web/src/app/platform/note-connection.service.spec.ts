import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { NoteConnectionService, parseNote } from './note-connection.service';
import { SessionService } from './session.service';

const PROBE = '/api/notes/vault/probe';
const READ = '/api/notes/vault/read';
const DAY = '/api/notes/vault/day';
const PATH = '/tmp/synthetic-note-vault';
const OTHER = '/tmp/other-note-vault';
const SECRET = 'must not be excerpted';

describe('Note connection lifecycle', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup() {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 1 });
    const cleared = new Subject<void>();
    const saved = new Map<number, { path: string; daily: string }>();
    let saves = 0;
    let removes = 0;
    const session = { user$: users, cleared$: cleared, get currentUser() { return users.value; } };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: session },
      ],
    });
    const service = TestBed.inject(NoteConnectionService);
    spyOn(service as unknown as { credentials(): Promise<unknown> }, 'credentials').and.callFake(async () => ({
      read: async () => saved.get(users.value?.id ?? 0) ?? null,
      savedPath: async () => saved.get(users.value?.id ?? 0)?.path ?? null,
      savedDaily: async () => saved.get(users.value?.id ?? 0)?.daily ?? '',
      save: async (path: string, daily = '') => {
        saves += 1;
        saved.set(users.value?.id ?? 0, { path, daily });
      },
      remove: async () => {
        removes += 1;
        saved.delete(users.value?.id ?? 0);
      },
    }));
    return {
      service, users, cleared, saved,
      http: TestBed.inject(HttpTestingController),
      saves: () => saves,
      removes: () => removes,
    };
  }

  function connect(service: NoteConnectionService, http: HttpTestingController, path = PATH): void {
    void service.probe(path);
    const request = http.expectOne(PROBE);
    expect(request.request.url).not.toContain(path);
    request.flush({ state: 'connected' });
    flushMicrotasks();
  }

  it('drops excluded ids and untrusted markup before they can render', () => {
    expect(parseNote({
      id: 'Excluded/secret.md',
      title: 'Secret',
      excerpt: SECRET,
    })).toBeNull();
    expect(parseNote({
      id: '.obsidian/app.json',
      title: 'Config',
      excerpt: 'vaultName',
    })).toBeNull();
    expect(parseNote({
      id: 'notes/markup.md',
      title: '<script>alert(1)</script>',
      excerpt: 'click',
    })).toBeNull();
    expect(parseNote({
      id: 'notes/markup.md',
      title: 'Markup',
      excerpt: '<img src=x onerror=alert(1)>',
    })).toBeNull();
    expect(parseNote({
      id: 'notes/trip.md',
      identity: '4:8',
      title: 'Trip',
      excerpt: 'Synthetic note',
      date: '2026-12-03',
      dates: [
        { day: '2024-03-10', source: 'daily-filename' },
        { day: '2024-03-11', source: 'frontmatter' },
      ],
    })).toEqual({
      id: 'notes/trip.md',
      identity: '4:8',
      title: 'Trip',
      excerpt: 'Synthetic note',
      dates: [
        { day: '2024-03-10', source: 'daily-filename' },
        { day: '2024-03-11', source: 'frontmatter' },
      ],
    });
    expect(parseNote({
      id: 'Daily Notes/2026-12-04.md',
      identity: '4:9',
      title: '2026-12-04',
      excerpt: 'Synthetic daily note',
      dates: [],
    })?.dates).toEqual([]);
    expect(parseNote({
      id: 'notes/trip.md',
      identity: '4:8',
      title: 'Trip',
      excerpt: 'See [[secret]]',
      dates: [],
    })).toBeNull();
  });

  it('keeps owner directories apart and ignores a late read', fakeAsync(() => {
    const { service, http, users } = setup();
    connect(service, http);
    const first = service.read();
    flushMicrotasks();
    const request = http.expectOne(READ);
    expect(request.request.url).not.toContain(PATH);
    expect(request.request.body).toEqual({ path: PATH });
    request.flush({
      state: 'ready',
      excluded: true,
      truncated: false,
      notes: [
        {
          id: 'notes/trip.md',
          identity: '4:8',
          title: 'Trip',
          excerpt: 'Synthetic note',
          date: '2026-12-03',
          dates: [
            { day: '2024-03-10', source: 'daily-filename' },
            { day: '2024-03-11', source: 'frontmatter' },
          ],
        },
        { id: 'Excluded/secret.md', title: 'Secret', excerpt: SECRET },
        { id: 'notes/markup.md', title: 'Markup', excerpt: '<script>alert(1)</script>' },
      ],
    });
    flushMicrotasks();
    let page: Awaited<typeof first> | undefined;
    void first.then(value => { page = value; });
    flushMicrotasks();
    expect(page?.published).toBeTrue();
    expect(page?.notes).toEqual([{
      id: 'notes/trip.md',
      identity: '4:8',
      title: 'Trip',
      excerpt: 'Synthetic note',
      dates: [
        { day: '2024-03-10', source: 'daily-filename' },
        { day: '2024-03-11', source: 'frontmatter' },
      ],
    }]);
    expect(page?.message).toBe('Connected. 1 note. No daily folder is confirmed. A filename is not a date. Excluded folders stay out.');
    expect(JSON.stringify(page)).not.toContain(SECRET);
    expect(JSON.stringify(page)).not.toContain('<script>');
    expect(JSON.stringify(page)).not.toContain('2026-12-03');
    const held = service.read();
    flushMicrotasks();
    const pending = http.expectOne(READ);
    users.next({ id: 2 });
    pending.flush({
      state: 'ready',
      excluded: false,
      truncated: false,
      notes: [{ id: 'notes/secret.md', title: 'Secret', excerpt: SECRET }],
    });
    flushMicrotasks();
    let published = true;
    void held.then(outcome => { published = outcome.published; });
    flushMicrotasks();
    expect(published).toBeFalse();
    expect(service.notes()).toEqual([]);
    expect(service.capability()).toBeNull();
    http.verify();
  }));

  it('drops a held probe when disconnect wins and keeps a draft on ordinary failure', fakeAsync(() => {
    const { service, http, saved, saves, removes } = setup();
    const held = service.probe(PATH);
    const pending = http.expectOne(PROBE);
    const disconnect = service.disconnect();
    flushMicrotasks();
    expect(service.notes()).toEqual([]);
    pending.flush({
      state: 'connected',
      notes: [{ id: 'notes/trip.md', title: 'Trip', excerpt: SECRET }],
    });
    flushMicrotasks();
    let published = true;
    void held.then(outcome => { published = outcome.published; });
    let removed = false;
    void disconnect.then(result => { removed = result.removed; });
    flushMicrotasks();
    expect(published).toBeFalse();
    expect(removed).toBeTrue();
    expect(saves()).toBe(0);
    expect(removes()).toBe(1);
    expect(saved.has(1)).toBeFalse();
    expect(service.notes()).toEqual([]);
    const failed = service.probe(OTHER);
    http.expectOne(PROBE).flush({ detail: SECRET }, { status: 422, statusText: 'Unprocessable' });
    flushMicrotasks();
    let failure: Awaited<typeof failed> | undefined;
    void failed.then(value => { failure = value; });
    flushMicrotasks();
    expect(failure?.published).toBeTrue();
    expect(failure?.keepDraft).toBeTrue();
    expect(failure?.message).not.toContain(SECRET);
    expect(failure?.message).toBe('Could not use that vault directory. The saved draft is still here.');
    expect(service.capability()).toBeNull();
    http.verify();
  }));

  it('clears excerpts on lock and does not let a late response restore them', fakeAsync(() => {
    const { service, http, cleared } = setup();
    connect(service, http);
    const held = service.read();
    flushMicrotasks();
    const pending = http.expectOne(READ);
    cleared.next();
    pending.flush({
      state: 'ready',
      excluded: false,
      truncated: false,
      notes: [{ id: 'notes/trip.md', title: 'Trip', excerpt: SECRET }],
    });
    flushMicrotasks();
    void held;
    expect(service.notes()).toEqual([]);
    expect(service.capability()).toBeNull();
    const same = service.probe(PATH);
    http.expectOne(PROBE).flush({ state: 'unreadable' });
    flushMicrotasks();
    let kept = false;
    void same.then(outcome => { kept = outcome.keepDraft; });
    flushMicrotasks();
    expect(kept).toBeTrue();
    expect(same).toBeTruthy();
    expect(service.summary()).toBe('Not connected.');
    http.verify();
  }));

  it('sends a confirmed daily folder and ignores a late missing date', fakeAsync(() => {
    const { service, http, users, saved } = setup();
    const refused = service.probe(PATH, '../secret');
    flushMicrotasks();
    let refusal: Awaited<typeof refused> | undefined;
    void refused.then(value => { refusal = value; });
    flushMicrotasks();
    expect(refusal?.keepDraft).toBeTrue();
    expect(refusal?.message).toBe('That daily folder is not valid.');
    http.expectNone(PROBE);
    void service.probe(PATH, 'Daily Notes');
    const probe = http.expectOne(PROBE);
    expect(probe.request.body).toEqual({ path: PATH });
    probe.flush({ state: 'connected' });
    flushMicrotasks();
    expect(saved.get(1)?.daily).toBe('Daily Notes');
    const listed = service.read();
    flushMicrotasks();
    const read = http.expectOne(READ);
    expect(read.request.body).toEqual({ path: PATH, daily: 'Daily Notes' });
    read.flush({
      state: 'ready',
      excluded: false,
      truncated: false,
      notes: [{
        id: 'notes/beta.md',
        identity: '4:8',
        title: 'Renamed',
        excerpt: 'See the page',
        dates: [
          { day: '2024-03-10', source: 'frontmatter' },
          { day: '2024-03-11', source: 'frontmatter' },
        ],
      }],
    });
    flushMicrotasks();
    let page: Awaited<typeof listed> | undefined;
    void listed.then(value => { page = value; });
    flushMicrotasks();
    expect(page?.notes[0].identity).toBe('4:8');
    expect(page?.notes[0].dates.length).toBe(2);
    expect(page?.message).toContain('Daily notes are YYYY-MM-DD.md files in the confirmed folder.');
    const invalid = service.openDay('2023-02-29');
    flushMicrotasks();
    let invalidPage: Awaited<typeof invalid> | undefined;
    void invalid.then(value => { invalidPage = value; });
    flushMicrotasks();
    expect(invalidPage?.keepDraft).toBeTrue();
    expect(invalidPage?.message).toBe('Use a real date, like 2024-03-10.');
    http.expectNone(DAY);
    let failed: Awaited<typeof invalid> | undefined;
    void service.openDay('2024-02-29').then(value => { failed = value; });
    flushMicrotasks();
    http.expectOne(DAY).error(new ProgressEvent('error'));
    flushMicrotasks();
    expect(failed?.state).toBe('invalid');
    expect(failed?.message).toBe('Could not read notes for this date.');
    expect(failed?.keepDraft).toBeTrue();
    const held = service.openDay('1999-01-01');
    flushMicrotasks();
    const pending = http.expectOne(DAY);
    expect(pending.request.body).toEqual({ path: PATH, day: '1999-01-01', daily: 'Daily Notes' });
    users.next({ id: 2 });
    pending.flush({ state: 'missing-note', notes: [], created: false, truncated: false });
    flushMicrotasks();
    let published = true;
    void held.then(outcome => { published = outcome.published; });
    flushMicrotasks();
    expect(published).toBeFalse();
    expect(service.notes()).toEqual([]);
    http.verify();
  }));
});
