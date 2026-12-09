import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UiButtonComponent } from '@vivek/ui';
import { financeVaultPresent } from '../../../../finance/frontend/src/public-api';
import { PhotoConnectionService, type PhotoMonths } from '../platform/photo-connection.service';
import { DayPhotosComponent } from './day-photos.component';

@Component({
  selector: 'app-photos-page',
  imports: [DatePipe, RouterLink, UiButtonComponent, DayPhotosComponent],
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
  protected readonly index = computed(() => {
    const months = this.timeline()?.months ?? [];
    return Math.max(0, months.indexOf(this.params().get('month') ?? ''));
  });
  protected readonly selected = computed(() => this.timeline()?.months[this.index()] ?? null);
  protected readonly vaultPresent = financeVaultPresent;
  protected readonly unlockParams = computed(() => {
    const month = this.params().get('month');
    const query = month ? '?' + new URLSearchParams({ month }).toString() : '';
    return { next: '/pixels/photos' + query };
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

  protected select(month: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { month } });
  }
}
