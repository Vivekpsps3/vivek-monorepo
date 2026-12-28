import { HttpClientTestingModule, HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { EMPTY, firstValueFrom, Observable, Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { encodeBase64 } from '@vivek/browser';
import { createSigningKey, signChallenge, WrappedSigningKey } from '@vivek/auth';
import { apiUrl } from '../core/api-url';
import { SESSION_CONTEXT, SILENT_ERROR_TOAST, ToastService, type SessionPort } from '@vivek/ui';
import { hasDek, holdDek } from './dek-holder';
import { LOCK_SIGNAL, VAULT_KEY_ID, VAULT_PRESENCE, deleteFinanceVaultDb, financeVaultPresent, withVaultStore } from './dek-store';
import { createVaultMaterial, decryptJson, encryptJson, hmacBlindIndex, importVaultKeys, indexedDbHoldsDek, legacyDekBlindIndex, recordAad, restoreVaultKeys, unlockWithPassphrase } from './vault-crypto';
import { VaultService, type EncryptedRecordDto, type VaultStatus } from './vault.service';

function pauseNextOpen(): { ready: Promise<void>; release: () => void; restore: () => void } {
  const realOpen = indexedDB.open.bind(indexedDB);
  let release!: () => void;
  let markReady!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const ready = new Promise<void>(resolve => { markReady = resolve; });
  let armed = true;
  spyOn(indexedDB, 'open').and.callFake((name: string, version?: number) => {
    if (!armed) return realOpen(name, version);
    armed = false;
    const real = realOpen(name, version);
    let db: IDBDatabase | null = null;
    let failure: DOMException | null = null;
    let onsuccess: ((ev: Event) => void) | null = null;
    let onerror: ((ev: Event) => void) | null = null;
    let onupgradeneeded: ((ev: Event) => void) | null = null;
    let upgrade: Event | null = null;
    const fake = {} as IDBOpenDBRequest;
    const replayUpgrade = () => { if (upgrade && onupgradeneeded) onupgradeneeded.call(fake, upgrade); };
    Object.defineProperties(fake, {
      result: { configurable: true, get: () => db },
      error: { configurable: true, get: () => failure },
      onsuccess: { configurable: true, get: () => onsuccess, set: (fn: (ev: Event) => void) => { onsuccess = fn; } },
      onerror: { configurable: true, get: () => onerror, set: (fn: (ev: Event) => void) => { onerror = fn; } },
      onupgradeneeded: { configurable: true, get: () => onupgradeneeded, set: (fn: (ev: Event) => void) => { onupgradeneeded = fn; replayUpgrade(); } },
    });
    real.onupgradeneeded = ev => { db = real.result; upgrade = ev; replayUpgrade(); };
    real.onsuccess = () => { db = real.result; markReady(); void gate.then(() => onsuccess?.call(fake, new Event('success'))); };
    real.onerror = () => { failure = real.error; markReady(); void gate.then(() => onerror?.call(fake, new Event('error'))); };
    return fake;
  });
  return { ready, release, restore: () => { delete (indexedDB as unknown as { open?: unknown }).open; } };
}

function sessionProvider(id = 1) {
  const who = { id };
  const session = { get currentUser() { return who; }, user$: EMPTY, cleared$: EMPTY } as unknown as SessionPort;
  return { provide: SESSION_CONTEXT, useValue: session };
}

describe('VaultService atomic credential changes', () => {
  const current = 'current synthetic passphrase', next = 'next synthetic passphrase';
  const endpoint = apiUrl('/auth/passwordless/credentials');
  let service: VaultService, http: HttpTestingController;
  let stored: { wrap_revision: number; auth: WrappedSigningKey; vault: VaultStatus };
  let owner: { id: number; username: string };
  let toast: jasmine.Spy;

  beforeEach(async () => {
    owner = { id: 1, username: 'synthetic' };
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [
      { provide: SESSION_CONTEXT, useValue: { get currentUser() { return owner; }, revision: 1, user$: EMPTY, cleared$: EMPTY } },
    ] });
    service = TestBed.inject(VaultService); http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    const material = await createVaultMaterial(current, 1_000);
    const signing = await createSigningKey(current, 1_000);
    stored = { wrap_revision: 7, auth: signing.wrapped, vault: { exists: true, ...material.setupPayload } };
    holdDek(material.dek); service['unlockedSubject'].next(true);
    service.loadPublicStatus(stored.vault); service.loadAuthWrap(stored.auth);
    toast = spyOn(TestBed.inject(ToastService), 'error');
  });
  afterEach(async () => { http.verify(); await service.lock(); });

  async function request(method: string, url: string): Promise<TestRequest> {
    for (let attempt = 0; attempt < 300; attempt++) {
      const matches = http.match(req => req.method === method && req.url === url);
      if (matches.length) { expect(matches.length).toBe(1); return matches[0]; }
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    return http.expectOne(req => req.method === method && req.url === url);
  }
  async function prepare() {
    (await request('GET', endpoint)).flush(stored);
    const challenge = await request('POST', apiUrl('/auth/passwordless/challenge'));
    expect(challenge.request.body).toEqual({ username: 'synthetic', purpose: 'credential_rotation' });
    challenge.flush({ challenge_id: 'synthetic-challenge', challenge: 'synthetic random challenge', message: 'synthetic credential proof', expires_at: 'ignored' });
    const write = await request('POST', endpoint);
    expect(write.request.context.get(SILENT_ERROR_TOAST)).toBeTrue();
    expect(write.request.body.expected_wrap_revision).toBe(7);
    expect(write.request.body.expires_at).toBeUndefined();
    expect(JSON.stringify(write.request.body)).not.toContain(current);
    expect(JSON.stringify(write.request.body)).not.toContain(next);
    return write;
  }

  it('rewraps the same signing key and non-extractable DEK in one write, preserving ciphertext and blind indexes', async () => {
    const key = service.requireDek(), ciphertext = await encryptJson(key, { marker: 'private synthetic' });
    const index = await service.blindIndex('synthetic index');
    const pending = service.changePassphrase(current, next, new AbortController().signal);
    const write = await prepare(), body = write.request.body;
    expect(body.auth.kdf_iterations).toBe(600_000); expect(body.vault.kdf_iterations).toBe(600_000);
    expect(body.auth.kdf_salt_b64).not.toBe(stored.auth.kdf_salt_b64);
    expect(body.vault.kdf_salt_b64).not.toBe(stored.vault.kdf_salt_b64);
    const verified = await unlockWithPassphrase(next, body.vault.kdf_salt_b64, body.vault.kdf_iterations, body.vault.wrapped_dek_b64);
    expect(await decryptJson(verified, ciphertext)).toEqual({ marker: 'private synthetic' });
    expect(await hmacBlindIndex(verified, 'synthetic index')).toBe(index);
    expect(await signChallenge(next, body.auth, 'proof')).toBeTruthy();
    await expectAsync(signChallenge(current, body.auth, 'proof')).toBeRejected();
    write.flush({ auth: body.auth, vault: { ...stored.vault, ...body.vault } }); await pending;
    expect(service.requireDek()).toBe(key); expect(key.extractable).toBeFalse();
    http.expectNone(req => req.url.endsWith('/wraps') || req.url.includes('/records'));
  });

  for (const status of [409, 503]) {
    it(`keeps both old wraps and the held key usable on atomic ${status}, then retries with fresh metadata/proof`, async () => {
      const key = service.requireDek();
      const pending = service.changePassphrase(current, next, new AbortController().signal).catch(error => error);
      (await prepare()).flush({ detail: 'synthetic failure' }, { status, statusText: 'Failure' });
      expect((await pending).status).toBe(status);
      expect(service.currentStatus).toEqual(stored.vault); expect(service['authWrap']).toEqual(stored.auth);
      expect(service.requireDek()).toBe(key);
      const retry = service.changePassphrase(current, next, new AbortController().signal);
      const write = await prepare(); write.flush({ auth: write.request.body.auth, vault: { ...stored.vault, ...write.request.body.vault } });
      await retry;
    });
  }

  it('rejects a wrong current passphrase locally without a challenge or mutation', async () => {
    const pending = service.changePassphrase('wrong synthetic passphrase', next, new AbortController().signal).catch(error => error);
    (await request('GET', endpoint)).flush(stored);
    expect((await pending).message).toBe('Current vault passphrase could not be verified.');
    http.expectNone(req => req.method !== 'GET');
  });

  for (const interruption of ['lock', 'owner change']) {
    it(`does not publish a held atomic response after ${interruption}`, async () => {
      const pending = service.changePassphrase(current, next, new AbortController().signal).catch(error => error);
      const write = await prepare();
      if (interruption === 'lock') await service.lock(); else owner = { id: 2, username: 'other' };
      if (interruption === 'lock') expect(write.cancelled).toBeTrue();
      else write.flush({ auth: write.request.body.auth, vault: { ...stored.vault, ...write.request.body.vault } });
      expect((await pending).name).toBe('AbortError'); expect(service.currentStatus).toEqual(stored.vault);
      expect(service['authWrap']).toEqual(interruption === 'lock' ? null : stored.auth);
    });
  }

  it('upgrades both legacy wraps atomically and keeps both old wraps after a failed second-write transaction', async () => {
    const pending = service.upgradeKdfIfNeeded(current);
    (await prepare()).flush({ detail: 'second write failed' }, { status: 500, statusText: 'Error' });
    await pending;
    expect(service.currentStatus).toEqual(stored.vault); expect(service['authWrap']).toEqual(stored.auth);
    expect(service.kdfUpgradeFailures).toBe(1); expect(toast).toHaveBeenCalled();
    const retry = service.upgradeKdfIfNeeded(current), write = await prepare();
    write.flush({ auth: write.request.body.auth, vault: { ...stored.vault, ...write.request.body.vault } }); await retry;
    expect(service.currentStatus?.kdf_iterations).toBe(600_000);
    expect(await signChallenge(current, service['authWrap']!, 'proof')).toBeTruthy();
  });

  it('drops a stale background upgrade after a manual rotation starts, without independent saves or a stale toast', async () => {
    const background = service.upgradeKdfIfNeeded(current), oldRead = await request('GET', endpoint);
    const manual = service.changePassphrase(current, next, new AbortController().signal), write = await prepare();
    await service.upgradeKdfIfNeeded(current); expect(write.cancelled).toBeFalse();
    write.flush({ auth: write.request.body.auth, vault: { ...stored.vault, ...write.request.body.vault } }); await manual;
    expect(oldRead.cancelled).toBeTrue(); await background;
    expect(service.currentStatus?.wrapped_dek_b64).toBe(write.request.body.vault.wrapped_dek_b64);
    expect(toast).not.toHaveBeenCalled(); http.expectNone(req => req.method !== 'GET');
  });

  it('cancels a held background metadata read immediately on lock', async () => {
    const pending = service.upgradeKdfIfNeeded(current), held = await request('GET', endpoint);
    await service.lock(); await pending;
    expect(held.cancelled).toBeTrue(); expect(service['credentialAction']).toBeUndefined();
    expect(toast).not.toHaveBeenCalled(); http.expectNone(req => req.method !== 'GET');
  });

  it('skips a background KDF upgrade when credential wraps are not enrolled', async () => {
    const pending = service.upgradeKdfIfNeeded(current);
    (await request('GET', endpoint)).flush({ detail: 'Credential wraps are not enrolled' }, { status: 404, statusText: 'Not Found' });
    await pending;
    expect(service.kdfUpgradeFailures).toBe(0);
    expect(toast).not.toHaveBeenCalled();
    http.expectNone(req => req.method !== 'GET');
  });

  it('treats an unexpected credential 404 as a failed background KDF upgrade', async () => {
    const pending = service.upgradeKdfIfNeeded(current);
    (await request('GET', endpoint)).flush({ detail: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await pending;
    expect(service.kdfUpgradeFailures).toBe(1);
    expect(toast).toHaveBeenCalled();
    http.expectNone(req => req.method !== 'GET');
  });

  it('uses coherent fresh wraps for an uncached session and skips a current-floor upgrade', async () => {
    service['authWrap'] = null;
    const pending = service.upgradeKdfIfNeeded(current);
    (await request('GET', endpoint)).flush({ ...stored, auth: { ...stored.auth, kdf_iterations: 600_000 }, vault: { ...stored.vault, kdf_iterations: 600_000 } });
    await pending; http.expectNone(req => req.method !== 'GET'); expect(toast).not.toHaveBeenCalled();
  });
});

describe('VaultService per-request silence', () => {
  let service: VaultService;
  let http: HttpTestingController;
  const row = { collection: 'assets', client_id: 'one', ciphertext_b64: 'Y2lwaGVy' };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('marks a silent upsert and leaves a concurrent normal upsert unmarked', () => {
    service.upsertRecords([row], { silent: true }).subscribe({ error: () => undefined });
    service.upsertRecords([row]).subscribe({ error: () => undefined });
    const requests = http.match(apiUrl('/vault/records/upsert'));
    expect(requests.length).toBe(2);
    expect(requests[0].request.context.get(SILENT_ERROR_TOAST)).toBeTrue();
    expect(requests[1].request.context.get(SILENT_ERROR_TOAST)).toBeFalse();
    requests.forEach(request => request.flush([]));
  });

  it('marks a silent delete and leaves a concurrent normal delete unmarked', () => {
    const record = { collection: 'assets', client_id: 'one', expected_revision: 1 };
    service.deleteRecords([record], { silent: true }).subscribe({ error: () => undefined });
    service.deleteRecords([record]).subscribe({ error: () => undefined });
    const requests = http.match(apiUrl('/vault/records/delete'));
    expect(requests.length).toBe(2);
    expect(requests[0].request.context.get(SILENT_ERROR_TOAST)).toBeTrue();
    expect(requests[1].request.context.get(SILENT_ERROR_TOAST)).toBeFalse();
    requests.forEach(request => request.flush({ deleted: 1 }));
  });
});

describe('VaultService lock', () => {
  afterEach(() => localStorage.removeItem('finance-dek'));

  it('clears the stored key and the in-memory key independently of the unlocked flag', async () => {
    localStorage.removeItem('finance-dek');
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    const service = TestBed.inject(VaultService);
    await service.whenReady();
    holdDek({} as CryptoKey);
    service['unlockedSubject'].next(true);
    localStorage.setItem('finance-dek', 'raw-key-bytes');
    expect(service.isUnlocked).toBeTrue();
    service.lock();
    expect(service.isUnlocked).toBeFalse();
    const seen: boolean[] = [];
    const epoch = service['epoch'];
    service.unlocked$.subscribe(value => seen.push(value));
    localStorage.setItem('finance-dek', 'again');
    holdDek({} as CryptoKey);
    service.lock();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(hasDek()).toBeFalse();
    expect(service['epoch']).toBe(epoch + 1);
    expect(seen).toEqual([false, false]);
    localStorage.setItem('finance-dek', 'again');
    holdDek({} as CryptoKey);
    service.lock();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(hasDek()).toBeFalse();
    expect(service['epoch']).toBe(epoch + 2);
    expect(seen).toEqual([false, false, false]);
    localStorage.setItem('finance-dek', 'again');
    service.lock();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(hasDek()).toBeFalse();
    expect(service['epoch']).toBe(epoch + 2);
    expect(seen).toEqual([false, false, false]);
    service['unlockedSubject'].next(true);
    expect(hasDek()).toBeFalse();
  });
});

describe('VaultService unlock epoch', () => {
  const passphrase = 'correct-horse-battery';
  afterEach(() => { localStorage.removeItem('finance-dek'); TestBed.resetTestingModule(); });

  async function lockDuringDerive(): Promise<void> {
    localStorage.removeItem('finance-dek');
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    await service.whenReady();
    const payload = (await createVaultMaterial(passphrase, 1000)).setupPayload;
    service.loadPublicStatus({ exists: true, kdf_salt_b64: payload.kdf_salt_b64, kdf_iterations: payload.kdf_iterations, wrapped_dek_b64: payload.wrapped_dek_b64 });
    let open: () => void = () => undefined;
    const gate = new Promise<void>(resolve => { open = () => resolve(); });
    let parked = false;
    const real = crypto.subtle.deriveKey.bind(crypto.subtle) as (...args: never[]) => Promise<unknown>;
    spyOn(crypto.subtle, 'deriveKey').and.callFake(((...args: never[]) => real(...args).then(async result => {
      parked = true;
      await gate;
      return result;
    })) as never);
    const pending = service.unlock(passphrase);
    while (!parked) await new Promise(resolve => setTimeout(resolve, 0));
    service.lock();
    open();
    const opened = await pending;
    expect(opened).toBeFalse();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(hasDek()).toBeFalse();
    expect(service.isUnlocked).toBeFalse();
  }

  it('discards the key when a lock lands during derivation', () => lockDuringDerive());

  it('discards the key when a lock lands before the finance-dek write', async () => {
    localStorage.removeItem('finance-dek');
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    await service.whenReady();
    const payload = (await createVaultMaterial(passphrase, 1000)).setupPayload;
    service.loadPublicStatus({ exists: true, kdf_salt_b64: payload.kdf_salt_b64, kdf_iterations: payload.kdf_iterations, wrapped_dek_b64: payload.wrapped_dek_b64 });
    const put = IDBObjectStore.prototype.put;
    spyOn(IDBObjectStore.prototype, 'put').and.callFake(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const id = value && typeof value === 'object' && 'id' in value ? (value as { id?: unknown }).id : undefined;
      if (id === VAULT_KEY_ID) service.lock();
      return put.call(this, value, key);
    });
    const opened = await service.unlock(passphrase);
    expect(opened).toBeFalse();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(hasDek()).toBeFalse();
    expect(service.isUnlocked).toBeFalse();
    expect(await indexedDbHoldsDek()).toBeFalse();
  });

  async function discardDuringStatus(signOut: boolean): Promise<void> {
    localStorage.removeItem('finance-dek');
    const cleared$ = new Subject<void>();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [{ provide: SESSION_CONTEXT, useValue: { cleared$ } as unknown as SessionPort }] });
    const service = TestBed.inject(VaultService);
    await service.whenReady();
    const http = TestBed.inject(HttpTestingController);
    const payload = (await createVaultMaterial(passphrase, 1000)).setupPayload;
    const pending = service.unlock(passphrase);
    let request: ReturnType<HttpTestingController['expectOne']> | undefined;
    for (let attempt = 0; attempt < 20 && !request; attempt += 1) {
      request = http.match(apiUrl('/vault/status'))[0];
      if (!request) await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (signOut) cleared$.next(); else service.lock();
    (request ?? http.expectOne(apiUrl('/vault/status'))).flush({ exists: true, kdf_salt_b64: payload.kdf_salt_b64, kdf_iterations: payload.kdf_iterations, wrapped_dek_b64: payload.wrapped_dek_b64 });
    expect([await pending, localStorage.getItem('finance-dek'), hasDek(), service.isUnlocked]).toEqual([false, null, false, false]);
    http.verify();
  }

  it('discards an unlock when a lock lands during an uncached status fetch', () => discardDuringStatus(false));
  it('discards an unlock when a sign-out lands during an uncached status fetch', () => discardDuringStatus(true));

  async function nextHttp(http: HttpTestingController, url: string): Promise<ReturnType<HttpTestingController['expectOne']>> {
    const started = Date.now();
    while (Date.now() - started < 20000) {
      const [request] = http.match(url);
      if (request) return request;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return http.expectOne(url);
  }

  it('does not store a key when a lock lands during setup or adopt', async () => {
    localStorage.removeItem('finance-dek');
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    await service.whenReady();
    const http = TestBed.inject(HttpTestingController);
    const material = await createVaultMaterial(passphrase, 1000);
    const setup = service.setup(passphrase);
    const posted = await nextHttp(http, apiUrl('/vault/setup'));
    service.lock();
    posted.flush({ exists: true });
    await setup;
    expect([localStorage.getItem('finance-dek'), hasDek(), service.isUnlocked]).toEqual([null, false, false]);
    const adopted = service.adoptBootstrapVault(material.dek);
    const status = await nextHttp(http, apiUrl('/vault/status'));
    service.lock();
    status.flush({ exists: true });
    await adopted;
    expect([localStorage.getItem('finance-dek'), hasDek(), service.isUnlocked]).toEqual([null, false, false]);
    http.verify();
  });

  it('discards a browser key when a lock lands during hydrate', async () => {
    localStorage.removeItem('finance-dek');
    localStorage.setItem('finance-dek', encodeBase64(new Uint8Array(32).fill(9)));
    let open: () => void = () => undefined;
    const gate = new Promise<void>(resolve => { open = () => resolve(); });
    let parked = false;
    const real = crypto.subtle.importKey.bind(crypto.subtle) as (...args: never[]) => Promise<unknown>;
    spyOn(crypto.subtle, 'importKey').and.callFake(((...args: never[]) => real(...args).then(async result => {
      parked = true;
      await gate;
      return result;
    })) as never);
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    while (!parked) await new Promise(resolve => setTimeout(resolve, 0));
    service.lock();
    open();
    await service.whenReady();
    expect([localStorage.getItem('finance-dek'), hasDek(), service.isUnlocked]).toEqual([null, false, false]);
  });
});

describe('VaultService whenReady', () => {
  afterEach(async () => {
    localStorage.removeItem('finance-dek');
    TestBed.resetTestingModule();
    await deleteFinanceVaultDb();
  });

  it('resolves before a missing browser key is treated as unlocked', async () => {
    localStorage.removeItem('finance-dek');
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    const service = TestBed.inject(VaultService);
    await service.whenReady();
    expect(service.isUnlocked).toBeFalse();
  });
});

describe('VaultService blind-index upgrade', () => {
  let http: HttpTestingController;

  function flushFinanceApi(): void {
    for (const request of http.match(req => req.url === apiUrl('/account/finance-api'))) {
      request.flush({enabled: false});
    }
  }

  async function requestFor(url: string): Promise<TestRequest> {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      flushFinanceApi();
      const found = http.match(request => request.url === url);
      if (found.length) return found[0];
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw new Error(`Timed out waiting for ${url}`);
  }

  async function sealed(dek: CryptoKey, collection: string, clientId: string, data: object): Promise<EncryptedRecordDto> {
    return {
      collection, client_id: clientId, schema_version: 2, key_version: 1, revision: 1, updated_at: '2026-01-02T00:00:00Z',
      ciphertext_b64: await encryptJson(dek, data, recordAad(collection, clientId, 2, 1)),
    };
  }

  function bodyOf(request: TestRequest): { records: Array<{ client_id: string; collection: string; ciphertext_b64: string; expected_revision: number; indexes?: Array<{ index_value_b64: string }> }> } {
    return request.request.body;
  }

  const txUrl = apiUrl('/vault/records?collection=transactions');

  beforeEach(async () => {
    localStorage.removeItem('finance-dek');
    localStorage.removeItem(VAULT_PRESENCE);
    localStorage.removeItem(LOCK_SIGNAL);
    await deleteFinanceVaultDb();
  });
  afterEach(async () => {
    if (http) flushFinanceApi();
    http?.verify();
    localStorage.removeItem('finance-dek');
    localStorage.removeItem(VAULT_PRESENCE);
    localStorage.removeItem(LOCK_SIGNAL);
    TestBed.resetTestingModule();
    await deleteFinanceVaultDb();
  });

  async function boot(byte: number, userId = 1): Promise<VaultService> {
    localStorage.setItem('finance-dek', encodeBase64(new Uint8Array(32).fill(byte)));
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider(userId)] });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    return service;
  }

  it('falls back to the DEK blind index before re-index', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(6);
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(service.blindIndexVersion).toBe(1);
    expect(service.requireDek().extractable).toBeFalse();
    const pending = service.lookupBlindIndex('health_stats', 'record', 'synthetic-health-token');
    const primary = await requestFor(apiUrl('/vault/indexes/lookup'));
    expect(primary.request.body.index_value_b64).toBe(await hmacBlindIndex(service.requireDek(), 'synthetic-health-token'));
    primary.flush({ client_ids: [] });
    const fallback = await requestFor(apiUrl('/vault/indexes/lookup'));
    expect(fallback.request.body.index_value_b64).toBe(await legacyDekBlindIndex(service.requireDek(), 'synthetic-health-token'));
    fallback.flush({ client_ids: ['hlt_stats0001'] });
    expect(await pending).toEqual(['hlt_stats0001']);
  });

  it('resumes an interrupted re-index and still resolves health rows', async () => {
    const raw = new Uint8Array(32).fill(8);
    const seeded = await importVaultKeys(raw);
    const healthPlain = { kind: 'stats', day: '2026-01-02', steps: 1000 };
    const prPlain = { kind: 'pr', movement: 'squat', value: 100 };
    const health = await sealed(seeded.dek, 'health_stats', 'hlt_stats0001', healthPlain);
    const pr = await sealed(seeded.dek, 'health_prs', 'hlt_prs000001', prPlain);
    const tx1 = await sealed(seeded.dek, 'transactions', 'txn_aaaaaaaa', { id: 1, dedupe_key: 'dedupe-one' });
    const tx2 = await sealed(seeded.dek, 'transactions', 'txn_bbbbbbbb', { id: 2, dedupe_key: 'dedupe-two' });
    const pause = spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    localStorage.setItem('finance-dek', encodeBase64(raw));
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    expect(await service.decryptPayload(health.ciphertext_b64, 'health_stats', 'hlt_stats0001', 2, 1)).toEqual(healthPlain);
    expect(await service.decryptPayload(pr.ciphertext_b64, 'health_prs', 'hlt_prs000001', 2, 1)).toEqual(prPlain);
    pause.and.callThrough();
    const firstPass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx1, health, tx2, pr]);
    (await requestFor(txUrl)).flush([tx1, tx2]);
    const firstUpsert = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(firstUpsert).records.map(row => row.client_id)).toEqual(['txn_aaaaaaaa']);
    expect(bodyOf(firstUpsert).records[0].indexes?.[0].index_value_b64).toBe(await hmacBlindIndex(service.requireDek(), 'dedupe-one'));
    firstUpsert.flush({ records: [{ ...tx1, revision: 2 }], skipped: [] });
    (await requestFor(txUrl)).flush([tx1, tx2]);
    const secondUpsert = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(secondUpsert).records[0].client_id).toBe('txn_bbbbbbbb');
    secondUpsert.flush({ detail: 'interrupted' }, { status: 500, statusText: 'Error' });
    await expectAsync(firstPass).toBeRejected();
    expect(service.blindIndexVersion).toBe(1);
    const secondPass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx1, health, tx2, pr]);
    (await requestFor(txUrl)).flush([tx2]);
    const resumed = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(resumed).records.map(row => row.client_id)).toEqual(['txn_bbbbbbbb']);
    resumed.flush({ records: [{ ...tx2, revision: 2 }], skipped: [] });
    await secondPass;
    expect(service.blindIndexVersion).toBe(2);
    expect(await service.decryptPayload(health.ciphertext_b64, 'health_stats', 'hlt_stats0001', 2, 1)).toEqual(healthPlain);
    expect(await service.decryptPayload(pr.ciphertext_b64, 'health_prs', 'hlt_prs000001', 2, 1)).toEqual(prPlain);
    const listed = firstValueFrom(service.listRecords('health_stats'));
    (await requestFor(apiUrl('/vault/records?collection=health_stats'))).flush([health]);
    const rows = await listed;
    expect(rows.map(row => row.client_id)).toEqual(['hlt_stats0001']);
    expect(await service.decryptPayload(rows[0].ciphertext_b64, rows[0].collection, rows[0].client_id, rows[0].schema_version, rows[0].key_version)).toEqual(healthPlain);
    const legacyLookup = service.lookupBlindIndex('health_stats', 'record', 'synthetic-health-token');
    (await requestFor(apiUrl('/vault/indexes/lookup'))).flush({ client_ids: [] });
    const fallback = await requestFor(apiUrl('/vault/indexes/lookup'));
    expect(fallback.request.body.index_value_b64).toBe(await legacyDekBlindIndex(service.requireDek(), 'synthetic-health-token'));
    fallback.flush({ client_ids: ['hlt_stats0001'] });
    expect(await legacyLookup).toEqual(['hlt_stats0001']);
  });

  it('unions legacy and HKDF lookup hits', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(6);
    const pending = service.lookupBlindIndex('transactions', 'dedupe_key', 'shared');
    (await requestFor(apiUrl('/vault/indexes/lookup'))).flush({ client_ids: ['txn_new'] });
    (await requestFor(apiUrl('/vault/indexes/lookup'))).flush({ client_ids: ['txn_old', 'txn_new'] });
    expect(await pending).toEqual(['txn_new', 'txn_old']);
  });

  it('a lock during migration leaves no IndexedDB key and no presence flag', async () => {
    localStorage.setItem('finance-dek', encodeBase64(new Uint8Array(32).fill(4)));
    const setItem = localStorage.setItem.bind(localStorage);
    const gate: { service?: VaultService } = {};
    spyOn(localStorage, 'setItem').and.callFake((key: string, value: string) => {
      setItem(key, value);
      if (key === VAULT_PRESENCE) gate.service?.lock();
    });
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    gate.service = service;
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    expect(service.isUnlocked).toBeFalse();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(localStorage.getItem(VAULT_PRESENCE)).toBeNull();
    expect(await indexedDbHoldsDek()).toBeFalse();
  });

  it('overlapping holds followed by lock leave no key or presence flag', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(4);
    const dek = service.requireDek();
    const put = IDBObjectStore.prototype.put;
    let newerHold: Promise<void> = Promise.resolve();
    let overlap = true;
    spyOn(IDBObjectStore.prototype, 'put').and.callFake(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const request = put.call(this, value, key);
      if (overlap) {
        overlap = false;
        newerHold = service['hold'](dek, 2);
        service.lock();
      }
      return request;
    });
    await service['hold'](dek, 2);
    await newerHold;
    expect(service.isUnlocked).toBeFalse();
    expect(await indexedDbHoldsDek()).toBeFalse();
    expect(financeVaultPresent()).toBeFalse();
  });

  it('keeps a hold that commits after lock when a stale persist finishes', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(4);
    const fresh = (await importVaultKeys(new Uint8Array(32).fill(8))).dek;
    const secret = await encryptJson(fresh, { marker: 'fresh-hold' });
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_aaaaaaaa', { dedupe_key: 'dedupe-one' });
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const paused = pauseNextOpen();
    try {
      // Re-index is off the hold queue, so this persist overlaps the next hold.
      const pass = service.ensureBlindIndexes();
      (await requestFor(apiUrl('/vault/records'))).flush([tx]);
      (await requestFor(txUrl)).flush([tx]);
      (await requestFor(apiUrl('/vault/records/reindex'))).flush({ records: [{ ...tx, revision: 2 }], skipped: [] });
      await paused.ready;
      await service.lock();
      await service['hold'](fresh, 2);
      paused.release();
      await pass.catch(() => undefined);
      expect(service.isUnlocked).toBeTrue();
      expect(service.requireDek()).toBe(fresh);
      expect(financeVaultPresent()).toBeTrue();
      const stored = await restoreVaultKeys(1);
      expect(await decryptJson(stored!.dek, secret)).toEqual({ marker: 'fresh-hold' });
    } finally {
      paused.release();
      paused.restore();
    }
  });

  it('posts nothing under a new session when the user changes during re-index', async () => {
    const who = { id: 1 };
    const session = { get currentUser() { return { id: who.id }; }, user$: EMPTY, cleared$: EMPTY } as unknown as SessionPort;
    localStorage.setItem('finance-dek', encodeBase64(new Uint8Array(32).fill(6)));
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: SESSION_CONTEXT, useValue: session }],
    });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_aaaaaaaa', { dedupe_key: 'dedupe-one' });
    const pass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx]);
    const verify = await requestFor(txUrl);
    who.id = 2;
    verify.flush([tx]);
    await pass;
    expect(http.match(request => request.url.includes('upsert') || request.url.includes('reindex')).length).toBe(0);
    expect(service.blindIndexVersion).toBe(1);
  });

  it('a new service instance resumes stored progress', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const first = await boot(8);
    const tx1 = await sealed(first.requireDek(), 'transactions', 'txn_aaaaaaaa', { dedupe_key: 'dedupe-one' });
    const tx2 = await sealed(first.requireDek(), 'transactions', 'txn_bbbbbbbb', { dedupe_key: 'dedupe-two' });
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const pass = first.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx1, tx2]);
    (await requestFor(txUrl)).flush([tx1, tx2]);
    (await requestFor(apiUrl('/vault/records/reindex'))).flush({ records: [{ ...tx1, revision: 2 }], skipped: [] });
    (await requestFor(txUrl)).flush([tx1, tx2]);
    (await requestFor(apiUrl('/vault/records/reindex'))).flush({ detail: 'interrupted' }, { status: 500, statusText: 'Error' });
    await expectAsync(pass).toBeRejected();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const reloaded = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await reloaded.whenReady();
    expect(reloaded.isUnlocked).toBeTrue();
    expect(reloaded.blindIndexVersion).toBe(1);
    const batch = reloaded.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx1, tx2]);
    (await requestFor(txUrl)).flush([tx2]);
    const only = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(only).records.map(row => row.client_id)).toEqual(['txn_bbbbbbbb']);
    only.flush({ records: [{ ...tx2, revision: 2 }], skipped: [] });
    await batch;
    expect(reloaded.blindIndexVersion).toBe(2);
  });

  it('version 2 suppresses the scan', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const first = await boot(3);
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const pass = first.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([]);
    await pass;
    expect(first.blindIndexVersion).toBe(2);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const reloaded = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await reloaded.whenReady();
    expect(reloaded.blindIndexVersion).toBe(2);
    expect(reloaded.isUnlocked).toBeTrue();
    http.verify();
  });

  it('retries a 409 with the refetched ciphertext and does not resurrect a deleted row', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(7);
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_cccccccc', { dedupe_key: 'dedupe-three' });
    const gone = await sealed(service.requireDek(), 'transactions', 'txn_dddddddd', { dedupe_key: 'dedupe-four' });
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const pass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx, gone]);
    (await requestFor(txUrl)).flush([tx, gone]);
    const conflict = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(conflict).records[0].client_id).toBe('txn_cccccccc');
    expect(bodyOf(conflict).records[0].expected_revision).toBe(1);
    expect(bodyOf(conflict).records[0].ciphertext_b64).toBe(tx.ciphertext_b64);
    conflict.flush({ detail: 'conflict' }, { status: 409, statusText: 'Conflict' });
    const revised = { ...await sealed(service.requireDek(), 'transactions', tx.client_id, { dedupe_key: 'revised-dedupe' }), revision: 4 };
    (await requestFor(txUrl)).flush([revised, gone]);
    const retried = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(retried).records[0].expected_revision).toBe(4);
    expect(bodyOf(retried).records[0].ciphertext_b64).toBe(revised.ciphertext_b64);
    expect(bodyOf(retried).records[0].indexes?.[0].index_value_b64).toBe(await hmacBlindIndex(service.requireDek(), 'revised-dedupe'));
    retried.flush({ records: [{ ...revised, revision: 5 }], skipped: [] });
    (await requestFor(txUrl)).flush([revised]);
    await pass;
    expect(service.blindIndexVersion).toBe(2);
    expect(http.match(request => request.url.includes('upsert') || request.url.includes('reindex')).length).toBe(0);
  });

  it('counts an undecryptable row without logging its id', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(5);
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_poison00', { dedupe_key: 'dedupe-poison' });
    tx.ciphertext_b64 = 'bm90LWF1dGg=';
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const debug = spyOn(console, 'debug');
    const pass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx]);
    await pass;
    expect(service.blindIndexVersion).toBe(2);
    const text = debug.calls.allArgs().map(args => args.map(String).join(' ')).join('\n');
    expect(text).toContain('undecryptable rows: 1');
    expect(text).not.toContain('txn_poison00');
    expect(http.match(request => request.url.includes('upsert') || request.url.includes('reindex')).length).toBe(0);
  });

  it('resolves unlock before the re-index batch finishes', async () => {
    const passphrase = 'correct horse battery staple';
    const material = await createVaultMaterial(passphrase, 1_000);
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    service.loadPublicStatus({
      exists: true,
      kdf_salt_b64: material.setupPayload.kdf_salt_b64,
      kdf_iterations: material.setupPayload.kdf_iterations,
      wrapped_dek_b64: material.setupPayload.wrapped_dek_b64,
      key_version: 1,
    });
    const tx = await sealed(material.dek, 'transactions', 'txn_aaaaaaaa', { dedupe_key: 'dedupe-one' });
    const pending = service.unlock(passphrase);
    const listed = await requestFor(apiUrl('/vault/records'));
    await pending;
    const batch = service.ensureBlindIndexes();
    expect(service.isUnlocked).toBeTrue();
    expect(service.blindIndexVersion).toBe(1);
    const newer = { ...await sealed(material.dek, 'transactions', tx.client_id, { dedupe_key: 'newer-dedupe' }), revision: 3 };
    listed.flush([tx]);
    (await requestFor(txUrl)).flush([newer]);
    const posted = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(posted).records[0].ciphertext_b64).toBe(newer.ciphertext_b64);
    expect(bodyOf(posted).records[0].expected_revision).toBe(3);
    expect(bodyOf(posted).records[0].indexes?.[0].index_value_b64).toBe(await hmacBlindIndex(material.dek, 'newer-dedupe'));
    posted.flush({ records: [{ ...newer, revision: 4 }], skipped: [] });
    await batch;
    expect(service.blindIndexVersion).toBe(2);
  });

  it('a logout during the batch stops it', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(11);
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_aaaaaaaa', { dedupe_key: 'dedupe-one' });
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const batch = service.ensureBlindIndexes();
    const listed = await requestFor(apiUrl('/vault/records'));
    service.lock();
    listed.flush([tx]);
    await batch;
    expect(service.isUnlocked).toBeFalse();
    expect(service.blindIndexVersion).toBe(1);
    expect(await indexedDbHoldsDek()).toBeFalse();
    expect(http.match(request => request.url.includes('upsert') || request.url.includes('reindex')).length).toBe(0);
  });

  for (const lockFirst of [true, false]) {
  it(`restarts after ${lockFirst ? 'lock and unlock' : 'a second unlock'}, waiting for the old batch`, async () => {
    const passphrase = 'correct horse battery staple';
    const material = await createVaultMaterial(passphrase, 1_000);
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    service.loadPublicStatus({
      exists: true,
      kdf_salt_b64: material.setupPayload.kdf_salt_b64,
      kdf_iterations: material.setupPayload.kdf_iterations,
      wrapped_dek_b64: material.setupPayload.wrapped_dek_b64,
      key_version: 1,
    });
    const pending = service.unlock(passphrase);
    const firstList = await requestFor(apiUrl('/vault/records'));
    await pending;
    const flight = service.ensureBlindIndexes();
    if (lockFirst) service.lock();
    await service.unlock(passphrase);
    const batch = service.ensureBlindIndexes();
    if (!lockFirst) expect(batch).toBe(flight);
    let startedEarly = false;
    for (let attempt = 0; attempt < 5 && !startedEarly; attempt += 1) {
      startedEarly = http.match(request => request.url === apiUrl('/vault/records')).length > 0;
      if (!startedEarly) await new Promise(resolve => setTimeout(resolve, 20));
    }
    expect(startedEarly).toBeFalse();
    firstList.flush([]);
    if (lockFirst) (await requestFor(apiUrl('/vault/records'))).flush([]);
    await batch;
    expect(http.match(request => request.url === apiUrl('/vault/records')).length).toBe(0);
    expect(service.blindIndexVersion).toBe(2);
    expect(service.isUnlocked).toBeTrue();
  });
  }

  it('logs a background re-index failure without ids', async () => {
    localStorage.setItem('finance-dek', encodeBase64(new Uint8Array(32).fill(12)));
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    const debug = spyOn(console, 'debug');
    await service.whenReady();
    const batch = service.ensureBlindIndexes();
    expect(service.isUnlocked).toBeTrue();
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_logme0001', { dedupe_key: 'dedupe-log' });
    (await requestFor(apiUrl('/vault/records'))).flush([tx]);
    (await requestFor(txUrl)).flush([tx]);
    (await requestFor(apiUrl('/vault/records/reindex'))).flush({ detail: 'txn_logme0001 failed' }, { status: 500, statusText: 'Error' });
    await batch.catch(() => undefined);
    const text = debug.calls.allArgs().map(args => args.map(String).join(' ')).join('\n');
    expect(text).toContain('vault re-index stopped before version 2');
    expect(text).not.toContain('txn_logme0001');
    expect(service.blindIndexVersion).toBe(1);
    expect(service.isUnlocked).toBeTrue();
  });

  it('does not insert a row the re-index endpoint skipped after the refetch', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(13);
    const tx = await sealed(service.requireDek(), 'transactions', 'txn_eeeeeeee', { dedupe_key: 'dedupe-five' });
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const pass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx]);
    (await requestFor(txUrl)).flush([tx]);
    const posted = await requestFor(apiUrl('/vault/records/reindex'));
    expect(posted.request.url).toBe(apiUrl('/vault/records/reindex'));
    expect(bodyOf(posted).records[0].client_id).toBe(tx.client_id);
    expect(bodyOf(posted).records[0].expected_revision).toBe(tx.revision);
    expect(bodyOf(posted).records[0].indexes?.[0].index_value_b64).toBe(await hmacBlindIndex(service.requireDek(), 'dedupe-five'));
    posted.flush({ records: [], skipped: [tx.client_id] });
    await pass;
    expect(service.blindIndexVersion).toBe(2);
    expect(http.match(request => request.url.includes('upsert')).length).toBe(0);
  });

  it('reaches version 2 when a duplicate dedupe index is skipped', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(9);
    const tx1 = await sealed(service.requireDek(), 'transactions', 'txn_same0001', { dedupe_key: 'same-dedupe' });
    const tx2 = await sealed(service.requireDek(), 'transactions', 'txn_same0002', { dedupe_key: 'same-dedupe' });
    (VaultService.prototype.ensureBlindIndexes as jasmine.Spy).and.callThrough();
    const pass = service.ensureBlindIndexes();
    (await requestFor(apiUrl('/vault/records'))).flush([tx1, tx2]);
    (await requestFor(txUrl)).flush([tx1, tx2]);
    const first = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(first).records[0].client_id).toBe('txn_same0001');
    first.flush({ records: [{ ...tx1, revision: 2 }], skipped: [] });
    (await requestFor(txUrl)).flush([tx1, tx2]);
    const second = await requestFor(apiUrl('/vault/records/reindex'));
    expect(bodyOf(second).records[0].client_id).toBe('txn_same0002');
    second.flush({ records: [], skipped: [tx2.client_id] });
    await pass;
    expect(service.blindIndexVersion).toBe(2);
    const again = service.ensureBlindIndexes();
    await again;
    expect(http.match(request => request.url.includes('/vault/records')).length).toBe(0);
  });

  it('does not touch a stored key before the session resolves', async () => {
    const raw = encodeBase64(new Uint8Array(32).fill(9));
    localStorage.setItem('finance-dek', raw);
    let current: { id: number } | null = null;
    let resolveUser: (user: { id: number } | null) => void = () => undefined;
    const pendingUser = new Promise<{ id: number } | null>(resolve => { resolveUser = resolve; });
    const session = {
      get currentUser() { return current; },
      user$: EMPTY,
      cleared$: EMPTY,
      loadSession: () => new Observable(subscriber => {
        void pendingUser.then(user => {
          current = user;
          subscriber.next(user);
          subscriber.complete();
        });
      }),
    } as unknown as SessionPort;
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const opened = spyOn(indexedDB, 'open').and.callThrough();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [{ provide: SESSION_CONTEXT, useValue: session }],
    });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(opened).not.toHaveBeenCalled();
    expect(localStorage.getItem('finance-dek')).toBe(raw);
    expect(localStorage.getItem(VAULT_PRESENCE)).toBeNull();
    expect(localStorage.getItem(LOCK_SIGNAL)).toBeNull();
    resolveUser({ id: 1 });
    await service.whenReady();
    expect(service.isUnlocked).toBeTrue();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(localStorage.getItem(LOCK_SIGNAL)).toBeNull();
    expect(await indexedDbHoldsDek()).toBeTrue();
  });

  it('never uses user A stored key for user B', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const first = await boot(8, 1);
    expect(first.isUnlocked).toBeTrue();
    expect(localStorage.getItem(VAULT_PRESENCE)).toBe('1');
    holdDek(null);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider(2)] });
    const second = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await second.whenReady();
    expect(second.isUnlocked).toBeFalse();
    expect(hasDek()).toBeFalse();
    expect(await indexedDbHoldsDek()).toBeFalse();
    expect(localStorage.getItem(VAULT_PRESENCE)).toBeNull();
  });

  it('discards a stored key and progress whose owner is null', async () => {
    const imported = await importVaultKeys(new Uint8Array(32).fill(4));
    await withVaultStore('readwrite', store => store.put({
      id: VAULT_KEY_ID,
      owner_id: null,
      dek: imported.dek,
      blindKey: imported.blindKey,
      legacyBlindKey: imported.legacyBlindKey,
      blind_index_version: 2,
      reindexed: [],
    }));
    await withVaultStore('readwrite', store => store.put({
      id: 'progress:1', owner_id: null, blind_index_version: 2, reindexed: ['transactions/txn_aaaaaaaa'],
    }));
    localStorage.setItem(VAULT_PRESENCE, '1');
    const passphrase = 'correct horse battery staple';
    const material = await createVaultMaterial(passphrase, 1_000);
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    const service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    expect(service.isUnlocked).toBeFalse();
    expect(await indexedDbHoldsDek()).toBeFalse();
    expect(localStorage.getItem(VAULT_PRESENCE)).toBeNull();
    service.loadPublicStatus({
      exists: true,
      kdf_salt_b64: material.setupPayload.kdf_salt_b64,
      kdf_iterations: material.setupPayload.kdf_iterations,
      wrapped_dek_b64: material.setupPayload.wrapped_dek_b64,
      key_version: 1,
    });
    expect(await service.unlock(passphrase)).toBeTrue();
    expect(service.blindIndexVersion).toBe(1);
  });

  it('migrates a legacy key without a lock signal so another tab keeps it', async () => {
    spyOn(VaultService.prototype, 'ensureBlindIndexes').and.resolveTo();
    const service = await boot(9);
    expect(service.isUnlocked).toBeTrue();
    expect(localStorage.getItem('finance-dek')).toBeNull();
    expect(localStorage.getItem(LOCK_SIGNAL)).toBeNull();
    expect(await indexedDbHoldsDek()).toBeTrue();
    expect(financeVaultPresent()).toBeTrue();
  });
});

describe('VaultService recovery verification', () => {
  let service: VaultService;
  let http: HttpTestingController;
  const passphrase = 'Synthetic recovery verification passphrase';
  let material: Awaited<ReturnType<typeof createVaultMaterial>>;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule], providers: [sessionProvider()] });
    service = TestBed.inject(VaultService);
    http = TestBed.inject(HttpTestingController);
    await service.whenReady();
    material = await createVaultMaterial(passphrase);
    holdDek(material.dek);
    service['unlockedSubject'].next(true);
  });
  afterEach(async () => { http.verify(); await service.lock(); });

  it('verifies fresh wraps locally without replacing the held key or persisting credentials', async () => {
    const before = JSON.stringify(localStorage);
    const pending = service.verifyRecoveryPassphrase(passphrase);
    const request = http.expectOne(apiUrl('/vault/status'));
    expect(request.request.method).toBe('GET');
    expect(request.request.body).toBeNull();
    request.flush({ exists: true, ...material.setupPayload });
    await pending;
    expect(service.requireDek()).toBe(material.dek);
    expect(JSON.stringify(localStorage)).toBe(before);
    expect(service.currentStatus).toBeNull();
  });

  it('rejects wrong current passphrase and leaves the active key unchanged', async () => {
    const pending = service.verifyRecoveryPassphrase('Wrong synthetic passphrase');
    http.expectOne(apiUrl('/vault/status')).flush({ exists: true, ...material.setupPayload });
    await expectAsync(pending).toBeRejected();
    expect(service.requireDek()).toBe(material.dek);
  });

  it('refuses a valid wrap for a different DEK instead of silently switching the active vault', async () => {
    const foreign = await createVaultMaterial(passphrase);
    const pending = service.verifyRecoveryPassphrase(passphrase);
    http.expectOne(apiUrl('/vault/status')).flush({ exists: true, ...foreign.setupPayload });
    await expectAsync(pending).toBeRejected();
    expect(service.requireDek()).toBe(material.dek);
  });

  it('rejects a fresh-wrap response held beyond lock', async () => {
    const pending = service.verifyRecoveryPassphrase(passphrase);
    const request = http.expectOne(apiUrl('/vault/status'));
    await service.lock();
    request.flush({ exists: true, ...material.setupPayload });
    await expectAsync(pending).toBeRejected();
    expect(service.isUnlocked).toBeFalse();
  });
});
