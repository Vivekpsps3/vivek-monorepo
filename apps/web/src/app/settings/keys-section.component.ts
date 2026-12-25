import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, ViewChild, afterNextRender, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, timeout } from 'rxjs';
import { signChallenge, type WrappedSigningKey } from '@vivek/auth';
import { ConfirmService, UiButtonComponent, UiCardComponent, silentErrorToast } from '@vivek/ui';
import { SessionService } from '../platform/session.service';

interface ApiKeyRow {
  id: number;
  name: string;
  prefix: string;
  last4: string;
  scopes: string[];
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  overlap_until: string | null;
}
interface RevealedKey extends ApiKeyRow { token: string; }

const DEFAULT_SCOPES = ['account:read', 'town:read', 'town:write', 'travel:read', 'travel:write', 'media:read', 'media:write', 'search:read'];

@Component({
  selector: 'app-keys-section',
  standalone: true,
  imports: [FormsModule, UiButtonComponent, UiCardComponent],
  templateUrl: './keys-section.component.html',
  styleUrl: './keys-section.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeysSectionComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  private readonly destroy = inject(DestroyRef);
  private readonly confirm = inject(ConfirmService);
  readonly keys = signal<ApiKeyRow[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly revealed = signal<RevealedKey | null>(null);
  readonly financeEnabled = signal(false);
  name = 'Automation';
  passphrase = '';
  expiresInDays = 90;
  includeWorld = false;
  includePixels = false;
  snippet = '';
  private generation = 0;
  private ownerId: number | undefined;
  @ViewChild('tokenField') private tokenField?: ElementRef<HTMLInputElement>;
  @ViewChild('errorText') private errorText?: ElementRef<HTMLElement>;

  ngOnInit(): void {
    this.destroy.onDestroy(() => this.clear());
    this.session.user$.pipe(takeUntilDestroyed(this.destroy)).subscribe(user => {
      if (user?.id === this.ownerId) return;
      this.clear();
      this.ownerId = user?.id;
      if (user) void this.load();
    });
    this.session.cleared$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.clear());
  }

  private clear(): void {
    this.generation++;
    this.revealed.set(null);
    this.keys.set([]);
    this.error.set('');
    this.notice.set('');
    this.busy.set(false);
    this.passphrase = '';
    this.snippet = '';
    this.financeEnabled.set(false);
  }

  private current(generation: number, owner: number | undefined): boolean {
    return !this.destroy.destroyed && this.generation === generation && !!owner && this.session.currentUser?.id === owner;
  }

  async load(): Promise<void> {
    await this.perform(async () => {
      const [rows, finance] = await Promise.all([
        firstValueFrom(this.http.get<ApiKeyRow[]>('/api/account/api-keys', {context: silentErrorToast()}).pipe(timeout(8000), takeUntilDestroyed(this.destroy))),
        firstValueFrom(this.http.get<{enabled: boolean}>('/api/account/finance-api', {context: silentErrorToast()}).pipe(timeout(8000), takeUntilDestroyed(this.destroy))),
      ]);
      return () => { this.keys.set(rows.filter(row => !row.revoked_at)); this.financeEnabled.set(!!finance.enabled); };
    });
  }

  async mint(finance = false): Promise<void> {
    const scopes = finance ? ['finance:read'] : [...DEFAULT_SCOPES];
    if (!finance && this.includeWorld) scopes.push('world:read', 'world:write');
    if (!finance && this.includePixels) scopes.push('pixels:read');
    await this.perform(async () => {
      const proof = await this.proof('api_key_mint');
      const row = await firstValueFrom(this.http.post<RevealedKey>('/api/account/api-keys', {
        name: this.name.trim() || (finance ? 'Finance read' : 'Automation'),
        scopes,
        expires_in_days: this.expiresInDays,
        finance,
        ...proof,
      }, {context: silentErrorToast()}).pipe(timeout(15000), takeUntilDestroyed(this.destroy)));
      return () => { this.keys.update(list => [...list, row]); this.show(row); };
    });
  }

  async renew(row: ApiKeyRow): Promise<void> {
    await this.perform(async () => {
      const updated = await firstValueFrom(this.http.post<ApiKeyRow>(`/api/account/api-keys/${row.id}/renew`, {expires_in_days: this.expiresInDays}, {context: silentErrorToast()}).pipe(timeout(8000), takeUntilDestroyed(this.destroy)));
      return () => { this.keys.update(list => list.map(item => item.id === updated.id ? updated : item)); this.notice.set('Expiry extended. The secret is unchanged.'); };
    });
  }

  async rotate(row: ApiKeyRow): Promise<void> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const accepted = await this.confirm.ask('Rotate API key?', 'The previous secret keeps working for 24 hours so automations can switch.', 'Rotate key');
    if (!accepted || !this.current(generation, owner)) return;
    await this.perform(async () => {
      const proof = await this.proof('api_key_rotate');
      const revealed = await firstValueFrom(this.http.post<RevealedKey>(`/api/account/api-keys/${row.id}/rotate`, proof, {context: silentErrorToast()}).pipe(timeout(15000), takeUntilDestroyed(this.destroy)));
      return () => { this.keys.update(list => list.map(item => item.id === revealed.id ? revealed : item)); this.show(revealed); };
    });
  }

  async revoke(row: ApiKeyRow): Promise<void> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const accepted = await this.confirm.ask('Revoke API key?', 'This key stops working immediately.', 'Revoke key');
    if (!accepted || !this.current(generation, owner)) return;
    await this.perform(async () => {
      await firstValueFrom(this.http.delete(`/api/account/api-keys/${row.id}`, {context: silentErrorToast()}).pipe(timeout(8000), takeUntilDestroyed(this.destroy)));
      return () => { this.keys.update(list => list.filter(item => item.id !== row.id)); this.revealed.set(null); this.notice.set('API key revoked.'); };
    });
  }

  async enableFinance(): Promise<void> {
    await this.perform(async () => {
      const { enableFinanceApiAccess } = await import('../../../../finance/frontend/src/public-api');
      await enableFinanceApiAccess(this.injector, this.passphrase);
      return () => { this.financeEnabled.set(true); this.notice.set('Finance API access is on. Create a Finance read key to hand to automations.'); this.passphrase = ''; };
    });
  }

  async disableFinance(): Promise<void> {
    const owner = this.session.currentUser?.id;
    const generation = this.generation;
    const accepted = await this.confirm.ask('Disable Finance API access?', 'The server will destroy its ledger wrap. Browser vault access stays. Locking the vault does not disable the API.', 'Disable Finance API');
    if (!accepted || !this.current(generation, owner)) return;
    await this.perform(async () => {
      const { disableFinanceApiAccess } = await import('../../../../finance/frontend/src/public-api');
      await disableFinanceApiAccess(this.injector);
      return () => { this.financeEnabled.set(false); this.notice.set('Finance API access is off. Ledger routes return finance_api_disabled.'); };
    });
  }

  private async proof(purpose: 'api_key_mint' | 'api_key_rotate') {
    const username = this.session.currentUser?.username;
    if (!username || !this.passphrase) throw new Error('Enter your vault passphrase to continue.');
    const wraps = await firstValueFrom(this.http.get<{auth: WrappedSigningKey}>('/api/auth/passwordless/wraps', {context: silentErrorToast()}).pipe(timeout(8000)));
    const challenge = await firstValueFrom(this.http.post<{challenge_id: string; challenge: string; message: string}>('/api/auth/passwordless/challenge', {username, purpose}, {context: silentErrorToast()}).pipe(timeout(8000)));
    const signature_b64 = await signChallenge(this.passphrase, wraps.auth, challenge.message);
    return { challenge_id: challenge.challenge_id, challenge: challenge.challenge, message: challenge.message, signature_b64 };
  }

  private show(row: RevealedKey): void {
    this.revealed.set(row);
    this.snippet = `curl -H "Authorization: Bearer ${row.token}" "$ORIGIN/api/auth/me"`;
    this.notice.set('Copy this key now. After hiding it, rotate to get a new secret.');
    afterNextRender(() => { if (!this.destroy.destroyed && this.revealed() === row) this.tokenField?.nativeElement.focus(); }, {injector: this.injector});
  }

  hide(): void {
    this.revealed.set(null);
    this.snippet = '';
    this.passphrase = '';
    this.notice.set('Key hidden. Rotate to get a new secret.');
  }

  async copy(): Promise<void> {
    const row = this.revealed();
    if (!row) return;
    const generation = this.generation;
    try {
      await navigator.clipboard.writeText(row.token);
      if (this.generation === generation) this.notice.set('API key copied.');
    } catch {
      if (this.generation === generation) { this.notice.set('Select and copy the key from the field.'); this.tokenField?.nativeElement.select(); }
    }
  }

  async copySnippet(): Promise<void> {
    if (!this.snippet) return;
    try { await navigator.clipboard.writeText(this.snippet.replace('$ORIGIN', location.origin)); this.notice.set('Example request copied.'); }
    catch { this.notice.set('Copy the example from the field.'); }
  }

  private async perform(operation: () => Promise<() => void>): Promise<void> {
    if (this.busy() || !this.session.currentUser) return;
    const owner = this.session.currentUser.id;
    const generation = ++this.generation;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const publish = await operation();
      if (this.current(generation, owner)) publish();
    } catch (error) {
      if (this.current(generation, owner)) {
        const message = error instanceof HttpErrorResponse
          ? (typeof error.error?.message === 'string' ? error.error.message : typeof error.error?.detail === 'string' ? error.error.detail : 'Could not update API keys.')
          : error instanceof Error ? error.message : 'Could not update API keys.';
        this.error.set(message);
        afterNextRender(() => { if (this.current(generation, owner)) this.errorText?.nativeElement.focus(); }, {injector: this.injector});
      }
    } finally {
      if (this.current(generation, owner)) this.busy.set(false);
    }
  }
}
