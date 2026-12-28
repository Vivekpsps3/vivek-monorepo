import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  Input,
  OnChanges,
  ViewChild,
  afterNextRender,
  inject,
} from "@angular/core";
import type { CircleMarker, Map as LeafletMap, TileLayer } from "leaflet";
import { ThemeService, UiButtonComponent } from "@vivek/ui";
export interface TravelPlace {
  label: string;
  lat: number | null;
  lng: number | null;
  kindLabel?: string;
}
@Component({
  imports: [UiButtonComponent],
  selector: "travel-map",
  standalone: true,
  template: `<section aria-label="Trip map">
    <div class="map-toolbar">
      <h2>Places</h2>
      @if (map) {
        <div class="map-actions">
          <ui-button
            variant="ghost"
            type="button"
            ariaLabel="Zoom in"
            (click)="map.zoomIn()"
          >
            +
          </ui-button>
          <ui-button
            variant="ghost"
            type="button"
            ariaLabel="Zoom out"
            (click)="map.zoomOut()"
          >
            −
          </ui-button>
          @if (gesturesLocked) {
            <ui-button variant="secondary" type="button" (click)="enableGestures()">
              Move map
            </ui-button>
          }
        </div>
      }
    </div>
    @if (gesturesLocked) {
      <p class="map-gesture-note">
        Touch scrolls the page. Choose Move map to pan and zoom.
      </p>
    }
    @if (hasMappedPlaces()) {
    <div
      #canvas
      class="map-canvas"
      [class.map-canvas--locked]="gesturesLocked"
      role="group"
      tabindex="0"
      [attr.aria-label]="
        gesturesLocked
          ? 'Trip map. Choose Move map to pan and zoom with touch. Arrow keys still pan.'
          : 'Interactive trip map. Use arrow keys to pan and plus or minus to zoom.'
      "
    ></div>
    } @else {
      <p class="map-empty">No mapped location yet. Saved place names stay in the list below.</p>
    }
    <p role="status">{{ status }}</p>
    @if (initializationFailed) {
      <ui-button variant="ghost" type="button" (click)="reload()">
        Reload map page
      </ui-button>
    } @else if (failed) {
      <ui-button variant="ghost" type="button" (click)="retry()"
        >Retry map</ui-button
      >
    }
    <p class="map-attribution">
      Map data ©
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        >OpenStreetMap contributors</a
      >
      · Map by Leaflet
    </p>
    <ul class="place-list">
      @for (place of places; track $index) {
        <li>
          @if (place.kindLabel) {
            <span class="place-kind">{{ place.kindLabel }}</span>
          }
          <span>{{ place.label }}</span>
          @if (valid(place)) {
            <ui-button variant="ghost" type="button" (click)="show($index)">
              Show on map
            </ui-button>
            <a
              [href]="external(place)"
              target="_blank"
              rel="noopener noreferrer"
              >Open map<span class="visually-hidden"> in a new tab</span></a
            >
          } @else {
            <span>Location has not been chosen.</span>
          }
        </li>
      }
    </ul>
  </section>`,
  styles: [
    `
      :host {
        display: block;
        max-width: 100%;
        min-width: 0;
        overflow-x: clip;
        padding-bottom: 6px;
      }
      .map-canvas {
        height: 22rem;
        min-height: 16rem;
        max-width: 100%;
        overflow: hidden;
        border: 1px solid var(--rule);
        border-radius: var(--radius-sm);
        isolation: isolate;
      }
      .map-canvas--locked {
        touch-action: pan-y;
      }
      .map-toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.6rem;
        min-width: 0;
      }
      .map-toolbar h2 {
        margin-right: auto;
      }
      .map-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
      }
      .map-gesture-note {
        margin: 0.35rem 0 0.6rem;
        color: var(--ink-secondary);
        font-size: var(--text-index);
      }
      .map-attribution {
        font-size: 0.8rem;
      }
      .map-empty {
        margin: 0.75rem 0;
        padding: 0.85rem 0;
        border-top: 1px solid var(--rule);
        border-bottom: 1px solid var(--rule);
        color: var(--ink-secondary);
      }
      .place-list {
        padding: 0;
        list-style: none;
      }
      .place-list li {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.75rem;
        padding: 0.75rem 0;
        border-bottom: 1px solid var(--rule);
        min-width: 0;
      }
      .map-toolbar ::ng-deep .ui-btn,
      .place-list ::ng-deep .ui-btn,
      .place-list a {
        min-height: 44px;
        min-width: 44px;
      }
      :host ::ng-deep .leaflet-container {
        max-width: 100%;
        font-family: var(--font-sans);
      }
      :host ::ng-deep .leaflet-popup-close-button {
        width: 44px;
        height: 44px;
        line-height: 44px;
        font-size: 1.25rem;
      }
      @media (max-width: 759px) {
        .map-canvas {
          height: 17rem;
        }
        .place-list li {
          align-items: flex-start;
        }
      }
      /* 0.4 rather than the spec's .6: .6 leaves the accent fill under 3:1 on filtered land, water and park. */
      :host-context([data-theme="dark"]) ::ng-deep .leaflet-tile-pane {
        filter: brightness(0.4) contrast(1.1) saturate(0.8);
      }
      :host-context([data-theme="dark"]) ::ng-deep .leaflet-tile {
        filter: none;
      }
      :host-context([data-theme="dark"]) .map-canvas:focus-visible,
      :host-context([data-theme="dark"]) .map-toolbar ::ng-deep .ui-btn:focus-visible,
      :host-context([data-theme="dark"]) ::ng-deep .leaflet-bar a:focus,
      :host-context([data-theme="dark"]) ::ng-deep .leaflet-bar a:focus-visible {
        outline: 2px solid var(--action);
        outline-offset: 2px;
        box-shadow: 0 0 0 2px var(--selection);
        transition: none;
      }
    `,
  ],
})
export class MapComponent implements OnChanges {
  @Input()
  places: TravelPlace[] = [];
  @ViewChild("canvas")
  canvas?: ElementRef<HTMLDivElement>;
  private readonly change = inject(ChangeDetectorRef);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly theme = inject(ThemeService);
  private library: typeof import("leaflet") | null = null;
  private tiles?: TileLayer;
  private pins = new Map<number, CircleMarker>();
  private painted = "";
  private loading = true;
  private selected = "";
  map: LeafletMap | null = null;
  failed = false;
  initializationFailed = false;
  gesturesLocked = false;
  get status(): string {
    const state = this.initializationFailed
      ? "The map could not start. Your place list and map links are still available."
      : this.failed
        ? "Map tiles could not load. Your place list and map links are still available."
        : this.loading
          ? "Loading map…"
          : this.pins.size
            ? `Map ready. ${this.pins.size} chosen location${this.pins.size === 1 ? "" : "s"}.`
            : this.hasMappedPlaces()
              ? "Choose a location to add it to the map."
              : "No mapped location yet. Add a place when you know where you are staying.";
    return this.selected ? state + " " + this.selected : state;
  }
  constructor() {
    afterNextRender(() => {
      if (this.hasMappedPlaces()) void this.initialize();
      else {
        this.loading = false;
        this.change.markForCheck();
      }
    });
    const themeSub = this.theme.theme$.subscribe(() => this.restyle());
    this.destroy.onDestroy(() => {
      themeSub.unsubscribe();
      this.tiles?.off();
      this.map?.remove();
      this.map = null;
      this.pins.clear();
    });
  }
  ngOnChanges(): void {
    if (this.hasMappedPlaces() && !this.map && !this.initializationFailed) {
      void this.initialize();
      return;
    }
    this.paintPlaces();
  }
  hasMappedPlaces(): boolean {
    return this.places.some((place) => this.valid(place));
  }
  valid(place: TravelPlace): boolean {
    return (
      place.lat !== null &&
      place.lng !== null &&
      Number.isFinite(place.lat) &&
      Number.isFinite(place.lng) &&
      Math.abs(place.lat) <= 90 &&
      Math.abs(place.lng) <= 180
    );
  }
  external(place: TravelPlace): string {
    return `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=12/${place.lat}/${place.lng}`;
  }
  private async initialize(): Promise<void> {
    if (this.map) {
      this.paintPlaces();
      return;
    }
    try {
      const { default: library } = await import("../vendor/leaflet.mjs");
      if (this.destroy.destroyed) return;
      if (this.map) {
        this.paintPlaces();
        return;
      }
      this.library = library;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.gesturesLocked = this.needsExplicitGestures();
      this.change.detectChanges();
      let canvas = this.canvas?.nativeElement;
      if (!canvas) {
        await new Promise<void>((resolve) =>
          afterNextRender(() => resolve(), { injector: this.injector }),
        );
        if (this.destroy.destroyed) return;
        this.change.detectChanges();
        canvas = this.canvas?.nativeElement;
      }
      if (!canvas) return;
      this.map = library
        .map(canvas, {
          zoomControl: false,
          attributionControl: false,
          dragging: !this.gesturesLocked,
          scrollWheelZoom: !this.gesturesLocked,
          // The shell turns CSS transitions off for reduced motion, so Leaflet's
          // fade never marks the new tiles opaque and the previous zoom stays.
          zoomAnimation: !reduceMotion,
          fadeAnimation: !reduceMotion,
          markerZoomAnimation: !reduceMotion,
        })
        .setView([20, 0], 2);
      this.tiles = library.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          // OSM receives the site origin, never a private trip path or query.
          referrerPolicy: "origin",
        },
      );
      this.tiles.on("tileerror", () => {
        this.failed = true;
        this.change.markForCheck();
      });
      this.tiles.on("loading", () => {
        this.loading = true;
        this.change.markForCheck();
      });
      this.tiles.on("load", () => {
        this.loading = false;
        this.change.markForCheck();
      });
      this.paintPlaces();
    } catch {
      if (this.destroy.destroyed) return;
      this.initializationFailed = true;
      this.change.markForCheck();
    }
  }
  private paintPlaces(): void {
    const map = this.map;
    const library = this.library;
    if (!map || !library) return;
    const places = JSON.stringify(this.places);
    if (places === this.painted) return;
    this.painted = places;
    this.selected = "";
    this.pins.forEach((pin) => pin.remove());
    this.pins.clear();
    this.places.forEach((place, index) => {
      if (!this.valid(place)) return;
      const label = document.createElement("span");
      label.textContent = place.label;
      const pin = library
        .circleMarker([place.lat!, place.lng!], { radius: 8 })
        .bindPopup(label)
        .addTo(map);
      this.pins.set(index, pin);
    });
    if (this.pins.size) {
      map.fitBounds(library.featureGroup([...this.pins.values()]).getBounds(), {
        padding: [30, 30],
        maxZoom: 12,
      });
      if (this.tiles && !map.hasLayer(this.tiles)) this.tiles.addTo(map);
    } else {
      if (this.tiles && map.hasLayer(this.tiles)) map.removeLayer(this.tiles);
      this.loading = false;
      this.failed = false;
    }
    this.restyle();
    this.change.markForCheck();
  }
  private restyle(): void {
    const map = this.map;
    if (!map) return;
    const dark = this.theme.resolved === "dark";
    const styles = getComputedStyle(document.documentElement);
    const surface = styles.getPropertyValue("--selection").trim() || styles.getPropertyValue("--surface-2").trim();
    const accent = styles.getPropertyValue("--action").trim() || styles.getPropertyValue("--accent").trim();
    if (this.canvas) this.canvas.nativeElement.style.backgroundColor = dark ? surface : "";
    const tiles = map.getPane("tilePane");
    if (tiles) tiles.style.backgroundColor = dark ? surface : "";
    this.pins.forEach((pin) =>
      pin.setStyle(
        dark
          ? {
              color: surface,
              weight: 2,
              opacity: 1,
              fillColor: accent,
              fillOpacity: 0.9,
            }
          : {
              color: "#3388ff",
              weight: 3,
              opacity: 1,
              fillColor: "#3388ff",
              fillOpacity: 0.2,
            },
      ),
    );
  }
  refresh(): void {
    this.map?.invalidateSize();
  }
  enableGestures(): void {
    if (!this.map) return;
    this.map.dragging.enable();
    this.map.scrollWheelZoom.enable();
    this.gesturesLocked = false;
    this.change.markForCheck();
  }
  private needsExplicitGestures(): boolean {
    return (
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(max-width: 759px)").matches
    );
  }
  show(index: number, focusMap = true): void {
    const pin = this.pins.get(index);
    if (!pin || !this.map) return;
    this.map.invalidateSize();
    this.map.setView(pin.getLatLng(), 12);
    pin.openPopup();
    if (focusMap) this.focusCanvas();
    this.selected = `Showing ${this.places[index].label}.`;
  }
  private focusCanvas(): void {
    const canvas = this.canvas?.nativeElement;
    if (!canvas) return;
    canvas.scrollIntoView({ block: "center", behavior: "instant" });
    canvas.focus({ preventScroll: true });
  }
  reload(): void {
    window.location.reload();
  }
  retry(): void {
    this.failed = false;
    this.loading = true;
    if (this.map) {
      this.focusCanvas();
      this.tiles?.redraw();
    } else void this.initialize();
  }
}
