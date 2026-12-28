import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmService } from '@vivek/ui';
import { SessionService } from '../platform/session.service';
import { KeysSectionComponent } from './keys-section.component';

const API = '/api/account/api-keys';
const row = {id: 1, name: 'Automation', prefix: 'vk_usr_dev_abcd1234', last4: 'wxyz', scopes: ['account:read'], expires_at: '2027-03-01T00:00:00', revoked_at: null, last_used_at: null, overlap_until: null};

function setup() {
  const users = new BehaviorSubject<{id: number; username: string} | null>({id: 1, username: 'ada'});
  const cleared = new Subject<void>();
  const session = {user$: users, cleared$: cleared, get currentUser() { return users.value; }};
  TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting(), {provide: SessionService, useValue: session}, {provide: ConfirmService, useValue: {ask: () => Promise.resolve(true)}}]});
  const fixture = TestBed.createComponent(KeysSectionComponent);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(API).flush([]);
  http.expectOne('/api/account/finance-api').flush({enabled: false});
  return {fixture, http, users, cleared};
}

describe('API key Settings lifecycle', () => {
  it('shows an empty state and keeps a minted secret out of the permanent list', fakeAsync(() => {
    const {fixture, http, cleared} = setup(); flushMicrotasks(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No API keys.');
    fixture.componentInstance.revealed.set({...row, token: 'vk_usr_dev_abcd1234_syntheticsecret'});
    fixture.detectChanges();
    expect(fixture.componentInstance.keys()).toEqual([]);
    cleared.next(); fixture.detectChanges();
    expect(fixture.componentInstance.revealed()).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('syntheticsecret');
    fixture.destroy(); http.verify();
  }));
});
