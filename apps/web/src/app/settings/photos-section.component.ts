import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injectable, Injector, OnInit, ViewChild, afterNextRender, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { UiButtonComponent, UiCardComponent, UiInputComponent } from '@vivek/ui';
import { ConfirmService } from '@vivek/ui';
import { bindLockSnapshots, financeVaultExists, openFinanceVault } from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import { PhotoDayComponent } from './photo-day.component';
import { PhotoConnectionService, type ProbeOutcome } from '../platform/photo-connection.service';

@Injectable({ providedIn: 'root' })
export class PhotoVaultGate {
  private readonly injector = inject(Injector);

  exists(): Promise<boolean | null> {
    return financeVaultExists(this.injector);
  }

  open() {
    return openFinanceVault(this.injector);
  }
}

@Component({
  selector: 'app-photos-section',
  standalone: true,
  imports: [FormsModule, PhotoDayComponent, UiButtonComponent, UiCardComponent, UiInputComponent],
  templateUrl: './photos-section.component.html',
  styleUrl: './photos-section.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotosSectionComponent implements OnInit {
  private readonly photos = inject(PhotoConnectionService);
  private readonly gate = inject(PhotoVaultGate);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private generation = 0;
  private ownerId: number | null = null;
  private stopVault?: () => void;
  private vault?: Awaited<ReturnType<PhotoVaultGate['open']>>;
  readonly returnParams = { next: '/settings/photos' };
  readonly phase = signal<'checking' | 'locked' | 'absent' | 'ready' | 'unknown'>('checking');
  readonly status = signal('Checking Finance vault.');
  readonly statusError = signal(false);
  readonly busy = signal(false);
  readonly showRetry = signal(false);
  readonly origin = signal('');
  readonly apiKey = signal('');
  @ViewChild('originField') private originField?: UiInputComponent;
  @ViewChild('statusText') private statusText?: ElementRef<HTMLElement>;

  ngOnInit(): void {
    const release = bindLockSnapshots(() => {
      this.generation += 1;
      this.phase.set('locked');
      this.status.set('Finance is locked.');
      this.statusError.set(false);
      this.clearDraft();
    });
    this.destroy.onDestroy(release);
    this.destroy.onDestroy(() => {
      this.generation += 1;
      this.clearDraft();
    });
    this.photos.invalidated$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      this.generation += 1;
      this.clearDraft();
      if (this.phase() === 'locked') this.status.set('Finance is locked.');
      else if (this.phase() === 'ready') this.status.set('Not connected.');
    });
    this.session.user$.pipe(takeUntilDestroyed(this.destroy)).subscribe(user => {
      const id = user?.id ?? null;
      if (id === this.ownerId && this.phase() !== 'checking') return;
      this.ownerId = id;
      void this.refresh();
    });
    this.session.cleared$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      this.generation += 1;
      this.phase.set('locked');
      this.status.set('Finance is locked.');
      this.clearDraft();
    });
  }

  async testConnection(): Promise<void> {
    if (this.phase() !== 'ready' || this.busy()) return;
    const generation = this.generation;
    this.busy.set(true);
    this.statusError.set(false);
    let key = this.apiKey();
    const origin = this.origin().trim();
    try {
      if (!key) {
        const saved = await this.photos.readSavedKey();
        if (!this.current(generation)) return;
        key = saved?.apiKey ?? '';
      }
      if (!origin || !key) {
        this.fail('Enter a photo server address and API key.');
        return;
      }
      const outcome = await this.photos.probe(origin, key);
      if (!this.current(generation) || !outcome.published) return;
      this.apply(outcome);
    } finally {
      key = '';
      if (this.current(generation)) this.busy.set(false);
    }
  }

  async disconnect(): Promise<void> {
    if (this.phase() !== 'ready') return;
    const generation = this.generation;
    const accepted = await this.confirm.ask(
      'Disconnect photos?',
      'Saved photos and the key stop being used. This does not delete photos from the photo server.',
      'Disconnect',
    );
    if (!accepted || !this.current(generation)) return;
    const result = await this.photos.disconnect();
    if (this.destroy.destroyed || this.phase() !== 'ready') return;
    this.showRetry.set(false);
    this.busy.set(false);
    if (!result.removed) {
      this.status.set('The saved key remains until disconnect finishes.');
      this.statusError.set(true);
      this.focusStatus();
    }
    this.focusOrigin();
  }

  async refresh(): Promise<void> {
    this.generation += 1;
    const generation = this.generation;
    this.clearDraft();
    this.phase.set('checking');
    this.status.set('Checking Finance vault.');
    const exists = await this.gate.exists();
    if (!this.live(generation)) return;
    if (exists === null) {
      this.phase.set('unknown');
      this.status.set('Finance vault status is unavailable.');
      this.statusError.set(true);
      return;
    }
    if (!exists) {
      this.phase.set('absent');
      this.status.set('Create a Finance vault before connecting photos.');
      this.statusError.set(false);
      return;
    }
    const vault = await this.gate.open();
    await vault.whenReady();
    if (!this.live(generation)) return;
    if (!this.live(generation)) return;
    this.vault = vault;
    this.stopVault?.();
    const watched = vault.unlocked$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.applyVault());
    this.stopVault = () => watched.unsubscribe();
  }

  private applyVault(): void {
    const vault = this.vault;
    if (!vault || this.destroy.destroyed) return;
    if (!vault.isUnlocked) {
      this.generation += 1;
      this.phase.set('locked');
      this.status.set('Finance is locked.');
      this.statusError.set(false);
      this.clearDraft();
      return;
    }
    if (this.phase() === 'ready') return;
    this.phase.set('ready');
    void this.loadSaved(this.generation);
  }

  private async loadSaved(generation: number): Promise<void> {
    const [origin, capability] = await Promise.all([
      this.photos.savedOrigin(),
      Promise.resolve(this.photos.capability()),
    ]);
    if (!this.live(generation) || this.phase() !== 'ready') return;
    if (capability) {
      this.origin.set(capability.origin);
      this.apiKey.set('');
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(`Connected to ${capability.origin}. Immich ${capability.version}.`);
      return;
    }
    if (origin) {
      this.origin.set(origin);
      this.apiKey.set('');
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(`Key saved for ${origin}. Not tested.`);
      return;
    }
    this.status.set('Not connected.');
    this.statusError.set(false);
  }

  private apply(outcome: ProbeOutcome): void {
    if (outcome.state === 'connected') {
      this.apiKey.set('');
      this.origin.set(outcome.origin);
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(outcome.message);
      return;
    }
    this.showRetry.set(true);
    this.statusError.set(true);
    this.status.set(outcome.message);
    this.focusStatus();
  }

  private fail(message: string): void {
    this.showRetry.set(true);
    this.statusError.set(true);
    this.status.set(message);
    this.focusStatus();
  }

  private clearDraft(): void {
    this.origin.set('');
    this.apiKey.set('');
    this.showRetry.set(false);
    this.busy.set(false);
  }

  private current(generation: number): boolean {
    return this.live(generation) && this.phase() === 'ready';
  }

  private live(generation: number): boolean {
    return !this.destroy.destroyed && generation === this.generation;
  }

  private focusStatus(): void {
    const generation = this.generation;
    afterNextRender(() => {
      if (this.live(generation)) this.statusText?.nativeElement.focus();
    }, { injector: this.injector });
  }

  private focusOrigin(): void {
    const generation = this.generation;
    afterNextRender(() => {
      if (this.live(generation)) this.originField?.focus();
    }, { injector: this.injector });
  }
}
