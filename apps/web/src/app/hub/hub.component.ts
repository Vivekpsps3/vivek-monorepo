import type { PortfolioAccount, PositionHighlight } from '../../../../finance/frontend/src/public-api';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, Injector, NgZone, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { UiStateComponent, returnPath } from '@vivek/ui';
import { formatDateRange, isoDateInZone, browserTimeZone, todayIsoDate } from '@vivek/browser';
import { SessionService as AuthService } from '../platform/session.service';
import { bindLockNotices, financeVaultPresent, lockFinance } from '../../../../finance/frontend/src/public-api';
import { NetWorth } from '../../../../finance/frontend/src/public-api';
import { MoneyPipe, UiPageHeaderComponent, UiButtonComponent } from '@vivek/ui';
import {
  decodeHubHabits,
  decodeTownSummary,
  decodeTravelSummary,
  type HubHabit,
  type MediaItem,
  type MediaSummary,
  type MediaHubSummary,
  type TravelEvent,
  type TravelSummary,
  type TravelTrip,
} from './hub-decode';
import {
  fetchHubMedia,
  travelSummaryUrl,
  fetchHubSummary,
  settleHubCard,
  townHabitsUrl,
  townSummaryUrl,
  type HubCardState,
} from './hub-load';
import { shoreLight, type ShoreLight } from './hub-light';
import { townIsEmpty, townStreakText, type TownSummary } from './town-hub-card';
import {
  journalKindLabel,
  mediaReleaseLabel,
} from './hub-summary';
import { HubDestinationsComponent } from './hub-destinations.component';
import { HubHabitsComponent } from './hub-habits.component';
import { QuickAddComponent } from './quick-add.component';
import { UpNextComponent } from './up-next/up-next.component';
import { hubGreeting, rowDateLabel, shiftDay, upNextRows, type AgendaSource } from './up-next/up-next';
import { NextEpisodeButtonComponent, NextEpisodeUndoService, type NextResult } from '../../../../media/frontend/src/public-api';

interface FinanceView {
  status: 'locked' | 'ready' | 'unavailable' | 'expired' | 'cancelled';
  billsDueThisWeek?: number;
  snapshot?: {
    netWorth: NetWorth;
    accounts: PortfolioAccount[];
    positions: PositionHighlight[];
    freshness: string;
    cashOverlap: boolean;
    counts?: { accounts: number; holdings: number; debts: number };
  };
}

@Component({
  selector: 'app-hub',
  standalone: true,
  imports: [
    MoneyPipe,
    UiButtonComponent,
    UpNextComponent,
    QuickAddComponent,
    HubDestinationsComponent,
    HubHabitsComponent,
    NextEpisodeButtonComponent,
    RouterLink,
    UiPageHeaderComponent,
    UiStateComponent,
  ],
  templateUrl: './hub.component.html',
  styleUrl: './hub.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubComponent implements OnInit {
  @ViewChild(QuickAddComponent) private quickAdd?: QuickAddComponent;
  onWorkspaceShortcut(event: KeyboardEvent): void { this.quickAdd?.onWorkspaceShortcut(event); }

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  protected readonly viewTick = signal(0);
  private readonly destroyRef = inject(DestroyRef);
  private readonly episodeUndo = inject(NextEpisodeUndoService);

  name = '';
  billsDueThisWeek: number | null = null;
  readonly today = new Date();
  private readonly browserTodayIso = todayIsoDate();
  /** Edition day follows Town’s civil day when the summary is present. */
  get todayIso(): string {
    return this.town?.today ?? this.browserTodayIso;
  }
  /** Hold the edition date until Town answers so the first paint cannot use the viewer clock. */
  get editionReady(): boolean {
    return this.townState !== 'loading' || !!this.town;
  }
  get yesterdayIso(): string {
    return shiftDay(this.todayIso, -1);
  }
  /** Habit writes wait for Town’s civil day so a browser date cannot land outside the fixture window. */
  get habitDay(): string | null {
    return this.town?.today ?? null;
  }
  get dateLabel(): string {
    if (!this.editionReady) return 'Checking dates…';
    const date = new Date(this.todayIso + 'T12:00:00');
    return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  }
  readonly shore: ShoreLight = shoreLight(this.today.getHours());
  get weekDays(): string[] {
    return Array.from({ length: 7 }, (_, index) => shiftDay(this.todayIso, index - 3));
  }
  expanded = false;
  windowStart = todayIsoDate();
  windowEnd = shiftDay(this.windowStart, 13);
  agendaDate = this.todayIso;
  focusAgendaDate = false;
  agendaSources: readonly AgendaSource[] = ['travel', 'media'];
  unlockTarget = '/hub';
  private viewInitialized = false;

  weekDayLabel(iso: string): string {
    return `${this.weekDayNumber(iso)} ${this.weekDayShort(iso)}`;
  }

  weekDayNumber(iso: string): string {
    return String(new Date(iso + 'T12:00:00').getDate());
  }

  weekDayShort(iso: string): string {
    return new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' });
  }

  weekDayName(iso: string): string {
    const date = new Date(iso + 'T12:00:00');
    const label = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    const visible = this.weekDayLabel(iso);
    if (iso === this.todayIso) return `${visible}, ${label}, today`;
    if (iso === this.yesterdayIso) return `${visible}, ${label}, yesterday`;
    return `${visible}, ${label}`;
  }

  agendaQuery(date: string): Record<string, string> {
    const query: Record<string, string> = { date };
    if (this.agendaSources.length !== 2) query['sources'] = this.agendaSources.join(',');
    return query;
  }

  changeAgendaWindow(start: string): void {
    void this.router.navigate(['/hub/agenda'], { queryParams: { date: start, sources: this.agendaSources.join(',') } });
  }

  changeAgendaSources(sources: readonly AgendaSource[]): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sources: sources.length === 2 ? null : sources.join(',') },
      queryParamsHandling: 'merge',
    });
  }

  private syncAgenda(): void {
    this.unlockTarget = returnPath(this.router.url) ?? '/hub';
    const expanded = this.router.url.split('?')[0] === '/hub/agenda';
    const params = this.route.snapshot?.queryParamMap;
    const date = params?.get('date');
    const valid = date && Number(date.slice(0, 4)) >= 1000 && Number(date.slice(0, 4)) <= 3000 && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))
      && new Date(date + 'T12:00:00Z').toISOString().slice(0, 10) === date;
    const selectedDate = valid ? date : todayIsoDate();
    const start = expanded ? `${selectedDate.slice(0, 7)}-01` : todayIsoDate();
    const nextMonth = new Date(start + 'T12:00:00');
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const end = expanded ? shiftDay(`${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`, -1) : shiftDay(start, 13);
    const changed = start !== this.windowStart || end !== this.windowEnd;
    this.expanded = expanded;
    this.windowStart = start;
    this.windowEnd = end;
    this.agendaDate = selectedDate;
    this.focusAgendaDate = expanded && Boolean(valid);
    const selected = params?.get('sources');
    this.agendaSources = selected == null ? ['travel', 'media'] : (['travel', 'media'] as const).filter(source => selected.split(',').includes(source));
    if (changed && this.viewInitialized) {
      this.travelCtrl?.abort();
      this.travel = null;
      void this.loadTravel();
      void this.loadMedia(true);
    }
    this.cdr.markForCheck();
  }

  financeState: HubCardState = 'locked';
  netWorth: NetWorth | null = null;
  financeUpdatedAt: number | null = null;
  accounts: PortfolioAccount[] = [];
  positions: PositionHighlight[] = [];
  freshness = '';
  cashOverlap = false;
  financePending = false;

  travelState: HubCardState = 'loading';
  travel: TravelSummary | null = null;
  get trip(): TravelTrip | null { return this.travel?.next_trip ?? null; }

  /** Failure stays visible. An empty trip card repeats the Trips shortcut. */
  get showTrip(): boolean {
    return this.travelState === 'loading'
      || this.travelState === 'unavailable'
      || this.travelState === 'stale'
      || this.travelState === 'expired'
      || this.trip != null;
  }

  /** Phone leads with the next departure or Up next once those sources have work. */
  get leadAgenda(): boolean {
    if (this.travelState === 'loading' || this.mediaState === 'loading') return true;
    return this.trip != null || this.upNextCount > 0;
  }

  /** Continuation only. Dated releases already appear in Up next. */
  get showContinuation(): boolean {
    if (this.mediaState === 'loading' || this.mediaState === 'unavailable' || this.mediaState === 'stale' || this.mediaState === 'expired') return true;
    const media = this.media;
    if (!media) return false;
    return media.currently.length > 0 || media.upcoming.length > 0 || media.recent_reviews.length > 0 || media.next_episodes.length > 0;
  }

  /** A small preview when the town has habits. Empty setup stays on the Town shortcut. */
  get showTown(): boolean {
    if (this.townState === 'loading' || this.townState === 'unavailable' || this.townState === 'stale' || this.townState === 'expired') return true;
    return this.town != null && !townIsEmpty(this.town);
  }

  get sourcesAnswered(): boolean {
    const settled = (state: HubCardState) => state === 'ready' || state === 'empty';
    return settled(this.travelState) && settled(this.mediaState);
  }

  get freeDayCopy(): string | null {
    if (!this.sourcesAnswered || this.travel?.next_trip || this.upNextCount > 0) return null;
    const end = new Date(this.windowEnd + 'T12:00:00');
    return `Nothing scheduled through ${end.toLocaleDateString(undefined, { weekday: 'long' })}`;
  }

  get upNextCount(): number {
    return upNextRows(this.travel?.up_next ?? [], this.media?.calendars ?? [], isoDateInZone(this.today, browserTimeZone()))
      .filter(row => this.agendaSources.includes(row.source)).length;
  }

  get newAccount(): boolean {
    return this.sourcesAnswered && this.townState === 'empty' && this.habitsState === 'empty'
      && !this.travel?.next_trip && this.upNextCount === 0 && !this.showContinuation;
  }

  /** Next saved transport for the current trip. Absent when Travel has no timed leg. */
  get tripLeg(): TravelEvent | null {
    const trip = this.trip;
    if (!trip || !this.travel) return null;
    return this.travel.up_next.find(row => row.kind === 'transport' && row.trip_id === trip.id) ?? null;
  }

  get tripOverdue(): number {
    const trip = this.trip;
    if (!trip || !this.travel) return 0;
    return this.travel.up_next.filter(row => row.overdue && row.trip_id === trip.id).length;
  }

  tripLegWhen(leg: TravelEvent): string {
    return rowDateLabel({ ...leg, key: `travel:${leg.kind}:${leg.id}`, source: 'travel' }, this.today);
  }
  travelPending = false;
  travelUpdatedAt: number | null = null;
  mediaState: HubCardState = 'loading';
  media: MediaHubSummary | null = null;
  mediaPending = false;
  mediaUpdatedAt: number | null = null;
  townState: HubCardState = 'loading';
  town: TownSummary | null = null;
  townPending = false;
  townUpdatedAt: number | null = null;
  habitsState: HubCardState = 'loading';
  habits: HubHabit[] | null = null;
  habitsPending = false;
  habitsUpdatedAt: number | null = null;

  private generation = 0;
  private financeGeneration = 0;
  userId: number | null | undefined = undefined;
  private travelCtrl: AbortController | null = null;
  private mediaCtrl: AbortController | null = null;
  private townCtrl: AbortController | null = null;
  private habitsCtrl: AbortController | null = null;
  private financeCtrl: AbortController | null = null;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    this.destroyRef.onDestroy(bindLockNotices(notice => this.applyExternalLock(notice.tabId)));
  }

  ngOnInit(): void {
    this.syncAgenda();
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event instanceof NavigationEnd) this.syncAgenda();
    });
    this.episodeUndo.restored$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.onMediaNextReload());
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (params.get('settings') === 'account') {
        void this.router.navigateByUrl('/settings/account', { replaceUrl: true });
      }
    });
    this.destroyRef.onDestroy(() => this.cancelSummaries());
    this.auth.user$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(user => {
      this.name = hubGreeting(user?.display_name?.trim() || user?.username || '', this.today.getHours());
      const nextId = user?.id ?? null;
      if (this.userId !== undefined && this.userId !== nextId) {
        this.cancelSummaries();
        this.clearCards();
        this.userId = nextId;
        if (user) {
          void this.loadTravel();
          void this.loadMedia();
          void this.loadTown();
          void this.loadHabits();
          void this.loadFinance();
        } else {
          this.travelState = 'empty';
          this.mediaState = 'empty';
          this.townState = 'empty';
          this.habitsState = 'empty';
          this.financeState = 'locked';
        }
      }
      this.userId = nextId;
      this.cdr.markForCheck();
    });
    void this.loadTravel();
    void this.loadMedia();
    void this.loadTown();
    void this.loadHabits();
    void this.loadFinance();
    this.viewInitialized = true;
  }

  fidelityAccounts(): PortfolioAccount[] {
    return this.accounts.filter(account => account.fidelity);
  }

  otherAccounts(): PortfolioAccount[] {
    return this.accounts.filter(account => !account.fidelity);
  }

  tripWhen(trip: TravelTrip): string {
    if (trip.phase === 'in_progress') return 'Underway';
    if (trip.days_until <= 0) return 'Leaves today';
    if (trip.days_until === 1) return 'Tomorrow';
    return `In ${trip.days_until} days`;
  }

  tripPlace(trip: TravelTrip): string {
    return trip.destination || trip.title;
  }

  readonly formatRange = formatDateRange;

  formatDay(iso: string | null | undefined): string {
    if (!iso) return 'No date';
    const [year, month, day] = iso.split('-').map(Number);
    if (!year || !month || !day) return iso;
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  mediaWhen(item: MediaItem): string {
    return mediaReleaseLabel(item) ?? (item.release_on ? this.formatDay(item.release_on) : 'Upcoming');
  }

  retryTravel(): void {
    if (this.travelPending) return;
    this.travelPending = true;
    void this.loadTravel();
  }

  retryMedia(): void {
    if (this.mediaPending) return;
    this.mediaPending = true;
    void this.loadMedia();
  }

  get nextEpisode(): MediaSummary['next_episodes'][number] | undefined {
    return this.media?.next_episodes.find(row => row.state === 'next') ?? this.media?.next_episodes[0];
  }

  onMediaNextDone(result: NextResult, item: MediaSummary['next_episodes'][number]): void {
    const media = this.media;
    if (!media) return;
    const next = result.next;
    const next_episodes = next
      ? media.next_episodes.map(row =>
          row.entry_id === item.entry_id
            ? {
                ...row,
                episode_id: next.id,
                season: next.season_number,
                episode: next.episode_number,
                title: next.title,
                air_date: next.air_date,
                state: next.released ? 'next' : 'upcoming',
              }
            : row,
        )
      : media.next_episodes.filter(row => row.entry_id !== item.entry_id);
    this.media = { ...media, next_episodes };
    this.onMediaNextReload();
    this.cdr.markForCheck();
    const generation = this.generation;
    requestAnimationFrame(() => {
      if (generation !== this.generation || this.expanded) return;
      const rowLink = this.host.nativeElement.querySelector<HTMLElement>(
        `.next-episode-row a[href="/media/item/${item.entry_id}"]`,
      );
      const heading = this.host.nativeElement.querySelector<HTMLElement>('#media-heading');
      (rowLink ?? heading)?.focus();
    });
  }

  onMediaNextReload(): void {
    this.mediaPending = true;
    void this.loadMedia();
  }

  retryTown(): void {
    if (this.townPending) return;
    this.townPending = true;
    void this.loadTown();
  }

  retryHabits(): void {
    if (this.habitsPending) return;
    this.habitsPending = true;
    void this.loadHabits();
  }

  onHabitsChanged(): void {
    this.townPending = true;
    void this.loadTown();
    this.habitsPending = true;
    void this.loadHabits();
  }

  townStreak(summary: TownSummary): string | null {
    return townStreakText(summary);
  }

  retryFinance(): void {
    if (this.financePending) return;
    this.financePending = true;
    void this.loadFinance();
  }

  kindLabel(kind: string): string {
    return journalKindLabel(kind);
  }

  private refreshView(): void {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.zone.run(() => {
      this.viewTick.update(value => value + 1);
      this.cdr.detectChanges();
    });
    if (active?.isConnected && document.activeElement !== active) active.focus();
  }

  private cancelSummaries(): void {
    this.generation += 1;
    this.travelCtrl?.abort();
    this.mediaCtrl?.abort();
    this.townCtrl?.abort();
    this.habitsCtrl?.abort();
    this.financeCtrl?.abort();
  }

  private clearCards(): void {
    this.travel = null;
    this.media = null;
    this.town = null;
    this.habits = null;
    this.travelPending = false;
    this.mediaPending = false;
    this.townPending = false;
    this.habitsPending = false;
    this.financePending = false;
    this.travelUpdatedAt = null;
    this.mediaUpdatedAt = null;
    this.financeUpdatedAt = null;
    this.townUpdatedAt = null;
    this.habitsUpdatedAt = null;
    this.clearFinanceNumbers();
    this.travelState = 'loading';
    this.mediaState = 'loading';
    this.townState = 'loading';
    this.habitsState = 'loading';
    this.financeState = 'loading';
  }

  private clearFinanceNumbers(): void {
    this.billsDueThisWeek = null;
    this.netWorth = null;
    this.accounts = [];
    this.positions = [];
    this.freshness = '';
    this.cashOverlap = false;
  }

  private async loadTravel(): Promise<void> {
    const generation = this.generation;
    this.travelCtrl?.abort();
    const ctrl = new AbortController();
    this.travelCtrl = ctrl;
    if (!this.travel) this.travelState = 'loading';
    this.cdr.markForCheck();
    try {
      const result = await fetchHubSummary(travelSummaryUrl(this.expanded ? this.windowStart : undefined, this.expanded ? this.windowEnd : undefined), ctrl.signal, decodeTravelSummary);
      if (generation !== this.generation || ctrl.signal.aborted) return;
      const settled = settleHubCard(
        this.travel,
        result,
        travel => travel.next_trip == null && travel.up_next.length === 0,
      );
      if (!settled) return;
      if (settled.state === 'ready' || settled.state === 'empty') this.travelUpdatedAt = Date.now();
      this.travelState = settled.state;
      this.travel = settled.data;
    } finally {
      if (this.travelCtrl === ctrl) this.travelPending = false;
      this.refreshView();
    }
  }

  private async loadMedia(navigation = false): Promise<void> {
    const generation = this.generation;
    this.mediaCtrl?.abort();
    const ctrl = new AbortController();
    this.mediaCtrl = ctrl;
    if (!this.media) this.mediaState = 'loading';
    this.cdr.markForCheck();
    try {
      const previous = navigation && (this.mediaState === 'ready' || this.mediaState === 'empty') ? this.media ?? undefined : undefined;
      if (navigation) { this.media = null; this.mediaState = 'loading'; }
      const result = await fetchHubMedia(this.windowStart, ctrl.signal, undefined, this.windowEnd, previous);
      if (generation !== this.generation || ctrl.signal.aborted) return;
      const settled = settleHubCard(this.media, result, mediaIsEmpty);
      if (!settled) return;
      if (settled.state === 'ready' || settled.state === 'empty') this.mediaUpdatedAt = Date.now();
      this.mediaState = settled.state;
      this.media = settled.data;
    } finally {
      if (this.mediaCtrl === ctrl) this.mediaPending = false;
      this.refreshView();
    }
  }

  private async loadHabits(): Promise<void> {
    const generation = this.generation;
    this.habitsCtrl?.abort();
    const ctrl = new AbortController();
    this.habitsCtrl = ctrl;
    if (!this.habits) this.habitsState = 'loading';
    this.cdr.markForCheck();
    try {
      const result = await fetchHubSummary(townHabitsUrl(), ctrl.signal, decodeHubHabits);
      if (generation !== this.generation || ctrl.signal.aborted) return;
      const settled = settleHubCard(this.habits, result, habits => habits.length === 0);
      if (!settled) return;
      if (settled.state === 'ready' || settled.state === 'empty') this.habitsUpdatedAt = Date.now();
      this.habitsState = settled.state;
      this.habits = settled.data?.slice().sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)) ?? null;
    } finally {
      if (this.habitsCtrl === ctrl) this.habitsPending = false;
      this.refreshView();
    }
  }

  private async loadTown(): Promise<void> {
    const generation = this.generation;
    this.townCtrl?.abort();
    const ctrl = new AbortController();
    this.townCtrl = ctrl;
    if (!this.town) this.townState = 'loading';
    this.cdr.markForCheck();
    try {
      const result = await fetchHubSummary(townSummaryUrl(), ctrl.signal, decodeTownSummary);
      if (generation !== this.generation || ctrl.signal.aborted) return;
      const settled = settleHubCard(this.town, result, townIsEmpty);
      if (!settled) return;
      if (settled.state === 'ready' || settled.state === 'empty') this.townUpdatedAt = Date.now();
      this.townState = settled.state;
      this.town = settled.data;
    } finally {
      if (this.townCtrl === ctrl) this.townPending = false;
      this.refreshView();
    }
  }

  private applyExternalLock(originTabId?: string): void {
    // A second notice after the card is locked must not lock again.
    if (this.financeGeneration > 0 && this.financeState === 'locked') return;
    this.financeGeneration += 1;
    this.financeCtrl?.abort();
    this.clearFinanceNumbers();
    this.financePending = false;
    this.financeState = 'locked';
    this.cdr.detectChanges();
    void lockFinance(this.injector, originTabId);
  }

  private async loadFinance(): Promise<void> {
    const generation = this.generation;
    const financeGeneration = this.financeGeneration;
    this.financeCtrl?.abort();
    const ctrl = new AbortController();
    this.financeCtrl = ctrl;
    const dropped = () => generation !== this.generation || financeGeneration !== this.financeGeneration || ctrl.signal.aborted;
    try {
      if (!financeVaultPresent()) {
        if (dropped()) return;
        this.clearFinanceNumbers();
        this.financeState = 'locked';
        return;
      }
      if (!this.netWorth) this.financeState = 'loading';
      this.cdr.markForCheck();
      const { loadFinanceHubSnapshot } = await import('../../../../finance/frontend/src/public-api');
      if (dropped()) return;
      const result = await loadFinanceHubSnapshot(this.injector, ctrl.signal);
      if (dropped()) return;
      this.applyFinance(result);
    } catch {
      if (dropped()) return;
      this.applyFinance({ status: 'unavailable' });
    } finally {
      if (this.financeCtrl === ctrl) this.financePending = false;
      this.refreshView();
    }
  }

  private applyFinance(result: FinanceView): void {
    if (result.status === 'cancelled') return;
    if (result.status === 'ready' && result.snapshot) {
      const billCount = result.billsDueThisWeek;
      this.billsDueThisWeek = typeof billCount === 'number' && Number.isSafeInteger(billCount) && billCount >= 0 ? billCount : null;
      const counts = result.snapshot.counts;
      if (counts != null && counts.accounts + counts.holdings + counts.debts === 0) {
        const count = this.billsDueThisWeek;
        this.clearFinanceNumbers();
        this.billsDueThisWeek = count;
        this.financeUpdatedAt = Date.now();
        this.financeState = 'empty';
        return;
      }
      this.netWorth = result.snapshot.netWorth;
      this.accounts = result.snapshot.accounts;
      this.positions = result.snapshot.positions;
      this.freshness = result.snapshot.freshness;
      this.cashOverlap = result.snapshot.cashOverlap;
      this.financeUpdatedAt = Date.now();
      this.financeState = 'ready';
      return;
    }
    if (result.status === 'locked') {
      this.clearFinanceNumbers();
      this.financeState = 'locked';
      return;
    }
    if (result.status === 'expired') {
      this.clearFinanceNumbers();
      this.financeState = 'expired';
      return;
    }
    if (this.netWorth || this.billsDueThisWeek !== null) {
      this.financeState = 'stale';
      return;
    }
    this.clearFinanceNumbers();
    this.financeState = 'unavailable';
  }
}

function mediaIsEmpty(media: MediaHubSummary): boolean {
  return !media.currently.length && !media.upcoming.length && !media.recent_reviews.length
    && !media.next_episodes.length && upNextRows([], media.calendars, todayIsoDate()).length === 0;
}
