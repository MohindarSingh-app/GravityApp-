import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';


import { OperationsService } from '../../../../core/services/operations.service';
import type { AmcContract } from '../../../../core/services/operations.service';

type ExpiryFilter = 'all' | 'overdue' | 'urgent' | 'upcoming' | 'safe';

@Component({
  selector: 'app-amc-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './amc-page.html',
  styleUrl: './amc-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AmcPage {
  readonly ops = inject(OperationsService);
  readonly search = signal('');
  readonly planFilter = signal<'all' | 'comprehensive' | 'preventive' | 'labour'>('all');
  readonly expiryFilter = signal<ExpiryFilter>('all');
  readonly includeDemo = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = 10;

  readonly visibleContracts = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const plan = this.planFilter();
    const expiry = this.expiryFilter();
    return this.ops.amcs.filter((contract) => {
      if (!this.includeDemo() && this.isDemo(contract)) return false;
      if (plan !== 'all' && !contract.plan.toLocaleLowerCase().includes(plan)) return false;
      if (expiry !== 'all' && this.expiryBucket(contract.daysLeft) !== expiry) return false;
      if (!term) return true;
      return [contract.id, contract.company, contract.plan, contract.compliance]
        .some((value) => value.toLocaleLowerCase().includes(term));
    });
  });

  readonly selectedContract = computed(() =>
    this.visibleContracts().find((contract) => contract.id === this.selectedId())
      ?? this.visibleContracts()[0]
      ?? null,
  );

  readonly pagedContracts = computed(() => {
    const start = this.pageIndex() * this.pageSize;
    return this.visibleContracts().slice(start, start + this.pageSize);
  });
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.visibleContracts().length / this.pageSize)),
  );
  readonly pageRange = computed(() => {
    if (!this.visibleContracts().length) return '0–0';
    const start = this.pageIndex() * this.pageSize + 1;
    const end = Math.min((this.pageIndex() + 1) * this.pageSize, this.visibleContracts().length);
    return `${start}–${end}`;
  });

  readonly liveContracts = computed(() => this.ops.amcs.filter((contract) => !this.isDemo(contract)));
  readonly demoContracts = computed(() => this.ops.amcs.filter((contract) => this.isDemo(contract)));
  readonly expiringContracts = computed(() =>
    this.ops.amcs.filter((contract) => contract.daysLeft >= 0 && contract.daysLeft <= 30),
  );
  readonly overdueContracts = computed(() =>
    this.ops.amcs.filter((contract) => contract.daysLeft < 0),
  );
  readonly recordedValue = computed(() =>
    this.includeDemo()
      ? this.ops.amcs.reduce((sum, contract) => sum + (contract.value ?? 0), 0)
      : this.liveContracts().reduce((sum, contract) => sum + (contract.value ?? 0), 0),
  );
  readonly visitRows = computed(() => this.visibleContracts().slice(0, 5));
  readonly monthlyRisk = computed(() => {
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() + index);
      return {
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: date.toLocaleDateString('en-IN', { month: 'short' }),
        count: 0,
      };
    });
    for (const contract of this.visibleContracts()) {
      if (!contract.expires) continue;
      const key = contract.expires.slice(0, 7);
      const month = months.find((item) => item.key === key);
      if (month) month.count += 1;
    }
    return months;
  });
  readonly radialGradient = computed(() => {
    const plans = ['comprehensive', 'preventive', 'labour', 'non_comprehensive', 'breakdown'] as const;
    const counts = plans.map((plan) => this.planCountLabel(plan));
    const total = counts.reduce((sum, count) => sum + count, 0);
    if (!total) return 'conic-gradient(var(--surface-2) 0 100%)';
    const colors = ['#4355c6', '#0f9f8f', '#d97706', '#8b5bd1', '#64748b'];
    let position = 0;
    const segments = counts.map((count, index) => {
      if (!count) return null;
      const start = position;
      position += (count / total) * 100;
      return `${colors[index]} ${start}% ${position}%`;
    }).filter(Boolean);
    return `conic-gradient(${segments.join(', ')})`;
  });
  readonly riskSpark = computed(() => {
    const points = this.monthlyRisk();
    const max = Math.max(1, ...points.map((point) => point.count));
    const coordinates = points.map((point, index) => {
      const x = points.length === 1 ? 120 : (index / (points.length - 1)) * 240;
      const y = 92 - (point.count / max) * 76;
      return { x, y };
    });
    const line = coordinates.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ');
    const area = `${line} L240 100 L0 100 Z`;
    return { line, area, coordinates };
  });

  isDemo(contract: AmcContract): boolean {
    return contract.isDemo;
  }

  statusClass(contract: AmcContract): string {
    if (contract.daysLeft < 0) return 'expired';
    if (contract.daysLeft <= 30) return 'bad';
    if (contract.daysLeft <= 90) return 'warn';
    return 'ok';
  }

  statusLabel(contract: AmcContract): string {
    if (contract.daysLeft < 0) return 'Expired';
    if (contract.daysLeft <= 30) return 'Expiring soon';
    if (contract.daysLeft <= 90) return 'Upcoming';
    return 'Active';
  }

  expiryBucket(days: number): ExpiryFilter {
    if (days < 0) return 'overdue';
    if (days <= 30) return 'urgent';
    if (days <= 90) return 'upcoming';
    return 'safe';
  }

  bucketCount(bucket: ExpiryFilter): number {
    return this.ops.amcs.filter((contract) =>
      this.expiryBucket(contract.daysLeft) === bucket
      && (this.includeDemo() || !this.isDemo(contract))
    ).length;
  }

  runwayHeight(bucket: ExpiryFilter): number {
    const counts: number[] = ['overdue', 'urgent', 'upcoming', 'safe']
      .map((item) => this.bucketCount(item as ExpiryFilter));
    const max = Math.max(1, ...counts);
    const count = this.bucketCount(bucket);
    return count === 0 ? 8 : Math.max(24, Math.round((count / max) * 88));
  }

  setExpiryFilter(bucket: ExpiryFilter): void {
    this.expiryFilter.set(this.expiryFilter() === bucket ? 'all' : bucket);
    this.pageIndex.set(0);
  }

  setPlanFilter(plan: 'all' | 'comprehensive' | 'preventive' | 'labour'): void {
    this.planFilter.set(plan);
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

  selectContract(contract: AmcContract): void {
    this.selectedId.set(contract.id);
    this.actionMessage.set(null);
  }

  planCount(plan: 'comprehensive' | 'preventive' | 'labour'): number {
    return this.planCountLabel(plan);
  }

  planCountLabel(plan: 'comprehensive' | 'preventive' | 'labour' | 'non_comprehensive' | 'breakdown'): number {
    return this.ops.amcs.filter((contract) =>
      contract.plan.toLocaleLowerCase().includes(plan)
      && (this.includeDemo() || !this.isDemo(contract))
    ).length;
  }

  planShare(plan: 'comprehensive' | 'preventive' | 'labour'): number {
    const total = this.ops.amcs.filter((contract) =>
      this.includeDemo() || !this.isDemo(contract)
    ).length || 1;
    return (this.planCount(plan) / total) * 100;
  }

  cadenceLabel(contract: AmcContract): number {
    return contract.visitsPerYear ?? 0;
  }

  cadenceCompleted(contract: AmcContract): number {
    return 0;
  }

  daysClass(days: number): string {
    if (days < 0) return 'expired';
    if (days <= 30) return 'bad';
    if (days <= 90) return 'warn';
    return 'ok';
  }
}
