import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { OperationsService, InvoiceType } from '../../../../core/services/operations.service';

@Component({
  selector: 'app-invoices-page',
  imports: [],
  templateUrl: './invoices-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoicesPage {
  readonly ops = inject(OperationsService);
  private readonly api = inject(AdminApiService);
  readonly savingInvoiceId = signal<string | null>(null);
  readonly actionError = signal('');
  activeFilter: 'all' | InvoiceType = 'all';

  setFilter(f: typeof this.activeFilter): void {
    this.activeFilter = f;
  }

  filtered() {
    const all = this.ops.invoices();
    if (this.activeFilter === 'all') return all;
    return all.filter((i) => i.type === this.activeFilter);
  }

  count(f: 'all' | InvoiceType): number {
    const all = this.ops.invoices();
    return f === 'all' ? all.length : all.filter((i) => i.type === f).length;
  }

  statusClass(status: string): string {
    switch (status) {
      case 'paid': return 'ok';
      case 'overdue': return 'bad';
      case 'void': return 'muted';
      default: return 'warn';
    }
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
