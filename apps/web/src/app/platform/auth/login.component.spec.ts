import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ToastService } from '@vivek/ui';
import { HttpErrorResponse } from '@angular/common/http';
import { of } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from './auth.service';
import { SESSION_ENDED_COPY, SESSION_ENDED_COPY_KEY } from './session-ended';

describe('LoginComponent', () => {
  afterEach(() => {
    sessionStorage.removeItem(SESSION_ENDED_COPY_KEY);
  });

  it('marks for check when passwordless setup begins and fails asynchronously', async () => {
    const auth = jasmine.createSpyObj('AuthService', ['bootstrapPasswordless', 'bootstrapStatus', 'signupPolicy']);
    auth.bootstrapStatus.and.returnValue(of({ needs_setup: false }));
    auth.signupPolicy.and.resolveTo({ mode: 'closed', signup_open: false, invite_code_required: false });
    auth.bootstrapPasswordless.and.returnValue(Promise.reject(new HttpErrorResponse({ status: 503, error: { detail: 'private setup internals' } })));
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        provideRouter([]),
      ],
    });
    const router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const fixture: ComponentFixture<LoginComponent> = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    const cdr = (component as any).cdr as jasmine.SpyObj<{ markForCheck(): void }>;
    spyOn(cdr, 'markForCheck');
    component.setupMode = true;
    component.username = 'admin';
    component.displayName = 'Admin';
    component.password = 'long enough passphrase';

    component.submit();
    await Promise.resolve();
    await Promise.resolve();

    expect(component.error).toBe('A server or network error prevented the request. Try again.');
    expect(cdr.markForCheck).toHaveBeenCalled();
  });

  for (const mode of ['open', 'closed']) it(`uses vault sign-in without old-account migration when signup is ${mode}`, async () => {
    const auth = jasmine.createSpyObj('AuthService', ['bootstrapStatus', 'signupPolicy', 'loginWithVault']);
    auth.bootstrapStatus.and.returnValue(of({ needs_setup: false }));
    auth.signupPolicy.and.resolveTo({ mode, signup_open: mode === 'open', invite_code_required: false });
    auth.loginWithVault.and.returnValue(new Promise(() => undefined));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        provideRouter([]),
      ],
    });
    const fixture: ComponentFixture<LoginComponent> = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Use your enrolled username');
    expect(fixture.nativeElement.textContent).not.toContain('email linked');
    expect(fixture.nativeElement.textContent).not.toContain('Migrate old account');
    expect(fixture.nativeElement.querySelector('input[autocomplete="new-password"]')).toBeNull();
    expect(fixture.nativeElement.textContent.includes('Create an account')).toBe(mode === 'open');
    fixture.componentInstance.username = 'legacy.user@example.com';
    fixture.componentInstance.password = 'correct horse battery staple';
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error).toBe('');
    expect(auth.loginWithVault).toHaveBeenCalledWith(
      'legacy.user@example.com',
      'correct horse battery staple',
    );
  });

  it('puts Skip to content first in tab order', async () => {
    const auth = jasmine.createSpyObj('AuthService', ['bootstrapStatus', 'signupPolicy']);
    auth.bootstrapStatus.and.returnValue(of({ needs_setup: false }));
    auth.signupPolicy.and.resolveTo({ mode: 'closed', signup_open: false, invite_code_required: false });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        provideRouter([]),
      ],
    });
    const fixture: ComponentFixture<LoginComponent> = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const skip = fixture.nativeElement.querySelector('.skip-link') as HTMLAnchorElement;
    expect(skip?.textContent?.trim()).toBe('Skip to content');
    expect(skip?.getAttribute('href')).toMatch(/#login-main$/);
    expect(skip?.getAttribute('href')).not.toBe('#login-main');
    const main = fixture.nativeElement.querySelector('#login-main') as HTMLElement;
    expect(main).toBeTruthy();
    skip.click();
    expect(document.activeElement).toBe(main);
  });

  it('shows the session-ended toast once after an expired session', () => {
    sessionStorage.setItem(SESSION_ENDED_COPY_KEY, SESSION_ENDED_COPY);
    const auth = jasmine.createSpyObj('AuthService', ['bootstrapStatus', 'signupPolicy']);
    auth.bootstrapStatus.and.returnValue(of({ needs_setup: false }));
    auth.signupPolicy.and.resolveTo({ mode: 'closed', signup_open: false, invite_code_required: false });
    const toast = jasmine.createSpyObj('ToastService', ['info']);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
        provideRouter([]),
      ],
    });
    const fixture: ComponentFixture<LoginComponent> = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    expect(toast.info).toHaveBeenCalledOnceWith(SESSION_ENDED_COPY);
    expect(sessionStorage.getItem(SESSION_ENDED_COPY_KEY)).toBeNull();
  });
});
