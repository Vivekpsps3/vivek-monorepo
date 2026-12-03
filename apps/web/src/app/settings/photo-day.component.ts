import { AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, QueryList, ViewChild, ViewChildren, afterNextRender, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UiButtonComponent, UiCardComponent, UiInputComponent } from '@vivek/ui';
import {
  PhotoConnectionService,
  emptyExclusions,
  type DayAsset,
  type DayExclusions,
  type DayRead,
  type ThumbResult,
} from '../platform/photo-connection.service';

interface ShownAsset extends DayAsset {
  thumb: 'pending' | 'loading' | 'ready' | 'failed';
  thumbUrl: string | null;
}

type DayKind = 'disconnected' | 'idle' | DayRead['state'];

@Component({
  selector: 'app-photo-day',
  standalone: true,
  imports: [UiButtonComponent, UiCardComponent, UiInputComponent],
  templateUrl: './photo-day.component.html',
  styleUrl: './photo-day.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoDayComponent implements AfterViewInit {
  private readonly photos = inject(PhotoConnectionService);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readToken = 0;
  private viewToken = 0;
  private watcher?: IntersectionObserver;
  readonly day = signal('');
  readonly status = signal('Photos are not connected.');
  readonly kind = signal<DayKind>('disconnected');
  readonly busy = signal(false);
  readonly halted = signal(false);
  readonly assets = signal<ShownAsset[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly missing = signal(0);
  readonly excluded = signal<DayExclusions>(emptyExclusions());
  @ViewChild('dayStatus') private dayStatus?: ElementRef<HTMLElement>;
  @ViewChildren('tile') private tiles?: QueryList<ElementRef<HTMLElement>>;

  constructor() {
    this.destroy.onDestroy(() => this.dropView());
    this.photos.changed$.pipe(takeUntilDestroyed()).subscribe(() => this.dropPrivate());
    this.dropPrivate();
  }

  ngAfterViewInit(): void {
    this.tiles?.changes.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.observe());
  }

  missingLabel(): string {
    const count = this.missing();
    if (count === 1) return '1 asset has no capture time zone and is not on a day.';
    return `${count} assets have no capture time zone and are not on a day.`;
  }

  async showDay(): Promise<void> {
    if (this.busy()) return;
    const date = this.day().trim();
    if (!this.photos.capability()) {
      this.kind.set('disconnected');
      this.status.set('Photos are not connected.');
      this.focusStatus();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.kind.set('invalid');
      this.status.set('Enter a day as YYYY-MM-DD.');
      this.focusStatus();
      return;
    }
    const read = ++this.readToken;
    const view = ++this.viewToken;
    this.halted.set(false);
    this.busy.set(true);
    this.revokeAll();
    this.assets.set([]);
    this.nextCursor.set(null);
    this.missing.set(0);
    this.excluded.set(emptyExclusions());
    this.status.set('Reading this day.');
    const page = await this.photos.readDay(date, null);
    if (read !== this.readToken || view !== this.viewToken) return;
    this.busy.set(false);
    this.apply(page, false);
  }

  async showMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.busy() || this.halted()) return;
    const read = ++this.readToken;
    const view = this.viewToken;
    this.busy.set(true);
    const page = await this.photos.readDay(this.day().trim(), cursor);
    if (read !== this.readToken || view !== this.viewToken) return;
    this.busy.set(false);
    if (!page.published || page.state !== 'ready') {
      this.status.set('Could not read the next page. Photos already shown stay here.');
      this.focusStatus();
      return;
    }
    this.apply(page, true);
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
    this.useBlob(id, view, result);
  }

  private useBlob(id: string, view: number, result: Extract<ThumbResult, { state: 'ready' }>): void {
    const url = URL.createObjectURL(result.blob);
    if (view !== this.viewToken) {
      URL.revokeObjectURL(url);
      return;
    }
    this.mark(id, 'ready', url);
  }

  private apply(page: DayRead, append: boolean): void {
    if (!page.published) return;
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
    this.nextCursor.set(page.nextCursor);
    this.missing.set(page.missingCaptureDate);
    this.excluded.set(page.excluded);
    this.kind.set('ready');
    this.status.set(next.length === 0 && page.empty ? 'No photos on this day.' : `Photos on ${page.date}.`);
    this.photos.rememberPhotos(next.map(item => item.id));
    const focusId = append ? added[0]?.id ?? null : null;
    this.focusStatus();
    afterNextRender(() => {
      this.observe();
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
      });
    }
    for (const tile of tiles) {
      const box = tile.nativeElement.getBoundingClientRect();
      const onScreen = box.bottom > 0 && box.top < window.innerHeight && box.width > 0;
      const id = tile.nativeElement.dataset['assetId'] ?? '';
      if (onScreen) void this.showThumb(id);
      else this.watcher?.observe(tile.nativeElement);
    }
  }

  private mark(id: string, thumb: ShownAsset['thumb'], thumbUrl: string | null): void {
    this.assets.update(items => items.map(item => {
      if (item.id !== id) return item;
      if (item.thumbUrl && item.thumbUrl !== thumbUrl) URL.revokeObjectURL(item.thumbUrl);
      return { ...item, thumb, thumbUrl };
    }));
  }

  private dropPrivate(): void {
    this.readToken += 1;
    this.viewToken += 1;
    this.halted.set(false);
    this.busy.set(false);
    this.revokeAll();
    this.assets.set([]);
    this.nextCursor.set(null);
    this.missing.set(0);
    this.excluded.set(emptyExclusions());
    if (this.photos.capability()) {
      this.kind.set('idle');
      this.status.set('Choose a day to read its photos.');
    } else {
      this.kind.set('disconnected');
      this.status.set('Photos are not connected.');
    }
  }

  private dropView(): void {
    this.readToken += 1;
    this.viewToken += 1;
    this.watcher?.disconnect();
    this.revokeAll();
  }

  private revokeAll(): void {
    for (const asset of this.assets()) {
      if (asset.thumbUrl) URL.revokeObjectURL(asset.thumbUrl);
    }
  }

  private focusStatus(): void {
    const read = this.readToken;
    afterNextRender(() => {
      if (read === this.readToken) this.dayStatus?.nativeElement.focus();
    }, { injector: this.injector });
  }
}
