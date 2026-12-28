import { By } from '@angular/platform-browser';
import { Component } from '@angular/core';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { NavigationEnd,Router,provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject,Subject,of } from 'rxjs';
import { UiButtonComponent } from '@vivek/ui';
import { SessionService } from './platform/session.service';
import { FinanceLockService } from '../../../finance/frontend/src/public-api';
import { PrivateLayoutComponent } from './private-layout.component';

const financeLock = { provide: FinanceLockService, useValue: { lockNow: async () => undefined } };

@Component({standalone: true, template: '<input aria-label="Shortcut typing"><div contenteditable="true" aria-label="Editable note"></div>'})
class ShortcutPageComponent {
  onWorkspaceShortcut = jasmine.createSpy('onWorkspaceShortcut');
}

@Component({standalone: true, template: '<input aria-label="Private draft" value="">'})
class PrivateDraftComponent {}

@Component({
  standalone: true,
  template: `<form>
    <input aria-label="Vehicle name">
    <button type="button" (click)="cancelled = cancelled + 1">Cancel</button>
    <button type="submit">Save vehicle</button>
  </form>`,
})
class EditingFormComponent {
  cancelled = 0;
}

@Component({
  standalone: true,
  imports: [UiButtonComponent],
  template: `<form>
    <input id="garage-reading-value" aria-label="Odometer">
    <div class="garage-actions garage-actions--commit">
      <ui-button variant="secondary" type="button" (clicked)="cancelled = cancelled + 1">Cancel</ui-button>
      <ui-button variant="primary" type="submit">Save reading</ui-button>
    </div>
  </form>`,
})
class UiButtonEditingFormComponent {
  cancelled = 0;
}

describe('Shared private shell', () => {
  it('destroys a mounted private draft when the signed-in identity changes', async () => {
    const users = new BehaviorSubject({id: 1, display_name: 'Ada'});
    const session = {currentUser: users.value, user$: users.asObservable(), isAdmin: () => false, logout: () => undefined};
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: '', component: PrivateLayoutComponent, children: [{path: 'travel', component: PrivateDraftComponent}]}]),
      {provide: SessionService, useValue: session},
      financeLock,
    ]});
    const harness = await RouterTestingHarness.create('/travel');
    const first = harness.routeNativeElement?.querySelector('input[aria-label="Private draft"]') as HTMLInputElement;
    first.value = 'Private information from Ada';
    session.currentUser = {id: 2, display_name: 'Bea'};
    users.next(session.currentUser);
    harness.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/travel');
    harness.detectChanges();
    const next = harness.routeNativeElement?.querySelector('input[aria-label="Private draft"]') as HTMLInputElement;
    expect(next).not.toBe(first);
    expect(next.value).toBe('');
  });
  async function render(admin = false, events?: Subject<NavigationEnd>) {
    const session = {
      currentUser: { id: 1, display_name: 'Ada' },
      user$: of({ id: 1, display_name: 'Ada' }),
      isAdmin: () => admin,
      logout: jasmine.createSpy('logout'),
    };
    await TestBed.configureTestingModule({
      imports: [PrivateLayoutComponent],
      providers: [provideRouter([]), { provide: SessionService, useValue: session }, financeLock],
    }).compileComponents();
    if (events) spyOnProperty(TestBed.inject(Router), 'events', 'get').and.returnValue(events);
    const fixture = TestBed.createComponent(PrivateLayoutComponent);
    fixture.detectChanges();
    return { fixture, session };
  }

  it('delegates page shortcuts once and guards typing, modifiers, repeats and open dialogs', async () => {
    const users = new BehaviorSubject({id: 1});
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: '', component: PrivateLayoutComponent, children: [{path: 'hub', component: ShortcutPageComponent}]}]),
      {provide: SessionService, useValue: {currentUser: users.value, user$: users, isAdmin: () => false}},
      financeLock,
    ]});
    const harness = await RouterTestingHarness.create('/hub');
    const shell = harness.routeDebugElement!.componentInstance as PrivateLayoutComponent;
    const command = harness.routeDebugElement!.query(By.directive(ShortcutPageComponent)).componentInstance as ShortcutPageComponent;
    const send = (target: Element | Document, options: KeyboardEventInit = {}) => target.dispatchEvent(new KeyboardEvent('keydown', {key: 'n', bubbles: true, ...options}));
    send(document);
    expect(command.onWorkspaceShortcut).toHaveBeenCalledTimes(1);
    send(harness.routeNativeElement!.querySelector('input')!);
    send(harness.routeNativeElement!.querySelector('[contenteditable]')!);
    for (const options of [{ctrlKey: true}, {metaKey: true}, {altKey: true}, {repeat: true}]) send(document, options);
    const modal = document.createElement('div'); modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); document.body.append(modal);
    send(document); modal.remove();
    expect(command.onWorkspaceShortcut).toHaveBeenCalledTimes(1);
    const open = spyOn(shell, 'openSearch');
    send(harness.routeNativeElement!.querySelector('input')!, {key: 'k', ctrlKey: true});
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('updates the next Tab target immediately and drops the picker choice on Escape', async () => {
    const { fixture } = await render();
    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector<HTMLButtonElement>('.app-switcher__toggle')!;
    const firstSection = () => root.querySelector<HTMLAnchorElement>('.app-switcher__sections a');
    toggle.click();
    expect(firstSection()?.getAttribute('href')).toBe('/hub/agenda');
    const picker = root.querySelector('select')!;
    picker.focus();
    picker.value = 'Media';
    picker.dispatchEvent(new Event('change'));
    expect(document.activeElement).toBe(picker);
    expect(firstSection()?.getAttribute('href')).toBe('/media/library');
    picker.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(firstSection()).toBeNull();
    expect(document.activeElement).toBe(toggle);
    toggle.click();
    expect(firstSection()?.getAttribute('href')).toBe('/hub/agenda');
  });

  it('falls back to the workspace if the route never renders a main heading', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const workspace = fixture!.nativeElement.querySelector('#workspace-content') as HTMLElement;
    let elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    const warning = spyOn(console, 'warn');
    events.next(new NavigationEnd(1, '/travel', '/travel'));
    flushMicrotasks();
    elapsed = 400;
    tick(400);
    expect(document.activeElement).toBe(workspace);
    expect(warning).toHaveBeenCalledWith('No main h1 to focus after navigation to /travel');
  }));

  it('keeps focus on a status chosen by the new page before the heading tick', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const main = document.createElement('main');
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    main.append(document.createElement('h1'), status);
    fixture!.nativeElement.querySelector('#workspace-content').append(main);
    const url = '/town/keepsakes?object=removed';
    events.next(new NavigationEnd(1, url, url));
    status.focus();
    tick(400);
    expect(document.activeElement).toBe(status);
  }));

  it('lets the skip link and its target keep focus when a heading arrives late', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const url = '/travel/trips/42?view=map#day-2';
    spyOnProperty(TestBed.inject(Router), 'url', 'get').and.returnValue(url);
    events.next(new NavigationEnd(1, url, url));
    fixture!.detectChanges();
    flushMicrotasks();
    const skip = fixture!.nativeElement.querySelector('.skip-link') as HTMLAnchorElement;
    const workspace = fixture!.nativeElement.querySelector('#workspace-content') as HTMLElement;
    expect(skip.getAttribute('href')).toBe('/travel/trips/42?view=map#workspace-content');
    skip.focus();
    const main = document.createElement('main');
    main.append(document.createElement('h1'));
    workspace.append(main);
    tick(16);
    expect(document.activeElement).toBe(skip);
    skip.click();
    tick(400);
    expect(document.activeElement).toBe(workspace);
  }));

  it('leaves a focused shell menu toggle alone while heading arrival is pending', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const workspace = fixture!.nativeElement.querySelector('#workspace-content') as HTMLElement;
    const main = document.createElement('main');
    const heading = document.createElement('h1');
    heading.textContent = 'Trips';
    main.append(heading);
    workspace.append(main);
    let elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    events.next(new NavigationEnd(1, '/travel', '/travel'));
    flushMicrotasks();
    const toggle = fixture!.nativeElement.querySelector('.app-switcher__toggle') as HTMLButtonElement;
    const account = fixture!.nativeElement.querySelector('.user-menu-toggle button') as HTMLButtonElement;
    toggle.focus();
    elapsed = 20;
    tick(20);
    expect(document.activeElement).toBe(toggle);
    toggle.click();
    fixture!.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    elapsed = 400;
    tick(400);
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    events.next(new NavigationEnd(2, '/finance', '/finance'));
    flushMicrotasks();
    account.focus();
    elapsed = 420;
    tick(20);
    expect(document.activeElement).toBe(account);
    expect(account.getAttribute('aria-expanded')).not.toBe('true');
    main.remove();
  }));

  it('moves focus from the app switcher to the arrived heading', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const workspace = fixture!.nativeElement.querySelector('#workspace-content') as HTMLElement;
    const main = document.createElement('main');
    const heading = document.createElement('h1');
    heading.textContent = 'Books';
    main.append(heading);
    workspace.append(main);
    const elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    const toggle = fixture!.nativeElement.querySelector('.app-switcher__toggle') as HTMLButtonElement;
    toggle.focus();
    events.next(new NavigationEnd(1, '/media/library', '/media/library'));
    flushMicrotasks();
    tick(0);
    expect(document.activeElement).toBe(heading);
    toggle.focus();
    tick(0);
    expect(document.activeElement).toBe(toggle);
    main.remove();
  }));

  it('moves focus to the arrived heading while shell menus stay idle', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const workspace = fixture!.nativeElement.querySelector('#workspace-content') as HTMLElement;
    const main = document.createElement('main');
    const heading = document.createElement('h1');
    heading.textContent = 'Trips';
    main.append(heading);
    workspace.append(main);
    const elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    events.next(new NavigationEnd(1, '/travel', '/travel'));
    flushMicrotasks();
    tick(0);
    expect(document.activeElement).toBe(heading);
    main.remove();
  }));

  it('does not let a pending arrival tick steal a settings-nav link', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const workspace = fixture!.nativeElement.querySelector('#workspace-content') as HTMLElement;
    const main = document.createElement('main');
    const nav = document.createElement('nav');
    nav.className = 'settings-nav';
    const account = document.createElement('a');
    account.href = '/settings/account';
    account.textContent = 'Account';
    nav.append(account);
    workspace.append(main, nav);
    let elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    events.next(new NavigationEnd(1, '/settings', '/settings'));
    flushMicrotasks();
    account.focus();
    const heading = document.createElement('h1');
    heading.textContent = 'Settings';
    main.append(heading);
    elapsed = 16;
    tick(16);
    expect(document.activeElement).toBe(account);
    elapsed = 200;
    tick(200);
    expect(document.activeElement).toBe(account);
    heading.remove();
    events.next(new NavigationEnd(2, '/settings/account', '/settings/account'));
    flushMicrotasks();
    expect(document.activeElement).toBe(account);
    const section = document.createElement('h1');
    section.textContent = 'Account';
    main.append(section);
    elapsed = 216;
    tick(16);
    expect(document.activeElement).toBe(section);
    account.focus();
    elapsed = 232;
    tick(16);
    expect(document.activeElement).toBe(account);
    section.remove();
    account.focus();
    events.next(new NavigationEnd(3, '/settings/game', '/settings/game'));
    flushMicrotasks();
    const game = document.createElement('h1');
    game.textContent = 'Game';
    main.append(game);
    elapsed = 248;
    tick(16);
    expect(document.activeElement).toBe(game);
    account.focus();
    elapsed = 400;
    tick(160);
    expect(document.activeElement).toBe(account);
    main.remove();
    nav.remove();
  }));

  it('cancels pending heading focus when the shell is destroyed', fakeAsync(() => {
    const events = new Subject<NavigationEnd>();
    let fixture: ReturnType<typeof TestBed.createComponent<PrivateLayoutComponent>> | undefined;
    render(false, events).then(result => { fixture = result.fixture; });
    flushMicrotasks();
    const warn = spyOn(console, 'warn');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    let elapsed = 0;
    spyOn(performance, 'now').and.callFake(() => elapsed);
    events.next(new NavigationEnd(1, '/travel', '/travel'));
    flushMicrotasks();
    fixture!.destroy();
    elapsed = 500;
    tick(500);
    expect(warn).not.toHaveBeenCalled();
  }));

  it('shows administration only for an administrator and signs out through the suite session', async () => {
    const { fixture, session } = await render(true);
    fixture.nativeElement.querySelector('.user-menu-toggle button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/hub/admin"]')).not.toBeNull();
    [...fixture.nativeElement.querySelectorAll('#user-dropdown button')].find((node: HTMLButtonElement) => node.textContent?.trim() === 'Sign out')!.click();
    expect(session.logout).toHaveBeenCalledTimes(1);
  });

  async function renderSignedOut(url: string) {
    const session = {
      currentUser: null,
      user$: of(null),
      isAdmin: () => false,
      logout: jasmine.createSpy('logout'),
    };
    await TestBed.configureTestingModule({
      imports: [PrivateLayoutComponent],
      providers: [provideRouter([]), { provide: SessionService, useValue: session }, financeLock],
    }).compileComponents();
    spyOnProperty(TestBed.inject(Router), 'url', 'get').and.returnValue(url);
    const fixture = TestBed.createComponent(PrivateLayoutComponent);
    fixture.detectChanges();
    return { fixture, session };
  }
  it('renders the shared session-ended state with the current page as the sign-in return', async () => {
    const { fixture } = await renderSignedOut('/travel/trips/42?view=map#day-2');
    const main = fixture.nativeElement.querySelector('#workspace-content main') as HTMLElement | null;
    expect(main).not.toBeNull();
    expect(main!.querySelector('h1')?.textContent?.trim()).toBe('Your session ended');
    const banner = main!.querySelector('[role="status"]') as HTMLElement | null;
    expect(banner).not.toBeNull();
    expect(banner!.textContent).toContain('Your session ended. Sign in again to see your apps.');
    const signIn = main!.querySelector('a') as HTMLAnchorElement | null;
    expect(signIn).not.toBeNull();
    const href = new URL(signIn!.href);
    expect(href.pathname).toBe('/auth/login');
    expect(href.searchParams.get('next')).toBe('/travel/trips/42?view=map#day-2');
  });
  it('falls back to the Hub when the current URL is an auth page', async () => {
    const { fixture } = await renderSignedOut('/auth/login');
    expect(fixture.componentInstance.sessionEndedNext).toBe('/hub');
  });

  it('omits a second Hub label and shows a distinct section', async () => {
    const users = new BehaviorSubject({id: 1, display_name: 'Ada'});
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: '', component: PrivateLayoutComponent, children: [
        {path: 'hub', children: [{path: '', children: []}, {path: 'agenda', children: []}]},
      ]}]),
      {provide: SessionService, useValue: {currentUser: users.value, user$: users.asObservable(), isAdmin: () => false, logout: () => undefined}},
      financeLock,
    ]});
    const harness = await RouterTestingHarness.create('/hub');
    const root = harness.routeNativeElement as HTMLElement;
    const current = [...root.querySelectorAll('.app-switcher__overview a')].find(node => node.textContent?.trim() === 'Hub');
    expect(current?.classList.contains('is-current')).toBeTrue();
    expect(root.querySelector('.suite-section')).toBeNull();
    await TestBed.inject(Router).navigateByUrl('/hub/agenda');
    harness.detectChanges();
    expect(root.querySelector('.suite-section')?.textContent?.trim()).toBe('Agenda');
  });

  it('keeps the header switcher toggle and labels the phone destinations', async () => {
    const { fixture } = await render();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.app-switcher__toggle')).not.toBeNull();
    const dock = root.querySelector('.phone-dock') as HTMLElement;
    expect([...dock.querySelectorAll('a,button')].map(node => node.textContent?.trim())).toEqual([
      'Hub', 'Apps', 'Add', 'Find', 'Sections',
    ]);
    expect(fixture.componentInstance.apps.map(app => app.label)).toContain('Garage');
    expect(fixture.componentInstance.apps.find(app => app.label === 'Pixels')?.sections.map(item => item.label))
      .toEqual(['Day', 'Year', 'Life', 'Photos']);
    expect(fixture.componentInstance.apps.find(app => app.label === 'Pixels')?.destinations.map(item => item.label))
      .toEqual(['Day', 'Life', 'Photos']);
    (dock.querySelectorAll('button')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('#app-switcher-menu')).not.toBeNull();
    expect(fixture.componentInstance.phoneSheet()).toBe('apps');
    expect([...root.querySelectorAll('.app-switcher__primary a')].map(node => node.textContent?.trim()))
      .toContain('Garage');
    (dock.querySelectorAll('button')[3] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.phoneSheet()).toBe('sections');
  });

  it('replaces the phone dock with Cancel and the commit verb while a form is editing', async () => {
    const users = new BehaviorSubject({id: 1, display_name: 'Ada'});
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: '', component: PrivateLayoutComponent, children: [{path: 'garage', component: EditingFormComponent}]}]),
      {provide: SessionService, useValue: {currentUser: users.value, user$: users.asObservable(), isAdmin: () => false, logout: () => undefined}},
      financeLock,
    ]});
    const harness = await RouterTestingHarness.create('/garage');
    const root = harness.routeNativeElement as HTMLElement;
    const input = root.querySelector('input[aria-label="Vehicle name"]') as HTMLInputElement;
    input.value = 'Kept draft';
    input.focus();
    harness.detectChanges();
    const dock = root.querySelector('.phone-dock') as HTMLElement;
    expect(dock.getAttribute('aria-label')).toBe('Editing');
    expect([...dock.querySelectorAll('button')].map(node => node.textContent?.trim())).toEqual([
      'Cancel', 'Save vehicle',
    ]);
    expect(input.value).toBe('Kept draft');
    (dock.querySelector('button') as HTMLButtonElement).click();
    const page = harness.routeDebugElement!.query(By.directive(EditingFormComponent)).componentInstance as EditingFormComponent;
    expect(page.cancelled).toBe(1);
    expect(input.value).toBe('Kept draft');
  });

  it('replaces the phone dock when a ui-button form is focused and keeps the field mounted', async () => {
    const users = new BehaviorSubject({id: 1, display_name: 'Ada'});
    spyOn(window, 'matchMedia').and.callFake((query: string) => ({
      matches: query.includes('max-width: 759px'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList);
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: '', component: PrivateLayoutComponent, children: [{path: 'garage', component: UiButtonEditingFormComponent}]}]),
      {provide: SessionService, useValue: {currentUser: users.value, user$: users.asObservable(), isAdmin: () => false, logout: () => undefined}},
      financeLock,
    ]});
    const harness = await RouterTestingHarness.create('/garage');
    const root = harness.routeNativeElement as HTMLElement;
    const input = root.querySelector('#garage-reading-value') as HTMLInputElement;
    input.value = '12450';
    input.focus();
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    harness.detectChanges();
    const dock = root.querySelector('.phone-dock') as HTMLElement;
    expect(dock.getAttribute('aria-label')).toBe('Editing');
    expect(dock.classList.contains('is-editing')).toBeTrue();
    expect([...dock.querySelectorAll('button')].map(node => node.textContent?.trim())).toEqual([
      'Cancel', 'Save reading',
    ]);
    expect(input.value).toBe('12450');
    expect(root.querySelector('#garage-reading-value')).toBe(input);
    const cancel = root.querySelector('.garage-actions--commit button') as HTMLButtonElement;
    const commit = [...root.querySelectorAll('.garage-actions--commit button')].at(-1) as HTMLButtonElement;
    expect(cancel.tabIndex).toBe(-1);
    expect(commit.tabIndex).toBe(-1);
    expect(cancel.getAttribute('aria-hidden')).toBe('true');
    expect(commit.getAttribute('aria-hidden')).toBe('true');
    (dock.querySelector('button') as HTMLButtonElement).click();
    const page = harness.routeDebugElement!.query(By.directive(UiButtonEditingFormComponent)).componentInstance as UiButtonEditingFormComponent;
    expect(page.cancelled).toBe(1);
    expect(input.value).toBe('12450');
  });

  it('keeps visible desktop form Cancel and Save in tab order', async () => {
    const users = new BehaviorSubject({id: 1, display_name: 'Ada'});
    spyOn(window, 'matchMedia').and.callFake((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList);
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: '', component: PrivateLayoutComponent, children: [{path: 'garage', component: UiButtonEditingFormComponent}]}]),
      {provide: SessionService, useValue: {currentUser: users.value, user$: users.asObservable(), isAdmin: () => false, logout: () => undefined}},
      financeLock,
    ]});
    const harness = await RouterTestingHarness.create('/garage');
    const root = harness.routeNativeElement as HTMLElement;
    const input = root.querySelector('#garage-reading-value') as HTMLInputElement;
    input.focus();
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    harness.detectChanges();
    const cancel = root.querySelector('.garage-actions--commit button') as HTMLButtonElement;
    const commit = [...root.querySelectorAll('.garage-actions--commit button')].at(-1) as HTMLButtonElement;
    expect(cancel.tabIndex).not.toBe(-1);
    expect(commit.tabIndex).not.toBe(-1);
    expect(cancel.getAttribute('aria-hidden')).toBeNull();
    expect(commit.getAttribute('aria-hidden')).toBeNull();
  });

});
