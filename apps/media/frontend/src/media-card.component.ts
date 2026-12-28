import { Component, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { formatDay } from "@vivek/browser";
import { UiBadgeComponent } from "@vivek/ui";
import { gameProgressWords, gameStatusWords, unopenedCabinet } from "./games.mjs";
import { MediaArtComponent } from "./media-art.component";
import { MediaCard, statusLabel } from "./media.models";
import { filmShelf, seriesShelf } from "./theater.mjs";
@Component({
  selector: "media-card",
  standalone: true,
  imports: [RouterLink, UiBadgeComponent, MediaArtComponent],
  styleUrl: "./media-card.component.css",
  template: `<article
      class="media-card"
      [class.media-card--poster]="poster()"
      [class.media-card--box]="box()"
      [class.media-card--record]="layout() === 'record'"
      [class.media-card--now-lead]="layout() === 'now-lead'"
      [class.media-card--now-row]="layout() === 'now-row'"
      [attr.data-tone]="poster() || nowCover() ? tone() : null"
      [attr.data-film]="(poster() || nowCover()) && item().kind === 'movie' ? film().tone : null"
      [attr.data-progress]="(poster() || nowCover()) && item().kind === 'tv' ? series().progress : null"
      [attr.data-lifecycle]="(poster() || nowCover()) && item().kind === 'tv' ? series().lifecycle : null"
      [attr.data-game]="box() ? item().id : null"
      [attr.data-art]="box() ? (shownArt() ? 'present' : 'missing') : null"
      [attr.data-status]="box() ? item().status : null"
      [attr.data-opened]="box() ? (unopened() ? 'false' : 'true') : null"
      [attr.aria-busy]="busy() ? 'true' : null"
    >
      @if (poster() || nowCover()) {
        <a
          class="poster-art"
          [routerLink]="['/media/item', item().id]"
          [state]="source()"
          tabindex="-1"
          aria-hidden="true"
        >
          <media-art
            [title]="item().title"
            [kind]="item().kind"
            [url]="item().artwork_url"
            [identity]="item()"
          />
        </a>
        <div class="poster-copy">
          <h2>
            <a
              [attr.data-media-item]="item().id"
              [routerLink]="['/media/item', item().id]"
              [state]="source()"
              >{{ item().title }}</a
            >
          </h2>
          @if (nowCover()) {
            <p class="now-next-fact">{{ nextFact() || fact() }}</p>
          }
          @if (!nowCover() || nextFact()) {
            <p class="poster-fact">{{ fact() }}</p>
          }
          @if (item().kind === "movie" && film().viewedOn) {
            <p class="poster-date">{{ viewedLabel() }}</p>
          }
          @if (item().kind === "tv") {
            <p class="poster-lifecycle">{{ series().lifecycleLabel }}</p>
          }
          @if (item().creator) {
            <p class="muted">{{ item().creator }}</p>
          }
        </div>
      } @else if (box()) {
        <a
          class="box-face"
          [routerLink]="['/media/item', item().id]"
          [state]="source()"
          tabindex="-1"
          aria-hidden="true"
        >
          <media-art
            [title]="item().title"
            [kind]="item().kind"
            [url]="shownArt() ? item().artwork_url : null"
            [identity]="item()"
            (failed)="broken.set(true)"
          />
        </a>
        <div class="box-copy">
          <h3>
            <a
              [attr.data-media-item]="item().id"
              [routerLink]="['/media/item', item().id]"
              [state]="source()"
              >{{ item().title }}</a
            >
          </h3>
          <p class="box-status">{{ gameStatus() }}</p>
          <p class="box-progress">{{ gameProgress() }}</p>
          @if (unopened()) {
            <p class="box-unopened">Unopened</p>
          }
          @if (item().favorite || (item().rating !== null && item().rating !== undefined)) {
            <p class="box-marks">
              @if (item().favorite) {
                <span>Favorite</span>
              }
              @if (item().rating !== null && item().rating !== undefined) {
                <span>{{ item().rating }} / 10</span>
              }
            </p>
          }
          @if (item().note) {
            <p class="box-note">Note: {{ item().note }}</p>
          }
        </div>
      } @else {
        <a
          class="media-art"
          [routerLink]="['/media/item', item().id]"
          [state]="source()"
          tabindex="-1"
          aria-hidden="true"
        >
          <media-art
            [title]="item().title"
            [kind]="item().kind"
            [url]="item().artwork_url"
            [identity]="item()"
          />
        </a>
        <div class="media-card-copy">
          <ui-badge>
            {{
              item().kind === "tv"
                ? "Series"
                : item().kind === "track"
                  ? "Song"
                  : item().kind
            }}
            @if (item().year) {
              · {{ item().year }}
            }
          </ui-badge>
          <h2>
            <a
              [attr.data-media-item]="item().id"
              [routerLink]="['/media/item', item().id]"
              [state]="source()"
              >{{ item().title }}</a
            >
          </h2>
          @if (item().creator) {
            <p class="muted">{{ item().creator }}</p>
          }
          <p>
            @if (item().favorite) {
              <ui-badge>Favorite</ui-badge>
            }
            {{ status(item().status) }}
            @if (item().rating !== null) {
              · {{ item().rating }} / 10
            }
          </p>
          @if (item().lifecycle; as lifecycle) {
            <p class="muted">
              {{
                lifecycle.state === "unknown"
                  ? "Status unknown"
                  : lifecycle.state
              }}
              @if (lifecycle.freshness === "stale") {
                · Last update needs refresh
              }
            </p>
          }
          @if (item().caught_up) {
            <p class="muted">Caught up · Waiting for next episode</p>
          }
        </div>
      }
      <div class="card-actions"><ng-content select="[mediaCardActions]" /></div>
    </article>`,
})
export class MediaCardComponent {
  readonly item = input.required<MediaCard>();
  readonly source = input<Record<string, unknown> | undefined>(undefined);
  readonly layout = input<"row" | "poster" | "box" | "record" | "now-lead" | "now-row">("row");
  readonly busy = input(false);
  readonly broken = signal(false);
  readonly status = statusLabel;
  protected poster(): boolean {
    return this.layout() === "poster";
  }
  protected box(): boolean {
    return this.layout() === "box";
  }
  protected nowCover(): boolean {
    return this.layout() === "now-lead" || this.layout() === "now-row";
  }
  protected shownArt(): boolean {
    return Boolean(this.item().artwork_url) && !this.broken();
  }
  protected gameStatus(): string {
    return gameStatusWords(this.item().status);
  }
  protected gameProgress(): string {
    return gameProgressWords(this.item());
  }
  protected unopened(): boolean {
    return unopenedCabinet(this.item());
  }
  protected film() {
    return filmShelf(this.item().status, this.item().viewed_on);
  }
  protected series() {
    return seriesShelf(this.item());
  }
  protected fact(): string {
    if (this.item().kind === "tv") return this.series().fact;
    if (this.item().kind === "movie") return this.film().fact;
    if (this.item().progress_label) return this.item().progress_label as string;
    return statusLabel(this.item().status);
  }
  protected nextFact(): string {
    const item = this.item();
    if (item.kind === "tv" && item.continuation?.title) {
      return item.continuation.title;
    }
    if (item.kind === "tv" && item.continuation) {
      return `S${item.continuation.season}E${item.continuation.episode}`;
    }
    if (item.progress_label) return item.progress_label;
    return "";
  }
  protected tone(): string {
    if (this.item().kind !== "tv") return this.film().tone;
    const progress = this.series().progress;
    if (progress === "next") return "continue";
    if (progress === "caught-up") return "caught-up";
    if (progress === "upcoming") return "upcoming";
    if (this.item().status === "want" || this.item().status === "anticipating") {
      return "planned";
    }
    return "none";
  }
  protected viewedLabel(): string {
    const day = this.film().viewedOn;
    return day ? formatDay(day) : "";
  }
}
