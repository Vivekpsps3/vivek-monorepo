import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AccountsHallComponent } from '../accounts-hall/accounts-hall.component';
import { AssetsLiabilitiesComponent } from '../assets-liabilities/assets-liabilities.component';
import { PortfolioComponent } from '../portfolio/portfolio.component';
import { PlanningStudyComponent } from '../planning-study/planning-study.component';
import { TreasuryGalleryComponent } from '../treasury-gallery/treasury-gallery.component';
import { UiPageHeaderComponent } from '@vivek/ui';
import { townTreasuryEntry } from '../core/layout/finance-navigation';

@Component({
  selector: 'app-have-hub',
  standalone: true,
  imports: [RouterLink, AssetsLiabilitiesComponent, AccountsHallComponent, PortfolioComponent, TreasuryGalleryComponent, PlanningStudyComponent, UiPageHeaderComponent],
  template: `
    <div class="page">
      @if (fromTown) {
        <nav class="treasury-rooms" aria-label="Treasury rooms">
          <a class="btn btn-ghost" routerLink="/town" [queryParams]="{ building: 'treasury' }">Return to Town</a>
          @for (room of rooms; track room.tab) {
            <a class="btn btn-ghost" [routerLink]="treasuryEntry.path" [queryParams]="{ ...treasuryEntry.query, t: room.tab }"
              [attr.aria-current]="room.tab === tab ? 'page' : null">{{ room.label }}</a>
          }
        </nav>
      }
      @if (tab === 'holdings') {
        <ui-page-header title="Holdings" [concealTitle]="true" />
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
      gap: var(--space-1);
      margin-block-end: var(--space-2);
    }

    .treasury-rooms [aria-current="page"] {
      background: var(--surface-2);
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
