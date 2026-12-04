import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, firstValueFrom, timeout } from 'rxjs';
import { silentErrorToast } from '@vivek/ui';
import { bindLockSnapshots, openNoteCredential } from '../../../../finance/frontend/src/public-api';
import { SessionService } from './session.service';

export interface NoteIdentity {
  id: string;
  title: string;
  excerpt: string;
}

export interface NoteCapability {
  ownerId: number;
  path: string;
}

export interface ProbeOutcome {
  published: boolean;
  keepDraft: boolean;
  state: 'connected' | 'missing' | 'unreadable' | 'invalid';
  path: string;
  message: string;
}

export type NoteState = 'ready' | 'missing' | 'unreadable' | 'invalid' | 'disconnected';

export interface NoteRead {
  published: boolean;
  keepDraft: boolean;
  state: NoteState;
  notes: NoteIdentity[];
  excluded: boolean;
  truncated: boolean;
  message: string;
}

interface ProbeResponse {
  state?: string;
}

interface ReadResponse {
  state?: string;
  notes?: unknown;
  excluded?: unknown;
  truncated?: unknown;
}

const PROBE_URL = '/api/notes/vault/probe';
const READ_URL = '/api/notes/vault/read';
const ENTER = 'Enter a vault directory.';
const BAD_PATH = 'That vault directory is not valid.';

export const noteLockBinding = {
  bind(drop: () => void): () => void {
    return bindLockSnapshots(drop);
  },
};

export function connectedMessage(count: number, excluded: boolean, truncated: boolean): string {
  const base = count === 0
    ? 'Connected. No notes in this vault. A filename is not a confirmed date.'
    : `Connected. ${count} ${count === 1 ? 'note' : 'notes'}. A filename is not a confirmed date.`;
  const parts = [base];
  if (excluded) parts.push('Excluded folders stay out.');
  if (truncated) parts.push('Not every note was loaded.');
  return parts.join(' ');
}

export function parseNote(value: unknown): NoteIdentity | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const id = safeId(row['id']);
  const title = safeText(row['title'], 120);
  const excerpt = safeText(row['excerpt'], 280);
  if (!id || !title || excerpt === null) return null;
  return { id, title, excerpt };
}

@Injectable({ providedIn: 'root' })
export class NoteConnectionService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly invalidated = new Subject<void>();
  readonly invalidated$ = this.invalidated.asObservable();
  private generation = 0;
  private seenOwner: number | null = null;
  private tail: Promise<void> = Promise.resolve();
  private cached: NoteCapability | null = null;
  private cachedNotes: NoteIdentity[] = [];
  private cachedExcluded = false;
  private cachedTruncated = false;
  private loaded = false;
  private readonly releaseLock: () => void;

  constructor() {
    this.releaseLock = noteLockBinding.bind(() => this.invalidate());
    this.destroy.onDestroy(this.releaseLock);
    this.session.user$.pipe(takeUntilDestroyed()).subscribe(user => {
      const id = user?.id ?? null;
      if (this.seenOwner !== null && id !== this.seenOwner) this.invalidate();
      this.seenOwner = id;
    });
    this.session.cleared$.pipe(takeUntilDestroyed()).subscribe(() => this.invalidate());
  }

  capability(): NoteCapability | null {
    const owner = this.session.currentUser?.id;
    if (!owner || !this.cached || this.cached.ownerId !== owner) return null;
    return this.cached;
  }

  notes(): readonly NoteIdentity[] {
    return this.capability() && this.loaded ? this.cachedNotes : [];
  }

  excluded(): boolean {
    return !!this.capability() && this.loaded && this.cachedExcluded;
  }

  summary(): string {
    if (!this.capability()) return 'Not connected.';
    if (!this.loaded) return 'Directory saved. Notes are not loaded.';
    return connectedMessage(this.cachedNotes.length, this.cachedExcluded, this.cachedTruncated);
  }

  async savedPath(): Promise<string | null> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner) return null;
    const path = await (await this.credentials()).savedPath();
    if (!this.current(generation, owner)) return null;
    return path;
  }

  async probe(path: string): Promise<ProbeOutcome> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const directory = path.trim();
    if (!owner) return this.hidden(directory);
    try {
      const response = await firstValueFrom(this.http.post<ProbeResponse>(
        PROBE_URL,
        { path: directory },
        { context: silentErrorToast() },
      ).pipe(timeout(15000)));
      return await this.enqueue(() => this.publishProbe(generation, owner, directory, response));
    } catch (error) {
      if (!this.current(generation, owner)) return this.hidden(directory);
      return {
        published: true,
        keepDraft: true,
        state: 'invalid',
        path: directory,
        message: httpMessage(error),
      };
    }
  }

  async read(): Promise<NoteRead> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner || !this.capability()) return this.plain('disconnected', 'Notes are not connected.', false);
    const saved = await this.savedPath();
    if (!this.current(generation, owner)) return this.hiddenRead();
    if (!saved) return this.plain('disconnected', 'Notes are not connected.');
    let directory = saved;
    try {
      const response = await firstValueFrom(this.http.post<ReadResponse>(
        READ_URL,
        { path: directory },
        { context: silentErrorToast() },
      ).pipe(timeout(20000)));
      directory = '';
      return await this.enqueue(() => this.publishRead(generation, owner, response));
    } catch (error) {
      directory = '';
      if (!this.current(generation, owner)) return this.hiddenRead();
      return this.plain('invalid', httpMessage(error));
    } finally {
      directory = '';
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
    return openNoteCredential(this.injector);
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
    this.cachedNotes = [];
    this.cachedExcluded = false;
    this.cachedTruncated = false;
    this.loaded = false;
    this.invalidated.next();
  }

  private hidden(path: string): ProbeOutcome {
    return { published: false, keepDraft: false, state: 'invalid', path, message: 'Not connected.' };
  }

  private hiddenRead(): NoteRead {
    return this.plain('invalid', 'Not connected.', false, false);
  }

  private plain(state: NoteState, message: string, published = true, keepDraft = true): NoteRead {
    return { published, keepDraft, state, notes: [], excluded: false, truncated: false, message };
  }

  private async publishProbe(
    generation: number,
    owner: number,
    path: string,
    response: ProbeResponse,
  ): Promise<ProbeOutcome> {
    if (!this.current(generation, owner)) return this.hidden(path);
    if (response.state === 'connected') {
      try {
        const cred = await this.credentials();
        if (!this.current(generation, owner)) return this.hidden(path);
        await cred.save(path);
      } catch {
        return {
          published: true,
          keepDraft: true,
          state: 'invalid',
          path,
          message: 'Could not save the vault directory. The saved draft is still here.',
        };
      }
      if (!this.current(generation, owner)) return this.hidden(path);
      this.cached = { ownerId: owner, path };
      this.loaded = false;
      this.cachedNotes = [];
      return {
        published: true,
        keepDraft: false,
        state: 'connected',
        path,
        message: 'Directory saved. Notes are not loaded.',
      };
    }
    if (!this.current(generation, owner)) return this.hidden(path);
    return {
      published: true,
      keepDraft: true,
      state: knownProbe(response.state),
      path,
      message: probeMessage(response.state),
    };
  }

  private async publishRead(generation: number, owner: number, response: ReadResponse): Promise<NoteRead> {
    if (!this.current(generation, owner)) return this.hiddenRead();
    if (response.state !== 'ready' || !Array.isArray(response.notes)) {
      return this.plain(knownRead(response.state), readMessage(response.state));
    }
    if (typeof response.excluded !== 'boolean' || typeof response.truncated !== 'boolean') {
      return this.plain('invalid', readMessage('invalid'));
    }
    const parsed: NoteIdentity[] = [];
    for (const item of response.notes) {
      const note = parseNote(item);
      if (note) parsed.push(note);
    }
    if (!this.current(generation, owner)) return this.hiddenRead();
    this.cachedNotes = parsed;
    this.cachedExcluded = response.excluded;
    this.cachedTruncated = response.truncated;
    this.loaded = true;
    return {
      published: true,
      keepDraft: false,
      state: 'ready',
      notes: parsed,
      excluded: response.excluded,
      truncated: response.truncated,
      message: connectedMessage(parsed.length, response.excluded, response.truncated),
    };
  }
}

function safeId(value: unknown): string | null {
  if (typeof value !== 'string' || !value.endsWith('.md') || value.length > 240) return null;
  if (value.includes('\\') || value.includes('..') || value.startsWith('/') || value.includes('<')) return null;
  const parts = value.split('/');
  if (parts.some(part => !part || part.startsWith('.') || part === 'Excluded')) return null;
  return value;
}

function hasControl(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) <= 31) return true;
  }
  return false;
}

function safeText(value: unknown, max: number): string | null {
  if (typeof value !== 'string' || value.length > max) return null;
  if (/[<>]/.test(value) || /javascript:/i.test(value) || hasControl(value)) return null;
  return value;
}

function httpMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 422) {
    const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
    if (detail === ENTER) return detail;
    if (detail === BAD_PATH) return 'Could not use that vault directory. The saved draft is still here.';
    return 'Could not use that vault directory. The saved draft is still here.';
  }
  return 'The vault directory did not respond. The saved draft is still here.';
}

function knownProbe(state: string | undefined): ProbeOutcome['state'] {
  if (state === 'missing' || state === 'unreadable' || state === 'invalid') return state;
  return 'invalid';
}

function knownRead(state: string | undefined): NoteState {
  if (state === 'missing' || state === 'unreadable' || state === 'invalid') return state;
  return 'invalid';
}

function probeMessage(state: string | undefined): string {
  if (state === 'missing') return 'That vault directory was not found. This is not an empty vault.';
  if (state === 'unreadable') return 'The vault directory could not be read. This is not an empty vault.';
  return 'Could not use that vault directory. The saved draft is still here.';
}

function readMessage(state: string | undefined): string {
  if (state === 'missing') return 'That vault directory was not found. This is not an empty vault.';
  if (state === 'unreadable') return 'The vault directory could not be read. This is not an empty vault.';
  return 'Could not read notes. The saved draft is still here.';
}
