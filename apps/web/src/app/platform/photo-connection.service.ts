import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, firstValueFrom, timeout } from 'rxjs';
import { encodeBase64 } from '@vivek/browser';
import { silentErrorToast } from '@vivek/ui';
import { bindLockSnapshots, openImmichCredential } from '../../../../finance/frontend/src/public-api';
import { SessionService } from './session.service';

export interface ImmichCapability {
  ownerId: number;
  origin: string;
  version: string;
  immichUserId: string;
}

export interface CachedPhoto {
  id: string;
}

export interface ProbeOutcome {
  published: boolean;
  keepDraft: boolean;
  state: 'connected' | 'unsupported_version' | 'rejected' | 'unreachable' | 'invalid';
  origin: string;
  version: string | null;
  message: string;
}

interface ProbeResponse {
  state?: string;
  origin?: string;
  version?: string | null;
  immich_user_id?: string | null;
  photos?: unknown;
}

export interface DayAsset {
  id: string;
  captureDate?: string;
  fileCreatedAt: string;
  localOffsetHours: number;
  captureClock: string;
}

export interface DayExclusions {
  locked: number;
  trash: number;
  hidden: number;
  archive: number;
  partner: number;
}

export type DayState =
  | 'ready'
  | 'disconnected'
  | 'rejected'
  | 'unreachable'
  | 'unsupported_version'
  | 'invalid'
  | 'unreadable';

export interface DayRead {
  published: boolean;
  keepDate: boolean;
  state: DayState;
  date: string;
  assets: DayAsset[];
  nextCursor: string | null;
  total: number;
  empty: boolean;
  missingCaptureDate: number;
  excluded: DayExclusions;
  message: string;
}

export type ThumbResult =
  | { state: 'ready'; src: string }
  | { state: 'failed' }
  | { state: 'rejected' }
  | { state: 'disconnected' };

export interface PhotoMonths {
  state: DayState;
  months: string[];
}

interface DayResponse extends ProbeResponse {
  state?: string;
  version?: string | null;
  assets?: unknown;
  next_cursor?: unknown;
  total?: unknown;
  missing_capture_date?: unknown;
  excluded?: unknown;
}

const DAY_URL = '/api/photos/immich/day';
const THUMB_URL = '/api/photos/immich/thumbnail';
const MONTH_URL = '/api/photos/immich/month';
const MONTHS_URL = '/api/photos/immich/months';
const DAY_BAD_TEXT = 'Enter a day as YYYY-MM-DD.';
const PAGE_BAD_TEXT = 'Show this day again.';
const DAY_FIELDS_TEXT = 'Enter a photo server address, API key, and day.';
const ASSET_TOKEN = /^[A-Za-z0-9-]{1,64}$/;
const CLOCK = /^\d{2}:\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const THUMB_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export function emptyExclusions(): DayExclusions {
  return { locked: 0, trash: 0, hidden: 0, archive: 0, partner: 0 };
}

export const photoLockBinding = {
  bind(drop: () => void): () => void {
    return bindLockSnapshots(drop);
  },
};

@Injectable({ providedIn: 'root' })
export class PhotoConnectionService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly invalidated = new Subject<void>();
  readonly invalidated$ = this.invalidated.asObservable();
  private readonly changed = new Subject<void>();
  readonly changed$ = this.changed.asObservable();
  private generation = 0;
  private seenOwner: number | null = null;
  private disconnecting = false;
  private tail: Promise<void> = Promise.resolve();
  private cached: ImmichCapability | null = null;
  private cachedPhotos: CachedPhoto[] = [];
  private readonly releaseLock: () => void;

  constructor() {
    this.releaseLock = photoLockBinding.bind(() => this.invalidate());
    this.destroy.onDestroy(this.releaseLock);
    this.session.user$.pipe(takeUntilDestroyed()).subscribe(user => {
      const id = user?.id ?? null;
      if (this.seenOwner !== null && id !== this.seenOwner) this.invalidate();
      this.seenOwner = id;
    });
    this.session.cleared$.pipe(takeUntilDestroyed()).subscribe(() => this.invalidate());
  }

  capability(): ImmichCapability | null {
    const owner = this.session.currentUser?.id;
    if (!owner || !this.cached || this.cached.ownerId !== owner) return null;
    return this.cached;
  }

  photos(): readonly CachedPhoto[] {
    return this.capability() ? this.cachedPhotos : [];
  }

  rememberPhotos(ids: readonly string[]): void {
    if (!this.capability()) return;
    this.cachedPhotos = ids.map(id => ({ id }));
  }

  async savedOrigin(): Promise<string | null> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner) return null;
    const origin = await (await this.credentials()).savedOrigin();
    if (!this.current(generation, owner)) return null;
    return origin;
  }

  async readSavedKey(): Promise<{ origin: string; apiKey: string } | null> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner || this.disconnecting) return null;
    const row = await (await this.credentials()).read();
    if (!this.current(generation, owner) || !row) return null;
    return { origin: row.origin, apiKey: row.apiKey };
  }

  async probe(origin: string, apiKey: string): Promise<ProbeOutcome> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    let key = apiKey;
    if (!owner) return this.hidden(origin);
    try {
      const response = await firstValueFrom(this.http.post<ProbeResponse>(
        '/api/photos/immich/probe',
        { origin, api_key: key },
        { context: silentErrorToast() },
      ).pipe(timeout(15000)));
      const savedKey = key;
      key = '';
      return await this.enqueue(() => this.publish(generation, owner, origin, savedKey, response));
    } catch (error) {
      key = '';
      if (!this.current(generation, owner)) return this.hidden(origin);
      return {
        published: true,
        keepDraft: true,
        state: 'invalid',
        origin,
        version: null,
        message: httpMessage(error),
      };
    } finally {
      key = '';
    }
  }

  async disconnect(): Promise<{ removed: boolean }> {
    const owner = this.session.currentUser?.id;
    if (!owner || this.disconnecting) return { removed: false };
    this.disconnecting = true;
    this.invalidate();
    const generation = this.generation;
    try {
      return await this.enqueue(async () => {
        if (!this.current(generation, owner)) return { removed: false };
        try {
          const cred = await this.credentials();
          if (!this.current(generation, owner)) return { removed: false };
          await cred.remove();
          return { removed: this.current(generation, owner) };
        } catch {
          return { removed: false };
        }
      });
    } finally {
      this.disconnecting = false;
    }
  }

  readDay(date: string, cursor: string | null): Promise<DayRead> {
    return this.readPeriod(DAY_URL, date, cursor);
  }

  readMonth(month: string, cursor: string | null): Promise<DayRead> {
    return this.readPeriod(MONTH_URL, month, cursor);
  }

  async readMonths(): Promise<PhotoMonths> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const empty = (state: DayState): PhotoMonths => ({ state, months: [] });
    if (!owner) return empty('disconnected');
    try {
      const saved = await this.readSavedKey();
      if (!this.current(generation, owner) || !saved) return empty('disconnected');
      const response = await firstValueFrom(this.http.post<ProbeResponse & { months?: unknown }>(
        MONTHS_URL, { origin: saved.origin, api_key: saved.apiKey }, { context: silentErrorToast() },
      ).pipe(timeout(15000)));
      if (!this.current(generation, owner)) return empty('disconnected');
      if (response.state !== 'ready') return empty(knownDayState(response.state));
      const months: unknown = response.months;
      if (!Array.isArray(months) || months.some(month => typeof month !== 'string' || !MONTH.test(month))) {
        return empty('unreadable');
      }
      this.restoreCapability(owner, saved.origin, response);
      return { state: 'ready', months };
    } catch {
      return empty(this.current(generation, owner) ? 'unreachable' : 'disconnected');
    }
  }

  private async readPeriod(path: string, date: string, cursor: string | null): Promise<DayRead> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner) return this.plainDay(date, 'disconnected', 'Photos are not connected.');
    try {
      const saved = await this.readSavedKey();
      if (!this.current(generation, owner)) return this.hiddenDay(date);
      if (!saved) return this.plainDay(date, 'disconnected', 'Photos are not connected.');
      const response = await firstValueFrom(this.http.post<DayResponse>(
        path,
        { origin: saved.origin, api_key: saved.apiKey, date, ...(cursor ? { cursor } : {}) },
        { context: silentErrorToast() },
      ).pipe(timeout(20000)));
      if (!this.current(generation, owner)) return this.hiddenDay(date);
      const page = this.pageFrom(date, response);
      if (page.state === 'ready') this.restoreCapability(owner, saved.origin, response);
      return page;
    } catch (error) {
      if (!this.current(generation, owner)) return this.hiddenDay(date);
      return this.failedDay(date, error);
    }
  }

  private restoreCapability(ownerId: number, origin: string, response: ProbeResponse): void {
    const version = response.version;
    const immichUserId = response.immich_user_id;
    if (version && immichUserId && ASSET_TOKEN.test(immichUserId)) {
      this.cached = { ownerId, origin, version, immichUserId };
    }
  }

  async thumbnail(assetId: string): Promise<ThumbResult> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner || !this.capability() || !ASSET_TOKEN.test(assetId)) return { state: 'disconnected' };
    const saved = await this.readSavedKey();
    if (!this.current(generation, owner) || !saved) return { state: 'disconnected' };
    let key = saved.apiKey;
    try {
      const response = await firstValueFrom(this.http.post(
        THUMB_URL,
        { origin: saved.origin, api_key: key, asset_id: assetId },
        { context: silentErrorToast(), responseType: 'arraybuffer', observe: 'response' },
      ).pipe(timeout(15000)));
      key = '';
      if (!this.current(generation, owner)) return { state: 'disconnected' };
      const type = response.headers.get('content-type') ?? '';
      if (response.body?.byteLength && THUMB_TYPES.has(type)) {
        return { state: 'ready', src: `data:${type};base64,${encodeBase64(response.body)}` };
      }
      return this.thumbBodyState(response.body);
    } catch (error) {
      key = '';
      if (!this.current(generation, owner)) return { state: 'disconnected' };
      if (error instanceof HttpErrorResponse && error.error instanceof ArrayBuffer) {
        return this.thumbBodyState(error.error);
      }
      return { state: 'failed' };
    } finally {
      key = '';
    }
  }

  private hiddenDay(date: string): DayRead {
    return this.plainDay(date, 'invalid', 'Not connected.', false, false);
  }

  private plainDay(date: string, state: DayState, message: string, published = true, keepDate = true): DayRead {
    return {
      published,
      keepDate,
      state,
      date,
      assets: [],
      nextCursor: null,
      total: 0,
      empty: false,
      missingCaptureDate: 0,
      excluded: emptyExclusions(),
      message,
    };
  }

  private failedDay(date: string, error: unknown): DayRead {
    if (error instanceof HttpErrorResponse && error.status === 422) {
      const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
      if (detail === DAY_BAD_TEXT || detail === PAGE_BAD_TEXT || detail === DAY_FIELDS_TEXT) {
        const message = detail === PAGE_BAD_TEXT
          ? 'Show this day again. Photos already shown stay here.'
          : detail;
        return this.plainDay(date, 'invalid', message);
      }
      return this.plainDay(date, 'invalid', 'Could not read this day. The selected day is still here.');
    }
    return this.plainDay(date, 'unreachable', dayMessage('unreachable', null));
  }

  private pageFrom(date: string, response: DayResponse): DayRead {
    const version = typeof response.version === 'string' ? response.version : null;
    if (response.state !== 'ready') {
      const state = knownDayState(response.state);
      return this.plainDay(date, state, dayMessage(state, version));
    }
    const assets = parseAssets(response.assets);
    const excluded = parseExcluded(response.excluded);
    const total = response.total;
    const missing = response.missing_capture_date;
    const next = response.next_cursor;
    if (
      !assets
      || !excluded
      || typeof total !== 'number'
      || !Number.isInteger(total)
      || total < 0
      || typeof missing !== 'number'
      || !Number.isInteger(missing)
      || missing < 0
      || (next !== null && typeof next !== 'string')
    ) {
      return this.plainDay(date, 'unreadable', dayMessage('unreadable', version));
    }
    return {
      published: true,
      keepDate: true,
      state: 'ready',
      date,
      assets,
      nextCursor: typeof next === 'string' && next ? next : null,
      total,
      empty: assets.length === 0 && total === 0,
      missingCaptureDate: missing,
      excluded,
      message: '',
    };
  }

  private thumbBodyState(body: ArrayBuffer | null): ThumbResult {
    if (!body) return { state: 'failed' };
    try {
      const parsed = JSON.parse(new TextDecoder().decode(body)) as { state?: string };
      if (parsed.state === 'rejected') return { state: 'rejected' };
    } catch {
      return { state: 'failed' };
    }
    return { state: 'failed' };
  }

  private credentials() {
    return openImmichCredential(this.injector);
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const run = this.tail.then(work, work);
    this.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  private current(generation: number, owner: number | undefined): boolean {
    return generation === this.generation && !!owner && this.session.currentUser?.id === owner;
  }

  private invalidate(): void {
    this.generation += 1;
    this.cached = null;
    this.cachedPhotos = [];
    this.invalidated.next();
    this.changed.next();
  }

  private hidden(origin: string): ProbeOutcome {
    return { published: false, keepDraft: false, state: 'invalid', origin, version: null, message: 'Not connected.' };
  }

  private async publish(
    generation: number,
    owner: number,
    origin: string,
    key: string,
    response: ProbeResponse,
  ): Promise<ProbeOutcome> {
    if (!this.current(generation, owner)) return this.hidden(origin);
    const version = typeof response.version === 'string' ? response.version : null;
    const userId = typeof response.immich_user_id === 'string' ? response.immich_user_id : '';
    if (
      response.state === 'connected'
      && version !== null
      && /^[0-9]+\.[0-9]+\.[0-9]+$/.test(version)
      && /^[A-Za-z0-9-]{1,64}$/.test(userId)
    ) {
      try {
        const cred = await this.credentials();
        if (!this.current(generation, owner)) return this.hidden(origin);
        await cred.save(origin, key);
      } catch {
        return {
          published: true,
          keepDraft: true,
          state: 'invalid',
          origin,
          version: null,
          message: 'Could not save the photo connection. The saved draft is still here.',
        };
      }
      if (!this.current(generation, owner)) return this.hidden(origin);
      this.cached = { ownerId: owner, origin, version, immichUserId: userId };
      this.cachedPhotos = [];
      this.changed.next();
      return {
        published: true,
        keepDraft: false,
        state: 'connected',
        origin,
        version,
        message: `Connected to ${origin}. Immich ${version}.`,
      };
    }
    if (!this.current(generation, owner)) return this.hidden(origin);
    if (response.state === 'unsupported_version' && version) {
      return {
        published: true,
        keepDraft: true,
        state: 'unsupported_version',
        origin,
        version,
        message: `Immich ${version} is not supported. Use Immich 3.3.x or 3.4.x.`,
      };
    }
    if (response.state === 'rejected') {
      return {
        published: true,
        keepDraft: true,
        state: 'rejected',
        origin,
        version: null,
        message: 'The photo server rejected the key.',
      };
    }
    if (response.state === 'unreachable') {
      return {
        published: true,
        keepDraft: true,
        state: 'unreachable',
        origin,
        version: null,
        message: 'The photo server did not respond. The saved draft is still here.',
      };
    }
    return {
      published: true,
      keepDraft: true,
      state: 'invalid',
      origin,
      version: null,
      message: 'Could not test the photo server. The saved draft is still here.',
    };
  }
}

function httpMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 422) {
    const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
    if (detail === 'Check the photo server address and try again.') return detail;
    if (detail === 'Enter a photo server address and API key.') return detail;
    if (detail === 'Immich origin is not allowed.') return 'That photo server address is not allowed.';
    return 'Could not test the photo server. The saved draft is still here.';
  }
  return 'The photo server did not respond. The saved draft is still here.';
}

function knownDayState(state: string | undefined): DayState {
  if (
    state === 'rejected'
    || state === 'unreachable'
    || state === 'unsupported_version'
    || state === 'unreadable'
    || state === 'disconnected'
    || state === 'invalid'
  ) return state;
  return 'unreadable';
}

function dayMessage(state: string, version: string | null): string {
  if (state === 'rejected') return 'The photo server rejected the key. This is not an empty day.';
  if (state === 'unreachable') return 'The photo server did not respond. This is not an empty day.';
  if (state === 'unsupported_version') {
    return version
      ? `Immich ${version} is not supported. This is not an empty day.`
      : 'This Immich version is not supported. This is not an empty day.';
  }
  if (state === 'unreadable') return 'The photo server response could not be read. This is not an empty day.';
  return 'Could not read this day. The selected day is still here.';
}

function parseAssets(value: unknown): DayAsset[] | null {
  if (!Array.isArray(value)) return null;
  const assets: DayAsset[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const row = item as Record<string, unknown>;
    const offset = row['local_offset_hours'];
    if (typeof row['id'] !== 'string' || !ASSET_TOKEN.test(row['id'])) return null;
    if (typeof row['file_created_at'] !== 'string' || typeof row['capture_clock'] !== 'string') return null;
    if (!CLOCK.test(row['capture_clock']) || typeof offset !== 'number') return null;
    assets.push({
      id: row['id'],
      ...(typeof row['capture_date'] === 'string' && DATE.test(row['capture_date'])
        ? { captureDate: row['capture_date'] } : {}),
      fileCreatedAt: row['file_created_at'],
      localOffsetHours: offset,
      captureClock: row['capture_clock'],
    });
  }
  return assets;
}

function parseExcluded(value: unknown): DayExclusions | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const excluded = emptyExclusions();
  for (const key of Object.keys(excluded) as (keyof DayExclusions)[]) {
    const count = row[key];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return null;
    excluded[key] = count;
  }
  return excluded;
}
