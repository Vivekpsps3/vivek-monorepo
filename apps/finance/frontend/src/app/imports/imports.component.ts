import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ReturnContext, ReturnLinkDirective, UiButtonComponent, UiPageHeaderComponent } from '@vivek/ui';
import { FinanceLockService } from '../core/finance-lock.service';
import { financeSettingsTasks } from '../core/layout/finance-navigation';
import { PortfolioComponent } from '../portfolio/portfolio.component';
import { TransactionsComponent } from '../transactions/transactions.component';

@Component({
  selector: 'app-imports',
  standalone: true,
  imports: [ReturnLinkDirective, UiPageHeaderComponent, UiButtonComponent, TransactionsComponent, PortfolioComponent],
  templateUrl: './imports.component.html',
  styleUrl: './imports.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportsComponent implements OnInit {
  readonly tasks = financeSettingsTasks;
  private readonly returns = inject(ReturnContext);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly locks = inject(FinanceLockService);
  private closed = false;
  start: 'bank' | 'fidelity' | 'activity-export' | 'holdings-export' | null = null;

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.closed = true;
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const start = params.get('start');
      const next = start === 'bank' || start === 'fidelity' || start === 'activity-export' || start === 'holdings-export'
        ? start : null;
      const closedBank = this.start === 'bank' && next !== 'bank';
      this.start = next;
      if (next === 'activity-export' || next === 'holdings-export') {
        // Wait for the route heading to receive its default focus first.
        setTimeout(() => {
          if (!this.closed && this.start === next) {
            this.host.nativeElement.querySelector<HTMLButtonElement>(`[data-export="${next}"] button`)?.focus();
          }
        });
      } else if (closedBank && !next) {
        setTimeout(() => this.focusBankImportOpener());
      }
      this.cdr.markForCheck();
    });
  }

  /** Cancel and Done return focus to the bank Import button. */
  private focusBankImportOpener(): void {
    if (this.closed) return;
    const button = this.host.nativeElement.querySelector('.header-actions button');
    if (button instanceof HTMLElement) button.focus();
  }

  openSettings(event: MouseEvent, task: typeof financeSettingsTasks[number]['id']): void {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.router.navigate(['/settings/finance'], {
      queryParams: { task },
      state: this.returns.startSettings(this.router.url, task),
    });
  }

  lockFinance(): void {
    void this.locks.lockNow();
  }
}
