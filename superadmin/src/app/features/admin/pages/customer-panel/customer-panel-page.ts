import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import type { AuditEntry, PlatformRegistration } from '../../../../core/models/user.model';

interface CustomerModule {
  key: string;
  title: string;
  description: string;
  route: string;
  enabled: boolean;
  maintenanceMode: boolean;
}

const MODULE_SEEDS: Omit<CustomerModule, 'enabled' | 'maintenanceMode'>[] = [
  { key: 'auth', title: 'Registration & OTP', description: 'Signup, OTP and corporate verification', route: '/directory' },
  { key: 'dashboard', title: 'Customer Dashboard', description: 'Widgets, maintenance banners and SOS', route: '/directory' },
  { key: 'emergency', title: 'Emergency Service', description: 'Priority dispatch and response SLA', route: '/livemonitor' },
  { key: 'booking', title: 'Service Booking', description: 'Categories, slots and submissions', route: '/jobs' },
  { key: 'tracking', title: 'Jobs & Tracking', description: 'GPS, job OTP and ratings', route: '/livemonitor' },
  { key: 'amc', title: 'AMC & Compliance', description: 'Certificates and renewal requests', route: '/amc' },
  { key: 'marketplace', title: 'Marketplace', description: 'Catalog, cart and checkout control', route: '/invoices' },
  { key: 'support', title: 'Support & Helpdesk', description: 'Escalation and support requests', route: '/disputes' },
  { key: 'profile', title: 'Customer Profile', description: 'Sites, GST and account governance', route: '/companies' },
];

type LogFilter = 'all' | 'customer' | 'admin' | 'security' | 'amc';

@Component({
  selector: 'app-customer-panel-page',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './customer-panel-page.html',
  styleUrl: './customer-panel-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerPanelPage {
  private readonly api = inject(AdminApiService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly reason = signal('');
  readonly search = signal('');
  readonly logFilter = signal<LogFilter>('all');
  readonly registrations = signal<PlatformRegistration[]>([]);
  readonly events = signal<AuditEntry[]>([]);
  readonly modules = signal<CustomerModule[]>([]);

  readonly customerCount = computed(() =>
    this.registrations().filter((item) => item.app === 'service-admin').length,
  );
  readonly partnerCount = computed(() =>
    this.registrations().filter((item) => item.app === 'energy-hub').length,
  );

  readonly filteredEvents = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.events().filter((event) => {
      if (this.logFilter() !== 'all') {
        const action = event.action.toLocaleLowerCase();
        if (this.logFilter() === 'customer' && !action.includes('customer') && !action.includes('job') && !action.includes('amc')) return false;
        if (this.logFilter() === 'admin' && !action.includes('customer_app') && !action.includes('permission') && !action.includes('user') && !action.includes('company')) return false;
        if (this.logFilter() === 'security' && !action.includes('login') && !action.includes('otp') && !action.includes('session')) return false;
        if (this.logFilter() === 'amc' && !action.includes('amc') && !action.includes('invoice')) return false;
      }
      if (!term) return true;
      return [event.action, event.actorEmail, event.targetType, event.targetId]
        .some((value) => String(value || '').toLocaleLowerCase().includes(term));
    });
  });

  readonly adminCount = computed(() => this.events().filter((event) =>
    event.action.includes('customer_app') || event.action.includes('permission') || event.action.includes('user') || event.action.includes('company'),
  ).length);
  readonly securityCount = computed(() => this.events().filter((event) =>
    event.action.includes('login') || event.action.includes('otp') || event.action.includes('session'),
  ).length);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [registrations, events, config] = await Promise.all([
        this.api.getRegistrations(),
        this.api.getAuditEvents(),
        this.api.getCustomerAppConfig(),
      ]);
      const configMap = new Map(config.map((item) => [item.moduleKey, item]));
      this.registrations.set(registrations);
      this.events.set(events);
      this.modules.set(MODULE_SEEDS.map((seed) => {
        const item = configMap.get(seed.key);
        return {
          ...seed,
          enabled: item?.enabled ?? true,
          maintenanceMode: item?.maintenanceMode ?? false,
        };
      }));
    } catch (error) {
      this.error.set(this.api.errorMessage(error, 'Unable to load customer app command data.'));
    } finally {
      this.loading.set(false);
    }
  }

  setFilter(filter: LogFilter): void {
    this.logFilter.set(filter);
  }

  setSearch(value: string): void {
    this.search.set(value);
  }

  async toggleModule(module: CustomerModule): Promise<void> {
    const note = this.reason().trim();
    if (!note) {
      this.error.set('A confirmation note is required before changing runtime configuration.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.updateCustomerAppModule(module.key, !module.enabled, note);
      this.reason.set('');
      await this.load();
    } catch (error) {
      this.error.set(this.api.errorMessage(error, 'Customer app configuration could not be updated.'));
    } finally {
      this.saving.set(false);
    }
  }

  eventDetails(event: AuditEntry): string {
    return Object.entries(event.details)
      .map(([key, value]) => `${key}: ${String(value)}`)
      .join(' · ');
  }

  formatTime(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }
}
