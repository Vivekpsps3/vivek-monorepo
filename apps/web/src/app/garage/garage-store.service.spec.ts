import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import {
  type VaultRecordCapability,
  type VaultRecordEnvelope,
  type VaultRecordUpsert,
} from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import { emptyVehicleDraft, newGarageBook } from './garage-book';
import { addReading } from './garage-readings';
import { newGarageClientId, newGarageMutationId } from './garage-ids';
import { GarageCapacityError, GarageConflictError, GarageStoreService, GarageUncertainSaveError } from './garage-store.service';

function encode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `ct:${btoa(binary)}`;
}

function decode(ciphertext: string): unknown {
  const binary = atob(ciphertext.slice(3));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

class FakeVault implements VaultRecordCapability {
  rows: VaultRecordEnvelope[] = [];
  listed: string[] = [];
  upserts = 0;
  holdUpsert = false;
  failUpsert: unknown = null;
  loseAck = false;
  readonly upsertRelease: Array<() => void> = [];

  listRecords(collection: string): Observable<VaultRecordEnvelope[]> {
    this.listed.push(collection);
    return of(this.rows.filter(row => row.collection === collection));
  }

  async encryptPayload(value: unknown): Promise<string> {
    return encode(value);
  }

  async decryptPayload<T>(ciphertextB64: string): Promise<T> {
    if (!ciphertextB64.startsWith('ct:')) throw new Error('undecryptable');
    return decode(ciphertextB64) as T;
  }

  upsertRecords(records: readonly VaultRecordUpsert[]): Observable<VaultRecordEnvelope[]> {
    const run = (): VaultRecordEnvelope[] => {
      this.upserts += 1;
      if (this.failUpsert) throw this.failUpsert;
      const saved = records.map(record => {
        const existing = this.rows.find(row => row.client_id === record.client_id);
        if (!existing) {
          if (record.expected_revision != null) throw new HttpErrorResponse({ status: 409 });
          const row: VaultRecordEnvelope = {
            collection: record.collection,
            client_id: record.client_id,
            ciphertext_b64: record.ciphertext_b64,
            schema_version: record.schema_version,
            key_version: record.key_version,
            revision: 1,
            updated_at: '2026-12-25T00:00:00Z',
          };
          this.rows.push(row);
          return row;
        }
        if (record.expected_revision !== existing.revision) throw new HttpErrorResponse({ status: 409 });
        existing.ciphertext_b64 = record.ciphertext_b64;
        existing.revision += 1;
        return { ...existing };
      });
      if (this.loseAck) throw new HttpErrorResponse({ status: 0 });
      return saved;
    };
    if (!this.holdUpsert) {
      try { return of(run()); } catch (error) { return throwError(() => error); }
    }
    return new Observable(subscriber => {
      this.upsertRelease.push(() => {
        try {
          subscriber.next(run());
          subscriber.complete();
        } catch (error) {
          subscriber.error(error);
        }
      });
    });
  }

  deleteRecords(): Observable<{ deleted: number }> {
    return of({ deleted: 0 });
  }
}

class SessionDouble {
  private readonly users = new BehaviorSubject<{ id: number } | null>({ id: 7 });
  private readonly clearedSubject = new Subject<void>();
  readonly user$ = this.users.asObservable();
  readonly cleared$ = this.clearedSubject.asObservable();
  get currentUser(): { id: number } | null { return this.users.value; }
  become(id: number | null): void {
    this.users.next(id == null ? null : { id });
    this.clearedSubject.next();
  }
}

@Injectable()
class TestStore extends GarageStoreService {
  protected override vault(): Promise<VaultRecordCapability> {
    return Promise.resolve(fake);
  }
}

let fake: FakeVault;
let session: SessionDouble;

function unlock(): void {
  localStorage.setItem('finance-dek', 'present');
}

describe('Garage store', () => {
  beforeEach(() => {
    localStorage.removeItem('finance-dek');
    localStorage.removeItem('finance-vault-present');
    fake = new FakeVault();
    session = new SessionDouble();
    TestBed.configureTestingModule({
      providers: [
        { provide: GarageStoreService, useClass: TestStore },
        { provide: SessionService, useValue: session },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('finance-dek');
  });

  it('lists garage_books once and keeps unreadable rows', async () => {
    unlock();
    const id = newGarageClientId();
    fake.rows = [
      {
        collection: 'garage_books', client_id: id, ciphertext_b64: encode(newGarageBook(id, newGarageMutationId(), {
          name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
        }, '2026-12-25T12:00:00.000Z')), schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      },
      {
        collection: 'garage_books', client_id: newGarageClientId(), ciphertext_b64: 'nope',
        schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      },
    ];
    const store = TestBed.inject(GarageStoreService);
    const result = await store.load();
    expect(fake.listed).toEqual(['garage_books']);
    expect(result).toEqual(jasmine.objectContaining({ state: 'ready', unreadable: 1 }));
    expect(store.booksSnapshot).toHaveSize(1);
    expect(fake.rows).toHaveSize(2);
  });

  it('saves one v2 book and reuses the mutation id after a lost acknowledgement', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    fake.loseAck = true;
    const draft = { ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Blue hatch' };
    const saved = await store.createVehicle(draft);
    expect(saved.book.vehicle.name).toBe('Blue hatch');
    expect(fake.upserts).toBe(1);
    expect(fake.rows[0].schema_version).toBe(2);
    expect(JSON.stringify(decode(fake.rows[0].ciphertext_b64))).toContain(saved.book.mutationId);
  });

  it('refuses a second submit while a save is in flight and keeps the same identity', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    fake.holdUpsert = true;
    const draft = { ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Blue hatch' };
    const first = store.createVehicle(draft);
    await Promise.resolve();
    await expectAsync(store.createVehicle(draft)).toBeRejected();
    fake.upsertRelease[0]();
    const saved = await first;
    expect(fake.upserts).toBe(1);
    expect(store.booksSnapshot[0].clientId).toBe(saved.clientId);
  });

  it('clears plaintext after lock and ignores a held save', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    fake.holdUpsert = true;
    const draft = { ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Secret hatch' };
    const pending = store.createVehicle(draft);
    await Promise.resolve();
    localStorage.removeItem('finance-dek');
    store.invalidate();
    fake.upsertRelease[0]?.();
    await pending.catch(() => undefined);
    expect(store.booksSnapshot).toEqual([]);
    expect(JSON.stringify(store.booksSnapshot)).not.toContain('Secret hatch');
  });

  it('asks for a refresh when a lost acknowledgement cannot be confirmed', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    fake.failUpsert = new HttpErrorResponse({ status: 0 });
    const draft = { ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Blue hatch' };
    await expectAsync(store.createVehicle(draft)).toBeRejectedWithError(GarageUncertainSaveError, 'The save result is unknown. Refresh Garage before trying again.');
    expect(store.pendingCreate).not.toBeNull();
  });

  it('refetches before retrying an unknown save and reuses the mutation id', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    fake.failUpsert = new HttpErrorResponse({ status: 0 });
    const draft = { ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Blue hatch' };
    await expectAsync(store.createVehicle(draft)).toBeRejectedWithError(GarageUncertainSaveError);
    const pending = store.pendingCreate;
    expect(pending).not.toBeNull();
    fake.failUpsert = null;
    fake.listed = [];
    const saved = await store.retryCreate(draft);
    expect(fake.listed).toEqual(['garage_books']);
    expect(saved.book.mutationId).toBe(pending!.mutationId);
    expect(saved.clientId).toBe(pending!.clientId);
    expect(fake.upserts).toBe(2);
  });

  it('refuses a thirteenth book and keeps the existing twelve', async () => {
    unlock();
    fake.rows = Array.from({ length: 12 }, () => {
      const id = newGarageClientId();
      return {
        collection: 'garage_books', client_id: id, ciphertext_b64: encode(newGarageBook(id, newGarageMutationId(), {
          name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
        }, '2026-12-25T12:00:00.000Z')), schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      };
    });
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    const draft = { ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Spare car' };
    await expectAsync(store.createVehicle(draft)).toBeRejectedWithError(GarageCapacityError, 'Garage is limited to 12 vehicle books.');
    expect(fake.upserts).toBe(0);
    expect(store.booksSnapshot).toHaveSize(12);
  });

  it('saves a reading against the expected revision and keeps unreadable rows', async () => {
    unlock();
    const id = newGarageClientId();
    const book = newGarageBook(id, newGarageMutationId(), {
      name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
    }, '2026-12-25T12:00:00.000Z');
    fake.rows = [
      {
        collection: 'garage_books', client_id: id, ciphertext_b64: encode(book),
        schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      },
      {
        collection: 'garage_books', client_id: newGarageClientId(), ciphertext_b64: 'nope',
        schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      },
    ];
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    const added = addReading(book, { measuredOn: '2026-12-25', value: '0', unit: 'mi' }, new Date('2026-12-25T20:00:00Z'));
    expect(added.ok).toBeTrue();
    if (!added.ok) return;
    const saved = await store.saveBook(id, added.book, 1);
    expect(saved.revision).toBe(2);
    expect(saved.book.readings[0].value).toBe('0');
    expect(store.unreadableCount).toBe(1);
    expect(fake.rows).toHaveSize(2);
  });

  it('rejects a second editor saving against one revision', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    const created = await store.createVehicle({ ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Blue hatch' });
    const first = addReading(created.book, { measuredOn: '2026-12-25', value: '10', unit: 'mi' }, new Date('2026-12-25T20:00:00Z'));
    expect(first.ok).toBeTrue();
    if (!first.ok) return;
    await store.saveBook(created.clientId, first.book, 1);
    const stale = addReading(created.book, { measuredOn: '2026-12-25', value: '11', unit: 'mi' }, new Date('2026-12-25T20:00:00Z'));
    expect(stale.ok).toBeTrue();
    if (!stale.ok) return;
    await expectAsync(store.saveBook(created.clientId, stale.book, 1)).toBeRejectedWithError(GarageConflictError);
    expect(store.booksSnapshot[0].book.readings[0].value).toBe('10');
    expect(store.booksSnapshot[0].revision).toBe(2);
  });

  it('refetches before retrying an unknown reading save and reuses the mutation id', async () => {
    unlock();
    const store = TestBed.inject(GarageStoreService);
    await store.load();
    const created = await store.createVehicle({ ...emptyVehicleDraft({ zone: 'UTC', currency: 'USD' }), name: 'Blue hatch' });
    const added = addReading(created.book, { measuredOn: '2026-12-24', value: '50', unit: 'mi' }, new Date('2026-12-25T20:00:00Z'));
    expect(added.ok).toBeTrue();
    if (!added.ok) return;
    fake.loseAck = true;
    const saved = await store.saveBook(created.clientId, added.book, 1);
    expect(saved.book.readings[0].value).toBe('50');
    expect(fake.upserts).toBe(2);
  });
});
