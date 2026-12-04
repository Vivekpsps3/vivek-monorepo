import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { NoteConnectionService, parseNote } from './note-connection.service';
import { SessionService } from './session.service';

const PROBE = '/api/notes/vault/probe';
const READ = '/api/notes/vault/read';
const PATH = '/tmp/synthetic-note-vault';
const OTHER = '/tmp/other-note-vault';
const SECRET = 'must not be excerpted';

describe('Note connection lifecycle', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup() {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 1 });
    const cleared = new Subject<void>();
    const saved = new Map<number, string>();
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
      read: async () => {
        const path = saved.get(users.value?.id ?? 0);
        return path ? { path } : null;
      },
      savedPath: async () => saved.get(users.value?.id ?? 0) ?? null,
      save: async (path: string) => {
        saves += 1;
        saved.set(users.value?.id ?? 0, path);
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
      title: 'Trip',
      excerpt: 'Synthetic note',
      date: '2026-12-03',
    })).toEqual({ id: 'notes/trip.md', title: 'Trip', excerpt: 'Synthetic note' });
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
        { id: 'notes/trip.md', title: 'Trip', excerpt: 'Synthetic note', date: '2026-12-03' },
        { id: 'Excluded/secret.md', title: 'Secret', excerpt: SECRET },
        { id: 'notes/markup.md', title: 'Markup', excerpt: '<script>alert(1)</script>' },
      ],
    });
    flushMicrotasks();
    let page: Awaited<typeof first> | undefined;
    void first.then(value => { page = value; });
    flushMicrotasks();
    expect(page?.published).toBeTrue();
    expect(page?.notes).toEqual([{ id: 'notes/trip.md', title: 'Trip', excerpt: 'Synthetic note' }]);
    expect(page?.message).toBe('Connected. 1 note. A filename is not a confirmed date. Excluded folders stay out.');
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
});
