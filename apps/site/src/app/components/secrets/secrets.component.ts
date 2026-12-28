import { ChangeDetectorRef, Component, ElementRef, OnInit, PLATFORM_ID, inject, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UiButtonComponent } from '@vivek/ui';
import { EcdhService } from '../../services/ecdh.service';

@Component({
  selector: 'app-secrets',
  standalone: true,
  imports: [FormsModule, UiButtonComponent],
  templateUrl: './secrets.component.html',
})
export class SecretsComponent implements OnInit {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly messageField = viewChild<ElementRef<HTMLTextAreaElement>>('messageField');
  decryptedMessage = '';
  encryptedData: Awaited<ReturnType<EcdhService['encryptMessage']>> | null = null;
  message = '';
  messageMissing = false;
  isEncrypting = false;
  isDecrypting = false;
  errorMessage = '';
  decryptError = '';
  keyExchangeComplete = false;

  constructor(private ecdhService: EcdhService, private change: ChangeDetectorRef) {}

  ngOnInit(): void {
    if (!this.browser) return;
    void this.ecdhService.whenReady().then(() => {
      this.keyExchangeComplete = true;
      this.change.markForCheck();
    }).catch((error: Error) => {
      this.errorMessage = error.message;
      this.change.markForCheck();
    });
  }

  async encryptMessage() {
    if (this.isEncrypting || this.isDecrypting) return;
    this.errorMessage = '';
    if (!this.message) {
      this.messageMissing = true;
      this.messageField()?.nativeElement.focus();
      return;
    }
    this.isEncrypting = true;
    try {
      this.encryptedData = await this.ecdhService.encryptMessage(this.message);
      this.decryptedMessage = '';
      this.decryptError = '';
    } catch (error) {
      this.errorMessage = `Encryption failed: ${error instanceof Error ? error.message : error}`;
    } finally {
      this.isEncrypting = false;
      this.change.markForCheck();
    }
  }

  async decryptMessage() {
    if (!this.encryptedData || this.isEncrypting || this.isDecrypting) return;
    this.isDecrypting = true;
    this.decryptError = '';
    try {
      this.decryptedMessage = await this.ecdhService.decryptMessage(this.encryptedData);
    } catch (error) {
      this.decryptError = `Decryption failed: ${error instanceof Error ? error.message : error}`;
      this.decryptedMessage = '';
    } finally {
      this.isDecrypting = false;
      this.change.markForCheck();
    }
  }

  clearDemo(): void {
    this.message = '';
    this.encryptedData = null;
    this.decryptedMessage = '';
    this.messageMissing = false;
    this.errorMessage = '';
    this.decryptError = '';
    this.change.markForCheck();
  }
}
