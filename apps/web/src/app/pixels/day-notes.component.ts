import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  ViewChild,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeUrl } from '@angular/platform-browser';
import { ReturnContext } from '@vivek/ui';
import {
  NoteConnectionService,
  missingDateMessage,
  realDay,
  type NoteIdentity,
  type NoteRead,
} from '../platform/note-connection.service';
import { obsidianNoteUrl } from '../platform/note-open';

type DayKind = 'disconnected' | 'loading' | 'ready' | 'missing' | 'unavailable';
type NoteSource = NoteIdentity['dates'][number]['source'];

@Component({
  selector: 'app-day-notes',
  standalone: true,
  templateUrl: './day-notes.component.html',
  styleUrl: './day-notes.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayNotesComponent {
  private readonly connection = inject(NoteConnectionService);
  private readonly context = inject(ReturnContext);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readToken = 0;
  private gone = false;
  private shownDate: string | null = null;

  readonly date = input.required<string>();
  readonly status = signal('Notes are not connected.');
  readonly kind = signal<DayKind>('disconnected');
  readonly busy = signal(false);
  readonly retryable = signal(false);
  readonly truncated = signal(false);
  readonly notes = signal<NoteIdentity[]>([]);
  readonly selected = signal<NoteIdentity | null>(null);
  readonly sourceState = computed(() => {
    const kind = this.kind();
    if (kind === 'disconnected') return 'absent';
    if (this.notes().length > 0) return 'ready';
    if (kind === 'loading') return 'loading';
    if (kind === 'missing') return 'missing';
    if (kind === 'ready') return 'empty';
    return 'unavailable';
  });
  readonly selectedSource = computed(() => {
    const note = this.selected();
    if (!note) return null;
    const sources = this.daySources(note);
    return sources.length ? sources.join(',') : null;
  });

  @ViewChild('noteStatus') private noteStatus?: ElementRef<HTMLElement>;

  constructor() {
    this.destroy.onDestroy(() => {
      this.gone = true;
      this.readToken += 1;
    });
    this.connection.invalidated$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.dropPrivate();
    });
    effect(() => {
      const date = this.date();
      untracked(() => {
        void this.load(date);
      });
    });
  }

  daySources(note: NoteIdentity): NoteSource[] {
    const date = this.date();
    const sources: NoteSource[] = [];
    for (const item of note.dates) {
      if (item.day !== date || sources.includes(item.source)) continue;
      sources.push(item.source);
    }
    return sources;
  }

  sourceLabel(source: NoteSource): string {
    return source === 'daily-filename' ? 'Daily note' : 'Date property';
  }

  openHref(note: NoteIdentity): SafeUrl | null {
    const href = obsidianNoteUrl(this.connection.capability()?.path ?? '', note.id);
    if (!href) return null;
    return this.sanitizer.bypassSecurityTrustUrl(href);
  }

  select(identity: string): void {
    this.selected.set(this.notes().find(note => note.identity === identity) ?? null);
  }

  /** The day and the selected file stay on this page when Obsidian opens. */
  remember(): void {
    this.context.saveView('/pixels/day', this.date());
  }

  retry(): void {
    void this.load(this.date(), true);
  }

  private async load(date: string, focus = false): Promise<void> {
    const read = ++this.readToken;
    if (!this.connection.capability()) {
      this.showDisconnected();
      return;
    }
    if (!realDay(date)) {
      this.clearShown();
      this.kind.set('unavailable');
      this.retryable.set(false);
      this.status.set('Use a real date, like 2024-03-10.');
      return;
    }
    const sameDay = this.shownDate === date && this.notes().length > 0;
    if (!sameDay) {
      this.clearShown();
      this.kind.set('loading');
      this.status.set('Reading this day.');
    }
    this.shownDate = date;
    this.busy.set(true);
    this.retryable.set(false);
    let page: NoteRead;
    try {
      page = await this.connection.openDay(date);
    } catch {
      this.finishMiss(read, date, sameDay, focus);
      return;
    }
    if (this.gone || read !== this.readToken || this.date() !== date) return;
    this.busy.set(false);
    if (!page.published || !this.connection.capability()) {
      if (!this.connection.capability()) this.showDisconnected();
      return;
    }
    if (page.state !== 'ready' && page.state !== 'missing-note' && sameDay) {
      this.kind.set('ready');
      this.retryable.set(true);
      this.status.set('Could not read this day again. Notes already shown stay here.');
      if (focus) this.focusStatus(read);
      return;
    }
    this.apply(date, page);
    if (focus) this.focusStatus(read);
  }

  private apply(date: string, page: NoteRead): void {
    if (page.state === 'missing-note' || (page.state === 'ready' && page.notes.length === 0)) {
      this.clearShown();
      this.shownDate = date;
      this.kind.set('missing');
      this.retryable.set(false);
      this.truncated.set(false);
      this.status.set(page.state === 'missing-note' ? page.message : missingDateMessage(date));
      return;
    }
    if (page.state !== 'ready') {
      this.clearShown();
      this.shownDate = date;
      this.kind.set('unavailable');
      this.retryable.set(true);
      this.status.set(page.message);
      return;
    }
    const list = page.notes.filter(note => note.dates.some(item => item.day === date));
    if (list.length === 0) {
      this.clearShown();
      this.shownDate = date;
      this.kind.set('missing');
      this.status.set(missingDateMessage(date));
      return;
    }
    const previous = this.selected()?.identity ?? null;
    this.notes.set(list);
    this.selected.set(list.find(note => note.identity === previous) ?? null);
    this.truncated.set(page.truncated);
    this.kind.set('ready');
    this.retryable.set(false);
    this.status.set(page.message || `Notes for ${date}.`);
  }

  private finishMiss(read: number, date: string, sameDay: boolean, focus: boolean): void {
    if (this.gone || read !== this.readToken || this.date() !== date) return;
    this.busy.set(false);
    if (!this.connection.capability()) {
      this.showDisconnected();
      return;
    }
    if (sameDay) {
      this.kind.set('ready');
      this.retryable.set(true);
      this.status.set('Could not read this day again. Notes already shown stay here.');
    } else {
      this.clearShown();
      this.shownDate = date;
      this.kind.set('unavailable');
      this.retryable.set(true);
      this.status.set('The date did not respond. The saved date is still here.');
    }
    if (focus) this.focusStatus(read);
  }

  private showDisconnected(): void {
    this.busy.set(false);
    this.clearShown();
    this.shownDate = null;
    this.kind.set('disconnected');
    this.retryable.set(false);
    this.status.set('Notes are not connected.');
  }

  private dropPrivate(): void {
    this.readToken += 1;
    this.showDisconnected();
  }

  private clearShown(): void {
    this.notes.set([]);
    this.selected.set(null);
    this.truncated.set(false);
  }

  private focusStatus(read: number): void {
    afterNextRender(() => {
      if (!this.gone && read === this.readToken) this.noteStatus?.nativeElement.focus();
    }, { injector: this.injector });
  }
}
