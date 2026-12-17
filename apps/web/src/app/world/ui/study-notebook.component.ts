import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import {
  NoteConnectionService,
  missingDateMessage,
  realDay,
  type NoteIdentity,
  type NoteRead,
} from '../../platform/note-connection.service';
import { obsidianNoteUrl } from '../../platform/note-open';

type DeskKind = 'disconnected' | 'idle' | 'loading' | 'ready' | 'missing' | 'unavailable';

const BAD_DAY = 'Use a real date, like 2024-03-10.';
const UNREAD = 'Could not read notes for this date.';
const KEPT = 'Could not refresh notes. Notes already shown stay here.';

/** Notes for one civil date that can be opened. Rejected paths are not shown. */
export function deskNotes(notes: readonly NoteIdentity[], day: string, vault: string): NoteIdentity[] {
  return notes.filter(note => note.dates.some(item => item.day === day) && obsidianNoteUrl(vault, note.id) != null);
}

@Component({
  selector: 'app-study-notebook',
  imports: [RouterLink],
  templateUrl: './study-notebook.component.html',
  styleUrl: './study-notebook.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudyNotebookComponent {
  private readonly connection = inject(NoteConnectionService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly statusText = viewChild<ElementRef<HTMLElement>>('deskStatus');
  private readonly dateField = viewChild<ElementRef<HTMLInputElement>>('dateField');
  private token = 0;
  private gone = false;
  private shown: string | null = null;

  readonly day = signal('');
  readonly status = signal('Notes are not connected.');
  readonly kind = signal<DeskKind>('disconnected');
  readonly busy = signal(false);
  readonly retryable = signal(false);
  readonly truncated = signal(false);
  readonly notes = signal<NoteIdentity[]>([]);

  constructor() {
    if (this.connection.capability()) {
      this.kind.set('idle');
      this.status.set('Directory saved. Notes are not loaded.');
    }
    this.destroy.onDestroy(() => {
      this.gone = true;
      this.token += 1;
    });
    this.connection.invalidated$.pipe(takeUntilDestroyed()).subscribe(() => this.drop());
  }

  focusLookup(): void {
    if (this.busy()) this.statusText()?.nativeElement.focus();
    else this.dateField()?.nativeElement.focus();
  }

  onDay(event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    if (value !== this.day()) {
      this.clearNotes();
      this.retryable.set(false);
      this.shown = null;
      if (this.connection.capability()) {
        this.kind.set('idle');
        this.status.set('Choose a date to read existing notes.');
      }
    }
    this.day.set(value);
  }

  sourceLabel(source: NoteIdentity['dates'][number]['source']): string {
    return source === 'daily-filename' ? 'Daily note' : 'Date property';
  }

  daySources(note: NoteIdentity, day: string): NoteIdentity['dates'][number]['source'][] {
    const sources: NoteIdentity['dates'][number]['source'][] = [];
    for (const item of note.dates) {
      if (item.day !== day || sources.includes(item.source)) continue;
      sources.push(item.source);
    }
    return sources;
  }

  openHref(note: NoteIdentity): SafeUrl | null {
    const href = obsidianNoteUrl(this.connection.capability()?.path ?? '', note.id);
    if (!href) return null;
    return this.sanitizer.bypassSecurityTrustUrl(href);
  }

  async lookup(): Promise<void> {
    const requested = this.day();
    const token = ++this.token;
    if (!this.connection.capability()) {
      this.notes.set([]);
      this.truncated.set(false);
      this.retryable.set(false);
      this.busy.set(false);
      this.shown = null;
      this.kind.set('disconnected');
      this.status.set('Notes are not connected.');
      this.focusStatus(token);
      return;
    }
    const selected = realDay(requested);
    if (!selected) {
      this.notes.set([]);
      this.truncated.set(false);
      this.retryable.set(false);
      this.busy.set(false);
      this.shown = null;
      this.kind.set('unavailable');
      this.status.set(BAD_DAY);
      this.focusStatus(token);
      return;
    }
    const same = this.shown === selected && this.notes().length > 0;
    if (!same) {
      this.notes.set([]);
      this.truncated.set(false);
      this.kind.set('loading');
      this.status.set('Reading this date.');
    }
    this.busy.set(true);
    this.retryable.set(false);
    let page: NoteRead;
    try {
      page = await this.connection.openDay(selected);
    } catch {
      this.finish(token, selected, same);
      return;
    }
    if (this.gone || token !== this.token) return;
    this.busy.set(false);
    if (!page.published) return;
    if (!this.connection.capability()) {
      this.drop();
      return;
    }
    if (page.state !== 'ready' && page.state !== 'missing-note' && same) {
      this.kind.set('ready');
      this.retryable.set(true);
      this.status.set(KEPT);
      this.focusStatus(token);
      return;
    }
    this.apply(selected, page);
    this.focusStatus(token);
  }

  private apply(day: string, page: NoteRead): void {
    const vault = this.connection.capability()?.path ?? '';
    if (page.state === 'missing-note' || (page.state === 'ready' && page.notes.length === 0)) {
      this.clearNotes();
      this.shown = day;
      this.kind.set('missing');
      this.retryable.set(false);
      this.status.set(page.state === 'missing-note' ? page.message : missingDateMessage(day));
      return;
    }
    if (page.state !== 'ready') {
      this.clearNotes();
      this.shown = day;
      this.kind.set('unavailable');
      this.retryable.set(true);
      this.status.set(page.message);
      return;
    }
    const list = deskNotes(page.notes, day, vault);
    if (list.length === 0) {
      this.clearNotes();
      this.shown = day;
      this.kind.set('missing');
      this.retryable.set(false);
      this.status.set(missingDateMessage(day));
      return;
    }
    this.notes.set(list);
    this.truncated.set(page.truncated);
    this.shown = day;
    this.kind.set('ready');
    this.retryable.set(false);
    this.status.set(page.message || `Notes for ${day}.`);
  }

  private finish(token: number, day: string, same: boolean): void {
    if (this.gone || token !== this.token) return;
    this.busy.set(false);
    if (!this.connection.capability()) {
      this.drop();
      return;
    }
    if (same) {
      this.kind.set('ready');
      this.retryable.set(true);
      this.status.set(KEPT);
    } else {
      this.clearNotes();
      this.shown = day;
      this.kind.set('unavailable');
      this.retryable.set(true);
      this.status.set(UNREAD);
    }
    this.focusStatus(token);
  }

  /** Lock, disconnect, and owner change drop excerpts and the date draft. */
  private drop(): void {
    this.token += 1;
    this.busy.set(false);
    this.day.set('');
    this.retryable.set(false);
    this.clearNotes();
    this.shown = null;
    this.kind.set('disconnected');
    this.status.set('Notes are not connected.');
  }

  private clearNotes(): void {
    this.notes.set([]);
    this.truncated.set(false);
  }

  private focusStatus(token: number): void {
    afterNextRender(() => {
      if (!this.gone && token === this.token) this.statusText()?.nativeElement.focus();
    }, { injector: this.injector });
  }
}
