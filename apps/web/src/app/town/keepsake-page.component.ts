import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KeepsakeShelfComponent } from './keepsake-shelf.component';

@Component({
  selector: 'app-keepsake-page',
  imports: [KeepsakeShelfComponent, RouterLink],
  templateUrl: './keepsake-page.component.html',
  styleUrl: './keepsake-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeepsakePageComponent {}
