import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, firstValueFrom, timeout } from 'rxjs';
import { silentErrorToast } from '@vivek/ui';
import { bindLockSnapshots, openNoteCredential } from '../../../../finance/frontend/src/public-api';
import { SessionService } from './session.service';

export interface NoteDate {
  day: string;
  source: 'daily-filename' | 'frontmatter';
}

export interface NoteIdentity {
  id: string;
  identity: string;
  title: string;
  excerpt: string;
  dates: NoteDate[];
}

export interface NoteCapability {
  ownerId: number;
  path: string;
  daily: string;
}

export interface ProbeOutcome {
  published: boolean;
  keepDraft: boolean;
  state: 'connected' | 'missing' | 'unreadable' | 'invalid';
  path: string;
  message: string;
}

export type NoteState =
  | 'ready'
  | 'missing'
  | 'missing-note'
  | 'unreadable'
  | 'invalid'
  | 'disconnected';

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

interface DayResponse {
  state?: string;
  notes?: unknown;
  created?: unknown;
  truncated?: unknown;
}

const PROBE_URL = '/api/notes/vault/probe';
const READ_URL = '/api/notes/vault/read';
const DAY_URL = '/api/notes/vault/day';
const ENTER = 'Enter a vault directory.';
const BAD_PATH = 'That vault directory is not valid.';
const BAD_DAILY = 'That daily folder is not valid.';
const BAD_DAY = 'Use a real date, like 2024-03-10.';
const ENTER_DAY = 'Enter a date.';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const noteLockBinding = {
  bind(drop: () => void): () => void {
    return bindLockSnapshots(drop);
  },
};

export function dateRule(dailyConfigured: boolean): string {
  return dailyConfigured
    ? 'Daily notes are YYYY-MM-DD.md files in the confirmed folder. A filename outside that folder is not a date.'
    : 'No daily folder is confirmed. A filename is not a date.';
}

export function connectedMessage(
  count: number,
  excluded: boolean,
  truncated: boolean,
  dailyConfigured = false,
): string {
  const base = count === 0
    ? 'Connected. No notes in this vault.'
    : `Connected. ${count} ${count === 1 ? 'note' : 'notes'}.`;
  const parts = [base, dateRule(dailyConfigured)];
  if (excluded) parts.push('Excluded folders stay out.');
  if (truncated) parts.push('Not every note was loaded.');
  return parts.join(' ');
}

export function missingDateMessage(day: string): string {
  return `No note uses ${day}. Nothing was created.`;
}

export function acceptableDaily(value: string): string | null {
  const raw = value.trim();
  if (!raw) return '';
  if (raw.length > 240 || raw.includes('\\') || /[<>]/.test(raw) || hasControl(raw)) return null;
  if (raw === '.') return '.';
  if (raw.startsWith('/') || raw.startsWith('.')) return null;
  const parts = raw.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.') || part === 'Excluded')) {
    return null;
  }
  return parts.join('/');
}

export function realDay(value: string): string | null {
  const day = value.trim();
  if (!DAY_RE.test(day)) return null;
  const [year, month, date] = day.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, date));
  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== date
  ) return null;
  return day;
}

export function parseNote(value: unknown): NoteIdentity | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const id = safeId(row['id']);
  const identity = safeIdentity(row['identity']);
  const title = safeText(row['title'], 120);
  const excerpt = safeText(row['excerpt'], 280);
  const dates = parseDates(row['dates']);
  if (!id || !identity || !title || excerpt === null || !dates) return null;
  return { id, identity, title, excerpt, dates };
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
    return connectedMessage(
      this.cachedNotes.length,
      this.cachedExcluded,
      this.cachedTruncated,
      !!this.cached?.daily,
    );
  }

  async savedPath(): Promise<string | null> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner) return null;
    const path = await (await this.credentials()).savedPath();
    if (!this.current(generation, owner)) return null;
    return path;
  }

  async savedDaily(): Promise<string> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    if (!owner) return '';
    const daily = await (await this.credentials()).savedDaily();
    if (!this.current(generation, owner)) return '';
    return daily;
  }

  async probe(path: string, dailyInput = ''): Promise<ProbeOutcome> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const directory = path.trim();
    const daily = acceptableDaily(dailyInput);
    if (daily === null) {
      return { published: true, keepDraft: true, state: 'invalid', path: directory, message: BAD_DAILY };
    }
    if (!owner) return this.hidden(directory);
    try {
      const response = await firstValueFrom(this.http.post<ProbeResponse>(
        PROBE_URL,
        { path: directory },
        { context: silentErrorToast() },
      ).pipe(timeout(15000)));
      return await this.enqueue(() => this.publishProbe(generation, owner, directory, daily, response));
    } catch (error) {
      if (!this.current(generation, owner)) return this.hidden(directory);
      return {
        published: true,
        keepDraft: true,
        state: 'invalid',
        path: directory,
        message: httpMessage(error, 'probe'),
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
    const daily = this.capability()?.daily ?? '';
    const payload: { path: string; daily?: string } = { path: saved };
    if (daily) payload.daily = daily;
    try {
      const response = await firstValueFrom(this.http.post<ReadResponse>(
        READ_URL,
        payload,
        { context: silentErrorToast() },
      ).pipe(timeout(20000)));
      return await this.enqueue(() => this.publishRead(generation, owner, response));
    } catch (error) {
      if (!this.current(generation, owner)) return this.hiddenRead();
      return this.plain('invalid', httpMessage(error, 'read'));
    }
  }

  async openDay(day: string): Promise<NoteRead> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const selected = realDay(day);
    if (!owner || !this.capability()) return this.plain('disconnected', 'Notes are not connected.', false);
    if (!selected) return this.plain('invalid', BAD_DAY);
    const saved = await this.savedPath();
    if (!this.current(generation, owner)) return this.hiddenRead();
    if (!saved) return this.plain('disconnected', 'Notes are not connected.');
    const daily = this.capability()?.daily ?? '';
    const payload: { path: string; day: string; daily?: string } = { path: saved, day: selected };
    if (daily) payload.daily = daily;
    try {
      const response = await firstValueFrom(this.http.post<DayResponse>(
        DAY_URL,
        payload,
        { context: silentErrorToast() },
      ).pipe(timeout(20000)));
      return await this.enqueue(() => this.publishDay(generation, owner, selected, response));
    } catch (error) {
      if (!this.current(generation, owner)) return this.hiddenRead();
      return this.plain('invalid', httpMessage(error, 'day'));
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
    daily: string,
    response: ProbeResponse,
  ): Promise<ProbeOutcome> {
    if (!this.current(generation, owner)) return this.hidden(path);
    if (response.state === 'connected') {
      try {
        const cred = await this.credentials();
        if (!this.current(generation, owner)) return this.hidden(path);
        await cred.save(path, daily);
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
      this.cached = { ownerId: owner, path, daily };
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
    const parsed = parsedNotes(response.notes);
    if (!this.current(generation, owner)) return this.hiddenRead();
    this.cachedNotes = parsed;
    this.cachedExcluded = response.excluded;
    this.cachedTruncated = response.truncated;
    this.loaded = true;
    const dailyConfigured = !!this.capability()?.daily;
    return {
      published: true,
      keepDraft: false,
      state: 'ready',
      notes: parsed,
      excluded: response.excluded,
      truncated: response.truncated,
      message: connectedMessage(parsed.length, response.excluded, response.truncated, dailyConfigured),
    };
  }

  private async publishDay(
    generation: number,
    owner: number,
    day: string,
    response: DayResponse,
  ): Promise<NoteRead> {
    if (!this.current(generation, owner)) return this.hiddenRead();
    if (response.created !== false) {
      return this.plain('invalid', 'Could not open that date. The saved date is still here.');
    }
    if (response.state === 'missing-note' && Array.isArray(response.notes) && response.notes.length === 0) {
      return {
        published: true,
        keepDraft: true,
        state: 'missing-note',
        notes: [],
        excluded: false,
        truncated: false,
        message: missingDateMessage(day),
      };
    }
    if (response.state === 'incomplete') {
      return this.plain(
        'invalid',
        'Not every note was loaded, so this date is not confirmed missing. Nothing was created.',
      );
    }
    if (response.state === 'ready' && Array.isArray(response.notes)) {
      const parsed = parsedNotes(response.notes);
      if (!this.current(generation, owner)) return this.hiddenRead();
      const count = parsed.length;
      return {
        published: true,
        keepDraft: true,
        state: 'ready',
        notes: parsed,
        excluded: false,
        truncated: response.truncated === true,
        message: count === 0 ? missingDateMessage(day) : `Notes for ${day}.`,
      };
    }
    return this.plain(knownRead(response.state), readMessage(response.state));
  }
}

function parsedNotes(notes: unknown[]): NoteIdentity[] {
  const parsed: NoteIdentity[] = [];
  for (const item of notes) {
    const note = parseNote(item);
    if (note) parsed.push(note);
  }
  return parsed;
}

function parseDates(value: unknown): NoteDate[] | null {
  if (!Array.isArray(value) || value.length > 24) return null;
  const dates: NoteDate[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const row = item as Record<string, unknown>;
    if (Object.keys(row).some(key => key !== 'day' && key !== 'source')) return null;
    const day = row['day'];
    const source = row['source'];
    if (typeof day !== 'string' || !DAY_RE.test(day)) return null;
    if (source !== 'daily-filename' && source !== 'frontmatter') return null;
    dates.push({ day, source });
  }
  return dates;
}

function safeId(value: unknown): string | null {
  if (typeof value !== 'string' || !value.endsWith('.md') || value.length > 240) return null;
  if (value.includes('\\') || value.includes('..') || value.startsWith('/') || value.includes('<')) return null;
  const parts = value.split('/');
  if (parts.some(part => !part || part.startsWith('.') || part === 'Excluded')) return null;
  return value;
}

function safeIdentity(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d+:\d+$/.test(value) || value.length > 80) return null;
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
  if (/[<>]/.test(value) || /javascript:/i.test(value) || value.includes('[[') || value.includes(']]')) return null;
  if (hasControl(value)) return null;
  return value;
}

function httpMessage(error: unknown, kind: 'probe' | 'read' | 'day'): string {
  if (error instanceof HttpErrorResponse && error.status === 422) {
    const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
    if (detail === ENTER || detail === BAD_DAY || detail === ENTER_DAY || detail === BAD_DAILY) return detail;
    if (detail === BAD_PATH) {
      return kind === 'day'
        ? 'Could not open that date. The saved date is still here.'
        : 'Could not use that vault directory. The saved draft is still here.';
    }
    return kind === 'day'
      ? 'Could not open that date. The saved date is still here.'
      : 'Could not use that vault directory. The saved draft is still here.';
  }
  return kind === 'day'
    ? 'The date did not respond. The saved date is still here.'
    : 'The vault directory did not respond. The saved draft is still here.';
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
