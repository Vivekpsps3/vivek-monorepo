import { AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { usernameForStorage } from '@vivek/auth';
import { accountErrorField, accountErrorMessage, PASSPHRASE_HINT, USERNAME_HINT } from './account-error';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map } from 'rxjs';
import { authPath, continueAfterAuth } from '@vivek/ui';
import { SignupPolicy } from './auth.models';
import { AuthService } from './auth.service';
import { mediaSignup, signupProgress } from './signup-progress';
import { bindKeyboardInset } from './keyboard-inset';
import { authSkipHref, skipToAuthLandmark } from './auth-skip';
import { UiButtonComponent, UiCardComponent, UiInputComponent } from '@vivek/ui';

const INVALID_ENROLLMENT = 'This enrollment link is invalid or expired. Ask an admin for a new one.';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [FormsModule, UiButtonComponent, UiCardComponent, UiInputComponent],
  templateUrl: './signup.component.html',
  styleUrl: './login.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignupComponent implements OnInit, AfterViewInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private requestId = 0;
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private progressTimers: number[] = [];

  username = '';
  displayName = '';
  password = '';
  inviteCode = '';
  inviteName = '';
  loading = false;
  error = '';
  progressNote = '';
  invalidField = '';
  inviteToken = '';
  state: SignupPolicy['mode'] | 'checking' | 'unavailable' | 'enrollment' = 'checking';
  readonly usernameHint = USERNAME_HINT;
  readonly passphraseHint = PASSPHRASE_HINT;
  @ViewChild('nameField') private nameField?: UiInputComponent;
  @ViewChild('usernameField') private usernameField?: UiInputComponent;
  @ViewChild('inviteField') private inviteField?: UiInputComponent;
  @ViewChild('passwordField') private passwordField?: UiInputComponent;

  clearFieldError(field: string): void {
    if (this.invalidField === field) { this.error = ''; this.invalidField = ''; }
  }

  private showError(message: string, field: string): void {
    if (this.destroyRef.destroyed) return;
    this.error = message;
    this.invalidField = field;
    this.cdr.detectChanges();
    if (field === 'name') this.nameField?.focus();
    if (field === 'username') this.usernameField?.focus();
    if (field === 'invite') this.inviteField?.focus();
    if (field === 'password') this.passwordField?.focus();
  }

  get mediaNext(): boolean {
    return mediaSignup(this.route.snapshot.queryParamMap.get('next'));
  }

  get ready(): boolean {
    return this.state === 'open' || this.state === 'invite' || this.state === 'allowlist' || this.state === 'enrollment';
  }

  get status(): string {
    if (this.loading) return this.progressNote || 'Creating your account. Keep this tab open.';
    if (this.state === 'checking') return this.inviteToken ? 'Checking your enrollment link.' : 'Checking whether signup is open.';
    if (this.state === 'closed') return 'Ask an admin for an enrollment link.';
    if (this.state === 'unavailable') return '';
    return this.inviteToken ? 'Choose a passphrase to finish your account.' : 'Choose your account details, then sign up.';
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    this.destroyRef.onDestroy(bindKeyboardInset(this.host.nativeElement, () => undefined));
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.clearProgress());
    this.route.queryParamMap.pipe(
      map(params => params.get('invite') || ''),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(token => {
      this.inviteToken = token;
      this.username = '';
      this.displayName = '';
      this.password = '';
      this.inviteCode = '';
      this.inviteName = '';
      this.invalidField = '';
      void this.checkAccess();
    });
  }

  retry(): void {
    if (this.state === 'unavailable') void this.checkAccess();
  }

  private stale(request: number): boolean {
    return this.destroyRef.destroyed || request !== this.requestId;
  }

  private async checkAccess(): Promise<void> {
    const request = ++this.requestId;
    this.state = 'checking';
    this.error = '';
    this.cdr.markForCheck();
    try {
      if (this.inviteToken) {
        const preview = await this.auth.previewInvitation(this.inviteToken);
        if (this.stale(request)) return;
        if (typeof preview?.username !== 'string' || !usernameForStorage(preview.username)) {
          this.state = 'unavailable';
          this.error = INVALID_ENROLLMENT;
        } else {
          this.state = 'enrollment';
          this.username = preview.username;
          this.inviteName = preview.display_name;
        }
      } else {
        const policy = await this.auth.signupPolicy();
        if (this.stale(request)) return;
        this.state = policy.mode;
      }
    } catch (error) {
      if (this.stale(request)) return;
      this.state = 'unavailable';
      const status = (error as { status?: number } | null)?.status;
      if (this.inviteToken && (status === 404 || status === 410)) {
        this.error = INVALID_ENROLLMENT;
      } else {
        this.error = this.inviteToken || status === 429
          ? accountErrorMessage(error, 'signup')
          : 'We couldn’t check whether signup is open.';
      }
    }
    this.cdr.markForCheck();
  }

  pageHref(page: 'login' | 'signup'): string {
    return authPath(page);
  }

  skipHref(): string {
    return authSkipHref(this.router.url, 'signup-main');
  }

  skipToMain(event: MouseEvent): void {
    skipToAuthLandmark(event, 'signup-main');
  }

  async submit(): Promise<void> {
    if (this.loading || !this.ready) return;
    const request = this.requestId;
    if (!this.inviteToken) {
      if (this.state === 'invite' && !this.inviteCode.trim()) {
        this.showError('Enter the invite code from your administrator.', 'invite');
        return;
      }
      const name = this.displayName.trim().replace(/\s+/g, ' ');
      if (!name) {
        this.showError('Enter a name.', 'name');
        return;
      }
      if (name.length > 160) {
        this.showError('Name must be 160 characters or fewer.', 'name');
        return;
      }
      if (!usernameForStorage(this.username.trim())) {
        this.showError(`Username must be ${USERNAME_HINT}`, 'username');
        return;
      }
    }
    if (this.password.length < 12) {
      this.showError('Vault passphrase must be at least 12 characters.', 'password');
      return;
    }
    this.invalidField = '';

    this.loading = true;
    this.error = '';
    this.armProgress();
    this.cdr.markForCheck();
    try {
      if (this.inviteToken) await this.auth.enrollInvitation(this.inviteToken, this.password);
      else await this.auth.signupPasswordless(this.username, this.password, this.displayName, this.inviteCode);
    } catch (err) {
      if (!this.stale(request)) {
        this.showError(accountErrorMessage(err, 'signup'), this.inviteToken ? '' : accountErrorField(err));
      }
      return;
    } finally {
      // Changing the invite can replace the form while account creation is still in flight.
      this.loading = false;
      this.clearProgress();
      if (!this.destroyRef.destroyed) this.cdr.markForCheck();
    }
    if (!this.stale(request)) await continueAfterAuth(this.router);
  }

  submitLabel(): string {
    if (!this.loading) return this.inviteToken ? 'Finish account' : 'Sign up';
    return signupProgress(0).button;
  }

  private armProgress(): void {
    this.clearProgress();
    const started = Date.now();
    this.progressNote = signupProgress(0).note;
    for (const at of [5_000, 30_000]) {
      this.progressTimers.push(window.setTimeout(() => {
        this.progressNote = signupProgress(Date.now() - started).note;
        this.cdr.markForCheck();
      }, at));
    }
  }

  private clearProgress(): void {
    for (const timer of this.progressTimers) window.clearTimeout(timer);
    this.progressTimers = [];
    this.progressNote = '';
  }

}
