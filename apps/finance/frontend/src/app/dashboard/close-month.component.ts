import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { todayIsoDate } from '@vivek/browser';
import type { Asset, FixedExpense, Holding, Liability, Subscription, Transaction } from '../models/transaction.model';
import { closeMonthCoverageNote, closeMonthGroups, closeMonthItems, closeMonthWindowLabel, type CloseMonthItem } from '../utils/close-month';

@Component({
  selector: 'app-close-month',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './close-month.component.html',
  styleUrl: './close-month.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CloseMonthComponent {
  @Input() month = '';
  @Input() transactions: Transaction[] = [];
  @Input() bills: FixedExpense[] = [];
  @Input() subscriptions: Subscription[] = [];
  @Input() assets: Asset[] = [];
  @Input() liabilities: Liability[] = [];
  @Input() holdings: Holding[] = [];

  readonly coverageNote = closeMonthCoverageNote();

  get today(): string {
    return todayIsoDate();
  }

  get groups() {
    return closeMonthGroups(this.items);
  }

  get items(): CloseMonthItem[] {
    return closeMonthItems({
      today: this.today,
      month: this.month,
      transactions: this.transactions,
      bills: this.bills,
      subscriptions: this.subscriptions,
      assets: this.assets,
      liabilities: this.liabilities,
      holdings: this.holdings,
    });
  }

  get windowLabel(): string {
    return closeMonthWindowLabel(this.month, this.today);
  }

  kindLabel(kind: CloseMonthItem['kind']): string {
    switch (kind) {
      case 'classification': return 'Classification';
      case 'duplicate': return 'Possible duplicate';
      case 'commitment': return 'Unmatched commitment';
      case 'stale-balance': return 'Stale balance';
      case 'stale-quote': return 'Stale quote';
    }
  }
}
