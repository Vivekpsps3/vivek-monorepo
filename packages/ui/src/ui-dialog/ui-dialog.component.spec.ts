import { Component,signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { SESSION_CONTEXT, type SessionPort } from '../session-context';
import { UPDATE_NOTICE } from '../update-notice';
import { UiDialogComponent } from './ui-dialog.component';

@Component({
  standalone: true, imports: [UiDialogComponent],
  template: `<button id="background">Background</button>
    <ui-dialog [open]="first"><input id="first-field"><button>Done</button></ui-dialog>
    <ui-dialog [open]="second"><input id="second-field"><button>Done</button></ui-dialog>`,
})
class DialogHost { first = false; second = false; }

describe('Dialog background isolation', () => {

  it('returns to the original opener when an editor and its confirmation close together', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.detectChanges();
    const originalOverflow = document.body.style.overflow;
    const opener = fixture.nativeElement.querySelector('#background') as HTMLButtonElement;
    opener.focus();
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    await Promise.resolve();
    expect(document.activeElement?.id).toBe('first-field');
    fixture.componentInstance.second = true;
    fixture.detectChanges();
    await Promise.resolve();
    expect(document.activeElement?.id).toBe('second-field');
    fixture.componentInstance.first = false;
    fixture.componentInstance.second = false;
    fixture.detectChanges();
    await Promise.resolve();
    expect(document.activeElement).toBe(opener);
    expect(opener.inert).toBeFalse();
    expect(document.body.style.overflow).toBe(originalOverflow);
  });

  it('does not return focus outside a newly opened dialog', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('#background').focus();
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    await Promise.resolve();
    fixture.componentInstance.first = false;
    fixture.componentInstance.second = true;
    fixture.detectChanges();
    await Promise.resolve();
    expect(document.activeElement?.id).toBe('second-field');
  });

  it('dismisses an update from the active dialog without closing it or losing its draft', async () => {
    const visible = signal(true);
    await TestBed.configureTestingModule({
      imports: [DialogHost],
      providers: [{ provide: UPDATE_NOTICE, useValue: {
        noticeVisible: visible, updateAvailable: signal(true), dismissNotice: () => visible.set(false),
      } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    const field = fixture.nativeElement.querySelector('#first-field') as HTMLInputElement;
    field.value = 'Unsubmitted draft';
    fixture.nativeElement.querySelector('.ui-dialog-update button').click();
    fixture.detectChanges();
    expect(visible()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.ui-dialog-update')).toBeNull();
    expect(fixture.nativeElement.querySelector('#first-field')).toBe(field);
    expect(field.value).toBe('Unsubmitted draft');
    expect(fixture.nativeElement.querySelector('#background').inert).toBeTrue();
  });

  it('keeps the panel through exit, then unmounts, and a lock cut skips that wait', async () => {
    const { beginOverlayPrivacyCut, endOverlayPrivacyCut } = await import('../overlay-motion');
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    await Promise.resolve();
    fixture.componentInstance.first = false;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#background').inert).toBeFalse();
    beginOverlayPrivacyCut();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).toBeNull();
    endOverlayPrivacyCut();
  });

  it('resolves rapid open and close to the final closed state', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    fixture.componentInstance.first = false;
    fixture.detectChanges();
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    fixture.componentInstance.first = false;
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 160));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).toBeNull();
  });

  it('restores existing inert elements and releases the background when an open dialog is destroyed', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const outside = document.createElement('aside');
    outside.inert = true;
    document.body.append(outside);
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    fixture.destroy();
    expect(outside.inert).toBeTrue();
    outside.remove();
    expect(document.body.inert).toBeFalse();
  });

  it('keeps labels opaque and restores focus before exit unmounts', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.detectChanges();
    const opener = fixture.nativeElement.querySelector('#background') as HTMLButtonElement;
    opener.focus();
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    await Promise.resolve();
    fixture.componentInstance.first = false;
    fixture.detectChanges();
    await Promise.resolve();
    expect(document.activeElement).toBe(opener);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    const panel = fixture.nativeElement.querySelector('.ui-dialog-panel') as HTMLElement | null;
    if (panel) expect(getComputedStyle(panel).opacity).toBe('1');
    await new Promise(resolve => setTimeout(resolve, 150));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).toBeNull();
  });

  it('cuts immediately when lock starts and does not keep vault labels mounted', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    const { beginOverlayPrivacyCut, endOverlayPrivacyCut } = await import('../overlay-motion');
    beginOverlayPrivacyCut();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Done');
    endOverlayPrivacyCut();
  });

  it('resolves a rapid close and reopen to the open dialog', async () => {
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.detectChanges();
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    fixture.componentInstance.first = false;
    fixture.detectChanges();
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    await Promise.resolve();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement?.id).toBe('first-field');
    await new Promise(resolve => setTimeout(resolve, 150));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('unmounts immediately when motion is reduced', async () => {
    document.documentElement.setAttribute('data-motion', 'reduce');
    await TestBed.configureTestingModule({ imports: [DialogHost] }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    fixture.componentInstance.first = false;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).toBeNull();
    document.documentElement.removeAttribute('data-motion');
  });

  it('keeps a lock-exempt dialog mounted so search can drop Finance names in place', async () => {
    @Component({
      standalone: true,
      imports: [UiDialogComponent],
      template: `<ui-dialog [open]="true" [cutOnLock]="false"><p>Travel remains</p></ui-dialog>`,
    })
    class SearchLikeHost {}
    await TestBed.configureTestingModule({ imports: [SearchLikeHost] }).compileComponents();
    const fixture = TestBed.createComponent(SearchLikeHost);
    fixture.detectChanges();
    const { beginOverlayPrivacyCut, endOverlayPrivacyCut } = await import('../overlay-motion');
    beginOverlayPrivacyCut();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Travel remains');
    endOverlayPrivacyCut();
  });

  it('returns to the account toggle when the menu opener is gone', async () => {
    @Component({
      standalone: true,
      imports: [UiDialogComponent],
      template: `<div class="user-menu-toggle"><button type="button">Account</button></div>
        <ui-dialog [open]="open"><button>Close</button></ui-dialog>`,
    })
    class MenuHost { open = false; }
    await TestBed.configureTestingModule({ imports: [MenuHost] }).compileComponents();
    const fixture = TestBed.createComponent(MenuHost);
    fixture.detectChanges();
    document.body.focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await Promise.resolve();
    fixture.componentInstance.open = false;
    fixture.detectChanges();
    await Promise.resolve();
    expect(document.activeElement?.textContent).toBe('Account');
  });

  it('cuts the dialog immediately when the session owner changes', async () => {
    const users = new BehaviorSubject({ id: 1 } as SessionPort['currentUser']);
    await TestBed.configureTestingModule({
      imports: [DialogHost],
      providers: [{
        provide: SESSION_CONTEXT,
        useValue: {
          user$: users,
          currentUser: users.value,
          cleared$: new BehaviorSubject<void>(undefined),
        },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentInstance.first = true;
    fixture.detectChanges();
    users.next({ id: 2 } as SessionPort['currentUser']);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ui-dialog-panel')).toBeNull();
  });
});
