import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { SessionService } from '../platform/session.service';
import { PhotoConnectionService } from './photo-connection.service';

const PROBE = '/api/photos/immich/probe';
const ORIGIN = 'https://photos.synthetic.test';
const KEY_A = 'synthetic-photo-key-owner-a';
const KEY_B = 'synthetic-photo-key-owner-b';

describe('Photo connection lifecycle', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup() {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 1 });
    const cleared = new Subject<void>();
    const saved = new Map<number, { origin: string; apiKey: string }>();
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
    const service = TestBed.inject(PhotoConnectionService);
    spyOn(service as unknown as { credentials(): Promise<unknown> }, 'credentials').and.callFake(async () => ({
      read: async () => {
        const row = saved.get(users.value?.id ?? 0);
        return row ? { origin: row.origin, apiKey: row.apiKey } : null;
      },
      savedOrigin: async () => saved.get(users.value?.id ?? 0)?.origin ?? null,
      save: async (origin: string, apiKey: string) => {
        saves += 1;
        saved.set(users.value?.id ?? 0, { origin, apiKey });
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

  it('keeps owner credentials and cached photos apart', fakeAsync(() => {
    const { service, http, users } = setup();
    const first = service.probe(ORIGIN, KEY_A);
    const request = http.expectOne(PROBE);
    expect(request.request.body).toEqual({ origin: ORIGIN, api_key: KEY_A });
    expect(request.request.url).not.toContain(KEY_A);
    expect(request.request.url).not.toContain('2283');
    request.flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-a', photos: [{ id: 'old' }] });
    flushMicrotasks();
    let outcome: Awaited<typeof first> | undefined;
    void first.then(value => { outcome = value; });
    flushMicrotasks();
    expect(outcome?.published).toBeTrue();
    expect(service.photos()).toEqual([]);
    service.rememberPhotos(['photo-a']);
    expect(service.photos().map(photo => photo.id)).toEqual(['photo-a']);
    users.next({ id: 2 });
    flushMicrotasks();
    expect(service.capability()).toBeNull();
    expect(service.photos()).toEqual([]);
    const second = service.probe(ORIGIN, KEY_B);
    const next = http.expectOne(PROBE);
    expect(next.request.body).toEqual({ origin: ORIGIN, api_key: KEY_B });
    expect(JSON.stringify(next.request.body)).not.toContain(KEY_A);
    next.flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-b' });
    flushMicrotasks();
    expect(service.capability()?.immichUserId).toBe('user-b');
    expect(service.photos()).toEqual([]);
    expect(JSON.stringify(service.capability())).not.toContain(KEY_A);
    expect(JSON.stringify(service.photos())).not.toContain(KEY_B);
    void second;
    http.verify();
  }));

  it('drops a held probe when disconnect wins and keeps a draft on ordinary failure', fakeAsync(() => {
    const { service, http, saved, saves, removes } = setup();
    void service.probe(ORIGIN, KEY_A);
    http.expectOne(PROBE).flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-a' });
    flushMicrotasks();
    service.rememberPhotos(['photo-a']);
    const held = service.probe(ORIGIN, KEY_A);
    const pending = http.expectOne(PROBE);
    const disconnect = service.disconnect();
    flushMicrotasks();
    expect(service.photos()).toEqual([]);
    expect(service.capability()).toBeNull();
    pending.flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-a', photos: [{ id: 'photo-a' }] });
    flushMicrotasks();
    let published = true;
    void held.then(outcome => { published = outcome.published; });
    let removed = false;
    void disconnect.then(result => { removed = result.removed; });
    flushMicrotasks();
    expect(published).toBeFalse();
    expect(removed).toBeTrue();
    expect(service.photos()).toEqual([]);
    expect(service.capability()).toBeNull();
    expect(saves()).toBe(1);
    expect(removes()).toBe(1);
    expect(saved.has(1)).toBeFalse();
    const failed = service.probe(ORIGIN, KEY_B);
    http.expectOne(PROBE).flush({ detail: KEY_B }, { status: 422, statusText: 'Unprocessable' });
    flushMicrotasks();
    let failure: Awaited<typeof failed> | undefined;
    void failed.then(value => { failure = value; });
    flushMicrotasks();
    expect(failure?.published).toBeTrue();
    expect(failure?.keepDraft).toBeTrue();
    expect(failure?.message).not.toContain(KEY_B);
    expect(service.capability()).toBeNull();
    http.verify();
  }));

  it('clears cached photos on lock and does not let a late response restore them', fakeAsync(() => {
    const { service, http, cleared } = setup();
    void service.probe(ORIGIN, KEY_A);
    http.expectOne(PROBE).flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-a' });
    flushMicrotasks();
    service.rememberPhotos(['photo-a']);
    const held = service.probe(ORIGIN, KEY_A);
    const pending = http.expectOne(PROBE);
    cleared.next();
    pending.flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-a', photos: [{ id: 'photo-a' }] });
    flushMicrotasks();
    void held;
    expect(service.photos()).toEqual([]);
    expect(service.capability()).toBeNull();
    const same = service.probe(ORIGIN, KEY_A);
    http.expectOne(PROBE).flush({ state: 'unreachable' });
    flushMicrotasks();
    let kept = false;
    void same.then(outcome => { kept = outcome.keepDraft; });
    flushMicrotasks();
    expect(kept).toBeTrue();
    expect(service.capability()).toBeNull();
    http.verify();
  }));
});
