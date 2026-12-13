import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { ReturnContext, ReturnLinkDirective } from '@vivek/ui';
import { SETTINGS_GROUPS, SETTINGS_SECTIONS } from './settings.registry';

@Component({
  selector: 'app-settings-shell',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ReturnLinkDirective],
  templateUrl: './settings-shell.component.html',
  styleUrl: './settings-shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsShellComponent {
  readonly groups = SETTINGS_GROUPS.map(label => ({
    label,
    sections: SETTINGS_SECTIONS.filter(section => section.group === label),
  }));
  readonly activeLinkOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  } as const;
  private readonly router = inject(Router);
  protected readonly returns = inject(ReturnContext);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => ({ path: event.urlAfterRedirects })),
      startWith({ path: this.router.url }),
    ),
    { requireSync: true },
  );
  protected readonly exit = computed(() => {
    this.url();
    const path = this.returns.settingsOrigin()?.path ?? '/hub';
    const pathname = path.split('?')[0];
    if (/^\/travel\/trips\/\d+$/.test(pathname)) return { path, label: 'Back to trip' };
    if (pathname === '/finance/imports') return { path, label: 'Back to Imports' };
    if (pathname === '/media/library') return { path, label: 'Back to Media library' };
    if (/^\/town\/(?:home\/|hall$|library$)/.test(pathname)) return { path, label: 'Back to Town room' };
    const area = pathname.split('/')[1] ?? '';
    return { path, label: `Back to ${area[0]?.toUpperCase() ?? ''}${area.slice(1)}` };
  });
  /** True on `/settings/:section`. The index stays `/settings` at every width. */
  readonly sectionActive = computed(() => /^\/settings\/[^/?#]+/.test(this.url().path.split(/[?#]/)[0]));
}
