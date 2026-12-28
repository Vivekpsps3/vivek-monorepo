import { NgTemplateOutlet } from "@angular/common";
import { Component, DestroyRef, Injector, afterNextRender, inject, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { NavigationStart, Router, RouterLink, Scroll } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Subscription, filter, merge, take } from "rxjs";
import { formatDateRange, formatMoney, formatRelativeDay } from "@vivek/browser";
import { Home, PtoBoard, Trip, travelError } from "./travel.models";
import {
  PAST_PREVIEW,
  acceptListedLoad,
  cardNextAction,
  cardPlaces,
  cardStatus,
  countdownText,
  destinationText,
  isEmpty,
  leadTrip,
  localToday,
  pastPreviewTrips,
  routePrint,
  totals,
} from "./trip-list.mjs";
import { ptoText } from "./trip-header.mjs";
import {
  ReturnContext,
  SESSION_CONTEXT,
  UiButtonComponent,
  UiCardComponent,
  UiPageHeaderComponent,
  UiBadgeComponent,
} from "@vivek/ui";

type HomeTrip = Trip & {
  days_until?: number | null;
  next_action?: string | null;
};

@Component({
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    UiButtonComponent,
    UiCardComponent,
    UiPageHeaderComponent,
    UiBadgeComponent,
  ],
  styleUrl: "./travel.component.css",
  template: `<main class="page travel-page">
    <ui-page-header title="Trips">
      @if (data(); as home) {
        @if (isEmpty(home)) {
          <p>No trips yet. Start with a flight, import a calendar booking or enter dates manually.</p>
        } @else if (!home.in_progress.length && !home.upcoming.length) {
          <p>No upcoming trips.</p>
        }
      }
      <ui-button uiPageActions href="/travel/trips/new" label="Plan a trip" />
    </ui-page-header>
    @if (error()) {
      <p class="local-error" role="alert">{{ error() }}</p>
      <ui-button variant="ghost" (click)="load()">Retry trips</ui-button>
    }
    @if (data(); as home) {
      @let board = leave();
      @if (leaveError()) {
        <section class="time-off" aria-label="Time off">
          <p class="local-error" role="alert">{{ leaveError() }}</p>
          <ui-button variant="ghost" (clicked)="loadLeave()">Retry time off</ui-button>
        </section>
      } @else if (leaveLoading() && !board) {
        <p role="status">Loading time off…</p>
      } @else if (board && (board.buckets.pto || board.buckets.sick)) {
        <section class="time-off" aria-label="Time off">
          <ui-card>
            @if (board.buckets.pto; as pto) {
              <p>
                PTO balance today:
                <strong
                  >{{ pto.balance_today_days }} days · {{ pto.balance_today_hours }} h</strong
                >
              </p>
            }
            @if (board.buckets.sick; as sick) {
              <p>
                Sick balance today:
                <strong
                  >{{ sick.balance_today_days }} days · {{ sick.balance_today_hours }} h</strong
                >
              </p>
            }
            @if (board.buckets.pto && home.next_pto) {
              <p>
                Next trip {{ home.next_pto.title }} uses
                {{ home.next_pto.days }} days · {{ home.next_pto.hours }} h.
                {{ home.next_pto.balance_when_you_leave }} days ·
                {{ home.next_pto.balance_when_you_leave_hours }} h before the trip,
                {{ home.next_pto.leftover_after }} days ·
                {{ home.next_pto.leftover_after_hours }} h after.
              </p>
            }
            @if (!board.buckets.pto) {
              <a routerLink="/travel/pto">Set up PTO</a>
            } @else if (!board.buckets.sick) {
              <a routerLink="/travel/pto">Set up Sick</a>
            }
            <a routerLink="/travel/pto">View forecast</a>
          </ui-card>
        </section>
      }
      @if (home.attention.length) {
        <section>
          <h2>Needs a look</h2>
          @for (item of home.attention; track $index) {
            <p>
              <a [routerLink]="['/travel/trips', item.trip_id]" [state]="listReturn()">{{
                item.trip_title
              }}</a>
              · {{ item.text }}
            </p>
          }
        </section>
      }
      @if (leadTrip(home); as lead) {
        <section class="journey-lead" [attr.aria-labelledby]="'journey-lead-heading'">
          <h2 id="journey-lead-heading">
            {{ lead.phase === "in_progress" ? "Current journey" : "Next journey" }}
          </h2>
          <ng-container
            [ngTemplateOutlet]="postcard"
            [ngTemplateOutletContext]="{ trip: lead, featured: true }"
          />
        </section>
      }
      @for (group of groups(home); track group.title) {
        @if (group.trips.length) {
          <section [attr.aria-labelledby]="group.headingId">
            <h2 [id]="group.headingId">{{ group.title }}</h2>
            <div class="trip-index">
              @for (trip of group.trips; track trip.id) {
                <ng-container
                  [ngTemplateOutlet]="postcard"
                  [ngTemplateOutletContext]="{ trip: trip }"
                />
              }
            </div>
          </section>
        }
      }
      @if (indexPast(home).length) {
        <section aria-labelledby="past-heading">
          <h2 id="past-heading">Past</h2>
          <div class="trip-index" id="past-grid">
            @for (trip of pastPreviewTrips(indexPast(home), pastExpanded(), pastPreview()); track trip.id) {
              <ng-container
                [ngTemplateOutlet]="postcard"
                [ngTemplateOutletContext]="{
                  trip: trip,
                  selected: !leadTrip(home) && trip.id === pastLeadId(home)
                }"
              />
            }
          </div>
          @if (indexPast(home).length > pastPreview()) {
            <ui-button
              variant="ghost"
              size="sm"
              [ariaExpanded]="pastExpanded()"
              ariaControls="past-grid"
              (clicked)="pastExpanded.set(!pastExpanded())"
            >
              {{
                pastExpanded()
                  ? "Show fewer"
                  : "Show all " + indexPast(home).length + " past trips"
              }}
            </ui-button>
          }
        </section>
      }
      @if (board && !board.buckets.pto && !board.buckets.sick) {
        <div class="time-off">
          <a routerLink="/travel/pto">Set up PTO</a>
        </div>
      }
    } @else {
      @if (!error() && !listClosed()) {
        <p role="status">Loading trips…</p>
        <div class="load-skel" aria-hidden="true"><span></span><span></span></div>
      }
    }
    <ng-template #postcard let-trip="trip" let-featured="featured" let-selected="selected">
      <a
        class="trip-card trip-postcard"
        [class.trip-card--lead]="featured"
        [class.trip-card--selected]="featured || selected"
        [id]="'trip-card-' + trip.id"
        [routerLink]="['/travel/trips', trip.id]"
        [state]="listReturn()"
      >
        @if (featured || selected) {
          <span class="soundings-cut trip-cut" aria-hidden="true"></span>
        }
        @if (routePrint(trip); as print) {
          <span class="route-print" [attr.data-kind]="print.kind" aria-hidden="true">
            <svg viewBox="0 0 160 88" focusable="false">
              <rect class="route-sheet" x="0.75" y="0.75" width="158.5" height="86.5" />
              @if (print.kind === "crop") {
                <rect class="route-crop" x="48" y="12" width="64" height="40" />
                <circle
                  class="route-point"
                  [attr.cx]="print.start.x"
                  [attr.cy]="print.start.y"
                  r="3.5"
                />
                <text class="route-label" x="80" y="78" text-anchor="middle">{{
                  print.start.label
                }}</text>
              } @else {
                @if (print.path) {
                  <path class="route-line" [attr.d]="print.path" />
                }
                @for (point of print.points; track point.label + point.lat + point.lng) {
                  <circle
                    class="route-point"
                    [attr.cx]="point.x"
                    [attr.cy]="point.y"
                    r="3.5"
                  />
                }
                <text class="route-label" x="8" y="80" text-anchor="start">{{
                  print.start.label
                }}</text>
                <text class="route-label" x="152" y="14" text-anchor="end">{{
                  print.end.label
                }}</text>
                @if (featured) {
                  <path class="route-cut" [attr.d]="printCut(print.start)" />
                  <rect
                    class="route-mark"
                    [attr.x]="printCutMark(print.start).x"
                    [attr.y]="printCutMark(print.start).y"
                    width="2"
                    height="2"
                  />
                }
              }
            </svg>
            <span class="route-print__ends">{{ print.label }}</span>
          </span>
        } @else {
          <span class="trip-plain">
            <span class="trip-plain__when">{{ formatDateRange(trip.start_date, trip.end_date) }}</span>
            <span class="trip-plain__place">{{ destinationText(trip) }}</span>
          </span>
        }
        @if (cardStatus(trip); as status) {
          <span class="trip-postcard__stamp">{{ status }}</span>
        }
        <span class="trip-postcard__body">
          <span class="trip-card-top">
            @if (chipText(trip); as chip) {
              <ui-badge [variant]="trip.phase === 'in_progress' ? 'success' : 'default'">{{
                chip
              }}</ui-badge>
            }
            @if (trip.pto.conflicts.length) {
              <ui-badge variant="warning">PTO overlaps</ui-badge>
            }
          </span>
          <h3>{{ trip.title }}</h3>
          @if (routePrint(trip)) {
            <p class="trip-card-when">{{ formatDateRange(trip.start_date, trip.end_date) }}</p>
          }
          @if (routePrint(trip) || cardPlaces(trip).length) {
            <ul class="trip-card-places">
              @for (place of cardPlaces(trip); track place.kind + place.label) {
                <li>
                  <span class="place-kind">{{ place.kindLabel }}</span>
                  {{ place.label }}
                </li>
              } @empty {
                <li>No destination saved.</li>
              }
            </ul>
          }
          <p class="muted">{{ ptoText(trip.pto) }}</p>
          @if (totals(trip).length) {
            <p class="trip-card-cost num">{{ totalsText(trip) }}</p>
          }
          @if (cardNextAction(trip); as action) {
            <p class="trip-card-next">
              {{ action }} <span aria-hidden="true">→</span>
            </p>
          }
        </span>
      </a>
    </ng-template>
  </main>`,
})
export class TravelComponent {
  readonly formatDateRange = formatDateRange;
  readonly isEmpty = isEmpty;
  readonly totals = totals;
  readonly pastPreviewTrips = pastPreviewTrips;
  readonly ptoText = ptoText;
  readonly cardPlaces = cardPlaces;
  readonly cardStatus = cardStatus;
  readonly cardNextAction = cardNextAction;
  readonly destinationText = destinationText;
  readonly routePrint = routePrint;
  readonly leadTrip = leadTrip;
  readonly phone = signal(typeof matchMedia === "function" && matchMedia("(max-width: 759px)").matches);
  readonly pastPreview = () => (this.phone() ? 2 : PAST_PREVIEW);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly context = inject(ReturnContext);
  private readonly session = inject(SESSION_CONTEXT, { optional: true });
  private readonly ownerId = this.session?.currentUser?.id;
  private restoredView = this.context.view("/travel");
  private homeEpoch = 0;
  private leaveEpoch = 0;
  private sessionActive = true;
  private homeRequest?: Subscription;
  private leaveRequest?: Subscription;
  readonly data = signal<Home | null>(null);
  readonly error = signal("");
  readonly leave = signal<PtoBoard | null>(null);
  readonly leaveError = signal("");
  readonly leaveLoading = signal(true);
  readonly pastExpanded = signal(false);
  readonly listClosed = signal(false);
  /** Browser-local calendar day (LA-day ruling, #113): never the UTC/server date. */
  readonly today = localToday();
  constructor() {
    if (typeof matchMedia === "function") {
      const query = matchMedia("(max-width: 759px)");
      const onChange = (event: MediaQueryListEvent) => this.phone.set(event.matches);
      query.addEventListener("change", onChange);
      this.destroy.onDestroy(() => query.removeEventListener("change", onChange));
    }
    if (this.session) {
      merge(
        this.session.cleared$,
        this.session.user$.pipe(filter((user) => user?.id !== this.ownerId)),
      )
        .pipe(take(1), takeUntilDestroyed())
        .subscribe(() => this.retireList());
    }
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart && event.navigationTrigger === "imperative") {
        const id = /^\/travel\/trips\/(\d+)(?:[/?#]|$)/.exec(event.url)?.[1] ?? null;
        if (id) this.context.saveView("/travel", id);
      }
      if (event instanceof Scroll) {
        this.restoredView = this.context.view("/travel");
        const home = this.data();
        if (home) this.restoreCardFocus(home);
      }
    });
    this.load();
  }
  listReturn(): Record<string, unknown> {
    return this.context.link("/travel");
  }
  load(): void {
    if (!this.sessionActive) return;
    const epoch = ++this.homeEpoch;
    this.error.set("");
    this.homeRequest?.unsubscribe();
    this.homeRequest = this.http
      .get<Home>("/travel/api/home")
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (d) => {
          if (!this.current(epoch, this.homeEpoch)) return;
          this.data.set(d);
          this.restoreCardFocus(d);
        },
        error: (e) => {
          if (!this.current(epoch, this.homeEpoch)) return;
          this.error.set(travelError(e));
        },
      });
    this.loadLeave();
  }
  loadLeave(): void {
    if (!this.sessionActive) return;
    const epoch = ++this.leaveEpoch;
    this.leaveError.set("");
    this.leaveLoading.set(true);
    this.leaveRequest?.unsubscribe();
    this.leaveRequest = this.http
      .get<PtoBoard>("/travel/api/pto")
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (d) => {
          if (!this.current(epoch, this.leaveEpoch)) return;
          this.leave.set(d);
          this.leaveLoading.set(false);
        },
        error: () => {
          if (!this.current(epoch, this.leaveEpoch)) return;
          this.leave.set(null);
          this.leaveLoading.set(false);
          this.leaveError.set("Couldn't load time off.");
        },
      });
  }
  private current(epoch: number, currentEpoch: number): boolean {
    return acceptListedLoad(epoch, currentEpoch, this.sessionActive);
  }
  private retireList(): void {
    this.sessionActive = false;
    this.homeEpoch += 1;
    this.leaveEpoch += 1;
    this.homeRequest?.unsubscribe();
    this.leaveRequest?.unsubscribe();
    this.data.set(null);
    this.leave.set(null);
    this.error.set("");
    this.leaveError.set("");
    this.listClosed.set(true);
  }
  private restoreCardFocus(home: Home): void {
    const focus = this.restoredView?.focus;
    if (!focus || !this.sessionActive) return;
    const past = this.indexPast(home);
    const shown = pastPreviewTrips(past, this.pastExpanded(), this.pastPreview());
    if (
      past.some((trip) => String(trip.id) === focus) &&
      !shown.some((trip) => String(trip.id) === focus)
    ) {
      this.pastExpanded.set(true);
    }
    const top = this.restoredView?.top ?? 0;
    this.restoredView = null;
    afterNextRender(() => {
      if (this.destroy.destroyed || !this.sessionActive) return;
      document.getElementById("trip-card-" + focus)?.focus({ preventScroll: true });
      window.scrollTo({ top, left: 0, behavior: "instant" });
    }, { injector: this.injector });
  }
  groups(home: Home): {
    title: string;
    headingId: string;
    trips: HomeTrip[];
  }[] {
    const leadId = leadTrip(home)?.id;
    return [
      {
        title: "Away now",
        headingId: "away-heading",
        trips: home.in_progress.filter((trip) => trip.id !== leadId),
      },
      {
        title: "Upcoming",
        headingId: "upcoming-heading",
        trips: home.upcoming.filter((trip) => trip.id !== leadId),
      },
    ];
  }
  indexPast(home: Home): HomeTrip[] {
    const leadId = leadTrip(home)?.id;
    return home.past.filter((trip) => trip.id !== leadId);
  }
  pastLeadId(home: Home): number | null {
    return pastPreviewTrips(this.indexPast(home), this.pastExpanded(), this.pastPreview())[0]?.id ?? null;
  }
  printCut(point: { x: number; y: number }): string {
    const x = Math.min(148, Math.max(12, point.x));
    const y = Math.min(74, Math.max(8, point.y + 8));
    return `M${x - 5} ${y} L${x} ${y + 5} L${x + 5} ${y}`;
  }
  printCutMark(point: { x: number; y: number }): { x: number; y: number } {
    const x = Math.min(148, Math.max(12, point.x));
    const y = Math.min(74, Math.max(8, point.y + 8));
    return { x: x - 1, y: y + 6 };
  }
  chipText(trip: HomeTrip): string {
    return countdownText(trip, this.today) ?? formatRelativeDay(trip.start_date);
  }
  totalsText(trip: HomeTrip): string {
    return totals(trip)
      .map((total) => formatMoney(total.cents, { currency: total.currency }))
      .join(" · ");
  }
}
