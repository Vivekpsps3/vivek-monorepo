import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink, type UrlTree } from '@angular/router';
import { ReturnContext, ReturnLinkDirective, dayActivities, vaultReturnQuery } from '@vivek/ui';
import { pixelsDayActivityPath } from '../../../../finance/frontend/src/public-api';
import { calendarSpans, compactMemoryPreview, type CalendarSpans, type CompactMemoryPreview } from './atlas';
import type { DatedKeepsakes } from './day-page.component';
import { buildDayMemory, type DayMemory, type MemoryRecord } from './day-memory';
import { DayNotesComponent } from './day-notes.component';
import { DayPhotosComponent } from './day-photos.component';
import { MemoryPreviewComponent } from './memory-preview.component';
import { townVisitQuery, type DateSelection } from '../platform/date-visit';
import { dayOriginPath, daySearch, type DayQuery } from './day-route';
import { isIsoDate } from './pixels-dates';
import { dayScoreVector } from './pixels-model';
import type {
  DayFactsStatus,
  FinanceJoinStatus,
  PixelAnnotation,
  PixelDayFacts,
  PixelDayView,
} from './pixels.types';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** Weekday, month, day, and year in UTC so the host timezone cannot shift the day. */
export function formatDayHeading(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const [year, month, day] = iso.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${MONTHS[month - 1]} ${day}, ${year}`;
}

@Component({
  selector: 'app-day-detail',
  standalone: true,
  imports: [DayNotesComponent, DayPhotosComponent, MemoryPreviewComponent, ReturnLinkDirective, RouterLink],
  templateUrl: './day-detail.component.html',
  styleUrls: ['./pixels.css', './atlas.css', './day-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayDetailComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly context = inject(ReturnContext);
  protected readonly returnQuery = vaultReturnQuery;
  private readonly router = inject(Router);
  private focusTimers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    effect(() => {
      const ids = (this.facts()?.annotations ?? []).map(item => item.id).join(',');
      const previous = this.shownAnnotations;
      this.shownAnnotations = ids;
      if (!previous || previous === ids) return;
      const removed = previous.split(',').some(id => id !== '' && !ids.split(',').includes(id));
      if (!removed || this.pageMode()) return;
      queueMicrotask(() => {
        this.host.nativeElement.querySelector<HTMLElement>('#day-learning-heading')?.focus();
      });
    });
  }

  day = input<PixelDayView | null>(null);
  financeStatus = input<FinanceJoinStatus>('locked');
  today = input('');
  phone = input(false);
  pageMode = input(false);
  /** Year atlas shows a text preview. The day page keeps the full slots. */
  compact = input(false);
  originView = input<'year' | 'life'>('year');
  originYear = input('');
  originSpan = input<string | null>(null);
  unlockSource = input('/pixels');
  facts = input<PixelDayFacts | null>(null);
  shelf = input<DatedKeepsakes | null>(null);
  keepsakesUnavailable = input(false);
  factsStatus = input<DayFactsStatus>('idle');
  annotationError = input<string | null>(null);
  draftEpoch = input(0);
  mutating = input(false);
  closed = output<void>();
  retryFacts = output<void>();
  retryKeepsakes = output<void>();
  archive = output<number>();
  remove = output<number>();
  redate = output<{ conceptId: number; understoodOn: string }>();

  protected readonly scoreVector = computed(() => {
    const day = this.day();
    return day ? dayScoreVector(day) : '';
  });
  protected readonly drafts = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly annotationCoverage = computed(() => {
    const coverage = this.facts()?.coverage.concepts;
    if (!coverage) {
      if (this.factsStatus() === 'expired') return 'Sign in again to load learning annotations.';
      if (this.factsStatus() === 'unavailable') return 'Learning annotations are unavailable.';
      return 'Learning annotations are loading.';
    }
    if (coverage.status === 'absent') return 'Learning annotations are not set up.';
    if (coverage.status === 'unavailable') return 'Learning annotations are unavailable.';
    if (coverage.total === 0) return 'No learning annotation on this day.';
    return coverage.truncated ? `Showing ${coverage.included} of ${coverage.total} learning annotations.` : '';
  });
  protected readonly noRecords = computed(() => {
    const facts = this.facts();
    const shelf = this.shelf();
    return !!facts && !!shelf && facts.facts.length === 0 && facts.annotations.length === 0
      && Object.values(facts.coverage).every(source => source.status !== 'unavailable' && source.total === 0)
      && shelf.media.status !== 'unavailable' && shelf.media.total === 0
      && shelf.travel.status !== 'unavailable' && shelf.travel.souvenirs.total === 0;
  });
  protected readonly keepsakeNotices = computed(() => {
    const shelf = this.shelf();
    if (!shelf) return [];
    const notices = [];
    if (shelf.media.status === 'unavailable') notices.push('Media completions are unavailable.');
    if (shelf.media.truncated) notices.push(`Showing ${shelf.media.included} of ${shelf.media.total} Media completions.`);
    if (shelf.travel.status === 'unavailable') notices.push('Town trip credits are unavailable.');
    const credits = shelf.travel.souvenirs;
    if (credits.truncated) notices.push(`Showing ${credits.included} of ${credits.total} Town trip credits.`);
    return notices;
  });
  private shownAnnotations = '';

  protected readonly coordinates = computed((): DayQuery | null => {
    const day = this.day();
    if (!day) return null;
    const from = this.originView() === 'life' ? 'life' : 'year';
    const yearText = this.originYear().trim();
    const year = /^(?!0+$)\d{1,4}$/.test(yearText) ? yearText : day.date.slice(0, 4);
    const spanText = this.originSpan();
    const span = from === 'life' && spanText && isIsoDate(spanText) ? spanText : null;
    return { date: day.date, from, year, span };
  });

  protected readonly memory = computed((): DayMemory | null => {
    const day = this.day();
    if (!day) return null;
    return buildDayMemory({
      day,
      financeStatus: this.financeStatus(),
      facts: this.facts(),
      factsStatus: this.factsStatus(),
      shelf: this.shelf(),
    });
  });
  protected readonly spans = computed((): CalendarSpans | null => {
    const day = this.day();
    return day ? calendarSpans(day.date) : null;
  });

  readonly detail = computed(() => {
    const day = this.day();
    if (!day) return null;
    const activities = dayActivities(day.channels);
    const level = day.level;
    return {
      heading: formatDayHeading(day.date),
      level,
      levelClass: level >= 1 && level <= 4 ? `pixel swatch l${level}` : 'pixel swatch',
      activityLabel: activities === 1 ? '1 activity' : `${activities} activities`,
      isToday: this.today() !== '' && day.date === this.today(),
      activityLink: this.router.parseUrl(pixelsDayActivityPath(day.date)),
    };
  });
  protected readonly preview = computed((): CompactMemoryPreview | null => {
    if (!this.compact()) return null;
    const day = this.day();
    const memory = this.memory();
    const detail = this.detail();
    if (!day || !memory || !detail) return null;
    return compactMemoryPreview({
      memory,
      activityLabel: detail.activityLabel,
      annotations: this.factsStatus() === 'ready' ? (this.facts()?.annotations.length ?? 0) : 0,
      future: day.future,
      includeConnectors: false,
    });
  });

  ngAfterViewInit(): void {
    this.focusClose();
  }

  ngOnDestroy(): void {
    this.cancelFocus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.day()) this.close();
  }

  close(): void {
    this.cancelFocus();
    this.closed.emit();
  }

  protected dayParams(): Record<string, string> | null {
    const query = this.coordinates();
    if (!query) return null;
    const params: Record<string, string> = { date: query.date, from: query.from, year: query.year };
    if (query.span) params['span'] = query.span;
    return params;
  }

  protected openState(): Record<string, unknown> {
    const query = this.coordinates();
    return query ? this.context.link(`/pixels/day?${daySearch(query)}`) : {};
  }

  protected sourceLink(record: MemoryRecord): UrlTree | null {
    if (!record.href) return null;
    if (this.pageMode() && record.id.startsWith('habit_checkin:')) {
      return this.router.createUrlTree(['/town'], {
        queryParams: this.townVisit(),
        fragment: `checkin-${record.id.slice('habit_checkin:'.length)}`,
      });
    }
    const href = record.href.endsWith('/') ? record.href.slice(0, -1) : record.href;
    const link = this.router.parseUrl(href);
    if (this.pageMode() && record.href.startsWith('/travel/trips/') && !link.queryParams['day']) {
      link.queryParams = { day: record.date };
    }
    return link;
  }

  protected actionLabel(record: MemoryRecord): string {
    return record.action.split(' · ', 1)[0] ?? record.action;
  }

  protected originPath(): string {
    const query = this.coordinates();
    return query ? dayOriginPath(query) : '/pixels';
  }

  protected townVisit(): Record<string, string> | null {
    const query = this.coordinates();
    if (!query) return null;
    const selection: DateSelection = query.from === 'life' && query.span
      ? { kind: 'life', span: query.span, day: query.date }
      : { kind: 'year', year: query.year, day: query.date };
    return townVisitQuery(selection);
  }

  protected backLabel(): string {
    const query = this.coordinates();
    if (!query) return 'Back';
    if (query.from === 'life' && query.span) return `Back to week of ${formatDayHeading(query.span)}`;
    return `Back to ${query.year}`;
  }

  protected draftValue(id: string): string {
    return this.drafts().get(this.draftKey(id)) ?? '';
  }

  protected onDraft(id: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const value = target.value;
    const key = this.draftKey(id);
    this.drafts.update(current => {
      const next = new Map(current);
      next.set(key, value);
      return next;
    });
  }

  protected submitRedate(event: Event, annotation: PixelAnnotation): void {
    event.preventDefault();
    this.redate.emit({
      conceptId: annotation.conceptId,
      understoodOn: this.draftValue(annotation.id),
    });
  }

  /** A lock, owner change, or selected day starts a new draft. The previous text stays out of the field. */
  private draftKey(id: string): string {
    return `${this.draftEpoch()}|${this.day()?.date ?? ''}|${id}`;
  }

  protected redateId(conceptId: number): string {
    return `redate-${conceptId}`;
  }

  private cancelFocus(): void {
    for (const timer of this.focusTimers) clearTimeout(timer);
    this.focusTimers = [];
  }

  private focusClose(): void {
    if (this.pageMode() || !this.phone() || !this.day()) return;
    const focus = () => {
      if (!this.day()) return;
      const button = this.host.nativeElement.querySelector('[data-day-close]');
      if (!(button instanceof HTMLButtonElement)) return;
      const active = this.host.nativeElement.ownerDocument.activeElement;
      if (!this.host.nativeElement.contains(active)) button.focus({ preventScroll: true });
    };
    focus();
    // The shell moves focus to the page heading while this sheet is still mounting.
    this.focusTimers.push(setTimeout(focus, 0), setTimeout(focus, 50));
  }
}
