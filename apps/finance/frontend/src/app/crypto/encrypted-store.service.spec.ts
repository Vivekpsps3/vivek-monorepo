import { isoDateInZone } from '@vivek/browser';
import { Observable, Subject, of, throwError } from 'rxjs';
import { EncryptedStoreService } from './encrypted-store.service';
import { replaceStockValuation } from '../utils/job-compensation.util';
import { VaultService } from './vault.service';

describe('EncryptedStoreService', () => {
  function createStoreHarness() {
    let nextCipher = 0;
    const payloads = new Map<string, any>();
    const database: any[] = [];
    let listOverride: ((collection?: string) => Observable<any[]>) | null = null;
    const vault = {
      isUnlocked: true,
      listRecords: (collection?: string) => listOverride
        ? listOverride(collection)
        : of(database.filter(row => !collection || row.collection === collection).map(row => ({ ...row }))),
      decryptPayload: async (cipher: string) => JSON.parse(JSON.stringify(payloads.get(cipher))),
      encryptPayload: async (payload: any) => {
        const cipher = `test-cipher-${nextCipher++}`;
        payloads.set(cipher, JSON.parse(JSON.stringify(payload)));
        return cipher;
      },
      upsertRecords: (incoming: any[]) => {
        const saved = incoming.map(record => {
          const existingIndex = database.findIndex(row => row.collection === record.collection && row.client_id === record.client_id);
          const existing = existingIndex < 0 ? null : database[existingIndex];
          const actualRevision = existing?.revision ?? null;
          if (actualRevision !== record.expected_revision) return null;
          const row = { ...record, revision: (existing?.revision ?? 0) + 1, updated_at: '' };
          if (existingIndex < 0) database.push(row);
          else database[existingIndex] = row;
          return row;
        });
        if (saved.some(row => row === null)) return throwError(() => Object.assign(new Error('revision conflict'), { status: 409 }));
        return of(saved);
      },
      deleteRecords: (incoming: any[]) => {
        for (const target of incoming) {
          const index = database.findIndex(row => row.collection === target.collection && row.client_id === target.client_id);
          if (index >= 0) database.splice(index, 1);
        }
        return of({ ok: true });
      },
      blindIndex: async () => 'index',
    } as unknown as VaultService;
    return {
      database,
      vault,
      store: new EncryptedStoreService(vault),
      deferNextListRecords(handler: (collection?: string) => Observable<any[]>) { listOverride = handler; },
      resumeDefaultListRecords() { listOverride = null; },
      async replaceRemote(collection: string, id: number, data: any) {
        const row = database.find(item => item.collection === collection && JSON.parse(JSON.stringify(payloads.get(item.ciphertext_b64))).id === id);
        if (!row) throw new Error('Remote test row not found');
        const cipher = `test-cipher-${nextCipher++}`;
        payloads.set(cipher, JSON.parse(JSON.stringify(data)));
        row.ciphertext_b64 = cipher;
        row.revision += 1;
      },
      async injectRemote(collection: string, data: any, clientId = `remote:${collection}:${nextCipher}`) {
        const ciphertext_b64 = await vault.encryptPayload(data, collection, clientId, 2, 1);
        database.push({
          collection, client_id: clientId, ciphertext_b64, schema_version: 2, key_version: 1,
          revision: 1, updated_at: '',
        });
      },
    };
  }

  it('preserves employment history inside vault records across updates and reloads', async () => {
    let records: any[] = [];
    const payloads = new Map<string, any>();
    let nextCipher = 0;
    const vault = {
      isUnlocked: true,
      listRecords: () => of(records),
      decryptPayload: async (cipher: string) => payloads.get(cipher),
      encryptPayload: async (payload: any) => {
        const cipher = 'opaque-cipher-' + nextCipher++;
        payloads.set(cipher, JSON.parse(JSON.stringify(payload)));
        return cipher;
      },
      upsertRecords: (incoming: any[]) => {
        records = incoming.map(record => ({ ...record, revision: 1, updated_at: '' }));
        return of(records);
      },
    } as unknown as VaultService;
    const store = new EncryptedStoreService(vault);
    const created = await store.addJobIncome({
      employer: 'Acme', effective_date: '2026-01-01', end_date: '2026-12-31',
      pay_frequency: 'annual', base_pay: 36525, is_active: true,
      stock_symbol: 'MSFT',
      promotions: [{ date: '2026-06-01', annual_base_pay: 73050 }],
      compensation_payments: [{ date: '2026-07-01', kind: 'bonus', amount: 1000 }],
      stock_grants: [{
        date: '2026-08-01', origin: 'bonus', label: 'Stock bonus', quantity: 200, price_at_grant: 100,
        sales: [{ date: '2026-09-01', shares: 100, cash_proceeds: 15000 }],
      }],
      stock_purchases: [{
        date: '2026-09-15', label: 'ESPP', quantity: 10, price_paid_per_share: 80,
        market_price_at_purchase: 100, sales: [{ date: '2026-10-15', shares: 2, cash_proceeds: 250 }],
      }],
      stock_valuations: [
        { date: '2026-09-20', price_per_share: 180, source: 'manual' },
        { date: '2026-09-25', price_per_share: 190, source: 'manual' },
        { date: '2026-10-01', price_per_share: 200, source: 'live_eod', symbol: 'MSFT', price_as_of: '2026-10-01T16:00:00Z', observed_date: '2026-10-02' },
      ],
    });
    const currentMarks = replaceStockValuation(created.stock_valuations, {
      date: '2026-10-03', price_per_share: 205, source: 'manual', price_as_of: null,
    });
    await store.updateJobIncome(created.id, { notes: 'History retained', stock_valuations: currentMarks });
    store.clear();
    const [reloaded] = await store.getJobIncomes();
    expect(reloaded.end_date).toBe('2026-12-31');
    expect(reloaded.promotions).toEqual([{ date: '2026-06-01', annual_base_pay: 73050 }]);
    expect(reloaded.compensation_payments).toEqual([{ date: '2026-07-01', kind: 'bonus', amount: 1000 }]);
    expect(reloaded.stock_symbol).toBe('MSFT');
    expect(reloaded.stock_grants).toEqual([{
      date: '2026-08-01', origin: 'bonus', label: 'Stock bonus', quantity: 200, price_at_grant: 100,
      sales: [{ date: '2026-09-01', shares: 100, cash_proceeds: 15000 }],
    }]);
    expect(reloaded.stock_purchases).toEqual([{
      date: '2026-09-15', label: 'ESPP', quantity: 10, price_paid_per_share: 80,
      market_price_at_purchase: 100, sales: [{ date: '2026-10-15', shares: 2, cash_proceeds: 250 }],
    }]);
    expect(reloaded.stock_valuations).toEqual([
      {
        date: '2026-10-01', price_per_share: 200, source: 'live_eod', symbol: 'MSFT',
        price_as_of: '2026-10-01T16:00:00Z', observed_date: '2026-10-02',
      },
      { date: '2026-10-03', price_per_share: 205, source: 'manual', price_as_of: null },
    ]);
    expect(reloaded.base_pay).toBe(36525);
    expect(JSON.stringify(records)).not.toContain('Acme');
    expect(records[0].schema_version).toBe(2);
  });

  it('uses scheduled occurrences rather than monthly rates in encrypted cashflow summaries', async () => {
    const vault = {
      isUnlocked: true,
      listRecords: () => of([]),
      decryptPayload: async () => ({}),
      encryptPayload: async () => 'ciphertext',
      blindIndex: async () => 'index',
      upsertRecords: (records: any[]) => of(records.map(record => ({ ...record, revision: 1, updated_at: '' }))),
    } as unknown as VaultService;
    const store = new EncryptedStoreService(vault);

    await store.addFixedExpense({
      name: 'Quarterly insurance', category: 'insurance', amount: 300, frequency: 'quarterly',
      start_date: '2026-01-15', is_active: true,
    });
    await store.addSubscription({
      name: 'Annual software', category: 'software', amount: 120, frequency: 'annual',
      next_bill_date: '2026-01-20', is_active: true,
    });

    const summary = await store.getCashflowSummary('2026-01-01', '2026-01-31');

    expect(summary.fixed_expenses).toBe(300);
    expect(summary.subscriptions).toBe(120);
    expect((summary.fixed_occurrences as any[]).map(event => event.date)).toEqual(['2026-01-15']);
    expect((summary.subscription_occurrences as any[]).map(event => event.date)).toEqual(['2026-01-20']);
  });

  it('rewrites schema-1 records with their key version and revision without plaintext migration bookkeeping', async () => {
    const vault = {
      isUnlocked: true,
      listRecords: () =>
        of([
          {
            collection: 'assets',
            client_id: 'asset-001',
            ciphertext_b64: 'legacy',
            schema_version: 1,
            key_version: 7,
            revision: 4,
            updated_at: '',
          },
        ]),
      decryptPayload: async () => ({ id: 1, name: 'Cash' }),
      encryptPayload: async () => 'schema2',
      blindIndex: async () => 'index',
      upsertRecords: (records: any[]) => {
        expect(records).toEqual([
          jasmine.objectContaining({
            collection: 'assets',
            client_id: 'asset-001',
            schema_version: 2,
            key_version: 7,
            expected_revision: 4,
          }),
        ]);
        return of([{ ...records[0], revision: 5, updated_at: '' }]);
      },
    } as unknown as VaultService;
    const store = new EncryptedStoreService(vault);

    await store.getAssets();
    expect(await store.getAssets()).toEqual([jasmine.objectContaining({ id: 1, name: 'Cash' })]);
  });

  it('serializes a manual holding edit with its quote and preserves the edited position facts', async () => {
    const { store } = createStoreHarness();
    const today = isoDateInZone(new Date(), 'America/Los_Angeles');
    const holding = await store.addHolding({
      symbol: 'MSFT', shares: 10, purchase_price: 50, purchase_date: '2024-01-02',
      lifecycle_status: 'active', position_as_of: '2026-10-01',
    });
    const quoteWrite = store.updateHoldingPrice(holding.id, {
      symbol: 'MSFT', price: 125, price_source: 'live_eod',
      price_as_of: `${today}T20:00:00Z`, quote_date: today,
    });
    const manualEdit = store.updateHolding(holding.id, {
      shares: 25, purchase_price: 55, purchase_date: '2024-02-03', position_as_of: '2026-10-03',
    });
    await Promise.all([quoteWrite, manualEdit]);

    const [saved] = await store.getHoldings();
    expect(saved.shares).toBe(25);
    expect(saved.purchase_price).toBe(55);
    expect(saved.purchase_date).toBe('2024-02-03');
    expect(saved.position_as_of).toBe('2026-10-03');
    expect(saved.current_price).toBe(125);
    expect(saved.quote_date).toBe(today);
    expect(saved.value).toBe(3125);
  });

  it('rejects mismatched and future quotes while keeping the last saved holding price', async () => {
    const { store } = createStoreHarness();
    const today = isoDateInZone(new Date(), 'America/Los_Angeles');
    const holding = await store.addHolding({ symbol: 'MSFT', shares: 10, purchase_price: 50, purchase_date: '2024-01-02' });

    await expectAsync(store.updateHoldingPrice(holding.id, {
      symbol: 'AAPL', price: 125, price_source: 'live_eod', quote_date: today,
    })).toBeRejectedWithError(/ticker changed/);
    await expectAsync(store.updateHoldingPrice(holding.id, {
      symbol: 'MSFT', price: 125, price_source: 'live_eod', quote_date: '2999-01-01',
    })).toBeRejectedWithError(/invalid or future trading date/);

    const [saved] = await store.getHoldings();
    expect(saved.current_price).toBe(50);
    expect(saved.quote_date).toBeUndefined();
  });

  it('reads the future-quote guard on the Los Angeles day, not the UTC day', async () => {
    // Monday 2026-10-12 17:30 in Los Angeles: Los Angeles is on 2026-10-12
    // while UTC is already on 2026-10-13, so a quote dated 2026-10-13 is a
    // future trading date even though it matches the UTC day.
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-10-12T17:30:00-07:00'));
    try {
      const { store } = createStoreHarness();
      const holding = await store.addHolding({ symbol: 'MSFT', shares: 10, purchase_price: 50, purchase_date: '2024-01-02' });

      await expectAsync(store.updateHoldingPrice(holding.id, {
        symbol: 'MSFT', price: 125, price_source: 'live_eod', quote_date: '2026-10-13',
      })).toBeRejectedWithError(/invalid or future trading date/);

      await store.updateHoldingPrice(holding.id, {
        symbol: 'MSFT', price: 125, price_source: 'live_eod', quote_date: '2026-10-12',
      });
      const [saved] = await store.getHoldings();
      expect(saved.quote_date).toBe('2026-10-12');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('does not apply a manual update read before the vault session changes', async () => {
    const harness = createStoreHarness();
    const oldAsset = await harness.store.addAsset({ name: 'Old user cash', category: 'cash', current_value: 100 });
    let releaseRead!: (rows: any[]) => void;
    const oldRead = new Promise<any[]>(resolve => { releaseRead = resolve; });
    spyOn(harness.store, 'getAssets').and.returnValue(oldRead as any);

    const update = harness.store.updateAsset(oldAsset.id, { name: 'Stale draft' });
    harness.store.clear();
    await harness.replaceRemote('assets', oldAsset.id, { ...oldAsset, name: 'New user cash', current_value: 900 });
    releaseRead([oldAsset]);

    await expectAsync(update).toBeRejectedWithError('Vault session changed');
    const persisted = harness.database.find(row => row.collection === 'assets');
    expect(await harness.vault.decryptPayload(persisted.ciphertext_b64, 'assets', persisted.client_id, 2, 1)).toEqual(
      jasmine.objectContaining({ name: 'New user cash', current_value: 900 })
    );
  });

  it('allocates distinct numeric IDs for simultaneous adds in separate tabs', async () => {
    const harness = createStoreHarness();
    const firstTab = harness.store;
    const secondTab = new EncryptedStoreService(harness.vault);
    const [first, second] = await Promise.all([
      firstTab.addAsset({ name: 'First tab cash', category: 'cash', current_value: 100 }),
      secondTab.addAsset({ name: 'Second tab cash', category: 'cash', current_value: 200 }),
    ]);

    expect(first.id).not.toBe(second.id);
    expect(Number.isSafeInteger(first.id)).toBeTrue();
    expect(Number.isSafeInteger(second.id)).toBeTrue();
    await Promise.all([firstTab.reloadCollections(['assets']), secondTab.reloadCollections(['assets'])]);
    await Promise.all([
      firstTab.updateAsset(first.id, { current_value: 110 }),
      secondTab.updateAsset(second.id, { current_value: 220 }),
    ]);
    await Promise.all([firstTab.reloadCollections(['assets']), secondTab.reloadCollections(['assets'])]);
    expect(await firstTab.getAssets()).toEqual(jasmine.arrayContaining([
      jasmine.objectContaining({ id: first.id, name: 'First tab cash', current_value: 110 }),
      jasmine.objectContaining({ id: second.id, name: 'Second tab cash', current_value: 220 }),
    ]));

    await Promise.all([firstTab.deleteAsset(first.id), secondTab.deleteAsset(second.id)]);
    await Promise.all([firstTab.reloadCollections(['assets']), secondTab.reloadCollections(['assets'])]);
    expect(await firstTab.getAssets()).toEqual([]);
    expect(await secondTab.getAssets()).toEqual([]);
  });

  it('reloadCollections forwards options to persistence', async () => {
    const harness = createStoreHarness();
    const persistence = (harness.store as unknown as {
      persistence: { reloadCollections: (collections: string[], options?: unknown) => Promise<void> };
    }).persistence;
    const reload = spyOn(persistence, 'reloadCollections').and.resolveTo();
    await harness.store.reloadCollections(['assets'], { silent: true });
    expect(reload).toHaveBeenCalledOnceWith(['assets'], { silent: true });
  });

  it('assigns a safe positive ID when a legacy encrypted record has no ID', async () => {
    const harness = createStoreHarness();
    await harness.injectRemote('assets', { name: 'Legacy cash', category: 'cash', current_value: 40 });

    const [legacy] = await harness.store.getAssets();

    expect(legacy.name).toBe('Legacy cash');
    expect(legacy.id).toBeGreaterThan(0);
    expect(Number.isSafeInteger(legacy.id)).toBeTrue();
  });

  it('retries a remote snapshot when a local upsert commits during rehydration', async () => {
    const harness = createStoreHarness();
    await harness.store.getAssets();
    const staleResponse = new Subject<any[]>();
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    let firstRead = true;
    harness.deferNextListRecords(collection => {
      if (firstRead) {
        firstRead = false;
        markStarted();
        return staleResponse.asObservable();
      }
      harness.resumeDefaultListRecords();
      return of(harness.database.filter(row => !collection || row.collection === collection).map(row => ({ ...row })));
    });
    const reload = harness.store.reloadCollections(['assets']);
    await started;
    await harness.store.addAsset({ name: 'Local cash', category: 'cash', current_value: 100, as_of_date: '2026-10-12' });
    staleResponse.next([]);
    staleResponse.complete();
    await reload;

    expect(await harness.store.getAssets()).toEqual([jasmine.objectContaining({ name: 'Local cash', current_value: 100 })]);
  });

  it('retries a remote snapshot after a local delete so the deleted record cannot return', async () => {
    const harness = createStoreHarness();
    const asset = await harness.store.addAsset({ name: 'Temporary cash', category: 'cash', current_value: 100, as_of_date: '2026-10-12' });
    const staleRows = harness.database.map(row => ({ ...row }));
    const staleResponse = new Subject<any[]>();
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    let firstRead = true;
    harness.deferNextListRecords(collection => {
      if (firstRead) {
        firstRead = false;
        markStarted();
        return staleResponse.asObservable();
      }
      harness.resumeDefaultListRecords();
      return of(harness.database.filter(row => !collection || row.collection === collection).map(row => ({ ...row })));
    });
    const reload = harness.store.reloadCollections(['assets']);
    await started;
    await harness.store.deleteAsset(asset.id);
    staleResponse.next(staleRows);
    staleResponse.complete();
    await reload;

    expect(await harness.store.getAssets()).toEqual([]);
  });

  it('refreshes a revision conflict, preserves the draft request, and retries against the latest revision', async () => {
    const harness = createStoreHarness();
    const asset = await harness.store.addAsset({
      name: 'Original cash', category: 'cash', current_value: 100, as_of_date: '2026-10-12',
    });
    await harness.replaceRemote('assets', asset.id, { ...asset, name: 'Remote cash', current_value: 125 });
    const changes: any[] = [];
    harness.store.changes$.subscribe(change => changes.push(change));

    await expectAsync(harness.store.updateAsset(asset.id, { notes: 'my draft' }))
      .toBeRejectedWithError(/latest saved version was refreshed/);
    expect(changes).toContain(jasmine.objectContaining({ collection: 'assets', source: 'remote' }));
    expect(await harness.store.getAssets()).toEqual([jasmine.objectContaining({ name: 'Remote cash', current_value: 125 })]);

    await harness.store.updateAsset(asset.id, { notes: 'my draft' });
    expect(await harness.store.getAssets()).toEqual([jasmine.objectContaining({
      name: 'Remote cash', current_value: 125, notes: 'my draft',
    })]);
  });

  it('sends each same-record update through the record queue', async () => {
    const { store } = createStoreHarness();
    const transaction = await store.addTransaction({
      date: '2026-01-02', type: 'expense', category: 'Food', amount: 4, description: 'Tea',
    });
    const liability = await store.addLiability({
      name: 'Card', category: 'credit', balance_owed: 20, as_of_date: '2026-01-02',
    });
    const asset = await store.addAsset({ name: 'Cash', category: 'cash', current_value: 10 });
    const holding = await store.addHolding({
      symbol: 'MSFT', shares: 1, purchase_price: 10, purchase_date: '2024-01-02',
    });
    const income = await store.addJobIncome({
      employer: 'Acme', effective_date: '2026-01-01', pay_frequency: 'annual', base_pay: 1, is_active: true,
    });
    const expense = await store.addFixedExpense({
      name: 'Rent', category: 'Housing', amount: 1, frequency: 'monthly', start_date: '2026-01-01', autopay: false, is_active: true,
    });
    const subscription = await store.addSubscription({
      name: 'Music', category: 'Fun', amount: 1, frequency: 'monthly', next_bill_date: '2026-02-01', is_active: true,
    });
    const bank = await store.upsertBankAccount({
      bank_slug: 'chase', account_mask: '1234', account_key: 'chk', display_name: 'Checking', confirmed: true,
    });
    const brokerage = await store.upsertBrokerageAccount({
      broker_slug: 'fidelity', broker_name: 'Fidelity', account_mask: '9999',
    });
    const profile = await store.savePlanningProfile({ name: 'Base' });
    const scenario = await store.saveStockLabScenario({ name: 'First', primary_symbol: 'MSFT' } as never);
    const receipt = await store.addImportReceipt({
      bank_slugs: ['chase'], filenames: ['statement.csv'], status: 'complete', started_at: '',
      selected_row_count: 0, inserted_count: 0, unresolved: [], coverage: [],
    } as never);

    const queued: string[] = [];
    const persistence = (store as unknown as {
      persistence: { runRecordUpdate: (collection: string, id: number, generation: number, update: () => Promise<unknown>) => Promise<unknown> };
    }).persistence;
    const original = persistence.runRecordUpdate.bind(persistence);
    spyOn(persistence, 'runRecordUpdate').and.callFake((collection: string, id: number, generation: number, update: () => Promise<unknown>) => {
      queued.push(`${collection}:${id}`);
      return original(collection, id, generation, update);
    });

    await store.updateTransaction(transaction.id, { merchant: 'Cafe' });
    await store.updateLiability(liability.id, { balance_owed: 15 });
    await store.updateAsset(asset.id, { name: 'Cash 2' });
    await store.updateHolding(holding.id, { shares: 2 });
    await store.updateJobIncome(income.id, { employer: 'Acme 2' });
    await store.updateFixedExpense(expense.id, { name: 'Rent 2' });
    await store.updateSubscription(subscription.id, { name: 'Music 2' });
    await store.savePlanningProfile({ name: 'Base 2' }, profile.id);
    await store.upsertBankAccount({ ...bank, display_name: 'Main' });
    await store.upsertBrokerageAccount({ ...brokerage, nickname: 'Taxable' });
    await store.saveStockLabScenario({ ...scenario, name: 'Next' }, scenario.id);
    await store.updateImportReceipt(receipt.id, { status: 'staged' });

    expect(queued).toEqual([
      `transactions:${transaction.id}`,
      `liabilities:${liability.id}`,
      `assets:${asset.id}`,
      `holdings:${holding.id}`,
      `job_incomes:${income.id}`,
      `fixed_expenses:${expense.id}`,
      `subscriptions:${subscription.id}`,
      `planning_profiles:${profile.id}`,
      `bank_accounts:${bank.id}`,
      `brokerage_accounts:${brokerage.id}`,
      `stock_lab_scenarios:${scenario.id}`,
      `import_batches:${receipt.id}`,
    ]);
  });

  it('F21: restore puts back the exact record under its original id', async () => {
    const { store } = createStoreHarness();
    const created = await store.addTransaction({
      date: '2026-10-03', type: 'expense', category: 'Food', amount: -45.67,
      description: 'Groceries', merchant: 'Market', kind: 'purchase',
      bank_account_key: 'card-a', account_display: 'Daily card', source: 'import',
    });
    const snapshot = (await store.getTransactions()).find(row => row.id === created.id)!;
    await store.deleteTransaction(created.id);
    expect(await store.getTransactions()).toEqual([]);

    const result = await store.restoreTransaction({ ...snapshot });
    expect(result.outcome).toBe('restored');
    const rows = await store.getTransactions();
    expect(rows.length).toBe(1);
    expect(rows[0]).toEqual(jasmine.objectContaining({
      id: created.id, merchant: 'Market', kind: 'purchase',
      bank_account_key: 'card-a', account_display: 'Daily card', amount: -45.67,
    }));
  });

  it('F21: a repeated restore is already-restored and never duplicates', async () => {
    const { store } = createStoreHarness();
    const created = await store.addTransaction({
      date: '2026-10-03', type: 'expense', category: 'Food', amount: -10, description: 'Tea',
    });
    const snapshot = (await store.getTransactions()).find(row => row.id === created.id)!;
    await store.deleteTransaction(created.id);
    await store.restoreTransaction({ ...snapshot });
    const second = await store.restoreTransaction({ ...snapshot });
    expect(second.outcome).toBe('already-restored');
    expect((await store.getTransactions()).length).toBe(1);
  });

  it('F21: restore refuses to overwrite a different record holding the id', async () => {
    const { store } = createStoreHarness();
    const created = await store.addTransaction({
      date: '2026-10-03', type: 'expense', category: 'Food', amount: -10, description: 'Tea',
    });
    const snapshot = (await store.getTransactions()).find(row => row.id === created.id)!;
    await store.deleteTransaction(created.id);
    await store.restoreTransaction({ ...snapshot, description: 'Edited elsewhere' });
    await expectAsync(store.restoreTransaction({ ...snapshot }))
      .toBeRejectedWithError('Transaction changed after it was deleted');
    const rows = await store.getTransactions();
    expect(rows.length).toBe(1);
    expect(rows[0].description).toBe('Edited elsewhere');
  });

  it('round-trips a trip tag through the encrypted transaction payload and keeps an unchanged tag from marking an import edited', async () => {
    const { store } = createStoreHarness();
    const created = await store.addTransaction({
      date: '2026-04-01', type: 'expense', category: 'Food', amount: 12, description: 'Lunch', trip_id: 7,
    });
    expect((await store.getTransactions())[0].trip_id).toBe(7);

    const imported = await store.addTransaction({
      date: '2026-04-02', type: 'expense', category: 'Food', amount: 4, description: 'Tea',
      source: 'import', kind: 'purchase',
    });
    await store.updateTransaction(imported.id, { trip_id: null });
    expect((await store.getTransactions()).find(row => row.id === imported.id)?.import_edited).toBeFalsy();
    await store.updateTransaction(imported.id, { trip_id: 9 });
    const tagged = (await store.getTransactions()).find(row => row.id === imported.id);
    expect(tagged).toEqual(jasmine.objectContaining({ trip_id: 9, import_edited: true }));
    await store.updateTransaction(created.id, { trip_id: null });
    expect((await store.getTransactions()).find(row => row.id === created.id)?.trip_id).toBeNull();
  });

  it('stores an Immich key as ciphertext and drops it from memory on clear', async () => {
    const key = 'synthetic-photo-key-photo02';
    const { store, database, vault } = createStoreHarness();
    await store.saveImmichConnection('https://photos.synthetic.test', key);
    expect(JSON.stringify(database)).not.toContain(key);
    const saved = await store.readImmichConnection();
    expect(saved).toEqual(jasmine.objectContaining({ origin: 'https://photos.synthetic.test', api_key: key }));
    await vault.encryptPayload({ id: 8, origin: 'https://other.example.test', api_key: 'stray-secret' }, 'immich_connections', 'stray_immich_1', 2, 1).then(cipher => {
      database.push({
        collection: 'immich_connections', client_id: 'stray_immich_1', ciphertext_b64: cipher,
        schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      });
    });
    store.clear();
    await store.saveImmichConnection('https://photos.synthetic.test', key);
    expect(database.filter(row => row.collection === 'immich_connections').map(row => row.client_id)).toEqual(['immich_connection']);
    expect(JSON.stringify(database)).not.toContain(key);
    expect(JSON.stringify(database)).not.toContain('stray-secret');
    store.clear();
    expect((await store.readImmichConnection())?.api_key).toBe(key);
    await store.deleteImmichConnection();
    expect(await store.readImmichConnection()).toBeNull();
    const other = createStoreHarness();
    expect(await other.store.readImmichConnection()).toBeNull();
    expect(JSON.stringify(other.database)).not.toContain(key);
    const broken = createStoreHarness();
    await broken.injectRemote('immich_connections', { id: 1, origin: 'https://photos.synthetic.test', api_key: 5 }, 'immich_connection');
    expect(await broken.store.readImmichConnection()).toBeNull();
  });

  it('stores a note vault directory as ciphertext and drops it from memory on clear', async () => {
    const directory = '/tmp/synthetic-note-vault';
    const { store, database, vault } = createStoreHarness();
    await store.saveNoteConnection(directory, 'Daily Notes');
    expect(JSON.stringify(database)).not.toContain(directory);
    expect(JSON.stringify(database)).not.toContain('Daily Notes');
    const saved = await store.readNoteConnection();
    expect(saved).toEqual(jasmine.objectContaining({ path: directory, daily: 'Daily Notes' }));
    store.clear();
    await store.saveNoteConnection(directory);
    expect((await store.readNoteConnection())?.daily).toBe('');
    await vault.encryptPayload({ id: 8, path: '/tmp/other-note-vault' }, 'note_connections', 'stray_note_1', 2, 1).then(cipher => {
      database.push({
        collection: 'note_connections', client_id: 'stray_note_1', ciphertext_b64: cipher,
        schema_version: 2, key_version: 1, revision: 1, updated_at: '',
      });
    });
    store.clear();
    await store.saveNoteConnection(directory);
    expect(database.filter(row => row.collection === 'note_connections').map(row => row.client_id)).toEqual(['note_connection']);
    expect(JSON.stringify(database)).not.toContain(directory);
    expect(JSON.stringify(database)).not.toContain('other-note-vault');
    store.clear();
    expect((await store.readNoteConnection())?.path).toBe(directory);
    await store.deleteNoteConnection();
    expect(await store.readNoteConnection()).toBeNull();
    const other = createStoreHarness();
    expect(await other.store.readNoteConnection()).toBeNull();
    expect(JSON.stringify(other.database)).not.toContain(directory);
    const broken = createStoreHarness();
    await broken.injectRemote('note_connections', { id: 1, path: 5 }, 'note_connection');
    expect(await broken.store.readNoteConnection()).toBeNull();
  });

  it('stores a frame source id without a title and drops it from memory on clear', async () => {
    const title = 'Harbor morning note';
    const { store, database, vault } = createStoreHarness();
    const saved = await store.saveFrameBinding({
      frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34',
    });
    expect(saved).toEqual({
      frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '', revision: 1,
    });
    const cipher = database.find(row => row.collection === 'frame_bindings')?.ciphertext_b64;
    const plain = await vault.decryptPayload(cipher, 'frame_bindings', 'framebind_living-frame', 2, 1);
    expect(plain).toEqual(jasmine.objectContaining({ frame_id: 'living-frame', source_id: '12:34' }));
    expect(Object.keys(plain as object)).not.toContain('title');
    expect(JSON.stringify(database)).not.toContain(title);
    expect(JSON.stringify(plain)).not.toContain(title);
    await store.saveFrameBinding({
      frameId: 'bedroom-frame', sourceKind: 'photo', sourceId: 'asset-a', sourceDay: '2024-03-10',
    });
    await store.deleteFrameBinding('living-frame');
    expect((await store.readFrameBindings()).map(row => row.frameId)).toEqual(['bedroom-frame']);
    store.clear();
    expect((await store.readFrameBindings()).map(row => row.frameId)).toEqual(['bedroom-frame']);
    const hidden = createStoreHarness();
    await hidden.injectRemote('frame_bindings', {
      id: 3, frame_id: 'living-frame', source_kind: 'note', source_id: '12:34', title,
    }, 'framebind_living-frame');
    expect(await hidden.store.readFrameBindings()).toEqual([]);
    await expectAsync(store.saveFrameBinding({ frameId: 'Frame', sourceKind: 'note', sourceId: '12:34' }))
      .toBeRejectedWithError('Frame binding was not saved.');
  });
});
