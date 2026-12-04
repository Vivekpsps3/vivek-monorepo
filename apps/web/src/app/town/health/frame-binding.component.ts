import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  bindLockSnapshots,
  financeVaultPresent,
  openFrameBindings,
  type FrameSourceBinding,
  type FrameSourceKind,
} from '../../../../../finance/frontend/src/public-api';
import { NoteConnectionService, type NoteRead } from '../../platform/note-connection.service';
import { PhotoConnectionService, type ThumbResult } from '../../platform/photo-connection.service';
import { SessionService } from '../../platform/session.service';

type FrameFace =
  | { state: 'neutral' }
  | { state: 'empty' }
  | { state: 'note'; title: string; excerpt: string }
  | { state: 'photo'; clock: string; art: string | null };

/**
 * One decorative frame. The vault stores the opaque frame id and source id.
 * Titles and excerpts come from a fresh owner-eligible read and leave on lock.
 */
@Component({
  selector: 'app-frame-binding',
  templateUrl: './frame-binding.component.html',
  styleUrl: './frame-binding.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FrameBindingComponent {
  readonly frameId = input.required<string>();
  readonly neutralTitle = input.required<string>();
  readonly neutralCaption = input.required<string>();

  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly statusEl = viewChild<ElementRef<HTMLElement>>('statusLine');
  private generation = 0;
  private seen: number | null | undefined;
  private activeOwner: number | null = null;
  private artUrl: string | null = null;
  private readonly releaseLock = bindLockSnapshots(() => this.drop());

  protected readonly face = signal<FrameFace>({ state: 'neutral' });
  protected readonly unlocked = signal(false);
  protected readonly busy = signal(false);
  protected readonly binding = signal<FrameSourceBinding | null>(null);
  protected readonly kind = signal<FrameSourceKind>('note');
  protected readonly sourceId = signal('');
  protected readonly sourceDay = signal('');
  protected readonly status = signal('');

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.generation += 1;
      this.releaseLock();
      this.revoke();
    });
    this.session.user$.pipe(takeUntilDestroyed()).subscribe(user => this.noteOwner(user?.id));
    const cleared$ = this.session.cleared$;
    if (cleared$) cleared$.pipe(takeUntilDestroyed()).subscribe(() => this.drop());
    effect(() => {
      const id = this.frameId();
      untracked(() => { void this.open(id); });
    });
  }

  protected onKind(event: Event): void {
    const value = event.target instanceof HTMLSelectElement ? event.target.value : 'note';
    this.kind.set(value === 'photo' ? 'photo' : 'note');
  }

  protected onSource(event: Event): void {
    this.sourceId.set(event.target instanceof HTMLInputElement ? event.target.value : '');
  }

  protected onDay(event: Event): void {
    this.sourceDay.set(event.target instanceof HTMLInputElement ? event.target.value : '');
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    const ticket = this.generation;
    const owner = this.activeOwner;
    const frameId = this.frameId();
    const sourceKind = this.kind();
    const sourceId = this.sourceId().trim();
    const sourceDay = sourceKind === 'photo' ? this.sourceDay().trim() : '';
    this.busy.set(true);
    this.status.set('Saving this frame…');
    void this.persist(ticket, owner, frameId, sourceKind, sourceId, sourceDay);
  }

  protected remove(): void {
    if (this.busy() || !this.binding()) return;
    const ticket = this.generation;
    const owner = this.activeOwner;
    const frameId = this.frameId();
    this.busy.set(true);
    this.status.set('Removing this frame binding…');
    void this.forget(ticket, owner, frameId);
  }

  protected check(): void {
    const saved = this.binding();
    if (this.busy() || !saved) return;
    const ticket = this.generation;
    const owner = this.activeOwner;
    this.busy.set(true);
    this.status.set('Checking this source…');
    void this.resolve(ticket, owner, saved).finally(() => this.finish(ticket, owner));
  }

  private noteOwner(id: unknown): void {
    const owner = typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
    const changed = this.seen !== undefined && owner !== this.seen;
    if (changed) this.drop();
    this.seen = owner;
    this.activeOwner = owner;
    if (changed) void this.open(this.frameId());
  }

  private drop(): void {
    this.generation += 1;
    this.busy.set(false);
    this.unlocked.set(false);
    this.binding.set(null);
    this.face.set({ state: 'neutral' });
    this.kind.set('note');
    this.sourceId.set('');
    this.sourceDay.set('');
    this.status.set('');
    this.revoke();
  }

  private current(ticket: number, owner: number | null): boolean {
    return ticket === this.generation && this.activeOwner === owner && financeVaultPresent();
  }

  private finish(ticket: number, owner: number | null, focus = false): void {
    if (!this.current(ticket, owner)) return;
    this.busy.set(false);
    if (focus) queueMicrotask(() => this.statusEl()?.nativeElement.focus());
  }

  private revoke(): void {
    if (!this.artUrl) return;
    URL.revokeObjectURL(this.artUrl);
    this.artUrl = null;
  }

  private async open(frameId: string): Promise<void> {
    const ticket = this.generation;
    const owner = this.activeOwner;
    if (!financeVaultPresent() || owner == null) {
      if (ticket === this.generation) this.unlocked.set(false);
      return;
    }
    this.unlocked.set(true);
    try {
      const rows = await (await openFrameBindings(this.injector)).list();
      if (!this.current(ticket, owner)) return;
      const saved = rows.find(row => row.frameId === frameId) ?? null;
      this.binding.set(saved);
      if (!saved) {
        this.face.set({ state: 'neutral' });
        return;
      }
      this.kind.set(saved.sourceKind);
      this.sourceId.set(saved.sourceId);
      this.sourceDay.set(saved.sourceDay);
      await this.resolve(ticket, owner, saved);
    } catch {
      if (!this.current(ticket, owner)) return;
      this.face.set({ state: 'neutral' });
      this.status.set('The frame binding could not be loaded. Nothing was cached.');
    }
  }

  private async persist(
    ticket: number,
    owner: number | null,
    frameId: string,
    sourceKind: FrameSourceKind,
    sourceId: string,
    sourceDay: string,
  ): Promise<void> {
    try {
      const saved = await (await openFrameBindings(this.injector)).save({ frameId, sourceKind, sourceId, sourceDay });
      if (!this.current(ticket, owner)) return;
      this.binding.set(saved);
      await this.resolve(ticket, owner, saved);
    } catch (error) {
      if (!this.current(ticket, owner)) return;
      const conflict = typeof error === 'object' && error !== null && (error as { name?: string }).name === 'RecordRevisionConflictError';
      this.status.set(conflict
        ? 'This frame changed in another tab. The source id is still here.'
        : 'Could not save this frame. The source id is still here.');
    } finally {
      this.finish(ticket, owner, true);
    }
  }

  private async forget(ticket: number, owner: number | null, frameId: string): Promise<void> {
    try {
      await (await openFrameBindings(this.injector)).remove(frameId);
      if (!this.current(ticket, owner)) return;
      this.binding.set(null);
      this.face.set({ state: 'neutral' });
      this.revoke();
      this.status.set('The frame binding is removed. The photo or note was not deleted.');
    } catch {
      if (!this.current(ticket, owner)) return;
      this.status.set('Could not remove this frame. The source id is still here.');
    } finally {
      this.finish(ticket, owner, true);
    }
  }

  private async resolve(ticket: number, owner: number | null, binding: FrameSourceBinding): Promise<void> {
    if (binding.sourceKind === 'note') {
      const read = await this.injector.get(NoteConnectionService).read();
      if (!this.current(ticket, owner)) return;
      this.publishNote(read, binding.sourceId);
      return;
    }
    let cursor: string | null = null;
    for (let page = 0; page < 8; page += 1) {
      const day = await this.injector.get(PhotoConnectionService).readDay(binding.sourceDay, cursor);
      if (!this.current(ticket, owner)) return;
      if (!day.published || day.state !== 'ready') {
        this.face.set({ state: 'neutral' });
        this.revoke();
        this.status.set(day.state === 'disconnected'
          ? 'Photos are not connected.'
          : 'This photo could not be read. Nothing was cached.');
        return;
      }
      const asset = day.assets.find(item => item.id === binding.sourceId);
      if (asset) {
        await this.publishPhoto(ticket, owner, asset.captureClock, binding.sourceId);
        return;
      }
      if (!day.nextCursor) break;
      cursor = day.nextCursor;
    }
    if (!this.current(ticket, owner)) return;
    this.face.set({ state: 'empty' });
    this.revoke();
    this.status.set('This frame is empty. The source is gone.');
  }

  private publishNote(read: NoteRead, sourceId: string): void {
    if (!read.published || read.state !== 'ready') {
      this.face.set({ state: 'neutral' });
      this.status.set(read.state === 'disconnected'
        ? 'Notes are not connected.'
        : 'This note could not be read. Nothing was cached.');
      return;
    }
    const note = read.notes.find(item => item.identity === sourceId);
    if (!note) {
      this.face.set({ state: read.truncated ? 'neutral' : 'empty' });
      this.status.set(read.truncated
        ? 'Not every note was loaded, so this frame stays empty.'
        : 'This frame is empty. The source is gone.');
      return;
    }
    this.face.set({ state: 'note', title: note.title, excerpt: note.excerpt });
    this.status.set('This note is shown from the current read. It is not stored on the frame.');
  }

  private async publishPhoto(ticket: number, owner: number | null, clock: string, assetId: string): Promise<void> {
    const thumb: ThumbResult = await this.injector.get(PhotoConnectionService).thumbnail(assetId);
    if (!this.current(ticket, owner)) return;
    this.revoke();
    const art = thumb.state === 'ready' ? URL.createObjectURL(thumb.blob) : null;
    this.artUrl = art;
    this.face.set({ state: 'photo', clock, art });
    this.status.set('This photo is shown from the current read. It is not stored on the frame.');
  }
}
