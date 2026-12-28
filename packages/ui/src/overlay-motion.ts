/** Shared overlay timing. Tokens stay in tokens.css; this file only reads them. */

export type OverlayKind = 'dialog' | 'sheet' | 'menu';

const LOCK_SIGNAL = 'finance-vault-lock';
const VAULT_PRESENCE = 'finance-vault-present';
const LEGACY_DEK = 'finance-dek';

export function motionReduced(doc: Document = document): boolean {
  if (doc.documentElement.getAttribute('data-motion') === 'reduce') return true;
  return doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function readMotionMs(token: string, fallback: number, doc: Document = document): number {
  if (motionReduced(doc)) return 0;
  const raw = doc.defaultView?.getComputedStyle(doc.documentElement).getPropertyValue(token).trim() ?? '';
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  return raw.endsWith('s') && !raw.endsWith('ms') ? value * 1000 : value;
}

export function overlayEnterMs(kind: OverlayKind, doc: Document = document): number {
  return kind === 'sheet' ? readMotionMs('--motion-sheet', 220, doc) : readMotionMs('--motion-reveal', 180, doc);
}

export function overlayExitMs(doc: Document = document): number {
  return readMotionMs('--motion-exit', 120, doc);
}

export function overlayTravelPx(kind: OverlayKind, openingUp = false): number {
  if (kind === 'sheet') return 24;
  if (kind === 'menu') return openingUp ? 4 : -4;
  return 8;
}

export function isSheetViewport(doc: Document = document): boolean {
  return doc.defaultView?.matchMedia?.('(max-width: 768px)').matches ?? false;
}

export function readTranslateY(element: HTMLElement): number {
  const transform = element.ownerDocument.defaultView?.getComputedStyle(element).transform;
  if (!transform || transform === 'none') return 0;
  try {
    return new DOMMatrixReadOnly(transform).m42;
  } catch {
    return 0;
  }
}

export function playTranslateY(
  element: HTMLElement,
  toY: number,
  durationMs: number,
  easing: string,
): Animation | null {
  const fromY = readTranslateY(element);
  for (const animation of element.getAnimations()) animation.cancel();
  element.style.opacity = '1';
  if (durationMs <= 0 || Math.abs(fromY - toY) < 0.5) {
    element.style.transform = toY === 0 ? '' : `translateY(${toY}px)`;
    return null;
  }
  return element.animate(
    [
      { transform: `translateY(${fromY}px)`, opacity: 1 },
      { transform: `translateY(${toY}px)`, opacity: 1 },
    ],
    { duration: durationMs, easing, fill: 'forwards' },
  );
}

export function readEasing(token: string, fallback: string, doc: Document = document): string {
  const raw = doc.defaultView?.getComputedStyle(doc.documentElement).getPropertyValue(token).trim();
  return raw || fallback;
}

/** Snapshot used to keep vault lock a synchronous overlay cut. */
export interface VaultOverlayMark {
  lock: string | null;
  present: boolean;
}

export function readVaultOverlayMark(): VaultOverlayMark {
  try {
    return {
      lock: localStorage.getItem(LOCK_SIGNAL),
      present: localStorage.getItem(VAULT_PRESENCE) != null || localStorage.getItem(LEGACY_DEK) != null,
    };
  } catch {
    return { lock: null, present: false };
  }
}

/** True when lock ran after the overlay opened. Same-tab lock writes storage before consumers close. */
export function vaultLockRequiresCut(opened: VaultOverlayMark | null): boolean {
  if (!opened) return false;
  const now = readVaultOverlayMark();
  if (opened.present && !now.present) return true;
  return opened.lock !== now.lock && now.lock != null;
}

const cutListeners = new Set<() => void>();
let watchingLock = false;
let privacyCuts = 0;

/** True while Finance lock is cutting overlays in this turn. */
export function overlayPrivacyCutActive(): boolean {
  return privacyCuts > 0;
}

/** Same-tab lock cuts overlays before vault consumers finish closing. */
export function beginOverlayPrivacyCut(): void {
  privacyCuts += 1;
  cutOpenOverlays();
}

export function endOverlayPrivacyCut(): void {
  privacyCuts = Math.max(0, privacyCuts - 1);
}

function onLockStorage(event: StorageEvent): void {
  if (event.key === null) {
    // Another document cleared storage. Cut only when the vault is actually gone.
    if (!readVaultOverlayMark().present) cutOpenOverlays();
    return;
  }
  if (event.key !== LOCK_SIGNAL && event.key !== VAULT_PRESENCE && event.key !== LEGACY_DEK) return;
  if (event.key === VAULT_PRESENCE && event.newValue != null) return;
  if (event.key === LOCK_SIGNAL && event.newValue == null) return;
  if (event.key === LEGACY_DEK && event.newValue != null) return;
  cutOpenOverlays();
}

function ensureLockWatch(): void {
  if (watchingLock || typeof window === 'undefined') return;
  watchingLock = true;
  window.addEventListener('storage', onLockStorage);
}

/** Register a synchronous overlay cut. Used by dialogs and menus. */
export function registerOverlayCut(cut: () => void): () => void {
  ensureLockWatch();
  cutListeners.add(cut);
  return () => {
    cutListeners.delete(cut);
  };
}

/** Drop every registered overlay immediately. Lock and owner change use this path. */
export function cutOpenOverlays(): void {
  for (const cut of [...cutListeners]) {
    try {
      cut();
    } catch {
      /* one overlay must not stop the others */
    }
  }
}
