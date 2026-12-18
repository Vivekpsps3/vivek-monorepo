import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReturnContext, UiButtonComponent, UiIconComponent, vaultReturnQuery } from '@vivek/ui';
import { PixelsPreferences } from './pixels-preferences';
import type { FinanceJoinStatus } from './pixels.types';

@Component({
  selector: 'app-year-toolbar',
  standalone: true,
  imports: [RouterLink, UiButtonComponent, UiIconComponent],
  templateUrl: './year-toolbar.component.html',
  styleUrl: './year-toolbar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearToolbarComponent {
  protected readonly context = inject(ReturnContext);
  protected readonly returnQuery = vaultReturnQuery;
  private readonly preferences = inject(PixelsPreferences);

  year = input.required<number>();
  unlockSource = input('/pixels');
  financeStatus = input<FinanceJoinStatus | null>(null);
  shift = output<number>();

  readonly viewLabel = computed(() => this.preferences.view() === 'grid' ? 'View as table' : 'View as grid');

  toggleView(): void {
    this.preferences.setView(this.preferences.view() === 'grid' ? 'table' : 'grid');
  }
}
