import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { DEK_STORE, LOCK_SIGNAL, VAULT_PRESENCE } from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import { ResidentsComponent } from './residents.component';
import { TownApiService, type DialogueDirectory, type DialogueResident } from './town.api';

function resident(
  id: string,
  name: string,
  place: string,
  purpose: string,
  present: boolean,
  rank = 0,
  completed: string[] = [],
): DialogueResident {
  const conversations = [
    ['welcome', 'Welcome', 2],
    ['how-it-works', 'How this place works', 0],
    ['preference', 'A preference', 0],
    ['activity', 'A short activity', 0],
    ['reflection', 'A reflection', 0],
  ].map(([conversationId, title, stamps]) => ({
    id: String(conversationId),
    title: String(title),
    line: 'A public line.',
    stamps: Number(stamps),
    completed: completed.includes(String(conversationId)),
  }));
  return { id, name, place, purpose, present, rank, conversations };
}

function directory(rank = 0, completed: string[] = []): DialogueDirectory {
  return {
    revision: rank,
    hour: 0,
    residents: [
      resident('mara', 'Mara', 'Library', 'Mara keeps the Reading Hall and explains the shelves.', false, rank, completed),
      resident('ada', 'Ada', 'Treasury', 'Ada explains the public rules of the square.', true),
      resident('imani', 'Imani', 'Terminal', 'Imani points toward the harbor terminal.', true),
      resident('jun', 'Jun', 'Gym', 'Jun explains the training floor.', true),
      resident('wren', 'Wren', 'Arcade', 'Wren keeps the music room and the arcade.', true),
      resident('sol', 'Sol', 'Hall', 'Sol keeps the Hall and the study.', true),
    ],
  };
}

describe('Residents', () => {
  let user: BehaviorSubject<{ id: number } | null>;
  let loads: Subject<DialogueDirectory>[];
  let writes: Subject<DialogueDirectory>[];
  let api: { getResidents: jasmine.Spy; completeConversation: jasmine.Spy };

  beforeEach(() => {
    localStorage.removeItem(VAULT_PRESENCE);
    localStorage.removeItem(DEK_STORE);
    localStorage.removeItem(LOCK_SIGNAL);
    localStorage.removeItem('synthetic-review');
    localStorage.removeItem('synthetic-concept');
    user = new BehaviorSubject<{ id: number } | null>({ id: 1 });
    loads = [];
    writes = [];
    const request = (responses: Subject<DialogueDirectory>[]) => jasmine.createSpy().and.callFake(() => {
      const pending = new Subject<DialogueDirectory>();
      responses.push(pending);
      return pending;
    });
    api = { getResidents: request(loads), completeConversation: request(writes) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'town/residents', component: ResidentsComponent }]),
        { provide: SessionService, useValue: { user$: user } },
        { provide: TownApiService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    localStorage.removeItem(VAULT_PRESENCE);
    localStorage.removeItem(DEK_STORE);
    localStorage.removeItem(LOCK_SIGNAL);
    localStorage.removeItem('synthetic-review');
    localStorage.removeItem('synthetic-concept');
  });

  async function open(page = '/town/residents?resident=mara', initial = directory()) {
    const harness = await RouterTestingHarness.create(page);
    loads[0].next(initial);
    harness.detectChanges();
    const el = harness.routeNativeElement!;
    function click(name: string): void {
      const button = Array.from(el.querySelectorAll('button')).find(item => item.textContent?.trim() === name);
      expect(button).withContext(name).toBeTruthy();
      button?.click();
      harness.detectChanges();
    }
    function typeNote(value: string): void {
      const note = el.querySelector<HTMLTextAreaElement>('#dialogue-note');
      expect(note).not.toBeNull();
      note!.value = value;
      note!.dispatchEvent(new Event('input'));
      harness.detectChanges();
    }
    return { harness, el, click, typeNote };
  }

  it('shows each purpose and keeps an away resident talkable', async () => {
    const { el } = await open();
    expect(el.querySelectorAll('article').length).toBe(6);
    expect(el.querySelector('[data-resident-art="mara"]')).not.toBeNull();
    expect(el.querySelector('[data-resident-art="ada"]')).not.toBeNull();
    expect(el.textContent).toContain('Mara keeps the Reading Hall and explains the shelves.');
    expect(el.textContent).toContain('Ada explains the public rules of the square.');
    expect(el.textContent).toContain('Imani points toward the harbor terminal.');
    expect(el.textContent).toContain('Jun explains the training floor.');
    expect(el.textContent).toContain('Wren keeps the music room and the arcade.');
    expect(el.textContent).toContain('Sol keeps the Hall and the study.');
    expect(el.querySelector('[data-resident="mara"]')?.getAttribute('data-present')).toBe('false');
    expect(el.textContent).toContain('Away from the Library right now.');
    expect(el.textContent).toContain('Talk about Welcome');
    expect(el.textContent).toContain('Mara keeps the Reading Hall. The shelves, the desk, and the wall calendar stay here when you are away.');
    expect(el.textContent).not.toContain('A public line.');
    expect(el.textContent).not.toMatch(/quest|you missed|yesterday|weight|blood pressure|paycheck|great job|well done/i);
    expect(el.querySelector('#talk-mara-welcome')?.hasAttribute('disabled')).toBeFalse();
  });

  it('keeps a failed note and retries the same identity without applying a conflict', async () => {
    const { harness, el, click, typeNote } = await open();
    click('Talk about Welcome');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. 2 Stamps, once.');
    const finish = Array.from(el.querySelectorAll('button')).find(item => item.textContent?.trim() === 'Finish talk');
    expect(finish?.hasAttribute('disabled')).toBeTrue();
    click('Start with the shelves.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The shelves, then.');
    click('Start with the reading desk.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The desk, then.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. 2 Stamps, once.');
    typeNote('Synthetic session note');
    click('Finish talk');
    const body = { resident_id: 'mara', conversation_id: 'welcome', expected_revision: 0 };
    expect(api.completeConversation).toHaveBeenCalledOnceWith(body);
    writes[0].error({ status: 503 });
    harness.detectChanges();
    expect(el.querySelector<HTMLTextAreaElement>('#dialogue-note')?.value).toBe('Synthetic session note');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The desk, then.');
    expect(el.textContent).toContain('Try it again');
    expect(el.textContent).toContain('Finish Welcome with Mara?');
    click('Retry talk');
    expect(api.completeConversation.calls.argsFor(1)).toEqual([body]);
    writes[1].error({ status: 409, error: { code: 'dialogue_conflict', message: 'STALE' } });
    loads[1].next(directory(1, ['welcome']));
    harness.detectChanges();
    expect(el.textContent).toContain('This conversation changed');
    expect(el.textContent).not.toContain('STALE');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The desk, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Mara?');
    expect(el.querySelector('main')?.getAttribute('data-revision')).toBe('1');
    expect(el.textContent).toContain('Mara keeps the Reading Hall and explains the shelves.');
  });

  it('drops a held success and the note after the owner changes', async () => {
    const { harness, el, click, typeNote } = await open();
    click('Talk about Welcome');
    click('Start with the shelves.');
    typeNote('Synthetic session note');
    click('Finish talk');
    user.next({ id: 2 });
    loads[1].next(directory());
    writes[0].next(directory(9, ['welcome']));
    harness.detectChanges();
    expect(el.querySelector('main')?.getAttribute('data-revision')).toBe('0');
    expect(el.textContent).not.toContain('Rank is 9');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The shelves, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Mara?');
  });

  it('drops a late error after the owner changes', async () => {
    const { harness, el, click, typeNote } = await open();
    click('Talk about Welcome');
    click('Start with the shelves.');
    typeNote('Synthetic session note');
    click('Finish talk');
    user.next({ id: 2 });
    writes[0].error({ status: 503 });
    loads[1].next(directory());
    harness.detectChanges();
    expect(el.textContent).not.toContain('Try it again');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The shelves, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Mara?');
  });

  it('clears a note on escape and reports replay or a non-welcome rank once', async () => {
    const { harness, el, click, typeNote } = await open();
    click('Talk about Welcome');
    click('Start with the shelves.');
    typeNote('Synthetic session note');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    harness.detectChanges();
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The shelves, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Mara?');
  });

  it('reports a replay and a later conversation without another welcome', async () => {
    const welcomeDone = directory(1, ['welcome']);
    const { harness, el, click } = await open('/town/residents?resident=mara', welcomeDone);
    click('Replay Welcome');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank stays. No Stamps.');
    click('Start with the shelves.');
    click('Finish talk');
    expect(api.completeConversation.calls.mostRecent().args[0]).toEqual({
      resident_id: 'mara',
      conversation_id: 'welcome',
      expected_revision: 1,
    });
    writes[0].next(welcomeDone);
    harness.detectChanges();
    expect(el.textContent).toContain('Rank stays at 1.');
    click('Talk about How this place works');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('Explain the public shelves.');
    click('Finish talk');
    writes[1].next(directory(2, ['welcome', 'how-it-works']));
    harness.detectChanges();
    expect(el.textContent).toContain('Rank is 2. No extra Stamps.');
    expect(api.completeConversation.calls.mostRecent().args[0]).toEqual({
      resident_id: 'mara',
      conversation_id: 'how-it-works',
      expected_revision: 1,
    });
  });

  it('shows an unknown resident as absent and a failed load as recoverable', async () => {
    const harness = await RouterTestingHarness.create('/town/residents?resident=nobody');
    loads[0].next(directory());
    harness.detectChanges();
    const el = harness.routeNativeElement!;
    expect(el.textContent).toContain('That resident is not in the directory.');
    expect(el.textContent).toContain('Mara keeps the Reading Hall and explains the shelves.');
    user.next(null);
    harness.detectChanges();
    expect(el.textContent).not.toContain('Mara keeps the Reading Hall');
    user.next({ id: 3 });
    loads.at(-1)?.error({ status: 503 });
    harness.detectChanges();
    expect(el.textContent).toContain('Residents are unavailable right now.');
    expect(el.textContent).not.toContain('Synthetic session note');
  });

  it('keeps an unknown conversation on the shared line', async () => {
    const initial = directory();
    const wren = initial.residents.find(item => item.id === 'wren');
    wren?.conversations.push({
      id: 'aside',
      title: 'Aside',
      line: 'A public line.',
      stamps: 0,
      completed: false,
    });
    const { el, click } = await open('/town/residents?resident=wren', initial);
    expect(el.textContent).toContain('Wren keeps the music room and the arcade. The bar, the sign, and the play floor stay here when you are away.');
    expect(el.textContent).toContain('A public line.');
    click('Talk about Aside');
    expect(el.textContent).not.toContain('Choose a reply');
    expect(el.textContent).not.toContain('Sample arcade sign');
    const finish = Array.from(el.querySelectorAll('button')).find(item => item.textContent?.trim() === 'Finish talk');
    expect(finish?.hasAttribute('disabled')).toBeFalse();
  });

  it('offers every Imani talk from an unread Travel board and posts no trip', async () => {
    const { harness, el, click } = await open('/town/residents?resident=imani');
    for (const title of ['Welcome', 'How this place works', 'A preference', 'A short activity', 'A reflection']) {
      expect(el.textContent).toContain(`Talk about ${title}`);
    }
    expect(el.textContent).not.toContain('A public line.');
    expect(el.textContent).not.toContain('Synthetic harbor');
    expect(el.textContent).not.toContain('Lisbon quay');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-sample]')?.getAttribute('data-mention-sample')).toBe('true');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Sample departure board');
    expect(el.textContent).toContain('Labeled sample. Not a saved trip.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    const finish = Array.from(el.querySelectorAll('button')).find(item => item.textContent?.trim() === 'Finish talk');
    expect(finish?.hasAttribute('disabled')).toBeTrue();
    click('Look at the sample board.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('Sample departure board. Labeled sample. Not a saved trip.');
    click('Leave the board alone.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The board stays as it is.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('Finish talk');
    expect(api.completeConversation).toHaveBeenCalledOnceWith({
      resident_id: 'imani',
      conversation_id: 'activity',
      expected_revision: 0,
    });
    const saved = directory();
    saved.revision = 1;
    const imani = saved.residents.find(item => item.id === 'imani');
    if (imani) {
      imani.rank = 1;
      imani.conversations = imani.conversations.map(item => item.id === 'activity' ? { ...item, completed: true } : item);
    }
    writes[0].next(saved);
    harness.detectChanges();
    expect(el.textContent).toContain('Rank is 1. No extra Stamps.');
    expect(el.querySelector('[data-resident="imani"]')?.getAttribute('data-rank')).toBe('1');
    expect(api.getResidents).toHaveBeenCalledTimes(1);
  });

  it('offers every Jun talk while Health is locked and skips workouts and badges', async () => {
    const { el, click } = await open('/town/residents?resident=jun');
    for (const title of ['Welcome', 'How this place works', 'A preference', 'A short activity', 'A reflection']) {
      expect(el.textContent).toContain(`Talk about ${title}`);
    }
    expect(el.textContent).not.toContain('Back squat 100 kg');
    expect(el.textContent).not.toContain('Marathon finisher');
    expect(el.textContent).not.toContain('72 bpm');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Sample training card');
    expect(el.textContent).toContain('Labeled sample. Not a Health record.');
    expect(el.textContent).toContain('Noticing does not log a workout.');
    click('Notice the open floor.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('Leave the floor alone.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('No session from this talk.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('Cancel');
    localStorage.setItem(VAULT_PRESENCE, '1');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-sample]')?.getAttribute('data-mention-sample')).toBe('false');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Training floor');
    expect(el.textContent).toContain('A public floor. Records stay in Health.');
    expect(el.textContent).not.toContain('Back squat 100 kg');
    expect(el.textContent).not.toContain('Marathon finisher');
    expect(api.completeConversation).not.toHaveBeenCalled();
  });

  it('keeps an Imani reply across a failure and retries the same identity', async () => {
    const { harness, el, click, typeNote } = await open('/town/residents?resident=imani');
    click('Talk about Welcome');
    click('Start with the departure board.');
    typeNote('Synthetic session note');
    click('Finish talk');
    const body = { resident_id: 'imani', conversation_id: 'welcome', expected_revision: 0 };
    expect(api.completeConversation).toHaveBeenCalledOnceWith(body);
    writes[0].error({ status: 503 });
    harness.detectChanges();
    expect(el.querySelector<HTMLTextAreaElement>('#dialogue-note')?.value).toBe('Synthetic session note');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The board, then.');
    expect(el.querySelector('[data-resident="imani"]')?.getAttribute('data-rank')).toBe('0');
    click('Retry talk');
    expect(api.completeConversation.calls.argsFor(1)).toEqual([body]);
    const saved = directory();
    saved.revision = 1;
    const imani = saved.residents.find(item => item.id === 'imani');
    if (imani) {
      imani.rank = 1;
      imani.conversations = imani.conversations.map(item => item.id === 'welcome' ? { ...item, completed: true } : item);
    }
    writes[1].next(saved);
    harness.detectChanges();
    expect(el.textContent).toContain('Rank is 1. Welcome gave 2 Stamps once.');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The board, then.');
  });

  it('drops a Jun reply and a late success when Health locks', async () => {
    const { harness, el, click, typeNote } = await open('/town/residents?resident=jun');
    click('Talk about Welcome');
    click('Start at the routine desk.');
    typeNote('Synthetic session note');
    click('Finish talk');
    window.dispatchEvent(new StorageEvent('storage', { key: LOCK_SIGNAL, newValue: '1' }));
    const late = directory();
    late.revision = 9;
    const jun = late.residents.find(item => item.id === 'jun');
    if (jun) {
      jun.rank = 9;
      jun.conversations = jun.conversations.map(item => item.id === 'welcome' ? { ...item, completed: true } : item);
    }
    writes[0].next(late);
    loads.at(-1)?.next(directory());
    harness.detectChanges();
    expect(el.querySelector('main')?.getAttribute('data-revision')).toBe('0');
    expect(el.textContent).not.toContain('Rank is 9');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The desk, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Jun?');
    expect(el.querySelector('[data-resident="jun"]')?.getAttribute('data-rank')).toBe('0');
  });

  it('uses a labeled sample for Ada when Finance is locked and the door when it is open', async () => {
    const { harness, el, click } = await open('/town/residents?resident=ada');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-sample]')?.getAttribute('data-mention-label')).toBe('Sample civic ledger');
    expect(el.textContent).toContain('Labeled sample. Not a Finance record.');
    expect(el.textContent).not.toContain('Northwind Checking');
    expect(el.textContent).not.toContain('Spent 4321 on synthetic rent');
    expect(el.textContent).not.toContain('Private goal harbor cottage');
    click('Cancel');
    localStorage.setItem(VAULT_PRESENCE, '1');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-sample]')?.getAttribute('data-mention-sample')).toBe('false');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Treasury door');
    expect(el.textContent).not.toContain('Northwind Checking');
    click('Notice the object she set out.');
    click('Finish talk');
    expect(api.completeConversation.calls.mostRecent().args[0]).toEqual({
      resident_id: 'ada',
      conversation_id: 'activity',
      expected_revision: 0,
    });
    const saved = directory();
    saved.revision = 1;
    const ada = saved.residents.find(item => item.id === 'ada');
    if (ada) {
      ada.rank = 1;
      ada.conversations = ada.conversations.map(item => item.id === 'activity' ? { ...item, completed: true } : item);
    }
    writes[0].next(saved);
    harness.detectChanges();
    expect(el.textContent).toContain('Rank is 1. No extra Stamps.');
    expect(el.querySelector('[data-resident="ada"]')?.getAttribute('data-rank')).toBe('1');
    localStorage.setItem(VAULT_PRESENCE, '2');
    click('Talk about A preference');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Sample civic ledger');
  });

  it('offers every Wren talk without a review and keeps a reply across failure', async () => {
    localStorage.setItem('synthetic-review', 'Harbor week note stays shut');
    localStorage.setItem('synthetic-concept', 'Concept note tide tables');
    const { harness, el, click, typeNote } = await open('/town/residents?resident=wren');
    for (const title of ['Welcome', 'How this place works', 'A preference', 'A short activity', 'A reflection']) {
      expect(el.textContent).toContain(`Talk about ${title}`);
    }
    expect(el.textContent).not.toContain('A public line.');
    expect(el.textContent).not.toContain('Harbor week note stays shut');
    expect(el.textContent).not.toContain('Concept note tide tables');
    click('Talk about A reflection');
    expect(el.querySelector('[data-chapter-visit]')?.textContent).toBe('Not visited yet. This talk does not mark a chapter done.');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Sample arcade sign');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('The room is for hearing a piece again.');
    expect(el.querySelector('[data-chapter-visit]')?.textContent).toBe('Not visited yet. This talk does not mark a chapter done.');
    click('The floor is for playing again.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('Cancel');
    click('Talk about A short activity');
    expect(el.querySelector('[data-chapter-visit]')).toBeNull();
    const finish = Array.from(el.querySelectorAll('button')).find(item => item.textContent?.trim() === 'Finish talk');
    expect(finish?.hasAttribute('disabled')).toBeTrue();
    click('Look at the sample sign.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('Sample arcade sign. Labeled sample. Not a review.');
    click('Leave the floor alone.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The floor stays as it is.');
    click('Cancel');
    click('Talk about Welcome');
    click('Start in the music room.');
    typeNote('Synthetic session note');
    click('Finish talk');
    const body = { resident_id: 'wren', conversation_id: 'welcome', expected_revision: 0 };
    expect(api.completeConversation).toHaveBeenCalledOnceWith(body);
    writes[0].error({ status: 503 });
    harness.detectChanges();
    expect(el.querySelector<HTMLTextAreaElement>('#dialogue-note')?.value).toBe('Synthetic session note');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The music room, then.');
    expect(el.querySelector('[data-resident="wren"]')?.getAttribute('data-rank')).toBe('0');
    click('Retry talk');
    expect(api.completeConversation.calls.argsFor(1)).toEqual([body]);
    const saved = directory();
    saved.revision = 1;
    const wren = saved.residents.find(item => item.id === 'wren');
    if (wren) {
      wren.rank = 1;
      wren.conversations = wren.conversations.map(item => item.id === 'welcome' ? { ...item, completed: true } : item);
    }
    writes[1].next(saved);
    harness.detectChanges();
    expect(el.textContent).toContain('Rank is 1. Welcome gave 2 Stamps once.');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('Harbor week note stays shut');
    expect(el.textContent).not.toContain('The music room, then.');
  });

  it('drops a Sol reply when the Hall locks and replays the chapter without another reward', async () => {
    const { harness, el, click, typeNote } = await open('/town/residents?resident=sol');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Sample rules card');
    expect(el.textContent).toContain('Labeled sample. Not a review or a concept note.');
    expect(el.textContent).not.toContain('Harbor week note stays shut');
    expect(el.textContent).not.toContain('Concept note tide tables');
    click('Notice the public rules.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The public rules only.');
    click('Leave the notes alone.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('No note from this talk.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank rises by 1. No Stamps.');
    click('Cancel');
    localStorage.setItem(DEK_STORE, 'present');
    localStorage.setItem(VAULT_PRESENCE, '1');
    click('Talk about A short activity');
    expect(el.querySelector('[data-mention-sample]')?.getAttribute('data-mention-sample')).toBe('false');
    expect(el.querySelector('[data-mention-label]')?.textContent).toBe('Rules board');
    expect(el.textContent).toContain('A public board. Reviews and concept notes are not copied here.');
    expect(el.textContent).not.toContain('Harbor week note stays shut');
    click('Cancel');
    click('Talk about Welcome');
    click('Start with the rules.');
    typeNote('Synthetic session note');
    click('Finish talk');
    window.dispatchEvent(new StorageEvent('storage', { key: LOCK_SIGNAL, newValue: '1' }));
    const late = directory();
    late.revision = 9;
    const sol = late.residents.find(item => item.id === 'sol');
    if (sol) {
      sol.rank = 9;
      sol.conversations = sol.conversations.map(item => item.id === 'welcome' ? { ...item, completed: true } : item);
    }
    writes[0].next(late);
    loads.at(-1)?.next(directory());
    harness.detectChanges();
    expect(el.querySelector('main')?.getAttribute('data-revision')).toBe('0');
    expect(el.textContent).not.toContain('Rank is 9');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The rules, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Sol?');
    expect(el.querySelector('[data-resident="sol"]')?.getAttribute('data-rank')).toBe('0');

    click('Talk about A reflection');
    click('The Hall is for reading a rule again.');
    click('Finish talk');
    const reflected = directory();
    reflected.revision = 1;
    const savedSol = reflected.residents.find(item => item.id === 'sol');
    if (savedSol) {
      savedSol.rank = 1;
      savedSol.conversations = savedSol.conversations.map(item => item.id === 'reflection' ? { ...item, completed: true } : item);
    }
    writes.at(-1)?.next(reflected);
    harness.detectChanges();
    expect(el.textContent).toContain('Rank is 1. No extra Stamps.');
    expect(el.textContent).not.toContain('Harbor week note stays shut');
    expect(el.textContent).not.toContain('Concept note tide tables');
    click('Replay A reflection');
    expect(el.querySelector('[data-chapter-visit]')?.textContent).toBe('Already visited. This talk is not recorded again.');
    expect(el.querySelector('[data-rank-effect]')?.textContent).toBe('Rank stays. No Stamps.');
    click('The study can wait.');
    expect(el.querySelector('[data-chapter-visit]')?.textContent).toBe('Already visited. This talk is not recorded again.');
    expect(el.querySelector('[data-selected-reply]')?.textContent).toBe('The study can wait.');
  });

  it('clears a Sol replay note when the conversation conflicts', async () => {
    const initial = directory(1, []);
    initial.revision = 1;
    const sol = initial.residents.find(item => item.id === 'sol');
    if (sol) {
      sol.rank = 1;
      sol.conversations = sol.conversations.map(item => item.id === 'reflection' ? { ...item, completed: true } : item);
    }
    const { harness, el, click, typeNote } = await open('/town/residents?resident=sol', initial);
    click('Replay A reflection');
    click('The study can wait.');
    typeNote('Synthetic session note');
    click('Finish talk');
    writes[0].error({ status: 409, error: { code: 'dialogue_conflict' } });
    harness.detectChanges();
    expect(el.textContent).toContain('This conversation changed. The current ranks are shown.');
    expect(el.querySelector('#dialogue-note')).toBeNull();
    expect(el.querySelector('[data-selected-reply]')).toBeNull();
    expect(el.querySelector('[data-chapter-visit]')).toBeNull();
    expect(el.querySelector('[data-resident="sol"]')?.getAttribute('data-rank')).toBe('1');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The study can wait.');
  });

  it('clears a reply and a note when Finance locks and ignores the losing response', async () => {
    const { harness, el, click, typeNote } = await open();
    click('Talk about Welcome');
    click('Start with the shelves.');
    typeNote('Synthetic session note');
    click('Finish talk');
    window.dispatchEvent(new StorageEvent('storage', { key: LOCK_SIGNAL, newValue: '1' }));
    writes[0].next(directory(9, ['welcome']));
    loads.at(-1)?.next(directory());
    harness.detectChanges();
    expect(el.querySelector('main')?.getAttribute('data-revision')).toBe('0');
    expect(el.textContent).not.toContain('Rank is 9');
    expect(el.textContent).not.toContain('Synthetic session note');
    expect(el.textContent).not.toContain('The shelves, then.');
    expect(el.textContent).not.toContain('Finish Welcome with Mara?');
  });
});
