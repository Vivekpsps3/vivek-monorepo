import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  QueryList,
  ViewChild,
  ViewChildren,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ReturnContext } from '@vivek/ui';
import {
  PhotoConnectionService,
  emptyExclusions,
  type DayAsset,
  type DayExclusions,
  type DayRead,
} from '../platform/photo-connection.service';
import { immichPhotoUrl } from '../platform/photo-open';
import { PixelsPreferences } from './pixels-preferences';

interface ShownAsset extends DayAsset {
  thumb: 'pending' | 'loading' | 'ready' | 'failed';
  thumbUrl: string | null;
}

type DayKind = 'disconnected' | 'loading' | DayRead['state'];

interface PhotoPageRequest {
  monthIndex: number;
  cursor: string | null;
}

@Component({
  selector: 'app-day-photos',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './day-photos.component.html',
  styleUrl: './day-photos.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayPhotosComponent implements AfterViewInit {
  private readonly photos = inject(PhotoConnectionService);
  private readonly preferences = inject(PixelsPreferences);
  private readonly context = inject(ReturnContext);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readToken = 0;
  private viewToken = 0;
  private watcher?: IntersectionObserver;

  readonly date = input.required<string>();
  readonly months = input<readonly string[] | null>(null);
  readonly gallery = computed(() => this.months() !== null);
  readonly multipleMonths = computed(() => this.gallery() && this.date().length !== 7);
  readonly status = signal('Photos are not connected.');
  readonly kind = signal<DayKind>('disconnected');
  readonly busy = signal(false);
  readonly halted = signal(false);
  readonly assets = signal<ShownAsset[]>([]);
  readonly nextPage = signal<PhotoPageRequest | null>(null);
  readonly missing = signal(0);
  readonly excluded = signal<DayExclusions>(emptyExclusions());
  readonly colorFilter = computed(() => this.preferences.colorBy());
  readonly sourceState = computed(() => {
    const kind = this.kind();
    if (kind === 'disconnected') return 'absent';
    if (kind === 'loading') return 'loading';
    if (kind === 'ready') return this.assets().length === 0 ? 'empty' : 'ready';
    return 'unavailable';
  });

  @ViewChild('photoStatus') private photoStatus?: ElementRef<HTMLElement>;
  @ViewChild('grid') private grid?: ElementRef<HTMLElement>;
  @ViewChildren('tile') private tiles?: QueryList<ElementRef<HTMLElement>>;

  constructor() {
    this.destroy.onDestroy(() => this.dropView());
    this.photos.changed$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.dropPrivate();
      if (this.photos.capability()) void this.load(untracked(this.date));
    });
    effect(() => {
      const date = this.date();
      untracked(() => {
        void this.load(date);
      });
    });
  }

  ngAfterViewInit(): void {
    this.tiles?.changes.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.observe());
    this.restoreStrip();
  }

  missingLabel(): string {
    const count = this.missing();
    if (count === 1) return '1 asset has no capture time zone and is not on a day.';
    return `${count} assets have no capture time zone and are not on a day.`;
  }

  openUrl(id: string): string | null {
    const origin = this.photos.capability()?.origin;
    return origin ? immichPhotoUrl(origin, id) : null;
  }

  /** The day, colour filter, and scroll stay on this page when Immich opens. */
  remember(): void {
    this.context.saveView('/pixels/day', this.date());
    const grid = this.grid?.nativeElement;
    if (grid) grid.dataset['scrollTop'] = String(Math.round(grid.scrollTop));
  }

  retry(): void {
    void this.load(this.date(), true);
  }

  async showMore(): Promise<void> {
    const request = this.nextPage();
    if (!request || this.busy() || this.halted()) return;
    const read = ++this.readToken;
    const view = this.viewToken;
    const date = this.date();
    this.busy.set(true);
    const page = await this.readPage(date, request);
    if (read !== this.readToken || view !== this.viewToken || this.date() !== date) return;
    this.busy.set(false);
    if (!page.published || page.state !== 'ready') {
      this.status.set('Could not read the next page. Photos already shown stay here.');
      this.focusStatus();
      return;
    }
    this.apply(page, request, true);
  }

  async showThumb(id: string): Promise<void> {
    if (!id || this.halted()) return;
    const current = this.assets().find(item => item.id === id);
    if (!current || current.thumb !== 'pending') return;
    this.mark(id, 'loading', null);
    const view = this.viewToken;
    const result = await this.photos.thumbnail(id);
    if (view !== this.viewToken) return;
    if (result.state === 'rejected') {
      this.halted.set(true);
      this.mark(id, 'failed', null);
      this.status.set('The photo server rejected the key. This is not an empty day.');
      this.focusStatus();
      return;
    }
    if (result.state !== 'ready') {
      this.mark(id, 'failed', null);
      return;
    }
    this.mark(id, 'ready', result.src);
  }

  thumbnailFailed(id: string): void {
    this.mark(id, 'failed', null);
  }

  private async load(date: string, focus = false): Promise<void> {
    const read = ++this.readToken;
    const view = ++this.viewToken;
    this.halted.set(false);
    if (!this.gallery() && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.kind.set('invalid');
      this.status.set('Enter a day as YYYY-MM-DD.');
      return;
    }
    this.busy.set(true);
    this.assets.set([]);
    this.nextPage.set(null);
    this.missing.set(0);
    this.excluded.set(emptyExclusions());
    this.kind.set('loading');
    this.status.set(this.gallery() ? 'Loading photos…' : 'Reading this day.');
    const request = { monthIndex: 0, cursor: null };
    const page = await this.readPage(date, request);
    if (read !== this.readToken || view !== this.viewToken || this.date() !== date) return;
    this.busy.set(false);
    if (!page.published) {
      if (!this.photos.capability()) this.showDisconnected();
      return;
    }
    this.apply(page, request, false);
    if (focus) this.focusStatus();
    this.restoreStrip();
  }

  private readPage(date: string, request: PhotoPageRequest): Promise<DayRead> {
    const month = this.months()?.[request.monthIndex];
    return month ? this.photos.readMonth(month, request.cursor) : this.photos.readDay(date, request.cursor);
  }

  private apply(page: DayRead, request: PhotoPageRequest, append: boolean): void {
    if (!page.published) return;
    if (page.date !== (this.months()?.[request.monthIndex] ?? this.date())) return;
    if (page.state !== 'ready') {
      this.kind.set(page.state);
      this.status.set(page.message);
      this.focusStatus();
      return;
    }
    const current = append ? this.assets() : [];
    const seen = new Set(current.map(item => item.id));
    const added: ShownAsset[] = [];
    for (const asset of page.assets) {
      if (seen.has(asset.id)) continue;
      seen.add(asset.id);
      added.push({ ...asset, thumb: 'pending', thumbUrl: null });
    }
    const next = [...current, ...added];
    this.assets.set(next);
    const nextMonthIndex = request.monthIndex + 1;
    if (page.nextCursor) this.nextPage.set({ monthIndex: request.monthIndex, cursor: page.nextCursor });
    else if (this.months()?.[nextMonthIndex]) this.nextPage.set({ monthIndex: nextMonthIndex, cursor: null });
    else this.nextPage.set(null);

    if (!this.multipleMonths() || !append) {
      this.missing.set(page.missingCaptureDate);
      this.excluded.set(page.excluded);
    } else if (request.cursor === null) {
      this.missing.update(total => total + page.missingCaptureDate);
      this.excluded.update(coverage => {
        const sum = { ...coverage };
        for (const key of Object.keys(sum) as (keyof DayExclusions)[]) sum[key] += page.excluded[key];
        return sum;
      });
    }
    this.kind.set('ready');
    if (this.multipleMonths()) {
      const count = `${next.length} ${next.length === 1 ? 'photo' : 'photos'}`;
      this.status.set(this.nextPage() ? `${count} loaded` : next.length ? count : 'No photos in this view.');
    } else if (this.gallery()) {
      this.status.set(page.empty ? 'No photos this month.' : `${next.length} of ${page.total} photos`);
    } else {
      this.status.set(page.empty ? 'No photos on this day.' : `Photos on ${page.date}.`);
    }
    if (!this.gallery()) this.photos.rememberPhotos(next.map(item => item.id));
    const focusId = append ? added[0]?.id ?? null : null;
    const view = this.viewToken;
    afterNextRender(() => {
      if (view !== this.viewToken) return;
      this.observe();
      this.restoreStrip();
      if (!focusId) return;
      const node = this.host.nativeElement.querySelector(`[data-asset-id="${CSS.escape(focusId)}"]`);
      if (node instanceof HTMLElement) node.focus();
    }, { injector: this.injector });
  }

  private observe(): void {
    this.watcher?.disconnect();
    const tiles = this.tiles;
    if (!tiles) return;
    if (typeof IntersectionObserver !== 'undefined') {
      this.watcher = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = (entry.target as HTMLElement).dataset['assetId'] ?? '';
          this.watcher?.unobserve(entry.target);
          void this.showThumb(id);
        }
      }, { root: this.gallery() ? null : this.grid?.nativeElement ?? null });
    }
    const root = this.gallery() ? null : this.grid?.nativeElement.getBoundingClientRect();
    for (const tile of tiles) {
      const box = tile.nativeElement.getBoundingClientRect();
      const onScreen = !!root && box.bottom > root.top && box.top < root.bottom && box.width > 0;
      const id = tile.nativeElement.dataset['assetId'] ?? '';
      if (onScreen || !this.watcher) void this.showThumb(id);
      else this.watcher?.observe(tile.nativeElement);
    }
  }

  private mark(id: string, thumb: ShownAsset['thumb'], thumbUrl: string | null): void {
    this.assets.update(items => items.map(item => {
      if (item.id !== id) return item;
      return { ...item, thumb, thumbUrl };
    }));
  }

  private showDisconnected(): void {
    this.busy.set(false);
    this.halted.set(false);
    this.assets.set([]);
    this.nextPage.set(null);
    this.missing.set(0);
    this.excluded.set(emptyExclusions());
    this.kind.set('disconnected');
    this.status.set('Photos are not connected.');
  }

  private dropPrivate(): void {
    this.readToken += 1;
    this.viewToken += 1;
    this.showDisconnected();
  }

  private dropView(): void {
    this.readToken += 1;
    this.viewToken += 1;
    this.watcher?.disconnect();
    this.assets.set([]);
  }

  private restoreStrip(): void {
    const saved = this.context.view('/pixels/day');
    const grid = this.grid?.nativeElement;
    if (!saved || !grid) return;
    const top = Number(grid.dataset['scrollTop'] ?? '');
    if (!Number.isFinite(top) || top <= 0) return;
    grid.scrollTop = top;
  }

  private focusStatus(): void {
    const read = this.readToken;
    afterNextRender(() => {
      if (read === this.readToken) this.photoStatus?.nativeElement.focus();
    }, { injector: this.injector });
  }
}
