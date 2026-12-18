import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, HostListener, Injector, ViewChild, inject, isDevMode, signal } from '@angular/core';
import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, NavigationStart, Router, RouterLink, RouterOutlet, Scroll } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReturnContext, UiIconComponent, UiStateComponent, UserMenuContent, currentSectionNavLink, safeNextPathFrom, type UiSectionNavItem } from '@vivek/ui';
import { financeImportsPath, financeSections, startFinanceTripSpend } from '../../../finance/frontend/src/public-api';
import { mediaSections } from '../../../media/frontend/src/public-api';
import { travelSections } from '../../../travel/frontend/src/public-api';
import { SessionService } from './platform/session.service';
import { HealthChipComponent } from './hub/health-chip.component';
import { SearchDialogComponent } from './search/search-dialog.component';
import { MemoryGalleryComponent } from './town/memory-gallery.component';
import { galleryPlaceFor } from './town/memory-gallery';

@Component({
  selector: 'suite-private-layout',
  standalone: true,
  imports: [RouterLink, RouterOutlet, AsyncPipe, NgTemplateOutlet, UiIconComponent, SearchDialogComponent, UiStateComponent, HealthChipComponent, MemoryGalleryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './private-layout.component.html',
  styleUrl: './private-layout.component.css',
})
export class PrivateLayoutComponent {
  readonly session = inject(SessionService);
  readonly featureMenu = inject(UserMenuContent);
  readonly menuOpen = signal(false);
  readonly searchOpen = signal(false);

  @ViewChild(SearchDialogComponent) private searchDialog?: SearchDialogComponent;

  @ViewChild(RouterOutlet) private outlet?: RouterOutlet;

  /** One global shortcut owner; page commands live with the mounted page. */
  @HostListener('document:keydown', ['$event'])
  onSearchShortcut(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.repeat || !this.session.currentUser ||
      document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], [role="menu"]:not([hidden]), #user-dropdown, #app-switcher-menu')) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey ||
      (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return;
    const page = this.outlet?.isActivated ? this.outlet.component as { onWorkspaceShortcut?: (event: KeyboardEvent) => void } : null;
    page?.onWorkspaceShortcut?.(event);
  }

  openSearch(): void {
    this.closeMenu(false);
    this.closeSwitcher(false);
    this.searchOpen.set(true);
    this.searchDialog?.onOpened();
  }

  closeSearch(): void {
    this.searchOpen.set(false);
  }
  @ViewChild('userMenu') private userMenu?: ElementRef<HTMLElement>;
  @ViewChild('userButton') private userButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('switcher') private switcher?: ElementRef<HTMLElement>;
  @ViewChild('switcherButton') private switcherButton?: ElementRef<HTMLButtonElement>;

  private readonly router = inject(Router);
  protected readonly galleryPlace = signal(galleryPlaceFor(this.router.url));
  private readonly returns = inject(ReturnContext);
  readonly apps = [
    { label: 'Hub', href: '/hub', sections: [{ label: 'Agenda', link: '/hub/agenda' }] },
    { label: 'Health', href: '/town/clinic', sections: [
      { label: 'Clinic', link: '/town/clinic' },
      { label: 'Gym', link: '/town/gym' },
    ] },
    { label: 'Finance', href: '/finance', sections: financeSections },
    { label: 'Travel', href: '/travel', sections: travelSections },
    { label: 'Media', href: '/media', sections: mediaSections },
    { label: 'Town', href: '/town', sections: [
      { label: 'Home', link: '/town/home/living' },
      { label: 'Reading Hall', link: '/town/library' },
      { label: 'Hall', link: '/town/hall' },
      { label: 'Workshop', link: '/town/workshop' },
      { label: 'Memory Shelves', link: '/town/memory' },
      { label: 'Harbor Rhythm', link: '/town/rhythm' },
    ] },
    { label: 'Pixels', href: '/pixels', sections: [{ label: 'Life', link: '/pixels/life' }] },
  ].map((app: { label: string; href: string; sections: readonly UiSectionNavItem[] }) => ({
    ...app,
    destinations: app.sections
      .filter(item => item.link !== app.href)
      .map(item => ({ ...item, url: this.router.parseUrl(item.link) })),
  }));
  protected readonly switcherApp = signal<(typeof this.apps)[number] | null>(null);
  protected readonly activeDestination = signal<string | undefined>(undefined);
  private readonly change = inject(ChangeDetectorRef);
  private lastFocusedPlace = '';
  /** Drops a heading-focus retry when a newer navigation starts. */
  private focusAttempt = 0;
  private focusTimer: ReturnType<typeof setTimeout> | undefined;
  private settingsReturn: { navigation: number; path: string; top: number } | null = null;
  private stopSettingsScroll?: () => void;
  private popstate = false;

  private readonly tripSpend = startFinanceTripSpend(inject(Injector));

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => {
      this.cancelArrivalFocus();
      this.stopSettingsScroll?.();
      this.tripSpend.stop();
    });
    this.session.cleared$?.pipe(takeUntilDestroyed(destroy)).subscribe(() => {
      this.settingsReturn = null;
      this.returns.consumeSettingsExit();
      this.stopSettingsScroll?.();
    });
    this.session.user$.pipe(takeUntilDestroyed(destroy)).subscribe(() => {
      this.closeMenu(false);
      this.closeSwitcher(false);
      this.tripSpend.sync();
    });
    if (typeof document === 'undefined') return;
    this.router.events.pipe(takeUntilDestroyed(destroy)).subscribe(event => {
      if (event instanceof NavigationStart) {
        this.settingsReturn = null;
        this.stopSettingsScroll?.();
        this.popstate = event.navigationTrigger === 'popstate';
        if (!this.popstate) this.returns.consumeSettingsExit();
        return;
      }
      if (event instanceof NavigationCancel || event instanceof NavigationError || event instanceof NavigationSkipped) {
        this.returns.consumeSettingsExit();
        return;
      }
      if (event instanceof Scroll) {
        const returned = this.settingsReturn;
        if (returned?.navigation !== event.routerEvent.id) return;
        this.settingsReturn = null;
        this.restoreSettingsScroll(returned.path, returned.top);
        return;
      }
      if (!(event instanceof NavigationEnd)) return;
      this.galleryPlace.set(galleryPlaceFor(event.urlAfterRedirects));
      this.closeMenu(false);
      this.closeSwitcher(false);
      this.tripSpend.sync();
      this.change.markForCheck();
      const app = this.currentApp;
      const destination = app && currentSectionNavLink(this.router, app.sections);
      this.activeDestination.set(destination);
      const path = event.urlAfterRedirects.split(/[?#]/)[0];
      const place = destination ? `${path} ${destination}` : path;
      const explicitReturn = this.returns.consumeSettingsExit();
      if (place === this.lastFocusedPlace) return;
      const fromSettings = this.popstate && /^\/settings(?:\/|$)/.test(this.lastFocusedPlace);
      this.lastFocusedPlace = place;
      const view = fromSettings ? this.returns.settingsView(path) : null;
      if (view) this.settingsReturn = { navigation: event.id, path, top: view.top };
      this.focusArrivedPlace(place, path, explicitReturn ? view : null);
    });
  }

  protected get skipLinkHref(): string {
    return `${this.router.url.split('#')[0]}#workspace-content`;
  }

  protected cancelArrivalFocus(): void {
    this.focusAttempt += 1;
    clearTimeout(this.focusTimer);
  }

  protected skipToContent(event: MouseEvent, workspace: HTMLElement): void {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // Keep the same history entry and any guarded draft, even on a fragment URL.
    event.preventDefault();
    this.cancelArrivalFocus();
    workspace.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /** Angular's in-memory scroll map starts over after a refresh in Settings. */
  private restoreSettingsScroll(path: string, top: number): void {
    const content = document.getElementById('workspace-content');
    if (!content) return;
    const owner = this.session.currentUser?.id;
    const stop = () => {
      observer.disconnect();
      clearTimeout(timeout);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', stop);
      window.removeEventListener('wheel', stop);
      this.stopSettingsScroll = undefined;
    };
    const restore = () => {
      if (!owner || this.session.currentUser?.id !== owner || this.router.url.split(/[?#]/)[0] !== path) {
        stop();
        return;
      }
      if (document.documentElement.scrollHeight - window.innerHeight < top) return;
      window.scrollTo({ top, behavior: 'instant' });
      stop();
    };
    const observer = new ResizeObserver(restore);
    const timeout = setTimeout(stop, 1500);
    this.stopSettingsScroll = stop;
    observer.observe(content);
    window.addEventListener('pointerdown', stop);
    window.addEventListener('keydown', stop);
    window.addEventListener('wheel', stop);
    restore();
  }

  /**
   * Focus the new page heading or the Settings opener once.
   * A confirm dialog often closes in the same turn and restores focus to its
   * trigger, so the first microtask can be too early. Retry until that dialog
   * is gone and the heading exists. The first heading can also be the index
   * heading still in the DOM; a later tick may move once when that element is
   * replaced. It must not focus the same heading again. A Settings link
   * outside main keeps Enter for the rest of the 400ms window. The link that
   * opened this arrival is a new route and still receives its heading.
   */
  private focusArrivedPlace(place: string, path: string, settings: { focus: string | null } | null): void {
    clearTimeout(this.focusTimer);
    const attempt = ++this.focusAttempt;
    const started = performance.now();
    let placed: HTMLElement | null = null;
    const shellToggle = (node: EventTarget | null): boolean =>
      node === this.switcherButton?.nativeElement || node === this.userButton?.nativeElement;
    const pageControl = (node: EventTarget | null): boolean =>
      node instanceof HTMLElement
      && !!node.closest('#workspace-content')
      && !!node.closest('a, button, input, textarea, select, [role="button"], [role="link"], [role="grid"], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]');
    const settingsNavLink = (node: EventTarget | null): boolean =>
      node instanceof Element && !!node.closest('.settings-nav a, .settings-nav button');
    // The link that opened this route may stay focused until its heading
    // exists. Any other Settings link focused during the wait owns Enter.
    const carriedNav = settingsNavLink(document.activeElement) ? document.activeElement : null;
    // Navigation can begin with focus still on a shell toggle. Move to the
    // heading once, then stop if the user returns to that toggle.
    let correctShellToggle = shellToggle(document.activeElement);
    const tick = (): void => {
      if (attempt !== this.focusAttempt || place !== this.lastFocusedPlace) return;
      const active = document.activeElement;
      const dialogOpen = !!document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]');
      const opener = settings?.focus && path === financeImportsPath
        ? document.getElementById('settings-opener-' + settings.focus)
        : this.userButton?.nativeElement;
      const target = settings ? opener : document.querySelector<HTMLElement>('#workspace-content main h1');
      // This heading was already placed. A queued tick must not call focus().
      if (placed && placed.isConnected && target === placed) return;
      if (settingsNavLink(active) && active !== carriedNav) return;
      if (placed && (!placed.isConnected || target !== placed)) placed = null;
      if (this.menuOpen() || this.switcherApp()) return;
      const editing = active instanceof HTMLElement
        && !!active.closest('input, textarea, select, [contenteditable="true"]');
      if (editing) return;
      // A deep link can focus a missing-record message before the first heading tick.
      if (active instanceof HTMLElement && active.closest('#workspace-content main')
        && (pageControl(active) || active.matches('[role="status"][tabindex="-1"]'))) return;
      if (shellToggle(active) && active !== target && !correctShellToggle) return;
      if (!dialogOpen && target) {
        if (shellToggle(active)) correctShellToggle = false;
        if (active !== target && performance.now() - started <= 400) {
          if (!settings) target.tabIndex = -1;
          target.focus({ preventScroll: true, focusVisible: false } as FocusOptions & { focusVisible?: boolean });
        }
        if (document.activeElement === target) {
          placed = target;
          // One follow-up observes a heading replaced after this tick.
          // The same element returns above and does not take focus again.
          this.focusTimer = setTimeout(tick, 0);
        } else if (performance.now() - started < 400) this.focusTimer = setTimeout(tick, 16);
        return;
      }
      if (performance.now() - started < 400) {
        this.focusTimer = setTimeout(tick, 16);
        return;
      }
      if (!dialogOpen) {
        document.getElementById('workspace-content')?.focus({ preventScroll: true });
        if (isDevMode()) console.warn(`No main h1 to focus after navigation to ${path}`);
      }
    };
    queueMicrotask(tick);
  }

  toggleMenu(): void {
    this.closeSwitcher(false);
    this.menuOpen.update(open => !open);
  }

  toggleSwitcher(): void {
    this.closeMenu(false);
    this.switcherApp.update(open => open ? null : this.currentApp ?? this.apps[0]);
    this.paintMenus();
  }

  protected showSections(index: number): void {
    this.switcherApp.set(this.apps[index]);
    this.paintMenus();
  }

  closeMenu(restoreFocus = true): void {
    this.menuOpen.set(false);
    if (restoreFocus) this.userButton?.nativeElement.focus();
  }

  /**
   * The next keyboard command must see the updated menu immediately.
   * A quick Tab after choosing an app can otherwise focus a disappearing link.
   */
  private paintMenus(): void {
    if (!this.userButton && !this.switcherButton) return;
    this.change.detectChanges();
  }

  onSwitcherLink(): void {
    // Let RouterLink handle the click before removing the link from the DOM.
    // The toggle stays available for focus return if a guard cancels navigation.
    queueMicrotask(() => {
      if (this.switcherApp()) this.closeSwitcher();
    });
  }

  closeSwitcher(restoreFocus = true): void {
    this.switcherApp.set(null);
    if (restoreFocus) {
      this.paintMenus();
      this.switcherButton?.nativeElement.focus({ preventScroll: true });
    }
  }

  openSettings(event: MouseEvent): void {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void this.router.navigateByUrl('/settings', { state: this.returns.startSettings(this.router.url) });
  }

  onMenuAction(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('a,button')) this.closeMenu();
  }

  onSwitcherKey(event: KeyboardEvent): void {
    if (!this.switcherApp() || event.target instanceof HTMLSelectElement) return;
    const items = [...(this.switcher?.nativeElement.querySelectorAll<HTMLAnchorElement>('.app-switcher__menu a') ?? [])];
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = index === -1
        ? (event.key === 'ArrowDown' ? 0 : items.length - 1)
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
      return;
    }
  }

  @HostListener('document:click', ['$event'])
  @HostListener('document:focusin', ['$event'])
  onOutside(event: Event): void {
    if (!(event.target instanceof Node)) return;
    if (this.menuOpen() && !this.userMenu?.nativeElement.contains(event.target)) this.closeMenu(false);
    if (this.switcherApp() && !this.switcher?.nativeElement.contains(event.target)) this.closeSwitcher(false);
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (this.switcherApp()) {
      event.preventDefault();
      event.stopPropagation();
      this.closeSwitcher();
      return;
    }
    if (!this.menuOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    this.closeMenu();
    this.paintMenus();
  }

  private get currentApp() {
    const path = this.router.url.split(/[?#]/)[0];
    return this.apps.find(app => app.sections.some(section => path === section.link))
      ?? this.apps.find(app => path === app.href || path.startsWith(app.href + '/'));
  }

  get appName(): string {
    return this.currentApp?.label ?? 'Apps';
  }

  get switcherLabel(): string {
    return this.currentApp
      ? `Switch apps and destinations. Current app ${this.appName}`
      : 'Switch apps and destinations';
  }

  /**
   * Return path for the session-ended sign-in: the current URL when it is a
   * safe same-origin relative path (the login page's own validation),
   * otherwise the Hub.
   */
  get sessionEndedNext(): string {
    return safeNextPathFrom(this.router.url) ?? '/hub';
  }
}
