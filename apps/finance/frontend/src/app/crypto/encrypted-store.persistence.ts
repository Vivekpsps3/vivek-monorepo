import { recordIndexes } from './record-indexes';
import { firstValueFrom, Subject } from 'rxjs';
import {
  frameBindingClientId,
  frameBindingPayload,
  frameSourceBinding,
  type FrameBindingInput,
  type FrameSourceBinding,
} from './frame-binding';
import { randomClientId } from './vault-crypto';
import { VaultService, type VaultWriteOptions } from './vault.service';

/**
 * Finance-owned bags. Health collections and Garage books are different subsets
 * and stay out of these bags. `FINANCE_FOREIGN_COLLECTIONS` is the
 * language-boundary copy of Health plus Garage: Finance must not decrypt those
 * names even if a bag is added by mistake. Unknown future names are in neither
 * subset and are left sealed. scripts/check_collection_policy.py pins the copies.
 */
export const FINANCE_COLLECTIONS = [
  'transactions',
  'assets',
  'liabilities',
  'holdings',
  'job_incomes',
  'fixed_expenses',
  'subscriptions',
  'bank_accounts',
  'brokerage_accounts',
  'import_batches',
  'planning_profiles',
  'stock_lab_scenarios',
  'immich_connections',
  'note_connections',
  'frame_bindings',
] as const;

export type EncryptedCollection = (typeof FINANCE_COLLECTIONS)[number];

export type CollectionName = EncryptedCollection;

export const FINANCE_FOREIGN_COLLECTIONS: ReadonlySet<string> = new Set([
  'health_stats',
  'health_prs',
  'health_workouts',
  'town_reviews',
  'garage_books',
]);

export interface EncryptedStoreChange {
  collection: EncryptedCollection;
  source: 'local' | 'remote';
}

export class RecordRevisionConflictError extends Error {
  constructor(readonly collection: EncryptedCollection, readonly recordId: number, latestLoaded: boolean) {
    super(latestLoaded
      ? `This ${collection.replaceAll('_', ' ')} record changed in another tab. The latest saved version was refreshed; your draft is still open. Review the saved version, then retry.`
      : `This ${collection.replaceAll('_', ' ')} record changed in another tab. Your draft is still open; reload the latest saved data, review it, then retry.`);
    this.name = 'RecordRevisionConflictError';
  }
}

export interface StoredEnvelope<T> {
  id: number;
  client_id: string;
  revision: number;
  schema_version: number;
  key_version: number;
  data: T;
}

const CURRENT_RECORD_SCHEMA_VERSION = 2;

/** Internal load options. `legacyRewrite` is not part of the public vault API. */
interface StoreLoadOptions extends VaultWriteOptions {
  /** Set only on the rewrite's own upsert so it does not wait for itself. */
  legacyRewrite?: boolean;
  /** Writes surface a failed rewrite. Reads keep the loaded rows. */
  reportRewriteFailure?: boolean;
}

interface InflightWork {
  generation: number;
  promise: Promise<void>;
  toasted: boolean;
}

function emptyFinanceBags(): Record<EncryptedCollection, Map<string, StoredEnvelope<never>>> {
  const bags = {} as Record<EncryptedCollection, Map<string, StoredEnvelope<never>>>;
  for (const name of FINANCE_COLLECTIONS) bags[name] = new Map();
  return bags;
}

export class EncryptedRecordPersistence {
  private changesSubject = new Subject<EncryptedStoreChange>();
  readonly changes$ = this.changesSubject.asObservable();
  private loaded = false;
  /** One physical load per session. Callers join it; they do not start another. */
  private inflightLoad: InflightWork | null = null;
  /** Schema rewrite failed after the rows were already usable. Retried on the next load or commit. */
  private legacyRewritePending = false;
  private inflightRewrite: InflightWork | null = null;
  private reservedIds = new Set<number>();
  private recordQueues = new Map<string, Promise<unknown>>();
  private reloadQueues = new Map<CollectionName, Promise<void>>();
  private collectionVersions = new Map<CollectionName, number>();
  private bags: Record<string, Map<string, StoredEnvelope<any>>> = emptyFinanceBags();

  constructor(private vault: VaultService, private getSessionToken: () => number) {}

  clear(): void {
    this.loaded = false;
    this.inflightLoad = null;
    this.legacyRewritePending = false;
    this.inflightRewrite = null;
    this.reservedIds.clear();
    this.recordQueues.clear();
    this.reloadQueues.clear();
    this.collectionVersions.clear();
    for (const key of Object.keys(this.bags)) this.bags[key] = new Map();
  }

  get sessionToken(): number {
    return this.getSessionToken();
  }

  requireUnlocked(): void {
    if (!this.vault.isUnlocked) throw new Error('Vault locked');
  }

  assertSession(expectedGeneration: number): void {
    if (expectedGeneration !== this.getSessionToken()) throw new Error('Vault session changed');
  }

  private bumpCollectionVersion(collection: CollectionName): void {
    this.collectionVersions.set(collection, (this.collectionVersions.get(collection) ?? 0) + 1);
  }

  /** Finance plaintext only. Foreign Health, Garage and unknown future rows stay sealed. */
  private isFinanceOwned(collection: string): collection is EncryptedCollection {
    return (FINANCE_COLLECTIONS as readonly string[]).includes(collection)
      && !FINANCE_FOREIGN_COLLECTIONS.has(collection);
  }

  runRecordUpdate<T>(
    collection: CollectionName,
    id: number,
    expectedGeneration: number,
    update: () => Promise<T>
  ): Promise<T> {
    const key = `${collection}:${id}`;
    const previous = this.recordQueues.get(key) ?? Promise.resolve();
    const pending = previous.catch(() => undefined).then(async () => {
      this.assertSession(expectedGeneration);
      return await update();
    });
    this.recordQueues.set(key, pending);
    return pending.finally(() => {
      if (this.recordQueues.get(key) === pending) this.recordQueues.delete(key);
    });
  }

  async withRecordUpdates<T>(
    collection: CollectionName,
    ids: number[],
    expectedGeneration: number,
    update: () => Promise<T>
  ): Promise<T> {
    const uniqueIds = [...new Set(ids)].sort((a, b) => a - b);
    const acquire = (index: number): Promise<T> => index >= uniqueIds.length
      ? update()
      : this.runRecordUpdate(collection, uniqueIds[index], expectedGeneration, () => acquire(index + 1));
    return acquire(0);
  }

  async ensureLoaded(options?: StoreLoadOptions): Promise<void> {
    if (options?.legacyRewrite && this.loaded) return;
    const generation = this.getSessionToken();
    const rewrite = this.inflightRewrite?.generation === generation ? this.inflightRewrite : null;
    if (rewrite) {
      await this.finishRewrite(rewrite, options);
      return;
    }
    if (this.loaded && this.legacyRewritePending) {
      await this.finishRewrite(this.beginRewrite(generation), options);
      return;
    }
    if (this.loaded) return;
    if (!this.vault.isUnlocked) throw new Error('Vault locked');
    if (this.inflightLoad?.generation === generation) {
      await this.joinInflight(this.inflightLoad, options);
      return;
    }
    const promise = this.loadStore(generation).then(() => {
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      if (!this.loaded) throw new Error('Vault data could not be loaded');
    });
    const inflight = { generation, promise, toasted: false };
    this.inflightLoad = inflight;
    try {
      await this.joinInflight(inflight, options);
    } finally {
      if (this.inflightLoad === inflight) this.inflightLoad = null;
    }
  }

  /** The shared GET never toasts. One failed load produces at most one toast. */
  private async joinInflight(inflight: InflightWork, options?: StoreLoadOptions): Promise<void> {
    try {
      await inflight.promise;
    } catch (error) {
      this.surfaceLoadFailure(inflight, options, error);
      throw error;
    }
  }

  private surfaceLoadFailure(inflight: InflightWork, options: StoreLoadOptions | undefined, error: unknown): void {
    if (options?.silent) return;
    if (error instanceof Error && (error.message === 'Vault session changed' || error.message === 'Vault locked')) return;
    const status = typeof error === 'object' && error ? Number((error as { status?: number }).status) : NaN;
    if (status === 422) return;
    if (inflight.toasted) return;
    inflight.toasted = true;
    this.vault.reportFallbackFailure();
  }

  private beginRewrite(generation: number): InflightWork {
    const existing = this.inflightRewrite?.generation === generation ? this.inflightRewrite : null;
    if (existing) return existing;
    const promise = this.executeRewrite(generation);
    const inflight = { generation, promise, toasted: false };
    this.inflightRewrite = inflight;
    void promise.finally(() => {
      if (this.inflightRewrite === inflight) this.inflightRewrite = null;
    });
    return inflight;
  }

  /** Reads resolve with the loaded rows when the rewrite fails. Writes surface it once. */
  private async finishRewrite(inflight: InflightWork, options?: StoreLoadOptions): Promise<void> {
    try {
      await inflight.promise;
    } catch (error) {
      if (!options?.reportRewriteFailure) return;
      this.surfaceLoadFailure(inflight, options, error);
      throw error;
    }
  }

  private async executeRewrite(generation: number): Promise<void> {
    try {
      await this.rewriteLegacyRecords(generation);
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      this.legacyRewritePending = false;
    } catch (error) {
      if (generation === this.getSessionToken()) this.legacyRewritePending = true;
      throw error;
    }
  }

  private async loadStore(generation: number): Promise<void> {
    const rows = await firstValueFrom(this.vault.listRecords(undefined, { silent: true }));
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    for (const key of Object.keys(this.bags)) this.bags[key] = new Map();
    const decoded: Array<{ row: any; data: any }> = [];
    for (const row of rows) {
      if (!this.isFinanceOwned(row.collection)) continue;
      const data = await this.vault.decryptPayload<any>(
        row.ciphertext_b64,
        row.collection,
        row.client_id,
        row.schema_version,
        row.key_version
      );
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      const existingId = Number(data.id);
      if (existingId) this.reservedIds.add(existingId);
      decoded.push({ row, data });
    }
    for (const { row, data } of decoded) {
      const id = Number(data.id) || this.allocateId();
      this.reservedIds.add(id);
      const envelope: StoredEnvelope<any> = {
        id,
        client_id: row.client_id,
        revision: row.revision,
        schema_version: row.schema_version,
        key_version: row.key_version,
        data: { ...data, id },
      };
      this.bags[row.collection].set(row.client_id, envelope);
    }
    this.loaded = true;
    await this.beginRewrite(generation).promise;
  }

  allocateId(): number {
    const inMemoryIds = new Set(this.reservedIds);
    for (const bag of Object.values(this.bags)) {
      for (const envelope of bag.values()) inMemoryIds.add(envelope.id);
    }
    const words = new Uint32Array(2);
    for (let attempt = 0; attempt < 128; attempt += 1) {
      globalThis.crypto.getRandomValues(words);
      const id = (words[0] & 0x001fffff) * 0x1_0000_0000 + words[1];
      if (id > 0 && Number.isSafeInteger(id) && !inMemoryIds.has(id)) {
        this.reservedIds.add(id);
        return id;
      }
    }
    throw new Error('Could not allocate a unique local record ID.');
  }

  list<T>(collection: CollectionName): T[] {
    return Array.from(this.bags[collection].values()).map(v => v.data as T);
  }

  /** Re-read and authenticate persisted ciphertext rather than trusting the decrypted cache. */
  async readPersistedRows<T>(collection: CollectionName, generation = this.getSessionToken()): Promise<T[]> {
    const records = await firstValueFrom(this.vault.listRecords());
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const decoded: T[] = [];
    for (const record of records.filter(
      row => row.collection === collection && this.isFinanceOwned(row.collection),
    )) {
      const data = await this.vault.decryptPayload<T>(
        record.ciphertext_b64,
        record.collection,
        record.client_id,
        record.schema_version,
        record.key_version
      );
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      const existingId = Number((data as any).id);
      if (existingId) this.reservedIds.add(existingId);
      decoded.push(data);
    }
    return decoded.map(data => {
      const id = Number((data as any).id) || this.allocateId();
      this.reservedIds.add(id);
      return { ...data, id } as T;
    });
  }

  async upsert<T extends { id?: number }>(
    collection: CollectionName,
    payload: T,
    clientId?: string,
    expectedGeneration?: number,
    options?: StoreLoadOptions,
  ): Promise<T> {
    const requestedGeneration = expectedGeneration ?? this.getSessionToken();
    await this.ensureLoaded(options?.legacyRewrite ? options : { ...options, reportRewriteFailure: true });
    const generation = requestedGeneration;
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const preview = this.findEnvelope(collection, payload.id, clientId);
    const id = preview?.id ?? payload.id ?? this.allocateId();
    this.reservedIds.add(id);
    const cid = preview?.client_id ?? clientId ?? randomClientId(collection.slice(0, 3));
    return this.persistUpsert(collection, payload, id, cid, generation, options);
  }

  private findEnvelope(collection: CollectionName, id?: number, clientId?: string): StoredEnvelope<unknown> | undefined {
    if (clientId) return this.bags[collection].get(clientId);
    if (!id) return undefined;
    return Array.from(this.bags[collection].values()).find(envelope => envelope.id === id);
  }

  private async persistUpsert<T extends { id?: number }>(
    collection: CollectionName,
    payload: T,
    id: number,
    cid: string,
    generation: number,
    options?: StoreLoadOptions,
  ): Promise<T> {
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const existing = this.findEnvelope(collection, id, cid);
    const data = { ...payload, id };
    const schemaVersion = CURRENT_RECORD_SCHEMA_VERSION;
    const keyVersion = existing?.key_version ?? 1;
    const ciphertext = await this.vault.encryptPayload(data, collection, cid, schemaVersion, keyVersion);
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const indexes = await recordIndexes(this.vault, collection, data);
    const saved = await firstValueFrom(
      this.vault.upsertRecords([
        {
          collection,
          client_id: cid,
          ciphertext_b64: ciphertext,
          schema_version: schemaVersion,
          key_version: keyVersion,
          expected_revision: existing?.revision ?? null,
          indexes,
        },
      ], options)
    ).catch(async error => {
      // A 422 or 409 that arrives after the owner changed must not toast or reload into the next session.
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      const status = Number((error as { status?: number })?.status);
      if (status === 422 && !options?.silent) this.vault.reportFallbackFailure();
      if (status === 409) {
        let latestLoaded = false;
        if (this.loaded && generation === this.getSessionToken()) {
          try {
            await this.reloadCollections([collection], options);
            latestLoaded = true;
            this.changesSubject.next({ collection, source: 'remote' });
          } catch {
            // Keep the user's draft and report that the latest version still needs a reload.
          }
        }
        throw new RecordRevisionConflictError(collection, id, latestLoaded);
      }
      throw error;
    });
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const row = saved[0];
    this.bumpCollectionVersion(collection);
    this.bags[collection].set(cid, {
      id,
      client_id: cid,
      revision: row.revision,
      schema_version: schemaVersion,
      key_version: keyVersion,
      data,
    });
    this.changesSubject.next({ collection, source: 'local' });
    return data;
  }

  /** Persists a bounded encrypted batch while preserving per-record revisions and client IDs. */
  async savePreparedRecords<T extends { id: number }>(
    collection: CollectionName,
    records: T[],
    _replaceExisting = false,
    options?: VaultWriteOptions,
  ): Promise<T[]> {
    const generation = this.getSessionToken();
    if (collection === 'holdings' && records.length) {
      return this.withRecordUpdates(collection, records.map(record => record.id), generation,
        () => this.savePreparedRecordsUnlocked(collection, records, generation, options));
    }
    return this.savePreparedRecordsUnlocked(collection, records, generation, options);
  }

  private async savePreparedRecordsUnlocked<T extends { id: number }>(
    collection: CollectionName,
    records: T[],
    generation: number,
    options?: VaultWriteOptions,
  ): Promise<T[]> {
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const output: T[] = [];
    for (let offset = 0; offset < records.length; offset += 200) {
      const part = records.slice(offset, offset + 200);
      const prepared: Array<{
        collection: CollectionName;
        client_id: string;
        ciphertext_b64: string;
        schema_version: number;
        key_version: number;
        expected_revision: number | null;
        indexes: Array<{ index_name: string; index_value_b64: string }>;
      }> = [];
      const envelopes: Array<{ id: number; client_id: string; schema_version: number; key_version: number; data: T }> = [];
      for (const data of part) {
        this.reservedIds.add(data.id);
        const existing = Array.from(this.bags[collection].values()).find(row => row.id === data.id);
        const client_id = existing?.client_id ?? randomClientId(collection.slice(0, 3));
        const schema_version = CURRENT_RECORD_SCHEMA_VERSION;
        const key_version = existing?.key_version ?? 1;
        const ciphertext_b64 = await this.vault.encryptPayload(data, collection, client_id, schema_version, key_version);
        if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
        prepared.push({
          collection,
          client_id,
          ciphertext_b64,
          schema_version,
          key_version,
          expected_revision: existing?.revision ?? null,
          indexes: [],
        });
        envelopes.push({ id: data.id, client_id, schema_version, key_version, data });
      }
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      const saved = await firstValueFrom(this.vault.upsertRecords(prepared, options));
      if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
      this.bumpCollectionVersion(collection);
      saved.forEach((row, index) => {
        const envelope = envelopes[index];
        this.bags[collection].set(envelope.client_id, {
          ...envelope,
          revision: row.revision,
        });
        output.push(envelope.data);
      });
      this.changesSubject.next({ collection, source: 'local' });
    }
    return output;
  }

  /**
   * Holding replacement for one stage. The snapshot is read inside the holdings
   * queue, after earlier edits of those ids, and is dropped if the session or
   * the id set changed. Nothing is written in that case.
   */
  async commitHoldingReplacements<T extends { id: number }>(
    generation: number,
    extraIds: number[],
    build: (current: T[]) => T[],
    options?: VaultWriteOptions,
  ): Promise<T[]> {
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    this.requireUnlocked();
    this.assertSession(generation);
    const lockedIds = [...new Set([
      ...this.list<{ id: number }>('holdings').map(row => row.id),
      ...extraIds,
    ])].sort((a, b) => a - b);
    const locked = new Set(lockedIds);
    return this.withRecordUpdates('holdings', lockedIds, generation, async () => {
      this.assertSession(generation);
      const current = this.list<T>('holdings');
      if (current.some(row => !locked.has(row.id))) {
        throw new Error('Holdings changed while the stage was waiting; active holdings were not changed');
      }
      const records = build(current);
      this.assertSession(generation);
      if (records.some(row => !locked.has(row.id))) {
        throw new Error('Holdings changed while the stage was waiting; active holdings were not changed');
      }
      return this.savePreparedRecordsUnlocked('holdings', records, generation, options);
    });
  }

  private async rewriteLegacyRecords(generation: number): Promise<void> {
    for (const collection of Object.keys(this.bags) as CollectionName[]) {
      for (const envelope of this.bags[collection].values()) {
        // Older ciphertext needs authenticated-record AAD; plaintext tables are retired.
        if (envelope.schema_version < CURRENT_RECORD_SCHEMA_VERSION) {
          await this.upsert(collection, envelope.data, envelope.client_id, generation, { silent: true, legacyRewrite: true });
        }
      }
    }
  }

  async remove(collection: CollectionName, id: number, options?: VaultWriteOptions): Promise<void> {
    const generation = this.getSessionToken();
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    const found = Array.from(this.bags[collection].values()).find(v => v.id === id);
    if (!found) return;
    await firstValueFrom(
      this.vault.deleteRecords([
        { collection, client_id: found.client_id, expected_revision: found.revision },
      ], options)
    );
    if (generation !== this.getSessionToken()) throw new Error('Vault session changed');
    this.bumpCollectionVersion(collection);
    this.bags[collection].delete(found.client_id);
    this.changesSubject.next({ collection, source: 'local' });
  }

  /** Reloads encrypted records after another same-account tab changes them. */
  async reloadCollections(collections: EncryptedCollection[], options?: VaultWriteOptions): Promise<void> {
    // Joins the single in-flight load, then refreshes with this caller's silence.
    const generation = this.getSessionToken();
    await this.ensureLoaded(options);
    for (const collection of [...new Set(collections)]) {
      const previous = this.reloadQueues.get(collection) ?? Promise.resolve();
      const pending = previous.catch(() => undefined).then(() => this.reloadCollectionSnapshot(collection, generation, options));
      this.reloadQueues.set(collection, pending);
      try {
        await pending;
      } finally {
        if (this.reloadQueues.get(collection) === pending) this.reloadQueues.delete(collection);
      }
    }
  }

  private async reloadCollectionSnapshot(collection: CollectionName, generation: number, options?: VaultWriteOptions): Promise<void> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      this.assertSession(generation);
      const version = this.collectionVersions.get(collection) ?? 0;
      const records = await firstValueFrom(this.vault.listRecords(collection, options));
      this.assertSession(generation);
      const latest = new Map<string, StoredEnvelope<any>>();
      const decoded: Array<{ record: any; data: any }> = [];
      for (const record of records) {
        const data = await this.vault.decryptPayload<any>(
          record.ciphertext_b64,
          record.collection,
          record.client_id,
          record.schema_version,
          record.key_version
        );
        this.assertSession(generation);
        const existingId = Number(data.id);
        if (existingId) this.reservedIds.add(existingId);
        decoded.push({ record, data });
      }
      for (const { record, data } of decoded) {
        const id = Number(data.id) || this.allocateId();
        this.reservedIds.add(id);
        latest.set(record.client_id, {
          id,
          client_id: record.client_id,
          revision: record.revision,
          schema_version: record.schema_version,
          key_version: record.key_version,
          data: { ...data, id },
        });
      }
      if (version !== (this.collectionVersions.get(collection) ?? 0)) continue;
      this.bags[collection] = latest;
      return;
    }
    throw new Error(`Could not refresh ${collection.replaceAll('_', ' ')} because local changes are still being saved.`);
  }


  async deleteMany(collection: CollectionName, ids: number[], options?: VaultWriteOptions): Promise<void> {
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    const generation = this.getSessionToken();
    const records = ids
      .map(id => Array.from(this.bags[collection].values()).find(row => row.id === id))
      .filter(Boolean) as Array<StoredEnvelope<unknown>>;
    for (let offset = 0; offset < records.length; offset += 200) {
      this.assertSession(generation);
      const batch = records.slice(offset, offset + 200);
      await firstValueFrom(this.vault.deleteRecords(batch.map(row => ({
        collection, client_id: row.client_id, expected_revision: row.revision,
      })), options));
      this.assertSession(generation);
      this.bumpCollectionVersion(collection);
      for (const row of batch) this.bags[collection].delete(row.client_id);
      this.changesSubject.next({ collection, source: 'local' });
    }
  }

  private immichRecord(data: unknown): { id: number; origin: string; api_key: string } | null {
    if (!data || typeof data !== 'object') return null;
    const row = data as { id?: unknown; origin?: unknown; api_key?: unknown };
    const id = Number(row.id);
    if (!Number.isInteger(id) || id <= 0) return null;
    if (typeof row.origin !== 'string' || !row.origin.trim()) return null;
    if (typeof row.api_key !== 'string' || !row.api_key) return null;
    return { id, origin: row.origin, api_key: row.api_key };
  }

  async readImmichConnection(): Promise<{ id: number; origin: string; api_key: string } | null> {
    await this.ensureLoaded();
    const bag = this.bags['immich_connections'];
    const preferred = bag?.get('immich_connection');
    const envelope = preferred ?? (bag ? Array.from(bag.values())[0] : undefined);
    return envelope ? this.immichRecord(envelope.data) : null;
  }

  async saveImmichConnection(
    origin: string,
    apiKey: string,
    options?: VaultWriteOptions,
  ): Promise<{ id: number; origin: string; api_key: string }> {
    const payload: { id?: number; origin: string; api_key: string } = { origin, api_key: apiKey };
    const saved = await this.upsert('immich_connections', payload, 'immich_connection', undefined, options);
    const generation = this.getSessionToken();
    const stray = Array.from(this.bags['immich_connections'].values())
      .filter(row => row.client_id !== 'immich_connection');
    if (stray.length) {
      this.assertSession(generation);
      await firstValueFrom(this.vault.deleteRecords(stray.map(row => ({
        collection: 'immich_connections' as const,
        client_id: row.client_id,
        expected_revision: row.revision,
      })), options));
      this.assertSession(generation);
      for (const row of stray) this.bags['immich_connections'].delete(row.client_id);
      this.bumpCollectionVersion('immich_connections');
      this.changesSubject.next({ collection: 'immich_connections', source: 'local' });
    }
    const record = this.immichRecord(saved);
    if (!record) throw new Error('Photo connection could not be saved.');
    return record;
  }

  async deleteImmichConnection(options?: VaultWriteOptions): Promise<void> {
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    const ids = Array.from(this.bags['immich_connections'].values()).map(row => row.id);
    if (!ids.length) return;
    await this.deleteMany('immich_connections', ids, options);
  }

  private noteRecord(data: unknown): { id: number; path: string; daily: string } | null {
    if (!data || typeof data !== 'object') return null;
    const row = data as { id?: unknown; path?: unknown; daily?: unknown };
    const id = Number(row.id);
    if (!Number.isInteger(id) || id <= 0) return null;
    if (typeof row.path !== 'string' || !row.path.trim()) return null;
    const daily = typeof row.daily === 'string' ? row.daily.trim() : '';
    return { id, path: row.path, daily };
  }

  async readNoteConnection(): Promise<{ id: number; path: string; daily: string } | null> {
    await this.ensureLoaded();
    const bag = this.bags['note_connections'];
    const preferred = bag?.get('note_connection');
    const envelope = preferred ?? (bag ? Array.from(bag.values())[0] : undefined);
    return envelope ? this.noteRecord(envelope.data) : null;
  }

  async saveNoteConnection(
    path: string,
    daily = '',
    options?: VaultWriteOptions,
  ): Promise<{ id: number; path: string; daily: string }> {
    const payload: { id?: number; path: string; daily?: string } = { path };
    if (daily.trim()) payload.daily = daily.trim();
    const saved = await this.upsert('note_connections', payload, 'note_connection', undefined, options);
    const generation = this.getSessionToken();
    const stray = Array.from(this.bags['note_connections'].values())
      .filter(row => row.client_id !== 'note_connection');
    if (stray.length) {
      this.assertSession(generation);
      await firstValueFrom(this.vault.deleteRecords(stray.map(row => ({
        collection: 'note_connections' as const,
        client_id: row.client_id,
        expected_revision: row.revision,
      })), options));
      this.assertSession(generation);
      for (const row of stray) this.bags['note_connections'].delete(row.client_id);
      this.bumpCollectionVersion('note_connections');
      this.changesSubject.next({ collection: 'note_connections', source: 'local' });
    }
    const record = this.noteRecord(saved);
    if (!record) throw new Error('Note connection could not be saved.');
    return record;
  }

  async deleteNoteConnection(options?: VaultWriteOptions): Promise<void> {
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    const ids = Array.from(this.bags['note_connections'].values()).map(row => row.id);
    if (!ids.length) return;
    await this.deleteMany('note_connections', ids, options);
  }

  async readFrameBindings(): Promise<FrameSourceBinding[]> {
    await this.ensureLoaded();
    const rows: FrameSourceBinding[] = [];
    for (const envelope of this.bags['frame_bindings'].values()) {
      const binding = frameSourceBinding(envelope.data, envelope.revision);
      if (binding) rows.push(binding);
    }
    return rows.sort((left, right) => left.frameId.localeCompare(right.frameId));
  }

  async saveFrameBinding(input: FrameBindingInput, options?: VaultWriteOptions): Promise<FrameSourceBinding> {
    const payload = frameBindingPayload(input);
    const clientId = payload ? frameBindingClientId(payload.frame_id) : null;
    if (!payload || !clientId) throw new Error('Frame binding was not saved.');
    const saved = await this.upsert('frame_bindings', payload, clientId, undefined, options);
    const generation = this.getSessionToken();
    const stray = Array.from(this.bags['frame_bindings'].values()).filter(row => {
      if (row.client_id === clientId) return false;
      return frameSourceBinding(row.data, row.revision)?.frameId === payload.frame_id;
    });
    if (stray.length) {
      this.assertSession(generation);
      await firstValueFrom(this.vault.deleteRecords(stray.map(row => ({
        collection: 'frame_bindings' as const,
        client_id: row.client_id,
        expected_revision: row.revision,
      })), options));
      this.assertSession(generation);
      for (const row of stray) this.bags['frame_bindings'].delete(row.client_id);
      this.bumpCollectionVersion('frame_bindings');
      this.changesSubject.next({ collection: 'frame_bindings', source: 'local' });
    }
    const envelope = this.bags['frame_bindings'].get(clientId);
    const binding = envelope ? frameSourceBinding(saved, envelope.revision) : null;
    if (!binding) throw new Error('Frame binding could not be saved.');
    return binding;
  }

  async deleteFrameBinding(frameId: string, options?: VaultWriteOptions): Promise<void> {
    const clientId = frameBindingClientId(frameId.trim());
    if (!clientId) return;
    await this.ensureLoaded({ ...options, reportRewriteFailure: true });
    const row = this.bags['frame_bindings'].get(clientId);
    if (!row) return;
    await this.deleteMany('frame_bindings', [row.id], options);
  }
}
