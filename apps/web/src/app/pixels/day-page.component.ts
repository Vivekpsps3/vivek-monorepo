import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, type ParamMap } from '@angular/router';
import { todayIsoDate } from '@vivek/browser';
import { ReturnContext, ReturnLinkDirective, UiStateComponent, isReturnTarget, returnPath, type HubCardState } from '@vivek/ui';
import { legacyReturnLabel } from '../platform/date-visit';
import { KeepsakeShelfComponent } from '../town/keepsake-shelf.component';
import { DayDetailComponent } from './day-detail.component';
import { ExactDateComponent } from './exact-date.component';
import { dayOriginPath, parseDayQuery, type DayQuery } from './day-route';
import { PixelsDataService } from './pixels-data.service';
import { withoutFinance, yearScreenState } from './pixels-model';
import type { DayFactsStatus, PixelDayFacts, PixelsSnapshot } from './pixels.types';

/** The existing Town shelf reader's dated response. */
export type DatedKeepsakes = NonNullable<ReturnType<KeepsakeShelfComponent['shelf']>>;

@Component({
  selector: 'app-pixels-day',
  standalone: true,
  imports: [DayDetailComponent, ExactDateComponent, KeepsakeShelfComponent, ReturnLinkDirective, UiStateComponent],
  templateUrl: './day-page.component.html',
  styleUrl: './pixels.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayPageComponent {
  private readonly data = inject(PixelsDataService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly context = inject(ReturnContext);
  private readonly destroyRef = inject(DestroyRef);

  readonly today = todayIsoDate();
  readonly notice = signal<string | null>(null);
  readonly query = signal<DayQuery | null>(null);
  readonly returnTo = signal<string | null>(null);
  readonly returnLabel = computed(() => legacyReturnLabel(this.returnTo() ?? ''));
  private readonly phase = signal<HubCardState>('loading');
  readonly snapshot = signal<PixelsSnapshot | null>(null);
  readonly facts = signal<PixelDayFacts | null>(null);
  readonly factsStatus = signal<DayFactsStatus>('idle');

  private requestId = 0;
  private dayRequest = 0;
  private loadedDate: string | null = null;

  protected unlockSource(): string {
    return returnPath(this.router.url) ?? '/pixels/day';
  }

  readonly screen = computed(() => yearScreenState(this.snapshot(), this.phase(), this.today));
  readonly readySnapshot = computed(() => {
    const screen = this.screen();
    const snapshot = this.snapshot();
    if (!snapshot || (screen !== 'ready' && screen !== 'stale')) return null;
    return snapshot;
  });
  readonly selectedDay = computed(() => {
    const snapshot = this.readySnapshot();
    const date = this.query()?.date;
    if (!snapshot || !date) return null;
    return snapshot.days.find(item => item.date === date) ?? null;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.requestId += 1;
      this.dayRequest += 1;
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.returnTo.set(this.legacyReturn(params));
      const parsed = this.readQuery(params);
      const next = parsed.query;
      const previous = this.query()?.date ?? null;
      this.notice.set(parsed.notice);
      this.query.set(next);
      if (!next) {
        this.requestId += 1;
        this.dayRequest += 1;
        this.loadedDate = null;
        this.snapshot.set(null);
        this.facts.set(null);
        this.factsStatus.set('idle');
        this.phase.set('empty');
        return;
      }
      if (previous !== next.date) {
        this.snapshot.set(null);
        this.facts.set(null);
        this.phase.set('loading');
        this.loadedDate = null;
      }
      this.load();
      this.loadFacts(next.date);
    });
    this.data.financeCleared$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.snapshot.update(current => current ? withoutFinance(current, this.today) : current);
      this.loadedDate = null;
      this.load(true);
      this.loadFacts(this.query()?.date ?? null);
    });
    this.data.userChanged$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.snapshot.set(null);
      this.phase.set('loading');
      this.loadedDate = null;
      this.load(true);
      this.loadFacts(this.query()?.date ?? null);
    });
  }

  private readQuery(params: ParamMap, date = params.get('date')) {
    return parseDayQuery({
      date,
      from: params.get('from'),
      year: params.get('year'),
      span: params.get('span'),
    });
  }

  protected showDay(date: string): void {
    const { query } = this.readQuery(this.route.snapshot.queryParamMap, date);
    if (!query) return;
    void this.router.navigate(['/pixels/day'], { queryParams: { ...query, next: this.returnTo() } });
  }

  leave(): void {
    if (this.context.back(this.router.url)) return;
    const query = this.query();
    void this.router.navigateByUrl(query ? dayOriginPath(query) : '/pixels');
  }

  reload(): void {
    this.loadedDate = null;
    this.load(true);
    this.loadFacts(this.query()?.date ?? null);
  }

  protected reloadFacts(): void {
    this.loadFacts(this.query()?.date ?? null);
  }

  private legacyReturn(params: ParamMap): string | null {
    const values = params.getAll('next');
    if (values.length !== 1) return null;
    const raw = values[0].trim();
    if (!raw) return null;
    const path = returnPath(raw.split('#')[0] ?? '');
    return path && isReturnTarget(path) ? path : null;
  }

  private loadFacts(date: string | null): void {
    const requestId = ++this.dayRequest;
    if (!date) {
      this.facts.set(null);
      this.factsStatus.set('idle');
      return;
    }
    this.facts.set(null);
    this.factsStatus.set('loading');
    void this.data.loadDay(date).then(result => {
      if (requestId !== this.dayRequest || this.query()?.date !== date) return;
      if (result.status === 'ready') {
        if (result.facts.date !== date) return;
        this.facts.set(result.facts);
        this.factsStatus.set('ready');
        return;
      }
      if (result.status === 'dropped') return;
      this.facts.set(null);
      this.factsStatus.set(result.status);
    });
  }

  private load(force = false): void {
    const query = this.query();
    if (!query) return;
    const date = query.date;
    if (!force && this.loadedDate === date && this.snapshot()) return;
    this.loadedDate = date;
    const requestId = ++this.requestId;
    const current = this.snapshot();
    if (current?.from === date) this.phase.set('stale');
    else if (!this.snapshot()) this.phase.set('loading');
    void this.data.load({
      from: date,
      to: date,
      profile: false,
      includeTrips: true,
      today: this.today,
    }).then(result => {
      if (requestId !== this.requestId || this.query()?.date !== date) return;
      if (result.status === 'dropped') return;
      if (result.status === 'ready') {
        this.snapshot.set(result.snapshot);
        this.phase.set('ready');
        return;
      }
      this.phase.set(result.status);
    });
  }
}
