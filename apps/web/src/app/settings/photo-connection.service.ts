import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, firstValueFrom, timeout } from 'rxjs';
import { silentErrorToast } from '@vivek/ui';
import { bindLockSnapshots, openImmichCredential } from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';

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
  private generation = 0;
  private seenOwner: number | null = null;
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
    if (!owner) return null;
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
    this.invalidate();
    const generation = this.generation;
    if (!owner) return { removed: false };
    return this.enqueue(async () => {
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
        message: `Immich ${version} is not supported. Only 3.3.x can connect.`,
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
