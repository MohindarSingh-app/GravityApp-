import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { OperationsService } from '../../../../core/services/operations.service';
import type {
  ExpertiseReviewDecision,
  VerificationDocument,
  VerificationRequest,
} from '../../../../core/models/verification.model';

@Component({
  selector: 'app-verification-page',
  imports: [],
  templateUrl: './verification-page.html',
  styleUrl: './verification-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificationPage implements OnDestroy {
  readonly ops = inject(OperationsService);
  private readonly api = inject(AdminApiService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly selectedId = signal<string | null>(null);
  readonly selected = computed(() =>
    this.ops.verifications().find((item) => item.id === this.selectedId()) ?? null,
  );
  readonly expertiseReviews = computed(() =>
    this.ops.verificationDashboard()?.expertiseReviews ?? [],
  );
  readonly busy = signal(false);
  readonly expertiseBusyId = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly documentPreview = signal<{
    id: string;
    fileName: string;
    mimeType: string;
    url: string;
    safeUrl: SafeResourceUrl;
  } | null>(null);
  readonly documentLoadingId = signal<string | null>(null);
  readonly documentPreviewError = signal<string | null>(null);
  private previewRequestVersion = 0;

  select(id: string): void {
    this.clearDocumentPreview();
    this.selectedId.set(id);
    this.error.set(null);
  }

  async previewDocument(document: VerificationDocument): Promise<void> {
    if (!document.canPreview) return;
    if (this.documentPreview()?.id === document.id) {
      this.clearDocumentPreview();
      return;
    }

    const requestVersion = ++this.previewRequestVersion;
    this.releaseDocumentPreview();
    this.documentPreviewError.set(null);
    this.documentLoadingId.set(document.id);
    try {
      const blob = await this.api.getVerificationDocumentContent(document.id);
      if (requestVersion !== this.previewRequestVersion) return;
      const url = URL.createObjectURL(blob);
      const mimeType = blob.type || document.mimeType;
      this.documentPreview.set({
        id: document.id,
        fileName: document.fileName,
        mimeType,
        url,
        safeUrl: this.sanitizer.bypassSecurityTrustResourceUrl(url),
      });
    } catch (error) {
      if (requestVersion === this.previewRequestVersion) {
        this.documentPreviewError.set(this.errorMessage(error, 'The partner document could not be opened.'));
      }
    } finally {
      if (requestVersion === this.previewRequestVersion) this.documentLoadingId.set(null);
    }
  }

  ngOnDestroy(): void {
    this.clearDocumentPreview();
  }

  async approve(id: string): Promise<void> {
    await this.review(() => this.ops.approvePartner(id));
  }

  async requestInformation(id: string): Promise<void> {
    const reason = window.prompt('What information should the partner update?')?.trim();
    if (!reason || reason.length < 3) return;
    await this.review(() => this.ops.requestPartnerInformation(id, reason));
  }

  async reject(id: string): Promise<void> {
    const reason = window.prompt('Enter the rejection reason')?.trim();
    if (!reason || reason.length < 3) return;
    await this.review(() => this.ops.rejectPartner(id, reason));
  }

  async reviewExpertise(id: string, decision: ExpertiseReviewDecision): Promise<void> {
    const reason = decision === 'rejected'
      ? window.prompt('Enter a reason for rejecting this expertise submission')?.trim()
      : '';
    if (reason === undefined) return;
    this.expertiseBusyId.set(id);
    this.error.set(null);
    try {
      await this.ops.reviewPartnerExpertise(id, decision, reason);
    } catch (error) {
      this.error.set(this.errorMessage(error, 'Could not save the expertise decision.'));
    } finally {
      this.expertiseBusyId.set(null);
    }
  }

  private async review(action: () => Promise<boolean>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.selectedId.set(null);
    } catch (error) {
      this.error.set(this.errorMessage(error, 'Could not save the verification decision.'));
    } finally {
      this.busy.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
      return error.error.message;
    }
    return error instanceof Error ? error.message : fallback;
  }

  isReviewable(application: VerificationRequest): boolean {
    return ['submitted', 'pending', 'under_review', 'needs_information'].includes(application.status)
      || application.reverificationRequired;
  }

  statusTone(status: string): string {
    if (['approved', 'verified'].includes(status)) return 'ok';
    if (['rejected', 'expired', 'suspended'].includes(status)) return 'bad';
    return 'warn';
  }

  private clearDocumentPreview(): void {
    this.previewRequestVersion++;
    this.releaseDocumentPreview();
    this.documentLoadingId.set(null);
    this.documentPreviewError.set(null);
  }

  private releaseDocumentPreview(): void {
    const preview = this.documentPreview();
    if (preview) URL.revokeObjectURL(preview.url);
    this.documentPreview.set(null);
  }
}
