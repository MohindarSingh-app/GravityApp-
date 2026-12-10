import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { OperationsService } from '../../../../core/services/operations.service';
import type { PlatformRegistration } from '../../../../core/models/user.model';

type AppFilter = 'all' | 'energy-hub' | 'service-admin';
type PartnerRoleFilter = 'all' | 'service' | 'repairing' | 'panelmaker' | 'supplier';

const PARTNER_ROLES: Array<{
  id: Exclude<PartnerRoleFilter, 'all'>;
  title: string;
  desc: string;
  icon: 'users' | 'tool' | 'grid' | 'truck';
}> = [
  { id: 'service', title: 'Service Partners', desc: 'Onsite jobs, workflow and earnings', icon: 'users' },
  { id: 'repairing', title: 'Repairing Partners', desc: 'Workshop repairs and job queue', icon: 'tool' },
  { id: 'panelmaker', title: 'Panel Makers', desc: 'Requests and production queue', icon: 'grid' },
  { id: 'supplier', title: 'Suppliers', desc: 'Catalog, products and deliveries', icon: 'truck' },
];

const PARTNER_FLOWS = [
  { title: 'Onboarding', steps: 'Mobile → OTP → Profile → Documents → Review' },
  { title: 'Job lifecycle', steps: 'Incoming → Accepted → Workflow → Success' },
  { title: 'Delivery', steps: 'Delivery job → Confirmation → Success' },
  { title: 'Operations', steps: 'Schedule → Earnings → Profile → Specializations' },
];

@Component({
  selector: 'app-directory-page',
  imports: [RouterLink],
  templateUrl: './directory-page.html',
  styleUrl: './directory-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirectoryPage {
  private readonly api = inject(AdminApiService);
  readonly operations = inject(OperationsService);

  readonly registrations = signal<PlatformRegistration[]>([]);
  readonly activeFilter = signal<AppFilter>('all');
  readonly search = signal('');
  readonly page = signal(1);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly pageSize = 24;
  readonly roleFilter = signal<PartnerRoleFilter>('all');
  readonly partnerRoles = computed(() => PARTNER_ROLES.map((role) => ({
    ...role,
    count: this.operations.partnerRoleCounts().find((item) => item.type === role.id)?.count ?? 0,
  })));
  readonly partnerFlows = PARTNER_FLOWS;
  readonly totalPartners = computed(() =>
    this.operations.partnerRoleCounts().reduce((total, role) => total + role.count, 0),
  );

  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const roleFilter = this.roleFilter();
    return this.registrations().filter((registration) => {
      const matchesApp = this.activeFilter() === 'all' || registration.app === this.activeFilter();
      const registrationRole = registration.role.toLocaleLowerCase();
      const matchesRole = roleFilter === 'all'
        || (roleFilter === 'repairing' && registrationRole.includes('repair'))
        || (roleFilter === 'panelmaker' && registrationRole.includes('panel'))
        || (roleFilter === 'supplier' && registrationRole.includes('supplier'))
        || (roleFilter === 'service' && registrationRole.includes('service'));
      const searchable = [
        registration.name,
        registration.email,
        registration.phone,
        registration.registrationId,
        registration.role,
        registration.profile.businessName,
        registration.profile.companyName,
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesApp && matchesRole && (!query || searchable.includes(query));
    });
  });

  readonly energyHubCount = computed(
    () => this.registrations().filter((registration) => registration.app === 'energy-hub').length,
  );
  readonly serviceAdminCount = computed(
    () => this.registrations().filter((registration) => registration.app === 'service-admin').length,
  );
  readonly onlineCount = computed(
    () => this.registrations().filter(
      (registration) => registration.app === 'energy-hub' && registration.profile.online === true,
    ).length,
  );
  readonly onlineRate = computed(() =>
    this.energyHubCount()
      ? Math.round((this.onlineCount() / this.energyHubCount()) * 100)
      : 0,
  );
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize)));
  readonly visibleRegistrations = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filtered().slice(start, start + this.pageSize);
  });
  readonly showingStart = computed(() =>
    this.filtered().length ? (this.page() - 1) * this.pageSize + 1 : 0,
  );
  readonly showingEnd = computed(() =>
    Math.min(this.page() * this.pageSize, this.filtered().length),
  );

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.registrations.set(await this.api.getRegistrations());
    } catch (error) {
      this.error.set(this.api.errorMessage(error, 'Unable to load registered accounts.'));
    } finally {
      this.loading.set(false);
    }
  }

  setFilter(filter: AppFilter): void {
    this.activeFilter.set(filter);
    this.page.set(1);
  }

  setRoleFilter(filter: PartnerRoleFilter): void {
    this.roleFilter.set(this.roleFilter() === filter ? 'all' : filter);
    this.activeFilter.set(filter === 'all' ? this.activeFilter() : 'energy-hub');
    this.page.set(1);
  }

  changePage(nextPage: number): void {
    this.page.set(Math.min(Math.max(nextPage, 1), this.pageCount()));
  }

  updateSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  clearSearch(): void {
    this.search.set('');
    this.page.set(1);
  }

  clearFilters(): void {
    this.activeFilter.set('all');
    this.roleFilter.set('all');
    this.clearSearch();
  }

  appLabel(app: PlatformRegistration['app']): string {
    return app === 'energy-hub' ? 'Energy Hub' : 'Service Admin';
  }

  appIconName(app: PlatformRegistration['app']): 'pulse' | 'tool' {
    return app === 'energy-hub' ? 'pulse' : 'tool';
  }

  formatLabel(value: string | null | undefined): string {
    if (!value) return 'Not provided';
    return value.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  }

  formatDate(value: string | null): string {
    if (!value) return 'Not recorded';
    const date = Date.parse(value);
    return Number.isNaN(date)
      ? 'Not recorded'
      : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(date);
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value);
  }
}
