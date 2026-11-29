import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { OperationsService } from '../../../../core/services/operations.service';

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
  readonly busy = signal(false);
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

  private async review(action: () => Promise<boolean>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.selectedId.set(null);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not save the verification decision.');
    } finally {
      this.busy.set(false);
    }
  }

  statusTone(status: string): string {
    if (['approved', 'verified'].includes(status)) return 'ok';
    if (['rejected', 'expired', 'suspended'].includes(status)) return 'bad';
    return 'warn';
  }
}
