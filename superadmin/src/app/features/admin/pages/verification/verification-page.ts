import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { OperationsService } from '../../../../core/services/operations.service';
import type { ExpertiseReviewDecision, VerificationRequest } from '../../../../core/models/verification.model';

@Component({
  selector: 'app-verification-page',
  imports: [],
  templateUrl: './verification-page.html',
  styleUrl: './verification-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificationPage {
  readonly ops = inject(OperationsService);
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

  select(id: string): void {
    this.selectedId.set(id);
    this.error.set(null);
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
}
