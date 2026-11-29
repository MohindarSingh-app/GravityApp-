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
  readonly auth = inject(AuthService);
  private readonly api = inject(AdminApiService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly filter = signal<VerificationFilter>('all');
  readonly search = signal('');
  readonly selectedId = signal<string | null>(null);
  readonly selectedDocumentId = signal<string | null>(null);
  readonly selectedReuploadDocumentIds = signal<string[]>([]);
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly previewBusy = signal(false);
  readonly previewUrl = signal<string | null>(null);
  readonly previewMimeType = signal<string | null>(null);
  readonly imageZoom = signal(1);
  readonly imageRotation = signal(0);
  private readonly draftApplicationId = signal<string | null>(null);

  reviewCity = '';
  reviewSkillTier: PartnerSkillTier | '' = '';
  reviewTrustScore: number | null = null;
  reviewFaceMatchPct: number | null = null;
  reviewPennyDropVerified = false;
  reviewReason = '';
  reviewReasonCode = '';

  readonly reviewQueue = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.ops.verifications().filter((application) => {
      if (!isReviewQueueItem(application)) return false;
      const filter = this.filter();
      if (filter === 'needs_information' && application.status !== 'needs_information') return false;
      if (filter === 'reverification' && !application.reverificationRequired) return false;
      if (!term) return true;
      return [
        application.name,
        application.contactName,
        application.id,
        application.type,
        application.city,
        application.serviceAreas,
      ].some((value) => value.toLocaleLowerCase().includes(term));
    });
  });

  readonly selectedApplication = computed(() =>
    this.reviewQueue().find((application) => application.id === this.selectedId()) ??
    this.reviewQueue()[0] ??
    null,
  );
  readonly selectedDocument = computed(() => {
    const documents = this.selectedApplication()?.documents ?? [];
    return documents.find((document) => document.id === this.selectedDocumentId()) ?? documents[0] ?? null;
  });
  readonly previewResourceUrl = computed<SafeResourceUrl | null>(() => {
    const url = this.previewUrl();
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });
  readonly charts = computed(() => this.ops.verificationDashboard()?.charts ?? null);
  readonly pendingCount = computed(() => this.ops.verificationMetrics()?.pendingKyc ?? this.reviewQueue().length);
  readonly funnelLabels = computed(() => (this.charts()?.funnel ?? []).map((point) => point.label));
  readonly documentHealthLabels = computed(() => (this.charts()?.documentHealth ?? []).map((point) => point.label));
  readonly skillTierLabels = computed(() => (this.charts()?.skillTiers ?? []).map((point) => point.label));
  readonly cityLabels = computed(() => (this.charts()?.cityCoverage ?? []).map((point) => point.label));
  readonly weeklyLabels = computed(() => (this.charts()?.weekly ?? []).map((point) => point.label));
  readonly rejectionLabels = computed(() => (this.charts()?.rejectionReasons ?? []).map((point) => point.label));
  readonly funnelDatasets = computed<ChartDataset<'bar', number[]>[]>(() => [{
    label: 'Applications',
    data: (this.charts()?.funnel ?? []).map((point) => point.value),
    backgroundColor: '#5554d8',
    borderRadius: 5,
  }]);
  readonly documentHealthDatasets = computed<ChartDataset<'bar', number[]>[]>(() => {
    const health = this.charts()?.documentHealth ?? [];
    return [
      { label: 'Verified', data: health.map((entry) => entry.verified), backgroundColor: '#16a36a', borderRadius: 4 },
      { label: 'Pending', data: health.map((entry) => entry.pending), backgroundColor: '#f0a229', borderRadius: 4 },
      { label: 'Rejected', data: health.map((entry) => entry.rejected), backgroundColor: '#d94a61', borderRadius: 4 },
      { label: 'Expired', data: health.map((entry) => entry.expired), backgroundColor: '#71758a', borderRadius: 4 },
    ];
  });
  readonly skillTierDatasets = computed<ChartDataset<'doughnut', number[]>[]>(() => [{
    label: 'Partners',
    data: (this.charts()?.skillTiers ?? []).map((point) => point.value),
    backgroundColor: ['#5554d8', '#9187ed', '#bd8ae8', '#d5d8e6'],
    borderWidth: 0,
  }]);
  readonly cityDatasets = computed<ChartDataset<'bar', number[]>[]>(() => [{
    label: 'Verified partners',
    data: (this.charts()?.cityCoverage ?? []).map((point) => point.value),
    backgroundColor: '#736ee7',
    borderRadius: 5,
  }]);
  readonly weeklyDatasets = computed<ChartDataset<'bar', number[]>[]>(() => {
    const points = this.charts()?.weekly ?? [];
    return [
      { label: 'Approvals', data: points.map((point) => point.approved), backgroundColor: '#16a36a', borderRadius: 4 },
      { label: 'Re-upload requests', data: points.map((point) => point.reuploads), backgroundColor: '#f0a229', borderRadius: 4 },
    ];
  });
  readonly rejectionDatasets = computed<ChartDataset<'bar', number[]>[]>(() => [{
    label: 'Cases',
    data: (this.charts()?.rejectionReasons ?? []).map((point) => point.value),
    backgroundColor: '#d94a61',
    borderRadius: 5,
  }]);

  constructor() {
    effect(() => {
      const application = this.selectedApplication();
      if (!application || this.draftApplicationId() === application.id) return;
      this.draftApplicationId.set(application.id);
      this.reviewCity = application.city;
      this.reviewSkillTier = application.skillTier ?? '';
      this.reviewTrustScore = application.trustScore;
      this.reviewFaceMatchPct = application.faceMatchPct;
      this.reviewPennyDropVerified = application.pennyDropVerified;
    });
  }

  get isSuperadmin(): boolean {
    return this.auth.currentUser()?.role === 'superadmin';
  }

  get canEdit(): boolean {
    return this.auth.canAccess('verification', 'edit');
  }

  get canPreviewDocuments(): boolean {
    return this.auth.currentUser()?.role !== 'viewer';
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  selectApplication(application: VerificationRequest): void {
    this.selectedId.set(application.id);
    this.draftApplicationId.set(application.id);
    this.selectedDocumentId.set(application.documents[0]?.id ?? null);
    this.selectedReuploadDocumentIds.set([]);
    this.reviewCity = application.city;
    this.reviewSkillTier = application.skillTier ?? '';
    this.reviewTrustScore = application.trustScore;
    this.reviewFaceMatchPct = application.faceMatchPct;
    this.reviewPennyDropVerified = application.pennyDropVerified;
    this.reviewReason = '';
    this.reviewReasonCode = '';
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.imageZoom.set(1);
    this.imageRotation.set(0);
    this.revokePreview();
  }

  toggleReupload(document: VerificationDocument, checked: boolean): void {
    this.selectedReuploadDocumentIds.update((ids) => checked
      ? [...new Set([...ids, document.id])]
      : ids.filter((id) => id !== document.id),
    );
  }

  toggleReuploadEvent(document: VerificationDocument, event: Event): void {
    this.toggleReupload(document, (event.target as HTMLInputElement).checked);
  }

  isMarkedForReupload(documentId: string): boolean {
    return this.selectedReuploadDocumentIds().includes(documentId);
  }

  async review(decision: PartnerVerificationDecision): Promise<void> {
    const application = this.selectedApplication();
    if (!application || this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    this.actionMessage.set(null);
    try {
      await this.ops.reviewPartnerApplication(application.id, {
        decision,
        reason: this.reviewReason.trim(),
        reasonCode: this.reviewReasonCode.trim() || undefined,
        city: this.reviewCity.trim() || undefined,
        skillTier: this.reviewSkillTier || application.skillTier,
        trustScore: this.reviewTrustScore,
        faceMatchPct: this.reviewFaceMatchPct,
        pennyDropVerified: this.reviewPennyDropVerified,
        documentIds: decision === 'needs_information' || decision === 'reverification_required'
          ? this.selectedReuploadDocumentIds()
          : undefined,
      });
      this.actionMessage.set(
        decision === 'approved' ? `${application.name} approved; the partner account is active.` :
          decision === 'needs_information' ? `Re-upload requested for ${this.selectedReuploadDocumentIds().length} document(s).` :
            decision === 'rejected' ? `${application.name} rejected.` :
              `${application.name} moved to re-verification; new job offers are paused.`,
      );
      this.selectedId.set(null);
      this.revokePreview();
    } catch (error) {
      this.actionError.set(this.errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async refresh(): Promise<void> {
    this.actionError.set(null);
    const loaded = await this.ops.refreshVerification();
    if (!loaded) this.actionError.set(this.ops.loadErrors()['verification'] ?? 'Verification data could not be refreshed.');
  }

  async previewDocument(document: VerificationDocument): Promise<void> {
    if (!this.canPreviewDocuments || !document.canPreview || this.previewBusy()) return;
    this.previewBusy.set(true);
    this.actionError.set(null);
    try {
      const blob = await this.api.getVerificationDocumentContent(document.id);
      this.revokePreview();
      this.previewUrl.set(URL.createObjectURL(blob));
      this.previewMimeType.set(blob.type || document.mimeType);
      this.selectedDocumentId.set(document.id);
    } catch (error) {
      this.actionError.set(this.errorMessage(error));
    } finally {
      this.previewBusy.set(false);
    }
  }

  async downloadDocument(document: VerificationDocument): Promise<void> {
    if (!this.isSuperadmin || !document.canPreview) return;
    try {
      const blob = await this.api.getVerificationDocumentContent(document.id, true);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = document.fileName || 'partner-document';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.actionError.set(this.errorMessage(error));
    }
  }

  adjustZoom(amount: number): void {
    this.imageZoom.update((zoom) => Math.min(2.5, Math.max(0.75, zoom + amount)));
  }

  rotateImage(): void {
    this.imageRotation.update((rotation) => (rotation + 90) % 360);
  }

  resetImageView(): void {
    this.imageZoom.set(1);
    this.imageRotation.set(0);
  }

  formatDate(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(date);
  }

  formatHours(value: number | null): string {
    return value === null ? '—' : `${value.toFixed(1)} hrs`;
  }

  statusLabel(application: VerificationRequest): string {
    if (application.reverificationRequired) return 'Under re-verification';
    if (application.status === 'needs_information') return 'Re-upload requested';
    if (application.status === 'under_review' || application.status === 'submitted') return 'Pending review';
    return application.status.replace(/_/g, ' ');
  }

  statusTone(application: VerificationRequest): string {
    if (application.reverificationRequired || application.status === 'needs_information') return 'warn';
    if (application.status === 'under_review' || application.status === 'submitted') return 'info';
    return 'neutral';
  }

  documentLabel(document: VerificationDocument): string {
    return document.type.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  documentTone(status: string): string {
    if (status === 'verified') return 'ok';
    if (status === 'rejected' || status === 'expired') return 'bad';
    return 'warn';
  }

  skillTierLabel(tier: PartnerSkillTier | null): string {
    return tier ? TIER_LABELS[tier] : 'Not assigned';
  }

  isImagePreview(): boolean {
    return !!this.previewMimeType()?.startsWith('image/');
  }

  isPdfPreview(): boolean {
    return this.previewMimeType() === 'application/pdf';
  }

  private revokePreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
    this.previewMimeType.set(null);
  }

  private errorMessage(error: unknown): string {
    if (error && typeof error === 'object' && 'error' in error) {
      const body = error.error;
      if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
        return body.message;
      }
    }
    return error instanceof Error ? error.message : 'The verification operation failed.';
  }
}
