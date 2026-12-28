import { Injector } from '@angular/core';
import type { Routes } from '@angular/router';
import { loadFinanceBudgetKeptDaysGuarded, loadFinanceBudgetKeptGuarded } from './app/budget/budget-kept-import';
import type { VaultRecordCapability } from './app/crypto/vault-record-capability';
import { DEK_STORE, LOCK_SIGNAL, VAULT_PRESENCE, clearFinanceSessionStorage, financeVaultPresent } from './app/crypto/dek-store';
import { bindLockSnapshots, lockFinance } from './app/crypto/lock-finance';
export { DEK_STORE, LOCK_SIGNAL, VAULT_PRESENCE, financeVaultPresent, clearFinanceSessionStorage };
export { bindLockSnapshots, lockFinance };
export { acceptLockNotice, bindLockNotices, storageLocksVault, VAULT_SYNC_CHANNEL, type LockSessionNotice } from './app/crypto/lock-notice';
export { financeTabId } from './app/crypto/dek-holder';
export async function loadMarketRefreshCoordinatorService() { return (await import('./app/services/market-refresh-coordinator.service')).MarketRefreshCoordinatorService; }
export { FinanceLockService, type AutoLockSetting } from './app/core/finance-lock.service';
export type { NetWorth } from './app/models/transaction.model';
export { projectAccountHall, accountHallKey } from './app/accounts-hall/account-hall';
export type { AccountHallDrawer, AccountHallProjection, AccountHallRecord } from './app/accounts-hall/account-hall';
export { projectTreasuryGallery, galleryGain } from './app/treasury-gallery/treasury-gallery';
export type { TreasuryGalleryProjection, TreasuryPlaque, TreasuryLedgerLine } from './app/treasury-gallery/treasury-gallery';
export { projectPlanningStudy } from './app/planning-study/planning-study';
export type { PlanningStudyProjection, StudyBill, StudyModel, StudyPayDrawer } from './app/planning-study/planning-study';
export type { PortfolioAccount, PositionHighlight } from './app/hub/finance-hub-snapshot';
export async function loadFinanceRoutes(): Promise<Routes> { return (await import('./app/app.routes')).routes; }
export async function createFinanceVaultMaterial(passphrase: string) { return (await import('./app/crypto/vault-crypto')).createVaultMaterial(passphrase); }
/** Settings, search, and auth still open the Finance vault. Health and Garage use openVaultRecords. */
export async function openFinanceVault(injector: Injector) { return injector.get((await import('./app/crypto/vault.service')).VaultService); }
export async function openFinanceStore(injector: Injector) { return injector.get((await import('./app/crypto/encrypted-store.service')).EncryptedStoreService); }
export async function enableFinanceApiAccess(injector: Injector, passphrase: string) {
  const vault = await openFinanceVault(injector);
  const store = await openFinanceStore(injector);
  return (await import('./app/crypto/finance-api-enable')).enableFinanceApiAccess(vault, store, passphrase);
}
export async function disableFinanceApiAccess(injector: Injector) {
  const vault = await openFinanceVault(injector);
  const store = await openFinanceStore(injector);
  return (await import('./app/crypto/finance-api-enable')).disableFinanceApiAccess(vault, store);
}

/**
 * Whether this account has a vault, without decrypting records.
 * Null means the status read failed. Callers must not treat that as a new vault.
 */
export async function financeVaultExists(injector: Injector): Promise<boolean | null> {
  try {
    const vault = await openFinanceVault(injector);
    const status = await vault.refreshStatus();
    return status.exists === true;
  } catch {
    return null;
  }
}
export type {
  VaultRecordCapability,
  VaultRecordDelete,
  VaultRecordEnvelope,
  VaultRecordRequestOptions,
  VaultRecordUpsert,
} from './app/crypto/vault-record-capability';
export async function openVaultRecords(injector: Injector): Promise<VaultRecordCapability> {
  return (await import('./app/crypto/vault-record-capability')).openVaultRecords(injector);
}

/** Photo settings only. The API key stays inside the existing vault record. */
export async function openImmichCredential(injector: Injector): Promise<{
  read(): Promise<{ origin: string; apiKey: string } | null>;
  savedOrigin(): Promise<string | null>;
  save(origin: string, apiKey: string): Promise<void>;
  remove(): Promise<void>;
}> {
  const vault = await openFinanceVault(injector);
  const store = injector.get((await import('./app/crypto/encrypted-store.service')).EncryptedStoreService);
  const read = async () => {
    await vault.whenReady();
    if (!vault.isUnlocked) return null;
    return store.readImmichConnection();
  };
  return {
    async read() {
      const row = await read();
      return row ? { origin: row.origin, apiKey: row.api_key } : null;
    },
    async savedOrigin() {
      return (await read())?.origin ?? null;
    },
    async save(origin: string, apiKey: string) {
      await store.saveImmichConnection(origin, apiKey);
    },
    async remove() {
      await store.deleteImmichConnection();
    },
  };
}

/**
 * Decorative frame references only. The record is a frame id plus a photo or note
 * source id. It does not store a title, excerpt, thumbnail, path, or API key.
 */
export async function openFrameBindings(injector: Injector): Promise<{
  list(): Promise<import('./app/crypto/frame-binding').FrameSourceBinding[]>;
  save(input: import('./app/crypto/frame-binding').FrameBindingInput): Promise<import('./app/crypto/frame-binding').FrameSourceBinding>;
  remove(frameId: string): Promise<void>;
}> {
  const store = injector.get((await import('./app/crypto/encrypted-store.service')).EncryptedStoreService);
  return {
    list: () => store.readFrameBindings(),
    save: input => store.saveFrameBinding(input),
    remove: frameId => store.deleteFrameBinding(frameId),
  };
}

export type { FrameBindingInput, FrameSourceBinding, FrameSourceKind } from './app/crypto/frame-binding';

/** Note settings only. The directory and optional daily folder stay inside the existing vault record. */
export async function openNoteCredential(injector: Injector): Promise<{
  read(): Promise<{ path: string; daily: string } | null>;
  savedPath(): Promise<string | null>;
  savedDaily(): Promise<string>;
  save(path: string, daily?: string): Promise<void>;
  remove(): Promise<void>;
}> {
  const store = injector.get((await import('./app/crypto/encrypted-store.service')).EncryptedStoreService);
  return {
    async read() {
      const row = await store.readNoteConnection();
      return row ? { path: row.path, daily: row.daily } : null;
    },
    async savedPath() {
      const row = await store.readNoteConnection();
      return row ? row.path : null;
    },
    async savedDaily() {
      const row = await store.readNoteConnection();
      return row?.daily ?? '';
    },
    async save(path: string, daily = '') {
      await store.saveNoteConnection(path, daily);
    },
    async remove() {
      await store.deleteNoteConnection();
    },
  };
}

export async function loadFinanceHubSnapshot(injector: Injector, signal: AbortSignal, deadlineMs?: number) {
  return (await import('./app/hub/finance-hub-facade')).loadFinanceHubSnapshot(injector, signal, deadlineMs);
}
export type { FinanceHubResult } from './app/hub/finance-hub-facade';
export function loadFinanceBudgetKept(
  injector: Injector,
  signal: AbortSignal,
  opts: { today: string; weeks: number; includeCurrentWeek?: boolean; deadlineMs?: number },
) {
  return loadFinanceBudgetKeptGuarded(injector, signal, opts);
}
export function loadFinanceBudgetKeptDays(
  injector: Injector,
  signal: AbortSignal,
  opts: { from: string; to: string; deadlineMs?: number },
) {
  return loadFinanceBudgetKeptDaysGuarded(injector, signal, opts);
}
export type { BudgetKeptWeek, BudgetKeptResult, BudgetKeptDay, BudgetKeptDaysResult } from './app/budget/budget-kept';

/**
 * Unlocked Finance name search. The module reads already-published streams and
 * does not load the dashboard or call a provider.
 */
export async function searchFinanceNames(injector: Injector, query: string) {
  const mod = await import('./app/services/finance-search');
  return mod.searchFinanceNames(injector, query);
}

export async function resolveFinanceSearchRecents(
  injector: Injector,
  refs: readonly { kind: string; id: number }[],
) {
  const mod = await import('./app/services/finance-search');
  return mod.resolveFinanceSearchRecents(injector, refs);
}

export type { FinanceSearchName, FinanceSearchQuery, FinanceSearchRecents } from './app/services/finance-search';

export const tripSpendLoad = {
  module: () => import('./app/services/trip-spend-producer'),
};

/**
 * Re-read one posted trip transaction before Travel keeps a cost link.
 * The result is id, cents, and a date/category label. It does not write a record.
 */
export async function confirmTripSpendPosting(
  injector: Injector,
  tripId: number,
  transactionId: number,
): Promise<import('./app/services/trip-spend').TripSpendConfirm> {
  const [{ confirmPostedSpend }, { FinanceService }] = await Promise.all([
    import('./app/services/trip-spend'),
    import('./app/services/finance.service'),
  ]);
  return confirmPostedSpend(injector.get(FinanceService), tripId, transactionId);
}

/**
 * One lazy producer for the private shell. A locked vault does not import the
 * finance ledger. Lock, sign-out, and a missing vault unregister immediately.
 */
export function startFinanceTripSpend(injector: Injector): { sync(): void; stop(): void } {
  let stopped = false;
  let generation = 0;
  let release: (() => void) | null = null;
  let inflight: number | null = null;

  const drop = () => {
    generation += 1;
    inflight = null;
    const current = release;
    release = null;
    current?.();
  };

  const sync = () => {
    if (stopped) return;
    if (!financeVaultPresent()) {
      drop();
      return;
    }
    if (release || inflight === generation) return;
    const token = generation;
    inflight = token;
    void tripSpendLoad.module().then(mod => {
      if (inflight !== token) return;
      inflight = null;
      if (stopped || token !== generation || !financeVaultPresent()) return;
      release = mod.attachFinanceTripSpend(injector, () => !stopped && token === generation && financeVaultPresent());
    }).catch(() => {
      if (inflight === token) inflight = null;
    });
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== VAULT_PRESENCE && event.key !== DEK_STORE && event.key !== LOCK_SIGNAL) return;
    sync();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  const releaseSnapshots = bindLockSnapshots(() => drop());
  sync();

  return {
    sync,
    stop() {
      if (stopped) return;
      stopped = true;
      drop();
      releaseSnapshots();
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    },
  };
}

export async function exportFinanceRecovery(
  injector: Injector,
  currentPassphrase: string,
  backupPassword: string,
  signal: AbortSignal,
  publish: (file: string, count: number) => void,
): Promise<void> {
  return (await import('./app/crypto/recovery-export')).exportFinanceRecovery(injector, currentPassphrase, backupPassword, signal, publish);
}

export type { RecoveryRestorePlan, RestoreMode, RestorePreviewRow } from './app/crypto/recovery-restore';
export async function prepareFinanceRestore(injector: Injector, file: Blob, password: string, mode: 'merge' | 'replace', signal: AbortSignal) {
  return (await import('./app/crypto/recovery-restore')).openFinanceRestore(injector, file, password, mode, signal);
}

export { financeBillsPath, financeImportsPath, financeSections, financeSettingsTasks, pixelsDayActivityPath, townTreasuryEntry } from './app/core/layout/finance-navigation';
