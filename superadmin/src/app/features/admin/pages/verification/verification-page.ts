import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { OperationsService } from '../../../../core/services/operations.service';

@Component({
  selector: 'app-verification-page',
  imports: [],
  templateUrl: './verification-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificationPage {
  readonly ops = inject(OperationsService);

  approve(id: string): void {
    void this.ops.approvePartner(id);
  }

  reject(id: string): void {
    const reason = window.prompt('Enter the rejection reason');
    if (!reason || reason.trim().length < 3) return;
    void this.ops.rejectPartner(id, reason.trim());
  }
}
