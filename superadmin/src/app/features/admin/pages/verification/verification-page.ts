import { ChangeDetectionStrategy, Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import type { ChartDataset } from 'chart.js';
import { RouterLink } from '@angular/router';
import type {
  PartnerSkillTier,
  PartnerVerificationDecision,
  VerificationDocument,
  VerificationRequest,
} from '../../../../core/models/verification.model';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { AdminChart } from '../../../../shared/admin-chart/admin-chart';

type VerificationFilter = 'all' | 'needs_information' | 'reverification';

const TIER_LABELS: Record<PartnerSkillTier, string> = {
  L1_DELIVERY: 'L1 · Delivery & site survey',
  L2_PANEL_WIREMAN: 'L2 · Panel & switchgear',
  L3_VFD_PLC: 'L3 · VFD & PLC specialist',
};

function isReviewQueueItem(application: VerificationRequest): boolean {
  return ['submitted', 'pending', 'under_review', 'needs_information'].includes(application.status) ||
    application.reverificationRequired;
}

@Component({
  selector: 'app-verification-page',
  imports: [CommonModule, FormsModule, RouterLink, AdminChart],
  templateUrl: './verification-page.html',
  styleUrl: './verification-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificationPage implements OnDestroy {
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
