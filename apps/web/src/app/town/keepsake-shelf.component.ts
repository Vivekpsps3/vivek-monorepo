import { DatePipe, TitleCasePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, TemplateRef, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, distinctUntilChanged, map } from 'rxjs';
import { SessionService } from '../platform/session.service';
import { SHELF_PREVIEW, artifactLabel, matchesFind, sceneryFor, shownRows } from './keepsake-view';
import type { KeepsakeShelf, MediaKeepsake, TripKeepsake } from './keepsake.types';
import { TownApiService } from './town.api';

type Phase = 'idle' | 'loading' | 'refreshing' | 'ready' | 'unavailable';

@Component({
  selector: 'app-keepsake-shelf',
  imports: [DatePipe, TitleCasePipe, NgTemplateOutlet, RouterLink],
  templateUrl: './keepsake-shelf.component.html',
  styleUrl: './keepsake-shelf.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeepsakeShelfComponent {
  readonly day = input<string | null>(null);
  readonly content = input<TemplateRef<{
    $implicit: KeepsakeShelf | null;
    unavailable: boolean;
    retry: () => void;
  }> | null>(null);

  private readonly api = inject(TownApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly draft = signal('');
  readonly expanded = signal(false);
  readonly shelf = signal<KeepsakeShelf | null>(null);
  readonly phase = signal<Phase>('idle');
  readonly notice = signal<string | null>(null);
  protected readonly missing = signal(false);
  private readonly ownerId = signal<number | null>(null);
  private readonly routeOn = signal(this.route.snapshot.queryParamMap.get('on'));
  private readonly objectParam = signal(this.route.snapshot.queryParamMap.get('object'));

  protected readonly activeDay = computed(() => this.day() ?? this.routeOn());
  protected readonly selectedId = computed(() => this.content() ? null : this.objectParam());
  protected readonly contentContext = computed(() => ({
    $implicit: this.visibleShelf(),
    unavailable: this.phase() === 'unavailable',
    retry: this.retry,
  }));
  protected readonly artifactLabel = artifactLabel;
  protected readonly sceneryFor = sceneryFor;
  protected readonly view = computed(() => {
    const shelf = this.visibleShelf();
    if (!shelf) return null;
    const draft = this.draft();
    const expanded = this.expanded();
    const groups = [
      { id: 'keepsake', title: 'Completions', coverage: shelf.media, items: shelf.keepsakes },
      { id: 'souvenir', title: 'Souvenirs', coverage: shelf.travel.souvenirs, items: shelf.souvenirs },
      { id: 'planned', title: 'Planned trips', coverage: shelf.travel.planned, items: shelf.planned },
      { id: 'ineligible', title: 'Not souvenirs', coverage: shelf.travel.ineligible, items: shelf.ineligible },
    ].map(group => ({
      ...group,
      ...shownRows<MediaKeepsake | TripKeepsake>(group.items, draft, expanded),
    }));
    const toggle = groups.some(group => group.matched > SHELF_PREVIEW);
    return { shelf, groups, toggle, matches: groups.some(group => group.matched > 0) };
  });

  private epoch = 0;
  private subscription: Subscription | null = null;
  private alive = true;
  private seenOwner: number | null | undefined = undefined;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.routeOn.set(params.get('on'));
      this.objectParam.set(params.get('object'));
    });
    this.session.user$.pipe(
      map(user => user?.id ?? null),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    ).subscribe(id => {
      if (this.seenOwner !== undefined && this.seenOwner !== id) {
        this.invalidate();
        this.clearPrivate();
      }
      this.seenOwner = id;
      this.ownerId.set(id);
    });
    this.session.cleared$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.invalidate();
      this.clearPrivate();
      this.ownerId.set(null);
    });
    effect(() => {
      const owner = this.ownerId();
      const day = this.activeDay();
      untracked(() => this.fetch(owner, day));
    });
    effect(() => {
      const id = this.selectedId();
      const shelf = this.visibleShelf();
      if (id && shelf) untracked(() => this.reveal(id, shelf));
    });
    this.destroyRef.onDestroy(() => {
      this.alive = false;
      this.epoch += 1;
      this.subscription?.unsubscribe();
    });
  }

  protected visibleShelf(): KeepsakeShelf | null {
    const shelf = this.shelf();
    if (!shelf || shelf.on !== this.activeDay()) return null;
    return shelf;
  }

  protected onFind(event: Event): void {
    const target = event.target;
    this.draft.set(target instanceof HTMLInputElement ? target.value : '');
    this.dismissIfHidden();
  }

  protected toggleMore(): void {
    this.expanded.update(value => !value);
    this.dismissIfHidden();
  }

  private shown(id: string): boolean {
    return !!this.view()?.groups.some(group => group.shown.some(item => item.id === id));
  }

  private dismissIfHidden(): void {
    const id = this.selectedId();
    if (id && !this.shown(id)) this.choose(null);
  }

  protected choose(id: string | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { object: id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      scroll: 'manual',
    });
  }

  readonly retry = (): void => {
    this.fetch(this.ownerId(), this.activeDay());
  };

  private invalidate(): void {
    this.epoch += 1;
    this.subscription?.unsubscribe();
    this.subscription = null;
  }

  private clearPrivate(): void {
    this.draft.set('');
    this.expanded.set(false);
    this.shelf.set(null);
    this.notice.set(null);
    this.missing.set(false);
    if (this.selectedId()) {
      this.objectParam.set(null);
      this.choose(null);
    }
  }

  private reveal(id: string, shelf: KeepsakeShelf): void {
    // A failed source cannot tell us whether the linked record still exists.
    if (id.startsWith('finished:') && shelf.media.status !== 'ok') return;
    if (id.startsWith('trip:') && shelf.travel.status !== 'ok') return;
    const rows = [...shelf.keepsakes, ...shelf.souvenirs, ...shelf.planned, ...shelf.ineligible];
    const item = rows.find(row => row.id === id);
    this.missing.set(!item);
    if (!item) {
      this.choose(null);
    } else {
      if (!matchesFind(item.title, this.draft())) this.draft.set('');
      if (!this.shown(id)) this.expanded.set(true);
    }
    const epoch = this.epoch;
    afterNextRender(() => {
      if (!this.alive || epoch !== this.epoch) return;
      const host = this.host.nativeElement;
      if (item && id === this.selectedId()) {
        const button = host.querySelector<HTMLButtonElement>('.card button[aria-expanded="true"]');
        button?.focus();
        button?.closest('article')?.scrollIntoView({ block: 'nearest' });
      } else if (this.missing()) {
        host.querySelector<HTMLElement>('#keepsake-missing')?.focus();
      }
    }, { injector: this.injector });
  }

  private fetch(owner: number | null, day: string | null): void {
    this.subscription?.unsubscribe();
    this.subscription = null;
    this.epoch += 1;
    const epoch = this.epoch;
    if (!this.alive) return;
    if (owner == null) {
      this.phase.set('idle');
      this.shelf.set(null);
      return;
    }
    const current = this.shelf();
    if (current && current.on !== day) {
      this.shelf.set(null);
    }
    this.notice.set(null);
    this.missing.set(false);
    this.phase.set(this.shelf() ? 'refreshing' : 'loading');
    this.subscription = this.api.getKeepsakes(day).subscribe({
      next: body => this.publish(body, owner, day, epoch),
      error: () => this.fail(owner, day, epoch),
    });
  }

  private publish(body: KeepsakeShelf, owner: number, day: string | null, epoch: number): void {
    if (!this.alive || epoch !== this.epoch || this.ownerId() !== owner || this.activeDay() !== day) return;
    this.shelf.set(body);
    this.phase.set('ready');
    this.notice.set(null);
  }

  private fail(owner: number, day: string | null, epoch: number): void {
    if (!this.alive || epoch !== this.epoch || this.ownerId() !== owner || this.activeDay() !== day) return;
    if (this.shelf() && this.shelf()?.on === day) {
      this.phase.set('ready');
      this.notice.set('This refresh failed. The shelf still shows the last records.');
      return;
    }
    this.phase.set('unavailable');
    this.notice.set(null);
  }
}
