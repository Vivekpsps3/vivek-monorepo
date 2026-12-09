import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { SessionService } from './session.service';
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

  function connect(service: PhotoConnectionService, http: HttpTestingController): void {
    void service.probe(ORIGIN, KEY_A);
    http.expectOne(PROBE).flush({ state: 'connected', origin: ORIGIN, version: '3.3.5', immich_user_id: 'user-a' });
    flushMicrotasks();
  }

  it('pages a day without putting the key in the url and ignores a losing response', fakeAsync(() => {
    const { service, http, users } = setup();
    connect(service, http);
    const first = service.readDay('2024-03-10', null);
    flushMicrotasks();
    const request = http.expectOne('/api/photos/immich/day');
    expect(request.request.url).not.toContain(KEY_A);
    expect(request.request.url).not.toContain('2283');
    expect(request.request.body).toEqual({ origin: ORIGIN, api_key: KEY_A, date: '2024-03-10' });
    request.flush({
      state: 'ready',
      version: '3.3.5',
      assets: [{
        id: 'asset-a',
        file_created_at: '2024-03-10T08:30:00.000Z',
        local_offset_hours: -8,
        capture_clock: '00:30',
      }],
      next_cursor: 'cursor-2',
      total: 2,
      missing_capture_date: 1,
      excluded: { locked: 1, trash: 0, hidden: 0, archive: 0, partner: 0 },
    });
    flushMicrotasks();
    let page: Awaited<typeof first> | undefined;
    void first.then(value => { page = value; });
    flushMicrotasks();
    expect(page?.published).toBeTrue();
    expect(page?.empty).toBeFalse();
    expect(page?.assets.map(asset => asset.captureClock)).toEqual(['00:30']);
    expect(page?.missingCaptureDate).toBe(1);
    expect(page?.excluded.locked).toBe(1);
    expect(service.photos()).toEqual([]);
    const held = service.readDay('2024-03-11', 'cursor-2');
    flushMicrotasks();
    const pending = http.expectOne('/api/photos/immich/day');
    users.next({ id: 2 });
    pending.flush({
      state: 'ready',
      assets: [{ id: 'secret-photo', file_created_at: '2024-03-11T00:00:00.000Z', local_offset_hours: 0, capture_clock: '00:00' }],
      next_cursor: null,
      total: 1,
      missing_capture_date: 0,
      excluded: { locked: 0, trash: 0, hidden: 0, archive: 0, partner: 0 },
    });
    flushMicrotasks();
    let published = true;
    void held.then(value => { published = value.published; });
    flushMicrotasks();
    expect(published).toBeFalse();
    expect(service.photos()).toEqual([]);
    expect(service.capability()).toBeNull();
    http.verify();
  }));

  it('keeps the selected day when the server echoes the key or is unreachable', fakeAsync(() => {
    const { service, http } = setup();
    connect(service, http);
    const failed = service.readDay('2024-03-10', null);
    flushMicrotasks();
    http.expectOne('/api/photos/immich/day').flush(
      { detail: KEY_A },
      { status: 422, statusText: 'Unprocessable' },
    );
    flushMicrotasks();
    let failure: Awaited<typeof failed> | undefined;
    void failed.then(value => { failure = value; });
    flushMicrotasks();
    expect(failure?.published).toBeTrue();
    expect(failure?.keepDate).toBeTrue();
    expect(failure?.empty).toBeFalse();
    expect(failure?.message).not.toContain(KEY_A);
    expect(failure?.message).not.toContain('No photos');
    const down = service.readDay('2024-03-10', null);
    flushMicrotasks();
    http.expectOne('/api/photos/immich/day').flush({ state: 'unreachable', version: null });
    flushMicrotasks();
    let outage: Awaited<typeof down> | undefined;
    void down.then(value => { outage = value; });
    flushMicrotasks();
    expect(outage?.state).toBe('unreachable');
    expect(outage?.empty).toBeFalse();
    expect(outage?.message).toContain('not an empty day');
    http.verify();
  }));

  it('opens the month index with saved credentials after a reload and drops it after an owner change', fakeAsync(() => {
    const { service, saved, http, users, saves } = setup();
    saved.set(1, { origin: ORIGIN, apiKey: KEY_A });
    expect(service.capability()).toBeNull();
    let months: Awaited<ReturnType<typeof service.readMonths>> | undefined;
    void service.readMonths().then(value => { months = value; });
    flushMicrotasks();
    const response = { state: 'ready', months: ['2024-03', '2023-07'], version: '3.4.2', immich_user_id: 'user-a' };
    http.expectOne('/api/photos/immich/months').flush(response);
    flushMicrotasks();
    expect(months?.months).toEqual(response.months);
    expect(service.capability()?.origin).toBe(ORIGIN);
    expect(saves()).toBe(0);

    void service.readMonths().then(value => { months = value; });
    flushMicrotasks();
    const pending = http.expectOne('/api/photos/immich/months');
    users.next({ id: 2 });
    pending.flush(response);
    flushMicrotasks();
    expect(months).toEqual({ state: 'disconnected', months: [] });
    expect(service.capability()).toBeNull();
    http.verify();
  }));

  it('loads one thumbnail and drops a late image after disconnect', fakeAsync(() => {
    const { service, http } = setup();
    connect(service, http);
    const thumb = service.thumbnail('asset-a');
    flushMicrotasks();
    const request = http.expectOne('/api/photos/immich/thumbnail');
    expect(request.request.url).not.toContain(KEY_A);
    expect(request.request.url).not.toContain('original');
    expect(request.request.body).toEqual({ origin: ORIGIN, api_key: KEY_A, asset_id: 'asset-a' });
    request.flush(Uint8Array.from([1, 2, 3]).buffer, {
      headers: { 'content-type': 'image/png' },
    });
    flushMicrotasks();
    let ready: Awaited<typeof thumb> | undefined;
    void thumb.then(value => { ready = value; });
    flushMicrotasks();
    expect(ready).toEqual({ state: 'ready', src: 'data:image/png;base64,AQID' });
    const held = service.thumbnail('asset-b');
    flushMicrotasks();
    const pending = http.expectOne('/api/photos/immich/thumbnail');
    void service.disconnect();
    flushMicrotasks();
    pending.flush(Uint8Array.from([9]).buffer, {
      headers: { 'content-type': 'image/png' },
    });
    flushMicrotasks();
    let dropped: Awaited<typeof held> | undefined;
    void held.then(value => { dropped = value; });
    flushMicrotasks();
    expect(dropped?.state).toBe('disconnected');
    expect(service.photos()).toEqual([]);
    http.verify();
  }));
});
