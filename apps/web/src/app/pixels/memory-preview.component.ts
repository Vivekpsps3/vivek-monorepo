import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CompactMemoryPreview } from './atlas';

@Component({
  selector: 'app-memory-preview',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './memory-preview.component.html',
  styleUrl: './atlas.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemoryPreviewComponent {
  protected readonly router = inject(Router);
  preview = input.required<CompactMemoryPreview>();
}
