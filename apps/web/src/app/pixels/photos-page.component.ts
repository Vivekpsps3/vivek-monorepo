import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UiButtonComponent, UiSegmentedComponent, returnPath } from '@vivek/ui';
import { financeVaultPresent } from '../../../../finance/frontend/src/public-api';
import { PhotoConnectionService, type PhotoMonths } from '../platform/photo-connection.service';
import { DayPhotosComponent } from './day-photos.component';

@Component({
  selector: 'app-photos-page',
  imports: [DatePipe, RouterLink, UiButtonComponent, UiSegmentedComponent, DayPhotosComponent],
  templateUrl: './photos-page.component.html',
  styleUrl: './photos-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotosPageComponent {
  private readonly photos = inject(PhotoConnectionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  private request = 0;

  protected readonly timeline = signal<PhotoMonths | null>(null);
  protected readonly views = [
    { value: 'all', label: 'All' },
    { value: 'year', label: 'Year' },
    { value: 'month', label: 'Month' },
  ];
  protected readonly view = computed(() => {
    const params = this.params();
    return params.has('month') ? 'month' : params.has('year') ? 'year' : 'all';
  });
  protected readonly months = computed(() => this.timeline()?.months ?? []);
  protected readonly choices = computed(() => this.view() === 'year'
    ? [...new Set(this.months().map(month => month.slice(0, 4)))] : this.months());
  protected readonly index = computed(() => Math.max(0, this.choices().indexOf(
    this.params().get(this.view()) ?? '',
  )));
  protected readonly selected = computed(() => this.view() === 'all'
    ? 'all' : this.choices()[this.index()] ?? '');
  protected readonly visibleMonths = computed(() => this.view() === 'all'
    ? this.months() : this.months().filter(month => month.startsWith(this.selected())));
  protected readonly vaultPresent = financeVaultPresent;
  protected readonly unlockParams = computed(() => {
    const view = this.view();
    const value = this.params().get(view);
    const path = value ? '/pixels/photos?' + new URLSearchParams({ [view]: value }) : '/pixels/photos';
    return { next: returnPath(path) ?? '/pixels/photos' };
  });

  constructor() {
    this.photos.changed$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.request += 1;
      this.timeline.set({ state: 'disconnected', months: [] });
      if (this.photos.capability()) void this.load();
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    const ticket = ++this.request;
    this.timeline.set(null);
    const timeline = await this.photos.readMonths();
    if (!this.destroy.destroyed && ticket === this.request) this.timeline.set(timeline);
  }

  protected selectView(view: string | number | null): void {
    if (view === this.view()) return;
    const month = this.view() === 'all' ? this.months()[0] : this.visibleMonths()[0];
    if (view === 'all') this.navigate({});
    else if (month && view === 'year') this.navigate({ year: month.slice(0, 4) });
    else if (month && view === 'month') this.navigate({ month });
  }

  protected select(value: string): void {
    this.navigate({ [this.view()]: value });
  }

  private navigate(queryParams: Record<string, string>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams });
  }
}
