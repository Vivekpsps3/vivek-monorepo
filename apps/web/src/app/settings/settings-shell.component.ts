import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, firstValueFrom, map, startWith, timeout } from 'rxjs';
import { ReturnContext, ReturnLinkDirective, ThemeService, silentErrorToast } from '@vivek/ui';
import { FinanceLockService, financeVaultExists, openFinanceVault, type AutoLockSetting } from '../../../../finance/frontend/src/public-api';
import { NoteConnectionService } from '../platform/note-connection.service';
import { PhotoConnectionService } from '../platform/photo-connection.service';
import { SceneAppearanceService } from '../platform/scene-appearance.service';
import { SessionService } from '../platform/session.service';
import { SETTINGS_GROUPS, SETTINGS_SECTIONS } from './settings.registry';

interface TravelSettingsView {
  flightaware?: { source?: string; configured?: boolean; personal?: boolean };
  pto?: { hours_per_day?: string };
}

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
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);
  private readonly theme = inject(ThemeService);
  private readonly scene = inject(SceneAppearanceService);
  private readonly photos = inject(PhotoConnectionService);
  private readonly notes = inject(NoteConnectionService);
  protected readonly returns = inject(ReturnContext);
  private generation = 0;
  private readonly remote = signal<Record<string, string>>({});
  private readonly themeChoice = toSignal(this.theme.choice$, { initialValue: this.theme.current });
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
  /** Current register row. The index has no selection until a section opens. */
  readonly cutPath = computed(() => {
    const path = this.url().path.split(/[?#]/)[0];
    const match = /^\/settings\/([^/]+)/.exec(path);
    return match?.[1] ?? null;
  });

  constructor() {
    this.session.user$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      void this.refreshRemote();
    });
    this.session.cleared$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.generation += 1;
      this.remote.set({});
    });
    this.destroyRef.onDestroy(() => {
      this.generation += 1;
    });
  }

  currentValue(path: string): string {
    const remote = this.remote();
    switch (path) {
      case 'account': {
        const user = this.session.currentUser;
        if (!user) return 'Signed out';
        return user.display_name
          ? `${user.display_name} · ${user.username || user.email}`
          : (user.username || user.email);
      }
      case 'profile':
        return remote['profile'] ?? 'Checking';
      case 'appearance':
        return `${themeLabel(this.themeChoice())} · ${this.scene.presentation().label.split('.')[0]}`;
      case 'game': {
        const preference = this.scene.effective();
        const sound = preference.sound ? `Sound ${Math.round(preference.volume * 100)}%` : 'Muted';
        const motion = preference.motion === 'reduce' ? 'Reduce motion' : 'Follow this device';
        return `${sound} · ${motion}`;
      }
      case 'finance':
        return remote['finance'] ?? 'Checking';
      case 'travel':
        return remote['travel'] ?? 'Checking';
      case 'connections':
        return remote['connections'] ?? 'Checking';
      case 'calendars':
        return remote['calendars'] ?? 'Checking';
      case 'photos':
        return remote['photos'] ?? 'Checking';
      case 'notes':
        return remote['notes'] ?? 'Checking';
      default:
        return '';
    }
  }

  private live(generation: number, owner: number | undefined): boolean {
    return !this.destroyRef.destroyed && this.generation === generation && !!owner && this.session.currentUser?.id === owner;
  }

  private async refreshRemote(): Promise<void> {
    const generation = ++this.generation;
    const owner = this.session.currentUser?.id;
    if (!owner) {
      this.remote.set({});
      return;
    }
    this.remote.set({});
    const next: Record<string, string> = {};
    const publish = () => {
      if (this.live(generation, owner)) this.remote.set({ ...next });
    };

    void this.readBirthday(generation, owner).then(value => {
      next['profile'] = value;
      publish();
    });
    void this.readFinance(generation, owner).then(async finance => {
      next['finance'] = finance.label;
      publish();
      const connections = await this.readVaultConnections(generation, owner, finance);
      if (!this.live(generation, owner)) return;
      next['photos'] = connections.photos;
      next['notes'] = connections.notes;
      publish();
    });
    void this.readTravel(generation, owner).then(value => {
      next['travel'] = value.travel;
      next['connections'] = value.connections;
      publish();
    });
    void this.readCalendars(generation, owner).then(value => {
      next['calendars'] = value;
      publish();
    });
  }

  private async readBirthday(generation: number, owner: number): Promise<string> {
    try {
      const view = await firstValueFrom(
        this.http.get<{ birthday: string | null }>('/api/account/birthday', { context: silentErrorToast() }).pipe(timeout(8000)),
      );
      if (!this.live(generation, owner)) return 'Checking';
      return view.birthday ? view.birthday : 'Not set';
    } catch {
      return this.live(generation, owner) ? 'Unavailable' : 'Checking';
    }
  }

  private async readFinance(
    generation: number,
    owner: number,
  ): Promise<{ label: string; unlocked: boolean; exists: boolean | null }> {
    try {
      const exists = await financeVaultExists(this.injector);
      if (!this.live(generation, owner)) return { label: 'Checking', unlocked: false, exists };
      if (exists === null) return { label: 'Unavailable', unlocked: false, exists };
      if (!exists) return { label: 'No vault yet', unlocked: false, exists };
      const vault = await openFinanceVault(this.injector);
      await vault.whenReady();
      if (!this.live(generation, owner)) return { label: 'Checking', unlocked: false, exists };
      const unlocked = vault.isUnlocked;
      const lock = this.injector.get(FinanceLockService);
      return { label: `${unlocked ? 'Unlocked' : 'Locked'} · ${autoLockLabel(lock.autoLock())}`, unlocked, exists };
    } catch {
      return { label: this.live(generation, owner) ? 'Unavailable' : 'Checking', unlocked: false, exists: null };
    }
  }

  private async readVaultConnections(
    generation: number,
    owner: number,
    finance: { unlocked: boolean; exists: boolean | null },
  ): Promise<{ photos: string; notes: string }> {
    if (finance.exists === false) return { photos: 'No vault yet', notes: 'No vault yet' };
    if (finance.exists === null) return { photos: 'Unavailable', notes: 'Unavailable' };
    if (!finance.unlocked) return { photos: 'Finance locked', notes: 'Finance locked' };
    try {
      const [origin, path] = await Promise.all([this.photos.savedOrigin(), this.notes.savedPath()]);
      if (!this.live(generation, owner)) return { photos: 'Checking', notes: 'Checking' };
      return {
        photos: origin ? 'Connected' : 'Not connected',
        notes: path ? 'Connected' : 'Not connected',
      };
    } catch {
      return {
        photos: this.live(generation, owner) ? 'Unavailable' : 'Checking',
        notes: this.live(generation, owner) ? 'Unavailable' : 'Checking',
      };
    }
  }

  private async readTravel(generation: number, owner: number): Promise<{ travel: string; connections: string }> {
    try {
      const view = await firstValueFrom(
        this.http.get<TravelSettingsView>('/travel/api/settings', { context: silentErrorToast() }).pipe(timeout(8000)),
      );
      if (!this.live(generation, owner)) return { travel: 'Checking', connections: 'Checking' };
      const hours = view.pto?.hours_per_day;
      const flight = view.flightaware;
      let connections = 'No key configured';
      if (flight?.source === 'environment') connections = 'Site key';
      else if (flight?.personal || flight?.configured) connections = 'Personal key configured';
      return {
        travel: hours ? `${hours} hours in a workday` : 'Unavailable',
        connections,
      };
    } catch {
      const fallback = this.live(generation, owner) ? 'Unavailable' : 'Checking';
      return { travel: fallback, connections: fallback };
    }
  }

  private async readCalendars(generation: number, owner: number): Promise<string> {
    try {
      const rows = await firstValueFrom(
        this.http.get<unknown[]>('/api/account/calendar-feeds', { context: silentErrorToast() }).pipe(timeout(8000)),
      );
      if (!this.live(generation, owner)) return 'Checking';
      if (!rows.length) return 'None';
      return rows.length === 1 ? '1 subscription' : `${rows.length} subscriptions`;
    } catch {
      return this.live(generation, owner) ? 'Unavailable' : 'Checking';
    }
  }
}

function themeLabel(choice: string): string {
  if (choice === 'light') return 'Light';
  if (choice === 'dark') return 'Dark';
  return 'System';
}

function autoLockLabel(value: AutoLockSetting): string {
  if (value === 'off') return 'Auto-lock off';
  return `Auto-lock ${value} min`;
}
