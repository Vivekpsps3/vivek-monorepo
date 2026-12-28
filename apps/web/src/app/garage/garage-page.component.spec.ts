import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import {
  type VaultRecordCapability,
  type VaultRecordEnvelope,
  type VaultRecordUpsert,
} from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import { newGarageBook } from './garage-book';
import { newGarageClientId, newGarageMutationId } from './garage-ids';
import { GARAGE_NOW, GARAGE_VAULT_EXISTS, GaragePageComponent } from './garage-page.component';
import { GarageStoreService } from './garage-store.service';

class FakeVault implements VaultRecordCapability {
  rows: VaultRecordEnvelope[] = [];
  failList = false;
  listRecords(): Observable<VaultRecordEnvelope[]> {
    if (this.failList) return throwError(() => new Error('unavailable'));
    return of(this.rows);
  }
  async encryptPayload(value: unknown): Promise<string> { return JSON.stringify(value); }
  async decryptPayload<T>(ciphertextB64: string): Promise<T> {
    if (ciphertextB64 === 'nope') throw new Error('undecryptable');
    return JSON.parse(ciphertextB64) as T;
  }
  upsertRecords(records: readonly VaultRecordUpsert[]): Observable<VaultRecordEnvelope[]> {
    const saved = records.map(record => {
      const existing = this.rows.find(row => row.client_id === record.client_id);
      if (!existing) {
        const row: VaultRecordEnvelope = {
          collection: record.collection,
          client_id: record.client_id,
          ciphertext_b64: record.ciphertext_b64,
          schema_version: record.schema_version,
          key_version: record.key_version,
          revision: 1,
          updated_at: '2026-12-25T00:00:00Z',
        };
        this.rows.push(row);
        return row;
      }
      if (record.expected_revision !== existing.revision) {
        throw new HttpErrorResponse({ status: 409 });
      }
      existing.ciphertext_b64 = record.ciphertext_b64;
      existing.revision += 1;
      return { ...existing };
    });
    return of(saved);
  }
  deleteRecords(records: readonly { client_id: string; expected_revision: number }[]): Observable<{ deleted: number }> {
    const before = this.rows.length;
    this.rows = this.rows.filter(row => !records.some(record => record.client_id === row.client_id && record.expected_revision === row.revision));
    return of({ deleted: before - this.rows.length });
  }
}

let fake: FakeVault;
let vaultExists: boolean | null = true;

@Injectable()
class TestStore extends GarageStoreService {
  protected override vault(): Promise<VaultRecordCapability> {
    return Promise.resolve(fake);
  }
}

function garageRoot(el: HTMLElement): HTMLElement {
  const root = el.querySelector('[data-garage-state]');
  if (!(root instanceof HTMLElement)) throw new Error('Garage state root missing');
  return root;
}

function bookRow(name: string, extras: Record<string, string> = {}): VaultRecordEnvelope {
  const id = extras['id'] ?? newGarageClientId();
  return {
    collection: 'garage_books',
    client_id: id,
    ciphertext_b64: JSON.stringify(newGarageBook(id, newGarageMutationId(), {
      name,
      distanceUnit: extras['distanceUnit'] === 'km' ? 'km' : 'mi',
      zone: extras['zone'] ?? 'UTC',
      currency: extras['currency'] ?? 'USD',
      ...(extras['vin'] ? { vin: extras['vin'] } : {}),
      ...(extras['plate'] ? { plate: extras['plate'] } : {}),
    }, '2026-12-25T12:00:00.000Z')),
    schema_version: 2,
    key_version: 1,
    revision: 1,
    updated_at: '',
  };
}

describe('Garage page', () => {
  let fixture: ComponentFixture<GaragePageComponent>;
  const users = new BehaviorSubject<{ id: number } | null>({ id: 1 });

  beforeEach(async () => {
    localStorage.removeItem('finance-dek');
    localStorage.removeItem('finance-vault-present');
    users.next({ id: 1 });
    fake = new FakeVault();
    vaultExists = true;
    await TestBed.configureTestingModule({
      imports: [GaragePageComponent],
      providers: [
        provideRouter([{
          path: 'garage',
          component: GaragePageComponent,
          canDeactivate: [(page: GaragePageComponent) => page.canLeave()],
          runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        }]),
        { provide: GarageStoreService, useClass: TestStore },
        {
          provide: SessionService,
          useValue: {
            get currentUser() { return users.value; },
            user$: users.asObservable(),
            cleared$: of(),
          },
        },
        { provide: GARAGE_VAULT_EXISTS, useValue: () => Promise.resolve(vaultExists) },
        { provide: GARAGE_NOW, useValue: () => new Date('2026-12-25T20:00:00Z') },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('finance-dek');
    localStorage.removeItem('finance-vault-present');
  });

  async function show(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(GaragePageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('asks to unlock without showing a vehicle form', async () => {
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('locked');
    expect(el.textContent).toContain('Unlock to open Garage.');
    expect(el.querySelector('#garage-name')).toBeNull();
    expect(document.title === '' || !document.title.includes('hatch')).toBeTrue();
  });

  it('asks to set up an absent vault', async () => {
    vaultExists = false;
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('absent');
    expect(el.textContent).toContain('Set up the vault before Garage can open.');
  });

  it('shows the expired state when nobody is signed in', async () => {
    users.next(null);
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('expired');
  });

  it('shows unavailable when the vault read fails', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.failList = true;
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('unavailable');
  });

  it('shows one Add vehicle action when the unlocked Garage is empty', async () => {
    localStorage.setItem('finance-dek', 'present');
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('empty');
    expect(el.textContent).toContain('Add your first vehicle');
    const add = [...el.querySelectorAll('button')].filter(button => button.textContent?.includes('Add vehicle'));
    expect(add).toHaveSize(1);
    add[0].click();
    fixture.detectChanges();
    expect(el.querySelector('#garage-name')).not.toBeNull();
    expect(el.querySelector('#garage-vin')).toBeNull();
    expect(el.textContent).toContain('Vehicle details');
    expect(el.textContent).not.toContain('VIN');
  });

  it('keeps unreadable books and marks the Garage incomplete', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch'), {
      collection: 'garage_books',
      client_id: newGarageClientId(),
      ciphertext_b64: 'nope',
      schema_version: 2,
      key_version: 1,
      revision: 1,
      updated_at: '',
    }];
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('incomplete');
    expect(el.textContent).toContain('unreadable');
    expect(el.textContent).toContain('Blue hatch');
    expect(el.textContent).toContain('Miles');
    expect(el.textContent).toContain('Add reminder');
    expect(document.title === '' || !document.title.includes('Blue hatch')).toBeTrue();
  });

  it('does not treat an all-unreadable Garage as empty', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [{
      collection: 'garage_books',
      client_id: newGarageClientId(),
      ciphertext_b64: 'nope',
      schema_version: 2,
      key_version: 1,
      revision: 1,
      updated_at: '',
    }];
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('incomplete');
    expect(el.textContent).toContain('unreadable');
    expect(el.textContent).toContain('No readable vehicles');
    expect(el.textContent).not.toContain('Add your first vehicle');
  });

  it('lists vehicles with opaque ids and no names in the URL', async () => {
    localStorage.setItem('finance-dek', 'present');
    const first = bookRow('Blue hatch');
    const second = bookRow('Red wagon', { distanceUnit: 'km', currency: 'EUR', zone: 'Europe/Paris' });
    fake.rows = [first, second];
    const el = await show();
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('ready');
    expect(el.textContent).toContain('Choose a vehicle.');
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.garage-list__link')];
    expect(links).toHaveSize(2);
    expect(links.map(link => link.getAttribute('href') ?? link.getAttribute('ng-reflect-router-link'))).toBeDefined();
    for (const link of links) {
      const href = link.getAttribute('href') ?? '';
      expect(href).toContain('/garage');
      expect(href).not.toContain('Blue');
      expect(href).not.toContain('Red');
      expect(href).not.toContain('hatch');
      expect(href).not.toContain('wagon');
    }
    expect(links.some(link => (link.getAttribute('href') ?? '').includes(first.client_id))).toBeTrue();
    expect(links.some(link => (link.getAttribute('href') ?? '').includes(second.client_id))).toBeTrue();
  });

  it('opens a saved vehicle from an opaque id and conceals a VIN', async () => {
    localStorage.setItem('finance-dek', 'present');
    const row = bookRow('Blue hatch', { vin: 'SYNTHVIN000000001', plate: 'SYNTHPLATE' });
    fake.rows = [row];
    const harness = await RouterTestingHarness.create(`/garage?v=${row.client_id}`);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('ready');
    expect(el.textContent).toContain('Blue hatch');
    expect(el.textContent).toContain('Hidden');
    expect(el.textContent).not.toContain('SYNTHVIN000000001');
    expect(el.textContent).not.toContain('SYNTHPLATE');
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Reveal VIN'))!.click();
    harness.detectChanges();
    expect(el.textContent).toContain('SYNTHVIN000000001');
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Reveal plate'))!.click();
    harness.detectChanges();
    expect(el.textContent).toContain('SYNTHPLATE');
    expect(document.title === '' || document.title === 'Garage' || !document.title.includes('Blue hatch')).toBeTrue();
  });

  it('leads the vehicle screen with the dated gauge and update actions', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch', { vin: 'SYNTHVIN000000001', plate: 'SYNTHPLATE' })];
    const el = await show();
    const vehicle = el.querySelector('.garage-vehicle') as HTMLElement;
    const name = vehicle.querySelector('#garage-vehicle-name') as HTMLElement;
    const gauge = vehicle.querySelector('.garage-odometer') as HTMLElement;
    const facts = vehicle.querySelector('.garage-facts') as HTMLElement;
    expect(name.compareDocumentPosition(gauge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gauge.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(gauge.textContent).toContain('No odometer reading yet.');
    expect(gauge.textContent).toContain('Add reading');
    expect(facts.textContent).toContain('Miles');
    expect(facts.textContent).toContain('Hidden');
    expect(el.textContent).not.toContain('SYNTHVIN000000001');
    expect(el.textContent).not.toContain('SYNTHPLATE');
  });

  it('shows Entry unavailable for a malformed vehicle URL', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const harness = await RouterTestingHarness.create('/garage?v=BlueHatch');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    expect(garageRoot(el).getAttribute('data-garage-state')).toBe('missing');
    expect(el.textContent).toContain('Entry unavailable');
    expect(el.textContent).not.toContain('Blue hatch');
  });

  it('saves a named vehicle without a VIN and keeps the name out of the title', async () => {
    localStorage.setItem('finance-dek', 'present');
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'))!.click();
    fixture.detectChanges();
    const name = el.querySelector('#garage-name') as HTMLInputElement;
    name.value = 'Blue hatch';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Blue hatch');
    expect(fake.rows).toHaveSize(1);
    expect(fake.rows[0].client_id.startsWith('gar_')).toBeTrue();
    expect(fake.rows[0].schema_version).toBe(2);
    expect(document.title === '' || !document.title.includes('Blue hatch')).toBeTrue();
  });

  it('puts only the opaque vehicle id in the URL after save', async () => {
    localStorage.setItem('finance-dek', 'present');
    const harness = await RouterTestingHarness.create('/garage');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'))!.click();
    harness.detectChanges();
    const name = el.querySelector('#garage-name') as HTMLInputElement;
    name.value = 'Blue hatch';
    name.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const url = TestBed.inject(Router).url;
    expect(url).toMatch(/^\/garage\?v=gar_[A-Za-z0-9_-]{22}$/);
    expect(url).not.toContain('Blue');
    expect(url).not.toContain('hatch');
    expect(el.textContent).toContain('Blue hatch');
  });

  it('keeps the draft and focuses the first invalid field', async () => {
    localStorage.setItem('finance-dek', 'present');
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'))!.click();
    fixture.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('#garage-name')).not.toBeNull();
    expect(el.textContent).toContain('Enter a vehicle name.');
    expect(fake.rows).toHaveSize(0);
  });

  it('disables Add vehicle at the 12-book cap', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = Array.from({ length: 12 }, (_, index) => bookRow(`Car ${index + 1}`));
    const el = await show();
    expect(el.textContent).toContain('12 of 12 vehicle books used.');
    const add = [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'));
    expect(add?.disabled).toBeTrue();
  });

  it('asks before discarding a dirty draft', async () => {
    localStorage.setItem('finance-dek', 'present');
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'))!.click();
    fixture.detectChanges();
    const name = el.querySelector('#garage-name') as HTMLInputElement;
    name.value = 'Secret hatch';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    spyOn(window, 'confirm').and.returnValue(false);
    expect(fixture.componentInstance.canLeave()).toBeFalse();
    expect(window.confirm).toHaveBeenCalled();
  });

  it('keeps a dirty draft when a query-only vehicle change is declined', async () => {
    localStorage.setItem('finance-dek', 'present');
    const first = bookRow('Blue hatch');
    const second = bookRow('Red wagon');
    fake.rows = [first, second];
    const harness = await RouterTestingHarness.create(`/garage?v=${first.client_id}`);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'))!.click();
    harness.detectChanges();
    const name = el.querySelector('#garage-name') as HTMLInputElement;
    name.value = 'Secret hatch';
    name.dispatchEvent(new Event('input'));
    harness.detectChanges();
    spyOn(window, 'confirm').and.returnValue(false);
    await harness.navigateByUrl(`/garage?v=${second.client_id}`);
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toContain(first.client_id);
    expect(el.querySelector('#garage-name')).not.toBeNull();
    expect((el.querySelector('#garage-name') as HTMLInputElement).value).toBe('Secret hatch');
    expect(window.confirm).toHaveBeenCalled();
  });

  it('clears a draft when the owner changes', async () => {
    localStorage.setItem('finance-dek', 'present');
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add vehicle'))!.click();
    fixture.detectChanges();
    const name = el.querySelector('#garage-name') as HTMLInputElement;
    name.value = 'Secret hatch';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    users.next({ id: 2 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('#garage-name')).toBeNull();
    expect(el.textContent).not.toContain('Secret hatch');
  });

  it('shows the last reading as context and keeps the new observation empty', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add reading'))!.click();
    fixture.detectChanges();
    const value = el.querySelector('#garage-reading-value') as HTMLInputElement;
    expect(value.value).toBe('');
    value.value = '0';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('form.garage-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('0 mi');
    expect(el.textContent).toContain('not a new observation');
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Update reading'))!.click();
    fixture.detectChanges();
    expect((el.querySelector('#garage-reading-value') as HTMLInputElement).value).toBe('');
    expect(el.textContent).toContain('Last reading 0 mi');
    expect(el.textContent).toContain('Shown as context only');
  });

  it('rejects a future reading date and offers a correction beside a decrease', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add reading'))!.click();
    fixture.detectChanges();
    const date = el.querySelector('#garage-reading-date') as HTMLInputElement;
    const value = el.querySelector('#garage-reading-value') as HTMLInputElement;
    date.value = '2026-12-20';
    date.dispatchEvent(new Event('input'));
    value.value = '100';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('form.garage-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Update reading'))!.click();
    fixture.detectChanges();
    const nextDate = el.querySelector('#garage-reading-date') as HTMLInputElement;
    const nextValue = el.querySelector('#garage-reading-value') as HTMLInputElement;
    nextDate.value = '2026-12-26';
    nextDate.dispatchEvent(new Event('input'));
    nextValue.value = '110';
    nextValue.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('form.garage-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.textContent).toContain('time zone');
    nextDate.value = '2026-12-21';
    nextDate.dispatchEvent(new Event('input'));
    nextValue.value = '90';
    nextValue.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el.querySelector('form.garage-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.textContent).toContain('lower than');
    expect(el.textContent).toContain('Change the date');
    expect(el.textContent).toContain('Correct the prior reading');
    expect(el.textContent).toContain('Use meter replacement');
  });

  it('clears a reading draft when the owner changes', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    [...el.querySelectorAll('button')].find(button => button.textContent?.includes('Add reading'))!.click();
    fixture.detectChanges();
    const value = el.querySelector('#garage-reading-value') as HTMLInputElement;
    value.value = '12345';
    value.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    users.next({ id: 2 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('#garage-reading-value')).toBeNull();
    expect(el.textContent).not.toContain('12345');
  });

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function fill(el: HTMLElement, selector: string, value: string): void {
    const field = el.querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    field.value = value;
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
  }

  function clickLabel(el: HTMLElement, label: string): void {
    const button = [...el.querySelectorAll('button')].find(item => item.textContent?.includes(label));
    if (!button) throw new Error(`Missing ${label}`);
    button.click();
  }

  async function openSchedule(el: HTMLElement): Promise<{ el: HTMLElement; harness: RouterTestingHarness }> {
    const link = [...el.querySelectorAll('a')].find(item => item.textContent?.trim() === 'Schedule');
    if (!link) throw new Error('Missing Schedule');
    const href = link.getAttribute('href');
    if (!href) throw new Error('Missing Schedule href');
    const harness = await RouterTestingHarness.create(href);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { el: harness.routeNativeElement as HTMLElement, harness };
  }

  async function saveOpenForm(el: HTMLElement): Promise<void> {
    (el.querySelector('form.garage-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await settle();
  }

  async function addGauge(el: HTMLElement, value: string, measuredOn = '2026-12-25'): Promise<void> {
    clickLabel(el, el.textContent?.includes('Update reading') ? 'Update reading' : 'Add reading');
    fixture.detectChanges();
    fill(el, '#garage-reading-date', measuredOn);
    fill(el, '#garage-reading-value', value);
    fixture.detectChanges();
    await saveOpenForm(el);
  }

  it('records a meter replacement with a closing gauge and keeps comparable distance', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '1000', '2026-12-20');
    expect(el.querySelector('.garage-odometer__last')?.textContent).toContain('1,000 mi');
    expect(el.querySelector('.garage-odometer__date time')?.getAttribute('datetime')).toBe('2026-12-20');
    expect(el.querySelector('.garage-odometer__date')?.textContent).toMatch(/Dec/);
    clickLabel(el, 'Record meter replacement');
    fixture.detectChanges();
    expect((el.querySelector('#garage-replace-opening') as HTMLInputElement).value).toBe('');
    expect(el.textContent).toContain('Last reading 1,000 mi');
    fill(el, '#garage-replace-date', '2026-12-25');
    fill(el, '#garage-replace-closing', '1200');
    fill(el, '#garage-replace-opening', '12');
    fixture.detectChanges();
    await saveOpenForm(el);
    expect(el.querySelector('.garage-odometer__last')?.textContent).toContain('12 mi');
    expect(el.textContent).toContain('Comparable distance');
    expect(el.textContent).not.toContain('Continuity stays unknown');
    expect(el.textContent).toContain('Reverse replacement');
  });

  it('keeps a missing closing gauge as a gap until a closing reading is supplied', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '1000', '2026-12-20');
    clickLabel(el, 'Record meter replacement');
    fixture.detectChanges();
    fill(el, '#garage-replace-date', '2026-12-25');
    fill(el, '#garage-replace-opening', '12');
    fixture.detectChanges();
    await saveOpenForm(el);
    expect(el.textContent).toContain('Continuity stays unknown until a closing reading is supplied.');
    expect(el.textContent).toContain('Comparable distance stays unknown across the meter gap.');
    clickLabel(el, 'Add closing reading');
    fixture.detectChanges();
    expect((el.querySelector('#garage-reading-value') as HTMLInputElement).value).toBe('');
    fill(el, '#garage-reading-date', '2026-12-22');
    fill(el, '#garage-reading-value', '1100');
    fixture.detectChanges();
    await saveOpenForm(el);
    expect(el.textContent).not.toContain('Continuity stays unknown');
    expect(el.textContent).toContain('Comparable distance');
    expect(el.querySelector('.garage-odometer__last')?.textContent).toContain('12 mi');
  });

  it('reverses a meter replacement and restores the prior last reading', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '1000', '2026-12-20');
    clickLabel(el, 'Record meter replacement');
    fixture.detectChanges();
    fill(el, '#garage-replace-date', '2026-12-25');
    fill(el, '#garage-replace-closing', '1200');
    fill(el, '#garage-replace-opening', '12');
    fixture.detectChanges();
    await saveOpenForm(el);
    spyOn(window, 'confirm').and.returnValue(true);
    clickLabel(el, 'Reverse replacement');
    await settle();
    expect(window.confirm).toHaveBeenCalled();
    expect(el.querySelector('.garage-odometer__last')?.textContent).toContain('1,000 mi');
    expect(el.textContent).not.toContain('Reverse replacement');
    expect(el.textContent).not.toContain('12 mi');
  });

  it('edits a saved reading without changing its original unit', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '100', '2026-12-20');
    clickLabel(el, 'Edit');
    fixture.detectChanges();
    expect(el.textContent).toContain('Edit reading');
    expect(el.textContent).toContain('A reading keeps its original unit.');
    expect((el.querySelector('#garage-reading-value') as HTMLInputElement).value).toBe('100');
    fill(el, '#garage-reading-value', '120');
    fixture.detectChanges();
    await saveOpenForm(el);
    expect(el.querySelector('.garage-odometer__last')?.textContent).toContain('120 mi');
    expect(el.textContent).not.toContain('100 mi');
  });

  it('removes a reading after confirmation', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '100', '2026-12-20');
    spyOn(window, 'confirm').and.returnValue(true);
    clickLabel(el, 'Remove');
    await settle();
    expect(window.confirm).toHaveBeenCalled();
    expect(el.textContent).toContain('No odometer reading yet.');
    expect(el.textContent).toContain('Add reading');
    expect(el.querySelector('.garage-reading-list')).toBeNull();
  });

  it('keeps Cancel and Save reading as visible form buttons with the vehicle context', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '100', '2026-12-20');
    clickLabel(el, 'Update reading');
    fixture.detectChanges();
    const form = el.querySelector('form.garage-form--reading') as HTMLFormElement;
    expect(form).not.toBeNull();
    expect(form.getAttribute('data-editing')).toBe('reading');
    expect(form.querySelector('.garage-commit')).not.toBeNull();
    expect(form.querySelector('.garage-actions--commit')).toBeNull();
    expect(form.querySelector('#garage-reading-value')).not.toBeNull();
    expect(form.textContent).toContain('Blue hatch');
    expect(form.textContent).toContain('Last reading 100 mi');
    const cancel = form.querySelector('button[data-edit-cancel]') as HTMLButtonElement;
    const commit = form.querySelector('button[data-edit-commit]') as HTMLButtonElement;
    expect(cancel?.textContent?.trim()).toBe('Cancel');
    expect(cancel?.type).toBe('button');
    expect(commit?.textContent?.trim()).toBe('Save reading');
    expect(commit?.type).toBe('submit');
    fill(el, '#garage-reading-value', '90');
    fixture.detectChanges();
    await saveOpenForm(el);
    expect(form.querySelector('#garage-reading-value')).not.toBeNull();
    expect((form.querySelector('#garage-reading-value') as HTMLInputElement).value).toBe('90');
    expect(el.textContent).toContain('lower than');
    expect(el.textContent).toContain('Change the date');
    expect(el.textContent).toContain('Use meter replacement');
    expect(el.textContent).toContain('Blue hatch');
    expect(el.textContent).toContain('Last reading 100 mi');
  });

  it('keeps Cancel and Save replacement as visible form buttons', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '1000', '2026-12-20');
    clickLabel(el, 'Record meter replacement');
    fixture.detectChanges();
    const form = el.querySelector('form[data-editing="replacement"]') as HTMLFormElement;
    expect(form.querySelector('.garage-commit')).not.toBeNull();
    expect(form.querySelector('#garage-replace-opening')).not.toBeNull();
    expect(form.textContent).toContain('Blue hatch');
    expect((form.querySelector('button[data-edit-cancel]') as HTMLButtonElement).textContent?.trim()).toBe('Cancel');
    expect((form.querySelector('button[data-edit-commit]') as HTMLButtonElement).textContent?.trim()).toBe('Save replacement');
  });

  it('lists the newest reading first so the last row stays reachable', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '100', '2026-12-20');
    await addGauge(el, '120', '2026-12-21');
    const values = [...el.querySelectorAll('.garage-reading__value')].map(node => node.textContent?.trim());
    expect(values[0]).toContain('120');
    expect(values[1]).toContain('100');
  });

  it('saves an owner-entered reminder and shows the projected thresholds', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '37000', '2026-08-31');
    clickLabel(el, 'Add reminder');
    fixture.detectChanges();
    fill(el, '#garage-reminder-name', 'Tire rotation');
    fill(el, '#garage-reminder-months', '6');
    fill(el, '#garage-reminder-distance', '5000');
    fill(el, '#garage-reminder-baseline-on', '2026-08-31');
    fill(el, '#garage-reminder-baseline-value', '37000');
    fixture.detectChanges();
    expect(el.textContent).toContain('Sunday, Feb 28, 2027');
    expect(el.textContent).toContain('42,000');
    clickLabel(el, 'Save reminder');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Tire rotation');
    const scheduled = await openSchedule(el);
    expect(scheduled.el.textContent).toContain('due Sunday, Feb 28, 2027');
    clickLabel(scheduled.el, 'Pause');
    scheduled.harness.detectChanges();
    await scheduled.harness.fixture.whenStable();
    scheduled.harness.detectChanges();
    expect(scheduled.el.textContent).toContain('Paused. History is kept.');
    clickLabel(scheduled.el, 'Resume');
    scheduled.harness.detectChanges();
    await scheduled.harness.fixture.whenStable();
    scheduled.harness.detectChanges();
    expect(scheduled.el.textContent).toContain('due Sunday, Feb 28, 2027');
  });

  it('rejects a second active reminder with the same name', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '37000', '2026-08-31');
    clickLabel(el, 'Add reminder');
    fixture.detectChanges();
    fill(el, '#garage-reminder-name', 'Tire rotation');
    fill(el, '#garage-reminder-months', '6');
    fill(el, '#garage-reminder-distance', '5000');
    fill(el, '#garage-reminder-baseline-on', '2026-08-31');
    fill(el, '#garage-reminder-baseline-value', '37000');
    clickLabel(el, 'Save reminder');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    clickLabel(el, 'Add reminder');
    fixture.detectChanges();
    fill(el, '#garage-reminder-name', 'Tire rotation');
    fill(el, '#garage-reminder-months', '6');
    fill(el, '#garage-reminder-distance', '5000');
    fill(el, '#garage-reminder-baseline-on', '2026-08-31');
    fill(el, '#garage-reminder-baseline-value', '37000');
    clickLabel(el, 'Save reminder');
    fixture.detectChanges();
    expect(el.textContent).toContain('A reminder with this name is already on this vehicle.');
    expect([...el.querySelectorAll('.garage-reading__value')].filter(node => node.textContent?.includes('Tire rotation')).length).toBeGreaterThan(0);
  });

  it('rejects restoring an archived reminder when that name is already active', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '37000', '2026-08-31');
    clickLabel(el, 'Add reminder');
    fixture.detectChanges();
    fill(el, '#garage-reminder-name', 'Tire rotation');
    fill(el, '#garage-reminder-months', '6');
    fill(el, '#garage-reminder-distance', '5000');
    fill(el, '#garage-reminder-baseline-on', '2026-08-31');
    fill(el, '#garage-reminder-baseline-value', '37000');
    clickLabel(el, 'Save reminder');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const scheduled = await openSchedule(el);
    clickLabel(scheduled.el, 'Archive');
    scheduled.harness.detectChanges();
    await scheduled.harness.fixture.whenStable();
    scheduled.harness.detectChanges();
    clickLabel(scheduled.el, 'Add reminder');
    scheduled.harness.detectChanges();
    fill(scheduled.el, '#garage-reminder-name', 'Tire rotation');
    fill(scheduled.el, '#garage-reminder-months', '6');
    fill(scheduled.el, '#garage-reminder-distance', '5000');
    fill(scheduled.el, '#garage-reminder-baseline-on', '2026-08-31');
    fill(scheduled.el, '#garage-reminder-baseline-value', '37000');
    clickLabel(scheduled.el, 'Save reminder');
    scheduled.harness.detectChanges();
    await scheduled.harness.fixture.whenStable();
    scheduled.harness.detectChanges();
    clickLabel(scheduled.el, 'Restore');
    scheduled.harness.detectChanges();
    await scheduled.harness.fixture.whenStable();
    scheduled.harness.detectChanges();
    expect(scheduled.el.textContent).toContain('A reminder with this name is already on this vehicle.');
    expect([...scheduled.el.querySelectorAll('.garage-schedule .garage-reading__value')].filter(node => node.textContent?.includes('Tire rotation')).length).toBe(2);
  });

  it('asks for an archive date before confirming archive', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    clickLabel(el, 'Archive vehicle');
    fixture.detectChanges();
    const date = el.querySelector('#garage-archive-on') as HTMLInputElement;
    expect(date).not.toBeNull();
    expect(date.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    date.value = '2026-12-20';
    date.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    clickLabel(el, 'Confirm archive');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Archived on Sunday, Dec 20');
    expect(el.textContent).toContain('History is read-only');
  });

  it('cancels a dirty reading draft on Escape with the same discard guard as Cancel', async () => {
    localStorage.setItem('finance-dek', 'present');
    fake.rows = [bookRow('Blue hatch')];
    const el = await show();
    await addGauge(el, '100', '2026-12-20');
    clickLabel(el, 'Update reading');
    fixture.detectChanges();
    fill(el, '#garage-reading-value', '99999');
    fixture.detectChanges();
    spyOn(window, 'confirm').and.returnValue(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('Discard this reading draft?');
    expect(el.querySelector('#garage-reading-value')).toBeNull();
    expect(el.textContent).toContain('100 mi');
  });
});
