import { Component } from "@angular/core";
import { UiButtonComponent, UiPageHeaderComponent } from "@vivek/ui";

/** Town Arcade is the play entry. The games themselves stay on the Town routes. */
@Component({
  selector: "media-arcade-launch",
  standalone: true,
  imports: [UiButtonComponent, UiPageHeaderComponent],
  styleUrl: "./arcade.component.css",
  template: `<section class="arcade-launch" aria-labelledby="arcade-heading">
    <ui-page-header title="Arcade" titleId="arcade-heading" [concealTitle]="true" />
    <p class="arcade-boundary">
      Play Memory Shelves or Harbor Rhythm. Starting one does not save a Media game.
    </p>
    <nav class="arcade-games" aria-label="Arcade games">
      <ui-button
        variant="primary"
        href="/town/memory"
        [queryParams]="{ from: 'arcade' }"
        label="Memory Shelves"
      />
      <ui-button
        variant="primary"
        href="/town/rhythm"
        [queryParams]="{ from: 'arcade' }"
        label="Harbor Rhythm"
      />
    </nav>
    <nav class="arcade-links" aria-label="Arcade exits">
      <ui-button
        variant="ghost"
        href="/media/library"
        [queryParams]="{ kind: 'game' }"
        label="Tracked games"
      />
      <ui-button variant="ghost" href="/town" label="Back to Town" />
    </nav>
  </section>`,
})
export class ArcadeLaunchComponent {}
