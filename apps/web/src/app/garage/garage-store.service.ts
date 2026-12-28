import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { mayPublish, openBoundedWork } from '@vivek/browser';
import { Observable } from 'rxjs';
import {
  bindLockSnapshots,
  financeVaultPresent,
  openVaultRecords,
  type VaultRecordCapability,
  type VaultRecordEnvelope,
} from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import {
  GARAGE_BOOK_MAX_BYTES,
  encodedBookBytes,
  newGarageBook,
  parseGarageBook,
  stampGarageBook,
  vehicleFromDraft,
  type GarageBookV1,
  type GarageVehicleDraft,
} from './garage-book';
import {
  GARAGE_BOOKS_COLLECTION,
  GARAGE_LOAD_DEADLINE_MS,
  GARAGE_MAX_BOOKS,
  GARAGE_SCHEMA_VERSION,
} from './garage-collections';
import { newGarageClientId, newGarageMutationId } from './garage-ids';
import { parseGarageTasks } from './garage-schedule';
import { parseGarageVisits } from './garage-visits';

export interface GarageEntry {
  clientId: string;
  revision: number;
  keyVersion: number;
  book: GarageBookV1;
}

export type GarageLoadResult =
  | { state: 'locked' }
  | { state: 'expired' }
  | { state: 'unavailable' }
  | {
      state: 'ready';
      books: GarageEntry[];
      unreadable: number;
    };

export class GarageLockedError extends Error {
  constructor() {
    super('The Finance vault is locked.');
    this.name = 'GarageLockedError';
  }
}

export class GarageCapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GarageCapacityError';
  }
}

export class GarageUncertainSaveError extends Error {
  constructor() {
    super('The save result is unknown. Refresh Garage before trying again.');
    this.name = 'GarageUncertainSaveError';
  }
}

export class GarageConflictError extends Error {
  readonly winner: GarageEntry;
  constructor(winner: GarageEntry) {
    super('This vehicle book changed in another editor. Review the saved version before reapplying.');
    this.name = 'GarageConflictError';
    this.winner = winner;
  }
}

interface Publication {
  readonly generation: number;
  readonly ownerId: number | null;
  readonly loadId?: number;
}

interface PendingCreate {
  clientId: string;
  mutationId: string;
  createdAt: string;
}

interface PendingSave {
  clientId: string;
  mutationId: string;
  expectedRevision: number;
  book: GarageBookV1;
}

function concreteOwner(id: unknown): number | null {
  return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
}

function statusOf(error: unknown): number {
  return typeof error === 'object' && error !== null && 'status' in error ? Number((error as { status: unknown }).status) : 0;
}

function isConflict(error: unknown): boolean {
  return statusOf(error) === 409;
}

function isExpired(error: unknown): boolean {
  return statusOf(error) === 401;
}

function isUncertain(error: unknown): boolean {
  const status = statusOf(error);
  return status === 0 || status === 408 || status === 502 || status === 503 || status === 504;
}

@Injectable({ providedIn: 'root' })
export class GarageStoreService {
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  private books: GarageEntry[] = [];
  private unreadableRows: VaultRecordEnvelope[] = [];
  private generation = 0;
  private loadOwner = 0;
  private nextLoadId = 0;
  private ownerSeen: number | null | undefined;
  private disposed = false;
  private stop = new AbortController();
  private pending: PendingCreate | null = null;
  private pendingSave: PendingSave | null = null;
  private saving = false;

  constructor() {
    const destroy = inject(DestroyRef);
    const releaseLock = bindLockSnapshots(() => this.invalidate());
    const ownerSub = this.session.user$.subscribe(user => this.noteOwner(user?.id));
    const clearSub = this.session.cleared$.subscribe(() => this.invalidate());
    destroy.onDestroy(() => {
      this.disposed = true;
      releaseLock();
      ownerSub.unsubscribe();
      clearSub.unsubscribe();
      this.invalidate();
    });
  }

  protected vault(): Promise<VaultRecordCapability> {
    return openVaultRecords(this.injector);
  }

  get booksSnapshot(): readonly GarageEntry[] {
    return this.books;
  }

  get unreadableCount(): number {
    return this.unreadableRows.length;
  }

  get pendingCreate(): PendingCreate | null {
    return this.pending;
  }

  get pendingBookSave(): PendingSave | null {
    return this.pendingSave;
  }

  clearDrafts(): void {
    this.pending = null;
    this.pendingSave = null;
    this.saving = false;
  }

  private clearMemory(): void {
    this.books = [];
    this.unreadableRows = [];
    this.clearDrafts();
  }

  private currentOwner(): number | null {
    return concreteOwner(this.session.currentUser?.id);
  }

  private noteOwner(id: unknown): void {
    const owner = concreteOwner(id);
    if (this.ownerSeen === undefined) {
      this.ownerSeen = owner;
      return;
    }
    if (this.ownerSeen === owner) return;
    this.ownerSeen = owner;
    this.invalidate();
  }

  invalidate(): void {
    this.generation += 1;
    this.loadOwner = 0;
    this.clearMemory();
    this.stop.abort();
    this.stop = new AbortController();
  }

  private publication(load: boolean): Publication {
    const loadId = load ? (this.nextLoadId += 1) : undefined;
    if (loadId !== undefined) this.loadOwner = loadId;
    return { generation: this.generation, ownerId: this.currentOwner(), loadId };
  }

  private eligible(ticket: Publication): boolean {
    if (this.disposed || ticket.generation !== this.generation) return false;
    if (ticket.ownerId !== this.currentOwner()) return false;
    if (!financeVaultPresent()) return false;
    if (ticket.loadId !== undefined && ticket.loadId !== this.loadOwner) return false;
    return true;
  }

  private guard(ticket: Publication, signal?: AbortSignal): void {
    if (!signal?.aborted && this.eligible(ticket)) return;
    if (!financeVaultPresent()) {
      this.clearMemory();
      throw new GarageLockedError();
    }
    throw new Error('Garage publication is no longer current.');
  }

  private observe<T>(source: Observable<T>, signal: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (settle: () => void) => {
        if (settled) return;
        settled = true;
        settle();
      };
      const sub = source.subscribe({
        next: value => finish(() => resolve(value)),
        error: error => finish(() => reject(error)),
        complete: () => finish(() => reject(new Error('Garage vault returned no row.'))),
      });
      if (settled || signal.aborted) sub.unsubscribe();
      if (signal.aborted) finish(() => reject(new DOMException('Aborted', 'AbortError')));
      else signal.addEventListener('abort', () => {
        sub.unsubscribe();
        finish(() => reject(new DOMException('Aborted', 'AbortError')));
      }, { once: true });
    });
  }

  private lost(ticket: Publication, error?: unknown): GarageLoadResult {
    if (this.loadOwner === ticket.loadId) this.loadOwner = 0;
    if (!financeVaultPresent()) {
      this.clearMemory();
      return { state: 'locked' };
    }
    if (isExpired(error)) return { state: 'expired' };
    return { state: 'unavailable' };
  }

  async load(opts?: { deadlineMs?: number; signal?: AbortSignal }): Promise<GarageLoadResult> {
    if (!financeVaultPresent()) {
      this.clearMemory();
      return { state: 'locked' };
    }
    const ticket = this.publication(true);
    const deadlineMs = opts?.deadlineMs ?? GARAGE_LOAD_DEADLINE_MS;
    const work = openBoundedWork({ parents: [opts?.signal, this.stop.signal], deadlineMs });
    try {
      if (work.callerAborted() || work.signal.aborted) return this.lost(ticket);
      const outcome = await work.run(() => this.loadAll(work.signal, ticket));
      if (outcome.status !== 'ok' || !mayPublish(work, this.eligible(ticket))) {
        return this.lost(ticket, outcome.status === 'failed' ? outcome.error : undefined);
      }
      return { state: 'ready', books: [...this.books], unreadable: this.unreadableRows.length };
    } finally {
      work.dispose();
    }
  }

  private async loadAll(signal: AbortSignal, ticket: Publication): Promise<void> {
    const vault = await this.vault();
    this.guard(ticket, signal);
    const rows = await this.observe(vault.listRecords(GARAGE_BOOKS_COLLECTION, { silent: true }), signal) as VaultRecordEnvelope[];
    this.guard(ticket, signal);
    const seen = new Set<string>();
    const books: GarageEntry[] = [];
    const unreadable: VaultRecordEnvelope[] = [];
    for (const row of rows) {
      this.guard(ticket, signal);
      if (seen.has(row.client_id) || row.schema_version !== GARAGE_SCHEMA_VERSION) {
        unreadable.push(row);
        continue;
      }
      seen.add(row.client_id);
      try {
        const value = await vault.decryptPayload<unknown>(
          row.ciphertext_b64,
          GARAGE_BOOKS_COLLECTION,
          row.client_id,
          row.schema_version,
          row.key_version,
        );
        this.guard(ticket, signal);
        const book = parseGarageBook(value, row.client_id);
        if (!book || !parseGarageTasks(book.tasks) || !parseGarageVisits(book.visits)) {
          unreadable.push(row);
          continue;
        }
        books.push({
          clientId: row.client_id,
          revision: row.revision,
          keyVersion: row.key_version,
          book,
        });
      } catch (error) {
        if (signal.aborted || !this.eligible(ticket)) throw error;
        unreadable.push(row);
      }
    }
    this.books = books;
    this.unreadableRows = unreadable;
  }

  async createVehicle(draft: GarageVehicleDraft, caller?: AbortSignal): Promise<GarageEntry> {
    if (this.saving) {
      throw new Error('A Garage save is already in progress.');
    }
    if (this.books.length + this.unreadableRows.length >= GARAGE_MAX_BOOKS) {
      throw new GarageCapacityError('Garage is limited to 12 vehicle books.');
    }
    const ticket = this.publication(false);
    const pending = this.pending ?? {
      clientId: newGarageClientId(),
      mutationId: newGarageMutationId(),
      createdAt: new Date().toISOString(),
    };
    this.pending = pending;
    this.saving = true;
    const work = openBoundedWork({ parents: [this.stop.signal, caller] });
    try {
      this.guard(ticket, work.signal);
      const book = newGarageBook(pending.clientId, pending.mutationId, vehicleFromDraft(draft), pending.createdAt);
      if (encodedBookBytes(book) > GARAGE_BOOK_MAX_BYTES) {
        throw new GarageCapacityError('This vehicle book is over the 384 KiB limit. The draft is unchanged.');
      }
      const vault = await this.vault();
      const ciphertext = await vault.encryptPayload(
        book,
        GARAGE_BOOKS_COLLECTION,
        pending.clientId,
        GARAGE_SCHEMA_VERSION,
        1,
      );
      this.guard(ticket, work.signal);
      try {
        const saved = await this.observe(
          vault.upsertRecords(
            [{
              collection: GARAGE_BOOKS_COLLECTION,
              client_id: pending.clientId,
              ciphertext_b64: ciphertext,
              schema_version: GARAGE_SCHEMA_VERSION,
              key_version: 1,
              expected_revision: null,
            }],
            { silent: true },
          ),
          work.signal,
        ) as VaultRecordEnvelope[];
        this.guard(ticket, work.signal);
        const row = saved[0];
        if (!row || row.client_id !== pending.clientId || row.schema_version !== GARAGE_SCHEMA_VERSION) {
          throw new Error('Garage save returned an unexpected row.');
        }
        const entry: GarageEntry = {
          clientId: pending.clientId,
          revision: row.revision,
          keyVersion: row.key_version,
          book,
        };
        this.books = [...this.books.filter(item => item.clientId !== entry.clientId), entry];
        this.pending = null;
        return entry;
      } catch (error) {
        if (!this.eligible(ticket)) throw error;
        if (isConflict(error) || isUncertain(error) || work.timedOut()) {
          const confirmed = await this.reconcile(pending, ticket, work.signal);
          if (confirmed) {
            this.pending = null;
            return confirmed;
          }
          if (isUncertain(error) || work.timedOut()) throw new GarageUncertainSaveError();
        }
        throw error;
      }
    } finally {
      this.saving = false;
      work.dispose();
    }
  }

  async retryCreate(draft: GarageVehicleDraft, caller?: AbortSignal): Promise<GarageEntry> {
    const ticket = this.publication(false);
    const work = openBoundedWork({ parents: [this.stop.signal, caller] });
    try {
      this.guard(ticket, work.signal);
      await this.loadAll(work.signal, ticket);
      this.guard(ticket, work.signal);
      const pending = this.pending;
      if (pending) {
        const confirmed = this.books.find(item => item.clientId === pending.clientId && item.book.mutationId === pending.mutationId);
        if (confirmed) {
          this.pending = null;
          return confirmed;
        }
      }
    } finally {
      work.dispose();
    }
    return this.createVehicle(draft, caller);
  }

  private async reconcile(
    pending: PendingCreate,
    ticket: Publication,
    signal: AbortSignal,
  ): Promise<GarageEntry | null> {
    await this.loadAll(signal, ticket);
    this.guard(ticket, signal);
    return this.books.find(item => item.clientId === pending.clientId && item.book.mutationId === pending.mutationId) ?? null;
  }

  async saveBook(clientId: string, book: GarageBookV1, expectedRevision: number, caller?: AbortSignal): Promise<GarageEntry> {
    if (this.saving) {
      throw new Error('A Garage save is already in progress.');
    }
    const current = this.books.find(item => item.clientId === clientId);
    if (!current) throw new Error('That vehicle is not in this Garage.');
    const parsed = parseGarageBook(book, clientId);
    if (!parsed || !parseGarageTasks(parsed.tasks) || !parseGarageVisits(parsed.visits)) throw new Error('This vehicle book could not be saved.');
    const ticket = this.publication(false);
    const pending = this.pendingSave?.clientId === clientId && this.pendingSave.expectedRevision === expectedRevision
      ? this.pendingSave
      : {
          clientId,
          mutationId: newGarageMutationId(),
          expectedRevision,
          book: parsed,
        };
    pending.book = parsed;
    pending.expectedRevision = expectedRevision;
    this.pendingSave = pending;
    this.saving = true;
    const work = openBoundedWork({ parents: [this.stop.signal, caller] });
    try {
      this.guard(ticket, work.signal);
      return await this.commitSave(pending, current.keyVersion, ticket, work);
    } finally {
      this.saving = false;
      work.dispose();
    }
  }

  async retrySave(caller?: AbortSignal): Promise<GarageEntry> {
    const pending = this.pendingSave;
    if (!pending) throw new Error('There is no Garage save to retry.');
    const ticket = this.publication(false);
    const work = openBoundedWork({ parents: [this.stop.signal, caller] });
    try {
      this.guard(ticket, work.signal);
      await this.loadAll(work.signal, ticket);
      this.guard(ticket, work.signal);
      const confirmed = this.books.find(item => item.clientId === pending.clientId && item.book.mutationId === pending.mutationId);
      if (confirmed) {
        this.pendingSave = null;
        return confirmed;
      }
      const current = this.books.find(item => item.clientId === pending.clientId);
      if (!current) throw new Error('That vehicle is not in this Garage.');
      if (current.revision !== pending.expectedRevision) {
        this.pendingSave = null;
        throw new GarageConflictError(current);
      }
      this.saving = true;
      return await this.commitSave(pending, current.keyVersion, ticket, work);
    } finally {
      this.saving = false;
      work.dispose();
    }
  }

  private async commitSave(
    pending: PendingSave,
    keyVersion: number,
    ticket: Publication,
    work: ReturnType<typeof openBoundedWork>,
  ): Promise<GarageEntry> {
    const stamped = stampGarageBook(pending.book, pending.mutationId, new Date().toISOString());
    const parsed = parseGarageBook(stamped, pending.clientId);
    if (!parsed || !parseGarageTasks(parsed.tasks) || !parseGarageVisits(parsed.visits)) throw new Error('This vehicle book could not be saved.');
    if (encodedBookBytes(parsed) > GARAGE_BOOK_MAX_BYTES) {
      throw new GarageCapacityError('This vehicle book is over the 384 KiB limit. The draft is unchanged.');
    }
    pending.book = parsed;
    const vault = await this.vault();
    const ciphertext = await vault.encryptPayload(
      parsed,
      GARAGE_BOOKS_COLLECTION,
      pending.clientId,
      GARAGE_SCHEMA_VERSION,
      keyVersion,
    );
    this.guard(ticket, work.signal);
    try {
      const saved = await this.observe(
        vault.upsertRecords(
          [{
            collection: GARAGE_BOOKS_COLLECTION,
            client_id: pending.clientId,
            ciphertext_b64: ciphertext,
            schema_version: GARAGE_SCHEMA_VERSION,
            key_version: keyVersion,
            expected_revision: pending.expectedRevision,
          }],
          { silent: true },
        ),
        work.signal,
      ) as VaultRecordEnvelope[];
      this.guard(ticket, work.signal);
      const row = saved[0];
      if (!row || row.client_id !== pending.clientId || row.schema_version !== GARAGE_SCHEMA_VERSION) {
        throw new Error('Garage save returned an unexpected row.');
      }
      const entry: GarageEntry = {
        clientId: pending.clientId,
        revision: row.revision,
        keyVersion: row.key_version,
        book: parsed,
      };
      this.books = [...this.books.filter(item => item.clientId !== entry.clientId), entry];
      this.pendingSave = null;
      return entry;
    } catch (error) {
      if (!this.eligible(ticket)) throw error;
      if (isConflict(error) || isUncertain(error) || work.timedOut()) {
        await this.loadAll(work.signal, ticket);
        this.guard(ticket, work.signal);
        const confirmed = this.books.find(item => item.clientId === pending.clientId && item.book.mutationId === pending.mutationId);
        if (confirmed) {
          this.pendingSave = null;
          return confirmed;
        }
        const current = this.books.find(item => item.clientId === pending.clientId);
        if (current && current.revision !== pending.expectedRevision) {
          this.pendingSave = null;
          throw new GarageConflictError(current);
        }
        if (isUncertain(error) || work.timedOut()) throw new GarageUncertainSaveError();
      }
      throw error;
    }
  }

  async deleteBook(clientId: string, expectedRevision: number, caller?: AbortSignal): Promise<void> {
    if (this.saving) {
      throw new Error('A Garage save is already in progress.');
    }
    const current = this.books.find(item => item.clientId === clientId);
    if (!current) throw new Error('That vehicle is not in this Garage.');
    if (!current.book.vehicle.archivedOn) throw new Error('Archive this vehicle before removing it.');
    if (current.revision !== expectedRevision) throw new GarageConflictError(current);
    const ticket = this.publication(false);
    this.saving = true;
    const work = openBoundedWork({ parents: [this.stop.signal, caller] });
    try {
      this.guard(ticket, work.signal);
      const vault = await this.vault();
      const result = await this.observe(
        vault.deleteRecords(
          [{ collection: GARAGE_BOOKS_COLLECTION, client_id: clientId, expected_revision: expectedRevision }],
          { silent: true },
        ),
        work.signal,
      );
      this.guard(ticket, work.signal);
      if (result.deleted !== 1) {
        await this.loadAll(work.signal, ticket);
        this.guard(ticket, work.signal);
        const remaining = this.books.find(item => item.clientId === clientId);
        if (remaining) throw new GarageConflictError(remaining);
        throw new GarageUncertainSaveError();
      }
      this.books = this.books.filter(item => item.clientId !== clientId);
    } catch (error) {
      if (!this.eligible(ticket)) throw error;
      if (isConflict(error) || isUncertain(error) || work.timedOut()) {
        await this.loadAll(work.signal, ticket);
        this.guard(ticket, work.signal);
        const remaining = this.books.find(item => item.clientId === clientId);
        if (!remaining) return;
        if (remaining.revision !== expectedRevision) throw new GarageConflictError(remaining);
        if (isUncertain(error) || work.timedOut()) throw new GarageUncertainSaveError();
      }
      throw error;
    } finally {
      this.saving = false;
      work.dispose();
    }
  }
}
