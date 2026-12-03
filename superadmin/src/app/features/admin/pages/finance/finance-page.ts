import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AdminApiService, type MilestonePaymentVerification, type ServiceFinancialPolicy } from '../../../../core/services/admin-api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import type { Payout } from '../../../../core/services/operations.service';

type PayoutFilter = 'all' | 'paid' | 'pending' | 'held';
type RoleFilter = 'all' | 'panel' | 'service' | 'repair' | 'demo';

@Component({
  selector: 'app-finance-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './finance-page.html',
  styleUrl: './finance-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinancePage implements OnInit {
  readonly ops = inject(OperationsService);
  readonly api = inject(AdminApiService);
  readonly auth = inject(AuthService);
  readonly statusFilter = signal<PayoutFilter>('all');
  readonly roleFilter = signal<RoleFilter>('all');
  readonly includeDemo = signal(true);
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = 10;
  readonly actionMessage = signal<string | null>(null);
  readonly workflowError = signal<string | null>(null);
  readonly workflowBusy = signal(false);
  readonly financialPolicy = signal<ServiceFinancialPolicy | null>(null);
  readonly policyDraft = signal({
    platformFeePercent: null as number | null,
    partnerTaxPercent: null as number | null,
    customerTaxPercent: null as number | null,
  });
  readonly policyError = signal<string | null>(null);
  readonly verificationQueue = signal<MilestonePaymentVerification[]>([]);
  readonly verifyingMilestone = signal<string | null>(null);
  readonly transferringEarning = signal<string | null>(null);

  readonly filteredPayouts = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.ops.payouts().filter((payout) => {
      if (!this.includeDemo() && payout.isDemo) return false;
      if (this.statusFilter() === 'paid' && payout.status !== 'paid') return false;
      if (this.statusFilter() === 'pending' && (payout.status !== 'pending' || payout.disputeHold)) return false;
      if (this.statusFilter() === 'held' && !payout.disputeHold) return false;
      if (this.roleFilter() !== 'all' && this.payoutRole(payout) !== this.roleFilter()) return false;
      if (!term) return true;
      return [payout.id, payout.partner, payout.period, payout.status]
        .some((value) => String(value).toLocaleLowerCase().includes(term));
    });
  });
  readonly pagedPayouts = computed(() => {
    const start = this.pageIndex() * this.pageSize;
    return this.filteredPayouts().slice(start, start + this.pageSize);
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredPayouts().length / this.pageSize)));
  readonly pageRange = computed(() => {
    if (!this.filteredPayouts().length) return '0–0';
    const start = this.pageIndex() * this.pageSize + 1;
    const end = Math.min((this.pageIndex() + 1) * this.pageSize, this.filteredPayouts().length);
    return `${start}–${end}`;
  });

  readonly totalEarned = computed(() => this.visiblePayouts().reduce((sum, payout) => sum + payout.amount, 0));
  readonly paidAmount = computed(() => this.visiblePayouts()
    .filter((payout) => payout.status === 'paid')
    .reduce((sum, payout) => sum + payout.amount, 0));
  readonly pendingAmount = computed(() => this.visiblePayouts()
    .filter((payout) => payout.status === 'pending' && !payout.disputeHold)
    .reduce((sum, payout) => sum + payout.amount, 0));
  readonly heldAmount = computed(() => this.visiblePayouts()
    .filter((payout) => payout.disputeHold)
    .reduce((sum, payout) => sum + payout.amount, 0));

  readonly roleRows = computed(() => (['panel', 'service', 'repair', 'demo'] as Array<'panel' | 'service' | 'repair' | 'demo'>).map((role) => {
    const payouts = this.visiblePayouts().filter((payout) => this.payoutRole(payout) === role);
    return {
      role,
      paid: payouts.filter((payout) => payout.status === 'paid').reduce((sum, payout) => sum + payout.amount, 0),
      pending: payouts.filter((payout) => payout.status === 'pending').reduce((sum, payout) => sum + payout.amount, 0),
    };
  }));

  readonly aging = computed(() => {
    const pending = this.visiblePayouts().filter((payout) => payout.status === 'pending');
    return [
      { label: '0–3d', amount: pending.filter((payout) => (payout.ageDays ?? 0) <= 3).reduce((sum, payout) => sum + payout.amount, 0) },
      { label: '4–7d', amount: pending.filter((payout) => (payout.ageDays ?? 0) >= 4 && (payout.ageDays ?? 0) <= 7).reduce((sum, payout) => sum + payout.amount, 0) },
      { label: '8+d', amount: pending.filter((payout) => (payout.ageDays ?? 0) >= 8).reduce((sum, payout) => sum + payout.amount, 0) },
    ];
  });

  readonly monthly = computed(() => {
    const months: Array<{ key: string; label: string; earned: number; settled: number }> = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - offset);
      months.push({
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: date.toLocaleDateString('en-IN', { month: 'short' }),
        earned: 0,
        settled: 0,
      });
    }
    for (const payout of this.visiblePayouts()) {
      const key = payout.period.slice(0, 7);
      const month = months.find((item) => item.key === key);
      if (!month) continue;
      month.earned += payout.amount;
      if (payout.status === 'paid') month.settled += payout.amount;
    }
    return months;
  });

  readonly velocity = computed(() => {
    const points = this.monthly();
    const max = Math.max(1, ...points.flatMap((point) => [point.earned, point.settled]));
    const build = (field: 'earned' | 'settled') => points.map((point, index) => ({
      x: points.length === 1 ? 120 : index * (240 / (points.length - 1)),
      y: 92 - ((point[field] / max) * 76),
    }));
    const earned = build('earned');
    const settled = build('settled');
    const line = (points: Array<{ x: number; y: number }>) =>
      points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ');
    return { earned, settled, earnedLine: line(earned), settledLine: line(settled) };
  });

  readonly sankey = computed(() => {
    const total = this.totalEarned();
    const paid = this.paidAmount();
    const pending = this.pendingAmount();
    const held = this.heldAmount();
    const width = (amount: number) => total ? Math.max(8, (amount / total) * 100) : 8;
    return { paid: width(paid), pending: width(pending), held: width(held) };
  });

  ngOnInit(): void {
    void this.loadFinanceControls();
  }

  async loadFinanceControls(): Promise<void> {
    this.policyError.set(null);
    this.workflowError.set(null);
    try {
      const [policy, queue] = await Promise.all([
        this.api.getServiceFinancialPolicy(),
        this.api.getMilestonePaymentVerificationQueue(),
      ]);
      this.financialPolicy.set(policy);
      this.policyDraft.set({
        platformFeePercent: policy.platformFeeBps === null ? null : policy.platformFeeBps / 100,
        partnerTaxPercent: policy.partnerTaxBps === null ? null : policy.partnerTaxBps / 100,
        customerTaxPercent: policy.customerTaxBps === null ? null : policy.customerTaxBps / 100,
      });
      this.verificationQueue.set(queue);
    } catch (error) {
      this.policyError.set(this.errorMessage(error, 'Finance controls could not be loaded.'));
    }
  }

  setPolicyRate(
    field: 'platformFeePercent' | 'partnerTaxPercent' | 'customerTaxPercent',
    value: string | number | null,
  ): void {
    const parsed = value === '' || value === null ? null : Number(value);
    this.policyDraft.update((draft) => ({ ...draft, [field]: Number.isFinite(parsed) ? parsed : null }));
  }

  async saveFinancialPolicy(): Promise<void> {
    const draft = this.policyDraft();
    const rates = [draft.platformFeePercent, draft.partnerTaxPercent, draft.customerTaxPercent];
    if (rates.some((rate) => rate === null || !Number.isFinite(rate) || rate < 0 || rate > 100)) {
      this.policyError.set('Enter all three rates explicitly, from 0% to 100%. Use 0% where a rate does not apply.');
      return;
    }
    this.policyError.set(null);
    this.workflowBusy.set(true);
    try {
      const policy = await this.api.updateServiceFinancialPolicy({
        platformFeeBps: Math.round(Number(draft.platformFeePercent) * 100),
        partnerTaxBps: Math.round(Number(draft.partnerTaxPercent) * 100),
        customerTaxBps: Math.round(Number(draft.customerTaxPercent) * 100),
      });
      this.financialPolicy.set(policy);
      this.actionMessage.set('Financial rates saved. New milestone payment links will use this recorded policy.');
      await this.loadFinanceControls();
    } catch (error) {
      this.policyError.set(this.errorMessage(error, 'Financial rates could not be saved.'));
    } finally {
      this.workflowBusy.set(false);
    }
  }

  async verifyMilestone(payment: MilestonePaymentVerification): Promise<void> {
    if (!window.confirm(
      `Verify the captured ₹${payment.capturedAmount.toLocaleString('en-IN')} payment for ${payment.milestone} on ${payment.reference}? This creates the exact partner earning record.`,
    )) return;
    this.workflowError.set(null);
    this.verifyingMilestone.set(payment.milestoneId);
    try {
      const verification = await this.api.verifyMilestonePayment(payment.milestoneId);
      const refreshed = await this.ops.refreshFinance();
      if (!refreshed) throw new Error('Payment verified, but the payout ledger could not be refreshed.');
      this.actionMessage.set(
        `Payment verified. Earning ${verification.earningId} is recorded at ₹${verification.amount.toLocaleString('en-IN')} net; it is not yet a completed payout.`,
      );
      await this.loadFinanceControls();
    } catch (error) {
      this.workflowError.set(this.errorMessage(error, 'Milestone payment could not be verified.'));
    } finally {
      this.verifyingMilestone.set(null);
    }
  }

  async transferPayout(payout: Payout): Promise<void> {
    if (!window.confirm(
      `Submit RazorpayX payout ${payout.id} for ₹${payout.amount.toLocaleString('en-IN')} to ${payout.partner}? The provider may report a pending state.`,
    )) return;
    this.workflowError.set(null);
    this.transferringEarning.set(payout.id);
    try {
      const transfer = await this.api.initiatePartnerPayout(payout.id);
      const refreshed = await this.ops.refreshFinance();
      if (!refreshed) throw new Error('RazorpayX accepted the request, but the payout ledger could not be refreshed.');
      this.actionMessage.set(
        `RazorpayX payout ${transfer.transferId} was submitted with status “${transfer.status}”. A submitted payout is not proof of settlement; final status arrives from provider reconciliation.`,
      );
    } catch (error) {
      this.workflowError.set(this.errorMessage(error, 'Payout could not be submitted.'));
    } finally {
      this.transferringEarning.set(null);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') return error.error.message;
    return error instanceof Error ? error.message : fallback;
  }

  visiblePayouts(): Payout[] {
    return this.ops.payouts().filter((payout) => this.includeDemo() || !payout.isDemo);
  }

  payoutRole(payout: Payout): 'panel' | 'service' | 'repair' | 'demo' {
    return payout.role ?? 'service';
  }

  setStatus(filter: PayoutFilter): void {
    this.statusFilter.set(this.statusFilter() === filter ? 'all' : filter);
    this.pageIndex.set(0);
  }
  setRole(role: RoleFilter): void {
    this.roleFilter.set(this.roleFilter() === role ? 'all' : role);
    this.pageIndex.set(0);
  }
  setSearch(value: string): void {
    this.search.set(value);
    this.pageIndex.set(0);
  }
  setIncludeDemo(value: boolean): void {
    this.includeDemo.set(value);
    this.pageIndex.set(0);
  }
  previousPage(): void {
    this.pageIndex.update((value) => Math.max(0, value - 1));
  }
  nextPage(): void {
    this.pageIndex.update((value) => Math.min(this.totalPages() - 1, value + 1));
  }
  agingMax(): number {
    return Math.max(1, ...this.aging().map((item) => item.amount));
  }
}
