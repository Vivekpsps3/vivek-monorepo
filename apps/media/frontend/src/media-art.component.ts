import { Component, computed, input, output, signal } from "@angular/core";
import { artRatioFor, patternIndex, workKey } from "./artwork.mjs";
import { kindIcon, placeholderLetter } from "./detail-meta.mjs";

@Component({
  selector: "media-art",
  standalone: true,
  template: `<span
    class="media-art-frame"
    [attr.data-kind]="kind()"
    [attr.data-pattern]="pattern()"
    [style.aspect-ratio]="ratio()"
  >
    @if (url() && !broken()) {
      <img
        [src]="url()"
        alt=""
        loading="lazy"
        (error)="markBroken()"
      />
    } @else {
      <span
        class="art-fallback"
        data-art-fallback
        [attr.data-kind-icon]="icon()"
      >
        <svg class="art-device" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          @switch (pattern()) {
            @case (0) {
              <path d="M6 10h36M6 18h36M6 26h36M6 34h36" />
            }
            @case (1) {
              <path d="M10 6v36M18 6v36M26 6v36M34 6v36" />
            }
            @case (2) {
              <path d="M4 36 36 4M12 44 44 12M-4 28 28 -4" />
            }
            @case (3) {
              <path d="M8 8h12v12H8zM28 8h12v12H28zM8 28h12v12H8zM28 28h12v12H28z" />
            }
            @case (4) {
              <path d="M4 8 40 44M8 4 44 40M44 8 8 44M40 4 4 40" />
            }
            @case (5) {
              <path d="M6 8h36M6 40h36" />
              <circle cx="24" cy="24" r="3" />
            }
            @case (6) {
              <circle cx="12" cy="12" r="1.6" />
              <circle cx="24" cy="12" r="1.6" />
              <circle cx="36" cy="12" r="1.6" />
              <circle cx="12" cy="24" r="1.6" />
              <circle cx="24" cy="24" r="1.6" />
              <circle cx="36" cy="24" r="1.6" />
              <circle cx="12" cy="36" r="1.6" />
              <circle cx="24" cy="36" r="1.6" />
              <circle cx="36" cy="36" r="1.6" />
            }
            @case (7) {
              <path d="M6 24h36" />
              <rect x="6" y="8" width="36" height="12" />
            }
            @case (8) {
              <path d="M12 6v36M18 10h24M18 18h24M18 26h24M18 34h24" />
            }
            @case (9) {
              <path d="M8 6v36M40 6v36" />
            }
            @case (10) {
              <path d="M6 12h36M6 24h36M6 36h36" />
            }
            @default {
              <path d="M8 40 40 8" />
              <rect class="art-device-mark" x="22" y="28" width="2" height="2" />
            }
          }
        </svg>
        <span class="art-letter">{{ letter() }}</span>
        <span class="art-title" aria-hidden="true">{{ title() }}</span>
      </span>
    }
  </span>`,
})
export class MediaArtComponent {
  readonly title = input.required<string>();
  readonly kind = input<string>("");
  readonly url = input<string | null | undefined>(null);
  readonly identity = input<unknown>(null);
  readonly broken = signal(false);
  readonly failed = output<void>();
  readonly ratio = computed(() => artRatioFor(this.kind()));
  markBroken(): void {
    this.broken.set(true);
    this.failed.emit();
  }
  readonly pattern = computed(() =>
    patternIndex(workKey(this.identity() ?? { kind: this.kind(), title: this.title() })),
  );
  readonly letter = computed(() => placeholderLetter(this.title()));
  readonly icon = computed(() => kindIcon(this.kind()));
}
