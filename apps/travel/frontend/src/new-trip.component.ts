import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  computed,
  inject,
  signal,
} from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { filter, merge, take } from "rxjs";
import {
  SESSION_CONTEXT,
  ConfirmService,
  UiDialogComponent,
  UiButtonComponent,
  UiCardComponent,
  UiFieldComponent,
  UiFieldControlDirective,
  UiPageHeaderComponent,
  UiSegmentedComponent,
  type UiSegmentedOption,
} from "@vivek/ui";
import {
  addDays,
  blankRange,
  changeCity,
  confirmSpan,
  defaultTripName,
  guardSpan,
  removeChange,
  saveState,
  segments,
  summaryText,
} from "./composer-model.mjs";
import {
  clearPrivateTripDraft,
  draftRequest,
  settleDraftResponse,
} from "./draft-model.mjs";
import {
  CalendarImportComponent,
  type CalendarImportMemory,
} from "./calendar-import.component";
import {
  FlightStartComponent,
  type FlightStartMemory,
} from "./flight-start.component";
import {
  destinationProposal,
  settleAttach,
  stageStart,
  type AcceptedFlight,
} from "./flight-start.mjs";
import { showDay, showRange } from "./display";
import { PtoDaysComponent } from "./pto-days.component";
import { allocationDraft, defaultAllocation } from "./pto-model.mjs";
import { TransportEditorComponent } from "./transport-editor.component";
import { Trip, travelError } from "./travel.models";
import { dateOrderError, requiredText } from "./validate.mjs";
@Component({
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    UiDialogComponent,
    TransportEditorComponent,
    UiButtonComponent,
    UiCardComponent,
    UiFieldComponent,
    UiFieldControlDirective,
    UiPageHeaderComponent,
    UiSegmentedComponent,
    PtoDaysComponent,
    FlightStartComponent,
    CalendarImportComponent,
  ],
  template: `<main class="page travel-page">
    <ui-page-header
      backLabel="← Trips"
      backLink="/travel"
      title="Plan a trip"
    />
    <div class="trip-start">
      @for (stamp of [startStamp()]; track stamp) {
        <ui-segmented
          label="How should this trip start?"
          [options]="startOptions"
          [value]="mode()"
          (valueChange)="chooseMode($event)"
        />
      }
      <p class="muted" id="trip-start-help">{{ startHelp() }}</p>
    </div>
    @if (mode() === "flight") {
      <travel-flight-start
        [showIntro]="false"
        [memory]="flightDraft"
        [busy]="pending() !== ''"
        (staged)="stageFlight($event)"
        (attach)="attachFlight($event)"
      />
    }
    @if (mode() === "calendar") {
      <travel-calendar-import
        [showIntro]="false"
        [memory]="calendarDraft"
        [busy]="pending() !== ''"
        (leaving)="calendarLeaving()"
      />
    }
    @if (mode() === "manual") {
    <ui-card
      ><form
      class="travel-form soundings-form"
      novalidate
      (ngSubmit)="save()"
      (input)="live()"
      (change)="live()"
    >
        @if (stagedFlightNumber()) {
          <p role="status">
            This flight is on the new trip. The return date is still empty.
            Saving a draft does not charge PTO.
          </p>
        }
        @if (flightProposal(); as proposed) {
          @if (!confirmedDestination) {
            <p>
              Proposed destination {{ proposed.value }}. It is not the trip city
              until you use it.
            </p>
            <ui-button variant="secondary" type="button" (clicked)="confirmDestination()">
              Use proposed destination
            </ui-button>
          } @else {
            <p role="status">
              {{ confirmedDestination }} is the destination. The return date is
              still empty.
            </p>
          }
        }
        <section class="destination-segment">
          <ui-field
            label="Destination city"
            [required]="true"
            [error]="field('city-0')"
          >
            <input
              uiFieldControl
              id="city-0"
              name="city-0"
              required
              maxlength="200"
              [ngModel]="destinationCity()"
              (ngModelChange)="setDestinationCity($event)"
              autocomplete="address-level2"
            />
          </ui-field>
        </section>
        <div class="form-row">
          <ui-field label="Departure date" [required]="true" [error]="field('start')" [hint]="start ? showDay(start) : ''"
            ><input
              uiFieldControl
              required
              type="date"
              name="start"
              [(ngModel)]="start"
              (change)="range()" /></ui-field
          ><ui-field label="Return date" [required]="true" [error]="field('end')" [hint]="end ? showDay(end) : ''"
            ><input
              uiFieldControl
              required
              type="date"
              name="end"
              [(ngModel)]="end"
              [min]="start"
              (change)="range()"
          /></ui-field>
        </div>
        <p role="status">{{ summary(model().start, model().end) }}</p>
        @for (segment of parts(); track segment.key; let index = $index) {
          @if (index > 0) {
          <section class="destination-segment">
            <ui-field
              label="Next destination city"
              [required]="true"
              [error]="field('city-' + index)"
            >
              <input
                uiFieldControl
                [id]="'city-' + index"
                [name]="'city-' + index"
                [attr.name]="'city-' + index"
                required
                maxlength="200"
                [ngModel]="model().cities[segment.key] || ''"
                (ngModelChange)="city(segment.key, $event)"
                autocomplete="address-level2"
              />
            </ui-field>
            <p class="muted">
              {{ showRange(segment.arrive, segment.leave) }}
              · First day here: {{ showDay(segment.arrive) }}
            </p>
            <ui-button
              variant="ghost"
              size="sm"
              type="button"
              (click)="remove(segment.key)"
            >
              Remove destination change
            </ui-button>
          </section>
          }
        }
        @if (model().start && model().end && model().start < model().end) {
          <details>
            <summary>Add destination</summary>
            <p class="muted">Choose the first day at your next destination.</p>
            <ui-field label="Change city on date"
              ><input
                uiFieldControl
                type="date"
                name="changeDate"
                [(ngModel)]="changeDate"
                [min]="next(model().start, 1)"
                [max]="model().end" /></ui-field
            ><ui-button
              variant="ghost"
              type="button"
              [disabled]="
                !changeDate ||
                changeDate <= model().start ||
                changeDate > model().end
              "
              (click)="split()"
            >
              Add destination
            </ui-button>
          </details>
        }
        <p>
          <strong>Trip: {{ name() || "Your next trip" }}</strong>
        </p>
        <details>
          <summary>Rename trip</summary>
          <ui-field label="Trip name (optional)"
            ><input
              uiFieldControl
              name="title"
              maxlength="200"
              [ngModel]="model().tripName"
              (ngModelChange)="rename($event)"
              [placeholder]="name()"
          /></ui-field>
        </details>
        <section class="pto-allocation" aria-labelledby="new-pto-title">
          <h2 id="new-pto-title">Time off</h2>
          <label class="check-label"
            ><input
              type="checkbox"
              name="pto"
              [ngModel]="model().pto"
              (ngModelChange)="pto($event)"
            />Count selected dates as PTO</label
          >
          <p class="muted">
            Weekdays start as Full. Weekends start as None. Turning PTO off
            keeps your choices. Changing the dates keeps the days that still
            overlap.
          </p>
          <div class="button-row">
            <ui-button
              variant="ghost"
              size="sm"
              type="button"
              (click)="weekdays()"
            >
              Select weekdays</ui-button
            ><ui-button
              variant="ghost"
              size="sm"
              type="button"
              (click)="clearPto()"
            >
              Clear PTO
            </ui-button>
          </div>
          <travel-pto-days
            [dates]="dates()"
            [amounts]="charges"
            (picked)="chooseDay($event)"
          />
          <p>{{ total() }} PTO days selected.</p>
        </section>
        @if (transports.length) {
          <section>
            <h2>Transport</h2>
            @for (transport of transports; track $index) {
              <p>
                {{ transport["mode"] }} · {{ transport["depart_place"] }} →
                {{ transport["arrive_place"] }}
                <ui-button
                  variant="ghost"
                  size="sm"
                  type="button"
                  (click)="transports.splice($index, 1)"
                >
                  Remove draft transport
                </ui-button>
              </p>
            }
          </section>
        }
        <ui-button
          variant="ghost"
          size="sm"
          type="button"
          (click)="transportOpen = true"
        >
          Add transport
        </ui-button>
        @if (error()) {
          <p role="alert" class="local-error">{{ error() }}</p>
        }
        @if (notice()) {
          <p role="status">{{ notice() }}</p>
        }
        <p class="muted">
          Save draft keeps a confirmed outbound leg when the return is still
          unknown. It does not add a PTO charge.
        </p>
        <div class="button-row">
          <ui-button
            variant="primary"
            type="submit"
            [disabled]="pending() !== ''"
          >
            {{ pending() === "trip" ? "Saving trip…" : "Save trip" }}</ui-button
          ><ui-button
            variant="secondary"
            type="button"
            [disabled]="pending() !== ''"
            (click)="saveDraft()"
          >
            {{ pending() === "draft" ? "Saving draft…" : "Save draft" }}</ui-button
          ><a routerLink="/travel">Cancel</a>
        </div>
      </form></ui-card
    >
    <ui-dialog
      [open]="transportOpen"
      labelledBy="new-transport-title"
      (closed)="transportOpen = false"
      ><h2 id="new-transport-title" class="visually-hidden">Add transport</h2>
      @if (transportOpen) {
        <travel-transport-editor
          [date]="start"
          (submitted)="transports.push($event); transportOpen = false"
          (cancelled)="transportOpen = false"
        />
      }
    </ui-dialog>
    }
  </main>`,
})
export class NewTripComponent implements AfterViewInit {
  private readonly session = inject(SESSION_CONTEXT);
  private readonly ownerId = this.session.currentUser?.id;
  private get ownsSession(): boolean {
    return !!this.ownerId && this.ownerId === this.session.currentUser?.id;
  }
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmService);
  private readonly host = inject(ElementRef<HTMLElement>);
  @ViewChild(FlightStartComponent) private flightStart?: FlightStartComponent;
  @ViewChild(CalendarImportComponent) private calendarImport?: CalendarImportComponent;
  readonly startOptions: readonly UiSegmentedOption[] = [
    { value: "flight", label: "Flight/date" },
    { value: "calendar", label: "Calendar booking" },
    { value: "manual", label: "Manual" },
  ];
  readonly mode = signal<TripStart | null>("manual");
  /** Bumped to remount the choice control when a settings draft blocks the switch. */
  readonly startStamp = signal(0);
  flightDraft: FlightStartMemory | null = null;
  calendarDraft: CalendarImportMemory | null = null;
  readonly startHelp = computed(() => {
    switch (this.mode()) {
      case "flight":
        return "Enter one flight number and date. Travel proposes the route before anything is saved.";
      case "calendar":
        return "Choose one flight calendar file. Travel shows the leg before it writes. A return and PTO stay untouched.";
      case "manual":
        return "Enter the dates and destination you already know.";
      default:
        return "Choose a flight and date, a calendar booking, or dates you already know.";
    }
  });
  constructor() {
    merge(
      this.session.cleared$,
      this.session.user$.pipe(filter((user) => user?.id !== this.ownerId)),
    )
      .pipe(take(1), takeUntilDestroyed(this.destroy))
      .subscribe(() => this.clearOwned());
    const incoming = this.router.getCurrentNavigation()?.extras?.state?.["terminalFlight"] as
      | AcceptedFlight
      | undefined;
    if (incoming?.ok === true && incoming.end === "") {
      this.mode.set("manual");
      queueMicrotask(() => {
        if (this.sessionActive) this.stageFlight(incoming);
      });
    }
  }
  ngAfterViewInit(): void {
    if (this.mode() === "manual") this.focusNamed("city-0");
  }
  chooseMode(value: string | number | null): void {
    if (value !== "flight" && value !== "calendar" && value !== "manual") return;
    void this.switchMode(value);
  }
  private async switchMode(next: TripStart): Promise<void> {
    if (next === this.mode()) return;
    const flight = this.flightStart;
    if (this.mode() === "flight" && flight?.connectionOpen()) {
      await flight.closeConnection();
      if (flight.connectionOpen()) {
        this.startStamp.update((stamp) => stamp + 1);
        return;
      }
    }
    this.captureActive();
    this.mode.set(next);
    if (next === "manual") queueMicrotask(() => this.focusNamed("city-0"));
  }
  private captureActive(): void {
    if (this.mode() === "flight" && this.flightStart) this.flightDraft = this.flightStart.capture();
    if (this.mode() === "calendar" && this.calendarImport) {
      this.calendarDraft = this.calendarImport.capture();
    }
    if (this.mode() === "manual") this.transportOpen = false;
  }
  readonly model = signal(blankRange());
  readonly fields = signal<Record<string, string>>({});
  private explained = false;
  readonly parts = () => segments(this.model());
  readonly name = () => defaultTripName(this.model());
  readonly summary = summaryText;
  readonly showDay = showDay;
  readonly showRange = showRange;
  readonly next = addDays;
  private readonly startDate = signal("");
  private readonly endDate = signal("");
  get start(): string {
    return this.startDate();
  }
  set start(value: string) {
    this.startDate.set(value);
  }
  get end(): string {
    return this.endDate();
  }
  set end(value: string) {
    this.endDate.set(value);
  }
  changeDate = "";
  charges: Record<string, string> = {};
  transports: Record<string, unknown>[] = [];
  transportOpen = false;
  readonly error = signal("");
  readonly notice = signal("");
  readonly pending = signal<"" | "trip" | "draft" | "attach">("");
  readonly stagedFlightNumber = signal("");
  readonly flightProposal = signal<AcceptedFlight["proposal"]>(null);
  confirmedDestination = "";
  pendingCity = "";
  private stagedStart = "";
  private sessionActive = true;
  private epoch = 0;
  private draftId: number | null = null;
  private draftRevision: number | null = null;
  private savedDraftBody = "";
  field(name: string): string {
    return this.fields()[name] || "";
  }
  live(): void {
    if (this.explained) this.fields.set(this.composerErrors());
  }
  private composerErrors(): Record<string, string> {
    const errors: Record<string, string> = {};
    const missing = "Pick the day you leave and the day you come back.";
    if (!this.start) errors["start"] = missing;
    if (!this.end) errors["end"] = missing;
    const order = dateOrderError(
      this.start,
      this.end,
      "The return date has to be on or after the day you leave.",
    );
    if (order) errors["end"] = order;
    this.parts().forEach((segment, index) => {
      const message = requiredText(
        this.model().cities[segment.key],
        "Name every destination.",
      );
      if (message) errors["city-" + index] = message;
    });
    return errors;
  }
  private focusNamed(name: string): void {
    setTimeout(() => {
      const node = this.host.nativeElement.querySelector(
        `[name="${CSS.escape(name)}"]`,
      );
      if (node instanceof HTMLElement) node.focus();
    });
  }
  private explain(): boolean {
    const errors = this.composerErrors();
    this.fields.set(errors);
    this.explained = true;
    const first = Object.keys(errors)[0];
    if (!first) return false;
    this.focusNamed(first);
    return true;
  }
  private saved = false;
  private attemptKey = "";
  private attemptBody = "";
  private draftAttemptKey = "";
  private draftAttemptBody = "";
  private unfinished(): boolean {
    if (this.saved) return false;
    if (this.mode() === "flight") {
      if (this.flightStart?.unfinished()) return true;
    } else if (this.flightDraft?.dirty) return true;
    if (this.mode() === "calendar") {
      if (this.calendarImport?.unfinished()) return true;
    } else if (this.calendarDraft?.dirty) return true;
    if (!(this.start || this.end || this.transports.length || this.confirmedDestination || this.pendingCity.trim())) return false;
    const built = draftRequest(this.draftSnapshot());
    return !(built.ok && this.savedDraftBody === JSON.stringify(built.body));
  }
  canLeave(): boolean | Promise<boolean> {
    return (
      !this.ownsSession ||
      !this.unfinished() ||
      this.confirm.ask(
        "Leave this trip draft?",
        "This trip has not been saved yet.",
        "Leave draft",
        "Keep planning",
      )
    );
  }
  @HostListener("window:beforeunload", ["$event"])
  unload(event: BeforeUnloadEvent): void {
    if (this.ownsSession && this.unfinished()) {
      event.preventDefault();
      event.returnValue = "";
    }
  }
  private clearOwned(): void {
    this.sessionActive = false;
    this.epoch += 1;
    const cleared = clearPrivateTripDraft();
    this.start = cleared.start;
    this.end = cleared.end;
    this.transports = cleared.transports;
    this.charges = cleared.charges;
    this.changeDate = cleared.changeDate;
    this.model.set(blankRange());
    this.fields.set({});
    this.error.set(cleared.error);
    this.notice.set(cleared.notice);
    this.draftId = cleared.draftId;
    this.draftRevision = cleared.revision;
    this.savedDraftBody = "";
    this.draftAttemptKey = "";
    this.draftAttemptBody = "";
    this.pending.set("");
    this.transportOpen = false;
    this.stagedFlightNumber.set("");
    this.flightProposal.set(null);
    this.confirmedDestination = "";
    this.pendingCity = "";
    this.stagedStart = "";
    this.flightStart?.clear();
    this.calendarImport?.clear();
    this.flightDraft = null;
    this.calendarDraft = null;
    this.mode.set("manual");
  }
  calendarLeaving(): void {
    this.saved = true;
  }
  private draftSnapshot() {
    const parts = this.parts();
    const typed = parts.length
      ? (this.model().cities[parts[0].key] || "").trim()
      : this.pendingCity.trim();
    const destination = typed || this.confirmedDestination.trim() || this.pendingCity.trim();
    return {
      start: this.start,
      end: this.end,
      title: this.model().tripName,
      destination,
      transports: this.transports,
      proposals: destinationProposal(this.flightProposal(), Boolean(destination)),
    };
  }
  private transportPayload(): Record<string, unknown>[] {
    return this.transports.map((row) => {
      const copy = { ...row };
      delete copy["staged"];
      return copy;
    });
  }
  private applyConfirmedCity(next = this.model()) {
    const named = (this.confirmedDestination || this.pendingCity).trim();
    if (!named) return next;
    const parts = segments(next);
    if (!parts.length) return next;
    const key = parts[0].key;
    if ((next.cities[key] || "").trim()) return next;
    return { ...next, cities: { ...next.cities, [key]: named } };
  }
  destinationCity(): string {
    const parts = this.parts();
    if (parts.length) return this.model().cities[parts[0].key] || this.pendingCity;
    return this.pendingCity;
  }
  setDestinationCity(value: string): void {
    this.pendingCity = value;
    const parts = this.parts();
    if (parts.length) this.city(parts[0].key, value);
    else if (this.flightProposal()) this.confirmedDestination = value.trim();
  }
  private responseApplies(epoch: number): boolean {
    return this.sessionActive && epoch === this.epoch;
  }
  async range(): Promise<void> {
    if (this.start && this.end && this.end < this.start) {
      this.live();
      return;
    }
    let next = guardSpan(this.model(), this.start, this.end);
    if (next.pendingSpan) {
      if (
        !(await this.confirm.ask(
          "Change trip dates?",
          "These destinations fall outside the new dates: " +
            next.pendingSpan.dropped
              .map((part) => part.city || part.key)
              .join(", ") +
            ".",
          "Change dates",
          "Keep dates",
        ))
      ) {
        this.start = this.model().start;
        this.end = this.model().end;
        return;
      }
      next = confirmSpan(next);
    }
    this.model.set(this.applyConfirmedCity(next));
    const amounts = { ...this.charges };
    for (const day of this.dates())
      if (amounts[day] === undefined) amounts[day] = defaultAllocation(day);
    this.charges = amounts;
    this.live();
  }
  city(key: string, value: string): void {
    this.model.update((m) => ({ ...m, cities: { ...m.cities, [key]: value } }));
    const parts = this.parts();
    if (parts[0]?.key === key) this.pendingCity = value;
    if (this.flightProposal()) this.confirmedDestination = value.trim();
  }
  rename(value: string): void {
    this.model.update((m) => ({ ...m, tripName: value, nameTouched: true }));
  }
  pto(value: boolean): void {
    this.model.update((m) => ({ ...m, pto: value }));
  }
  split(): void {
    this.model.update((m) => changeCity(m, this.changeDate));
    this.changeDate = "";
  }
  async remove(key: string): Promise<void> {
    if (
      this.model().cities[key]?.trim() &&
      !(await this.confirm.ask(
        "Remove destination change?",
        "The previous city will cover these dates.",
        "Remove change",
        "Keep destination",
      ))
    )
      return;
    this.model.update((m) => removeChange(m, key));
  }
  dates(): string[] {
    const days: string[] = [];
    if (!this.model().start || !this.model().end) return days;
    for (
      let time = Date.parse(this.model().start + "T00:00:00Z"),
        end = Date.parse(this.model().end + "T00:00:00Z");
      time <= end;
      time += 86400000
    )
      days.push(new Date(time).toISOString().slice(0, 10));
    return days;
  }
  chooseDay(choice: { on_date: string; amount: string }): void {
    this.charges = { ...this.charges, [choice.on_date]: choice.amount };
  }
  weekdays(): void {
    const amounts = { ...this.charges };
    for (const day of this.dates()) amounts[day] = defaultAllocation(day);
    this.charges = amounts;
  }
  clearPto(): void {
    const amounts = { ...this.charges };
    for (const day of this.dates()) amounts[day] = "0";
    this.charges = amounts;
  }
  total(): string {
    return allocationDraft(this.dates(), this.charges, this.model().pto).total;
  }
  save(): void {
    if (this.pending() || !this.sessionActive) return;
    if (this.explain()) return;
    const state = saveState(this.model());
    if (!state.ok) {
      this.error.set(state.helper);
      return;
    }
    const payload = {
      title: state.title,
      start_date: this.start,
      end_date: this.end,
      counts_as_pto: this.model().pto,
      stays: state.parts.map((part) => ({
        city: part.city,
        arrive_on: part.arrive,
        leave_on: part.leave,
      })),
      transports: this.transportPayload(),
      pto_dates: allocationDraft(this.dates(), this.charges).payload,
    };
    const encoded = JSON.stringify(payload);
    if (encoded !== this.attemptBody) {
      this.attemptKey = crypto.randomUUID();
      this.attemptBody = encoded;
    }
    const epoch = this.epoch;
    this.pending.set("trip");
    this.error.set("");
    this.http
      .post<Trip>("/travel/api/trips", {
        ...payload,
        client_request_id: this.attemptKey,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (trip) => {
          if (!this.responseApplies(epoch)) return;
          this.saved = true;
          this.pending.set("");
          this.router.navigate(["/travel/trips", trip.id]);
        },
        error: (e) => {
          if (!this.responseApplies(epoch)) return;
          this.error.set(travelError(e));
          this.pending.set("");
        },
      });
  }
  saveDraft(): void {
    if (this.pending() || !this.sessionActive) return;
    const snapshot = this.draftSnapshot();
    const built = draftRequest(snapshot);
    if (!built.ok) {
      this.notice.set("");
      this.error.set(built.helper);
      if (built.field === "start" || built.field === "end") this.focusNamed(built.field);
      return;
    }
    const encoded = JSON.stringify(built.body);
    const creating = this.draftId == null;
    if (creating && encoded !== this.draftAttemptBody) {
      this.draftAttemptKey = crypto.randomUUID();
      this.draftAttemptBody = encoded;
    }
    const epoch = this.epoch;
    this.pending.set("draft");
    this.error.set("");
    const request = creating
      ? this.http.post<DraftSaved>("/travel/api/trip-drafts", {
          ...built.body,
          client_request_id: this.draftAttemptKey,
        })
      : this.http.patch<DraftSaved>(`/travel/api/trip-drafts/${this.draftId}`, {
          ...built.body,
          revision: this.draftRevision,
        });
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (draft) => {
        if (this.pending() === "draft") this.pending.set("");
        const decision = settleDraftResponse({
          epoch,
          currentEpoch: this.epoch,
          sessionActive: this.sessionActive,
          ok: true,
          submitted: snapshot,
          current: this.draftSnapshot(),
        });
        if (!decision.apply) return;
        this.draftId = draft.id;
        this.draftRevision = draft.revision;
        this.savedDraftBody = encoded;
        this.notice.set(decision.notice);
      },
      error: (e) => {
        if (this.pending() === "draft") this.pending.set("");
        const decision = settleDraftResponse({
          epoch,
          currentEpoch: this.epoch,
          sessionActive: this.sessionActive,
          ok: false,
          submitted: snapshot,
          current: this.draftSnapshot(),
        });
        if (!decision.failed) return;
        this.error.set(travelError(e));
      },
    });
  }
  stageFlight(event: AcceptedFlight): void {
    if (this.flightStart) this.flightDraft = this.flightStart.capture();
    const nextStart = stageStart(this.start, this.stagedStart, event.start);
    const previous = this.flightProposal()?.value || "";
    const clearPrevious = Boolean(previous) && this.confirmedDestination === previous;
    this.stagedStart = event.start;
    this.confirmedDestination = "";
    this.start = nextStart;
    this.model.update((current) => {
      const cities = { ...current.cities };
      if (clearPrevious) {
        for (const key of Object.keys(cities)) {
          if (cities[key] === previous) cities[key] = "";
        }
      }
      return { ...current, start: nextStart, awaitingEnd: !current.end, cities };
    });
    this.transports = [
      ...this.transports.filter((row) => row["staged"] !== true),
      { ...event.leg, staged: true },
    ];
    this.flightProposal.set(event.proposal);
    this.stagedFlightNumber.set(event.number);
    this.error.set("");
    if (this.mode() !== "manual") this.mode.set("manual");
  }
  confirmDestination(): void {
    const proposal = this.flightProposal();
    if (!proposal) return;
    this.confirmedDestination = proposal.value;
    this.model.set(this.applyConfirmedCity(this.model()));
  }
  attachFlight(event: { tripId: number; leg: Record<string, unknown>; number: string }): void {
    if (this.pending() || !this.sessionActive) return;
    const epoch = this.epoch;
    const submittedNumber = event.number;
    this.pending.set("attach");
    this.error.set("");
    this.http
      .post<Trip>(`/travel/api/trips/${event.tripId}/transports`, event.leg)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (trip) => {
          if (this.pending() === "attach") this.pending.set("");
          const decision = settleAttach({
            epoch,
            currentEpoch: this.epoch,
            sessionActive: this.sessionActive,
            ok: true,
            submittedNumber,
            currentNumber: this.flightStart?.currentNumber() || submittedNumber,
          });
          if (!decision.apply) return;
          this.saved = true;
          this.router.navigate(["/travel/trips", trip.id]);
        },
        error: (e) => {
          if (this.pending() === "attach") this.pending.set("");
          const decision = settleAttach({
            epoch,
            currentEpoch: this.epoch,
            sessionActive: this.sessionActive,
            ok: false,
            submittedNumber,
            currentNumber: this.flightStart?.currentNumber() || submittedNumber,
          });
          if (!decision.failed) return;
          this.error.set(travelError(e));
        },
      });
  }
}

interface DraftSaved {
  id: number;
  revision: number;
  end_date: string | null;
}

type TripStart = "flight" | "calendar" | "manual";
