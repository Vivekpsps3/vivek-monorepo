import { restoreBody } from "./restore-model.mjs";
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal,
} from "@angular/core";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { NgTemplateOutlet } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Subscription, filter, finalize, firstValueFrom, merge, take } from "rxjs";
import {
  SESSION_CONTEXT,
  ConfirmService,
  ReturnContext,
  ToastService,
  silentErrorToast,
  UiBadgeComponent,
  UiButtonComponent,
  UiCardComponent,
  UiDialogComponent,
  UiFieldComponent,
  UiFieldControlDirective,
  UiMenuComponent,
  UiMenuItemDirective,
  UiPageHeaderComponent,
} from "@vivek/ui";
import { MapComponent, TravelPlace } from "./map.component";
import { cardPlaces, daysText, nextStop, placeSearchCurrent } from "./trip-list.mjs";
import { PtoDaysComponent } from "./pto-days.component";
import {
  allocationDraft,
  allocationText,
  defaultAllocation,
  overlapSentence,
} from "./pto-model.mjs";
import { TransportEditorComponent } from "./transport-editor.component";
import { TripCostsComponent } from "./trip-costs.component";
import { showDay, showMoney, showRange } from "./display";
import {
  nightsWord,
  ptoText,
  showSubtitle,
  transportWhen,
} from "./trip-header.mjs";
import { formatDateRange, formatDay, formatMoney, fromDollars } from "@vivek/browser";
import { Plan, Stay, Transport, Trip, travelError } from "./travel.models";
import {
  clearItineraryDraft,
  itineraryDayOpen,
  projectItinerary,
  restoredLocalDate,
  settleItineraryWrite,
  type ItineraryEntry,
} from "./calendar-model.mjs";
import { dueParts, isOverdue } from "./reminders.mjs";
import { fieldErrors } from "./validate.mjs";
@Component({
  standalone: true,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    UiBadgeComponent,
    UiButtonComponent,
    UiCardComponent,
    UiDialogComponent,
    UiFieldComponent,
    UiFieldControlDirective,
    UiMenuComponent,
    UiMenuItemDirective,
    UiPageHeaderComponent,
    MapComponent,
    TransportEditorComponent,
    TripCostsComponent,
    PtoDaysComponent,
  ],
  templateUrl: "./trip.component.html",
})
export class TripComponent {
  private readonly injector = inject(Injector);
  readonly showDay = showDay;
  readonly showMoney = showMoney;
  readonly showRange = showRange;
  readonly showSubtitle = showSubtitle;
  readonly ptoText = ptoText;
  readonly daysText = daysText;
  readonly transportWhen = transportWhen;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  // T2's toCents is not on main; fromDollars is main's existing equivalent
  // (the same parser display.showMoney uses), so it is aliased, not copied.
  readonly toCents = fromDollars;

  whenText(trip: Trip): string {
    return (
      formatDateRange(trip.start_date, trip.end_date) +
      " · " +
      nightsWord(trip.nights) +
      " · " +
      ptoText(trip.pto)
    );
  }

  private clockText(time: string): string {
    const [hours, minutes] = time.split(":").map(Number);
    const date = new Date(2020, 0, 1, hours || 0, minutes || 0);
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }

  transportWhenText(transport: Transport): string {
    const when = transportWhen(transport.depart_at, transport.arrive_at);
    let text: string;
    if (when.depart && when.arrive && when.sameDay) {
      text =
        formatDay(when.depart.date) +
        " · " +
        this.clockText(when.depart.time) +
        " → " +
        this.clockText(when.arrive.time);
    } else if (when.depart && when.arrive) {
      text =
        formatDay(when.depart.date) +
        " " +
        this.clockText(when.depart.time) +
        " → " +
        formatDay(when.arrive.date) +
        " " +
        this.clockText(when.arrive.time);
    } else if (when.depart) {
      text =
        formatDay(when.depart.date) +
        " " +
        this.clockText(when.depart.time) +
        " → Arrival not set";
    } else if (when.arrive) {
      text =
        "Departure not set → " +
        formatDay(when.arrive.date) +
        " " +
        this.clockText(when.arrive.time);
    } else {
      text = "Departure not set → Arrival not set";
    }
    if (transport.depart_tz) {
      text += " · " + transport.depart_tz;
      if (transport.arrive_tz && transport.arrive_tz !== transport.depart_tz) {
        text += " · " + transport.arrive_tz;
      }
    }
    return text;
  }

  /** Formatted cost, or "" when the stored cost cannot be parsed (legacy). */
  transportCostText(transport: Transport): string {
    if (!transport.cost) return "";
    const cents = fromDollars(transport.cost);
    if (cents == null) return "";
    try {
      return formatMoney(cents, { currency: transport.currency || "USD" });
    } catch {
      return "";
    }
  }

  parkingLine(parking: Trip["parking"][number]): string {
    const parts = [parking.booked ? "Booked" : "Not booked"];
    if (parking.address) parts.push(parking.address);
    if (parking.cost) {
      const cents = fromDollars(parking.cost);
      if (cents != null) {
        try {
          parts.push(formatMoney(cents, { currency: parking.currency || "USD" }));
        } catch {
          // An unparseable currency leaves the cost off rather than raw.
        }
      }
    }
    return parts.join(" · ");
  }
  private readonly session = inject(SESSION_CONTEXT);
  private readonly ownerId = this.session.currentUser?.id;
  private sessionActive = true;
  private saveEpoch = 0;
  private inflight = 0;
  /** The event that starts a save is not a newer draft. Later keystrokes are. */
  private ignoreDraftEvent = false;
  private get ownsSession(): boolean {
    return this.sessionActive && !!this.ownerId && this.ownerId === this.session.currentUser?.id;
  }
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly returns = inject(ReturnContext);
  private appliedTransport = "";
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private loadingRequest?: Subscription;
  readonly data = signal<Trip | null>(null);
  readonly readState = signal<"loading" | "stalled" | "missing" | "session" | "failed" | "ready">("loading");
  readonly itinerary = computed(() => {
    const trip = this.data();
    return trip ? projectItinerary(trip) : null;
  });
  readonly listedPlaces = computed(() => cardPlaces(this.data()));
  readonly nextStop = computed(() => nextStop(this.data(), this.nowMinute()));
  readonly mapPlaces = computed<TravelPlace[]>(() => {
    const trip = this.data();
    if (!trip) return [];
    const listed = cardPlaces(trip).map((place) => ({
      label: place.label,
      lat: place.lat,
      lng: place.lng,
      kindLabel: place.kindLabel,
    }));
    const plans = trip.days.flatMap((day) =>
      day.items
        .filter((plan) => plan.lat !== null && plan.lng !== null)
        .map((plan) => ({
          label: plan.title,
          lat: plan.lat,
          lng: plan.lng,
          kindLabel: plan.kind === "lodging" ? "Lodging" : "",
        })),
    );
    return [...listed, ...plans];
  });
  readonly error = signal("");
  readonly saving = signal(false);
  readonly fields = signal<Record<string, string>>({});
  private explained = false;
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly message = signal("");
  readonly places = signal<TravelPlace[]>([]);
  readonly placeError = signal("");
  readonly finding = signal(false);
  readonly placeSearched = signal(false);
  private placeRequest?: Subscription;
  id = 0;
  private readonly activeEditor = signal("");
  get editor(): string {
    return this.activeEditor();
  }
  set editor(value: string) {
    this.activeEditor.set(value);
  }
  editingId: number | null = null;
  mapOpen = false;
  phonePane: "list" | "map" = "list";
  selectedStayId: number | null = null;
  copiedAddress = "";
  readonly phone = signal(false);
  @ViewChild(MapComponent) mapView?: MapComponent;
  selectedDay = "";
  rovingDay = "";
  parkingDate = "";
  private parkingStartAt = "";
  private reminderPending = new Map<number, boolean>();
  private loadGeneration = 0;
  private focusAfterLoad = "";
  readonly nowMinute = signal(localNowMinute());

  /** Editor keystrokes invalidate a save. PTO has its own draft snapshot. */
  @HostListener("input", ["$event.target"])
  @HostListener("change", ["$event.target"])
  noteDraftActivity(target: EventTarget | null): void {
    if (this.ignoreDraftEvent || !this.saving()) return;
    if (target instanceof HTMLElement && target.closest(".pto-allocation")) return;
    this.saveEpoch += 1;
  }

  revealChip(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLElement) target.scrollIntoView({ inline: "nearest", block: "nearest" });
  }

  private applyRouteDay(): void {
    const trip = this.data();
    if (!trip) return;
    const day = this.route.snapshot.queryParamMap.get("day") || "";
    const focus = this.focusAfterLoad;
    if (day && trip.days.some((item) => item.on_date === day)) {
      this.selectedDay = day;
      this.rovingDay = day;
      if (focus === day) this.focusAfterLoad = "";
      this.revealDay(day, focus === day);
      return;
    }
    if (!day) this.selectedDay = "";
  }

  /** Bring the named day and its add action into the viewport, under the sticky header. */
  private revealDay(iso: string, focusContent: boolean): void {
    const attempt = () => {
      if (this.destroy.destroyed || !this.sessionActive || this.selectedDay !== iso) return false;
      const node = document.getElementById("itinerary-day-" + iso);
      if (!(node instanceof HTMLElement)) return false;
      if (!this.dayActionVisible(node)) node.scrollIntoView({ block: "start" });
      const rows = node.querySelectorAll("article");
      const tail = rows[rows.length - 1];
      if (tail instanceof HTMLElement && tail.getBoundingClientRect().bottom > window.innerHeight - 1) {
        tail.scrollIntoView({ block: "nearest" });
      }
      if (focusContent && document.activeElement !== node) node.focus();
      return this.dayActionVisible(node);
    };
    afterNextRender(() => {
      if (attempt()) return;
      requestAnimationFrame(() => attempt());
    }, { injector: this.injector });
    setTimeout(() => {
      if (!attempt()) requestAnimationFrame(() => attempt());
    });
  }

  private dayActionVisible(node: HTMLElement): boolean {
    const header = document.querySelector(".suite-header");
    const headerBottom = header instanceof HTMLElement ? header.getBoundingClientRect().bottom : 0;
    const action = node.querySelector(".itinerary-day-add");
    const top = node.getBoundingClientRect().top;
    const bottom = action instanceof HTMLElement
      ? action.getBoundingClientRect().bottom
      : node.getBoundingClientRect().bottom;
    return top >= headerBottom - 1 && bottom <= window.innerHeight + 1;
  }

  stripTabIndex(iso: string, index: number): number {
    const current = this.rovingDay || this.selectedDay;
    if (!current) return index === 0 ? 0 : -1;
    return current === iso ? 0 : -1;
  }

  onStripKey(event: KeyboardEvent): void {
    const key = event.key;
    const moving =
      key === "ArrowLeft" ||
      key === "ArrowRight" ||
      key === "ArrowUp" ||
      key === "ArrowDown" ||
      key === "Home" ||
      key === "End";
    if (!moving && key !== "Enter") return;
    const days = this.itinerary()?.days ?? [];
    if (!days.length) return;
    event.preventDefault();
    const current = this.rovingDay || this.selectedDay || days[0].onDate;
    let index = days.findIndex((day) => day.onDate === current);
    if (index < 0) index = 0;
    if (key === "End") index = days.length - 1;
    else if (key === "Home") index = 0;
    else if (key === "ArrowRight" || key === "ArrowDown") index = Math.min(days.length - 1, index + 1);
    else if (key === "ArrowLeft" || key === "ArrowUp") index = Math.max(0, index - 1);
    const iso = days[index].onDate;
    if (key === "Enter") {
      this.selectDay(iso, true);
      return;
    }
    this.rovingDay = iso;
    document.getElementById("trip-day-" + iso)?.focus();
  }

  selectDay(iso: string, focusContent = false): void {
    const trip = this.data();
    if (!trip?.days.some((day) => day.on_date === iso)) return;
    this.selectedDay = iso;
    this.rovingDay = iso;
    if (this.route.snapshot.queryParamMap.get("day") !== iso) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { day: iso },
        queryParamsHandling: "merge",
        // revealDay owns the scroll. A later router reset would hide the selected day.
        scroll: "manual",
      });
    }
    // An empty day's panel is created by this selection. Focus only after it exists.
    this.revealDay(iso, focusContent);
  }

  cityOn(iso: string): string {
    return this.data()?.days.find((day) => day.on_date === iso)?.city || "";
  }

  mapVisible(): boolean {
    return this.phone() ? this.phonePane === "map" : this.mapOpen;
  }

  showPhonePane(pane: "list" | "map"): void {
    this.phonePane = pane;
    this.mapOpen = pane === "map";
    if (pane === "map") {
      this.refreshMap();
      const stay = this.data()?.stays.find((item) => item.id === this.selectedStayId);
      if (stay) afterNextRender(() => this.selectStay(stay), { injector: this.injector });
    }
  }

  toggleMap(): void {
    if (this.phone()) {
      this.showPhonePane(this.phonePane === "map" ? "list" : "map");
      return;
    }
    this.mapOpen = !this.mapOpen;
    if (this.mapOpen) this.refreshMap();
  }

  selectStay(stay: Stay): void {
    this.selectedStayId = stay.id;
    const places = this.mapPlaces();
    const index = places.findIndex(
      (place) => place.label === stay.city && place.lat === stay.lat && place.lng === stay.lng,
    );
    if (index >= 0 && this.mapVisible()) this.mapView?.show(index, false);
  }

  incomingLeg(stay: Stay): string {
    const trip = this.data();
    if (!trip) return "";
    const city = stay.city.trim().toLowerCase();
    const move = trip.transports.find(
      (item) => String(item.arrive_place || "").trim().toLowerCase() === city,
    );
    if (!move) return "";
    const from = move.depart_place || "Departure";
    const to = move.arrive_place || stay.city;
    return `${from} → ${to}`;
  }

  async copyAddress(address: string): Promise<void> {
    const text = String(address || "").trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copiedAddress = text;
    } catch {
      this.copiedAddress = "";
    }
  }

  private refreshMap(): void {
    afterNextRender(() => this.mapView?.refresh(), { injector: this.injector });
  }

  planFor(entry: ItineraryEntry): Plan | null {
    if (entry.source !== "plan") return null;
    const trip = this.data();
    if (!trip) return null;
    return (
      trip.days.flatMap((day) => day.items).find((plan) => plan.id === entry.id) ||
      trip.outside_plans.find((plan) => plan.id === entry.id) ||
      null
    );
  }

  transportFor(entry: ItineraryEntry): Transport | null {
    if (entry.source !== "transport") return null;
    return this.data()?.transports.find((item) => item.id === entry.id) ?? null;
  }

  parkingFor(entry: ItineraryEntry): Trip["parking"][number] | null {
    if (entry.source !== "parking") return null;
    return this.data()?.parking.find((item) => item.id === entry.id) ?? null;
  }

  transportPartLabel(entry: ItineraryEntry): string {
    if (entry.part === "arrival") return "Arrive";
    if (entry.part === "departure") return "Depart";
    return "Transport";
  }

  transportEntryText(entry: ItineraryEntry, transport: Transport): string {
    const when = transportWhen(transport.depart_at, transport.arrive_at);
    const phrase = entry.dateLine
      ? "Arrives on an earlier local date"
      : entry.overnight
        ? "Arrives the next local day"
        : "";
    if (!entry.primary && entry.part === "arrival") {
      const lead = phrase || "Arrives";
      const date = when.arrive ? formatDay(when.arrive.date) : "";
      const clock = when.arrive ? this.clockText(when.arrive.time) : "";
      return [lead, date, clock].filter(Boolean).join(" ");
    }
    if (when.depart && when.depart.time === "00:00" && !when.arrive) {
      return formatDay(when.depart.date) + " · Time not set";
    }
    const text = this.transportWhenText(transport);
    return phrase ? text + " · " + phrase : text;
  }

  transportEntryCost(entry: ItineraryEntry, transport: Transport): string {
    if (!entry.primary) return "";
    return this.transportCostText(transport);
  }

  entryAction(entry: ItineraryEntry): string {
    if (entry.source === "plan") return "Edit activity";
    if (entry.source === "transport") return "Edit transport";
    if (entry.source === "reminder") return "Edit reminder";
    return "Edit parking";
  }

  editorTitle(): string {
    if (this.editor === "trip") return "Edit trip";
    if (this.editor === "location") return "Choose location";
    if (this.editor === "transport") return "Transport";
    if (!this.editingId) return "Add " + this.editor;
    if (this.editor === "budget") return "Edit cost";
    return "Edit " + this.editor;
  }

  editEntry(entry: ItineraryEntry): void {
    if (entry.source === "plan") {
      const plan = this.planFor(entry);
      if (plan) this.open("activity", plan);
      return;
    }
    if (entry.source === "transport") {
      const transport = this.transportFor(entry);
      if (transport) this.open("transport", transport);
      return;
    }
    if (entry.source === "reminder") {
      const reminder = this.reminderFor(entry);
      if (reminder) this.open("reminder", reminder);
      return;
    }
    const parking = this.parkingFor(entry);
    if (parking) this.open("parking", parking);
  }

  noteFor(entry: ItineraryEntry): Trip["note_entries"][number] | null {
    if (entry.source !== "note") return null;
    return this.data()?.note_entries.find((item) => item.id === entry.id) ?? null;
  }

  reminderFor(entry: ItineraryEntry): Trip["reminders"][number] | null {
    if (entry.source !== "reminder") return null;
    return this.data()?.reminders.find((item) => item.id === entry.id) ?? null;
  }

  lodgingText(entry: ItineraryEntry): string {
    const part =
      entry.part === "check-in" ? "Check in" : entry.part === "check-out" ? "Check out" : "Staying";
    return part + " · " + entry.title;
  }

  entryCanEdit(entry: ItineraryEntry): boolean {
    return (
      entry.source === "plan" ||
      entry.source === "transport" ||
      entry.source === "parking" ||
      entry.source === "reminder"
    );
  }

  entryHasActions(entry: ItineraryEntry): boolean {
    return entry.source !== "stay";
  }

  removeLabel(entry: ItineraryEntry): string {
    return entry.source === "note" ? "Remove note" : "Remove";
  }

  entryDone(entry: ItineraryEntry): boolean {
    const reminder = this.reminderFor(entry);
    return !!reminder && this.reminderChecked(reminder);
  }

  reminderChecked(reminder: Trip["reminders"][number]): boolean {
    return this.reminderPending.has(reminder.id)
      ? Boolean(this.reminderPending.get(reminder.id))
      : reminder.done;
  }

  reminderOverdue(reminder: Trip["reminders"][number]): boolean {
    return isOverdue(reminder, this.nowMinute());
  }

  reminderDueText(reminder: Trip["reminders"][number]): string {
    const parts = dueParts(reminder.due_at);
    if (!parts) return "";
    let text = formatDay(parts.date);
    if (parts.time) text += " · " + this.clockText(parts.time);
    if (reminder.kind) text += " · " + reminder.kind;
    return text;
  }

  toggleReminder(reminder: Trip["reminders"][number], event: Event): void {
    const input = event.target;
    if (this.saving() || !this.ownsSession) {
      if (input instanceof HTMLInputElement) input.checked = this.reminderChecked(reminder);
      return;
    }
    const next = new Map(this.reminderPending);
    next.set(reminder.id, !reminder.done);
    this.reminderPending = next;
    this.reminderDone(reminder, () => {
      const restored = new Map(this.reminderPending);
      restored.delete(reminder.id);
      this.reminderPending = restored;
      if (input instanceof HTMLInputElement) input.checked = reminder.done;
    });
  }

  removeEntry(entry: ItineraryEntry): void {
    if (entry.source === "plan") void this.remove("/plans/" + entry.id, "activity");
    else if (entry.source === "transport") void this.remove("/transports/" + entry.id, "transport");
    else if (entry.source === "parking") void this.remove("/parking/" + entry.id, "parking");
    else if (entry.source === "note") void this.remove("/notes/" + entry.id, "note");
    else if (entry.source === "reminder") void this.remove("/reminders/" + entry.id, "reminder");
  }

  dayOpen(day: { onDate: string; entries?: unknown[]; unscheduled?: unknown[] }): boolean {
    return itineraryDayOpen(day, this.selectedDay);
  }

  addOn(iso: string, kind: string): void {
    this.selectDay(iso);
    this.open(kind);
  }

  transportDate(): string {
    const depart = String(this.transport?.["depart_at"] || "");
    if (/^\d{4}-\d{2}-\d{2}/.test(depart)) return depart.slice(0, 10);
    return this.selectedDay || this.data()?.start_date || "";
  }
  transport: Record<string, unknown> | null = null;
  charges: Record<string, string> = {};
  ptoEnabled = true;
  private ptoSaved = "";
  placeStay: Stay | null = null;
  placeQuery = "";
  meta = {
    title: "",
    start_date: "",
    end_date: "",
    status: "planning",
    counts_as_pto: true,
  };
  plan = {
    on_date: "",
    title: "",
    kind: "activity",
    start_time: "",
    end_time: "",
    place_name: "",
    address: "",
    url: "",
    cost: null as number | null,
    currency: "USD",
    paid: false,
    notes: "",
  };
  stay = {
    city: "",
    arrive_on: "",
    leave_on: "",
    lodging_name: "",
    lodging_address: "",
    notes: "",
  };
  note = { body: "", on_date: "" };
  reminder = { title: "", due_at: "", kind: "general", notes: "", done: false };
  parking = {
    place_name: "",
    necessary: "unknown",
    booked: false,
    arrangement: "self_park",
    address: "",
    confirmation: "",
    cost: null as number | null,
    currency: "USD",
    notes: "",
  };
  budget = {
    category: "other",
    label: "",
    amount: null as number | null,
    currency: "USD",
    paid: false,
    notes: "",
  };
  constructor() {
    merge(
      this.session.cleared$,
      this.session.user$.pipe(filter((user) => user?.id !== this.ownerId)),
    )
      .pipe(take(1), takeUntilDestroyed())
      .subscribe(() => this.clearOwnedDrafts());
    const clock = setInterval(() => this.nowMinute.set(localNowMinute()), 60_000);
    this.destroy.onDestroy(() => clearInterval(clock));
    if (typeof window !== "undefined" && window.matchMedia) {
      const query = window.matchMedia("(max-width: 759px)");
      const syncPhone = () => {
        this.phone.set(query.matches);
        if (!query.matches) this.mapOpen = true;
      };
      syncPhone();
      query.addEventListener("change", syncPhone);
      this.destroy.onDestroy(() => query.removeEventListener("change", syncPhone));
    } else {
      this.mapOpen = true;
    }
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      this.id = Number(p.get("id"));
      this.appliedTransport = "";
      this.dropEditorDraft();
      this.selectedDay = "";
      this.rovingDay = "";
      this.data.set(null);
      this.load();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      this.applyRouteDay();
    });
  }
  hallBack(): string {
    const origin = this.returns.origin();
    return origin?.startsWith("/travel/terminal") || origin?.startsWith("/pixels/day?") ? origin : "/travel";
  }

  hallBackLabel(): string {
    const origin = this.hallBack();
    if (origin.startsWith("/travel/terminal")) return "← Terminal";
    return origin.startsWith("/pixels/day?") ? "← Pixels Day" : "← Trips";
  }

  private openSavedLeg(): void {
    const raw = this.route.snapshot.queryParamMap.get("transport") || "";
    if (!/^[1-9]\d{0,15}$/.test(raw)) return;
    const key = String(this.id) + ":" + raw;
    if (this.appliedTransport === key) return;
    const trip = this.data();
    if (!trip) return;
    const item = trip.transports.find((row) => String(row.id) === raw);
    this.appliedTransport = key;
    if (!item) return;
    const day = String(item.depart_at || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) this.selectDay(day);
    if (!this.editor) this.open("transport", item);
  }

  private path(): string {
    return "/trips/" + this.id;
  }
  private cancelLoad(): void {
    this.loadGeneration += 1;
    this.loadingRequest?.unsubscribe();
  }
  retryLoad(): void {
    if (this.readState() !== "stalled" && this.readState() !== "failed") return;
    this.host.nativeElement.querySelector("h1")?.focus({ preventScroll: true });
    this.load();
  }

  private load(): void {
    if (!this.sessionActive) return;
    this.cancelLoad();
    const generation = this.loadGeneration;
    this.readState.set("loading");
    const slow = window.setTimeout(() => this.readState.set("stalled"), 5_000);
    this.loadingRequest = this.http
      .get<Trip>("/travel/api" + this.path(), { context: silentErrorToast() })
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => window.clearTimeout(slow)))
      .subscribe({
        next: (d) => {
          if (generation !== this.loadGeneration || !this.sessionActive || this.destroy.destroyed) return;
          this.applyTrip(d, this.ptoDirty);
          this.applyRouteDay();
          this.openSavedLeg();
        },
        error: (e: HttpErrorResponse) => {
          if (generation !== this.loadGeneration || !this.sessionActive || this.destroy.destroyed) return;
          if (e.status === 404 || e.status === 403) this.readState.set("missing");
          else if (e.status === 401) this.readState.set("session");
          else this.readState.set("failed");
        },
      });
  }
  private applyTrip(trip: Trip, preservePto: boolean): void {
    this.reminderPending = new Map();
    this.readState.set("ready");
    this.data.set(trip);
    const amounts = new Map(trip.pto_dates.map((day) => [day.on_date, day.amount]));
    // Older automatic trips have a weekday total but no dated rows.
    const autoWeekdays = !amounts.size && trip.pto.auto;
    const charges = Object.fromEntries(
      trip.days.map(({ on_date }) => [
        on_date,
        autoWeekdays ? defaultAllocation(on_date) : allocationText(amounts.get(on_date) ?? "0"),
      ]),
    );
    // Record the server baseline before overlaying any newer choices on shared dates.
    this.ptoSaved = this.ptoSnapshot(trip.counts_as_pto, charges);
    if (preservePto) {
      for (const day of Object.keys(charges)) charges[day] = this.charges[day] ?? charges[day];
    } else {
      this.ptoEnabled = trip.counts_as_pto;
    }
    this.charges = charges;
    this.meta = {
      title: trip.title,
      start_date: trip.start_date,
      end_date: trip.end_date,
      status: trip.status,
      counts_as_pto: trip.counts_as_pto,
    };
  }
  private ptoSnapshot(enabled = this.ptoEnabled, charges = this.charges): string {
    return JSON.stringify([enabled, charges]);
  }
  get ptoDirty(): boolean {
    return !!this.data() && this.ptoSaved !== this.ptoSnapshot();
  }
  canLeave(): boolean | Promise<boolean> {
    return (
      !this.ownsSession ||
      (!this.editor && !this.ptoDirty) ||
      this.confirm.ask(
        "Leave this editor?",
        "Your unsaved changes will be discarded.",
        "Leave editor",
        "Keep editing",
      )
    );
  }
  @HostListener("window:beforeunload", ["$event"])
  unload(event: BeforeUnloadEvent): void {
    if (this.ownsSession && (this.editor || this.ptoDirty)) {
      event.preventDefault();
      event.returnValue = "";
    }
  }
  async close(): Promise<void> {
    if (
      !this.saving() &&
      (await this.confirm.ask(
        "Discard this draft?",
        "Your changes in this editor have not been saved.",
        "Discard changes",
        "Keep editing",
      ))
    ) {
      if (this.editor === "location") this.placeSearchChanged();
      this.editor = "";
      this.resetFields();
    }
  }
  field(name: string): string {
    return this.fields()[name] || "";
  }
  live(): void {
    if (this.explained) this.fields.set(this.problems());
  }
  private resetFields(): void {
    this.fields.set({});
    this.explained = false;
  }
  private problems(): Record<string, string> {
    const named = (raw: Record<string, string>, aliases: Record<string, string> = {}) => {
      const errors: Record<string, string> = {};
      for (const [name, message] of Object.entries(raw)) {
        if (message) errors[aliases[name] || name] = message;
      }
      return errors;
    };
    if (this.editor === "trip") {
      return named(
        fieldErrors("trip", {
          title: this.meta.title,
          start_date: this.meta.start_date,
          end_date: this.meta.end_date,
        }),
        { start_date: "start", end_date: "end" },
      );
    }
    if (this.editor === "activity") {
      return named(
        fieldErrors("plan", { title: this.plan.title, on_date: this.plan.on_date }),
        { on_date: "date" },
      );
    }
    if (this.editor === "destination") {
      return named(
        fieldErrors("stay", {
          city: this.stay.city,
          arrive_on: this.stay.arrive_on,
          leave_on: this.stay.leave_on,
        }),
        { arrive_on: "arrive", leave_on: "leave" },
      );
    }
    if (this.editor === "note") return fieldErrors("note", { body: this.note.body });
    if (this.editor === "reminder") return fieldErrors("reminder", { title: this.reminder.title });
    if (this.editor === "budget") {
      return fieldErrors("budget", {
        label: this.budget.label,
        amount: this.budget.amount,
        currency: this.budget.currency,
      });
    }
    if (this.editor === "location") return fieldErrors("location", { query: this.placeQuery });
    return {};
  }
  private explain(): boolean {
    const errors = this.problems();
    this.fields.set(errors);
    this.explained = true;
    const first = Object.keys(errors)[0];
    if (!first) return false;
    setTimeout(() => {
      const node = this.host.nativeElement.querySelector(`[name="${CSS.escape(first)}"]`);
      if (node instanceof HTMLElement) node.focus();
    });
    return true;
  }
  open(
    kind: string,
    item?:
      | Transport
      | Plan
      | Stay
      | Trip["parking"][number]
      | Trip["budget"]["manual"][number]
      | Trip["reminders"][number],
  ): void {
    this.error.set("");
    this.resetFields();
    this.editingId = item?.id || null;
    this.editor = kind;
    const chosen = this.selectedDay || "";
    if (kind === "parking") {
      const record = item as Trip["parking"][number] | undefined;
      this.parkingStartAt = String(record?.start_at || "");
      this.parkingDate = this.parkingStartAt.slice(0, 10) || (!record ? chosen : "");
      this.parking = {
        place_name: "",
        necessary: "unknown",
        booked: false,
        arrangement: "self_park",
        address: "",
        confirmation: "",
        cost: null,
        currency: "USD",
        notes: "",
        ...item,
      } as typeof this.parking;
    }
    if (kind === "budget")
      this.budget = {
        category: "other",
        label: "",
        amount: null,
        currency: "USD",
        paid: false,
        notes: "",
        ...item,
      } as typeof this.budget;
    if (kind === "note") this.note = { body: "", on_date: chosen };
    if (kind === "reminder") {
      const record = item as Trip["reminders"][number] | undefined;
      const due = String(record?.due_at || "");
      this.reminder = {
        title: record?.title || "",
        due_at: due ? due.slice(0, 16) : chosen ? chosen + "T00:00" : "",
        kind: record?.kind || "general",
        notes: record?.notes || "",
        done: Boolean(record?.done),
      };
    }
    if (kind === "transport") this.transport = item ? { ...item } : null;
    if (kind === "activity")
      this.plan = {
        on_date: this.selectedDay || this.data()!.start_date,
        title: "",
        kind: "activity",
        start_time: "",
        end_time: "",
        place_name: "",
        address: "",
        url: "",
        cost: null,
        currency: "USD",
        paid: false,
        notes: "",
        ...item,
      } as typeof this.plan;
    if (kind === "destination") {
      const trip = this.data()!;
      const arrive = chosen || trip.start_date;
      const leave = trip.end_date >= arrive ? trip.end_date : arrive;
      this.stay = {
        city: "",
        arrive_on: arrive,
        leave_on: leave,
        lodging_name: "",
        lodging_address: "",
        notes: "",
        ...item,
      } as typeof this.stay;
    }
  }
  private settle(epoch: number, tripId: number): boolean {
    return settleItineraryWrite({
      epoch,
      currentEpoch: this.saveEpoch,
      sessionActive: this.sessionActive,
      tripId,
      currentTripId: this.id,
    });
  }
  /** The typed value can land before the input listener. That draft still wins. */
  private editorDraftMoved(sent: Record<string, unknown>): boolean {
    if (this.editor !== "activity" && this.editor !== "destination") return false;
    const dialog = this.host.nativeElement.querySelector("ui-dialog");
    if (!(dialog instanceof HTMLElement)) return false;
    const text = (name: string, key: string) => {
      const node = dialog.querySelector(`[name="${name}"]`);
      if (
        !(
          node instanceof HTMLInputElement ||
          node instanceof HTMLTextAreaElement ||
          node instanceof HTMLSelectElement
        )
      ) {
        return false;
      }
      const expected = sent[key] == null ? "" : String(sent[key]);
      return node.value !== expected;
    };
    if (this.editor === "destination") {
      return (
        text("city", "city") ||
        text("arrive", "arrive_on") ||
        text("leave", "leave_on") ||
        text("lodging", "lodging_name") ||
        text("address", "lodging_address") ||
        text("notes", "notes")
      );
    }
    if (
      text("title", "title") ||
      text("date", "on_date") ||
      text("start_time", "start_time") ||
      text("end_time", "end_time") ||
      text("kind", "kind") ||
      text("place_name", "place_name") ||
      text("address", "address") ||
      text("currency", "currency") ||
      text("notes", "notes") ||
      text("cost", "cost")
    ) {
      return true;
    }
    const paid = dialog.querySelector('[name="paid"]');
    return paid instanceof HTMLInputElement && paid.checked !== Boolean(sent["paid"]);
  }
  mutate(
    path: string,
    body: object,
    method = "post",
    close = true,
    onFail?: () => void,
    focusOn = "",
  ): void {
    if (this.saving() || !this.ownsSession) return;
    this.ignoreDraftEvent = true;
    // Each listener is its own task and drains microtasks before the next
    // listener. A timeout stays set until this click finishes bubbling.
    setTimeout(() => {
      this.ignoreDraftEvent = false;
    });
    this.saving.set(true);
    this.error.set("");
    const tripId = this.id;
    const epoch = this.saveEpoch;
    const token = ++this.inflight;
    const sentPto = "pto_dates" in body ? this.ptoSnapshot() : null;
    if (sentPto !== null) this.message.set("");
    const cleaned = Object.fromEntries(
      Object.entries(body).map(([key, value]) => [
        key,
        value === "" ? null : value,
      ]),
    );
    this.http
      .request<Trip>(method, "/travel/api" + path, { body: cleaned })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (trip) => {
          const current = this.settle(epoch, tripId) && !this.editorDraftMoved(cleaned);
          const latest = token === this.inflight;
          if (!current || !latest || !this.ownsSession) {
            if (latest && this.sessionActive && this.id === tripId) this.saving.set(false);
            return;
          }
          this.saving.set(false);
          if (close) {
            this.editor = "";
            this.resetFields();
            if (focusOn) this.focusDay(focusOn);
          }
          if (sentPto !== null && trip?.id === tripId) {
            // A pending GET may predate this write. Publish the PATCH detail directly.
            this.cancelLoad();
            this.applyTrip(trip, sentPto !== this.ptoSnapshot());
            this.message.set(this.ptoDirty ? "Saved previous selections." : "Saved.");
          } else {
            this.message.set("Saved.");
            this.load();
          }
        },
        error: (e) => {
          const current = this.settle(epoch, tripId) && !this.editorDraftMoved(cleaned);
          const latest = token === this.inflight;
          if (!current) {
            if (latest && this.sessionActive && this.id === tripId) this.saving.set(false);
            return;
          }
          onFail?.();
          this.saving.set(false);
          this.error.set(travelError(e));
          this.focusDraft();
        },
      });
  }
  private focusDraft(): void {
    setTimeout(() => {
      if (this.destroy.destroyed) return;
      const node = this.host.nativeElement.querySelector(".travel-form [name]");
      if (node instanceof HTMLElement) node.focus();
    });
  }
  private focusDay(iso: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    this.focusAfterLoad = iso;
    const apply = () => {
      if (this.destroy.destroyed || !this.sessionActive) return;
      const trip = this.data();
      if (trip?.days.some((day) => day.on_date === iso)) {
        this.selectDay(iso, true);
        return;
      }
      const node =
        document.getElementById("itinerary-outside") ||
        document.getElementById("itinerary-unscheduled");
      if (node instanceof HTMLElement) node.focus();
    };
    afterNextRender(apply, { injector: this.injector });
    setTimeout(apply, 0);
  }
  private dropEditorDraft(): void {
    this.saveEpoch += 1;
    this.placeSearchChanged();
    const cleared = clearItineraryDraft();
    this.editor = cleared.editor;
    this.note = { body: cleared.noteBody, on_date: cleared.noteDate };
    this.reminder = {
      title: cleared.reminderTitle,
      due_at: cleared.reminderDue,
      kind: "general",
      notes: cleared.reminderNotes,
      done: false,
    };
    this.plan = {
      ...this.plan,
      on_date: "",
      title: cleared.activityTitle,
      start_time: "",
      end_time: "",
      place_name: "",
      address: "",
      url: "",
      cost: null,
      notes: cleared.activityNotes,
    };
    this.stay = {
      ...this.stay,
      city: "",
      arrive_on: "",
      leave_on: "",
      lodging_name: "",
      lodging_address: "",
      notes: cleared.lodgingNotes,
    };
    this.parking = {
      place_name: "",
      necessary: "unknown",
      booked: false,
      arrangement: "self_park",
      address: "",
      confirmation: "",
      cost: null,
      currency: "USD",
      notes: cleared.parkingNotes,
    };
    this.parkingDate = "";
    this.parkingStartAt = "";
    this.placeQuery = cleared.placeQuery;
    this.transport = null;
    this.budget = {
      category: "other",
      label: "",
      amount: null,
      currency: "USD",
      paid: false,
      notes: "",
    };
    this.reminderPending = new Map();
    this.resetFields();
    this.error.set("");
    this.message.set("");
    this.saving.set(false);
  }
  private clearOwnedDrafts(): void {
    this.sessionActive = false;
    this.readState.set("session");
    this.inflight += 1;
    this.cancelLoad();
    this.dropEditorDraft();
    this.charges = {};
    this.ptoEnabled = true;
    this.ptoSaved = this.ptoSnapshot();
    this.data.set(null);
    this.error.set("");
    this.message.set("");
  }
  saveTransport(value: Record<string, unknown>): void {
    const when = String(value["depart_at"] || value["arrive_at"] || "");
    this.mutate(
      this.editingId
        ? "/transports/" + this.editingId
        : this.path() + "/transports",
      value,
      this.editingId ? "patch" : "post",
      true,
      undefined,
      when.slice(0, 10),
    );
  }
  savePlan(): void {
    if (this.explain()) return;
    this.mutate(
      this.editingId ? "/plans/" + this.editingId : this.path() + "/plans",
      this.plan,
      this.editingId ? "patch" : "post",
      true,
      undefined,
      this.plan.on_date,
    );
  }
  saveStay(): void {
    if (this.explain()) return;
    this.mutate(
      this.editingId ? "/stays/" + this.editingId : this.path() + "/stays",
      this.stay,
      this.editingId ? "patch" : "post",
      true,
      undefined,
      this.stay.arrive_on,
    );
  }
  async saveMeta(): Promise<void> {
    if (this.saving() || this.explain()) return;
    const trip = this.data()!;
    const outside =
      trip.stays.filter(
        (stay) =>
          stay.arrive_on < this.meta.start_date ||
          stay.leave_on > this.meta.end_date,
      ).length +
      trip.days
        .filter(
          (day) =>
            day.on_date < this.meta.start_date ||
            day.on_date > this.meta.end_date,
        )
        .reduce((sum, day) => sum + day.items.length, 0);
    if (
      outside &&
      !(await this.confirm.ask(
        "Keep items outside the new dates?",
        outside +
          " destinations or plans will remain outside this range. Removed PTO dates stop counting.",
        "Change dates",
        "Keep editing",
      ))
    )
      return;
    this.mutate(this.path(), this.meta, "patch");
  }
  ptoDates(): string[] {
    return this.data()?.days.map((day) => day.on_date) ?? [];
  }
  onThisTrip(day: string): boolean {
    return this.ptoDates().includes(day);
  }
  overlapText(conflict: { on_date: string; amount: string; labels: readonly string[] }): string {
    return overlapSentence(conflict);
  }
  chooseDay(choice: { on_date: string; amount: string }): void {
    this.charges = { ...this.charges, [choice.on_date]: choice.amount };
  }
  totalPto(): string {
    return allocationDraft(this.ptoDates(), this.charges).total;
  }
  weekdays(): void {
    const amounts = { ...this.charges };
    for (const day of this.ptoDates()) amounts[day] = defaultAllocation(day);
    this.charges = amounts;
  }
  clearPto(): void {
    const amounts = { ...this.charges };
    for (const day of this.ptoDates()) amounts[day] = "0";
    this.charges = amounts;
  }
  async savePto(): Promise<void> {
    if (
      this.data()!.pto_mode === "legacy" &&
      !(await this.confirm.ask(
        "Replace the legacy PTO total?",
        "The recorded " +
          daysText(this.data()!.pto_days_effective) +
          " will be replaced by " +
          daysText(this.totalPto()) +
          " on the dates you selected.",
        "Save dated PTO",
        "Keep legacy total",
      ))
    )
      return;
    this.mutate(
      this.path(),
      {
        counts_as_pto: this.ptoEnabled,
        pto_dates: allocationDraft(this.ptoDates(), this.charges).payload,
      },
      "patch",
      false,
    );
  }
  async remove(path: string, label: string): Promise<void> {
    if (this.saving() || !this.ownsSession) return;
    const trip = this.data()!;
    const rows: Record<string, { id: number }[]> = {
      destination: trip.stays,
      transport: trip.transports,
      activity: [
        ...trip.days.flatMap((day) => day.items),
        ...trip.outside_plans,
      ],
      parking: trip.parking,
      note: trip.note_entries,
      reminder: trip.reminders,
      cost: trip.budget.manual,
    };
    const row = rows[label]?.find(
      (item) => item.id === Number(path.split("/").at(-1)),
    );
    if (!row) return;
    const kind =
      (
        { destination: "stay", activity: "plan", cost: "budget" } as Record<
          string,
          string
        >
      )[label] || label;
    const body = restoreBody(kind, row);
    const collection = path.split("/")[1];
    const tripId = trip.id;
    let restoring = false;
    const restore = async () => {
      if (restoring || !this.ownsSession) return;
      restoring = true;
      try {
        await firstValueFrom(
          this.http.post(
            "/travel/api/trips/" + tripId + "/" + collection,
            body,
          ),
        );
        if (!this.ownsSession) return;
        if (!this.destroy.destroyed && this.id === tripId) {
          this.load();
          const restoredDay = restoredLocalDate(kind, body as Record<string, unknown>);
          if (restoredDay) this.focusDay(restoredDay);
        }
        this.toast.success("Restored " + label + ".");
      } catch (error) {
        if (this.ownsSession)
          this.toast.error(travelError(error), {
            label: "Retry",
            run: () => {
              void restore();
            },
          });
      } finally {
        restoring = false;
      }
    };
    this.saving.set(true);
    this.error.set("");
    this.http
      .delete("/travel/api" + path)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (!this.ownsSession) return;
          if (this.id === tripId) {
            this.saving.set(false);
            this.load();
          }
          this.toast.success("Removed " + label + ".", () => {
            void restore();
          });
        },
        error: (error) => {
          if (this.ownsSession && this.id === tripId) {
            this.saving.set(false);
            this.error.set(travelError(error));
          }
        },
      });
  }
  async deleteTrip(): Promise<void> {
    const trip = this.data();
    if (!trip || !this.ownsSession) return;
    const title = trip.title;
    const url = "/travel/api" + this.path();
    const deleted = await this.confirm.confirmAction({
      title: "Delete " + title + "?",
      message: "This removes the trip, bookings, notes and its PTO usage.",
      confirmLabel: "Delete trip",
      cancelLabel: "Keep trip",
      busyLabel: "Deleting trip",
      phrase: title,
      errorMessage: "Couldn't delete this trip. Nothing was deleted. Try again.",
      run: () => firstValueFrom(this.http.delete(url, { context: silentErrorToast() })),
    });
    if (!deleted || !this.ownsSession) return;
    this.editor = "";
    await this.router.navigateByUrl("/travel");
  }
  chooseLocation(stay: Stay): void {
    this.placeSearchChanged();
    this.placeStay = stay;
    this.placeQuery = stay.city;
    this.resetFields();
    this.editor = "location";
  }
  placeSearchChanged(): void {
    this.placeRequest?.unsubscribe();
    this.finding.set(false);
    this.placeSearched.set(false);
    this.places.set([]);
    this.placeError.set("");
  }
  private placeCurrent(stayId: number, query: string): boolean {
    return placeSearchCurrent({
      sessionActive: this.sessionActive,
      editor: this.editor,
      stayId,
      currentStayId: this.placeStay?.id,
      query,
      currentQuery: this.placeQuery,
    });
  }
  findPlaces(): void {
    const query = this.placeQuery.trim();
    if (!this.placeStay || this.editor !== "location" || this.finding() || this.saving()) return;
    if (this.explain()) {
      this.placeSearchChanged();
      return;
    }
    const stayId = this.placeStay.id;
    this.placeSearchChanged();
    this.finding.set(true);
    this.placeRequest = this.http
      .get<{
        results: TravelPlace[];
      }>("/travel/api/places/search", { params: { q: query } })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (!this.placeCurrent(stayId, query)) return;
          this.places.set(r.results);
          this.placeSearched.set(true);
          this.finding.set(false);
        },
        error: (e) => {
          if (!this.placeCurrent(stayId, query)) return;
          this.placeError.set(travelError(e));
          this.finding.set(false);
        },
      });
  }
  selectPlace(place: TravelPlace): void {
    if (this.placeStay && !this.finding() && this.places().includes(place))
      this.mutate(
        "/stays/" + this.placeStay.id,
        { ...this.placeStay, lat: place.lat, lng: place.lng },
        "patch",
      );
  }
  reminderDone(
    reminder: Trip["reminders"][number],
    onFail?: () => void,
  ): void {
    this.mutate(
      "/reminders/" + reminder.id,
      { ...reminder, done: !reminder.done },
      "patch",
      false,
      onFail,
    );
  }
  saveParking(): void {
    if (this.explain()) return;
    const previousDate = this.parkingStartAt.slice(0, 10);
    const previousTime = this.parkingStartAt.slice(11, 16);
    const startAt = /^\d{4}-\d{2}-\d{2}$/.test(this.parkingDate)
      ? previousDate === this.parkingDate && previousTime && previousTime !== "00:00"
        ? this.parkingStartAt.slice(0, 16)
        : this.parkingDate + "T00:00"
      : null;
    this.mutate(
      this.editingId ? "/parking/" + this.editingId : this.path() + "/parking",
      { ...this.parking, start_at: startAt },
      this.editingId ? "patch" : "post",
      true,
      undefined,
      this.parkingDate,
    );
  }
  saveBudget(): void {
    if (this.explain()) return;
    this.mutate(
      this.editingId
        ? "/budget-lines/" + this.editingId
        : this.path() + "/budget-lines",
      this.budget,
      this.editingId ? "patch" : "post",
    );
  }
  saveNote(): void {
    if (this.explain()) return;
    this.mutate(this.endpoint("/notes"), this.note, "post", true, undefined, this.note.on_date);
  }
  saveReminder(): void {
    if (this.explain()) return;
    const due = String(this.reminder.due_at || "").slice(0, 10);
    this.mutate(
      this.editingId ? "/reminders/" + this.editingId : this.endpoint("/reminders"),
      this.reminder,
      this.editingId ? "patch" : "post",
      true,
      undefined,
      due,
    );
  }
  endpoint(suffix: string): string {
    return this.path() + suffix;
  }
  hasPlans(): boolean {
    const projected = this.itinerary();
    if (!projected) return false;
    return (
      projected.unscheduled.length > 0 ||
      projected.outOfRange.length > 0 ||
      projected.days.some(
        (day) => day.entries.length > 0 || day.unscheduled.length > 0 || day.lodging.length > 0,
      )
    );
  }
}

function localNowMinute(): string {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
