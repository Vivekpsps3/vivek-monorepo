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
  private readonly trigger =
    viewChild.required<ElementRef<HTMLButtonElement>>("trigger");
  private readonly panel =
    viewChild.required<ElementRef<HTMLElement>>("panel");

  private readonly seq = ++uiMenuSeq;
  readonly triggerId = `ui-menu-trigger-${this.seq}`;
  readonly panelId = `ui-menu-${this.seq}`;

  readonly open = signal(false);
  readonly openUp = signal(false);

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
    const target = (event.target as HTMLElement).closest("[uiMenuItem]");
    if (!target) return;
    const item = this.items().find((candidate) => candidate.element === target);
    if (!item || item.isDisabled) return;
    this.activate(item);
  }

  onPanelKeydown(event: KeyboardEvent): void {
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
        // Close and refocus the trigger, but let the Tab proceed.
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
    if (this.open()) this.releasePanel();
  }

  private releasePanel(): void {
    window.removeEventListener("resize", this.placePanel);
    releaseOpenMenu(this);
  }

  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.releasePanel();
    // The next keyboard command can arrive before the coalesced render.
    // Closed-menu guards must see the hidden panel before focus returns.
    this.change.detectChanges();
    this.opened.emit(false);
  }

  private openMenu(focus: "first" | "last" | "none"): void {
    claimOpenMenu(this);
    this.open.set(true);
    this.opened.emit(true);
    // Measure the visible panel and settle its position before focus can
    // scroll the document or a second command can hit the wrong item.
    this.placePanel();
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
      // Move the page just enough to show the trigger and all its actions.
      // Only menus taller than the usable screen need their own scrollbar.
      const available = window.innerHeight - header - anchor.height - gap - 16;
      panel.style.maxHeight = `${Math.max(0, available)}px`;
      panel.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    const active = document.activeElement;
    if (active && panel.contains(active)) active.scrollIntoView({ block: "nearest" });
  };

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
