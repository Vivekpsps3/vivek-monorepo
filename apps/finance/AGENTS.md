# Finance

Use the owning component or service.

- [FinanceService](frontend/src/app/services/finance.service.ts) owns published views;
  [encrypted store](frontend/src/app/crypto/encrypted-store.service.ts) owns records;
  [persistence](frontend/src/app/crypto/encrypted-store.persistence.ts) owns their wire lifecycle.
- [Recovery export](frontend/src/app/crypto/recovery-export.ts),
  [restore](frontend/src/app/crypto/recovery-restore.ts) and their
  [bundle codec](frontend/src/app/crypto/recovery-bundle.ts) own portable recovery;
  membership comes from server policy; Finance foreign names are Health plus Garage.
  Restore stages are temporary ciphertext; only atomic activation changes active
  records. Successful activation locks participating tabs before normal reload.
  [Lock service](frontend/src/app/core/finance-lock.service.ts) owns validated
  remote lock delivery, including Settings tabs.
- [Import service](frontend/src/app/services/finance-import.service.ts) and existing
  bank/brokerage import modules own preview, deduplication, receipts and Undo.
  The Imports page is the history and recovery surface; those actions stay here.
- Web uses [public-api](frontend/src/public-api.ts) for projections and
  [public-session](frontend/src/public-session.ts) for immediate session cleanup.
  `openNoteCredential` stores a directory and daily folder, not notes.
  `openFrameBindings` stores a frame id and a photo or note reference, not a
  title, excerpt, or thumbnail.
  One trip-spend producer starts with a vault, publishes through the
  spend registry, and clears on lock.
  That lookup exposes id, cents, date, and category for one Travel link.
  Travel does not receive descriptions, merchants, accounts, or a second ledger.

Decrypted financial data stays in the browser. Preserve owner/session/collection
eligibility at publication, immediate lock clearing, expected revisions and encrypted
format/AAD compatibility. A timeout alone is insufficient.
Keep one authoritative record store and calculation/import engine. Name search
and Treasury rooms read published views without a second ledger or live quotes.
Town enters the guarded Accounts hall with a
public return coordinate.

Before extracting a service, identify duplicated decisions and actual consumers.
Delete replaced paths in the same change. Distinct views and revision guards
are not redundant because their fields match.

Use [DATA_MODEL](../../docs/DATA_MODEL.md) for money/cashflow semantics,
[SECURITY_MODEL](../../docs/SECURITY_MODEL.md) for vault changes and
[bank-import guide](../../docs/ADDING_A_BANK_IMPORT.md) for importers.
Use root test commands for the changed frontend/backend and every affected screen;
held-operation regressions belong beside existing coherence/session/record-queue tests.
