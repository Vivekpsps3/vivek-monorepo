import { firstValueFrom } from 'rxjs';
import { encodeBase64 } from '@vivek/browser';
import { EncryptedStoreService } from './encrypted-store.service';
import {
  LEDGER_COLLECTIONS,
  decryptJson,
  encryptJson,
  exportLedgerKeyRaw,
  ledgerKeyFor,
  recordAad,
} from './vault-crypto';
import { VaultService } from './vault.service';

function aad(row: { collection: string; client_id: string; schema_version: number; key_version: number }) {
  return row.schema_version === 2
    ? recordAad(row.collection, row.client_id, row.schema_version, row.key_version)
    : undefined;
}

async function reencryptLedger(vault: VaultService, fromKey: CryptoKey, toKey: CryptoKey): Promise<void> {
  const listed = await firstValueFrom(vault.listRecords(undefined, { silent: true }));
  for (const row of listed) {
    if (!LEDGER_COLLECTIONS.has(row.collection)) continue;
    let plain: unknown;
    try {
      plain = await decryptJson(fromKey, row.ciphertext_b64, aad(row));
    } catch {
      plain = await decryptJson(toKey, row.ciphertext_b64, aad(row));
    }
    const ciphertext = await encryptJson(toKey, plain, aad(row));
    await firstValueFrom(vault.upsertRecords([{
      collection: row.collection,
      client_id: row.client_id,
      ciphertext_b64: ciphertext,
      schema_version: row.schema_version,
      key_version: row.key_version,
      expected_revision: row.revision,
    }]));
  }
}

export async function enableFinanceApiAccess(
  vault: VaultService,
  store: EncryptedStoreService,
  passphrase: string,
): Promise<void> {
  await vault.whenReady();
  if (!vault.isUnlocked) await vault.unlock(passphrase);
  const status = vault.currentStatus ?? await vault.refreshStatus();
  if (!status.kdf_salt_b64 || !status.kdf_iterations || !status.wrapped_dek_b64) {
    throw new Error('Vault is not set up');
  }
  await vault.verifyRecoveryPassphrase(passphrase);
  const raw = await exportLedgerKeyRaw(
    passphrase, status.kdf_salt_b64, status.kdf_iterations, status.wrapped_dek_b64,
  );
  try {
    const dek = vault.requireDek();
    const ledger = ledgerKeyFor(dek);
    await reencryptLedger(vault, dek, ledger);
    await firstValueFrom(vault.postFinanceApiEnable(encodeBase64(raw)));
    vault.setFinanceApiEnabled(true);
    store.clear();
  } finally {
    raw.fill(0);
  }
}

export async function disableFinanceApiAccess(
  vault: VaultService,
  store: EncryptedStoreService,
): Promise<void> {
  await firstValueFrom(vault.deleteFinanceApi());
  vault.setFinanceApiEnabled(false);
  if (vault.isUnlocked) {
    const dek = vault.requireDek();
    try {
      await reencryptLedger(vault, ledgerKeyFor(dek), dek);
    } catch {
      // Locked or missing ledger material still leaves the wrap destroyed.
    }
  }
  store.clear();
}
