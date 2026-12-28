import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { AccountsHallComponent } from '../accounts-hall/accounts-hall.component';
import { AssetsLiabilitiesComponent } from '../assets-liabilities/assets-liabilities.component';
import { PortfolioComponent } from '../portfolio/portfolio.component';
import { PlanningStudyComponent } from '../planning-study/planning-study.component';
import { TreasuryGalleryComponent } from '../treasury-gallery/treasury-gallery.component';
import { UiButtonComponent, UiPageHeaderComponent } from '@vivek/ui';
import { townTreasuryEntry } from '../core/layout/finance-navigation';

@Component({
  selector: 'app-have-hub',
  standalone: true,
  imports: [AssetsLiabilitiesComponent, AccountsHallComponent, PortfolioComponent, TreasuryGalleryComponent, PlanningStudyComponent, UiPageHeaderComponent, UiButtonComponent],
  template: `
    <div class="page">
      @if (fromTown) {
        <nav class="treasury-rooms" aria-label="Treasury rooms">
          <ui-button variant="secondary" href="/town" [queryParams]="{ building: 'treasury' }" label="Return to Town" />
          @for (room of rooms; track room.tab) {
            <ui-button variant="secondary" [href]="treasuryEntry.path" [queryParams]="{ ...treasuryEntry.query, t: room.tab }"
              [label]="room.label" [pressed]="room.tab === tab" [ariaCurrent]="room.tab === tab ? 'page' : null" />
          }
        </nav>
      }
      @if (tab === 'holdings') {
        <ui-page-header title="Holdings" />
        <app-portfolio [embedded]="true" />
      } @else if (tab === 'hall') {
        <app-accounts-hall />
      } @else if (tab === 'gallery') {
        <app-treasury-gallery />
      } @else if (tab === 'study') {
        <app-planning-study />
      } @else {
        <app-assets-liabilities />
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
      max-width: 100%;
    }

    .page {
      min-width: 0;
    }

    .treasury-rooms {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-end: var(--space-4);
      padding-block-end: var(--space-3);
      border-bottom: 1px solid var(--rule);
    }

    .treasury-rooms ui-button {
      min-height: 44px;
    }

    app-assets-liabilities,
    app-accounts-hall,
    app-portfolio,
    app-treasury-gallery,
    app-planning-study {
      display: block;
      min-width: 0;
      max-width: 100%;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HaveHubComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private destroy = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);
  tab = 'assets';
  protected fromTown = false;
  protected readonly treasuryEntry = townTreasuryEntry;
  protected readonly rooms = [
    { tab: 'hall', label: 'Accounts hall' },
    { tab: 'gallery', label: 'Treasury gallery' },
    { tab: 'study', label: 'Planning study' },
  ];

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      const requested = params.get('t');
      const isTreasuryRoom = this.rooms.some(room => room.tab === requested);
      this.tab = requested && (requested === 'holdings' || isTreasuryRoom) ? requested : 'assets';
      this.fromTown = isTreasuryRoom && params.get('entry') === townTreasuryEntry.query.entry;
      this.cdr.markForCheck();
    });
  }
}
