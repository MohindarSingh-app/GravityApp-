import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { Dispute, DisputeStatus, DisputeVerdict } from '../../../../core/models/dispute.model';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';

const VERDICT_LABELS: Record<DisputeVerdict, string> = {
  PARTNER_RELEASE: 'Release partner payout',
  CUSTOMER_REFUND: 'Customer refund instruction',
  FREE_REWORK: 'Free rework instruction',
  SPLIT: '50/50 settlement instruction',
};

const CHART_COLORS = ['#4355c6', '#0f9f8f', '#dc8a26', '#8b5bd1', '#d34e61', '#2b8dcc', '#64748b'];

@Component({
  selector: 'app-disputes-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './disputes-page.html',
  styleUrl: './disputes-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DisputesPage {
  readonly ops = inject(OperationsService);
  readonly auth = inject(AuthService);
  readonly activeFilter = signal<'all' | DisputeStatus>('all');
  readonly search = signal('');
  readonly selectedId = signal<string | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly verdictOptions = Object.entries(VERDICT_LABELS) as Array<[DisputeVerdict, string]>;
  readonly verdict = signal<DisputeVerdict>('PARTNER_RELEASE');
  decisionNote = '';

  readonly filtered = computed(() => {
    const filter = this.activeFilter();
    const term = this.search().trim().toLocaleLowerCase();
    return this.ops.disputes().filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!term) return true;
      return [
        item.id,
        item.job,
        item.partner,
        item.customer,
        item.company,
        item.category,
        item.description,
      ].some((value) => value.toLocaleLowerCase().includes(term));
    });
  });
  readonly selectedCase = computed(() =>
    this.filtered().find((item) => item.id === this.selectedId()) ?? this.filtered()[0] ?? null,
  );
  readonly metrics = computed(() => this.ops.disputeDashboard()?.metrics ?? null);
  readonly charts = computed(() => this.ops.disputeDashboard()?.charts ?? null);

  setFilter(filter: 'all' | DisputeStatus): void {
    this.activeFilter.set(filter);
  }

  count(filter: 'all' | DisputeStatus): number {
    const items = this.ops.disputes();
    return filter === 'all' ? items.length : items.filter((item) => item.status === filter).length;
  }

  select(item: Dispute): void {
    this.selectedId.set(item.id);
    this.actionError.set(null);
    this.actionMessage.set(null);
  }

  statusClass(status: DisputeStatus): string {
    switch (status) {
      case 'resolved': return 'resolved';
      case 'investigating': return 'investigating';
      case 'escalated': return 'escalated';
      default: return 'open';
    }
  }

  statusLabel(status: DisputeStatus): string {
    return status.replace('_', ' ');
  }

  chartWidth(value: number, values: number[]): number {
    const max = Math.max(1, ...values);
    return value === 0 ? 0 : Math.max(3, (value / max) * 100);
  }

  chartHeight(value: number, values: number[]): number {
    const max = Math.max(1, ...values);
    return value === 0 ? 0 : Math.max(8, (value / max) * 100);
  }

  weeklyBarHeight(value: number, values: Array<{ raised: number; closed: number }>): number {
    const max = Math.max(1, ...values.map((point) => Math.max(point.raised, point.closed)));
    return value === 0 ? 0 : Math.max(8, (value / max) * 100);
  }

  shareWidth(value: number, values: number[]): number {
    const total = values.reduce((sum, item) => sum + item, 0);
    return total > 0 ? (value / total) * 100 : 0;
  }

  chartColor(index: number): string {
    return CHART_COLORS[index % CHART_COLORS.length];
  }

  originTotal(): number {
    return (this.charts()?.origins ?? []).reduce((total, point) => total + point.value, 0);
  }

  outcomeTotal(): number {
    return (this.charts()?.outcomes ?? []).reduce((total, point) => total + point.value, 0);
  }

  originGradient(): string {
    const points = this.charts()?.origins ?? [];
    const total = points.reduce((sum, point) => sum + point.value, 0);
    if (!total) return 'conic-gradient(var(--surface-2) 0% 100%)';
    let offset = 0;
    const stops = points.map((point, index) => {
      const start = offset;
      offset += (point.value / total) * 100;
      return `${this.chartColor(index)} ${start}% ${offset}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }

  resolutionLabel(verdict: DisputeVerdict | null): string {
    return verdict ? VERDICT_LABELS[verdict] : 'No verdict';
  }

  escrowLabel(status: string): string {
    const labels: Record<string, string> = {
      FROZEN: 'Payout held',
      PAID_BEFORE_CASE: 'Payout marked paid before case',
      RELEASED: 'Release instruction recorded',
      REFUND_INSTRUCTION: 'Refund instruction recorded',
      SPLIT_INSTRUCTION: 'Split instruction recorded',
      REWORK_REQUIRED: 'Rework required; payout held',
    };
    return labels[status] ?? status;
  }

  async updateStatus(item: Dispute, status: DisputeStatus): Promise<void> {
    this.busy.set(true);
    this.actionError.set(null);
    this.actionMessage.set(null);
    try {
      await this.ops.updateDisputeStatus(item.id, status);
      this.actionMessage.set(`Case ${item.id} moved to ${status}.`);
    } catch (error) {
      this.actionError.set(error instanceof Error ? error.message : 'The case status could not be updated.');
    } finally {
      this.busy.set(false);
    }
  }

  async recordVerdict(): Promise<void> {
    const item = this.selectedCase();
    if (!item) return;
    if (this.decisionNote.trim().length < 3) {
      this.actionError.set('Add a short decision note before recording the verdict.');
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    this.actionMessage.set(null);
    try {
      await this.ops.resolveDispute(item.id, this.verdict(), this.decisionNote.trim());
      this.decisionNote = '';
      this.actionMessage.set(`Verdict recorded for ${item.id}. No funds were moved.`);
    } catch (error) {
      this.actionError.set(error instanceof Error ? error.message : 'The verdict could not be recorded.');
    } finally {
      this.busy.set(false);
    }
  }
}
