import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild,
  inject,
  input,
  output,
} from '@angular/core';
import {
  isSheetViewport,
  overlayEnterMs,
  overlayExitMs,
  overlayTravelPx,
  playTranslateY,
  readEasing,
  readTranslateY,
  overlayPrivacyCutActive,
  readVaultOverlayMark,
  registerOverlayCut,
  vaultLockRequiresCut,
  type VaultOverlayMark,
} from '../overlay-motion';
import { SESSION_CONTEXT } from '../session-context';
import { UPDATE_NOTICE } from '../update-notice';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const dialogs: HTMLElement[] = [];
const priorInert = new Map<HTMLElement, boolean>();
const scrollLocks = new Map<HTMLElement, { count: number; overflow: string }>();

/** Only the top dialog's ancestor branch remains interactive. */
function updateModalBackground(): void {
  for (const [element, original] of priorInert) element.inert = original;
  priorInert.clear();
  let branch = dialogs.at(-1);
  while (branch?.parentElement) {
    for (const sibling of Array.from(branch.parentElement.children)) {
      if (sibling === branch || !(sibling instanceof HTMLElement)) continue;
      priorInert.set(sibling, sibling.inert);
      sibling.inert = true;
    }
    branch = branch.parentElement;
  }
}

@Component({
  selector: 'ui-dialog',
  standalone: true,
  templateUrl: './ui-dialog.component.html',
  styleUrl: './ui-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiDialogComponent implements AfterViewChecked, OnDestroy {
  readonly updateNotice = inject(UPDATE_NOTICE, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly change = inject(ChangeDetectorRef);
  private readonly session = inject(SESSION_CONTEXT, { optional: true });
  open = input(false);
  labelledBy = input<string | undefined>(undefined);
  describedBy = input<string | undefined>(undefined);
  panelClass = input('');
  closeOnBackdrop = input(true);
  scrollTarget = input('body');
  /** Immediate unmount. Lock and owner change use this; user dismiss does not. */
  cut = input(false);
  /**
   * Vault lock cuts this overlay by default. Search stays open on lock and
   * drops Finance names itself; Travel and Media results remain usable.
   */
  cutOnLock = input(true);
  closed = output<void>();
  exited = output<void>();

  @ViewChild('panel') private panel?: ElementRef<HTMLElement>;
  private lastFocused: HTMLElement | null = null;
  private restoreMenuToggle = false;
  private focusedOpen = false;
  private lockedScroll: HTMLElement | null = null;
  private viewportCleanups: Array<() => void> = [];
  private holding = false;
  private exiting = false;
  private cutLatched = false;
  private generation = 0;
  private exitTimer: ReturnType<typeof setTimeout> | null = null;
  private openedMark: VaultOverlayMark | null = null;
  private ownerId: number | null | undefined;
  private sawClosedAfterCut = false;
  private readonly releaseCut = registerOverlayCut(() => {
    if (this.cutOnLock()) this.cutNow();
  });
  private readonly sessionSubs: Array<{ unsubscribe(): void }> = [];

  constructor() {
    if (!this.session) return;
    this.ownerId = this.session.currentUser?.id ?? null;
    if (this.session.cleared$) {
      this.sessionSubs.push(this.session.cleared$.subscribe(() => this.cutNow()));
    }
    if (this.session.user$) {
      this.sessionSubs.push(
        this.session.user$.subscribe(user => {
          const next = user?.id ?? null;
          const previous = this.ownerId;
          this.ownerId = next;
          // First identity bind is not an owner change. A later id or sign-out cuts.
          if (previous != null && previous !== next) this.cutNow();
        }),
      );
    }
  }

  /** Same-turn visibility. Lock and owner change hide the overlay before paint. */
  visible(): boolean {
    const lockHides = this.cutOnLock() && overlayPrivacyCutActive();
    if (this.open() && !this.cut() && !this.cutLatched && !lockHides) {
      this.holding = true;
      return true;
    }
    if (
      this.cut()
      || this.cutLatched
      || lockHides
      || (!this.open() && this.cutOnLock() && vaultLockRequiresCut(this.openedMark))
    ) {
      this.holding = false;
      this.exiting = false;
      return false;
    }
    return this.holding;
  }

  exitingNow(): boolean {
    return this.exiting && !this.open();
  }

  ngAfterViewChecked(): void {
    if (!this.open() && this.cutLatched) this.sawClosedAfterCut = true;
    if (this.open() && this.cutLatched && this.sawClosedAfterCut && !overlayPrivacyCutActive()) {
      this.cutLatched = false;
      this.sawClosedAfterCut = false;
    }
    if (this.open() && this.exiting) {
      this.exiting = false;
      this.clearExitTimer();
      this.generation += 1;
      this.focusedOpen = false;
      this.playEnter();
    }
    if (this.open() && !this.cutLatched && !this.cut() && !this.focusedOpen) {
      this.lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.restoreMenuToggle = !this.lastFocused
        || this.lastFocused === document.body
        || this.lastFocused === document.documentElement
        || !!this.lastFocused.closest('.user-dropdown, .suite-account, .finance-user-actions');
      this.focusedOpen = true;
      this.openedMark = readVaultOverlayMark();
      this.holding = true;
      this.exiting = false;
      dialogs.push(this.host.nativeElement);
      updateModalBackground();
      this.lockBackgroundScroll();
      this.bindVisualViewport();
      this.playEnter();
      queueMicrotask(() => {
        if (!this.open() || this.cutLatched) return;
        this.applyVisualViewport();
        const root = this.panel?.nativeElement;
        if (!root) return;
        const preferred =
          root.querySelector<HTMLElement>('[data-dialog-initial-focus]') ||
          root.querySelector<HTMLElement>(FOCUSABLE);
        preferred?.focus();
      });
    }
    if (!this.visible() && this.focusedOpen) {
      this.focusedOpen = false;
      this.releaseModal();
      this.unlockBackgroundScroll();
      this.restoreFocus();
    }
    if (!this.open() && this.holding && !this.exiting && this.visible()) {
      this.beginExit();
    }
  }

  ngOnDestroy(): void {
    this.cutLatched = true;
    this.clearExitTimer();
    this.releaseCut();
    for (const sub of this.sessionSubs) sub.unsubscribe();
    this.releaseModal();
    this.unlockBackgroundScroll();
    this.restoreFocus();
  }

  private releaseModal(): void {
    const index = dialogs.indexOf(this.host.nativeElement);
    if (index >= 0) dialogs.splice(index, 1);
    updateModalBackground();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open() && !this.exiting && dialogs.at(-1) === this.host.nativeElement) this.closed.emit();
  }

  onBackdrop(): void {
    if (this.closeOnBackdrop() && this.open() && !this.exiting) this.closed.emit();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.panel || this.exiting) return;
    const focusable = Array.from(this.panel.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      el => !el.hasAttribute('disabled') && el.tabIndex !== -1 && el.getClientRects().length > 0
    );
    if (focusable.length === 0) return;
    const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey && currentIndex <= 0) {
      event.preventDefault();
      focusable.at(-1)?.focus();
    } else if (!event.shiftKey && currentIndex === focusable.length - 1) {
      event.preventDefault();
      focusable[0].focus();
    }
  }

  private cutNow(): void {
    this.cutLatched = true;
    this.generation += 1;
    this.clearExitTimer();
    this.holding = false;
    this.exiting = false;
    this.openedMark = null;
    if (this.focusedOpen) {
      this.focusedOpen = false;
      this.releaseModal();
      this.unlockBackgroundScroll();
      this.restoreFocus();
    }
    this.change.markForCheck();
    this.change.detectChanges();
    this.exited.emit();
  }

  private beginExit(): void {
    this.exiting = true;
    const generation = ++this.generation;
    const panel = this.panel?.nativeElement;
    const kind = isSheetViewport() ? 'sheet' : 'dialog';
    const duration = overlayExitMs();
    if (panel) {
      playTranslateY(panel, overlayTravelPx(kind), duration, readEasing('--ease-exit', 'cubic-bezier(.4,0,1,1)'));
    }
    this.releaseModal();
    this.unlockBackgroundScroll();
    this.focusedOpen = false;
    // Return focus in this turn so a following owner can move it, for example
    // onto Add weight after a delete. The microtask still covers nested closes.
    const opener = this.lastFocused;
    if (this.canRestoreTo(opener)) opener.focus();
    this.restoreFocus();
    const finish = () => {
      if (generation !== this.generation || this.open()) return;
      this.holding = false;
      this.exiting = false;
      this.openedMark = null;
      this.change.markForCheck();
      this.change.detectChanges();
      this.exited.emit();
    };
    if (duration <= 0) {
      finish();
      return;
    }
    this.exitTimer = setTimeout(finish, duration);
    this.change.detectChanges();
  }

  private playEnter(): void {
    const panel = this.panel?.nativeElement;
    if (!panel) return;
    const kind = isSheetViewport() ? 'sheet' : 'dialog';
    const duration = overlayEnterMs(kind);
    if (duration <= 0) {
      panel.style.transform = '';
      return;
    }
    if (Math.abs(readTranslateY(panel)) < 0.5) {
      panel.style.transform = `translateY(${overlayTravelPx(kind)}px)`;
    }
    playTranslateY(panel, 0, duration, readEasing('--ease-settle', 'cubic-bezier(.2,.8,.2,1)'));
  }

  private clearExitTimer(): void {
    if (this.exitTimer == null) return;
    clearTimeout(this.exitTimer);
    this.exitTimer = null;
  }

  private lockBackgroundScroll(): void {
    let target: HTMLElement | null = null;
    try {
      target = document.querySelector<HTMLElement>(this.scrollTarget());
    } catch {
      // An invalid selector should not prevent the dialog from opening.
    }
    target ??= document.body;
    this.lockedScroll = target;
    const lock = scrollLocks.get(target);
    if (lock) lock.count++;
    else scrollLocks.set(target, { count: 1, overflow: target.style.overflow });
    target.style.overflow = 'hidden';
  }

  private unlockBackgroundScroll(): void {
    this.unbindVisualViewport();
    const backdrop = this.panel?.nativeElement.parentElement;
    backdrop?.style.removeProperty('--ui-dialog-vv-top');
    backdrop?.style.removeProperty('--ui-dialog-vv-height');
    if (!this.lockedScroll) return;
    const lock = scrollLocks.get(this.lockedScroll);
    if (lock && --lock.count === 0) {
      this.lockedScroll.style.overflow = lock.overflow;
      scrollLocks.delete(this.lockedScroll);
    }
    this.lockedScroll = null;
  }

  /** Sheet tracks the visual viewport (keyboard / browser chrome) without pinning document.body. */
  private bindVisualViewport(): void {
    this.unbindVisualViewport();
    const onChange = () => this.applyVisualViewport();
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', onChange);
      vv.addEventListener('scroll', onChange);
      this.viewportCleanups.push(() => {
        vv.removeEventListener('resize', onChange);
        vv.removeEventListener('scroll', onChange);
      });
    }
    window.addEventListener('resize', onChange);
    this.viewportCleanups.push(() => window.removeEventListener('resize', onChange));
    onChange();
  }

  private unbindVisualViewport(): void {
    for (const cleanup of this.viewportCleanups) cleanup();
    this.viewportCleanups = [];
  }

  private applyVisualViewport(): void {
    const backdrop = this.panel?.nativeElement.parentElement;
    if (!backdrop) return;
    const narrow = window.matchMedia?.('(max-width: 768px)')?.matches ?? false;
    const vv = window.visualViewport;
    if (!narrow || !vv || vv.height <= 0) {
      backdrop.style.removeProperty('--ui-dialog-vv-top');
      backdrop.style.removeProperty('--ui-dialog-vv-height');
      return;
    }
    backdrop.style.setProperty('--ui-dialog-vv-top', `${vv.offsetTop}px`);
    backdrop.style.setProperty('--ui-dialog-vv-height', `${vv.height}px`);
  }

  private restoreFocus(): void {
    const target = this.lastFocused;
    this.lastFocused = null;
    // A confirmation can close together with its editor. Wait until both have
    // released their inert branches, and never return into a removed dialog.
    queueMicrotask(() => {
      const active = document.activeElement;
      // A later owner may already have moved focus, for example onto the next
      // empty-state action after a delete. Do not pull it back to a removed opener.
      // Focus left inside an exiting overlay is leftover, not a later owner.
      if (
        active instanceof HTMLElement
        && active !== document.body
        && active !== document.documentElement
        && !this.host.nativeElement.contains(active)
        && !this.focusIsLeaving(active)
      ) {
        return;
      }
      const activeDialog = dialogs.at(-1);
      if (this.canRestoreTo(target) && (!activeDialog || activeDialog.contains(target))) {
        target.focus();
        return;
      }
      // A menu opener can disappear before the dialog closes. Return to the account toggle.
      if (!this.restoreMenuToggle) return;
      const fallback = document.querySelector<HTMLElement>('.user-menu-toggle button, .user-menu-toggle a');
      if (fallback && this.canRestoreTo(fallback) && (!activeDialog || activeDialog.contains(fallback))) fallback.focus();
    });
  }

  private canRestoreTo(target: HTMLElement | null): target is HTMLElement {
    return !!target?.isConnected
      && target !== document.body
      && target !== document.documentElement
      && !target.closest('[inert]');
  }

  private focusIsLeaving(active: HTMLElement): boolean {
    return !!active.closest('[inert], .ui-dialog-backdrop--exit, .ui-dialog-panel--exit');
  }
}
