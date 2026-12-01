import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { OperationsService, type Invoice, type InvoiceType } from '../../../../core/services/operations.service';

type InvoiceFilter = 'all' | InvoiceType;

@Component({
  selector: 'app-invoices-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './invoices-page.html',
  styleUrl: './invoices-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoicesPage {
  readonly ops = inject(OperationsService);
  private readonly api = inject(AdminApiService);
  readonly savingInvoiceId = signal<string | null>(null);
  readonly actionError = signal('');
  readonly includeDemo = signal(true);
  readonly activeFilter = signal<InvoiceFilter>('all');
  readonly statusFilter = signal<'all' | 'paid' | 'unpaid' | 'overdue' | 'void'>('all');
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = 10;

  readonly visibleInvoices = computed(() =>
    this.ops.invoices().filter((invoice) => this.includeDemo() || !invoice.isDemo),
  );
  readonly filtered = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.visibleInvoices().filter((invoice) => {
      if (this.activeFilter() !== 'all' && invoice.type !== this.activeFilter()) return false;
      if (this.statusFilter() !== 'all' && invoice.status !== this.statusFilter()) return false;
      if (!term) return true;
      return [invoice.number, invoice.party, invoice.description, invoice.status]
        .some((value) => String(value || '').toLocaleLowerCase().includes(term));
    });
  });
  readonly pagedInvoices = computed(() => {
    const start = this.pageIndex() * this.pageSize;
    return this.filtered().slice(start, start + this.pageSize);
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize)));
  readonly pageRange = computed(() => {
    if (!this.filtered().length) return '0–0';
    const start = this.pageIndex() * this.pageSize + 1;
    const end = Math.min((this.pageIndex() + 1) * this.pageSize, this.filtered().length);
    return `${start}–${end}`;
  });
  readonly totalAmount = computed(() => this.visibleInvoices().reduce((sum, invoice) => sum + invoice.amount, 0));
  readonly paidAmount = computed(() => this.visibleInvoices()
    .filter((invoice) => invoice.status === 'paid')
    .reduce((sum, invoice) => sum + invoice.amount, 0));
  readonly outstandingAmount = computed(() => this.visibleInvoices()
    .filter((invoice) => invoice.status !== 'paid' && invoice.status !== 'void')
    .reduce((sum, invoice) => sum + Math.max(0, invoice.amount - (invoice.paidAmount ?? 0)), 0));
  readonly overdueAmount = computed(() => this.visibleInvoices()
    .filter((invoice) => invoice.status === 'overdue')
    .reduce((sum, invoice) => sum + Math.max(0, invoice.amount - (invoice.paidAmount ?? 0)), 0));

  readonly statusRows = computed<Array<{ status: 'paid' | 'unpaid' | 'overdue' | 'void'; label: string; count: number; amount: number }>>(() => ([
    { status: 'paid', label: 'Paid', count: this.statusCount('paid'), amount: this.visibleInvoices().filter((invoice) => invoice.status === 'paid').reduce((sum, invoice) => sum + invoice.amount, 0) },
    { status: 'unpaid', label: 'Unpaid', count: this.statusCount('unpaid'), amount: this.visibleInvoices().filter((invoice) => invoice.status === 'unpaid').reduce((sum, invoice) => sum + invoice.amount, 0) },
    { status: 'overdue', label: 'Overdue', count: this.statusCount('overdue'), amount: this.visibleInvoices().filter((invoice) => invoice.status === 'overdue').reduce((sum, invoice) => sum + invoice.amount, 0) },
    { status: 'void', label: 'Void', count: this.statusCount('void'), amount: this.visibleInvoices().filter((invoice) => invoice.status === 'void').reduce((sum, invoice) => sum + invoice.amount, 0) },
  ]));
  readonly monthly = computed(() => {
    const months: Array<{ key: string; label: string; invoiced: number; collected: number }> = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - offset);
      months.push({
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: date.toLocaleDateString('en-IN', { month: 'short' }),
        invoiced: 0,
        collected: 0,
      });
    }
    for (const invoice of this.visibleInvoices()) {
      const key = (invoice.issued || invoice.due || '').slice(0, 7);
      const month = months.find((item) => item.key === key);
      if (!month) continue;
      month.invoiced += invoice.amount;
      if (invoice.status === 'paid') month.collected += invoice.amount;
    }
    return months;
  });

  readonly trend = computed(() => {
    const points = this.monthly();
    const max = Math.max(1, ...points.flatMap((point) => [point.invoiced, point.collected]));
    const build = (field: 'invoiced' | 'collected') => points.map((point, index) => ({
      x: points.length === 1 ? 150 : index * (300 / (points.length - 1)),
      y: 104 - Math.round((point[field] / max) * 88),
    }));
    const invoiced = build('invoiced');
    const collected = build('collected');
    const line = (pts: Array<{ x: number; y: number }>) =>
      pts.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ');
    const area = (pts: Array<{ x: number; y: number }>) =>
      `${line(pts)} L${pts[pts.length - 1].x} 104 L${pts[0].x} 104 Z`;
    const maxIndex = points.reduce((best, point, index) => (point.invoiced > points[best].invoiced ? index : best), 0);
    return {
      invoicedLine: line(invoiced),
      invoicedArea: area(invoiced),
      collectedLine: line(collected),
      peak: { x: invoiced[maxIndex].x, y: invoiced[maxIndex].y, label: points[maxIndex].label },
      rows: points,
      max,
    };
  });

  readonly aging = computed(() => {
    const overdue = this.visibleInvoices().filter((invoice) => invoice.status === 'overdue');
    return [
      { label: '0–30d', amount: overdue.filter((invoice) => (invoice.daysOverdue ?? 0) <= 30).reduce((sum, invoice) => sum + invoice.amount, 0) },
      { label: '31–60d', amount: overdue.filter((invoice) => (invoice.daysOverdue ?? 0) >= 31 && (invoice.daysOverdue ?? 0) <= 60).reduce((sum, invoice) => sum + invoice.amount, 0) },
      { label: '60+d', amount: overdue.filter((invoice) => (invoice.daysOverdue ?? 0) > 60).reduce((sum, invoice) => sum + invoice.amount, 0) },
    ];
  });

  setFilter(filter: InvoiceFilter): void {
    this.activeFilter.set(filter);
    this.pageIndex.set(0);
  }
  setStatusFilter(filter: 'all' | 'paid' | 'unpaid' | 'overdue' | 'void'): void {
    this.statusFilter.set(this.statusFilter() === filter ? 'all' : filter);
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
  count(filter: 'all' | InvoiceType): number {
    if (filter === 'all') return this.visibleInvoices().length;
    return this.visibleInvoices().filter((invoice) => invoice.type === filter).length;
  }
  statusCount(status: 'paid' | 'unpaid' | 'overdue' | 'void'): number {
    return this.visibleInvoices().filter((invoice) => invoice.status === status).length;
  }
  statusClass(status: string): string {
    switch (status) {
      case 'paid': return 'paid';
      case 'overdue': return 'overdue';
      case 'void': return 'void';
      default: return 'unpaid';
    }
  }
  agingMax(): number {
    return Math.max(1, ...this.aging().map((item) => item.amount));
  }
  previousPage(): void {
    this.pageIndex.update((value) => Math.max(0, value - 1));
  }
  nextPage(): void {
    this.pageIndex.update((value) => Math.min(this.totalPages() - 1, value + 1));
  }

  async markPaid(id: string): Promise<void> {
    if (this.savingInvoiceId()) return;
    this.savingInvoiceId.set(id);
    this.actionError.set('');
    try {
      await this.ops.markInvoicePaid(id);
    } catch (error) {
      this.actionError.set(this.api.errorMessage(error, 'Invoice payment could not be saved.'));
    } finally {
      this.savingInvoiceId.set(null);
    }
  }
}
