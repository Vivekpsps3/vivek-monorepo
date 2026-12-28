import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { Params, RouterLink } from "@angular/router";
import { ReturnLinkDirective } from "../ui-page-header/return-link.directive";

export type UiButtonVariant =
  "primary" | "secondary" | "ghost" | "danger" | "danger-ghost";
export type UiButtonSize = "sm" | "md";

@Component({
  selector: "ui-button",
  standalone: true,
  imports: [RouterLink, ReturnLinkDirective],
  templateUrl: "./ui-button.component.html",
  styleUrl: "./ui-button.component.css",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    tabindex: "-1",
    "(focus)": "onHostFocus()",
  },
})
export class UiButtonComponent implements AfterViewChecked {
  private readonly host = inject(ElementRef<HTMLElement>);
  variant = input<UiButtonVariant>("primary");
  size = input<UiButtonSize>("md");
  disabled = input(false);
  /** Stays in the tab order. Native disabled is only for an in-flight busy state. */
  ariaDisabled = input(false);
  describedBy = input<string | undefined>(undefined);
  /** Selected preset. Undefined leaves aria-pressed unset. */
  pressed = input<boolean | null>(null);
  busy = input(false);
  type = input<"button" | "submit" | "reset">("button");
  ariaLabel = input<string | undefined>(undefined);
  /** Passed through to the inner button so the state stays on the control. */
  ariaExpanded = input<boolean | null>(null);
  ariaControls = input<string | undefined>(undefined);
  tooltip = input<string | undefined>(undefined);
  /** Marks the current item in a set. Undefined leaves aria-current unset. */
  ariaCurrent = input<string | null>(null);
  /** In-app path. Renders a link instead of a button. */
  href = input<string | undefined>(undefined);
  replaceUrl = input(false);
  /** Owner-bound return path. Renders a link that restores eligible history. */
  returnLink = input<string | undefined>(undefined);
  returnSource = input<string | undefined>(undefined);
  returnFallback = input<string | undefined>(undefined);
  /** Visible text when `href` or `returnLink` is set. Projected nodes move into the inner control. */
  label = input<string | undefined>(undefined);
  queryParams = input<Params | undefined>(undefined);
  state = input<Record<string, unknown> | undefined>(undefined);

  clicked = output<MouseEvent>();

  ngAfterViewChecked(): void {
    this.placeProjectedContent();
    this.placeHostAria();
  }

  /** Consumers still set aria-expanded on the host. The inner control owns it. */
  private placeHostAria(): void {
    const root = this.host.nativeElement;
    const control = root.querySelector(":scope > a.ui-btn, :scope > button.ui-btn");
    if (!(control instanceof HTMLElement)) return;
    for (const name of ["aria-expanded", "aria-controls", "aria-pressed"] as const) {
      if (!root.hasAttribute(name)) continue;
      if (!control.hasAttribute(name)) control.setAttribute(name, root.getAttribute(name)!);
      root.removeAttribute(name);
    }
  }

  /** Href and button branches cannot both own `ng-content`, so project onto the host and move it in. */
  private placeProjectedContent(): void {
    const root = this.host.nativeElement;
    const control = root.querySelector(":scope > a.ui-btn, :scope > button.ui-btn");
    if (!(control instanceof HTMLElement)) return;
    for (const node of Array.from(root.childNodes) as Node[]) {
      if (node === control || node.nodeType === Node.COMMENT_NODE) continue;
      control.appendChild(node);
    }
  }

  hostClass = computed(() => {
    const v = this.variant();
    const s = this.size();
    return `ui-btn ui-btn--${v} ui-btn--${s}`;
  });

  onHostFocus(): void {
    const inner = this.host.nativeElement.querySelector("a, button");
    if (inner instanceof HTMLElement && document.activeElement === this.host.nativeElement) {
      inner.focus();
    }
  }

  onClick(event: MouseEvent): void {
    if (this.disabled() || this.ariaDisabled() || this.busy()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.type() === "button") {
      event.preventDefault();
    }
    this.clicked.emit(event);
  }
}
