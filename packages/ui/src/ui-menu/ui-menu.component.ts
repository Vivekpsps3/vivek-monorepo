import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  contentChildren,
  inject,
  input,
  output,
  signal,
  viewChild,
  type OnDestroy,
} from "@angular/core";
import { UiIconComponent, type UiIconName } from "../ui-icon/ui-icon.component";
import {
  overlayEnterMs,
  overlayExitMs,
  overlayPrivacyCutActive,
  overlayTravelPx,
  playTranslateY,
  readEasing,
  readVaultOverlayMark,
  registerOverlayCut,
  vaultLockRequiresCut,
  type VaultOverlayMark,
} from "../overlay-motion";
import { SESSION_CONTEXT } from "../session-context";
import { UiMenuItemDirective } from "./ui-menu-item.directive";

let uiMenuSeq = 0;

/** The one menu open at a time; opening a menu closes any other. */
const openMenuSlot: { current: UiMenuComponent | null } = { current: null };

function claimOpenMenu(menu: UiMenuComponent): void {
  if (openMenuSlot.current && openMenuSlot.current !== menu) {
    openMenuSlot.current.close();
  }
  openMenuSlot.current = menu;
}

function releaseOpenMenu(menu: UiMenuComponent): void {
  if (openMenuSlot.current === menu) openMenuSlot.current = null;
}

/**
 * A menu button: a `ui-button`-styled trigger plus a panel of `uiMenuItem`
 * buttons.
 *
 * The panel renders inside the host (no portal), and the host is
 * `position: relative`. Callers must not place a menu inside an
 * `overflow: hidden` ancestor that would clip the panel; feature code places
 * menus where nothing clips.
 */
@Component({
  selector: "ui-menu",
  standalone: true,
  imports: [UiIconComponent],
  templateUrl: "./ui-menu.component.html",
  styleUrls: ["../ui-button/ui-button.component.css", "./ui-menu.component.css"],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiMenuComponent implements OnDestroy {
  label = input.required<string>();
  icon = input<UiIconName | undefined>(undefined);
  iconOnly = input(false);
  variant = input<"secondary" | "ghost">("secondary");
  align = input<"start" | "end">("end");

  opened = output<boolean>();

  private readonly items = contentChildren(UiMenuItemDirective);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly change = inject(ChangeDetectorRef);
  private readonly session = inject(SESSION_CONTEXT, { optional: true });
  private readonly trigger =
    viewChild.required<ElementRef<HTMLButtonElement>>("trigger");
  private readonly panel =
    viewChild.required<ElementRef<HTMLElement>>("panel");

  private readonly seq = ++uiMenuSeq;
  readonly triggerId = `ui-menu-trigger-${this.seq}`;
  readonly panelId = `ui-menu-${this.seq}`;

  readonly open = signal(false);
  readonly openUp = signal(false);
  readonly present = signal(false);
  readonly exiting = signal(false);
  private exitTimer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;
  private openedMark: VaultOverlayMark | null = null;
  private ownerId: number | null | undefined;
  private readonly releaseCut = registerOverlayCut(() => this.cutNow());
  private readonly sessionSubs: Array<{ unsubscribe(): void }> = [];

  constructor() {
    if (!this.session) return;
    this.ownerId = this.session.currentUser?.id ?? null;
    if (this.session.cleared$) {
      this.sessionSubs.push(this.session.cleared$.subscribe(() => this.cutNow()));
    }
    if (this.session.user$) {
      this.sessionSubs.push(
        this.session.user$.subscribe(user => {
          const next = user?.id ?? null;
          if (this.ownerId !== undefined && this.ownerId !== next) this.cutNow();
          this.ownerId = next;
        }),
      );
    }
  }

  triggerClasses(): string {
    const base = `ui-btn ui-btn--${this.variant()} ui-btn--md`;
    return this.iconOnly() ? `${base} ui-menu__trigger--icon-only` : base;
  }

  onTriggerClick(): void {
    if (this.open()) {
      this.close();
    } else {
      this.openMenu("none");
    }
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case "Enter":
      case " ":
      case "ArrowDown":
        event.preventDefault();
        if (!this.open()) this.openMenu("first");
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!this.open()) this.openMenu("last");
        break;
      case "Escape":
        if (!this.open()) break;
        event.preventDefault();
        this.close();
        break;
    }
  }

  onPanelClick(event: MouseEvent): void {
    if (!this.open()) return;
    const target = (event.target as HTMLElement).closest("[uiMenuItem]");
    if (!target) return;
    const item = this.items().find((candidate) => candidate.element === target);
    if (!item || item.isDisabled) return;
    this.activate(item);
  }

  onPanelKeydown(event: KeyboardEvent): void {
    if (!this.open()) return;
    const enabled = this.enabledItems();
    const active = document.activeElement as HTMLElement | null;
    const currentIndex = enabled.findIndex((item) => item.element === active);
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (enabled.length) enabled[(currentIndex + 1) % enabled.length].focus();
        break;
      case "ArrowUp":
        event.preventDefault();
        if (enabled.length) {
          enabled[
            (currentIndex - 1 + enabled.length) % enabled.length
          ].focus();
        }
        break;
      case "Home":
        event.preventDefault();
        enabled[0]?.focus();
        break;
      case "End":
        event.preventDefault();
        enabled[enabled.length - 1]?.focus();
        break;
      case "Escape":
        event.preventDefault();
        this.close();
        this.trigger().nativeElement.focus();
        break;
      case "Tab":
        this.close();
        this.trigger().nativeElement.focus();
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          this.typeahead(event.key, currentIndex, enabled);
        }
    }
  }

  @HostListener("document:pointerdown", ["$event"])
  onDocumentPointerDown(event: PointerEvent): void {
    if (!this.open()) return;
    if (!(this.host.nativeElement as HTMLElement).contains(event.target as Node)) {
      this.close();
    }
  }

  ngOnDestroy(): void {
    this.clearExitTimer();
    this.releaseCut();
    for (const sub of this.sessionSubs) sub.unsubscribe();
    if (this.open() || this.present()) this.releasePanel();
  }

  private releasePanel(): void {
    window.removeEventListener("resize", this.placePanel);
    releaseOpenMenu(this);
  }

  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.releasePanel();
    // Closed-menu guards must see aria-expanded false before focus returns.
    this.change.detectChanges();
    this.opened.emit(false);
    if (overlayPrivacyCutActive() || vaultLockRequiresCut(this.openedMark) || overlayExitMs() <= 0) {
      this.finishExit();
      this.change.detectChanges();
      return;
    }
    this.exiting.set(true);
    this.present.set(true);
    // Closed-menu guards must see aria-expanded false before focus returns.
    this.change.detectChanges();
    const panel = this.panel().nativeElement;
    playTranslateY(
      panel,
      overlayTravelPx("menu", this.openUp()),
      overlayExitMs(),
      readEasing("--ease-exit", "cubic-bezier(.4,0,1,1)"),
    );
    const generation = ++this.generation;
    this.exitTimer = setTimeout(() => {
      if (generation !== this.generation || this.open()) return;
      this.finishExit();
      this.change.detectChanges();
    }, overlayExitMs());
  }

  private cutNow(): void {
    this.generation += 1;
    this.clearExitTimer();
    if (this.open()) {
      this.open.set(false);
      this.releasePanel();
      this.opened.emit(false);
    }
    this.finishExit();
    this.change.detectChanges();
  }

  private finishExit(): void {
    this.clearExitTimer();
    this.exiting.set(false);
    this.present.set(false);
    this.openedMark = null;
    const panel = this.panel()?.nativeElement;
    if (panel) panel.style.transform = "";
  }

  private clearExitTimer(): void {
    if (this.exitTimer == null) return;
    clearTimeout(this.exitTimer);
    this.exitTimer = null;
  }

  private openMenu(focus: "first" | "last" | "none"): void {
    const interrupting = this.exiting();
    this.generation += 1;
    this.clearExitTimer();
    this.exiting.set(false);
    this.present.set(true);
    this.openedMark = readVaultOverlayMark();
    claimOpenMenu(this);
    this.open.set(true);
    this.opened.emit(true);
    this.placePanel();
    if (interrupting) this.playEnter();
    window.addEventListener("resize", this.placePanel);
    if (focus === "none") return;
    const enabled = this.enabledItems();
    const item = focus === "last" ? enabled.at(-1) : enabled[0];
    (item?.element ?? this.panel().nativeElement).focus();
  }

  private readonly placePanel = (): void => {
    this.openUp.set(false);
    this.change.detectChanges();
    const panel = this.panel().nativeElement;
    panel.style.translate = "";
    panel.style.maxHeight = "";
    panel.scrollTop = 0;
    const rect = panel.getBoundingClientRect();
    const right = document.documentElement.clientWidth - 8;
    const offset = Math.max(8 - rect.left, Math.min(0, right - rect.right));
    if (offset !== 0) panel.style.translate = `${offset}px`;

    const host = this.host.nativeElement;
    const header = parseFloat(getComputedStyle(host).getPropertyValue("--suite-header-height")) || 0;
    const anchor = host.getBoundingClientRect();
    const gap = rect.top - anchor.bottom;
    const above = anchor.top - gap - header - 8;
    if (rect.bottom > window.innerHeight && rect.height <= above) {
      this.openUp.set(true);
      this.change.detectChanges();
    } else if (rect.bottom > window.innerHeight) {
      const available = window.innerHeight - header - anchor.height - gap - 16;
      panel.style.maxHeight = `${Math.max(0, available)}px`;
      panel.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    const active = document.activeElement;
    if (active && panel.contains(active)) active.scrollIntoView({ block: "nearest" });
  };

  private playEnter(): void {
    const panel = this.panel().nativeElement;
    playTranslateY(
      panel,
      0,
      overlayEnterMs("menu"),
      readEasing("--ease-settle", "cubic-bezier(.2,.8,.2,1)"),
    );
  }

  private activate(item: UiMenuItemDirective): void {
    this.close();
    this.trigger().nativeElement.focus();
    queueMicrotask(() => item.fireSelect());
  }

  private typeahead(
    char: string,
    currentIndex: number,
    enabled: UiMenuItemDirective[],
  ): void {
    if (!enabled.length) return;
    const needle = char.toLowerCase();
    for (let step = 1; step <= enabled.length; step++) {
      const candidate = enabled[(currentIndex + step) % enabled.length];
      if (candidate.text.toLowerCase().startsWith(needle)) {
        candidate.focus();
        return;
      }
    }
  }

  private enabledItems(): UiMenuItemDirective[] {
    return this.items().filter((item) => !item.isDisabled);
  }
}
