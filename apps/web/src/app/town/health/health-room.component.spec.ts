import { HttpErrorResponse } from '@angular/common/http';
import { Component, Injectable, Injector, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { localTodayIso } from '@vivek/browser';
import { SESSION_CONTEXT, UiConfirmDialogComponent } from '@vivek/ui';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import {
  DEK_STORE,
  VAULT_PRESENCE,
  lockFinance,
  type VaultRecordCapability,
  type VaultRecordEnvelope,
} from '../../../../../finance/frontend/src/public-api';
import { scenePreferenceKey } from '../../platform/scene-appearance';
import { SessionService } from '../../platform/session.service';
import { HEALTH_BADGES, HEALTH_BADGE_EXPLANATIONS } from './health.constants';
import { healthDeletePhrase, healthPrDeletePhrase } from './health-entry';
import { e1RM } from './health-math';
import { displayWeight, lbToKg, milesToMetres } from './health-units';
import { bestHistory, type WorkoutSession } from './workout';
import { HEALTH_VAULT_EXISTS, HealthRoomComponent } from './health-room.component';
import { TownClockService } from '../town-clock.service';
import {
  HEALTH_CONFLICT_MESSAGE,
  HEALTH_LOAD_DEADLINE_MS,
  HealthStoreService,
} from './health-store.service';

const WEIGHT_ID = 'hlt_SyntheticWeightEntryAB';
const LIFT_ID = 'hlt_SyntheticLiftEntryABCD';
const CORRUPT_ID = 'hlt_CorruptRowNoticeABCDEF';
const MISSING_ID = 'hlt_MissingEntryNoticeABCD';
const DAY = '2026-10-28';

function encode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `ct:${btoa(binary)}`;
}

function decode(ciphertext: string): unknown {
  const binary = atob(ciphertext.slice(3));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function row(
  collection: string,
  clientId: string,
  value: unknown,
  extra: Partial<VaultRecordEnvelope> = {},
): VaultRecordEnvelope {
  return {
    collection,
    client_id: clientId,
    ciphertext_b64: encode(value),
    schema_version: 2,
    key_version: 1,
    revision: 1,
    updated_at: '2026-10-28T00:00:00Z',
    ...extra,
  };
}

const WEIGHT = { v: 1, kind: 'weight', measured_on: DAY, logged_on: DAY, kg: 80 };
const LIFT = { v: 1, kind: 'lift', measured_on: DAY, logged_on: DAY, exercise: 'Squat', kg: 100, reps: 5 };
const CORRUPT = { v: 1, kind: 'weight', measured_on: DAY, logged_on: DAY, kg: 64.25 };

class FakeVault implements VaultRecordCapability {
  rows: VaultRecordEnvelope[] = [];
  listed: string[] = [];
  upserted: unknown[] = [];
  deleted: unknown[] = [];
  decryptCalls: string[] = [];
  encryptCalls: unknown[] = [];
  holdList = false;
  holdDecrypt = false;
  holdUpsert = false;
  holdDelete = false;
  failUpsert = false;
  failDelete = false;
  conflict = false;
  listCancelled = 0;
  upsertCancelled = 0;
  deleteCancelled = 0;
  readonly listRelease: Array<() => void> = [];
  readonly decryptRelease: Array<() => void> = [];
  readonly upsertRelease: Array<() => void> = [];
  readonly deleteRelease: Array<() => void> = [];

  listRecords(collection: string): Observable<VaultRecordEnvelope[]> {
    this.listed.push(collection);
    const rows = this.rows.filter(item => item.collection === collection);
    if (!this.holdList) return of(rows);
    return new Observable(subscriber => {
      this.listRelease.push(() => {
        if (subscriber.closed) return;
        subscriber.next(this.rows.filter(item => item.collection === collection));
        subscriber.complete();
      });
      return () => { this.listCancelled += 1; };
    });
  }

  async encryptPayload(value: unknown): Promise<string> {
    this.encryptCalls.push(value);
    return encode(value);
  }

  async decryptPayload<T>(ciphertextB64: string, _collection: string, clientId: string): Promise<T> {
    this.decryptCalls.push(clientId);
    if (this.holdDecrypt) await new Promise<void>(resolve => { this.decryptRelease.push(resolve); });
    if (!ciphertextB64.startsWith('ct:')) throw new Error('undecryptable');
    return decode(ciphertextB64) as T;
  }

  upsertRecords(records: readonly unknown[]): Observable<VaultRecordEnvelope[]> {
    if (this.failUpsert) return throwError(() => new Error('save failed'));
    if (this.conflict) return throwError(() => new HttpErrorResponse({ status: 409 }));
    const run = (): VaultRecordEnvelope[] => {
      this.upserted.push(records);
      return records.map(record => {
        const item = record as {
          collection: string;
          client_id: string;
          ciphertext_b64: string;
          schema_version: number;
          key_version: number;
          expected_revision: number | null;
        };
        const index = this.rows.findIndex(existing => existing.collection === item.collection && existing.client_id === item.client_id);
        const previous = index >= 0 ? this.rows[index] : undefined;
        if ((previous?.revision ?? null) !== item.expected_revision) throw new HttpErrorResponse({ status: 409 });
        const saved = row(item.collection, item.client_id, {}, {
          ciphertext_b64: item.ciphertext_b64,
          schema_version: item.schema_version,
          key_version: item.key_version,
          revision: (previous?.revision ?? 0) + 1,
        });
        if (index >= 0) this.rows[index] = saved;
        else this.rows.push(saved);
        return saved;
      });
    };
    if (!this.holdUpsert) {
      try {
        return of(run());
      } catch (error) {
        return throwError(() => error);
      }
    }
    return new Observable(subscriber => {
      this.upsertRelease.push(() => {
        if (subscriber.closed) return;
        try {
          subscriber.next(run());
          subscriber.complete();
        } catch (error) {
          subscriber.error(error);
        }
      });
      return () => { this.upsertCancelled += 1; };
    });
  }

  deleteRecords(records: readonly { collection: string; client_id: string; expected_revision: number }[]): Observable<{ deleted: number }> {
    if (this.failDelete) return throwError(() => new Error('delete failed'));
    const run = (): { deleted: number } => {
      for (const record of records) {
        const index = this.rows.findIndex(item => item.collection === record.collection && item.client_id === record.client_id);
        if (index < 0 || this.rows[index].revision !== record.expected_revision) {
          throw new HttpErrorResponse({ status: 409 });
        }
      }
      for (const record of records) {
        const index = this.rows.findIndex(item => item.collection === record.collection && item.client_id === record.client_id);
        this.rows.splice(index, 1);
      }
      this.deleted.push(records);
      return { deleted: records.length };
    };
    if (!this.holdDelete) {
      try {
        return of(run());
      } catch (error) {
        return throwError(() => error);
      }
    }
    return new Observable(subscriber => {
      this.deleteRelease.push(() => {
        if (subscriber.closed) return;
        try {
          subscriber.next(run());
          subscriber.complete();
        } catch (error) {
          subscriber.error(error);
        }
      });
      return () => { this.deleteCancelled += 1; };
    });
  }
}

@Component({
  imports: [HealthRoomComponent, UiConfirmDialogComponent],
  template: '<app-health-room [gameMedals]="medals" /><ui-confirm-dialog />',
})
class HealthRoomSpecHost {
  medals: readonly { id: string; name: string }[] = [];
}

class SessionDouble {
  readonly users = new BehaviorSubject<{ id: number } | null>({ id: 7 });
  readonly cleared = new Subject<void>();
  readonly user$ = this.users.asObservable();
  readonly cleared$ = this.cleared.asObservable();
  get currentUser(): { id: number } | null { return this.users.value; }
}

class RouteDouble {
  readonly query = new BehaviorSubject(convertToParamMap({ entry: WEIGHT_ID }));
  readonly routeData = new BehaviorSubject<{ healthRoom: string }>({ healthRoom: 'clinic' });
  readonly queryParamMap = this.query.asObservable();
  readonly data = this.routeData.asObservable();
}

@Injectable()
class TestStore extends HealthStoreService {
  protected override vault(): Promise<VaultRecordCapability> {
    vaultCalls += 1;
    return Promise.resolve(fake);
  }
}

let fake: FakeVault;
let session: SessionDouble;
let route: RouteDouble;
let gate: { exists: boolean | null };
let vaultCalls = 0;

function clearStorage(): void {
  localStorage.removeItem(DEK_STORE);
  localStorage.removeItem(VAULT_PRESENCE);
  localStorage.removeItem('finance-vault-lock');
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('town.health.units.v1.')) localStorage.removeItem(key);
  }
}

function unlock(): void {
  localStorage.setItem(DEK_STORE, 'present');
}

function seed(): void {
  fake.rows = [
    row('health_stats', WEIGHT_ID, WEIGHT),
    row('health_stats', CORRUPT_ID, CORRUPT, { schema_version: 1, ciphertext_b64: 'garbage' }),
    row('health_prs', LIFT_ID, LIFT),
  ];
}

function button(el: HTMLElement, name: string): HTMLButtonElement {
  const dialog = document.querySelector('.ui-dialog-panel');
  const scopes: ParentNode[] = dialog ? [dialog, el] : [el];
  for (const scope of scopes) {
    const found = [...scope.querySelectorAll('button')].find(item => item.textContent?.includes(name));
    if (found instanceof HTMLButtonElement) return found;
  }
  throw new Error(`missing ${name}`);
}

function showGym(fixture: ComponentFixture<unknown>, el: HTMLElement, name: string): void {
  const control = button(el, name);
  control.click();
  fixture.detectChanges();
  expect(control.getAttribute('aria-pressed')).toBe('true');
}

function innerButton(host: Element | null, label: string): HTMLButtonElement {
  const found = host instanceof HTMLButtonElement ? host : host?.querySelector('button');
  if (!(found instanceof HTMLButtonElement)) throw new Error(label);
  return found;
}

function floorButton(el: HTMLElement, id: string): HTMLButtonElement {
  return innerButton(el.querySelector(`.objects [data-gym-object="${id}"]`), `missing floor ${id}`);
}

function upButton(el: HTMLElement, id: string): HTMLButtonElement {
  return innerButton(el.querySelector(`.up-objects [data-gym-up="${id}"]`), `missing upstairs ${id}`);
}

function clinicButton(el: HTMLElement, id: string): HTMLButtonElement {
  return innerButton(el.querySelector(`.clinic-objects [data-clinic-object="${id}"]`), `missing clinic ${id}`);
}

function storageText(): string {
  const parts: string[] = [];
  for (const store of [localStorage, sessionStorage]) {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index) ?? '';
      parts.push(key, store.getItem(key) ?? '');
    }
  }
  return parts.join('\n');
}

function restButton(root: ParentNode, id: string): HTMLButtonElement {
  const found = root.querySelector(`#${id} button`);
  if (!(found instanceof HTMLButtonElement)) throw new Error(`missing ${id}`);
  return found;
}

function controlButton(root: ParentNode, selector: string): HTMLButtonElement {
  const found = root.querySelector<HTMLButtonElement>(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
}

function enteredRows(el: HTMLElement): HTMLElement[] {
  return [...el.querySelectorAll<HTMLElement>('[data-entered-set]')];
}

function rowAction(row: Element, name: string): HTMLButtonElement {
  const found = [...row.querySelectorAll('button')].find(item => item.textContent?.includes(name));
  if (!(found instanceof HTMLButtonElement)) throw new Error(`missing ${name}`);
  return found;
}

function workoutRow(el: ParentNode, kind: string): HTMLElement {
  const found = el.querySelector(`[data-workout-kind="${kind}"]`);
  if (!(found instanceof HTMLElement)) throw new Error(`missing ${kind}`);
  return found;
}

function clientId(row: Element): string {
  const label = row.querySelector('[id^="health-workout-"]');
  if (!(label instanceof HTMLElement)) throw new Error('missing workout id');
  return label.id.slice('health-workout-'.length);
}

function definitionChoice(el: ParentNode): { value: string; label: string } {
  const select = el.querySelector<HTMLSelectElement>('#health-workout-definition');
  if (!select) throw new Error('missing definition');
  const option = select.selectedOptions[0];
  return { value: option?.value ?? '', label: option?.textContent?.trim() ?? '' };
}

function typeInto(el: HTMLElement, selector: string, value: string): HTMLInputElement {
  const input = el.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`missing ${selector}`);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
}

function choose(el: HTMLElement, selector: string, value: string): void {
  const input = el.querySelector<HTMLSelectElement>(selector);
  if (!input) throw new Error(`missing ${selector}`);
  input.value = value;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function href(el: HTMLElement, label: string): string {
  const link = [...el.querySelectorAll('a')].find(item => item.textContent?.includes(label));
  if (!(link instanceof HTMLAnchorElement)) throw new Error(`missing ${label}`);
  return link.getAttribute('href') ?? '';
}

function visible(el: HTMLElement): string {
  const inputs = [...el.querySelectorAll('input, textarea')].map(item => (item as HTMLInputElement).value);
  return `${el.textContent ?? ''}\n${inputs.join('\n')}`;
}

async function until(ready: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50 && !ready(); attempt += 1) await Promise.resolve();
  if (!ready()) throw new Error('timed out waiting for the health shell');
}

/** User dismiss keeps the overlay for --motion-exit (120ms). Start exit, then wait until the panel unmounts. Lock and owner change cut immediately. */
async function afterOverlayExit(fixture: { detectChanges(): void }): Promise<void> {
  fixture.detectChanges();
  const deadline = Date.now() + 400;
  while (Date.now() < deadline && document.querySelector('.ui-dialog-panel')) {
    await new Promise(resolve => setTimeout(resolve, 20));
    fixture.detectChanges();
  }
  await new Promise(resolve => setTimeout(resolve, 80));
  fixture.detectChanges();
}

async function settle(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    fixture.detectChanges();
    await Promise.resolve();
  }
  await fixture.whenStable();
  fixture.detectChanges();
}

async function show(): Promise<{ fixture: ComponentFixture<HealthRoomSpecHost>; el: HTMLElement }> {
  const fixture = TestBed.createComponent(HealthRoomSpecHost);
  await settle(fixture);
  const el = fixture.nativeElement.querySelector('app-health-room');
  if (!(el instanceof HTMLElement)) throw new Error('missing health room');
  return { fixture, el };
}

function clickConfirm(fixture: ComponentFixture<HealthRoomSpecHost>, phrase: string, label = 'Delete measurement'): void {
  const input = fixture.nativeElement.querySelector('#confirm-phrase-field');
  if (!(input instanceof HTMLInputElement)) throw new Error('missing confirmation phrase');
  input.value = phrase;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
  const confirm = [...fixture.nativeElement.querySelectorAll('button')].find(item => item.textContent?.includes(label));
  if (!(confirm instanceof HTMLButtonElement)) throw new Error(`missing ${label}`);
  confirm.click();
  fixture.detectChanges();
}

describe('Health room shell', () => {
  beforeEach(() => {
    clearStorage();
    fake = new FakeVault();
    session = new SessionDouble();
    route = new RouteDouble();
    gate = { exists: true };
    vaultCalls = 0;
    TestBed.configureTestingModule({
      imports: [HealthRoomComponent, HealthRoomSpecHost],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: SessionService, useValue: session as unknown as SessionService },
        { provide: SESSION_CONTEXT, useValue: session },
        { provide: HealthStoreService, useClass: TestStore },
        { provide: HEALTH_VAULT_EXISTS, useValue: () => Promise.resolve(gate.exists) },
        { provide: TownClockService, useValue: { today: signal(localTodayIso()) } },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    clearStorage();
  });

  it('keeps a locked deep link free of measurement digits and returns to it', async () => {
    seed();
    const { el } = await show();
    expect(el.getAttribute('data-health-state')).toBe('locked');
    expect(el.getAttribute('data-health-room')).toBe('clinic');
    expect(visible(el)).not.toMatch(/\d/);
    expect(el.querySelectorAll('input, textarea')).toHaveSize(0);
    expect(fake.listed).toEqual([]);
    expect(fake.decryptCalls).toEqual([]);
    const locked = new URL(href(el, 'Unlock'), 'http://localhost');
    expect(locked.pathname).toBe('/finance/vault/unlock');
    expect(locked.searchParams.get('next')).toBe(`/town/clinic?entry=${WEIGHT_ID}`);

    route.query.next(convertToParamMap({ entry: LIFT_ID, object: 'desk', up: 'cabinet' }));
    route.routeData.next({ healthRoom: 'gym' });
    const fixture = TestBed.createComponent(HealthRoomComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const gym = fixture.nativeElement as HTMLElement;
    expect(gym.getAttribute('data-health-state')).toBe('locked');
    expect(visible(gym)).not.toMatch(/\d/);
    expect(visible(gym)).not.toContain('Squat');
    expect(visible(gym)).not.toContain('First lift PR');
    expect(visible(gym)).not.toContain('Two plates');
    expect(gym.querySelector('[data-award="badge"]')).toBeNull();
    expect(gym.querySelector('[data-award="medal"]')).toBeNull();
    const setup = new URL(href(gym, 'Unlock'), 'http://localhost');
    expect(setup.searchParams.get('next')).toBe(`/town/gym?entry=${LIFT_ID}&object=desk&up=cabinet`);
  });

  it('links setup back to the same room when no vault exists', async () => {
    seed();
    gate.exists = false;
    const { el } = await show();
    expect(el.getAttribute('data-health-state')).toBe('setup');
    expect(visible(el)).not.toMatch(/\d/);
    expect(fake.decryptCalls).toEqual([]);
    const link = new URL(href(el, 'Set up Finance'), 'http://localhost');
    expect(link.pathname).toBe('/finance/vault/setup');
    expect(link.searchParams.get('next')).toBe(`/town/clinic?entry=${WEIGHT_ID}`);
  });

  it('retries an unavailable status without treating it as a new vault', async () => {
    seed();
    gate.exists = null;
    const first = await show();
    expect(first.el.getAttribute('data-health-state')).toBe('unavailable');
    expect(visible(first.el)).toContain('Clinic is unavailable right now.');
    expect(visible(first.el)).not.toMatch(/\d/);
    expect(fake.listed).toEqual([]);
    gate.exists = true;
    button(first.el, 'Retry').click();
    first.fixture.detectChanges();
    await first.fixture.whenStable();
    first.fixture.detectChanges();
    expect(first.el.getAttribute('data-health-state')).toBe('locked');
    expect(visible(first.el)).not.toMatch(/\d/);

    session.users.next(null);
    gate.exists = false;
    const second = await show();
    expect(second.el.getAttribute('data-health-state')).toBe('unavailable');
    expect(second.el.textContent).not.toContain('Set up Finance');
  });

  it('shows canonical units, the corrupt notice, and a missing entry without the id', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(vaultCalls).toBe(1);
    expect(el.textContent).toContain('176.4 lb');
    expect(el.querySelector('[data-clinic-lead="weight"]')?.textContent).toContain('176.4 lb');
    expect(el.querySelector('[data-clinic-lead-date="weight"]')?.textContent).toContain(DAY);
    expect(el.querySelector('#health-clinic-date')).not.toBeNull();
    expect(el.querySelector('#health-clinic-weight')).not.toBeNull();
    expect(el.querySelector('label[for="health-clinic-weight"]')?.textContent).toContain('Weight (lb)');
    expect(el.querySelector('#health-clinic-save')).not.toBeNull();
    expect(el.querySelector('[data-clinic-resolved-date]')?.textContent?.trim()).toBeTruthy();
    expect(el.querySelector('[data-clinic-unit="weight"]')?.textContent).toMatch(/pound/i);
    expect(el.querySelector('#health-scene')).not.toBeNull();
    expect(el.textContent).toContain('1 saved entry could not be read. It stays in the vault.');
    expect(el.textContent).not.toContain('64.25');
    expect(el.textContent).not.toContain('Squat');
    expect(fake.decryptCalls).not.toContain(CORRUPT_ID);
    expect(document.activeElement).toBe(el.querySelector(`#health-entry-${WEIGHT_ID}`));
    const savedKg = (fake.rows.find(item => item.client_id === WEIGHT_ID) as { ciphertext_b64: string }).ciphertext_b64;
    const upserts = fake.upserted.length;
    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(el.textContent).toContain('80.0 kg');
    expect(el.textContent).not.toContain('176.4');
    expect(fake.upserted).toHaveSize(upserts);
    expect((fake.rows.find(item => item.client_id === WEIGHT_ID) as { ciphertext_b64: string }).ciphertext_b64).toBe(savedKg);
    expect(JSON.parse(atob(savedKg.slice(3))).kg).toBe(80);

    route.query.next(convertToParamMap({ entry: MISSING_ID }));
    fixture.detectChanges();
    expect(el.textContent).toContain('That entry is not in this room.');
    expect(el.textContent).not.toContain(MISSING_ID);
  });

  it('records a landing weight with the existing date, unit, and last observation', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const weight = el.querySelector<HTMLInputElement>('#health-clinic-weight');
    const date = el.querySelector<HTMLInputElement>('#health-clinic-date');
    const save = el.querySelector<HTMLButtonElement>('#health-clinic-save button');
    if (!weight || !date || !save) throw new Error('missing landing capture');
    expect(el.querySelector('label[for="health-clinic-weight"]')?.textContent).toContain('Weight (lb)');
    expect(el.querySelector('[data-clinic-lead="weight"]')?.textContent).toContain('176.4 lb');
    expect(weight.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(date.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(save.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(el.querySelector('app-clinic-room')).not.toBeNull();

    typeInto(el, '#health-clinic-date', localTodayIso());
    typeInto(el, '#health-clinic-weight', '1');
    fixture.detectChanges();
    save.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-clinic-weight'));
    expect(el.querySelector<HTMLInputElement>('#health-clinic-weight')?.value).toBe('1');
    expect(el.querySelector('#health-clinic-weight')?.getAttribute('aria-invalid')).toBe('true');
    expect(el.textContent).toContain('That value is outside the allowed range.');
    expect(fake.upserted).toEqual([]);

    typeInto(el, '#health-clinic-weight', '200');
    fixture.detectChanges();
    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(el.querySelector('label[for="health-clinic-weight"]')?.textContent).toContain('Weight (kg)');
    expect(el.querySelector<HTMLInputElement>('#health-clinic-weight')?.value).toBe(displayWeight(lbToKg(200), 'kg'));
    button(el, 'Pounds').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-clinic-weight')?.value).toBe('200.0');

    save.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const stored = lbToKg(200);
    expect(fake.encryptCalls).toEqual([jasmine.objectContaining({
      kind: 'weight', kg: stored, measured_on: localTodayIso(), logged_on: localTodayIso(),
    })]);
    const created = fake.upserted.at(-1) as Array<{ expected_revision: number | null }>;
    expect(created[0].expected_revision).toBeNull();
    expect(el.querySelector('[data-clinic-lead="weight"]')?.textContent).toContain(`${displayWeight(stored, 'lb')} lb`);
    expect(el.querySelector<HTMLInputElement>('#health-clinic-weight')?.value).toBe('');
    expect(el.querySelector('#health-weight')).toBeNull();

    typeInto(el, '#health-clinic-weight', '155.5');
    fixture.detectChanges();
    fake.failUpsert = true;
    save.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-clinic-weight')?.value).toBe('155.5');

    fake.failUpsert = false;
    button(el, 'Cancel').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-clinic-weight')?.value).toBe('');

    button(el, 'Add weight').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-weight')).not.toBeNull();
    expect(el.textContent).toContain('Add weight');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-weight')).toBeNull();
    expect(el.querySelector('#health-clinic-weight')).not.toBeNull();
  });

  it('clears a landing weight draft when the vault locks', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    typeInto(el, '#health-clinic-weight', '155.5');
    fixture.detectChanges();
    fake.holdUpsert = true;
    const save = el.querySelector<HTMLButtonElement>('#health-clinic-save button');
    if (!save) throw new Error('missing landing save');
    typeInto(el, '#health-clinic-date', localTodayIso());
    save.click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    const locking = lockFinance(TestBed.inject(Injector));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      fixture.detectChanges();
      if (fake.upsertCancelled > 0 && el.getAttribute('data-health-state') === 'locked') break;
      await Promise.resolve();
    }
    expect(fake.upsertCancelled).toBeGreaterThan(0);
    fake.upsertRelease.shift()?.();
    await locking.catch(() => undefined);
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('locked');
    expect(visible(el)).not.toContain('155.5');
    expect(visible(el)).not.toContain('176.4');
    expect(el.querySelector('#health-clinic-weight')).toBeNull();
    expect(fake.upserted).toEqual([]);
  });

  it('focuses the invalid weight and keeps the same-session draft', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    const today = localTodayIso();
    typeInto(el, '#health-measured-on', today);
    typeInto(el, '#health-weight', '1');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const weight = el.querySelector<HTMLInputElement>('#health-weight');
    expect(weight).withContext('draft field').not.toBeNull();
    expect(document.activeElement).toBe(weight);
    expect(weight?.value).toBe('1');
    expect(weight?.getAttribute('aria-invalid')).toBe('true');
    expect(weight?.getAttribute('aria-describedby')).toBe('health-weight-error');
    expect(el.textContent).toContain('That value is outside the allowed range.');
    expect(fake.upserted).toEqual([]);
    expect(fake.encryptCalls).toEqual([]);

    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-weight')).toBeNull();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('1');
    expect(el.querySelector<HTMLInputElement>('#health-measured-on')?.value).toBe(today);
  });

  it('keeps a recoverable draft when a save fails or conflicts', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const today = localTodayIso();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', today);
    typeInto(el, '#health-weight', '200');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('200');
    expect(fake.upserted).toEqual([]);
    expect(el.textContent).toContain('176.4 lb');

    fake.failUpsert = false;
    fake.conflict = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(HEALTH_CONFLICT_MESSAGE);
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('200');
    expect(el.getAttribute('data-health-state')).toBe('ready');
  });

  it('stores a canonical kilogram weight and clears the draft after success', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', localTodayIso());
    typeInto(el, '#health-weight', '200');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const stored = lbToKg(200);
    expect(fake.encryptCalls).toEqual([jasmine.objectContaining({ kind: 'weight', kg: stored, logged_on: localTodayIso() })]);
    expect(el.textContent).toContain(`${displayWeight(stored, 'lb')} lb`);
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-weight')).toBeNull();
    expect(stored).not.toBe(200);
  });

  it('shows the gym lift from the same store and focuses a blank exercise first', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({ entry: LIFT_ID }));
    const { fixture, el } = await show();
    expect(el.getAttribute('data-health-room')).toBe('gym');
    expect(el.textContent).toContain('220.5 lb');
    expect(el.textContent).toContain('Squat');
    expect(el.textContent).not.toContain('176.4');
    expect(el.textContent).not.toContain('64.25');
    expect(document.activeElement).toBe(el.querySelector(`#health-entry-${LIFT_ID}`));
    button(el, 'Add lift').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', localTodayIso());
    typeInto(el, '#health-weight', '1');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-exercise'));
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('1');
    expect(fake.encryptCalls).toEqual([]);
  });

  it('clears a draft when the room changes and shows that room only', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-weight', '155.5');
    fixture.detectChanges();
    const calls = vaultCalls;
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({ entry: LIFT_ID }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(vaultCalls).toBe(calls);
    expect(fake.upserted).toEqual([]);
    expect(el.textContent).toContain('Squat');
    expect(el.textContent).toContain('220.5 lb');
    expect(el.textContent).not.toContain('176.4');
    expect(visible(el)).not.toContain('155.5');
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-weight')).toBeNull();
  });

  it('drops a draft and the previous measurement when the owner changes', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-weight', '155.5');
    fixture.detectChanges();
    fake.holdList = true;
    fake.rows = [row('health_stats', WEIGHT_ID, { ...WEIGHT, kg: 70 })];
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading' && fake.listRelease.length >= 2);
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toContain('155.5');
    expect(visible(el)).not.toContain('64.25');
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain(`${displayWeight(70, 'lb')} lb`);
    expect(el.textContent).not.toContain('176.4');
    expect(visible(el)).not.toContain('155.5');
  });

  it('clears a draft when the session is cleared and reloads the current vault', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-weight', '155.5');
    fixture.detectChanges();
    session.cleared.next();
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain('176.4 lb');
    expect(visible(el)).not.toContain('155.5');
    expect(el.querySelector('#health-weight')).toBeNull();
  });

  it('ignores a load that loses the eight-second deadline', fakeAsync(() => {
    expect(HEALTH_LOAD_DEADLINE_MS).toBe(8000);
    unlock();
    seed();
    fake.holdList = true;
    const fixture = TestBed.createComponent(HealthRoomComponent);
    fixture.detectChanges();
    for (let attempt = 0; attempt < 30 && fake.listed.length < 2; attempt += 1) flushMicrotasks();
    expect(fake.listed).toEqual(['health_stats', 'health_prs', 'health_workouts']);
    const el = fixture.nativeElement as HTMLElement;
    tick(HEALTH_LOAD_DEADLINE_MS - 1);
    flushMicrotasks();
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('loading');
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toContain('64.25');
    tick(1);
    flushMicrotasks();
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('unavailable');
    expect(fake.listCancelled).toBeGreaterThan(0);
    fake.listRelease.splice(0).forEach(release => release());
    flushMicrotasks();
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('unavailable');
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toContain('64.25');
    expect(visible(el)).not.toContain('Squat');

    fake.holdList = false;
    button(el, 'Retry').click();
    for (let attempt = 0; attempt < 30; attempt += 1) flushMicrotasks();
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain('176.4 lb');
    expect(el.textContent).toContain('1 saved entry could not be read. It stays in the vault.');
    expect(el.textContent).not.toContain('64.25');
    tick();
  }));

  it('ignores a save that loses to a lock', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', localTodayIso());
    typeInto(el, '#health-weight', '155.5');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    const locking = lockFinance(TestBed.inject(Injector));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      fixture.detectChanges();
      if (fake.upsertCancelled > 0 && el.getAttribute('data-health-state') === 'locked') break;
      await Promise.resolve();
    }
    expect(fake.upsertCancelled).toBeGreaterThan(0);
    fake.upsertRelease.shift()?.();
    await locking.catch(() => undefined);
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('locked');
    expect(visible(el)).not.toContain('155.5');
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toContain('64.25');
    expect(visible(el)).not.toContain('Squat');
    expect(fake.upserted).toEqual([]);
  });

  it('drops a late load after the room is gone', async () => {
    unlock();
    seed();
    fake.holdList = true;
    const fixture = TestBed.createComponent(HealthRoomComponent);
    fixture.detectChanges();
    await until(() => fake.listRelease.length >= 2);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.getAttribute('data-health-state')).toBe('loading');
    const before = el.textContent;
    fixture.destroy();
    fake.listRelease.splice(0).forEach(release => release());
    await until(() => fake.listRelease.length === 0);
    expect(el.textContent).toBe(before);
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toContain('64.25');
    const store = TestBed.inject(HealthStoreService);
    expect(store.statsSnapshot).toEqual([]);
    expect(store.prsSnapshot).toEqual([]);
    expect(store.workoutsSnapshot).toEqual([]);
  });

  it('edits each vital in both weight units without rewriting an unchanged record', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const seedRow = () => fake.rows.find(item => item.client_id === WEIGHT_ID);
    const before = seedRow()?.ciphertext_b64;
    const today = localTodayIso();
    button(el, 'Edit').click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Edit weight');
    expect(el.querySelector('#health-logged-on')?.textContent).toContain(DAY);
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('176.4');
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fake.encryptCalls).toEqual([]);
    expect(fake.upserted).toEqual([]);
    expect(seedRow()?.ciphertext_b64).toBe(before);
    expect(seedRow()?.revision).toBe(1);

    button(el, 'Edit').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', today);
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fake.encryptCalls).toEqual([jasmine.objectContaining({
      kind: 'weight', kg: 80, measured_on: today, logged_on: DAY,
    })]);
    const update = fake.upserted.at(-1) as Array<{ expected_revision: number }>;
    expect(update[0].expected_revision).toBe(1);
    expect(seedRow()?.revision).toBe(2);
    expect(JSON.parse(atob(String(seedRow()?.ciphertext_b64).slice(3))).kg).toBe(80);
    button(el, 'Edit').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-logged-on')?.textContent).toContain(DAY);
    expect(el.querySelector<HTMLInputElement>('#health-measured-on')?.value).toBe(today);
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(el.textContent).toContain(`Weight · 80.0 kg · ${today}`);
    expect(seedRow()?.revision).toBe(2);
    button(el, 'Edit').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('80.0');
    typeInto(el, '#health-weight', '70');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fake.encryptCalls.at(-1)).toEqual(jasmine.objectContaining({ kind: 'weight', kg: 70, logged_on: DAY }));
    expect((fake.upserted.at(-1) as Array<{ expected_revision: number }>)[0].expected_revision).toBe(2);
    expect(el.textContent).toContain(`Weight · 70.0 kg · ${today}`);

    button(el, 'Add resting heart rate').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', today);
    typeInto(el, '#health-bpm', '24');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-bpm'));
    expect(el.textContent).toContain('That value is outside the allowed range.');
    typeInto(el, '#health-bpm', '62');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(`Resting heart rate · 62 bpm · ${today}`);

    button(el, 'Add blood pressure').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', today);
    typeInto(el, '#health-systolic', '90');
    typeInto(el, '#health-diastolic', '90');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-systolic'));
    expect(el.textContent).toContain('Systolic must be higher than diastolic.');
    typeInto(el, '#health-systolic', '118');
    typeInto(el, '#health-diastolic', '76');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(`Blood pressure · 118/76 · ${today}`);

    button(el, 'Add sleep').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', today);
    typeInto(el, '#health-sleep', '7.3');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-sleep'));
    expect(el.textContent).toContain('Use a quarter-hour step.');
    typeInto(el, '#health-sleep', '7.25');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(`Sleep · 7.25 h · ${today}`);
    expect(JSON.parse(atob(String(seedRow()?.ciphertext_b64).slice(3))).kg).toBe(70);
  });

  it('keeps the draft and the previous record when an edit conflicts or fails', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const today = localTodayIso();
    button(el, 'Edit').click();
    fixture.detectChanges();
    typeInto(el, '#health-weight', '150');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('150');
    expect(document.activeElement).toBe(el.querySelector('#health-form-error'));
    expect(el.textContent).toContain('176.4 lb');
    expect(fake.rows.find(item => item.client_id === WEIGHT_ID)?.revision).toBe(1);

    fake.failUpsert = false;
    fake.conflict = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(el.textContent).toContain(HEALTH_CONFLICT_MESSAGE);
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('150');
    expect(document.activeElement).toBe(el.querySelector('#health-form-error'));
    expect(el.textContent).toContain('176.4 lb');
    expect(JSON.parse(atob(String(fake.rows.find(item => item.client_id === WEIGHT_ID)?.ciphertext_b64).slice(3))).kg).toBe(80);
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('requires the exact phrase and retries a delete with the current revision', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${WEIGHT_ID} button`);
    if (!remove) throw new Error('missing delete');
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(healthDeletePhrase('weight'));
    expect(fixture.nativeElement.textContent).toContain(`measured on ${DAY}`);
    clickConfirm(fixture, 'delete weight');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('176.4 lb');
    expect(fake.deleted).toEqual([]);

    const kept = [...fixture.nativeElement.querySelectorAll('button')].find(item => item.textContent?.includes('Keep measurement'));
    if (!(kept instanceof HTMLButtonElement)) throw new Error('missing keep');
    kept.click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(fixture.nativeElement.querySelector('#confirm-phrase-field')).toBeNull();
    expect(el.textContent).toContain('176.4 lb');

    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const weight = fake.rows.find(item => item.client_id === WEIGHT_ID);
    if (!weight) throw new Error('missing weight row');
    weight.revision = 9;
    clickConfirm(fixture, healthDeletePhrase('weight'));
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(el.textContent).toContain('176.4 lb');
    expect(fixture.nativeElement.textContent).toContain('Could not delete this entry. It is still saved. Try again.');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#confirm-phrase-field'));

    clickConfirm(fixture, healthDeletePhrase('weight'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).not.toContain('176.4 lb');
    expect(fake.deleted).toHaveSize(1);
    const deleted = fake.deleted[0] as Array<{ client_id: string; expected_revision: number }>;
    expect(deleted[0]).toEqual(jasmine.objectContaining({ client_id: WEIGHT_ID, expected_revision: 9 }));
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(document.activeElement).toBe(el.querySelector('#health-add-weight button'));
  });

  it('keeps a newer draft when a late save succeeds and drops it when the owner changes', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', localTodayIso());
    typeInto(el, '#health-weight', '200');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    typeInto(el, '#health-weight', '210');
    fixture.detectChanges();
    fake.upsertRelease.shift()?.();
    await settle(fixture);
    expect(el.textContent).toContain(`${displayWeight(lbToKg(200), 'lb')} lb`);
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('210');
    expect(fake.encryptCalls).toEqual([jasmine.objectContaining({ kg: lbToKg(200) })]);

    fake.holdUpsert = false;
    fake.holdList = true;
    fake.rows = [row('health_stats', WEIGHT_ID, { ...WEIGHT, kg: 70 })];
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('210');
    expect(visible(el)).not.toContain('176.4');
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.textContent).toContain(`${displayWeight(70, 'lb')} lb`);
    expect(visible(el)).not.toContain('210');
  });

  it('ignores a delete that loses to a lock', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${WEIGHT_ID} button`);
    if (!remove) throw new Error('missing delete');
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fake.holdDelete = true;
    clickConfirm(fixture, healthDeletePhrase('weight'));
    await until(() => fake.deleteRelease.length === 1);
    const locking = lockFinance(TestBed.inject(Injector));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      fixture.detectChanges();
      if (fake.deleteCancelled > 0 && el.getAttribute('data-health-state') === 'locked') break;
      await Promise.resolve();
    }
    expect(fake.deleteCancelled).toBeGreaterThan(0);
    fake.deleteRelease.shift()?.();
    await locking.catch(() => undefined);
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('locked');
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toMatch(/\d/);
    expect(fake.deleted).toEqual([]);
    expect(fake.rows.some(item => item.client_id === WEIGHT_ID)).toBeTrue();
  });

  it('groups below, in, above, and no-range labs and edits a checkup on the same dialog', async () => {
    unlock();
    seed();
    const belowId = 'hlt_SyntheticLabBelowRange';
    const inId = 'hlt_SyntheticLabInRangeABC';
    const aboveId = 'hlt_SyntheticLabAboveRange';
    const noneId = 'hlt_SyntheticLabNoRangeABC';
    const checkupId = 'hlt_SyntheticCheckupEntryAB';
    const lab = (name: string, value: number, refs: { ref_low?: number; ref_high?: number } = {}) => ({
      v: 1, kind: 'lab' as const, measured_on: DAY, logged_on: DAY, lab: { name, value, unit: 'u', ...refs },
    });
    fake.rows.push(
      row('health_stats', belowId, lab('Ω-marker', 9, { ref_low: 10, ref_high: 20 })),
      row('health_stats', inId, lab('Ω-marker', 15, { ref_low: 10, ref_high: 20 })),
      row('health_stats', aboveId, lab('Ω-marker', 21, { ref_low: 10, ref_high: 20 })),
      row('health_stats', noneId, lab('Ω-other', 4)),
      row('health_stats', checkupId, { v: 1, kind: 'checkup', measured_on: DAY, logged_on: DAY, note: 'Synthetic visit note' }),
    );
    const { fixture, el } = await show();
    expect(el.querySelector('#health-group-measurements')).not.toBeNull();
    expect(el.querySelector('#health-group-labs')).not.toBeNull();
    expect(el.querySelector('#health-group-checkups')).not.toBeNull();
    const folders = [...el.querySelectorAll('h3.lab-folder')];
    const marker = folders.find(node => node.textContent === 'Ω-marker');
    const other = folders.find(node => node.textContent === 'Ω-other');
    expect(marker?.textContent).toBe('Ω-marker');
    expect(other?.textContent).toBe('Ω-other');
    expect(marker?.closest('.lab-block')?.querySelectorAll('[data-health-kind="lab"]').length).toBe(3);
    expect(other?.closest('.lab-block')?.querySelectorAll('[data-health-kind="lab"]').length).toBe(1);
    const markerChart = marker?.closest('.lab-block')?.querySelector('[data-health-sparkline="lab"]');
    expect(markerChart?.querySelector('polyline')?.getAttribute('points')).toContain(',');
    expect(markerChart?.textContent).not.toContain('below range');
    expect(markerChart?.textContent).not.toContain('Ω-marker');
    expect(other?.closest('.lab-block')?.querySelector('[data-health-sparkline="lab"] polyline')).toBeNull();
    expect(other?.closest('.lab-block')?.querySelector('[data-health-sparkline="lab"] circle')).not.toBeNull();
    expect(marker?.closest('.lab-block')?.querySelector('[data-clinic-table="below"] [data-field="range"]')?.textContent).toContain('below range');
    expect(marker?.closest('.lab-block')?.querySelector('[data-clinic-table="in"] [data-field="range"]')?.textContent).toContain('in range');
    expect(marker?.closest('.lab-block')?.querySelector('[data-clinic-table="above"] [data-field="range"]')?.textContent).toContain('above range');
    expect(other?.closest('.lab-block')?.querySelector('[data-field="range"]')?.textContent).toContain('no range');
    const markerLine = markerChart?.querySelector('polyline')?.getAttribute('points');
    expect(el.textContent).not.toContain(`Lab · Ω-marker · 9 u · below range · 10 to 20 u · ${DAY}`);
    expect(el.textContent).not.toContain(`Checkup · Synthetic visit note · ${DAY}`);
    expect(el.textContent?.split('Synthetic visit note').length).toBe(2);
    expect(el.querySelector(`#health-edit-${belowId} button`)?.getAttribute('aria-label')).toBe(`Edit Lab · Ω-marker · 9 u · below range · 10 to 20 u · ${DAY}`);
    expect(el.querySelector(`[data-clinic-lab="${belowId}"] [data-field="value"]`)?.textContent?.trim()).toBe('9');
    expect(el.querySelector(`[data-clinic-lab="${belowId}"] #health-edit-${belowId}`)).not.toBeNull();
    expect(el.querySelector(`#health-edit-${belowId}`)).not.toBeNull();
    expect(el.querySelector(`#health-delete-${checkupId}`)).not.toBeNull();
    expect(el.textContent).not.toContain('medical');

    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${noneId} button`);
    if (!edit) throw new Error('missing lab edit');
    edit.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-entry-title')?.textContent).toBe('Edit lab result');
    expect(el.querySelector<HTMLInputElement>('#health-lab-name')?.value).toBe('Ω-other');
    expect(el.querySelector<HTMLInputElement>('#health-lab-value')?.value).toBe('4');
    expect(el.querySelector<HTMLInputElement>('#health-lab-unit')?.value).toBe('u');
    expect(el.querySelector<HTMLInputElement>('#health-lab-ref-low')?.value).toBe('');
    typeInto(el, '#health-lab-ref-low', '20');
    typeInto(el, '#health-lab-ref-high', '10');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#health-lab-ref-high'));
    expect(el.textContent).toContain('The high end of the range must be above the low end.');
    expect(fake.encryptCalls.some(item => JSON.stringify(item).includes('Ω-other'))).toBeFalse();

    typeInto(el, '#health-lab-ref-low', '');
    typeInto(el, '#health-lab-ref-high', '');
    fixture.detectChanges();
    fake.failUpsert = true;
    typeInto(el, '#health-lab-name', 'Ω-held');
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-lab-name')?.value).toBe('Ω-held');
    expect(el.querySelector(`[data-clinic-lab="${noneId}"] [data-field="value"]`)?.textContent?.trim()).toBe('4');
    expect(fake.rows.find(item => item.client_id === noneId)?.revision).toBe(1);

    fake.failUpsert = false;
    fake.conflict = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(HEALTH_CONFLICT_MESSAGE);
    expect(el.querySelector<HTMLInputElement>('#health-lab-name')?.value).toBe('Ω-held');
    expect(el.querySelector(`[data-clinic-lab="${noneId}"] [data-field="value"]`)?.textContent?.trim()).toBe('4');
    expect(el.querySelector(`[data-clinic-lab="${noneId}"] [data-field="unit"]`)?.textContent?.trim()).toBe('u');
    expect(fake.rows.find(item => item.client_id === noneId)?.revision).toBe(1);

    fake.conflict = false;
    typeInto(el, '#health-lab-name', 'Ω-other');
    typeInto(el, '#health-lab-value', '5');
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-lab-name')).toBeNull();
    expect(el.querySelector(`[data-clinic-lab="${noneId}"] [data-field="value"]`)?.textContent?.trim()).toBe('5');
    expect(el.querySelector(`#health-edit-${noneId} button`)?.getAttribute('aria-label')).toBe(`Edit Lab · Ω-other · 5 u · no range · ${DAY}`);
    const markerAfter = [...el.querySelectorAll('h3.lab-folder')].find(node => node.textContent === 'Ω-marker');
    expect(markerAfter?.closest('.lab-block')?.querySelector('polyline')?.getAttribute('points')).toBe(markerLine);
    const savedLab = fake.encryptCalls.at(-1) as { lab?: { name?: string; value?: number; unit?: string; ref_low?: number } };
    expect(savedLab.lab).toEqual({ name: 'Ω-other', value: 5, unit: 'u' });
    const stored = decode(String(fake.rows.find(item => item.client_id === noneId)?.ciphertext_b64)) as { lab?: { name?: string } };
    expect(stored.lab?.name).toBe('Ω-other');
    expect(JSON.stringify(stored)).not.toContain('Ω-held');

    button(el, 'Add checkup').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-entry-title')?.textContent).toBe('Add checkup');
    typeInto(el, '#health-measured-on', DAY);
    typeInto(el, '#health-checkup-note', 'Second synthetic note');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent?.split('Second synthetic note').length).toBe(2);
    expect(el.textContent).not.toContain('Checkup · Second synthetic note');
    expect(fake.encryptCalls.at(-1)).toEqual(jasmine.objectContaining({
      kind: 'checkup', note: 'Second synthetic note', measured_on: DAY, logged_on: localTodayIso(),
    }));

    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${checkupId} button`);
    if (!remove) throw new Error('missing checkup delete');
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('DELETE CHECKUP');
    clickConfirm(fixture, 'DELETE CHECKUP', 'Delete checkup');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Synthetic visit note');
    expect(el.textContent).toContain('Second synthetic note');
    await afterOverlayExit(fixture);
    expect(document.activeElement).toBe(el.querySelector('#health-add-checkup button'));
  });

  it('clears a lab draft on owner change and ignores the losing save', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const store = TestBed.inject(HealthStoreService);
    button(el, 'Add lab result').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', DAY);
    typeInto(el, '#health-lab-name', 'Ω-marker');
    typeInto(el, '#health-lab-value', '9');
    typeInto(el, '#health-lab-unit', 'u');
    typeInto(el, '#health-lab-ref-low', '10');
    typeInto(el, '#health-lab-ref-high', '20');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    typeInto(el, '#health-lab-name', 'Ω-held');
    fixture.detectChanges();
    expect(visible(el)).toContain('Ω-held');

    fake.holdList = true;
    fake.rows = [row('health_stats', WEIGHT_ID, { ...WEIGHT, kg: 70 })];
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('Ω-marker');
    expect(visible(el)).not.toContain('Ω-held');
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(store.statsSnapshot.some(item => JSON.stringify(item.value).includes('Ω-'))).toBeFalse();
    expect(fake.upsertCancelled).toBeGreaterThan(0);
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain(`${displayWeight(70, 'lb')} lb`);
    expect(visible(el)).not.toContain('Ω-marker');
    expect(visible(el)).not.toContain('Ω-held');
    expect(el.querySelector('#health-lab-name')).toBeNull();
  });

  it('pages every Clinic kind, keeps sparkline text, and does not rewrite stored rows', async () => {
    unlock();
    route.query.next(convertToParamMap({}));
    const count = 101;
    const stats: VaultRecordEnvelope[] = [
      row('health_stats', CORRUPT_ID, CORRUPT, { schema_version: 1, ciphertext_b64: 'garbage' }),
    ];
    for (let index = 0; index < count; index += 1) {
      const measured = historyDay(index);
      stats.push(
        row('health_stats', historyId('W', index), { v: 1, kind: 'weight', measured_on: measured, logged_on: measured, kg: 40 + index }),
        row('health_stats', historyId('R', index), { v: 1, kind: 'rhr', measured_on: measured, logged_on: measured, bpm: 30 + index }),
        row('health_stats', historyId('B', index), { v: 1, kind: 'bp', measured_on: measured, logged_on: measured, sys: 80 + index, dia: 50 }),
        row('health_stats', historyId('S', index), { v: 1, kind: 'sleep', measured_on: measured, logged_on: measured, hours: (index % 8) + 1 }),
        row('health_stats', historyId('L', index), {
          v: 1, kind: 'lab', measured_on: measured, logged_on: measured,
          lab: { name: 'Ω-series', value: index + 1, unit: 'u', ref_low: 40, ref_high: 60 },
        }),
        row('health_stats', historyId('C', index), { v: 1, kind: 'checkup', measured_on: measured, logged_on: measured, note: `Note ${index}` }),
      );
    }
    const marked = historyDay(400);
    stats.push(
      row('health_stats', 'hlt_SyntheticLabBelowRange', { v: 1, kind: 'lab', measured_on: marked, logged_on: marked, lab: { name: 'Ω-marker', value: 9, unit: 'u', ref_low: 10, ref_high: 20 } }),
      row('health_stats', 'hlt_SyntheticLabInRangeABC', { v: 1, kind: 'lab', measured_on: marked, logged_on: marked, lab: { name: 'Ω-marker', value: 15, unit: 'u', ref_low: 10, ref_high: 20 } }),
      row('health_stats', 'hlt_SyntheticLabAboveRange', { v: 1, kind: 'lab', measured_on: marked, logged_on: marked, lab: { name: 'Ω-marker', value: 21, unit: 'u', ref_low: 10, ref_high: 20 } }),
      row('health_stats', 'hlt_SyntheticLabNoRangeABC', { v: 1, kind: 'lab', measured_on: marked, logged_on: marked, lab: { name: 'Ω-other', value: 4, unit: 'u' } }),
    );
    fake.rows = stats;
    const { fixture, el } = await show();
    const newest = historyDay(count - 1);
    const weightSpark = el.querySelector('[data-health-sparkline="weight"]');
    const weightLine = weightSpark?.querySelector('polyline')?.getAttribute('points');
    expect(el.textContent).toContain('1 saved entry could not be read. It stays in the vault.');
    expect(el.textContent).not.toContain('64.25');
    expect(el.querySelector('[data-health-latest="weight"]')?.textContent).toBe(`Latest · Weight · ${displayWeight(140, 'lb')} lb · ${newest}`);
    expect(weightSpark?.querySelectorAll('li').length).toBe(12);
    expect(weightSpark?.textContent).toContain(`Weight · ${displayWeight(140, 'lb')} lb · ${newest}`);
    expect(weightSpark?.textContent).toContain(historyDay(89));
    expect(weightSpark?.textContent).not.toContain(historyDay(88));
    expect(el.querySelector('[data-health-series="weight"]')?.getAttribute('data-health-shown')).toBe('100');
    expect(el.querySelector('[data-health-series="weight"]')?.getAttribute('data-health-total')).toBe('101');
    expect(el.querySelector(`#health-entry-${historyId('W', 0)}`)).toBeNull();
    expect(el.querySelector('[data-health-sparkline="bp"]')?.querySelectorAll('polyline').length).toBe(2);
    expect(el.querySelector('[data-health-sparkline="checkup"]')).toBeNull();
    expect(el.querySelector('[data-clinic-checkup]')?.textContent).toContain(`Note ${count - 1}`);
    expect(el.textContent?.split(`Note ${count - 1}`).length).toBe(2);
    const marker = [...el.querySelectorAll('h3.lab-folder')].find(node => node.textContent === 'Ω-marker');
    expect(marker?.closest('.lab-block')?.querySelector('[data-health-sparkline="lab"] polyline')).not.toBeNull();
    expect(marker?.closest('.lab-block')?.querySelector('[data-clinic-table="below"]')).not.toBeNull();
    expect(marker?.closest('.lab-block')?.querySelector('[data-clinic-table="in"]')).not.toBeNull();
    expect(marker?.closest('.lab-block')?.querySelector('[data-clinic-table="above"]')).not.toBeNull();
    expect(el.querySelector('[data-health-series="lab"]')?.getAttribute('data-health-total')).toBe('105');
    expect(el.textContent).not.toContain('medical');

    const listed = fake.listed.length;
    const newestStored = storedRow(historyId('W', count - 1));
    const oldestStored = storedRow(historyId('W', 0));
    const more = el.querySelector<HTMLButtonElement>('#health-more-weight button');
    if (!more) throw new Error('missing show more');
    expect(more.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    more.click();
    fixture.detectChanges();
    expect(fake.listed.length).toBe(listed);
    expect(el.querySelector(`#health-entry-${historyId('W', 0)}`)).not.toBeNull();
    expect(el.querySelector(`#health-entry-${historyId('W', count - 1)}`)).not.toBeNull();
    expect(document.activeElement).toBe(el.querySelector(`#health-entry-${historyId('W', 0)}`));
    expect(el.querySelector('#health-more-weight')).toBeNull();
    expect(storedRow(historyId('W', 0))).toEqual(oldestStored);
    expect(storedRow(historyId('W', count - 1))).toEqual(newestStored);

    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-health-latest="weight"]')?.textContent).toContain('140.0 kg');
    expect(el.querySelector('[data-health-sparkline="weight"] polyline')?.getAttribute('points')).toBe(weightLine);
    expect(storedRow(historyId('W', count - 1))).toEqual(newestStored);
    expect((decode(newestStored.ciphertext) as { kg?: number }).kg).toBe(140);
    button(el, 'Pounds').click();
    fixture.detectChanges();
    const pounds = el.querySelector('[data-health-sparkline="weight"]')?.textContent;
    document.documentElement.setAttribute('data-theme', 'dark');
    fixture.detectChanges();
    expect(el.querySelector('[data-health-sparkline="weight"]')?.textContent).toBe(pounds);
    expect(storedRow(historyId('W', count - 1))).toEqual(newestStored);
    document.documentElement.removeAttribute('data-theme');

    const oldestLab = storedRow(historyId('L', 0));
    for (const [kind, mark] of [['rhr', 'R'], ['bp', 'B'], ['sleep', 'S'], ['lab', 'L'], ['checkup', 'C']] as const) {
      const control = el.querySelector<HTMLButtonElement>(`#health-more-${kind} button`);
      if (!control) throw new Error(`missing show more ${kind}`);
      control.click();
      fixture.detectChanges();
      expect(el.querySelector(`#health-entry-${historyId(mark, 0)}`)).not.toBeNull();
      expect(el.querySelector(`#health-entry-${historyId(mark, count - 1)}`)).not.toBeNull();
    }
    expect(storedRow(historyId('L', 0))).toEqual(oldestLab);
    expect(oldestLab.revision).toBe(1);
  });

  it('keeps expanded history and a draft when saving fails, then drops both if a late response loses', async () => {
    unlock();
    route.query.next(convertToParamMap({}));
    const stats = [row('health_stats', CORRUPT_ID, CORRUPT, { schema_version: 1, ciphertext_b64: 'garbage' })];
    for (let index = 0; index < 101; index += 1) {
      const measured = historyDay(index);
      stats.push(row('health_stats', historyId('W', index), {
        v: 1, kind: 'weight', measured_on: measured, logged_on: measured, kg: 40 + index,
      }));
    }
    fake.rows = stats;
    const { fixture, el } = await show();
    const store = TestBed.inject(HealthStoreService);
    button(el, 'Show more weight').click();
    fixture.detectChanges();
    expect(el.textContent).toContain(historyDay(0));
    button(el, 'Add weight').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', DAY);
    typeInto(el, '#health-weight', '155.5');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('155.5');
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.textContent).toContain(historyDay(0));
    expect(el.textContent).toContain(displayWeight(140, 'lb'));
    expect(storedRow(historyId('W', 100)).revision).toBe(1);

    fake.failUpsert = false;
    fake.holdUpsert = true;
    typeInto(el, '#health-weight', '160');
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    fake.holdList = true;
    fake.rows = [row('health_stats', WEIGHT_ID, { ...WEIGHT, kg: 70 })];
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('155.5');
    expect(visible(el)).not.toContain('160');
    expect(visible(el)).not.toContain(historyDay(0));
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(store.statsSnapshot.some(item => item.value.kind === 'weight' && item.value.kg === 160)).toBeFalse();
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain(`${displayWeight(70, 'lb')} lb`);
    expect(visible(el)).not.toContain(historyDay(0));
    expect(visible(el)).not.toContain('160');
    expect(el.querySelector('#health-weight')).toBeNull();
    expect(el.querySelector('#health-more-weight')).toBeNull();
  });

  it('saves an exercise, routine, and session without rewriting a personal record', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const pr = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!pr) throw new Error('missing personal record');
    const prCipher = pr.ciphertext_b64;
    const today = localTodayIso();
    const storedKg = lbToKg(100);

    button(el, 'Add exercise').click();
    fixture.detectChanges();
    expect((el.querySelector('#health-add-exercise button') as HTMLElement).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    typeInto(el, '#health-workout-name', 'Synthetic press');
    fixture.detectChanges();
    expect((el.querySelector('#health-workout-name') as HTMLElement).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Exercise · Synthetic press · Load and reps');
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-workout-name')).toBeNull();

    button(el, 'Add routine').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-routine-name', 'Synthetic plan');
    typeInto(el, '#health-workout-name', 'Synthetic plan');
    typeInto(el, '#health-workout-load', '40');
    typeInto(el, '#health-workout-reps', '8');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.textContent).toContain('Routine · Synthetic plan · 1 exercise');

    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-name', 'Synthetic press');
    typeInto(el, '#health-workout-load', '100');
    typeInto(el, '#health-workout-reps', '5');
    fixture.detectChanges();
    button(el, 'Finish session').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.textContent).toContain(`Session · Synthetic press · ${today} · ${displayWeight(storedKg, 'lb')} lb · 5 reps`);
    const workoutCipher = fake.rows.filter(item => item.collection === 'health_workouts').map(item => item.ciphertext_b64);
    expect(workoutCipher).toHaveSize(3);
    expect(pr.ciphertext_b64).toBe(prCipher);
    expect(pr.revision).toBe(1);

    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(el.textContent).toContain(`Session · Synthetic press · ${today} · ${displayWeight(storedKg, 'kg')} kg · 5 reps`);
    expect(fake.rows.filter(item => item.collection === 'health_workouts').map(item => item.ciphertext_b64)).toEqual(workoutCipher);
    expect(pr.ciphertext_b64).toBe(prCipher);
    const sessionValue = fake.encryptCalls.find(item => (item as { kind?: string }).kind === 'session') as { exercises?: Array<{ sets?: Array<{ kg?: number }> }> };
    expect(sessionValue.exercises?.[0].sets?.[0].kg).toBe(storedKg);
    const calls = vaultCalls;

    route.routeData.next({ healthRoom: 'clinic' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(visible(el)).not.toContain('Synthetic press');
    expect(el.textContent).toContain('80.0 kg');
    route.routeData.next({ healthRoom: 'gym' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Synthetic press');
    expect(vaultCalls).toBe(calls);
    expect(fake.rows.filter(item => item.collection === 'health_prs')).toEqual([pr]);
  });

  it('keeps an invalid or failed workout draft and writes nothing', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const pr = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!pr) throw new Error('missing personal record');
    const prCipher = pr.ciphertext_b64;
    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-name', 'WORKOUT_DRAFT_MARKER');
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-workout-name')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('#health-add-session button'));
    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('WORKOUT_DRAFT_MARKER');
    typeInto(el, '#health-workout-name', '');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-workout-name'));
    expect(el.querySelector('#health-workout-name')?.getAttribute('aria-invalid')).toBe('true');
    expect(fake.encryptCalls).toEqual([]);
    expect(fake.upserted).toEqual([]);

    typeInto(el, '#health-workout-name', 'Synthetic press');
    typeInto(el, '#health-workout-load', '40');
    typeInto(el, '#health-workout-reps', '5');
    typeInto(el, '#health-workout-note', 'x'.repeat(40_000));
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('This workout is too large to save. Shorten it and try again.');
    expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toHaveSize(40_000);
    expect(fake.encryptCalls).toEqual([]);
    expect(fake.rows.filter(item => item.collection === 'health_workouts')).toEqual([]);
    expect(pr.ciphertext_b64).toBe(prCipher);

    typeInto(el, '#health-workout-note', '');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this workout. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
    expect(fake.upserted).toEqual([]);
    expect(pr.ciphertext_b64).toBe(prCipher);
  });

  it('clears a workout draft on invalidation and ignores a late save', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const pr = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!pr) throw new Error('missing personal record');
    const prCipher = pr.ciphertext_b64;
    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-name', 'WORKOUT_DRAFT_MARKER');
    typeInto(el, '#health-workout-load', '40');
    typeInto(el, '#health-workout-reps', '5');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    fake.holdList = true;
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('WORKOUT_DRAFT_MARKER');
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fake.rows.filter(item => item.collection === 'health_workouts')).toEqual([]);
    expect(pr.ciphertext_b64).toBe(prCipher);
    fake.rows = [row('health_prs', LIFT_ID, { ...LIFT, kg: 40 })];
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(visible(el)).not.toContain('WORKOUT_DRAFT_MARKER');
    expect(el.querySelector('#health-workout-name')).toBeNull();
    showGym(fixture, el, 'Records and trophies');
    expect(el.textContent).toContain(`${displayWeight(40, 'lb')} lb`);
  });

  it('keeps Start workout focused if the user moves there during a view change', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    showGym(fixture, el, 'Records and trophies');
    const tab = button(el, 'Workouts');
    tab.focus();
    tab.click();
    const start = el.querySelector<HTMLButtonElement>('#health-add-session button')!;
    start.focus();
    fixture.detectChanges();
    await settle(fixture);
    expect(tab.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(start);
  });

  it('resumes only the entered sets and a losing save keeps the draft', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const today = localTodayIso();
    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    expect(button(el, 'Add set').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    typeInto(el, '#health-workout-name', 'Synthetic press');
    typeInto(el, '#health-workout-load', '100');
    typeInto(el, '#health-workout-reps', '5');
    fixture.detectChanges();
    button(el, 'Add set').click();
    fixture.detectChanges();
    const setId = el.querySelector('[data-entered-set]')?.getAttribute('data-entered-set') ?? '';
    expect(setId).toMatch(/^wst_/);
    expect(el.querySelectorAll('[data-entered-set]')).toHaveSize(1);
    expect(el.querySelector<HTMLInputElement>('#health-workout-load')?.value).toBe('');
    expect(el.querySelector<HTMLInputElement>('#health-workout-reps')?.value).toBe('');
    expect(el.querySelector('#health-workout-state')).toBeNull();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const row = el.querySelector('[data-workout-state="draft"]');
    expect(row?.getAttribute('data-set-count')).toBe('1');
    expect(el.textContent).toContain(`Draft session · Synthetic press · ${today}`);
    const stored = fake.rows.find(item => item.collection === 'health_workouts');
    if (!stored) throw new Error('missing session');
    const decoded = decode(stored.ciphertext_b64) as {
      state: string;
      logged_on: string;
      measured_on: string;
      exercises: Array<{ sets: Array<{ id: string; reps?: number; completed: boolean }> }>;
    };
    expect(decoded.state).toBe('draft');
    expect(decoded.logged_on).toBe(today);
    expect(decoded.measured_on).toBe(today);
    expect(decoded.exercises[0].sets.map(set => set.id)).toEqual([setId]);
    expect(decoded.exercises[0].sets[0].reps).toBe(5);
    expect(decoded.exercises[0].sets[0].completed).toBeFalse();
    const cipher = stored.ciphertext_b64;
    const revision = stored.revision;

    const resume = el.querySelector<HTMLButtonElement>(`#health-resume-${stored.client_id} button`)!;
    expect(resume.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    resume.focus();
    resume.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Resume session');
    expect(el.querySelector('[data-entered-set]')?.getAttribute('data-entered-set')).toBe(setId);
    expect(el.querySelectorAll('[data-entered-set]')).toHaveSize(1);
    expect(el.querySelector<HTMLInputElement>('#health-workout-measured-on')?.value).toBe(today);
    expect(el.querySelector('.logged-on time')?.getAttribute('datetime')).toBe(today);
    expect(el.querySelector<HTMLInputElement>('#health-workout-load')?.value).toBe('');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await fixture.whenStable();
    await afterOverlayExit(fixture);
    expect(document.activeElement).toBe(el.querySelector(`#health-resume-${stored.client_id} button`));

    resume.click();
    fixture.detectChanges();
    fake.failUpsert = true;
    typeInto(el, '#health-workout-note', 'Synthetic kept');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this workout. Try again.');
    expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic kept');
    expect(stored.ciphertext_b64).toBe(cipher);
    expect(stored.revision).toBe(revision);
    fake.failUpsert = false;

    const winner = decode(cipher) as typeof decoded & { note?: string };
    winner.exercises[0].sets[0].reps = 6;
    winner.note = 'Synthetic winner';
    stored.ciphertext_b64 = encode(winner);
    stored.revision = revision + 1;
    typeInto(el, '#health-workout-note', 'Synthetic loser');
    typeInto(el, '#health-workout-load', '60');
    typeInto(el, '#health-workout-reps', '4');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(HEALTH_CONFLICT_MESSAGE);
    expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic loser');
    expect(el.querySelector<HTMLInputElement>('#health-workout-reps')?.value).toBe('4');
    expect(el.querySelectorAll('[data-entered-set]')).toHaveSize(1);
    const after = decode(stored.ciphertext_b64) as typeof winner;
    expect(after.note).toBe('Synthetic winner');
    expect(after.exercises[0].sets).toHaveSize(1);
    expect(after.exercises[0].sets[0].reps).toBe(6);
    expect(after.logged_on).toBe(today);
    expect(stored.revision).toBe(revision + 1);
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(decode(stored.ciphertext_b64)).toEqual(after);
    expect(el.querySelector<HTMLInputElement>('#health-workout-reps')?.value).toBe('4');
    expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic loser');
  });

  it('clears a resumed session draft when the owner changes during save', async () => {
    unlock();
    seed();
    const sessionId = 'hlt_sessiondraft00000000aa';
    const sessionRecord = {
      v: 1,
      kind: 'session',
      measured_on: DAY,
      logged_on: DAY,
      state: 'draft',
      exercises: [{
        id: 'wex_resume0001',
        exercise_id: 'static:synthetic-press',
        exercise_type: 'load-reps',
        name: 'Synthetic press',
        sets: [{ id: 'wst_resume0001', set_type: 'work', completed: false, kg: 40, reps: 5 }],
      }],
    };
    fake.rows.push(row('health_workouts', sessionId, sessionRecord));
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const stored = fake.rows.find(item => item.client_id === sessionId);
    if (!stored) throw new Error('missing session');
    const cipher = stored.ciphertext_b64;
    button(el, 'Resume').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-entered-set]')?.getAttribute('data-entered-set')).toBe('wst_resume0001');
    typeInto(el, '#health-workout-note', 'Synthetic late');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    fake.holdList = true;
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('Synthetic late');
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(stored.ciphertext_b64).toBe(cipher);
    expect(visible(el)).not.toContain('Synthetic press');
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.querySelector('#health-workout-note')).toBeNull();
    expect(visible(el)).not.toContain('Synthetic late');
  });

  it('logs a lift, a bodyweight set, and a run, then edits and deletes that session', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const pr = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!pr) throw new Error('missing personal record');
    const prCipher = pr.ciphertext_b64;
    const today = localTodayIso();
    const liftKg = lbToKg(100);
    const workKg = lbToKg(80);
    const metres = Number(milesToMetres(1).toFixed(2));

    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-measured-on')?.value).toBe(today);
    typeInto(el, '#health-workout-name', 'Synthetic press');
    choose(el, '#health-workout-set-type', 'warmup');
    typeInto(el, '#health-workout-load', '100');
    typeInto(el, '#health-workout-reps', '5');
    fixture.detectChanges();
    expect(el.querySelector('[data-open-preview]')?.textContent).toContain(`Stored as ${liftKg.toFixed(2)} kg · 5 reps`);
    expect(button(el, 'Add set').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    button(el, 'Add set').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-load', '80');
    typeInto(el, '#health-workout-reps', '3');
    fixture.detectChanges();
    button(el, 'Add set').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-load', '60');
    typeInto(el, '#health-workout-reps', '1');
    fixture.detectChanges();
    button(el, 'Add set').click();
    fixture.detectChanges();
    let rows = enteredRows(el);
    expect(rows).toHaveSize(3);
    expect(rows[2].textContent).toContain('1 reps');
    expect(rows[0].textContent).not.toContain('Earlier');
    rowAction(rows[2], 'Edit').click();
    fixture.detectChanges();
    rows = enteredRows(el);
    expect(rowAction(rows[2], 'Later').disabled).toBeTrue();
    expect(rowAction(rows[2], 'Earlier').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    rowAction(rows[2], 'Earlier').click();
    fixture.detectChanges();
    rows = enteredRows(el);
    expect(rows.map(row => row.textContent)).toEqual([
      jasmine.stringContaining('5 reps'),
      jasmine.stringContaining('1 reps'),
      jasmine.stringContaining('3 reps'),
    ]);
    expect(rowAction(rows[1], 'Remove').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    rowAction(rows[1], 'Remove').click();
    fixture.detectChanges();
    rows = enteredRows(el);
    expect(rows).toHaveSize(2);
    expect(rows.map(row => row.getAttribute('data-set-role'))).toEqual(['warmup', 'work']);
    expect(el.textContent).not.toContain('1 reps');
    expect(rows[0].textContent).toContain(`Stored as ${liftKg.toFixed(2)} kg · 5 reps`);
    expect(rows[1].textContent).toContain(`Stored as ${workKg.toFixed(2)} kg · 3 reps`);
    rowAction(rows[1], 'Edit').click();
    fixture.detectChanges();
    rows = enteredRows(el);
    const role = rows[1].querySelector('select');
    if (!(role instanceof HTMLSelectElement)) throw new Error('missing role');
    role.value = 'drop';
    role.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(enteredRows(el)[1].getAttribute('data-set-role')).toBe('drop');
    expect(enteredRows(el)[1].textContent).toContain(`Stored as ${workKg.toFixed(2)} kg`);
    role.value = 'work';
    role.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    controlButton(el, '#health-workout-add-exercise button').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('');
    typeInto(el, '#health-workout-name', 'Synthetic pull');
    choose(el, '#health-workout-type', 'bodyweight-reps');
    fixture.detectChanges();
    typeInto(el, '#health-workout-reps', '8');
    fixture.detectChanges();
    expect(el.querySelector('[data-open-preview]')?.textContent).toContain('Stored as 8 reps');
    expect(el.querySelector('[data-open-preview]')?.textContent).not.toContain('kg');
    button(el, 'Add set').click();
    fixture.detectChanges();
    const pull = el.querySelector('[data-exercise-type="bodyweight-reps"]');
    expect(pull?.textContent).toContain('Stored as 8 reps');
    expect(pull?.textContent).not.toContain('kg');

    controlButton(el, '#health-workout-add-exercise button').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-name', 'Synthetic run');
    choose(el, '#health-workout-type', 'time-distance');
    fixture.detectChanges();
    choose(el, '#health-workout-set-type', 'drop');
    typeInto(el, '#health-workout-seconds', '1200');
    typeInto(el, '#health-workout-distance', '1');
    fixture.detectChanges();
    expect(el.querySelector('[data-open-preview]')?.textContent).toContain(`Stored as 1200 s · ${metres.toFixed(2)} m`);
    button(el, 'Add set').click();
    fixture.detectChanges();
    expect(enteredRows(el)).toHaveSize(4);
    const lines = [...el.querySelectorAll('[data-floor-line]')];
    expect(lines).toHaveSize(3);
    const pressId = lines[0].getAttribute('data-floor-line') ?? '';
    button(el, 'Switch to exercise 1').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-active-line]')?.getAttribute('data-floor-line')).toBe(pressId);
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
    expect(enteredRows(el)).toHaveSize(4);
    typeInto(el, '#health-workout-note', 'Synthetic floor');
    fixture.detectChanges();

    fake.failUpsert = true;
    button(el, 'Finish session').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this workout. Try again.');
    expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic floor');
    expect(enteredRows(el)).toHaveSize(4);
    expect(fake.rows.filter(item => item.collection === 'health_workouts')).toEqual([]);
    expect(pr.ciphertext_b64).toBe(prCipher);
    fake.failUpsert = false;
    expect(button(el, 'Save').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-workout-name')).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('#health-add-session button'));
    const sessionRow = el.querySelector('[data-workout-kind="session"]');
    expect(sessionRow?.getAttribute('data-set-count')).toBe('4');
    expect(sessionRow?.getAttribute('data-workout-state')).toBe('completed');
    expect(el.textContent).toContain(`Session · 3 exercises · ${today} · 4 sets`);
    const stored = fake.rows.find(item => item.collection === 'health_workouts');
    if (!stored) throw new Error('missing session');
    const decoded = decode(stored.ciphertext_b64) as {
      logged_on: string;
      measured_on: string;
      note?: string;
      exercises: Array<{ exercise_type: string; sets: Array<{ set_type: string; kg?: number; reps?: number; seconds?: number; metres?: number; completed: boolean }> }>;
    };
    expect(decoded.logged_on).toBe(today);
    expect(decoded.measured_on).toBe(today);
    expect(decoded.note).toBe('Synthetic floor');
    expect(decoded.exercises.map(line => line.exercise_type)).toEqual(['load-reps', 'bodyweight-reps', 'time-distance']);
    expect(decoded.exercises[0].sets.map(set => set.set_type)).toEqual(['warmup', 'work']);
    expect(decoded.exercises[0].sets.map(set => set.kg)).toEqual([liftKg, workKg]);
    expect(decoded.exercises[0].sets.map(set => set.reps)).toEqual([5, 3]);
    expect(decoded.exercises[1].sets[0].reps).toBe(8);
    expect(decoded.exercises[1].sets[0].kg).toBeUndefined();
    expect(decoded.exercises[2].sets[0].seconds).toBe(1200);
    expect(decoded.exercises[2].sets[0].metres).toBe(metres);
    expect(decoded.exercises[2].sets[0].set_type).toBe('drop');
    expect(decoded.exercises.every(line => line.sets.every(set => set.completed))).toBeTrue();
    expect(JSON.stringify(decoded)).not.toContain('"reps":1');
    expect(pr.ciphertext_b64).toBe(prCipher);
    const cipher = stored.ciphertext_b64;
    const revision = stored.revision;

    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${stored.client_id} button`);
    if (!edit) throw new Error('missing edit');
    expect(edit.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    edit.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Edit session');
    expect(el.querySelector('.logged-on time')?.getAttribute('datetime')).toBe(today);
    expect(enteredRows(el)).toHaveSize(4);
    expect(el.textContent).toContain(`Stored as ${liftKg.toFixed(2)} kg · 5 reps`);
    expect(el.textContent).toContain(`Stored as 1200 s · ${metres.toFixed(2)} m`);
    expect(el.textContent).not.toContain('1 reps');
    typeInto(el, '#health-workout-note', 'Synthetic floor edited');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this workout. Try again.');
    expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic floor edited');
    expect(stored.ciphertext_b64).toBe(cipher);
    expect(stored.revision).toBe(revision);
    fake.failUpsert = false;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const editedRow = fake.rows.find(item => item.client_id === stored.client_id);
    if (!editedRow) throw new Error('missing edited session');
    const edited = decode(editedRow.ciphertext_b64) as typeof decoded;
    expect(edited.note).toBe('Synthetic floor edited');
    expect(edited.logged_on).toBe(today);
    expect(edited.exercises).toEqual(decoded.exercises);
    expect(editedRow.revision).toBe(revision + 1);
    expect(document.activeElement).toBe(el.querySelector(`#health-edit-${stored.client_id} button`));
    expect(pr.ciphertext_b64).toBe(prCipher);

    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${stored.client_id} button`);
    if (!remove) throw new Error('missing delete');
    expect(remove.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('DELETE SESSION');
    expect(fixture.nativeElement.textContent).toContain(`measured on ${today}`);
    clickConfirm(fixture, 'DELETE', 'Delete session');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain(`Session · 3 exercises · ${today} · 4 sets`);
    expect(fake.deleted).toEqual([]);
    fake.failDelete = true;
    clickConfirm(fixture, 'DELETE SESSION', 'Delete session');
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(fixture.nativeElement.textContent).toContain('Could not delete this session. It is still saved. Try again.');
    expect(stored.ciphertext_b64).not.toBe('');
    expect(fake.rows.some(item => item.client_id === stored.client_id)).toBeTrue();
    expect(pr.ciphertext_b64).toBe(prCipher);
    fake.failDelete = false;
    clickConfirm(fixture, 'DELETE SESSION', 'Delete session');
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.textContent).not.toContain('Synthetic floor');
    expect(el.textContent).not.toContain('Synthetic press');
    expect(fake.rows.some(item => item.client_id === stored.client_id)).toBeFalse();
    expect(pr.ciphertext_b64).toBe(prCipher);
    expect(document.activeElement).toBe(el.querySelector('#health-add-session button'));
    showGym(fixture, el, 'Records and trophies');
    expect(el.textContent).toContain('Squat');
  });

  it('keeps a session when a delete loses to an owner change', async () => {
    unlock();
    seed();
    const sessionId = 'hlt_sessionfloorlate000001';
    const sessionRecord = {
      v: 1,
      kind: 'session',
      measured_on: DAY,
      logged_on: DAY,
      state: 'completed',
      note: 'Synthetic floor late',
      exercises: [{
        id: 'wex_latefloor01',
        exercise_id: 'static:synthetic-press',
        exercise_type: 'load-reps',
        name: 'Synthetic press',
        sets: [{ id: 'wst_latefloor01', set_type: 'work', completed: true, kg: 40, reps: 5 }],
      }],
    };
    fake.rows.push(row('health_workouts', sessionId, sessionRecord));
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const stored = fake.rows.find(item => item.client_id === sessionId);
    if (!stored) throw new Error('missing session');
    const cipher = stored.ciphertext_b64;
    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${sessionId} button`);
    if (!remove) throw new Error('missing delete');
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    fake.holdDelete = true;
    clickConfirm(fixture, 'DELETE SESSION', 'Delete session');
    await until(() => fake.deleteRelease.length === 1);
    fake.holdList = true;
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('Synthetic floor late');
    expect(visible(el)).not.toContain('Synthetic press');
    fake.deleteRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fake.deleteCancelled).toBeGreaterThan(0);
    expect(stored.ciphertext_b64).toBe(cipher);
    expect(fake.rows.some(item => item.client_id === sessionId)).toBeTrue();
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain('Synthetic press');
    expect(stored.ciphertext_b64).toBe(cipher);
    expect(fake.deleted).toEqual([]);
  });

  it('starts from a routine or a previous session and leaves that session unchanged', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const pr = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!pr) throw new Error('missing personal record');
    const prCipher = pr.ciphertext_b64;
    const today = localTodayIso();
    const storedKg = lbToKg(40);
    const shown = `${displayWeight(storedKg, 'lb')} lb`;

    button(el, 'Add exercise').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-name', 'Synthetic press');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const exercise = workoutRow(el, 'exercise');
    const exerciseId = clientId(exercise);
    expect(exercise.getAttribute('data-workout-archived')).toBe('false');
    expect(rowAction(exercise, 'Edit').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(rowAction(exercise, 'Archive').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);

    button(el, 'Add routine').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Add routine');
    typeInto(el, '#health-workout-routine-name', 'Synthetic plan');
    choose(el, '#health-workout-definition', exerciseId);
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
    expect(el.querySelector<HTMLSelectElement>('#health-workout-type')?.value).toBe('load-reps');
    typeInto(el, '#health-workout-load', '40');
    typeInto(el, '#health-workout-reps', '8');
    fixture.detectChanges();
    expect(el.querySelector('[data-open-preview]')?.textContent).toContain(`Stored as ${storedKg.toFixed(2)} kg · 8 reps`);
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const routine = workoutRow(el, 'routine');
    expect(routine.textContent).toContain('Routine · Synthetic plan · 1 exercise');
    const start = rowAction(routine, 'Start');
    expect(start.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    start.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Start session');
    expect(el.querySelector<HTMLInputElement>('#health-workout-measured-on')?.value).toBe(today);
    expect(el.querySelector('#health-workout-state')).toBeNull();
    expect(el.querySelector('form')?.getAttribute('data-session-state')).toBe('draft');
    const routineRecord = decode(storedRow(clientId(routine)).ciphertext) as { exercises: Array<{ sets: Array<{ id: string }> }> };
    const planned = enteredRows(el);
    expect(planned).toHaveSize(1);
    expect(planned[0].textContent).toContain(shown);
    expect(planned[0].textContent).toContain('8 reps');
    expect(planned[0].textContent).toContain(`Stored as ${storedKg.toFixed(2)} kg · 8 reps`);
    const plannedId = planned[0].getAttribute('data-entered-set');
    if (!plannedId) throw new Error('missing planned set');
    expect(plannedId).not.toBe(routineRecord.exercises[0].sets[0].id);
    expect(button(el, 'Finish session').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    button(el, 'Finish session').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const completed = el.querySelector('[data-workout-state="completed"]');
    if (!(completed instanceof HTMLElement)) throw new Error('missing completed session');
    const sessionId = clientId(completed);
    expect(document.activeElement).toBe(el.querySelector(`#health-edit-${sessionId} button`));
    const session = storedRow(sessionId);
    const decoded = decode(session.ciphertext) as WorkoutSession;
    expect(decoded.state).toBe('completed');
    expect(decoded.exercises[0].name).toBe('Synthetic press');
    expect(decoded.exercises[0].exercise_type).toBe('load-reps');
    expect(decoded.exercises[0].exercise_id).toBe(exerciseId);
    expect(decoded.exercises[0].sets[0].kg).toBe(storedKg);
    expect(decoded.exercises[0].sets[0].reps).toBe(8);
    expect(decoded.exercises[0].sets[0].id).toBe(plannedId);
    const reading = bestHistory(decoded);
    expect(reading[0].best).toBe(e1RM(storedKg, 8));
    expect(reading[0].units).toEqual(['kg', 'reps']);
    expect(pr.ciphertext_b64).toBe(prCipher);

    rowAction(workoutRow(el, 'routine'), 'Edit').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Edit routine');
    expect(el.querySelector('#health-workout-routine-name')?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    typeInto(el, '#health-workout-routine-name', 'Synthetic plan edited');
    rowAction(enteredRows(el)[0], 'Edit').click();
    fixture.detectChanges();
    rowAction(enteredRows(el)[0], 'Remove').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-load', '20');
    typeInto(el, '#health-workout-reps', '4');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Could not save this workout. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-workout-routine-name')?.value).toBe('Synthetic plan edited');
    expect(el.querySelector<HTMLInputElement>('#health-workout-load')?.value).toBe('20');
    expect(storedRow(sessionId).ciphertext).toBe(session.ciphertext);
    fake.failUpsert = false;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(workoutRow(el, 'routine').textContent).toContain('Routine · Synthetic plan edited · 1 exercise');
    expect(storedRow(sessionId)).toEqual(session);
    expect(bestHistory(decode(storedRow(sessionId).ciphertext) as WorkoutSession)).toEqual(reading);

    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${sessionId} button`);
    if (!edit) throw new Error('missing session edit');
    edit.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Edit session');
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
    expect(el.querySelector<HTMLSelectElement>('#health-workout-type')?.value).toBe('load-reps');
    expect(el.querySelector('[data-canonical-preview]')?.textContent).toContain(`Stored as ${storedKg.toFixed(2)} kg · 8 reps`);
    expect(definitionChoice(el)).toEqual({ value: exerciseId, label: 'Synthetic press' });
    expect(el.querySelector('app-health-workout-dialog')?.textContent).not.toContain('Synthetic plan edited');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${sessionId} button`);
    if (!remove) throw new Error('missing delete');
    remove.focus();
    await afterOverlayExit(fixture);
    expect(document.activeElement).toBe(remove);

    const again = el.querySelector<HTMLButtonElement>(`#health-again-${sessionId} button`);
    if (!again) throw new Error('missing start again');
    expect(again.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    again.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Start session');
    expect(el.querySelector('#health-workout-state')).toBeNull();
    expect(el.querySelector('form')?.getAttribute('data-session-state')).toBe('draft');
    const copyId = enteredRows(el)[0]?.getAttribute('data-entered-set');
    expect(copyId).toBeTruthy();
    expect(copyId).not.toBe(decoded.exercises[0].sets[0].id);
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const sessions = [...el.querySelectorAll('[data-workout-kind="session"]')];
    expect(sessions).toHaveSize(2);
    const draft = el.querySelector('[data-workout-state="draft"]');
    if (!(draft instanceof HTMLElement)) throw new Error('missing draft session');
    const draftId = clientId(draft);
    expect(draftId).not.toBe(sessionId);
    expect(document.activeElement).toBe(el.querySelector(`#health-resume-${draftId} button`));
    expect(storedRow(sessionId)).toEqual(session);
    const copied = decode(storedRow(draftId).ciphertext) as WorkoutSession;
    expect(copied.state).toBe('draft');
    expect(copied.exercises[0].sets[0].completed).toBeFalse();
    expect(copied.exercises[0].sets[0].id).not.toBe(decoded.exercises[0].sets[0].id);
    expect(bestHistory(copied)[0].best).toBeNull();
    expect(bestHistory(decode(storedRow(sessionId).ciphertext) as WorkoutSession)).toEqual(reading);

    rowAction(workoutRow(el, 'exercise'), 'Edit').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Edit exercise');
    typeInto(el, '#health-workout-name', 'Synthetic push');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(workoutRow(el, 'exercise').textContent).toContain('Exercise · Synthetic push · Load and reps');
    expect(storedRow(sessionId)).toEqual(session);
    el.querySelector<HTMLButtonElement>(`#health-edit-${sessionId} button`)?.click();
    fixture.detectChanges();
    const dialogName = el.querySelector<HTMLInputElement>('#health-workout-name');
    expect(dialogName?.value).toBe('Synthetic press');
    expect(definitionChoice(el)).toEqual({ value: exerciseId, label: 'Synthetic press' });
    expect(el.querySelector<HTMLSelectElement>('#health-workout-type')?.value).toBe('load-reps');
    expect(el.querySelector('[data-canonical-preview]')?.textContent).toContain(`${storedKg.toFixed(2)} kg`);
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    rowAction(workoutRow(el, 'exercise'), 'Archive').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ARCHIVE EXERCISE');
    clickConfirm(fixture, 'ARCHIVE', 'Archive exercise');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#confirm-phrase-field')).not.toBeNull();
    expect(storedRow(sessionId)).toEqual(session);
    fake.failUpsert = true;
    clickConfirm(fixture, 'ARCHIVE EXERCISE', 'Archive exercise');
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(fixture.nativeElement.textContent).toContain('Could not archive this exercise. It is still saved. Try again.');
    expect(workoutRow(el, 'exercise').getAttribute('data-workout-archived')).toBe('false');
    expect(storedRow(sessionId)).toEqual(session);
    fake.failUpsert = false;
    clickConfirm(fixture, 'ARCHIVE EXERCISE', 'Archive exercise');
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(workoutRow(el, 'exercise').textContent).toContain('Archived exercise · Synthetic push · Load and reps');
    expect(workoutRow(el, 'exercise').getAttribute('data-workout-archived')).toBe('true');
    expect(storedRow(sessionId)).toEqual(session);
    expect(bestHistory(decode(storedRow(sessionId).ciphertext) as WorkoutSession)).toEqual(reading);
    expect(pr.ciphertext_b64).toBe(prCipher);
    el.querySelector<HTMLButtonElement>(`#health-edit-${sessionId} button`)?.click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
    expect(definitionChoice(el)).toEqual({ value: exerciseId, label: 'Synthetic press' });
    expect(el.querySelector<HTMLSelectElement>('#health-workout-type')?.value).toBe('load-reps');
    expect(el.querySelector('[data-canonical-preview]')?.textContent).toContain(`${storedKg.toFixed(2)} kg`);
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    button(el, 'New session').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-definition')).toBeNull();
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1);
  });

  it('keeps a catalog draft and ignores a late archive', async () => {
    unlock();
    seed();
    const exerciseId = 'hlt_catalogexercise000001';
    const sessionId = 'hlt_catalogsession00000001';
    fake.rows.push(
      row('health_workouts', exerciseId, {
        v: 1, kind: 'exercise', name: 'Synthetic press', exercise_type: 'load-reps', archived: false,
      }),
      row('health_workouts', sessionId, {
        v: 1,
        kind: 'session',
        measured_on: DAY,
        logged_on: DAY,
        state: 'completed',
        exercises: [{
          id: 'wex_catalog01',
          exercise_id: exerciseId,
          exercise_type: 'load-reps',
          name: 'Synthetic press',
          sets: [{ id: 'wst_catalog01', set_type: 'work', completed: true, kg: 40, reps: 5 }],
        }],
      }),
    );
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const stored = fake.rows.find(item => item.client_id === sessionId);
    const defined = fake.rows.find(item => item.client_id === exerciseId);
    if (!stored || !defined) throw new Error('missing catalog rows');
    const sessionCipher = stored.ciphertext_b64;
    const exerciseCipher = defined.ciphertext_b64;
    button(el, 'Add routine').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-routine-name', 'WORKOUT_DRAFT_MARKER');
    typeInto(el, '#health-workout-name', 'Synthetic press');
    typeInto(el, '#health-workout-load', '40');
    typeInto(el, '#health-workout-reps', '5');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-routine-name')?.value).toBe('WORKOUT_DRAFT_MARKER');
    expect(stored.ciphertext_b64).toBe(sessionCipher);
    expect(fake.rows.filter(item => item.collection === 'health_workouts')).toHaveSize(2);
    fake.failUpsert = false;
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    rowAction(workoutRow(el, 'exercise'), 'Archive').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    fake.holdUpsert = true;
    clickConfirm(fixture, 'ARCHIVE EXERCISE', 'Archive exercise');
    await until(() => fake.upsertRelease.length === 1);
    fake.holdList = true;
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('WORKOUT_DRAFT_MARKER');
    expect(visible(el)).not.toContain('Synthetic press');
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(defined.ciphertext_b64).toBe(exerciseCipher);
    expect(stored.ciphertext_b64).toBe(sessionCipher);
    expect(visible(el)).not.toContain('Synthetic press');
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.querySelector('#health-workout-routine-name')).toBeNull();
    expect(visible(el)).not.toContain('WORKOUT_DRAFT_MARKER');
    const reloaded = fake.rows.find(item => item.client_id === exerciseId);
    expect(decode(reloaded?.ciphertext_b64 ?? '')).toEqual(jasmine.objectContaining({ archived: false, name: 'Synthetic press' }));
    expect(stored.ciphertext_b64).toBe(sessionCipher);
  });

  it('combines a session best with legacy records and restores the previous result', async () => {
    unlock();
    seed();
    const olderId = 'hlt_SyntheticOlderLiftABCD';
    const sessionId = 'hlt_SyntheticSessionBestAB';
    fake.rows.push(
      row('health_prs', olderId, {
        v: 1, kind: 'lift', measured_on: '2026-10-01', logged_on: '2026-10-01', exercise: 'Squat', kg: 90, reps: 1,
      }),
      row('health_workouts', sessionId, {
        v: 1,
        kind: 'session',
        measured_on: '2026-10-29',
        logged_on: '2026-10-29',
        state: 'completed',
        exercises: [{
          id: 'wex_progress1',
          exercise_id: 'static:squat',
          exercise_type: 'load-reps',
          name: 'Squat',
          sets: [
            { id: 'wst_warmup001', set_type: 'warmup', completed: true, kg: 200, reps: 1 },
            { id: 'wst_progress01', set_type: 'work', completed: true, kg: 140, reps: 1 },
          ],
        }],
      }),
    );
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const prRows = () => fake.rows.filter(item => item.collection === 'health_prs');
    expect(prRows()).toHaveSize(2);
    showGym(fixture, el, 'Progress');
    expect(el.textContent).toContain(`Current · Squat · ${displayWeight(140, 'lb')} lb × 1`);
    expect(el.textContent).toContain('Previous best');
    expect(el.textContent).toContain('220.5 lb');
    expect(el.textContent).not.toContain('176.4');
    expect(el.textContent).not.toContain('64.25');
    const ids = [...el.querySelectorAll('[id]')].map(node => node.id).filter(id => id !== '');
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);

    const liftRow = fake.rows.find(item => item.client_id === LIFT_ID);
    const olderRow = fake.rows.find(item => item.client_id === olderId);
    if (!liftRow || !olderRow) throw new Error('missing records');
    const originalCipher = liftRow.ciphertext_b64;
    const olderCipher = olderRow.ciphertext_b64;
    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(liftRow.ciphertext_b64).toBe(originalCipher);
    expect(olderRow.ciphertext_b64).toBe(olderCipher);
    expect(el.textContent).toContain('100.0 kg');
    expect(el.textContent).toContain('140.0 kg');

    showGym(fixture, el, 'Records and trophies');
    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${LIFT_ID} button`);
    if (!edit) throw new Error('missing lift edit');
    edit.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-entry-title')?.textContent).toBe('Edit lift');
    expect(el.querySelector('.logged-on time')?.getAttribute('datetime')).toBe(DAY);
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('100.0');
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fake.encryptCalls).toEqual([]);
    expect(liftRow.ciphertext_b64).toBe(originalCipher);
    expect(prRows()).toHaveSize(2);

    edit.click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', '1899-01-01');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-measured-on')?.value).toBe('1899-01-01');
    expect(document.activeElement).toBe(el.querySelector('#health-measured-on'));
    expect(el.textContent).toContain('Use a real date from 1900 through today.');
    expect(liftRow.ciphertext_b64).toBe(originalCipher);
    expect(fake.encryptCalls).toEqual([]);

    typeInto(el, '#health-measured-on', DAY);
    typeInto(el, '#health-reps', '4');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.querySelector<HTMLInputElement>('#health-reps')?.value).toBe('4');
    expect(document.activeElement).toBe(el.querySelector('#health-form-error'));
    expect(liftRow.ciphertext_b64).toBe(originalCipher);

    fake.failUpsert = false;
    fake.conflict = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(el.textContent).toContain(HEALTH_CONFLICT_MESSAGE);
    expect(el.querySelector<HTMLInputElement>('#health-reps')?.value).toBe('4');
    expect(el.querySelector<HTMLInputElement>('#health-weight')?.value).toBe('100.0');
    expect(document.activeElement).toBe(el.querySelector('#health-form-error'));
    expect(decode(liftRow.ciphertext_b64)).toEqual(jasmine.objectContaining({ kg: 100, reps: 5, logged_on: DAY }));

    fake.conflict = false;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const savedLift = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!savedLift) throw new Error('missing edited lift');
    const edited = decode(savedLift.ciphertext_b64) as { kg: number; reps: number; logged_on: string; kind: string };
    expect(edited).toEqual(jasmine.objectContaining({ kind: 'lift', kg: 100, reps: 4, logged_on: DAY, measured_on: DAY }));
    expect(prRows()).toHaveSize(2);
    expect(document.activeElement).toBe(el.querySelector(`#health-edit-${LIFT_ID} button`));
    const editedCipher = savedLift.ciphertext_b64;

    showGym(fixture, el, 'Workouts');
    const sessionEdit = el.querySelector<HTMLButtonElement>(`#health-edit-${sessionId} button`);
    if (!sessionEdit) throw new Error('missing session edit');
    sessionEdit.click();
    fixture.detectChanges();
    const box = el.querySelector<HTMLInputElement>('#health-set-completed-wst_progress01');
    if (!box) throw new Error('missing set count');
    expect(box.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(box.checked).toBeTrue();
    box.checked = false;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    const sessionRow = fake.rows.find(item => item.client_id === sessionId);
    const sessionValue = decode(sessionRow?.ciphertext_b64 ?? '') as {
      exercises: Array<{ sets: Array<{ id: string; completed: boolean }> }>;
    };
    expect(sessionValue.exercises[0].sets.find(item => item.id === 'wst_progress01')?.completed).toBeFalse();
    expect(sessionValue.exercises[0].sets.find(item => item.id === 'wst_warmup001')?.completed).toBeTrue();
    showGym(fixture, el, 'Progress');
    expect(el.textContent).toContain('Current · Squat · 100.0 kg × 4');
    expect(el.textContent).toContain('Previous best · Squat · 90.0 kg × 1');
    expect(el.textContent).not.toContain('140.0 kg');
    const keptLift = fake.rows.find(item => item.client_id === LIFT_ID);
    expect(keptLift?.ciphertext_b64).toBe(editedCipher);
    expect(olderRow.ciphertext_b64).toBe(olderCipher);
    expect(prRows()).toHaveSize(2);

    showGym(fixture, el, 'Records and trophies');
    const remove = el.querySelector<HTMLButtonElement>(`#health-delete-${LIFT_ID} button`);
    if (!remove) throw new Error('missing delete');
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(healthPrDeletePhrase('lift'));
    expect(fixture.nativeElement.textContent).toContain(`measured on ${DAY}`);
    clickConfirm(fixture, 'delete lift', 'Delete lift');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(prRows()).toHaveSize(2);
    clickConfirm(fixture, healthPrDeletePhrase('lift'), 'Delete lift');
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(prRows()).toHaveSize(1);
    expect(document.activeElement).toBe(el.querySelector('#health-add-lift button'));
    showGym(fixture, el, 'Progress');
    expect(el.textContent).toContain('Current · Squat · 90.0 kg × 1');
    expect(el.textContent).not.toContain('100.0 kg');
    expect(el.querySelector('.health-room')?.scrollWidth ?? 0).toBeLessThanOrEqual((el.querySelector('.health-room')?.clientWidth ?? 0) + 1);
  });

  it('drops a personal-record draft when the owner changes during save', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const stored = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!stored) throw new Error('missing lift');
    const cipher = stored.ciphertext_b64;
    showGym(fixture, el, 'Records and trophies');
    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${LIFT_ID} button`);
    if (!edit) throw new Error('missing edit');
    edit.click();
    fixture.detectChanges();
    typeInto(el, '#health-reps', '8');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    fake.holdList = true;
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(el.querySelector('#health-reps')).toBeNull();
    expect(visible(el)).not.toContain('8 reps');
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(stored.ciphertext_b64).toBe(cipher);
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.querySelector('#health-reps')).toBeNull();
    expect(visible(el)).not.toContain('8 reps');
    expect(decode(stored.ciphertext_b64)).toEqual(jasmine.objectContaining({ reps: 5, kg: 100 }));
  });

  it('renders every settled badge at the same thresholds and keeps a medal separate', async () => {
    unlock();
    const today = localTodayIso();
    const days = awardMondays(today, 52);
    fake.rows = [
      ...days.map((day, index) => row('health_prs', awardId('BadgeLift', index), {
        v: 1,
        kind: 'lift',
        measured_on: day,
        logged_on: day,
        exercise: 'Squat',
        kg: index === days.length - 1 ? 183.7 : 20 + index,
        reps: 1,
      })),
      row('health_prs', awardId('BadgeRun', 0), {
        v: 1,
        kind: 'run',
        measured_on: days[days.length - 1],
        logged_on: days[days.length - 1],
        distance_m: 42195,
        seconds: 14400,
      }),
      row('health_prs', awardId('BadgeOther', 0), {
        v: 1,
        kind: 'other',
        measured_on: days[days.length - 1],
        logged_on: days[days.length - 1],
        name: 'Count',
        value: 3,
        unit: 'count',
        direction: 'higher',
      }),
    ];
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const fixture = TestBed.createComponent(HealthRoomSpecHost);
    fixture.componentInstance.medals = [
      { id: 'memory_shelves', name: 'Memory Shelves' },
      { id: 'plate_225', name: 'Two plates' },
      { id: 'fast_run', name: 'Fastest run' },
    ];
    await settle(fixture);
    const el = fixture.nativeElement.querySelector('app-health-room');
    if (!(el instanceof HTMLElement)) throw new Error('missing health room');
    showGym(fixture, el, 'Progress');
    expect(el.textContent).toContain('New PR in the last 7 days');
    expect(el.textContent).toContain('Squat');
    showGym(fixture, el, 'Records and trophies');
    const trophies = [...el.querySelectorAll<HTMLElement>('[data-trophy]')];
    expect(trophies.map(item => item.dataset['trophy'])).toEqual(Object.keys(HEALTH_BADGES));
    for (const item of trophies) {
      const id = item.dataset['trophy'] as keyof typeof HEALTH_BADGES;
      expect(item.textContent).toContain(HEALTH_BADGES[id]);
      expect(item.textContent).toContain(HEALTH_BADGE_EXPLANATIONS[id]);
      expect(item.textContent).toContain('Health');
      expect(item.textContent).not.toContain('Minigame');
      expect(getComputedStyle(item).borderLeftStyle).toBe('solid');
    }
    const medals = el.querySelector('[data-award="medal"]');
    if (!(medals instanceof HTMLElement)) throw new Error('missing medal cabinet');
    expect(getComputedStyle(medals).borderTopStyle).toBe('dashed');
    expect(medals.textContent).toContain('Memory Shelves');
    expect(medals.textContent).toContain('Minigame');
    expect(medals.textContent).toContain('does not record a lift, a run, or a medical result');
    expect(medals.querySelector('[data-medal="memory_shelves"]')).not.toBeNull();
    expect(medals.querySelector('[data-medal="plate_225"]')).toBeNull();
    expect(medals.querySelector('[data-medal="fast_run"]')).toBeNull();
    for (const name of Object.values(HEALTH_BADGES)) expect(medals.textContent).not.toContain(name);
    const kind = medals.querySelector('.award-kind');
    expect(kind?.getBoundingClientRect().height ?? 0).toBeGreaterThanOrEqual(44);
    const badge = el.querySelector('[data-award="badge"]');
    expect(badge?.textContent).not.toContain('Memory Shelves');
    expect(badge?.textContent).toContain('Two plates');
  });

  it('clears trophy names when the owner changes during a held load', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    showGym(fixture, el, 'Records and trophies');
    expect(el.textContent).toContain('First lift PR');
    expect(el.textContent).toContain('Two plates');
    button(el, 'Add lift').click();
    fixture.detectChanges();
    typeInto(el, '#health-weight', '155.5');
    fixture.detectChanges();
    fake.holdList = true;
    session.users.next({ id: 9 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('First lift PR');
    expect(visible(el)).not.toContain('Two plates');
    expect(visible(el)).not.toContain('155.5');
    expect(visible(el)).not.toContain('Squat');
    expect(visible(el)).not.toMatch(/\d/);
    expect(el.querySelector('[data-award="badge"]')).toBeNull();
    fake.rows = fake.rows.filter(item => item.collection !== 'health_prs');
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(visible(el)).not.toContain('First lift PR');
    expect(visible(el)).not.toContain('Two plates');
    expect(visible(el)).not.toContain('220.5');
    expect(visible(el)).not.toContain('155.5');
    expect(fake.upserted).toEqual([]);
  });

  it('returns no lab or session marker when a held read resolves after lock, owner change, or leave', async () => {
    const lab = {
      v: 1, kind: 'lab', measured_on: DAY, logged_on: DAY,
      lab: { name: 'Ω-marker', value: 9, unit: 'u', ref_low: 10, ref_high: 20 },
    };
    const sessionRecord = {
      v: 1, kind: 'session', measured_on: DAY, logged_on: DAY, state: 'completed', note: 'Ω-session',
      exercises: [{
        id: 'wex_syntheticpress01', exercise_id: 'static:press', name: 'Synthetic press',
        exercise_type: 'load-reps',
        sets: [{ id: 'wst_syntheticset001', set_type: 'work', completed: true, kg: 40, reps: 5 }],
      }],
    };
    const privateRows = [
      row('health_stats', 'hlt_SyntheticLabEntryABCD', lab),
      row('health_workouts', 'hlt_SyntheticSessionABCD', sessionRecord),
    ];

    unlock();
    fake.rows = privateRows.map(item => ({ ...item }));
    fake.holdDecrypt = true;
    const locked = TestBed.createComponent(HealthRoomComponent);
    locked.detectChanges();
    await until(() => fake.decryptRelease.length >= 2);
    const locking = lockFinance(TestBed.inject(Injector)).catch(() => undefined);
    for (let attempt = 0; attempt < 20; attempt += 1) {
      locked.detectChanges();
      if (locked.nativeElement.getAttribute('data-health-state') === 'locked') break;
      await Promise.resolve();
    }
    fake.decryptRelease.splice(0).forEach(release => release());
    await locking;
    locked.detectChanges();
    const lockedText = visible(locked.nativeElement as HTMLElement);
    expect(locked.nativeElement.getAttribute('data-health-state')).toBe('locked');
    expect(lockedText).not.toContain('Ω-marker');
    expect(lockedText).not.toContain('Ω-session');
    expect(lockedText).not.toContain('Synthetic press');
    const lockedStore = TestBed.inject(HealthStoreService);
    expect(lockedStore.statsSnapshot).toEqual([]);
    expect(lockedStore.workoutsSnapshot).toEqual([]);
    locked.destroy();

    unlock();
    fake.holdDecrypt = true;
    fake.decryptRelease.splice(0);
    fake.rows = privateRows.map(item => ({ ...item }));
    const switched = TestBed.createComponent(HealthRoomComponent);
    switched.detectChanges();
    await until(() => fake.decryptRelease.length >= 2);
    fake.rows = [row('health_stats', WEIGHT_ID, { ...WEIGHT, kg: 70 })];
    fake.holdList = true;
    session.users.next({ id: 8 });
    switched.detectChanges();
    await until(() => fake.listRelease.length >= 3);
    fake.listRelease.splice(0).forEach(release => release());
    await until(() => fake.decryptRelease.length >= 3);
    fake.holdDecrypt = false;
    fake.decryptRelease.splice(0).forEach(release => release());
    await settle(switched);
    const switchedText = visible(switched.nativeElement as HTMLElement);
    expect(switched.nativeElement.getAttribute('data-health-state')).toBe('ready');
    expect(switchedText).not.toContain('Ω-marker');
    expect(switchedText).not.toContain('Ω-session');
    expect(switchedText).not.toContain('Synthetic press');
    expect(switchedText).toContain(`${displayWeight(70, 'lb')} lb`);
    switched.destroy();

    unlock();
    session.users.next({ id: 7 });
    fake.holdDecrypt = true;
    fake.holdList = false;
    fake.decryptRelease.splice(0);
    fake.rows = privateRows.map(item => ({ ...item }));
    const left = TestBed.createComponent(HealthRoomComponent);
    left.detectChanges();
    await until(() => fake.decryptRelease.length >= 2);
    const leftStore = TestBed.inject(HealthStoreService);
    left.destroy();
    fake.decryptRelease.splice(0).forEach(release => release());
    await Promise.resolve();
    expect(leftStore.statsSnapshot).toEqual([]);
    expect(leftStore.workoutsSnapshot).toEqual([]);
    expect(JSON.stringify(leftStore.statsSnapshot)).not.toContain('Ω-marker');
    expect(JSON.stringify(leftStore.workoutsSnapshot)).not.toContain('Ω-session');
  });

  it('does not store a lab draft when leave wins the save', async () => {
    unlock();
    seed();
    const { fixture, el } = await show();
    const store = TestBed.inject(HealthStoreService);
    button(el, 'Add lab result').click();
    fixture.detectChanges();
    typeInto(el, '#health-measured-on', DAY);
    typeInto(el, '#health-lab-name', 'Ω-marker');
    typeInto(el, '#health-lab-value', '9');
    typeInto(el, '#health-lab-unit', 'u');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    fixture.destroy();
    expect(fake.upsertCancelled).toBeGreaterThan(0);
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    expect(fake.upserted).toEqual([]);
    expect(JSON.stringify(store.statsSnapshot)).not.toContain('Ω-marker');
    for (const item of fake.rows) {
      if (!item.ciphertext_b64.startsWith('ct:')) continue;
      expect(JSON.stringify(decode(item.ciphertext_b64))).not.toContain('Ω-marker');
    }
  });

  it('starts a routine at the desk, records a set, and finishes one session', async () => {
    unlock();
    seed();
    const routineId = 'hlt_SyntheticRoutinePlan01';
    fake.rows.push(row('health_workouts', routineId, {
      v: 1,
      kind: 'routine',
      name: 'Synthetic plan',
      archived: false,
      exercises: [{
        id: 'wex_planline01',
        exercise_id: 'static:synthetic-press',
        exercise_type: 'load-reps',
        name: 'Synthetic press',
        sets: [{ id: 'wst_planset001', set_type: 'work', completed: false, kg: 40, reps: 8 }],
      }],
    }));
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const routineCipher = storedRow(routineId).ciphertext;
    const pr = fake.rows.find(item => item.client_id === LIFT_ID);
    if (!pr) throw new Error('missing personal record');
    const prCipher = pr.ciphertext_b64;

    showGym(fixture, el, 'Explore room');
    floorButton(el, 'desk').click();
    fixture.detectChanges();
    expect(el.querySelector('#gym-floor-object-title')?.textContent).toContain('Routine desk');
    expect(el.textContent).toContain('Synthetic plan');
    button(el, 'Use this routine').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Start session');
    expect(enteredRows(el)).toHaveSize(1);
    typeInto(el, '#health-workout-load', '50');
    typeInto(el, '#health-workout-reps', '6');
    fixture.detectChanges();
    button(el, 'Add set').click();
    fixture.detectChanges();
    expect(enteredRows(el)).toHaveSize(2);
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.querySelector('#health-workout-load')).toBeNull();

    floorButton(el, 'station').click();
    fixture.detectChanges();
    button(el, 'Record sets').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Start session');
    expect(enteredRows(el)).toHaveSize(2);
    expect(el.querySelector<HTMLInputElement>('#health-workout-load')?.value).toBe('');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    floorButton(el, 'bench').click();
    fixture.detectChanges();
    button(el, 'Finish workout').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const sessions = fake.rows.filter(item => item.collection === 'health_workouts' && item.client_id !== routineId);
    expect(sessions).toHaveSize(1);
    const saved = decode(sessions[0].ciphertext_b64) as WorkoutSession;
    expect(saved.kind).toBe('session');
    expect(saved.state).toBe('completed');
    expect(saved.exercises).toHaveSize(1);
    expect(saved.exercises[0].sets.map(set => set.reps)).toEqual([8, 6]);
    expect(saved.exercises[0].sets[1].kg).toBe(lbToKg(50));
    showGym(fixture, el, 'Workouts');
    expect(el.querySelector('[data-workout-state="completed"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-workout-kind="session"]')).toHaveSize(1);
    expect(storedRow(routineId).ciphertext).toBe(routineCipher);
    expect(pr.ciphertext_b64).toBe(prCipher);
    showGym(fixture, el, 'Explore room');
    floorButton(el, 'bench').click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Nothing to finish yet.');
    expect(fake.rows.filter(item => item.collection === 'health_workouts')).toHaveSize(2);
  });

  it('finishes a saved draft from the bench without creating a second session', async () => {
    unlock();
    seed();
    const draftId = 'hlt_SyntheticDraftSession1';
    fake.rows.push(row('health_workouts', draftId, {
      v: 1,
      kind: 'session',
      measured_on: DAY,
      logged_on: DAY,
      state: 'draft',
      exercises: [{
        id: 'wex_draftline1',
        exercise_id: 'static:synthetic-press',
        exercise_type: 'load-reps',
        name: 'Synthetic press',
        sets: [{ id: 'wst_draftset01', set_type: 'work', completed: false, kg: 40, reps: 5 }],
      }],
    }));
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    showGym(fixture, el, 'Explore room');
    floorButton(el, 'bench').click();
    fixture.detectChanges();
    button(el, 'Finish workout').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const workouts = fake.rows.filter(item => item.collection === 'health_workouts');
    expect(workouts).toHaveSize(1);
    expect(workouts[0].client_id).toBe(draftId);
    expect(workouts[0].revision).toBe(2);
    const saved = decode(workouts[0].ciphertext_b64) as WorkoutSession;
    expect(saved.state).toBe('completed');
    expect(saved.logged_on).toBe(DAY);
    expect(saved.exercises[0].sets).toHaveSize(1);
    expect(saved.exercises[0].sets[0].reps).toBe(5);
    showGym(fixture, el, 'Workouts');
    expect(el.querySelectorAll('[data-workout-kind="session"]')).toHaveSize(1);
    expect(el.querySelector('[data-workout-state="draft"]')).toBeNull();
  });

  it('clears digits typed mid-set on lock and keeps only the encrypted draft', async () => {
    unlock();
    seed();
    const draftId = 'hlt_SyntheticDraftSession1';
    const draftRecord = {
      v: 1,
      kind: 'session',
      measured_on: DAY,
      logged_on: DAY,
      state: 'draft',
      exercises: [{
        id: 'wex_draftline1',
        exercise_id: 'static:synthetic-press',
        exercise_type: 'load-reps',
        name: 'Synthetic press',
        sets: [{ id: 'wst_draftset01', set_type: 'work', completed: false, kg: 40, reps: 5 }],
      }],
    };
    fake.rows.push(row('health_workouts', draftId, draftRecord));
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const cipher = storedRow(draftId).ciphertext;
    showGym(fixture, el, 'Explore room');
    floorButton(el, 'station').click();
    fixture.detectChanges();
    button(el, 'Record sets').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Resume session');
    typeInto(el, '#health-workout-load', '77');
    typeInto(el, '#health-workout-reps', '9');
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-workout-load')?.value).toBe('77');
    const locking = lockFinance(TestBed.inject(Injector));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      fixture.detectChanges();
      if (el.getAttribute('data-health-state') === 'locked') break;
      await Promise.resolve();
    }
    await locking.catch(() => undefined);
    fixture.detectChanges();
    expect(el.getAttribute('data-health-state')).toBe('locked');
    expect(el.querySelector('#health-workout-load')).toBeNull();
    expect(el.querySelector('[data-gym-floor="locked"]')).not.toBeNull();
    expect(el.textContent).toContain('Finance is locked. Unlock to open Gym.');
    expect(visible(el)).not.toContain('77');
    expect(visible(el)).not.toContain('Synthetic press');
    expect(visible(el)).not.toMatch(/\d/);
    expect(storageText()).not.toContain('77');
    expect(storedRow(draftId).ciphertext).toBe(cipher);
    expect(JSON.stringify(decode(cipher))).not.toContain('77');
    fixture.destroy();

    unlock();
    const next = await show();
    expect(next.el.getAttribute('data-health-state')).toBe('ready');
    expect(next.el.textContent).not.toContain('77');
    button(next.el, 'Resume').click();
    next.fixture.detectChanges();
    expect(next.el.querySelector<HTMLInputElement>('#health-workout-load')?.value).toBe('');
    expect(next.el.querySelector<HTMLInputElement>('#health-workout-reps')?.value).toBe('');
    expect(enteredRows(next.el)).toHaveSize(1);
    expect(enteredRows(next.el)[0].textContent).not.toContain('77');
    expect(enteredRows(next.el)[0].textContent).toContain('5 reps');
    expect(storedRow(draftId).ciphertext).toBe(cipher);
    expect(storedRow(draftId).revision).toBe(1);
  });

  it('keeps the same session when finish fails and drops a finish that loses the owner', async () => {
    unlock();
    seed();
    const routineId = 'hlt_SyntheticRoutinePlan01';
    fake.rows.push(row('health_workouts', routineId, {
      v: 1,
      kind: 'routine',
      name: 'Synthetic plan',
      archived: false,
      exercises: [{
        id: 'wex_planline01',
        exercise_id: 'static:synthetic-press',
        exercise_type: 'load-reps',
        name: 'Synthetic press',
        sets: [{ id: 'wst_planset001', set_type: 'work', completed: false, kg: 40, reps: 8 }],
      }],
    }));
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const routineCipher = storedRow(routineId).ciphertext;
    showGym(fixture, el, 'Explore room');
    floorButton(el, 'desk').click();
    fixture.detectChanges();
    button(el, 'Use this routine').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-load', '30');
    typeInto(el, '#health-workout-reps', '4');
    fixture.detectChanges();
    button(el, 'Add set').click();
    fixture.detectChanges();
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    fake.failUpsert = true;
    floorButton(el, 'bench').click();
    fixture.detectChanges();
    button(el, 'Finish workout').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-name')).toBeNull();
    expect(el.querySelector('#health-floor-error')?.textContent).toContain('Could not save this workout. Try again.');
    expect(fake.rows.filter(item => item.collection === 'health_workouts')).toHaveSize(1);
    expect(storedRow(routineId).ciphertext).toBe(routineCipher);
    floorButton(el, 'station').click();
    fixture.detectChanges();
    button(el, 'Record sets').click();
    fixture.detectChanges();
    expect(enteredRows(el)).toHaveSize(2);
    expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    fake.failUpsert = false;
    floorButton(el, 'bench').click();
    fixture.detectChanges();
    button(el, 'Finish workout').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fake.rows.filter(item => item.collection === 'health_workouts' && item.client_id !== routineId)).toHaveSize(1);
    expect(storedRow(routineId).ciphertext).toBe(routineCipher);

    floorButton(el, 'desk').click();
    fixture.detectChanges();
    button(el, 'Use this routine').click();
    fixture.detectChanges();
    typeInto(el, '#health-workout-load', '77');
    typeInto(el, '#health-workout-reps', '9');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Finish session').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    fake.holdList = true;
    session.users.next({ id: 9 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('77');
    expect(visible(el)).not.toContain('Synthetic');
    expect(visible(el)).not.toMatch(/\d/);
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fake.upsertCancelled).toBeGreaterThan(0);
    const workouts = fake.rows.filter(item => item.collection === 'health_workouts');
    expect(workouts).toHaveSize(2);
    expect(storedRow(routineId).ciphertext).toBe(routineCipher);
    for (const item of workouts) {
      expect(JSON.stringify(decode(item.ciphertext_b64))).not.toContain('77');
    }
  });

  it('charts one exercise, keeps a bad date, and shows the previous best after delete', async () => {
    unlock();
    seed();
    const olderId = 'hlt_SyntheticOlderLiftABCD';
    const runId = 'hlt_SyntheticRunEntryABCDE';
    fake.rows.push(
      row('health_prs', olderId, {
        v: 1, kind: 'lift', measured_on: '2026-10-01', logged_on: '2026-10-01', exercise: 'Squat', kg: 90, reps: 1,
      }),
      row('health_prs', runId, {
        v: 1, kind: 'run', measured_on: '2026-10-20', logged_on: '2026-10-20', distance_m: 5000, seconds: 1500,
      }),
    );
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    showGym(fixture, el, 'Explore room');
    const wall = upButton(el, 'wall');
    expect(wall.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    wall.click();
    fixture.detectChanges();
    expect(el.querySelector('#gym-up-object-title')?.textContent).toContain('Progress wall');
    button(el, 'Show the chart').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-wall-exercise'));
    const table = (): HTMLElement => {
      const found = el.querySelector('#health-wall-table');
      if (!(found instanceof HTMLElement)) throw new Error('missing history table');
      return found;
    };
    const chart = (): HTMLElement => {
      const found = el.querySelector('[data-progress-chart]');
      if (!(found instanceof HTMLElement)) throw new Error('missing chart');
      return found;
    };
    expect(table().textContent).toContain('2026-10-01');
    expect(table().textContent).toContain(DAY);
    expect(chart().getAttribute('data-wall-count')).toBe(String(table().querySelectorAll('[data-wall-row]').length));
    expect(el.textContent).toContain('Current · Squat');
    expect(el.textContent).toContain('Previous best');
    const apply = el.querySelector('#health-wall-apply button');
    if (!(apply instanceof HTMLButtonElement)) throw new Error('missing apply');
    expect(apply.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);

    typeInto(el, '#health-wall-from', '2026-10-15');
    typeInto(el, '#health-wall-to', DAY);
    fixture.detectChanges();
    apply.click();
    fixture.detectChanges();
    expect(table().textContent).not.toContain('2026-10-01');
    expect(table().textContent).toContain(DAY);
    expect(chart().getAttribute('data-wall-count')).toBe('1');
    expect(el.querySelector('#health-wall-from') instanceof HTMLInputElement).toBeTrue();

    typeInto(el, '#health-wall-from', '1899-01-01');
    fixture.detectChanges();
    apply.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await Promise.resolve();
    expect(el.querySelector<HTMLInputElement>('#health-wall-from')?.value).toBe('1899-01-01');
    expect(el.querySelector('#health-wall-date-error')?.textContent).toContain('Use a real date from 1900 through today.');
    expect(document.activeElement).toBe(el.querySelector('#health-wall-date-error'));
    expect(table().textContent).toContain(DAY);
    expect(table().textContent).not.toContain('2026-10-01');

    const select = el.querySelector<HTMLSelectElement>('#health-wall-exercise');
    if (!select) throw new Error('missing exercise');
    const runOption = [...select.options].find(option => option.textContent?.trim() === '5K');
    if (!runOption) throw new Error('missing 5K');
    choose(el, '#health-wall-exercise', runOption.value);
    fixture.detectChanges();
    expect(el.querySelector('#health-wall-table caption')?.textContent).toContain('5K');
    expect(table().textContent).toContain('2026-10-20');
    choose(el, '#health-wall-exercise', select.options[0].value);
    fixture.detectChanges();

    button(el, 'Clear dates').click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-wall-from')?.value).toBe('');
    expect(table().textContent).toContain('2026-10-01');
    typeInto(el, '#health-wall-from', '2026-10-15');
    fixture.detectChanges();
    apply.click();
    fixture.detectChanges();

    const edit = el.querySelector<HTMLButtonElement>('[data-progress-kind="lift"] [id^="health-progress-edit-"] button');
    if (!edit) throw new Error('missing lift edit');
    edit.click();
    fixture.detectChanges();
    typeInto(el, '#health-reps', '8');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-reps')?.value).toBe('8');
    expect(el.querySelector<HTMLInputElement>('#health-wall-from')?.value).toBe('2026-10-15');
    expect(table().textContent).not.toContain('2026-10-01');
    fake.failUpsert = false;
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    const remove = el.querySelector<HTMLButtonElement>('[data-progress-kind="lift"] [id^="health-progress-delete-"] button');
    if (!remove) throw new Error('missing delete');
    remove.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    clickConfirm(fixture, healthPrDeletePhrase('lift'), 'Delete lift');
    await fixture.whenStable();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    expect(el.textContent).toContain(`Current · Squat · ${displayWeight(90, 'lb')} lb × 1`);
    expect(el.textContent).not.toContain(`${displayWeight(100, 'lb')} lb`);
    button(el, 'Clear dates').click();
    fixture.detectChanges();
    expect(table().textContent).toContain('2026-10-01');
    expect(table().textContent).not.toContain(DAY);

    showGym(fixture, el, 'Explore room');
    upButton(el, 'cabinet').click();
    fixture.detectChanges();
    expect(el.querySelector('#gym-up-object-title')?.textContent).toContain('Record cabinet');
    button(el, 'Show the cabinet').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(el.querySelector('#health-cabinet-title'));
    const badges = el.querySelector('[data-award="badge"]');
    if (!(badges instanceof HTMLElement)) throw new Error('missing awards');
    expect(getComputedStyle(badges.querySelector('.trophy') ?? badges).borderLeftStyle).toBe('solid');
    expect(el.querySelector('[data-award="medal"]')).toBeNull();
    expect(el.querySelector('[data-progress-chart]')).toBeNull();

    showGym(fixture, el, 'Progress');
    typeInto(el, '#health-wall-from', '2026-10-15');
    fixture.detectChanges();
    fake.holdList = true;
    session.users.next({ id: 9 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('2026-10-15');
    expect(visible(el)).not.toContain('Squat');
    expect(visible(el)).not.toMatch(/\d/);
    expect(el.querySelector('#health-wall-from')).toBeNull();
    expect(el.querySelector('[data-progress-chart]')).toBeNull();
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('#health-wall-from')?.value ?? '').toBe('');
  });

  it('keeps a locked, empty, or direct gym visit useful', async () => {
    seed();
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({ object: 'desk' }));
    const locked = TestBed.createComponent(HealthRoomComponent);
    locked.detectChanges();
    await locked.whenStable();
    locked.detectChanges();
    const gym = locked.nativeElement as HTMLElement;
    expect(gym.getAttribute('data-health-state')).toBe('locked');
    expect(gym.querySelector('[data-gym-floor="locked"]')).not.toBeNull();
    expect(gym.querySelector('app-gym-mezzanine')).toBeNull();
    expect(gym.querySelector('app-clinic-room')).toBeNull();
    expect(gym.querySelector('[data-progress-chart]')).toBeNull();
    expect(gym.querySelector('[data-record-cabinet]')).toBeNull();
    expect(gym.querySelector('#gym-floor-object-title')).toBeNull();
    expect(gym.querySelector('app-gym-floor .viewport')?.hasAttribute('inert')).toBeTrue();
    expect(gym.textContent).toContain('Finance is locked. Unlock to open Gym.');
    expect(href(gym, 'Unlock')).toContain('/finance/vault/unlock');
    expect(visible(gym)).not.toMatch(/\d/);
    expect(gym.querySelector('#health-floor-record')).toBeNull();
    locked.destroy();

    route.routeData.next({ healthRoom: 'clinic' });
    const clinic = TestBed.createComponent(HealthRoomComponent);
    clinic.detectChanges();
    await clinic.whenStable();
    clinic.detectChanges();
    const clinicEl = clinic.nativeElement as HTMLElement;
    expect(clinicEl.querySelector('app-gym-floor')).toBeNull();
    expect(clinicEl.querySelector('app-gym-mezzanine')).toBeNull();
    expect(clinicEl.querySelector('app-clinic-room')).not.toBeNull();
    expect(clinicEl.querySelector('[data-clinic-room="locked"]')).not.toBeNull();
    expect(clinicEl.querySelector('#clinic-object-title')).toBeNull();
    expect(clinicEl.querySelector('app-clinic-room .viewport')?.hasAttribute('inert')).toBeTrue();
    expect(clinicEl.textContent).toContain('Finance is locked. Unlock to open Clinic.');
    expect(clinicEl.textContent).not.toContain('Routine desk');
    expect(clinicEl.textContent).not.toContain('Progress wall');
    expect(visible(clinicEl)).not.toMatch(/\d/);
    expect(clinicEl.querySelector('[data-clinic-date]')).toBeNull();
    expect(clinicEl.querySelector('[data-clinic-history]')).toBeNull();
    expect(clinicEl.querySelector('[data-clinic-folder]')).toBeNull();
    expect(clinicEl.querySelector('[data-clinic-table]')).toBeNull();
    expect(clinicEl.querySelector('[data-clinic-checkup]')).toBeNull();
    clinic.destroy();

    gate.exists = false;
    route.routeData.next({ healthRoom: 'gym' });
    route.query.next(convertToParamMap({}));
    const setup = TestBed.createComponent(HealthRoomComponent);
    setup.detectChanges();
    await setup.whenStable();
    setup.detectChanges();
    const setupEl = setup.nativeElement as HTMLElement;
    expect(setupEl.getAttribute('data-health-state')).toBe('setup');
    expect(setupEl.querySelector('[data-gym-floor="setup"]')).not.toBeNull();
    expect(setupEl.textContent).toContain('Set up Finance before Gym can open.');
    expect(visible(setupEl)).not.toMatch(/\d/);
    setup.destroy();

    gate.exists = true;
    unlock();
    route.query.next(convertToParamMap({ object: 'trophy' }));
    const { fixture, el } = await show();
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(el.textContent).toContain('No workouts yet.');
    expect(el.querySelector('app-gym-floor,app-gym-mezzanine,[data-progress-wall],[data-record-cabinet]')).toBeNull();
    expect(el.querySelector('#health-add-exercise')).not.toBeNull();
    expect(el.querySelector('#health-add-routine')).not.toBeNull();
    expect(el.querySelector('#health-add-session')).not.toBeNull();
    showGym(fixture, el, 'Explore room');
    expect(el.querySelector('#gym-floor-object-title')?.textContent).toContain('Gym floor');
    expect(el.querySelector('details')?.open).toBeFalse();
    expect(el.textContent?.match(/Drag to look around/g)).toHaveSize(1);
    expect(el.querySelector('.workouts')).toBeNull();
    floorButton(el, 'desk').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-floor-add-routine button')).not.toBeNull();
    floorButton(el, 'bench').click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Nothing to finish yet.');
    expect(el.querySelector('#gym-floor-object-title')?.textContent).toContain('Session bench');
    floorButton(el, 'station').click();
    fixture.detectChanges();
    button(el, 'Record sets').click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Add session');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
    fixture.detectChanges();
    expect(el.querySelector('#health-workout-title')?.textContent).toContain('Add session');
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);
    showGym(fixture, el, 'Workouts');
    route.query.next(convertToParamMap({ object: 'desk' }));
    fixture.detectChanges();
    expect(el.querySelector('#gym-floor-object-title')?.textContent).toContain('Routine desk');
    expect(floorButton(el, 'desk').getAttribute('aria-current')).toBe('true');
  });

  it('corrects each vital from its station and does not rewrite stored bytes when the display unit changes', async () => {
    unlock();
    const older = '2026-10-01';
    const olderId = historyId('W', 0);
    const rhrId = historyId('R', 1);
    const bpId = historyId('B', 1);
    const sleepId = historyId('S', 1);
    const labId = historyId('L', 1);
    fake.rows = [
      row('health_stats', olderId, { v: 1, kind: 'weight', measured_on: older, logged_on: older, kg: 75 }),
      row('health_stats', WEIGHT_ID, WEIGHT),
      row('health_stats', rhrId, { v: 1, kind: 'rhr', measured_on: DAY, logged_on: DAY, bpm: 62 }),
      row('health_stats', bpId, { v: 1, kind: 'bp', measured_on: DAY, logged_on: DAY, sys: 118, dia: 76 }),
      row('health_stats', sleepId, { v: 1, kind: 'sleep', measured_on: DAY, logged_on: DAY, hours: 7.25 }),
      row('health_stats', labId, {
        v: 1, kind: 'lab', measured_on: DAY, logged_on: DAY,
        lab: { name: 'Omega marker', value: 15, unit: 'u', ref_low: 10, ref_high: 20 },
      }),
    ];
    route.routeData.next({ healthRoom: 'clinic' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const before = {
      weight: storedRow(WEIGHT_ID),
      older: storedRow(olderId),
      rhr: storedRow(rhrId),
      bp: storedRow(bpId),
      sleep: storedRow(sleepId),
      lab: storedRow(labId),
    };
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Clinic');
    expect(el.querySelector('[data-health-series="weight"]')).not.toBeNull();

    clinicButton(el, 'reception').click();
    fixture.detectChanges();
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Reception');
    expect(el.querySelector('[data-clinic-reception="weight"]')?.textContent).toContain(`176.4 lb`);
    expect(el.querySelector('[data-clinic-reception="weight"]')?.textContent).toContain(`Measured on ${DAY}`);
    expect(el.querySelector('[data-clinic-reception="rhr"]')?.textContent).toContain('62 bpm');
    expect(el.querySelector('[data-clinic-reception="bp"]')?.textContent).toContain('118/76');
    expect(el.querySelector('[data-clinic-reception="sleep"]')?.textContent).toContain('7.25 h');
    expect(storedRow(WEIGHT_ID)).toEqual(before.weight);

    clinicButton(el, 'weight').click();
    fixture.detectChanges();
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Weight station');
    expect(el.querySelector('[data-clinic-date="weight"]')?.textContent).toBe(`Measured on ${DAY}`);
    expect(el.querySelector('[data-clinic-unit="weight"]')?.textContent).toBe('Shown in pounds. Stored in kilograms.');
    const history = () => el.querySelector('[data-clinic-history="weight"]');
    expect(history()?.querySelector('[data-health-latest="weight"]')?.textContent).toContain('176.4 lb');
    expect(history()?.textContent).toContain(displayWeight(75, 'lb'));
    expect(history()?.textContent).toContain(older);
    expect(el.querySelector('[data-health-group="health-group-measurements"] [data-health-series="weight"]')).toBeNull();
    expect(el.querySelector('[data-health-series="rhr"]')).not.toBeNull();
    expect(el.textContent).toContain('in range');
    expect(el.textContent).toContain('10 to 20 u');

    const writes = fake.encryptCalls.length;
    button(el, 'Kilograms').click();
    fixture.detectChanges();
    expect(history()?.querySelector('[data-health-latest="weight"]')?.textContent).toContain('80.0 kg');
    expect(history()?.textContent).toContain('75.0 kg');
    expect(el.querySelector('[data-clinic-unit="weight"]')?.textContent).toBe('Shown in kilograms. Stored in kilograms.');
    expect(el.querySelector('[data-clinic-date="weight"]')?.textContent).toBe(`Measured on ${DAY}`);
    expect(storedRow(WEIGHT_ID)).toEqual(before.weight);
    expect(storedRow(olderId)).toEqual(before.older);
    expect(storedRow(rhrId)).toEqual(before.rhr);
    expect(storedRow(bpId)).toEqual(before.bp);
    expect(storedRow(sleepId)).toEqual(before.sleep);
    expect(storedRow(labId)).toEqual(before.lab);
    expect(fake.encryptCalls.length).toBe(writes);
    expect((decode(before.weight.ciphertext) as { kg: number }).kg).toBe(80);

    const weightEdit = history()?.querySelector<HTMLButtonElement>(`#health-edit-${WEIGHT_ID} button`);
    if (!weightEdit) throw new Error('missing weight edit');
    weightEdit.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Edit weight');
    typeInto(el, '#health-weight', '70');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(history()?.querySelector('[data-health-latest="weight"]')?.textContent).toContain(`Weight · 70.0 kg · ${DAY}`);
    expect(storedRow(WEIGHT_ID).revision).toBe(2);
    expect((decode(storedRow(WEIGHT_ID).ciphertext) as { kg: number }).kg).toBe(70);
    expect(storedRow(olderId)).toEqual(before.older);
    expect(storedRow(rhrId)).toEqual(before.rhr);

    clinicButton(el, 'rhr').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-unit="rhr"]')?.textContent).toBe('Shown in beats per minute.');
    expect(el.querySelector('[data-clinic-date="rhr"]')?.textContent).toBe(`Measured on ${DAY}`);
    expect(el.querySelector('[data-clinic-history="rhr"]')?.textContent).toContain('62 bpm');
    const heartEdit = el.querySelector<HTMLButtonElement>(`#health-edit-${rhrId} button`);
    if (!heartEdit) throw new Error('missing heart edit');
    heartEdit.click();
    fixture.detectChanges();
    typeInto(el, '#health-bpm', '64');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-history="rhr"]')?.textContent).toContain(`Resting heart rate · 64 bpm · ${DAY}`);
    expect(el.querySelector('[data-clinic-history="rhr"]')?.textContent).not.toContain('62 bpm');
    expect(storedRow(rhrId).revision).toBe(2);
    expect((decode(storedRow(rhrId).ciphertext) as { bpm: number }).bpm).toBe(64);
    expect(storedRow(WEIGHT_ID).revision).toBe(2);
    expect((decode(storedRow(WEIGHT_ID).ciphertext) as { kg: number }).kg).toBe(70);

    clinicButton(el, 'bp').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-unit="bp"]')?.textContent).toContain('millimetres of mercury');
    expect(el.querySelector('[data-clinic-history="bp"]')?.textContent).toContain('118/76');
    const pressureEdit = el.querySelector<HTMLButtonElement>(`#health-edit-${bpId} button`);
    if (!pressureEdit) throw new Error('missing pressure edit');
    pressureEdit.click();
    fixture.detectChanges();
    typeInto(el, '#health-systolic', '120');
    typeInto(el, '#health-diastolic', '80');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-history="bp"]')?.textContent).toContain(`Blood pressure · 120/80 · ${DAY}`);
    expect(storedRow(bpId).revision).toBe(2);
    expect(storedRow(sleepId)).toEqual(before.sleep);
    expect(storedRow(labId)).toEqual(before.lab);

    clinicButton(el, 'sleep').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-unit="sleep"]')?.textContent).toBe('Shown in hours.');
    expect(el.querySelector('[data-clinic-history="sleep"]')?.textContent).toContain('7.25 h');
    const sleepEdit = el.querySelector<HTMLButtonElement>(`#health-edit-${sleepId} button`);
    if (!sleepEdit) throw new Error('missing sleep edit');
    sleepEdit.click();
    fixture.detectChanges();
    typeInto(el, '#health-sleep', '7.5');
    fixture.detectChanges();
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-history="sleep"]')?.textContent).toContain(`Sleep · 7.5 h · ${DAY}`);
    expect(storedRow(sleepId).revision).toBe(2);
    expect((decode(storedRow(sleepId).ciphertext) as { hours: number }).hours).toBe(7.5);
    expect((decode(storedRow(WEIGHT_ID).ciphertext) as { kg: number }).kg).toBe(70);
    expect(storedRow(olderId)).toEqual(before.older);
    expect(storedRow(labId)).toEqual(before.lab);
    expect(el.textContent).toContain('in range');

    clinicButton(el, 'reception').click();
    fixture.detectChanges();
    expect(el.querySelector('[data-clinic-history]')).toBeNull();
    expect(el.querySelector('[data-clinic-reception="weight"]')?.textContent).toContain('70.0 kg');
    expect(el.querySelector('[data-clinic-reception="rhr"]')?.textContent).toContain('64 bpm');
    expect(el.querySelector('[data-clinic-reception="bp"]')?.textContent).toContain('120/80');
    expect(el.querySelector('[data-clinic-reception="sleep"]')?.textContent).toContain('7.5 h');
    expect(el.querySelector('[data-health-series="weight"]')).not.toBeNull();
  });

  it('opens the measurement editor from an empty station and drops a late correction', async () => {
    unlock();
    seed();
    route.routeData.next({ healthRoom: 'clinic' });
    route.query.next(convertToParamMap({ object: 'sleep' }));
    const { fixture, el } = await show();
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Sleep station');
    expect(el.querySelector('[data-clinic-empty="sleep"]')?.textContent).toContain('No sleep yet.');
    expect(el.querySelector('[data-clinic-unit="sleep"]')?.textContent).toContain('Shown in hours.');
    const record = el.querySelector<HTMLButtonElement>('#health-station-record-sleep button');
    if (!record) throw new Error('missing record sleep');
    expect(record.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    record.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Add sleep');
    typeInto(el, '#health-measured-on', localTodayIso());
    typeInto(el, '#health-sleep', '7.25');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-sleep')?.value).toBe('7.25');
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Sleep station');
    fake.failUpsert = false;
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    clinicButton(el, 'weight').click();
    fixture.detectChanges();
    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${WEIGHT_ID} button`);
    if (!edit) throw new Error('missing weight edit');
    edit.click();
    fixture.detectChanges();
    typeInto(el, '#health-weight', '150');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    const store = TestBed.inject(HealthStoreService);
    fake.holdList = true;
    fake.rows = [row('health_stats', historyId('R', 2), { v: 1, kind: 'rhr', measured_on: DAY, logged_on: DAY, bpm: 55 })];
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('150');
    expect(visible(el)).not.toContain('176.4');
    expect(visible(el)).not.toContain(DAY);
    expect(el.querySelector('[data-clinic-history]')).toBeNull();
    expect(el.querySelector('#health-weight')).toBeNull();
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(store.statsSnapshot.some(item => item.value.kind === 'weight' && item.value.kg === lbToKg(150))).toBeFalse();
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(visible(el)).not.toContain('150');
    expect(visible(el)).not.toContain('176.4');
    expect(el.querySelector('#health-weight')).toBeNull();
  });

  it('opens a no-range lab and an older checkup, and drops a held edit when the owner changes', async () => {
    unlock();
    const older = '2026-09-02';
    const noneId = 'hlt_SyntheticLabNoRangeABC';
    const belowId = 'hlt_SyntheticLabBelowRange';
    const olderCheckup = 'hlt_SyntheticCheckupOlderAB';
    const newerCheckup = 'hlt_SyntheticCheckupEntryAB';
    fake.rows = [
      row('health_stats', belowId, {
        v: 1, kind: 'lab', measured_on: DAY, logged_on: DAY,
        lab: { name: 'Ω-marker', value: 9, unit: 'u', ref_low: 10, ref_high: 20 },
      }),
      row('health_stats', noneId, {
        v: 1, kind: 'lab', measured_on: DAY, logged_on: DAY,
        lab: { name: 'Ω-other', value: 4, unit: 'u' },
      }),
      row('health_stats', olderCheckup, {
        v: 1, kind: 'checkup', measured_on: older, logged_on: older, note: 'Older synthetic visit',
      }),
      row('health_stats', newerCheckup, {
        v: 1, kind: 'checkup', measured_on: DAY, logged_on: DAY, note: 'Newer synthetic visit',
      }),
    ];
    route.routeData.next({ healthRoom: 'clinic' });
    route.query.next(convertToParamMap({}));
    const { fixture, el } = await show();
    const noneCells = () => ['measured', 'value', 'unit', 'range'].map(field => (
      el.querySelector(`[data-clinic-table="none"] [data-field="${field}"]`)?.textContent?.trim()
    ));
    expect(noneCells()).toEqual([DAY, '4', 'u', 'no range']);
    expect(el.querySelector('[data-clinic-table="below"]')?.textContent).toContain('9');
    expect(el.querySelector('[data-clinic-table="below"]')?.textContent).toContain('below range · 10 to 20 u');
    expect(el.textContent).not.toMatch(/diagnos|healthy|normal/i);

    clinicButton(el, 'labs').click();
    fixture.detectChanges();
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Lab folders');
    expect(el.querySelector('#health-group-labs')).toBeNull();
    expect(el.querySelector('[data-clinic-table="none"]')).toBeNull();
    const openOther = el.querySelector<HTMLElement>('#health-open-health-lab-folder-0 button');
    if (!openOther) throw new Error('missing no-range folder');
    expect(openOther.textContent?.trim()).toBe('Ω-other');
    expect(openOther.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    openOther.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#health-lab-folder-0'));
    expect(noneCells()).toEqual([DAY, '4', 'u', 'no range']);
    expect(el.querySelector('[data-clinic-unit="lab"]')?.textContent).toBe('Shown in u.');
    expect(el.querySelector('[data-clinic-table="none"] [data-field="range"]')?.textContent?.trim()).toBe('no range');
    expect(el.querySelector(`[data-clinic-lab="${noneId}"] #health-edit-${noneId}`)).not.toBeNull();
    expect(el.querySelector('#health-group-labs')).toBeNull();

    const back = el.querySelector<HTMLButtonElement>('#health-lab-back button');
    if (!back) throw new Error('missing lab back');
    back.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#health-open-health-lab-folder-0 button'));
    const openMarker = el.querySelector<HTMLElement>('#health-open-health-lab-folder-1 button');
    if (!openMarker) throw new Error('missing marker folder');
    openMarker.click();
    fixture.detectChanges();
    const below = el.querySelector('[data-clinic-table="below"]');
    expect(below?.textContent).toContain(DAY);
    expect(below?.textContent).toContain('9');
    expect(below?.textContent).toContain('u');
    expect(below?.textContent).toContain('below range · 10 to 20 u');
    expect(el.querySelector('[data-clinic-table="none"]')).toBeNull();

    clinicButton(el, 'checkups').click();
    fixture.detectChanges();
    expect(el.querySelector('#clinic-object-title')?.textContent).toContain('Checkup book');
    expect(el.querySelector('#health-group-checkups')).toBeNull();
    const visits = [...el.querySelectorAll('[data-clinic-checkup]')];
    expect(visits[0]?.textContent).toContain(DAY);
    expect(visits[0]?.textContent).toContain('Newer synthetic visit');
    expect(visits[1]?.textContent).toContain(older);
    expect(visits[1]?.textContent).toContain('Older synthetic visit');
    expect(el.querySelector('[data-clinic-date="checkup"]')?.textContent).toContain('measured dates');
    expect(el.textContent).not.toMatch(/diagnos|healthy|normal/i);

    clinicButton(el, 'labs').click();
    fixture.detectChanges();
    el.querySelector<HTMLElement>('#health-open-health-lab-folder-0 button')?.click();
    fixture.detectChanges();
    const edit = el.querySelector<HTMLButtonElement>(`#health-edit-${noneId} button`);
    if (!edit) throw new Error('missing lab edit');
    edit.click();
    fixture.detectChanges();
    typeInto(el, '#health-lab-value', '8');
    fixture.detectChanges();
    fake.failUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#health-lab-value')?.value).toBe('8');
    expect(el.textContent).toContain('Could not save this entry. Try again.');
    expect(noneCells()[1]).toBe('4');
    expect(fake.rows.find(item => item.client_id === noneId)?.revision).toBe(1);
    fake.failUpsert = false;
    button(el, 'Cancel').click();
    fixture.detectChanges();
    await afterOverlayExit(fixture);

    el.querySelector<HTMLButtonElement>(`#health-edit-${noneId} button`)?.click();
    fixture.detectChanges();
    typeInto(el, '#health-lab-name', 'Ω-held');
    fixture.detectChanges();
    fake.holdUpsert = true;
    button(el, 'Save').click();
    fixture.detectChanges();
    await until(() => fake.upsertRelease.length === 1);
    const store = TestBed.inject(HealthStoreService);
    fake.holdList = true;
    fake.rows = [row('health_stats', historyId('W', 3), { v: 1, kind: 'weight', measured_on: DAY, logged_on: DAY, kg: 70 })];
    session.users.next({ id: 8 });
    fixture.detectChanges();
    await until(() => el.getAttribute('data-health-state') === 'loading');
    expect(visible(el)).not.toContain('Ω-other');
    expect(visible(el)).not.toContain('Ω-held');
    expect(visible(el)).not.toContain('Ω-marker');
    expect(visible(el)).not.toContain('Older synthetic visit');
    expect(visible(el)).not.toContain('Newer synthetic visit');
    expect(visible(el)).not.toContain(older);
    expect(el.querySelector('#health-lab-name')).toBeNull();
    expect(el.querySelector('[data-clinic-table]')).toBeNull();
    fake.upsertRelease.shift()?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(store.statsSnapshot.some(item => JSON.stringify(item.value).includes('Ω-'))).toBeFalse();
    expect(fake.upsertCancelled).toBeGreaterThan(0);
    fake.listRelease.splice(0).forEach(release => release());
    await settle(fixture);
    expect(el.getAttribute('data-health-state')).toBe('ready');
    expect(visible(el)).not.toContain('Ω-other');
    expect(visible(el)).not.toContain('Ω-held');
    expect(visible(el)).not.toContain('Older synthetic visit');
    expect(el.querySelector('[data-clinic-folder]')).toBeNull();
    expect(el.querySelector('#health-lab-name')).toBeNull();
  });

  it('disposes the rest timer on leave and lock and keeps the saved session', async () => {
    unlock();
    seed();
    localStorage.setItem(scenePreferenceKey(7), JSON.stringify({ season: 'default', sound: false }));
    const realMatch = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((query: string) => {
      if (query.includes('prefers-reduced-motion')) {
        return {
          matches: true,
          media: query,
          addEventListener() { /* rest timer */ },
          removeEventListener() { /* rest timer */ },
        } as unknown as MediaQueryList;
      }
      return realMatch(query);
    });
    let constructed = 0;
    let closed = 0;
    const originalAudio = window.AudioContext;
    window.AudioContext = class {
      currentTime = 0;
      destination = {};
      constructor() { constructed += 1; }
      resume() { return Promise.resolve(); }
      createOscillator() {
        return {
          frequency: { value: 0 },
          connect() { return this; },
          start() { /* tick */ },
          stop() { /* tick */ },
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime() { /* envelope */ }, exponentialRampToValueAtTime() { /* envelope */ } },
          connect() { return this; },
        };
      }
      close() { closed += 1; return Promise.resolve(); }
    } as unknown as typeof AudioContext;
    try {
      route.routeData.next({ healthRoom: 'gym' });
      route.query.next(convertToParamMap({}));
      const { fixture, el } = await show();
      button(el, 'Add exercise').click();
      fixture.detectChanges();
      expect(el.querySelector('#health-rest-start')).toBeNull();
      button(el, 'Cancel').click();
      fixture.detectChanges();
      await afterOverlayExit(fixture);
      button(el, 'Add routine').click();
      fixture.detectChanges();
      expect(el.querySelector('#health-rest-start')).toBeNull();
      button(el, 'Cancel').click();
      fixture.detectChanges();
      await afterOverlayExit(fixture);

      el.querySelector<HTMLButtonElement>('#health-add-session button')!.click();
      fixture.detectChanges();
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('idle');
      expect(el.querySelector('#health-rest-clock')?.textContent?.trim()).toBe('0:00');
      expect(el.querySelector('.rest')?.textContent).not.toContain('Synthetic press');
      for (const id of ['health-rest-start', 'health-rest-pause', 'health-rest-reset']) {
        expect(restButton(el, id).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }
      typeInto(el, '#health-workout-name', 'Synthetic press');
      typeInto(el, '#health-workout-load', '100');
      typeInto(el, '#health-workout-reps', '5');
      fixture.detectChanges();
      const beforeTimer = fake.encryptCalls.length;
      restButton(el, 'health-rest-start').click();
      fixture.detectChanges();
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('running');
      expect(el.querySelector('[data-rest-audio]')?.getAttribute('data-rest-audio')).toBe('off');
      expect(constructed).toBe(0);
      typeInto(el, '#health-workout-note', 'Synthetic kept');
      fixture.detectChanges();
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('running');
      expect(el.querySelector('#health-rest-clock')?.getAttribute('aria-label')).not.toContain('Synthetic');
      restButton(el, 'health-rest-pause').click();
      fixture.detectChanges();
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('paused');
      restButton(el, 'health-rest-reset').click();
      fixture.detectChanges();
      expect(el.querySelector('#health-rest-clock')?.textContent?.trim()).toBe('0:00');
      expect(fake.encryptCalls.length).toBe(beforeTimer);
      expect(storageText()).not.toContain('Synthetic press');

      fake.failUpsert = true;
      button(el, 'Add set').click();
      fixture.detectChanges();
      expect(el.querySelector('#health-workout-state')).toBeNull();
      restButton(el, 'health-rest-start').click();
      fixture.detectChanges();
      button(el, 'Save').click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.textContent).toContain('Could not save this workout. Try again.');
      expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
      expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic kept');
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('running');
      expect(fake.rows.filter(item => item.collection === 'health_workouts')).toEqual([]);
      fake.failUpsert = false;
      restButton(el, 'health-rest-pause').click();
      fixture.detectChanges();
      button(el, 'Save').click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const stored = fake.rows.find(item => item.collection === 'health_workouts');
      if (!stored) throw new Error('missing session');
      const saved = decode(stored.ciphertext_b64) as { state: string; note?: string; exercises: Array<{ name: string; sets: unknown[] }> };
      expect(saved.state).toBe('draft');
      expect(saved.exercises[0].name).toBe('Synthetic press');
      expect(saved.exercises[0].sets).toHaveSize(1);
      expect(JSON.stringify(saved)).not.toMatch(/rest timer|bankedMs|runningSince/i);
      expect(el.querySelector('#health-rest-clock')).toBeNull();
      const cipher = stored.ciphertext_b64;

      button(el, 'Resume').click();
      fixture.detectChanges();
      expect(el.querySelector('#health-workout-title')?.textContent).toContain('Resume session');
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('idle');
      expect(el.querySelector('#health-rest-clock')?.textContent?.trim()).toBe('0:00');
      expect(el.querySelector('[data-entered-set]')).not.toBeNull();
      expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic kept');
      restButton(el, 'health-rest-start').click();
      fixture.detectChanges();
      button(el, 'Cancel').click();
      fixture.detectChanges();
      await afterOverlayExit(fixture);
      expect(el.querySelector('#health-rest-clock')).toBeNull();
      expect(stored.ciphertext_b64).toBe(cipher);
      button(el, 'Resume').click();
      fixture.detectChanges();
      expect(el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('idle');
      expect(el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic kept');
      expect(el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');

      fixture.destroy();
      const sounding = await show();
      button(sounding.el, 'Resume').click();
      sounding.fixture.detectChanges();
      expect(sounding.el.querySelector('[data-rest-audio]')?.getAttribute('data-rest-audio')).toBe('off');
      restButton(sounding.el, 'health-rest-start').click();
      sounding.fixture.detectChanges();
      expect(sounding.el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('running');
      expect(sounding.el.querySelector('[data-rest-audio]')?.getAttribute('data-rest-audio')).toBe('off');
      expect(constructed).toBe(0);
      route.routeData.next({ healthRoom: 'clinic' });
      sounding.fixture.detectChanges();
      await afterOverlayExit(sounding.fixture);
      expect(sounding.el.querySelector('#health-rest-clock')).toBeNull();
      expect(visible(sounding.el)).not.toContain('Synthetic press');
      expect(visible(sounding.el)).not.toContain('Synthetic kept');
      route.routeData.next({ healthRoom: 'gym' });
      sounding.fixture.detectChanges();
      button(sounding.el, 'Resume').click();
      sounding.fixture.detectChanges();
      expect(sounding.el.querySelector('#health-workout-title')?.textContent).toContain('Resume session');
      expect(sounding.el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('idle');
      expect(sounding.el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
      expect(sounding.el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic kept');
      restButton(sounding.el, 'health-rest-start').click();
      sounding.fixture.detectChanges();
      const locking = lockFinance(TestBed.inject(Injector));
      for (let attempt = 0; attempt < 40; attempt += 1) {
        sounding.fixture.detectChanges();
        if (sounding.el.getAttribute('data-health-state') === 'locked') break;
        await Promise.resolve();
      }
      await locking.catch(() => undefined);
      sounding.fixture.detectChanges();
      expect(sounding.el.getAttribute('data-health-state')).toBe('locked');
      expect(sounding.el.querySelector('#health-rest-clock')).toBeNull();
      expect(sounding.el.querySelector('#health-workout-name')).toBeNull();
      expect(visible(sounding.el)).not.toContain('Synthetic press');
      expect(visible(sounding.el)).not.toContain('Synthetic kept');
      expect(stored.ciphertext_b64).toBe(cipher);
      sounding.fixture.destroy();

      unlock();
      const returned = await show();
      expect(returned.el.getAttribute('data-health-state')).toBe('ready');
      expect(returned.el.querySelector('#health-rest-clock')).toBeNull();
      button(returned.el, 'Resume').click();
      returned.fixture.detectChanges();
      expect(returned.el.querySelector('#health-workout-title')?.textContent).toContain('Resume session');
      expect(returned.el.querySelector('[data-rest-phase]')?.getAttribute('data-rest-phase')).toBe('idle');
      expect(returned.el.querySelector('#health-rest-clock')?.textContent?.trim()).toBe('0:00');
      expect(returned.el.querySelector<HTMLInputElement>('#health-workout-name')?.value).toBe('Synthetic press');
      expect(returned.el.querySelector('[data-entered-set]')).not.toBeNull();
      expect(returned.el.querySelector<HTMLTextAreaElement>('#health-workout-note')?.value).toBe('Synthetic kept');
      expect(returned.el.querySelector('[data-rest-audio]')?.getAttribute('data-rest-audio')).toBe('off');
      expect(closed).toBe(0);
      expect(decode(stored.ciphertext_b64)).toEqual(saved);
    } finally {
      window.AudioContext = originalAudio;
    }
  });
});

function awardId(prefix: string, index: number): string {
  const body = `${prefix}${String(index).padStart(22 - prefix.length, '0')}`;
  if (body.length !== 22) throw new Error(body);
  return `hlt_${body}`;
}

function awardMondays(today: string, count: number): string[] {
  const time = Date.parse(`${today}T00:00:00Z`);
  const weekday = new Date(time).getUTCDay();
  const end = time - ((weekday + 6) % 7) * 86_400_000;
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    return new Date(end - back * 7 * 86_400_000).toISOString().slice(0, 10);
  });
}

function historyId(mark: string, index: number): string {
  return `hlt_${mark}${String(index).padStart(21, '0')}`;
}

function historyDay(index: number): string {
  return new Date(Date.UTC(2024, 0, 1 + index)).toISOString().slice(0, 10);
}

function storedRow(clientId: string): { ciphertext: string; revision: number } {
  const item = fake.rows.find(row => row.client_id === clientId);
  if (!item) throw new Error(`missing ${clientId}`);
  return { ciphertext: item.ciphertext_b64, revision: item.revision };
}


