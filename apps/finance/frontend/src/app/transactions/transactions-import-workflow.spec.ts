import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ChangeDetectorRef,Injector } from '@angular/core';
import { fakeAsync,TestBed,tick } from '@angular/core/testing';
import { ActivatedRoute,Router } from '@angular/router';
import { ToastService } from '@vivek/ui';
import { of,Subject,throwError } from 'rxjs';
import { lockFinance } from '../crypto/lock-finance';
import {
BankAccountRecord,
BankImportFilePreview,
ImportPreviewRow,
ImportReceipt,
} from '../models/transaction.model';
import { FinanceService } from '../services/finance.service';
import { MarketRefreshCoordinatorService } from '../services/market-refresh-coordinator.service';
import { TransactionsImportWorkflow } from './transactions-import-workflow';

function makeWorkflow(overrides: Record<string, unknown> = {}) {
  const finance = {
    dataChanges$: of(),
    getBankAccounts: () => of([]),
    getImportReceipts: () => of([]),
    getImportBanks: () => of([]),
    previewUndoImportReceipt: jasmine.createSpy('previewUndoImportReceipt')
      .and.returnValue(of({ removable: 2, editedKept: 1, alreadyGone: 0 })),
    resumeBankImport: jasmine.createSpy('resumeBankImport').and.returnValue(of({ inserted: 2 })),
    undoBankImport: jasmine.createSpy('undoBankImport').and.returnValue(of({ removed: 2, edited: 1, missing: 0 })),
    deleteImportReceipt: jasmine.createSpy('deleteImportReceipt').and.returnValue(of(undefined)),
    ...overrides,
  };
  const toast = { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') };
  const confirm = { ask: jasmine.createSpy('ask').and.resolveTo(true) };
  const workflow = new TransactionsImportWorkflow(
    finance as unknown as FinanceService,
    toast as unknown as ToastService,
    { markForCheck: () => undefined } as unknown as ChangeDetectorRef,
    {} as unknown as ActivatedRoute,
    {} as unknown as Router,
  );
  workflow.importReceipts = [receipt];
  return { workflow, finance, toast, confirm };
}

const receipt: ImportReceipt = {
  id: 9, bank_slugs: ['chase'], filenames: ['chase.csv'], status: 'complete',
  started_at: '2026-10-30T12:00:00Z', selected_row_count: 3, inserted_count: 3,
  unresolved: [], account_displays: [],
};

function bankAccount(bank_slug: string): BankAccountRecord {
  return {
    id: 1, bank_slug, account_mask: '1234', account_key: bank_slug,
    display_name: bank_slug, confirmed: true,
  };
}

function previewRow(overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  return {
    dedupe_key: '', date: '2026-10-30', account_mask: '1234', account_display: 'Card',
    description: '', category: '', amount: 0, status: 'new', ...overrides,
  };
}

describe('TransactionsImportWorkflow F9', () => {

  it('labels the action from importable and selected counts, never Save receipt', () => {
    const { workflow } = makeWorkflow();
    const preview: BankImportFilePreview = {
      id: 1, bank_slug: 'chase', filename: 'chase.csv', error: null,
      preview: {
        bank: 'chase', filename: 'chase.csv',
        rows: [previewRow(), previewRow(), previewRow({ status: 'duplicate' })],
        summary: { total_parsed: 3, new: 2, duplicate: 1, skipped: 0, errors: 0 },
        errors: [], skipped: [],
      },
    };
    workflow.importPreviews = [preview];
    expect(workflow.importableCount).toBe(2);
    expect(workflow.importActionLabel).toBe('Select the transactions to import');
    workflow.importSelected = new Set(['a']);
    expect(workflow.importRows.length).toBe(3);
    workflow.importPreviews[0].preview!.rows = [previewRow({ dedupe_key: 'a' })];
    expect(workflow.importActionLabel).toBe('Import 1 transaction');
    expect(workflow.importActionLabel).not.toContain('Save receipt');
  });

  for (const [status, actions] of [
    ['staging', ['Undo']],
    ['staged', ['Resume import', 'Undo']],
    ['partial', ['Resume import', 'Undo']],
    ['complete', ['Undo']],
    ['undoing', ['Resume undo']],
    ['withdrawn', ['Delete receipt']],
  ] as const) {
    it(`dispatches only the offered ${status} actions once, with and without edited transactions`, async () => {
      for (const editedKept of [0, 1]) {
        for (const action of actions) {
          const { workflow, finance, confirm } = makeWorkflow();
          const item = { ...receipt, status };
          workflow.importReceipts = [item];
          finance.previewUndoImportReceipt.and.returnValue(of({ removable: 3 - editedKept, editedKept, alreadyGone: 0 }));
          expect([...workflow.receiptActions[status]]).toEqual([...actions]);
          const pending = workflow.runReceiptAction(item, action, confirm.ask);
          await workflow.runReceiptAction(item, action, confirm.ask);
          await pending;
          const undo = action === 'Undo' || action === 'Resume undo';
          expect(finance.resumeBankImport).toHaveBeenCalledTimes(action === 'Resume import' ? 1 : 0);
          expect(finance.deleteImportReceipt).toHaveBeenCalledTimes(action === 'Delete receipt' ? 1 : 0);
          expect(finance.previewUndoImportReceipt).toHaveBeenCalledTimes(undo ? 1 : 0);
          expect(finance.undoBankImport).toHaveBeenCalledTimes(undo ? 1 : 0);
          expect(confirm.ask).toHaveBeenCalledTimes(action === 'Resume import' ? 0 : 1);
          if (undo) {
            const [, body, label] = confirm.ask.calls.mostRecent().args;
            expect(label).toBe(status === 'undoing' ? 'Resume undo' : 'Undo import');
            expect(body.includes('you edited will stay')).toBe(editedKept === 1);
          }
          workflow.ngOnDestroy();
        }
      }
    });
  }

  it('waits for the new checkpoint after a failed Undo and retries only Resume undo', fakeAsync(() => {
    const interrupted = { ...receipt, status: 'undoing' as const };
    const { workflow, finance, confirm, toast } = makeWorkflow({ getImportReceipts: () => of([interrupted]) });
    workflow.connectImportContextRefresh();
    finance.undoBankImport.and.returnValues(throwError(() => new Error('offline')), of({ removed: 2, edited: 1 }));
    void workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    tick();
    expect(toast.error).toHaveBeenCalledWith('offline');
    expect(workflow.receiptBusy).toBeTrue();
    tick(60);
    expect(workflow.receiptBusy).toBeFalse();
    void workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    void workflow.runReceiptAction(interrupted, 'Resume import', confirm.ask);
    expect(finance.resumeBankImport).not.toHaveBeenCalled();
    expect(finance.undoBankImport).toHaveBeenCalledTimes(1);
    void workflow.runReceiptAction(interrupted, 'Resume undo', confirm.ask);
    tick(60);
    expect(finance.undoBankImport).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledWith('Removed 2. Kept 1 edited transaction.');
    workflow.ngOnDestroy();
  }));

  it('ignores a late pre-Undo read and requires a fresh receipt before offering recovery', fakeAsync(() => {
    const delayed = new Subject<ImportReceipt[]>();
    const interrupted = { ...receipt, status: 'undoing' as const };
    const getImportReceipts = jasmine.createSpy('receipts').and.returnValues(
      delayed, throwError(() => new Error('offline')), of([interrupted]),
    );
    const { workflow, finance, confirm } = makeWorkflow({ getImportReceipts });
    workflow.connectImportContextRefresh();
    tick(60);
    void workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    tick();
    delayed.next([receipt]);
    delayed.complete();
    expect(workflow.receiptBusy).toBeTrue();
    tick(60);
    expect(workflow.receiptRefreshFailed).toBeTrue();
    void workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    expect(finance.previewUndoImportReceipt).toHaveBeenCalledTimes(1);
    workflow.refreshImportReceipts();
    tick(60);
    expect(workflow.importReceipts).toEqual([interrupted]);
    expect(workflow.receiptBusy).toBeFalse();
    workflow.ngOnDestroy();
  }));

  it('blocks stale actions after initial and automatic read failures, then retries the read only', fakeAsync(() => {
    const dataChanges$ = new Subject<{ collections: string[] }>();
    const offline = throwError(() => new Error('offline'));
    const getImportReceipts = jasmine.createSpy('receipts').and.returnValues(offline, of([receipt]), offline, of([receipt]));
    const { workflow, finance, confirm } = makeWorkflow({ getImportReceipts, dataChanges$ });
    workflow.importReceipts = [];
    workflow.connectImportContextRefresh();
    tick(60);
    expect(workflow.receiptRefreshFailed).toBeTrue();
    workflow.refreshImportReceipts();
    tick(60);
    expect(workflow.receiptBusy).toBeFalse();
    dataChanges$.next({ collections: ['import_batches'] });
    tick(120);
    expect(workflow.receiptRefreshFailed).toBeTrue();
    expect(workflow.importReceipts).toEqual([receipt]);
    void workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    expect(finance.previewUndoImportReceipt).not.toHaveBeenCalled();
    workflow.refreshImportReceipts();
    tick(60);
    expect(workflow.receiptBusy).toBeFalse();
    workflow.ngOnDestroy();
  }));

  it('blocks receipt changes during a corrected file preview and after teardown', async () => {
    const { workflow, finance, confirm } = makeWorkflow();
    workflow.showImportModal = true;
    workflow.activeImportReceiptId = 9;
    workflow.reattachReceiptFilename = 'chase.csv';
    workflow.importSelected.add('selected');
    await workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    expect(finance.previewUndoImportReceipt).not.toHaveBeenCalled();
    expect(workflow.reattachReceiptFilename).toBe('chase.csv');
    expect([...workflow.importSelected]).toEqual(['selected']);
    workflow.closeImportModal();
    const pending = workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    workflow.ngOnDestroy();
    await pending;
    expect(finance.undoBankImport).not.toHaveBeenCalled();
  });

  it('previews undo counts and puts them in the confirm dialog', async () => {
    const { workflow, finance, confirm, toast } = makeWorkflow();
    await workflow.runReceiptAction(receipt, 'Undo', confirm.ask);
    expect(finance.previewUndoImportReceipt).toHaveBeenCalledWith(9);
    expect(confirm.ask).toHaveBeenCalledWith(
      'Undo this import?',
      'Remove 2 transactions this import added. 1 transaction you edited will stay. This also removes the statement coverage this import confirmed.',
      'Undo import',
    );
    expect(finance.undoBankImport).toHaveBeenCalledWith(9);
    expect(toast.success).toHaveBeenCalled();
  });

  it('does not undo when the preview fails or the user cancels', async () => {
    const failing = makeWorkflow({
      previewUndoImportReceipt: jasmine.createSpy('preview').and.returnValue(throwError(() => new Error('nope'))),
    });
    await failing.workflow.runReceiptAction(receipt, 'Undo', failing.confirm.ask);
    expect(failing.finance.undoBankImport).not.toHaveBeenCalled();
    expect(failing.toast.error).toHaveBeenCalled();

    const cancelling = makeWorkflow();
    cancelling.confirm.ask.and.resolveTo(false);
    await cancelling.workflow.runReceiptAction(receipt, 'Undo', cancelling.confirm.ask);
    expect(cancelling.finance.undoBankImport).not.toHaveBeenCalled();
  });

  it('clears cached bank accounts when a refresh hits a locked vault and keeps them on other errors', fakeAsync(() => {
    const dataChanges$ = new Subject<{ collections: string[]; source: string }>();
    let mode: 'rows' | 'locked' | 'offline' = 'rows';
    const { workflow } = makeWorkflow({
      dataChanges$,
      getBankAccounts: () => {
        if (mode === 'locked') return throwError(() => new Error('Vault locked'));
        if (mode === 'offline') return throwError(() => new Error('offline'));
        return of([bankAccount('chase')]);
      },
      getImportReceipts: () => of([receipt]),
    });
    workflow.bankAccounts = [bankAccount('amex')];
    workflow.connectImportContextRefresh();
    tick(60);
    expect(workflow.bankAccounts.map(account => account.bank_slug)).toEqual(['chase']);
    expect(workflow.importReceipts).toEqual([receipt]);

    mode = 'locked';
    dataChanges$.next({ collections: ['bank_accounts'], source: 'remote' });
    tick(120);
    expect(workflow.bankAccounts).toEqual([]);
    expect(workflow.importReceipts).toEqual([receipt]);

    mode = 'rows';
    dataChanges$.next({ collections: ['bank_accounts'], source: 'remote' });
    tick(120);
    expect(workflow.bankAccounts.map(account => account.bank_slug)).toEqual(['chase']);

    mode = 'offline';
    dataChanges$.next({ collections: ['bank_accounts'], source: 'remote' });
    tick(120);
    expect(workflow.bankAccounts.map(account => account.bank_slug)).toEqual(['chase']);
  }));

  it('CSV2 does not write a custom import that has no valid rows, then commits the correction', () => {
    const commit = jasmine.createSpy('commitBankImports').and.returnValue(of({ inserted: 1, skipped: 0, batch_id: 4 }));
    const { workflow } = makeWorkflow({ commitBankImports: commit, saveCsvMappingProfile: () => of({ id: 1, name: 'Custom CSV', format_version: 1, record_type: 'csv_mapping_profile', mapping: { version: 1 } }) });
    const file = { id: 1, bank_slug: 'custom_csv', file: new File(['Date,Amount'], 'mixed.csv'), csv_mapping: { version: 1 as const, date_column: 'Date', description_column: 'Description', amount_column: 'Amount', date_format: 'iso' as const, amount_mode: 'signed' as const, outflow_sign: 'negative' as const, refund_mode: 'description' as const, header_row: true } };
    workflow.importFiles = [file];
    workflow.importPreviews = [{
      id: 1, bank_slug: 'custom_csv', filename: 'mixed.csv', error: null,
      preview: {
        bank: 'Custom CSV', filename: 'mixed.csv', rows: [], skipped: [],
        errors: [{ line: 2, reason: 'unsupported currency EUR. Finance records USD only.' }],
        summary: { total_parsed: 0, new: 0, duplicate: 0, skipped: 0, errors: 1 },
      },
    }];
    workflow.commitImport();
    expect(commit).not.toHaveBeenCalled();
    expect(workflow.importError).toContain('unsupported currency EUR');

    const row = previewRow({ dedupe_key: 'bus', description: 'Bus', amount: 3, kind: 'purchase' });
    workflow.importPreviews = [{
      id: 1, bank_slug: 'custom_csv', filename: 'mixed.csv', error: null,
      preview: {
        bank: 'Custom CSV', filename: 'mixed.csv', rows: [row], skipped: [], errors: [],
        summary: { total_parsed: 1, new: 1, duplicate: 0, skipped: 0, errors: 0 },
      },
    }];
    workflow.importSelected = new Set(['bus']);
    workflow.commitImport();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.calls.mostRecent().args[0]).toEqual([row]);
  });

  it('drops a late bank commit result after the draft is cleared', () => {
    const result = new Subject<{ inserted: number; skipped: number; batch_id: number }>();
    const { workflow, toast } = makeWorkflow({ commitBankImports: () => result.asObservable() });
    const row = previewRow({ dedupe_key: 'row', description: 'Coffee', amount: 1, kind: 'purchase', status: 'new' });
    workflow.importFiles = [{ id: 1, bank_slug: 'chase', file: new File(['a,b'], 'statement.csv') }];
    workflow.importPreviews = [{
      id: 1, bank_slug: 'chase', filename: 'statement.csv', error: null,
      preview: {
        bank: 'Chase', filename: 'statement.csv', rows: [row], skipped: [], errors: [],
        summary: { total_parsed: 1, new: 1, duplicate: 0, skipped: 0, errors: 0 },
      },
    }];
    workflow.importSelected = new Set(['row']);
    workflow.showImportModal = true;
    workflow.commitImport();
    expect(workflow.importCommitting).toBeTrue();
    workflow.discardImportPlaintext();
    result.next({ inserted: 1, skipped: 0, batch_id: 1 });
    result.complete();
    expect(toast.success).not.toHaveBeenCalled();
    expect(workflow.importFiles).toEqual([]);
    expect(workflow.showImportModal).toBeFalse();
    workflow.ngOnDestroy();
  });

  it('CSV3 drops custom CSV text when the vault locks', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: FinanceService, useValue: { clearSessionState: () => undefined } },
        { provide: MarketRefreshCoordinatorService, useValue: { endSession: () => undefined } },
      ],
    });
    const { workflow } = makeWorkflow();
    workflow.showImportModal = true;
    workflow.importFiles = [{ id: 1, bank_slug: 'custom_csv', file: new File(['SECRET-NOTE-77,1'], 'secret.csv') }];
    workflow.importPreviews = [{ id: 1, bank_slug: 'custom_csv', filename: 'secret.csv', preview: null, error: 'SECRET-NOTE-77' }];
    try {
      await lockFinance(TestBed.inject(Injector));
    } catch {
      // The snapshot drop runs before lock finishes talking to the vault.
    }
    expect(workflow.showImportModal).toBeFalse();
    expect(workflow.importFiles).toEqual([]);
    expect(workflow.importPreviews).toEqual([]);
    workflow.ngOnDestroy();
    TestBed.resetTestingModule();
  });
});
