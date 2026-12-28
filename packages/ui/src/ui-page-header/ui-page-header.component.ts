import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import { ReturnLinkDirective } from "./return-link.directive";

@Component({
  selector: "ui-page-header",
  standalone: true,
  imports: [RouterLink, ReturnLinkDirective],
  templateUrl: "./ui-page-header.component.html",
  styleUrl: "./ui-page-header.component.css",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiPageHeaderComponent {
  title = input.required<string>();
  subtitle = input<string | undefined>(undefined);
  eyebrow = input<string | undefined>(undefined);
  /** Link shown above the eyebrow. Label keeps the existing back copy. */
  backLabel = input<string | undefined>(undefined);
  backLink = input<string | undefined>(undefined);
  backSource = input<string | undefined>(undefined);
  /** Keeps an existing programmatic focus target, such as the library heading. */
  titleId = input<string | undefined>(undefined);
  /** Stays -1 unless a caller sets one, so the next render does not clear navigation focus. */
  titleTabIndex = input(-1);
  embedded = input(false);
  /**
   * Section roots keep one h1 for the shell focus move and assistive tech,
   * and clip that title out of view. The nav already names the section.
   */
  concealTitle = input(false);
  /**
   * Working pages use the sans page role. Hub dates and public titles use the
   * serif title role.
   */
  titleRole = input<"page" | "title">("page");
}
