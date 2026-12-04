import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Injector } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { EncryptedStoreService } from '../../../../../finance/frontend/src/testing';
import { lockFinance, type FrameBindingInput, type FrameSourceBinding } from '../../../../../finance/frontend/src/public-api';
import { NoteConnectionService, type NoteRead } from '../../platform/note-connection.service';
import { PhotoConnectionService, type DayRead, type ThumbResult } from '../../platform/photo-connection.service';
import { SessionService } from '../../platform/session.service';
import { FrameBindingComponent } from './frame-binding.component';

const TITLE = 'Harbor morning note';
const EXCERPT = 'Synthetic cedar excerpt';

class BindingDouble {
  rows: FrameSourceBinding[] = [];
  saves: FrameBindingInput[] = [];
  removes: string[] = [];
  session = 7;
  entered = 0;
  hold: Promise<void> | null = null;
  fail: Error | null = null;
  async readFrameBindings(): Promise<FrameSourceBinding[]> {
    return this.rows.map(row => ({ ...row }));
  }
  async saveFrameBinding(input: FrameBindingInput): Promise<FrameSourceBinding> {
    const seen = this.session;
    this.entered += 1;
    if (this.hold) await this.hold;
    if (seen !== this.session) throw new Error('Vault session changed');
    if (this.fail) throw this.fail;
    const saved: FrameSourceBinding = {
      frameId: input.frameId,
      sourceKind: input.sourceKind,
      sourceId: input.sourceId,
      sourceDay: input.sourceDay ?? '',
      revision: 1,
    };
    this.saves.push(input);
    this.rows = this.rows.filter(row => row.frameId !== saved.frameId).concat(saved);
    return saved;
  }
  async deleteFrameBinding(frameId: string): Promise<void> {
    this.removes.push(frameId);
    this.rows = this.rows.filter(row => row.frameId !== frameId);
  }
}

function readyDay(assets: DayRead['assets']): DayRead {
  return {
    published: true,
    keepDate: true,
    state: 'ready',
    date: '2024-03-10',
    assets,
    nextCursor: null,
    total: assets.length,
    empty: assets.length === 0,
    missingCaptureDate: 0,
    excluded: { locked: 0, trash: 0, hidden: 0, archive: 0, partner: 0 },
    message: '',
  };
}

describe('Frame binding', () => {
  let fixture: ComponentFixture<FrameBindingComponent>;
  let bindings: BindingDouble;
  let users: BehaviorSubject<{ id: number } | null>;
  let cleared: Subject<void>;
  let notes: { read: jasmine.Spy };
  let noteRead: NoteRead;
  let photoDay: DayRead;
  let photos: { readDay: jasmine.Spy; thumbnail: jasmine.Spy };

  async function flush(): Promise<void> {
    fixture.detectChanges();
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.setItem('finance-dek', 'present');
    bindings = new BindingDouble();
    users = new BehaviorSubject<{ id: number } | null>({ id: 7 });
    cleared = new Subject<void>();
    noteRead = {
      published: true, keepDraft: true, state: 'ready', excluded: false, truncated: false,
      message: 'Connected. 1 note.',
      notes: [{ id: 'notes/harbor.md', identity: '12:34', title: TITLE, excerpt: EXCERPT, dates: [] }],
    };
    photoDay = readyDay([{
      id: 'asset-a', fileCreatedAt: '2024-03-10T08:15:00Z', localOffsetHours: -8, captureClock: '08:15',
    }]);
    notes = { read: jasmine.createSpy('read').and.callFake(async () => noteRead) };
    photos = {
      readDay: jasmine.createSpy('readDay').and.callFake(async () => photoDay),
      thumbnail: jasmine.createSpy('thumbnail').and.callFake(async (): Promise<ThumbResult> => ({
        state: 'ready', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
      })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { user$: users, cleared$: cleared } },
        { provide: NoteConnectionService, useValue: notes },
        { provide: PhotoConnectionService, useValue: photos },
        { provide: EncryptedStoreService, useValue: bindings },
      ],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    localStorage.removeItem('finance-dek');
    localStorage.removeItem('finance-vault-present');
    TestBed.resetTestingModule();
  });

  function create(): void {
    fixture = TestBed.createComponent(FrameBindingComponent);
    fixture.componentRef.setInput('frameId', 'living-frame');
    fixture.componentRef.setInput('neutralTitle', 'Sample coastal print');
    fixture.componentRef.setInput('neutralCaption', 'A labeled sample. No photo is saved.');
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement;
  }

  function field(id: string): HTMLInputElement {
    const input = host().querySelector(`#${id}`);
    if (!(input instanceof HTMLInputElement)) throw new Error(`missing ${id}`);
    return input;
  }

  function type(id: string, value: string): void {
    const input = field(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function click(name: string): void {
    const button = [...host().querySelectorAll('button')].find(item => item.textContent?.trim() === name);
    if (!(button instanceof HTMLButtonElement)) throw new Error(`missing ${name}`);
    button.click();
    fixture.detectChanges();
  }

  it('shows neutral art while locked and no cached title', async () => {
    localStorage.removeItem('finance-dek');
    bindings.rows = [{ frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '', revision: 1 }];
    create();
    await flush();
    expect(host().querySelector('[data-frame-state]')?.getAttribute('data-frame-state')).toBe('neutral');
    expect(host().textContent).toContain('Sample coastal print');
    expect(host().textContent).toContain('No photo is saved.');
    expect(host().textContent).toContain('Unlock Finance to bind a photo or note.');
    expect(host().textContent).not.toContain(TITLE);
    expect(host().querySelector('[data-frame-title]')).toBeNull();
    expect(host().querySelector('[data-neutral-art]')).not.toBeNull();
    expect(host().querySelector('form')).toBeNull();
    expect(notes.read).not.toHaveBeenCalled();
  });

  it('shows a note from the current read and stores no title', async () => {
    create();
    await flush();
    type('frame-source-living-frame', '12:34');
    click('Save binding');
    await flush();
    expect(bindings.saves).toEqual([{
      frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '',
    }]);
    expect(JSON.stringify(bindings.saves)).not.toContain(TITLE);
    expect(host().querySelector('[data-frame-title]')?.textContent).toContain(TITLE);
    expect(host().querySelector('[data-frame-excerpt]')?.textContent).toContain(EXCERPT);
    expect(host().textContent).toContain('It is not stored on the frame.');
    expect(document.activeElement).toBe(host().querySelector('[data-frame-status]'));
  });

  it('shows a photo clock from the current read without a stored title', async () => {
    create();
    await flush();
    const select = host().querySelector('select');
    if (!(select instanceof HTMLSelectElement)) throw new Error('missing kind');
    select.value = 'photo';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    type('frame-source-living-frame', 'asset-a');
    type('frame-day-living-frame', '2024-03-10');
    click('Save binding');
    await flush();
    expect(bindings.saves[0]).toEqual({
      frameId: 'living-frame', sourceKind: 'photo', sourceId: 'asset-a', sourceDay: '2024-03-10',
    });
    expect(JSON.stringify(bindings.saves)).not.toContain('Photo at');
    const image = host().querySelector('img');
    expect(image?.getAttribute('alt')).toBe('Photo at 08:15');
    expect(image?.getAttribute('src') ?? '').toMatch(/^blob:/);
    expect(host().querySelector('[data-frame-title]')?.textContent).toContain('Photo at 08:15');
  });

  it('shows an empty frame when the note is gone and keeps a truncated read neutral', async () => {
    bindings.rows = [{ frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '', revision: 1 }];
    create();
    await flush();
    expect(host().textContent).toContain(TITLE);
    noteRead = { ...noteRead, notes: [{ id: 'notes/other.md', identity: '56:78', title: 'Second harbor', excerpt: 'Still there', dates: [] }] };
    click('Check source');
    await flush();
    expect(host().querySelector('[data-frame-state]')?.getAttribute('data-frame-state')).toBe('empty');
    expect(host().textContent).toContain('This frame is empty. The source is gone.');
    expect(host().textContent).not.toContain(TITLE);
    expect(host().textContent).not.toContain('Second harbor');
    noteRead = { ...noteRead, truncated: true, notes: [] };
    click('Check source');
    await flush();
    expect(host().querySelector('[data-frame-state]')?.getAttribute('data-frame-state')).toBe('neutral');
    expect(host().textContent).toContain('Not every note was loaded');
    expect(host().textContent).not.toContain('The source is gone.');
    expect(host().textContent).toContain('Sample coastal print');
  });

  it('keeps the typed source id when a save fails or conflicts', async () => {
    create();
    await flush();
    type('frame-source-living-frame', '12:34');
    bindings.fail = new Error('down');
    click('Save binding');
    await flush();
    expect(field('frame-source-living-frame').value).toBe('12:34');
    expect(host().textContent).toContain('Could not save this frame. The source id is still here.');
    expect(host().textContent).not.toContain(TITLE);
    bindings.fail = Object.assign(new Error('changed'), { name: 'RecordRevisionConflictError' });
    click('Save binding');
    await flush();
    expect(field('frame-source-living-frame').value).toBe('12:34');
    expect(host().textContent).toContain('This frame changed in another tab. The source id is still here.');
  });

  it('drops a held save when the owner changes and does not paint the late title', async () => {
    let release: () => void = () => undefined;
    bindings.hold = new Promise(resolve => { release = resolve; });
    create();
    await flush();
    type('frame-source-living-frame', '12:34');
    click('Save binding');
    for (let turn = 0; bindings.entered === 0 && turn < 30; turn += 1) await Promise.resolve();
    expect(bindings.entered).toBe(1);
    expect(host().textContent).toContain('Saving this frame');
    users.next({ id: 8 });
    bindings.session = 8;
    fixture.detectChanges();
    expect(host().textContent).not.toContain(TITLE);
    expect(field('frame-source-living-frame').value).toBe('');
    release();
    await flush();
    expect(host().querySelector('[data-frame-title]')).toBeNull();
    expect(host().textContent).not.toContain(TITLE);
    expect(host().textContent).toContain('Sample coastal print');
    expect(bindings.saves).toEqual([]);
  });

  it('clears the live note when the session clears', async () => {
    bindings.rows = [{ frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '', revision: 1 }];
    create();
    await flush();
    expect(host().textContent).toContain(TITLE);
    cleared.next();
    fixture.detectChanges();
    expect(host().textContent).not.toContain(TITLE);
    expect(host().textContent).not.toContain(EXCERPT);
    expect(host().querySelector('[data-frame-title]')).toBeNull();
    expect(host().querySelector('[data-neutral-art]')).not.toBeNull();
    expect(host().textContent).toContain('Sample coastal print');
  });

  it('clears the live note on lock', async () => {
    bindings.rows = [{ frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '', revision: 1 }];
    create();
    await flush();
    expect(host().textContent).toContain(TITLE);
    const locking = lockFinance(TestBed.inject(Injector)).catch(() => undefined);
    fixture.detectChanges();
    expect(host().textContent).not.toContain(TITLE);
    expect(host().textContent).not.toContain(EXCERPT);
    expect(host().querySelector('img')).toBeNull();
    expect(host().querySelector('[data-neutral-art]')).not.toBeNull();
    expect(host().textContent).toContain('Sample coastal print');
    await locking;
  });

  it('removes only the frame binding', async () => {
    bindings.rows = [{ frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '', revision: 1 }];
    create();
    await flush();
    const reads = notes.read.calls.count();
    click('Remove binding');
    await flush();
    expect(bindings.removes).toEqual(['living-frame']);
    expect(notes.read.calls.count()).toBe(reads);
    expect(host().textContent).toContain('The frame binding is removed. The photo or note was not deleted.');
    expect(host().textContent).not.toContain(TITLE);
    expect(host().textContent).toContain('Sample coastal print');
  });
});
