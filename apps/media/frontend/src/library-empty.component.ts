import { Component, computed, input, output } from "@angular/core";
import { UiButtonComponent, UiEmptyStateComponent } from "@vivek/ui";
import { emptyLibraryCopy } from "./library-filters.mjs";

@Component({
  selector: "media-library-empty",
  standalone: true,
  imports: [UiButtonComponent, UiEmptyStateComponent],
  styles: [`
    :host {
      display: block;
      grid-column: 1 / -1;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-2);
    }
  `],
  template: `<ui-empty-state [title]="copy().title" [message]="copy().message">
    <div class="actions">
      @if (filtered()) {
        <ui-button (clicked)="clearFilters.emit()">Clear filters</ui-button>
      } @else {
        <ui-button
          href="/media/search"
          [queryParams]="kind() ? { kind: kind() } : undefined"
          label="Search Media"
        />
        @if (kind()) {
          <ui-button variant="ghost" href="/media/library" label="All items" />
        }
      }
    </div>
  </ui-empty-state>`,
})
export class LibraryEmptyComponent {
  readonly kind = input.required<string>();
  readonly filtered = input.required<boolean>();
  readonly clearFilters = output<void>();
  readonly copy = computed(() => emptyLibraryCopy(this.kind(), this.filtered()));
}
