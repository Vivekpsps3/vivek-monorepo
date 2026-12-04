import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ReturnContext, silentErrorToast } from '@vivek/ui';
import { bindLockSnapshots, financeVaultPresent } from '../../../../finance/frontend/src/public-api';
import { NoteConnectionService, missingDateMessage, type NoteIdentity, type NoteRead } from '../platform/note-connection.service';
import { obsidianNoteUrl } from '../platform/note-open';
import { PhotoConnectionService, type DayAsset, type DayRead } from '../platform/photo-connection.service';
import { immichPhotoUrl } from '../platform/photo-open';
import { SessionService } from '../platform/session.service';
import {
  NOTE_PAGE,
  galleryDay,
  galleryTripDays,
  galleryTripId,
  type GalleryTripDay,
} from './memory-gallery';

const LOCKED = 'Finance is locked. Frames stay neutral.';
const PHOTO_OFF = 'Photos are not connected.';
const NOTE_OFF = 'Notes are not connected.';
const PHOTO_AGAIN = 'Could not read this day again. Photos already shown stay here.';
const NOTE_AGAIN = 'Could not read this day again. Notes already shown stay here.';
const PHOTO_PAGE = 'Could not read the next page. Photos already shown stay here.';

type PhotoFrame =
  | { kind: 'photo'; id: string; clock: string; thumbUrl: string | null }
  | { kind: 'neutral' }
  | { kind: 'empty' };

type NoteFrame =
  | { kind: 'note'; id: string; identity: string; title: string; excerpt: string; href: SafeUrl | null }
  | { kind: 'neutral' }
  | { kind: 'empty' };

/**
 * Dated Home and Terminal frames. Private wall references stay in frame_bindings.
 * This view reads the photo and note projections and does not write a layout.
 */
@Component({
  selector: 'app-memory-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './memory-gallery.component.html',
  styleUrl: './memory-gallery.component.css',
})
export class MemoryGalleryComponent {
  readonly place = input.required<'home' | 'terminal'>();

  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly photos = inject(PhotoConnectionService);
  private readonly notes = inject(NoteConnectionService);
  private readonly returns = inject(ReturnContext);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly photoStatusEl = viewChild<ElementRef<HTMLElement>>('photoStatusLine');
  private readonly noteStatusEl = viewChild<ElementRef<HTMLElement>>('noteStatusLine');
  private readonly releaseLock = bindLockSnapshots(() => this.onLock());

  private photoTicket = 0;
  private noteTicket = 0;
  private tripTicket = 0;
  private photoShown = 0;
  private noteShown = 0;
  private shownDay: string | null = null;
  private selectionStarted = false;
  private seenOwner: number | null | undefined;
  private noteAll: NoteIdentity[] = [];

  protected readonly tripDays = signal<GalleryTripDay[]>([]);
  protected readonly tripStatus = signal('Saved trip days.');
  protected readonly tripFailed = signal(false);
  protected readonly tripBusy = signal(false);
  protected readonly selectedDay = signal<string | null>(null);
  protected readonly selectedTrip = signal<string | null>(null);
  protected readonly photoFrames = signal<PhotoFrame[]>([]);
  protected readonly noteFrames = signal<NoteFrame[]>([]);
  protected readonly photoStatus = signal('');
  protected readonly noteStatus = signal('');
  protected readonly photoBusy = signal(false);
  protected readonly noteBusy = signal(false);
  protected readonly photoRetry = signal(false);
  protected readonly noteRetry = signal(false);
  protected readonly photoCursor = signal<string | null>(null);
  protected readonly noteTruncated = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.photoTicket += 1;
      this.noteTicket += 1;
      this.tripTicket += 1;
      this.releaseLock();
      this.revokeThumbs();
      this.noteAll = [];
    });
    this.session.user$.pipe(takeUntilDestroyed()).subscribe(user => this.onOwner(user?.id ?? null));
    this.photos.changed$.pipe(takeUntilDestroyed()).subscribe(() => this.onPhotosChanged());
    this.notes.invalidated$.pipe(takeUntilDestroyed()).subscribe(() => this.onNotesInvalidated());
    effect(() => {
      const place = this.place();
      const params = this.params();
      const day = galleryDay(params.get(place === 'terminal' ? 'day' : 'date'));
      const trip = place === 'terminal' ? galleryTripId(params.get('trip')) : null;
      untracked(() => this.applySelection(day, trip));
    });
    void this.loadTrips();
  }

  protected dayLabel(day: GalleryTripDay): string {
    const parts = [`Show memory day ${day.day}`, day.title];
    if (day.city) parts.push(day.city);
    return parts.join(', ');
  }

  protected pressed(day: GalleryTripDay): boolean {
    if (day.day !== this.selectedDay()) return false;
    const trip = this.selectedTrip();
    return this.place() !== 'terminal' || !trip || trip === day.tripId;
  }

  protected choose(day: GalleryTripDay): void {
    const queryParams = this.place() === 'home'
      ? { date: day.day }
      : { room: 'gallery', day: day.day, trip: day.tripId };
    // The gallery sits beside the outlet, so this uses the current URL.
    void this.router.navigateByUrl(this.router.createUrlTree([], {
      queryParams,
      queryParamsHandling: 'merge',
    }));
  }

  protected photoHref(id: string): string | null {
    const origin = this.photos.capability()?.origin;
    return origin ? immichPhotoUrl(origin, id) : null;
  }

  protected photoActions(): boolean {
    return !!this.selectedDay() && financeVaultPresent() && !!this.photos.capability();
  }

  protected noteActions(): boolean {
    return !!this.selectedDay() && financeVaultPresent() && !!this.notes.capability();
  }

  protected moreNotes(): boolean {
    return this.noteAll.length > this.noteFrames().filter(frame => frame.kind === 'note').length;
  }

  protected retryTrips(): void {
    void this.loadTrips();
  }

  protected retryPhotos(): void {
    const day = this.selectedDay();
    if (!day || this.photoBusy()) return;
    void this.loadPhotos(day, true, false);
  }

  protected retryNotes(): void {
    const day = this.selectedDay();
    if (!day || this.noteBusy()) return;
    void this.loadNotes(day, true, false);
  }

  protected async showMorePhotos(): Promise<void> {
    const cursor = this.photoCursor();
    const day = this.selectedDay();
    const ticket = this.photoTicket;
    const owner = this.session.currentUser?.id ?? null;
    if (!cursor || !day || owner == null || this.photoBusy()) return;
    this.photoBusy.set(true);
    let page: DayRead;
    try {
      page = await this.photos.readDay(day, cursor);
    } catch {
      page = this.failedPage(day);
    }
    if (!this.samePhoto(ticket, owner, day)) return;
    this.photoBusy.set(false);
    if (!page.published || page.state !== 'ready' || page.date !== day) {
      this.photoStatus.set(PHOTO_PAGE);
      this.focusStatus('photo');
      return;
    }
    this.applyPhotos(page.assets, page.nextCursor, true);
  }

  protected showMoreNotes(): void {
    const count = this.noteFrames().filter(frame => frame.kind === 'note').length;
    this.noteFrames.set(this.framesFor(this.noteAll.slice(0, count + NOTE_PAGE)));
  }

  /** The selected room and day stay in this view when the source opens. */
  protected remember(): void {
    const day = this.selectedDay();
    if (!day) return;
    const path = this.place() === 'terminal' ? '/travel/terminal' : this.router.url.split(/[?#]/)[0];
    this.returns.saveView(path, day);
  }

  protected trackPhoto(index: number, frame: PhotoFrame): string {
    return frame.kind === 'photo' ? frame.id : `${frame.kind}-${index}`;
  }

  protected trackNote(index: number, frame: NoteFrame): string {
    return frame.kind === 'note' ? frame.identity : `${frame.kind}-${index}`;
  }

  private applySelection(day: string | null, trip: string | null): void {
    this.selectedTrip.set(trip);
    if (this.selectionStarted && day === this.shownDay) return;
    this.selectionStarted = true;
    this.shownDay = day;
    this.selectedDay.set(day);
    this.photoTicket += 1;
    this.noteTicket += 1;
    this.revokeThumbs();
    this.photoFrames.set([]);
    this.noteFrames.set([]);
    this.noteAll = [];
    this.photoCursor.set(null);
    this.noteTruncated.set(false);
    this.photoRetry.set(false);
    this.noteRetry.set(false);
    this.photoBusy.set(false);
    this.noteBusy.set(false);
    if (!day) {
      this.photoStatus.set('');
      this.noteStatus.set('');
      return;
    }
    void this.loadPhotos(day, false, true);
    void this.loadNotes(day, false, true);
  }

  private async loadTrips(): Promise<void> {
    const ticket = ++this.tripTicket;
    const owner = this.session.currentUser?.id ?? null;
    if (owner == null) {
      this.tripDays.set([]);
      this.tripStatus.set('Saved trip days.');
      return;
    }
    this.tripBusy.set(true);
    try {
      const body = await firstValueFrom(this.http.get<unknown>('/travel/api/home', { context: silentErrorToast() }));
      if (ticket !== this.tripTicket || this.session.currentUser?.id !== owner) return;
      const days = galleryTripDays(body);
      this.tripDays.set(days);
      this.tripFailed.set(false);
      this.tripStatus.set(days.length ? 'Saved trip days.' : 'No saved trip days.');
    } catch {
      if (ticket !== this.tripTicket || this.session.currentUser?.id !== owner) return;
      this.tripFailed.set(true);
      this.tripStatus.set(this.tripDays().length
        ? 'Trip days did not load. The saved days stay here.'
        : 'Trip days did not load.');
    } finally {
      if (ticket === this.tripTicket) this.tripBusy.set(false);
    }
  }

  private async loadPhotos(day: string, focus: boolean, replace: boolean): Promise<void> {
    const ticket = ++this.photoTicket;
    const owner = this.session.currentUser?.id ?? null;
    const previous = replace ? [] : this.photoFrames().map(frame => ({ ...frame }));
    if (replace) {
      this.revokeThumbs();
      this.photoFrames.set([]);
      this.photoCursor.set(null);
    }
    if (owner == null || !financeVaultPresent()) {
      this.showPhotoNeutral(LOCKED);
      return;
    }
    if (!this.photos.capability()) {
      this.showPhotoNeutral(PHOTO_OFF);
      return;
    }
    this.photoBusy.set(true);
    let page: DayRead;
    try {
      page = await this.photos.readDay(day, null);
    } catch {
      this.missPhotos(ticket, owner, day, previous, focus, 'Could not read this day. The selected day is still here.');
      return;
    }
    if (!this.samePhoto(ticket, owner, day)) return;
    this.photoBusy.set(false);
    if (!page.published || page.state !== 'ready' || page.date !== day) {
      const message = page.state === 'disconnected' ? PHOTO_OFF : page.message;
      this.missPhotos(ticket, owner, day, previous, focus, message || 'Could not read this day. The selected day is still here.');
      return;
    }
    this.photoRetry.set(false);
    this.applyPhotos(page.assets, page.nextCursor, false);
    if (focus) this.focusStatus('photo');
  }

  private async loadNotes(day: string, focus: boolean, replace: boolean): Promise<void> {
    const ticket = ++this.noteTicket;
    const owner = this.session.currentUser?.id ?? null;
    const previous = replace ? [] : this.noteAll.slice();
    if (replace) {
      this.noteAll = [];
      this.noteFrames.set([]);
      this.noteTruncated.set(false);
    }
    if (owner == null || !financeVaultPresent()) {
      this.showNoteNeutral(LOCKED);
      return;
    }
    if (!this.notes.capability()) {
      this.showNoteNeutral(NOTE_OFF);
      return;
    }
    this.noteBusy.set(true);
    let page: NoteRead;
    try {
      page = await this.notes.openDay(day);
    } catch {
      this.missNotes(ticket, owner, day, previous, focus, 'Could not read this day. The selected day is still here.');
      return;
    }
    if (!this.sameNote(ticket, owner, day)) return;
    this.noteBusy.set(false);
    if (!page.published || (page.state !== 'ready' && page.state !== 'missing-note')) {
      const message = page.state === 'disconnected' ? NOTE_OFF : page.message;
      this.missNotes(ticket, owner, day, previous, focus, message || 'Could not read this day. The selected day is still here.');
      return;
    }
    this.noteRetry.set(false);
    const list = page.notes.filter(note => note.dates.some(item => item.day === day));
    this.noteAll = list;
    this.noteTruncated.set(page.truncated);
    if (!list.length) {
      this.noteShown = 0;
      this.noteFrames.set([{ kind: 'empty' }]);
      this.noteStatus.set(page.state === 'missing-note' ? page.message : missingDateMessage(day));
    } else {
      this.noteFrames.set(this.framesFor(list.slice(0, NOTE_PAGE)));
      this.noteShown = list.length;
      this.noteStatus.set(page.message || `Notes for ${day}.`);
    }
    if (focus) this.focusStatus('note');
  }

  private applyPhotos(assets: readonly DayAsset[], cursor: string | null, append: boolean): void {
    const current = append ? this.photoFrames().filter(frame => frame.kind === 'photo') : [];
    const seen = new Set(current.map(frame => frame.id));
    const added: Extract<PhotoFrame, { kind: 'photo' }>[] = [];
    for (const asset of assets) {
      if (seen.has(asset.id)) continue;
      seen.add(asset.id);
      added.push({ kind: 'photo', id: asset.id, clock: asset.captureClock, thumbUrl: null });
    }
    const next = [...current, ...added];
    this.photoShown = next.length;
    this.photoCursor.set(next.length ? cursor : null);
    this.photoFrames.set(next.length ? next : [{ kind: 'empty' }]);
    this.photoStatus.set(next.length ? `Photos on ${this.selectedDay()}.` : 'No photos on this day.');
    this.photos.rememberPhotos(next.map(frame => frame.id));
    const ticket = this.photoTicket;
    for (const asset of added) void this.loadThumb(asset.id, ticket);
  }

  private async loadThumb(id: string, ticket: number): Promise<void> {
    const result = await this.photos.thumbnail(id);
    if (ticket !== this.photoTicket) return;
    if (result.state !== 'ready') return;
    const url = URL.createObjectURL(result.blob);
    if (ticket !== this.photoTicket) {
      URL.revokeObjectURL(url);
      return;
    }
    this.photoFrames.update(frames => frames.map(frame => (
      frame.kind === 'photo' && frame.id === id ? { ...frame, thumbUrl: url } : frame
    )));
  }

  private missPhotos(ticket: number, owner: number, day: string, previous: PhotoFrame[], focus: boolean, message: string): void {
    if (!this.samePhoto(ticket, owner, day)) return;
    this.photoBusy.set(false);
    if (!financeVaultPresent()) {
      this.showPhotoNeutral(LOCKED);
      if (focus) this.focusStatus('photo');
      return;
    }
    if (!this.photos.capability()) {
      this.showPhotoNeutral(PHOTO_OFF);
      if (focus) this.focusStatus('photo');
      return;
    }
    const kept = previous.filter(frame => frame.kind === 'photo');
    this.photoRetry.set(true);
    if (kept.length) {
      this.photoFrames.set(kept);
      this.photoStatus.set(PHOTO_AGAIN);
    } else {
      this.photoStatus.set(message);
    }
    if (focus) this.focusStatus('photo');
  }

  private missNotes(ticket: number, owner: number, day: string, previous: NoteIdentity[], focus: boolean, message: string): void {
    if (!this.sameNote(ticket, owner, day)) return;
    this.noteBusy.set(false);
    if (!financeVaultPresent()) {
      this.showNoteNeutral(LOCKED);
      if (focus) this.focusStatus('note');
      return;
    }
    if (!this.notes.capability()) {
      this.showNoteNeutral(NOTE_OFF);
      if (focus) this.focusStatus('note');
      return;
    }
    this.noteRetry.set(true);
    if (previous.length) {
      this.noteAll = previous;
      this.noteFrames.set(this.framesFor(previous.slice(0, Math.max(NOTE_PAGE, this.noteFrames().filter(frame => frame.kind === 'note').length))));
      this.noteStatus.set(NOTE_AGAIN);
    } else {
      this.noteStatus.set(message);
    }
    if (focus) this.focusStatus('note');
  }

  private showPhotoNeutral(message: string): void {
    this.revokeThumbs();
    const count = Math.max(this.photoShown, 1);
    this.photoFrames.set(Array.from({ length: count }, () => ({ kind: 'neutral' as const })));
    this.photoCursor.set(null);
    this.photoRetry.set(false);
    this.photoBusy.set(false);
    this.photoStatus.set(message);
    this.photos.rememberPhotos([]);
  }

  private showNoteNeutral(message: string): void {
    const count = Math.max(this.noteShown, 1);
    this.noteAll = [];
    this.noteFrames.set(Array.from({ length: count }, () => ({ kind: 'neutral' as const })));
    this.noteTruncated.set(false);
    this.noteRetry.set(false);
    this.noteBusy.set(false);
    this.noteStatus.set(message);
  }

  private framesFor(notes: readonly NoteIdentity[]): NoteFrame[] {
    return notes.map(note => ({
      kind: 'note' as const,
      id: note.id,
      identity: note.identity,
      title: note.title,
      excerpt: note.excerpt,
      href: this.noteHref(note.id),
    }));
  }

  private noteHref(file: string): SafeUrl | null {
    const href = obsidianNoteUrl(this.notes.capability()?.path ?? '', file);
    return href ? this.sanitizer.bypassSecurityTrustUrl(href) : null;
  }

  private onLock(): void {
    this.photoTicket += 1;
    this.noteTicket += 1;
    const photos = this.photoFrames().filter(frame => frame.kind === 'photo').length;
    const notes = this.noteFrames().filter(frame => frame.kind === 'note').length;
    if (photos) this.photoShown = photos;
    if (notes) this.noteShown = notes;
    this.showPhotoNeutral(LOCKED);
    this.showNoteNeutral(LOCKED);
  }

  private onPhotosChanged(): void {
    this.photoTicket += 1;
    if (!financeVaultPresent() || !this.photos.capability()) {
      const shown = this.photoFrames().filter(frame => frame.kind === 'photo').length;
      if (shown) this.photoShown = shown;
      this.showPhotoNeutral(financeVaultPresent() ? PHOTO_OFF : LOCKED);
      return;
    }
    const day = this.selectedDay();
    if (day) void this.loadPhotos(day, false, true);
  }

  private onNotesInvalidated(): void {
    this.noteTicket += 1;
    const shown = this.noteFrames().filter(frame => frame.kind === 'note').length;
    if (shown) this.noteShown = shown;
    this.showNoteNeutral(financeVaultPresent() ? NOTE_OFF : LOCKED);
  }

  private onOwner(id: number | null): void {
    if (this.seenOwner === undefined) {
      this.seenOwner = id;
      return;
    }
    if (this.seenOwner === id) return;
    this.seenOwner = id;
    this.photoTicket += 1;
    this.noteTicket += 1;
    this.tripTicket += 1;
    this.revokeThumbs();
    this.photoFrames.set([]);
    this.noteFrames.set([]);
    this.noteAll = [];
    this.photoCursor.set(null);
    this.noteTruncated.set(false);
    this.photoShown = 0;
    this.noteShown = 0;
    this.tripDays.set([]);
    this.photoBusy.set(false);
    this.noteBusy.set(false);
    this.selectionStarted = false;
    this.shownDay = null;
    if (id == null) return;
    void this.loadTrips();
    const place = this.place();
    const params = this.params();
    this.applySelection(
      galleryDay(params.get(place === 'terminal' ? 'day' : 'date')),
      place === 'terminal' ? galleryTripId(params.get('trip')) : null,
    );
  }

  private samePhoto(ticket: number, owner: number, day: string): boolean {
    return ticket === this.photoTicket && this.session.currentUser?.id === owner && this.selectedDay() === day;
  }

  private sameNote(ticket: number, owner: number, day: string): boolean {
    return ticket === this.noteTicket && this.session.currentUser?.id === owner && this.selectedDay() === day;
  }

  private failedPage(day: string): DayRead {
    return {
      published: false,
      keepDate: true,
      state: 'unreachable',
      date: day,
      assets: [],
      nextCursor: null,
      total: 0,
      empty: false,
      missingCaptureDate: 0,
      excluded: { locked: 0, trash: 0, hidden: 0, archive: 0, partner: 0 },
      message: PHOTO_PAGE,
    };
  }

  private focusStatus(which: 'photo' | 'note'): void {
    afterNextRender(() => {
      const target = which === 'photo' ? this.photoStatusEl() : this.noteStatusEl();
      target?.nativeElement.focus();
    }, { injector: this.injector });
  }

  private revokeThumbs(): void {
    for (const frame of this.photoFrames()) {
      if (frame.kind === 'photo' && frame.thumbUrl) URL.revokeObjectURL(frame.thumbUrl);
    }
  }
}
