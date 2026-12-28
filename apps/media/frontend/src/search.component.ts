import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  effect,
  inject,
  signal,
} from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, ParamMap, Router, RouterLink } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { catchError, of, switchMap, tap, Subject, debounceTime, forkJoin } from "rxjs";
import {
  SESSION_CONTEXT,
  ConfirmService,
  UiBadgeComponent,
  UiButtonComponent,
  UiCardComponent,
  UiEmptyStateComponent,
  UiFieldComponent,
  UiFieldControlDirective,
  UiPageHeaderComponent,
} from "@vivek/ui";
import {
  kinds,
  errorCopy,
  SearchResponse,
  SearchHit,
  Detail,
  Kind,
  SourceState,
  LibraryResponse,
  MediaCard,
} from "./media.models";
import { MediaArtComponent } from "./media-art.component";
import {
  mergeLibraryItems,
  runtimeLabel,
  tonightBuckets,
} from "./tonight.mjs";
import { PopularMoviesService } from "./popular-movies.service";
import { popularFocus, safeArt } from "./popular.mjs";
import {
  FIELD_ORDER,
  validateAdd,
  type AddErrors,
} from "./add-validate.mjs";
import {
  acceptCaptureResult,
  captureParams,
  coverageText,
  manualRouteParams,
  retryOpen,
  searchReturnParams,
  selectedKind,
  type CoverageSource,
} from "./capture.mjs";

@Component({
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    UiButtonComponent,
    UiCardComponent,
    UiFieldComponent,
    UiFieldControlDirective,
    UiPageHeaderComponent,
    UiEmptyStateComponent,
    UiBadgeComponent,
    MediaArtComponent,
  ],
  styles: `
    .media-form ui-field {
      margin-bottom: var(--space-3);
    }
    .media-form .button-row a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    .media-filters input,
    .media-filters select {
      padding-block: var(--space-2);
    }
    .search-feedback {
      flex-basis: 100%;
      font-size: var(--text-index);
    }
    .search-feedback:empty {
      display: none;
    }
  `,
  template: `<main
    class="page media-page"
    [attr.data-capture]="manualEntry ? 'manual' : 'search'"
    [attr.data-place]="manualEntry ? 'add' : discoverEntry ? 'discover' : 'search'"
  >
    @if (manualEntry) {
      <a class="capture-back" routerLink="/media/search" [queryParams]="searchReturn()"
        >← Search</a
      >
      <ui-page-header title="Add manually" />
    } @else if (discoverEntry) {
      <ui-page-header title="Discover" />
    } @else {
      <ui-page-header title="Search Media" />
    }
    @if (!manualEntry) {
      <p class="capture-actions">
        <a
          routerLink="/media/add"
          [queryParams]="manualAddParams()"
          >Add manually</a
        >
      </p>
    }
    @if (!manualEntry) {
      <form class="media-filters" (ngSubmit)="search()">
        <ui-field label="Title or artist">
          <input
            uiFieldControl
            type="search"
            id="capture-query"
            name="query"
            [(ngModel)]="q"
            (ngModelChange)="typed.next()"
            [attr.aria-description]="queryLength === 1 ? shortQueryHint : null"
            autocomplete="off"
          />
        </ui-field>
        <ui-field label="Type">
          <select
            uiFieldControl
            id="add-kind"
            name="kind"
            [(ngModel)]="kind"
            (ngModelChange)="onKind()"
          >
            <option value="all">All types</option>
            @for (k of kinds; track k.value) {
              <option [value]="k.value">{{ k.label }}</option>
            }
          </select>
        </ui-field>
        <ui-button variant="primary" type="submit" [disabled]="queryLength < 2">
          Search
        </ui-button>
        <span class="search-feedback" role="status">
          @if (queryLength === 1) {
            {{ shortQueryHint }}
          } @else if (loading()) {
            Searching sources…
          }
        </span>
      </form>
    }
    @if (discoverEntry) {
      <section class="tonight" aria-labelledby="tonight-heading">
        <h2 id="tonight-heading">Find something for tonight</h2>
        <p class="muted">
          Saved works still unfinished. Runtime is unknown unless you recorded it.
        </p>
        @if (tonightTags().length) {
          <div class="tonight-tags">
            <ui-button
              variant="secondary"
              [pressed]="tonightTag() === ''"
              (clicked)="chooseTonightTag('')"
            >
              Any mood
            </ui-button>
            @for (tag of tonightTags(); track tag) {
              <ui-button
                variant="secondary"
                [pressed]="tonightTag() === tag"
                (clicked)="chooseTonightTag(tag)"
              >
                {{ tag }}
              </ui-button>
            }
          </div>
        }
        @if (tonightHasKnownRuntime()) {
          <div class="tonight-tags" role="group" aria-label="Available time">
            <ui-button
              variant="secondary"
              [pressed]="tonightAvailable() === 0"
              (clicked)="chooseTonightAvailable(0)"
            >
              Any length
            </ui-button>
            <ui-button
              variant="secondary"
              [pressed]="tonightAvailable() === 30"
              (clicked)="chooseTonightAvailable(30)"
            >
              30 minutes
            </ui-button>
            <ui-button
              variant="secondary"
              [pressed]="tonightAvailable() === 60"
              (clicked)="chooseTonightAvailable(60)"
            >
              1 hour
            </ui-button>
            <ui-button
              variant="secondary"
              [pressed]="tonightAvailable() === 120"
              (clicked)="chooseTonightAvailable(120)"
            >
              2 hours
            </ui-button>
          </div>
        }
        @if (tonightError()) {
          <p class="local-error" role="alert">{{ tonightError() }}</p>
          <ui-button variant="ghost" (click)="loadTonight()">Retry tonight</ui-button>
        } @else if (tonightLoading()) {
          <p role="status">Looking through unfinished saved works…</p>
          <div class="load-skel" aria-hidden="true"><span></span><span></span></div>
        } @else if (!tonightUnfinished().length) {
          <p class="muted">No unfinished saved works match this mood.</p>
        } @else {
          @if (tonightKnown().length) {
            <ul class="tonight-list">
              @for (item of tonightKnown(); track item.id) {
                <li>
                  <media-art [title]="item.title" [kind]="item.kind" [url]="item.artwork_url" [identity]="item" />
                  <div>
                    <a [routerLink]="['/media/item', item.id]">{{ item.title }}</a>
                    <p class="muted">{{ item.kind }} · {{ runtimeCopy(item) }}</p>
                  </div>
                </li>
              }
            </ul>
          } @else if (tonightHasKnownRuntime()) {
            <p class="muted">No unfinished saved work with a recorded runtime fits this time.</p>
          } @else {
            <p class="muted">No unfinished saved work has a recorded runtime.</p>
          }
          @if (unknownRuntime().length) {
            <h3>Unknown runtimes</h3>
            <p class="muted">These unfinished saved works have no recorded duration.</p>
            <ul class="tonight-list">
              @for (item of unknownRuntime(); track item.id) {
                <li>
                  <media-art [title]="item.title" [kind]="item.kind" [url]="item.artwork_url" [identity]="item" />
                  <div>
                    <a [routerLink]="['/media/item', item.id]">{{ item.title }}</a>
                    <p class="muted">{{ item.kind }} · runtime unknown</p>
                  </div>
                </li>
              }
            </ul>
          }
        }
        @if (rediscover().length) {
          <h3>Rediscover</h3>
          <p class="muted">Finished works, with the note as written then when one was saved.</p>
          <ul class="rediscover-list" data-rediscover="saved">
            @for (item of rediscover(); track item.id) {
              <li>
                <media-art [title]="item.title" [kind]="item.kind" [url]="item.artwork_url" [identity]="item" />
                <div>
                  <a [routerLink]="['/media/item', item.id]">{{ item.title }}</a>
                  @if (item.note) {
                    <p>{{ item.note }}</p>
                  }
                </div>
              </li>
            }
          </ul>
        }
      </section>
    }
    @if (!manualEntry) {
      @if (loading() && !result()) {
        <div class="load-skel" aria-hidden="true"><span></span><span></span></div>
      }
      @if (error()) {
        <div class="local-error" role="alert">
          {{ error() }}
          @if (captureRetryOpen(searchRetries())) {
            <ui-button variant="ghost" (click)="search(true)">Retry search</ui-button>
          } @else {
            <p id="search-retry-limit" tabindex="-1">
              Search retry limit reached. Use Add to enter this title.
            </p>
          }
        </div>
      }
      @if (result(); as response) {
        @if (response.partial) {
          <div class="local-error" role="status">
            <strong>Search is incomplete.</strong>
            @if (captureRetryOpen(searchRetries())) {
              <ui-button variant="ghost" (click)="search(true)">
                Retry unavailable sources
              </ui-button>
            } @else {
              <p id="search-partial-limit" tabindex="-1">
                Search retry limit reached. Use Add to enter this title.
              </p>
            }
          </div>
        }
        <div class="search-results">
          @for (
            item of response.results;
            track item.source + ":" + item.source_id
          ) {
            <article class="media-card">
              <div class="media-art">
                <media-art
                  [title]="item.title"
                  [kind]="item.kind"
                  [url]="item.artwork_url"
                  [identity]="item"
                />
              </div>
              <div class="media-card-copy">
                <ui-badge>
                  {{ item.kind === "tv" ? "Series" : item.kind }}
                  @if (item.year) {
                    · {{ item.year }}
                  }
                </ui-badge>
                <h2>{{ item.title }}</h2>
                <p class="muted">
                  {{ item.creator }} · {{ item.source }} #{{ item.source_id }}
                </p>
                @if (item.extra?.lifecycle) {
                  <p>{{ item.extra?.lifecycle }}</p>
                }
                @if (item.metadata_pending) {
                  <p>Metadata is still pending. Saved item is editable.</p>
                }
                @if (item.already_saved) {
                  <ui-button
                    variant="ghost"
                    [href]="'/media/item/' + item.saved_id"
                    [label]="
                      'Open saved ' + (item.kind === 'artist' ? 'artist' : 'item')
                    "
                  />
                } @else {
                  <ui-button
                    variant="ghost"
                    [disabled]="saving() === item.source + item.source_id"
                    (click)="save(item)"
                  >
                    {{
                      saving() === item.source + item.source_id
                        ? "Saving…"
                        : item.kind === "artist"
                          ? "Follow artist"
                          : "Add to library"
                    }}
                  </ui-button>
                }
                @if (saveErrors()[item.source + item.source_id]) {
                  <p role="alert">
                    {{ saveErrors()[item.source + item.source_id] }}
                  </p>
                }
              </div>
            </article>
          } @empty {
            @if (!loading()) {
              <ui-empty-state
                [title]="
                  response.partial
                    ? 'Available sources returned no matches'
                    : 'No matching titles'
                "
                [message]="
                  response.partial
                    ? 'Try another type or spelling.'
                    : 'Try another spelling or use Add to enter this title.'
                "
              />
            }
          }
        </div>
        @if (response.results.length) {
          <p class="muted" role="status">
            Showing {{ response.offset + 1 }}–{{ response.offset + response.results.length }}
            of {{ response.total }} {{ response.total === 1 ? "match" : "matches" }}.
          </p>
        }
        <div class="pagination">
          @if (response.offset > 0) {
            <ui-button variant="ghost" (click)="page(-20)">Previous</ui-button>
          }
          @if (response.has_more) {
            <ui-button variant="ghost" (click)="page(20)">More results</ui-button>
          }
        </div>
      }
      @if (kind === "all" || kind === "movie") {
        <section class="popular" aria-labelledby="popular-heading">
          <h2 id="popular-heading" tabindex="-1">Popular movies</h2>
          @if (popular.state() === "idle") {
            <ui-button variant="secondary" (click)="openPopular()">
              Popular
            </ui-button>
          }
          @if (popular.state() === "loading") {
            <div
              id="popular-status"
              class="popular-status"
              role="status"
              tabindex="-1"
            >
              Loading popular movies…
            </div>
            <div class="popular-skeletons" aria-hidden="true">
              @for (slot of popularSkeleton; track slot) {
                <div class="popular-skeleton"></div>
              }
            </div>
          }
          @if (popular.state() === "error") {
            <div class="local-error popular-error" role="alert">
              @if (popular.error()) {
                <p>{{ popular.error() }}</p>
              }
              <ui-button id="popular-retry" variant="ghost" (click)="retryPopular()">
                Retry popular
              </ui-button>
            </div>
          }
          @if (popular.state() === "ready" && popular.rows().length === 0) {
            <ui-empty-state
              title="No popular movies"
              message="The movie service returned nothing. Retry, or search for a title."
            >
              <ui-button
                id="popular-retry"
                variant="primary"
                (click)="retryPopular()"
              >
                Retry popular
              </ui-button>
            </ui-empty-state>
          }
          @if (popular.state() === "ready" && popular.rows().length) {
            <div class="popular-list">
              @for (
                item of popular.rows();
                track item.source + "|" + item.source_id
              ) {
                <article class="media-card popular-card">
                  <div class="media-art">
                    <media-art
                      [title]="item.title"
                      kind="movie"
                      [url]="art(item.artwork_url)"
                      [identity]="item"
                    />
                  </div>
                  <div class="media-card-copy">
                    <h3>{{ item.title }}</h3>
                    @if (item.year) {
                      <p class="muted">{{ item.year }}</p>
                    }
                    @if (item.already_saved && item.saved_id) {
                      <ui-button
                        variant="ghost"
                        [href]="'/media/item/' + item.saved_id"
                        label="Open saved item"
                      />
                    } @else {
                      <ui-button
                        variant="ghost"
                        [disabled]="popularBusy() === popularKey(item)"
                        (click)="addPopular(item)"
                      >
                        {{
                          popularBusy() === popularKey(item)
                            ? "Saving…"
                            : "Add to library"
                        }}
                      </ui-button>
                    }
                    @if (popularErrors()[popularKey(item)]) {
                      <p role="alert">
                        {{ popularErrors()[popularKey(item)] }}
                      </p>
                    }
                  </div>
                </article>
              }
            </div>
          }
        </section>
      }
    } @else {
      <section class="capture-manual">
        <ui-card>
          <form class="media-form" novalidate (ngSubmit)="saveManual()">
            <ui-field label="Title" [required]="true" [error]="errors().title">
              <input
                uiFieldControl
                required
                id="add-title"
                name="title"
                maxlength="300"
                [(ngModel)]="title"
                (ngModelChange)="revalidate()"
              />
            </ui-field>
            <ui-field label="Type" [required]="true" [error]="errors().kind">
              <select
                uiFieldControl
                required
                id="add-kind"
                name="kind"
                [(ngModel)]="kind"
                (ngModelChange)="onKind()"
              >
                <option value="" disabled>Choose a type</option>
                @for (k of kinds; track k.value) {
                  <option [value]="k.value">{{ k.label }}</option>
                }
              </select>
            </ui-field>
            <details #optionalDetails>
              <summary>Optional details</summary>
              <ui-field label="Creator">
                <input uiFieldControl name="creator" maxlength="300" [(ngModel)]="creator" />
              </ui-field>
              <ui-field label="Release year" [error]="errors().year">
                <input
                  uiFieldControl
                  type="number"
                  min="1000"
                  max="3000"
                  id="add-year"
                  name="year"
                  [(ngModel)]="year"
                  (ngModelChange)="revalidate()"
                />
              </ui-field>
              <ui-field label="Note">
                <textarea
                  uiFieldControl
                  name="review"
                  maxlength="20000"
                  [(ngModel)]="review"
                ></textarea>
              </ui-field>
            </details>
            @if (manualError()) {
              <p class="local-error" role="alert">{{ manualError() }}</p>
            }
            <div class="button-row">
              <ui-button variant="primary" type="submit" [disabled]="busy()">
                {{ busy() ? "Adding…" : kind === "artist" ? "Follow artist" : "Add to library" }}
              </ui-button>
              <a
                [routerLink]="fromSearch ? '/media/search' : '/media/library'"
                [queryParams]="fromSearch ? searchReturn() : libraryReturn"
              >Cancel</a>
            </div>
          </form>
        </ui-card>
      </section>
    }
    <details class="source-details">
      <summary>
        {{
          coverageError() && !querySources().length
            ? "Provider coverage could not be loaded"
            : "Provider coverage"
        }}
      </summary>
      @if (coverageLoading()) {
        <p role="status">Checking which sources cover this type…</p>
      }
      @if (querySources().length) {
        <ul>
          @for (source of querySources(); track $index) {
            <li [attr.data-state]="source.state">
              {{ source.id }} · {{ source.kinds.join(", ") }} ·
              {{ source.coverage }} · {{ source.state }}
              @if (source.reason) {
                — {{ source.reason }}
              }
              @if (source.cached) {
                · Cached
              }
            </li>
          }
        </ul>
      } @else {
        @if (coverageError()) {
          <p role="status">{{ coverageError() }}</p>
        }
        <ul>
          @for (source of coverage(); track $index) {
            <li [attr.data-state]="source.state">{{ coverageLine(source) }}</li>
          }
        </ul>
      }
    </details>
  </main>`,
})
export class SearchComponent {
  private readonly session = inject(SESSION_CONTEXT);
  private readonly ownerId = this.session.currentUser?.id;
  private get ownsSession(): boolean {
    return !!this.ownerId && this.ownerId === this.session.currentUser?.id;
  }
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmService);
  readonly kinds = kinds;
  readonly shortQueryHint = "Enter at least 2 characters.";
  readonly typed = new Subject<void>();
  readonly manualEntry = this.route.snapshot.routeConfig?.path === "add";
  readonly discoverEntry = this.route.snapshot.routeConfig?.path === "discover";
  readonly fromSearch = this.route.snapshot.queryParamMap.has("fromKind") ||
    this.route.snapshot.queryParamMap.has("q");
  readonly libraryReturn = captureParams(this.route.snapshot.queryParamMap.get("kind") || "");
  readonly coverageLine = coverageText;
  readonly captureRetryOpen = retryOpen;
  q = "";
  kind = "all";
  title = "";
  creator = "";
  year: number | null = null;
  review = "";
  private offset = 0;
  private originQuery = "";
  private originKind = "";
  private originScroll = 0;
  private pendingScroll: number | null = null;
  private trackedQ = "";
  private trackedKind = "";
  private saveEpoch = 0;
  private draftEpoch = 0;
  private coverageEpoch = 0;
  private coverageKind = "";
  private saved = false;
  submitted = false;
  readonly result = signal<SearchResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal("");
  readonly manualError = signal("");
  readonly busy = signal(false);
  readonly errors = signal<AddErrors>({});
  readonly saving = signal("");
  readonly saveErrors = signal<Record<string, string>>({});
  readonly searchRetries = signal(0);
  readonly coverage = signal<CoverageSource[]>([]);
  readonly coverageLoading = signal(false);
  readonly coverageError = signal("");
  readonly popular = inject(PopularMoviesService);
  readonly popularBusy = signal("");
  readonly popularErrors = signal<Record<string, string>>({});
  readonly popularSkeleton = [1, 2, 3, 4];
  readonly art = safeArt;
  readonly tonightSaved = signal<MediaCard[]>([]);
  readonly rediscover = signal<MediaCard[]>([]);
  readonly tonightTags = signal<string[]>([]);
  readonly tonightTag = signal("");
  readonly tonightAvailable = signal(0);
  readonly tonightLoading = signal(false);
  readonly tonightError = signal("");
  private readonly popularInflight = new Set<string>();
  private readonly popularAttempt = new Map<string, number>();
  private readonly saveInflight = new Set<string>();
  private focusTimer = 0;
  private scrollTimer = 0;
  private readonly captureManualClick = (event: Event): void => {
    if (!(event instanceof MouseEvent) || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("a");
    if (!(link instanceof HTMLAnchorElement)) return;
    if (new URL(link.href, window.location.origin).pathname !== "/media/add") return;
    event.preventDefault();
    event.stopPropagation();
    void this.router.navigate(["/media/add"], {
      queryParams: manualRouteParams(this.q, this.kind, window.scrollY),
    });
  };
  @ViewChild("optionalDetails")
  private optionalDetails?: ElementRef<HTMLDetailsElement>;
  constructor() {
    const initial = this.route.snapshot.queryParamMap;
    this.q = initial.get("q") || "";
    this.kind = selectedKind(initial.get("kind"), this.manualEntry);
    this.trackedQ = this.q;
    this.trackedKind = this.kind;
    this.offset = Number(initial.get("offset") || 0);
    this.title = this.manualEntry ? (initial.get("title") ?? this.q) : "";
    if (this.manualEntry) {
      this.originQuery = initial.get("q") || "";
      this.originKind = selectedKind(initial.get("fromKind") || initial.get("kind"), false);
      const top = Number(initial.get("scroll") || 0);
      this.originScroll = Number.isFinite(top) && top > 0 ? Math.round(top) : 0;
    } else {
      document.addEventListener("click", this.captureManualClick, true);
    }
    let previous = this.popular.state();
    effect(() => {
      const state = this.popular.state();
      const count = this.popular.rows().length;
      const target = popularFocus(previous, state, count);
      previous = state;
      if (target) this.focusSoon(target);
    });
    this.destroy.onDestroy(() => {
      document.removeEventListener("click", this.captureManualClick, true);
      window.clearTimeout(this.focusTimer);
      window.clearTimeout(this.scrollTimer);
    });
    this.session.cleared$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.clearDraft();
      this.tonightSaved.set([]);
      this.rediscover.set([]);
      this.tonightTags.set([]);
      this.tonightAvailable.set(0);
    });
    if (this.discoverEntry) this.loadTonight();
    this.typed
      .pipe(debounceTime(350), takeUntilDestroyed())
      .subscribe(() => this.search());
    this.route.queryParamMap
      .pipe(
        tap((params) => this.syncQuery(params)),
        switchMap((params) =>
          this.manualEntry || this.queryLength < 2
            ? of(null)
            : this.http
                .get<SearchResponse>("/media/api/search", {
                  params: {
                    q: this.q,
                    kind: this.kind,
                    offset: this.offset,
                    limit: 20,
                    retry: params.get("retry") ? "true" : "false",
                  },
                })
                .pipe(
                  catchError((failure) => {
                    this.error.set(errorCopy(failure));
                    return of(null);
                  }),
                ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        if (response) this.result.set(response);
        this.loading.set(false);
        const limitFocused =
          !retryOpen(this.searchRetries()) && !!(this.error() || response?.partial);
        if (limitFocused) {
          this.focusSoon(this.error() ? "search-retry-limit" : "search-partial-limit");
        }
        if (!this.manualEntry && this.pendingScroll !== null) this.restoreScrollSoon(!limitFocused);
      });
  }
  get queryLength(): number {
    return [...this.q.trim()].length;
  }
  chooseTonightTag(tag: string): void {
    this.tonightTag.set(tag);
    this.loadTonight();
  }
  chooseTonightAvailable(minutes: number): void {
    this.tonightAvailable.set(minutes);
  }
  tonightUnfinished(): MediaCard[] {
    return tonightBuckets(this.tonightSaved(), null).unfinished as MediaCard[];
  }
  tonightKnown(): MediaCard[] {
    const available = this.tonightAvailable();
    return tonightBuckets(this.tonightSaved(), available > 0 ? available : null).known as MediaCard[];
  }
  unknownRuntime(): MediaCard[] {
    return tonightBuckets(this.tonightSaved(), null).unknown as MediaCard[];
  }
  tonightHasKnownRuntime(): boolean {
    return tonightBuckets(this.tonightSaved(), null).known.length > 0;
  }
  runtimeCopy(item: MediaCard): string {
    return runtimeLabel(item);
  }
  loadTonight(): void {
    if (this.manualEntry || !this.ownsSession) return;
    this.tonightLoading.set(true);
    this.tonightError.set("");
    const tag = this.tonightTag();
    const unfinishedParams = (status: string): Record<string, string> => {
      const params: Record<string, string> = { status, limit: "100", sort: "activity" };
      if (tag) params["tags"] = tag;
      return params;
    };
    forkJoin({
      progress: this.http.get<LibraryResponse>("/media/api/library", {
        params: unfinishedParams("in_progress"),
      }),
      paused: this.http.get<LibraryResponse>("/media/api/library", {
        params: unfinishedParams("paused"),
      }),
      completed: this.http.get<LibraryResponse>("/media/api/library", {
        params: { status: "completed", limit: "8", sort: "activity" },
      }),
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ progress, paused, completed }) => {
          if (!this.ownsSession) return;
          this.tonightSaved.set(mergeLibraryItems([progress, paused]) as MediaCard[]);
          this.rediscover.set(completed.items.slice(0, 8));
          this.tonightTags.set(progress.available_tags ?? paused.available_tags ?? []);
          this.tonightLoading.set(false);
        },
        error: (failure: unknown) => {
          if (!this.ownsSession) return;
          this.tonightError.set(errorCopy(failure));
          this.tonightLoading.set(false);
        },
      });
  }
  searchReturn(): { q?: string; kind?: string; scroll?: string } {
    return searchReturnParams(this.originQuery, this.originKind, this.originScroll);
  }
  querySources(): SourceState[] {
    return this.result()?.sources ?? [];
  }
  onKind(): void {
    this.revalidate();
    const shown = this.route.snapshot.queryParamMap.get("kind");
    if (this.kind === selectedKind(shown, this.manualEntry)) return;
    if (this.manualEntry) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { kind: this.kind },
        queryParamsHandling: "merge",
      });
      return;
    }
    this.search();
  }
  search(retry = false): void {
    if (this.manualEntry) return;
    // Only Retry may repeat a committed search. Enter and debounce can both fire.
    const sameSearch = this.q.trim() === this.trackedQ && this.kind === this.trackedKind;
    if (!retry && sameSearch) return;
    if (retry && !retryOpen(this.searchRetries())) return;
    if (retry) this.searchRetries.update((used) => used + 1);
    this.pendingScroll = null;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.q.trim() || null,
        kind: this.kind,
        offset: retry && sameSearch ? this.offset : 0,
        retry: retry ? Date.now() : null,
      },
    });
  }
  manualAddParams() {
    return manualRouteParams(this.q, this.kind, window.scrollY);
  }
  page(delta: number): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: "merge",
      queryParams: { offset: Math.max(0, this.offset + delta), retry: null, scroll: null },
    });
  }
  openPopular(): void {
    this.popular.load();
  }
  retryPopular(): void {
    this.popular.retry();
  }
  popularKey(item: SearchHit): string {
    return item.source + "|" + item.source_id;
  }
  clearArt(item: SearchHit): void {
    item.artwork_url = null;
  }
  addPopular(item: SearchHit): void {
    const key = this.popularKey(item);
    if (item.already_saved || this.popularInflight.has(key)) return;
    const attempt = (this.popularAttempt.get(key) ?? 0) + 1;
    const epoch = this.saveEpoch;
    this.popularAttempt.set(key, attempt);
    this.popularInflight.add(key);
    this.popularBusy.set(key);
    this.popularErrors.update((errors) => ({ ...errors, [key]: "" }));
    this.http
      .post<Detail>("/media/api/library/from-provider", {
        source: item.source,
        source_id: item.source_id,
        kind: item.kind,
        title: item.title,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (detail) => {
          if (this.popularAttempt.get(key) !== attempt) return;
          if (!acceptCaptureResult(epoch, this.saveEpoch, this.ownsSession)) {
            this.finishPopular(key, "");
            return;
          }
          this.popular.markSaved(key, detail.id);
          this.finishPopular(key, "");
        },
        error: (failure) => {
          if (this.popularAttempt.get(key) !== attempt) return;
          if (!acceptCaptureResult(epoch, this.saveEpoch, this.ownsSession)) {
            this.finishPopular(key, "");
            return;
          }
          this.finishPopular(key, errorCopy(failure));
        },
      });
  }
  save(item: SearchHit): void {
    const key = item.source + item.source_id;
    if (item.already_saved || this.saveInflight.has(key)) return;
    const epoch = this.saveEpoch;
    this.saveInflight.add(key);
    this.saving.set(key);
    this.saveErrors.update((current) => ({ ...current, [key]: "" }));
    this.http
      .post<Detail>("/media/api/library/from-provider", {
        source: item.source,
        source_id: item.source_id,
        kind: item.kind,
        title: item.title,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (detail) => {
          this.saveInflight.delete(key);
          if (this.saving() === key) this.saving.set("");
          if (!acceptCaptureResult(epoch, this.saveEpoch, this.ownsSession)) return;
          item.already_saved = true;
          item.saved_id = detail.id;
          item.metadata_pending = detail.catalog?.extra?.["metadata_pending"] === true;
          this.result.update((current) => (current ? { ...current } : current));
        },
        error: (failure) => {
          this.saveInflight.delete(key);
          if (this.saving() === key) this.saving.set("");
          if (!acceptCaptureResult(epoch, this.saveEpoch, this.ownsSession)) return;
          this.saveErrors.update((current) => ({
            ...current,
            [key]: errorCopy(failure),
          }));
        },
      });
  }
  revalidate(): void {
    if (this.submitted) {
      this.errors.set(
        validateAdd({ title: this.title, kind: this.kind, year: this.year }),
      );
    }
  }
  focusFirstInvalid(): void {
    const current = this.errors();
    for (const key of FIELD_ORDER) {
      if (!current[key as keyof AddErrors]) continue;
      if (key === "year" && this.optionalDetails) {
        this.optionalDetails.nativeElement.open = true;
      }
      document.getElementById("add-" + key)?.focus();
      return;
    }
  }
  canLeave(): boolean | Promise<boolean> {
    return (
      !this.ownsSession ||
      this.saved ||
      !(this.title || this.creator || this.review) ||
      this.confirm.ask(
        "Leave this draft?",
        "This item has not been added yet.",
        "Leave draft",
        "Keep editing",
      )
    );
  }
  @HostListener("window:beforeunload", ["$event"])
  unload(event: BeforeUnloadEvent): void {
    if (this.ownsSession && !this.saved && (this.title || this.review)) {
      event.preventDefault();
      event.returnValue = "";
    }
  }
  saveManual(): void {
    if (this.busy()) return;
    this.submitted = true;
    const problems = validateAdd({ title: this.title, kind: this.kind, year: this.year });
    this.errors.set(problems);
    if (Object.keys(problems).length) {
      this.focusFirstInvalid();
      return;
    }
    const epoch = this.draftEpoch;
    const kind = this.kind as Kind;
    this.manualError.set("");
    this.busy.set(true);
    this.http
      .post<Detail>("/media/api/library", {
        title: this.title,
        kind,
        creator: this.creator || null,
        year: this.year,
        review: this.review || null,
        status: kind === "artist" ? "following" : "want",
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (detail) => {
          if (!acceptCaptureResult(epoch, this.draftEpoch, this.ownsSession)) {
            this.busy.set(false);
            return;
          }
          this.saved = true;
          this.router.navigate(["/media/item", detail.id]);
        },
        error: (failure) => {
          if (!acceptCaptureResult(epoch, this.draftEpoch, this.ownsSession)) {
            this.busy.set(false);
            return;
          }
          this.manualError.set(errorCopy(failure));
          this.busy.set(false);
        },
      });
  }
  private syncQuery(params: ParamMap): void {
    const nextQ = params.get("q") || "";
    const nextKind = selectedKind(params.get("kind"), this.manualEntry);
    if (nextQ !== this.trackedQ || nextKind !== this.trackedKind) {
      this.searchRetries.set(0);
      this.saveEpoch += 1;
      if (nextKind !== this.trackedKind) this.draftEpoch += 1;
      this.trackedQ = nextQ;
      this.trackedKind = nextKind;
      // The field updates before navigation, so compare the committed query.
      this.result.set(null);
    }
    if (nextQ !== this.q || nextKind !== this.kind) this.result.set(null);
    this.q = nextQ;
    this.kind = nextKind;
    this.offset = Number(params.get("offset") || 0);
    this.error.set("");
    this.loading.set(!this.manualEntry && this.queryLength >= 2);
    if (!this.manualEntry) this.noteReturnScroll(params);
    this.loadCoverage(nextKind || "all");
  }
  private noteReturnScroll(params: ParamMap): void {
    const raw = params.get("scroll");
    const top = raw === null ? NaN : Number(raw);
    this.pendingScroll = Number.isFinite(top) && top >= 0 ? Math.round(top) : null;
    if (this.pendingScroll !== null && this.queryLength < 2) this.restoreScrollSoon(true);
  }
  private restoreScrollSoon(focusQuery: boolean): void {
    const top = this.pendingScroll;
    if (top === null) return;
    window.clearTimeout(this.scrollTimer);
    this.scrollTimer = window.setTimeout(() => {
      if (this.pendingScroll !== top) return;
      if (focusQuery) {
        const input = document.getElementById("capture-query");
        if (input instanceof HTMLElement) input.focus({ preventScroll: true });
      }
      window.scrollTo({ top, left: 0, behavior: "instant" });
      this.pendingScroll = null;
    });
  }
  private loadCoverage(kind: string): void {
    if (kind === this.coverageKind) return;
    this.coverageKind = kind;
    const epoch = ++this.coverageEpoch;
    this.coverage.set([]);
    this.coverageLoading.set(true);
    this.coverageError.set("");
    this.http
      .get<{ sources: CoverageSource[] }>("/media/api/capture/coverage", {
        params: { kind },
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (body) => {
          if (epoch !== this.coverageEpoch) return;
          this.coverage.set(Array.isArray(body?.sources) ? body.sources : []);
          this.coverageLoading.set(false);
        },
        error: () => {
          if (epoch !== this.coverageEpoch) return;
          this.coverage.set([]);
          this.coverageLoading.set(false);
          this.coverageError.set(
            "Provider coverage could not be loaded. No search result was invented.",
          );
        },
      });
  }
  private clearDraft(): void {
    this.title = "";
    this.creator = "";
    this.year = null;
    this.review = "";
    this.saved = true;
    this.draftEpoch += 1;
    this.saveEpoch += 1;
    this.errors.set({});
    this.manualError.set("");
    this.busy.set(false);
  }
  private finishPopular(key: string, message: string): void {
    this.popularInflight.delete(key);
    if (this.popularBusy() === key) this.popularBusy.set("");
    this.popularErrors.update((errors) => ({ ...errors, [key]: message }));
  }
  private focusSoon(id: string): void {
    window.clearTimeout(this.focusTimer);
    this.focusTimer = window.setTimeout(() => {
      const host = document.getElementById(id);
      if (!host) return;
      const button = host.querySelector("button, a");
      (button instanceof HTMLElement ? button : host).focus();
    });
  }
}
