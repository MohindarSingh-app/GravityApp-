import { ChangeDetectionStrategy, Component, computed, HostListener, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { OperationsService } from '../../../../core/services/operations.service';
import type { CompanyAccount, CompanyAccountDetail } from '../../../../core/models/company.model';

type CompanyTab = 'overview' | 'sites-assets' | 'amc' | 'finance' | 'activity';

@Component({
  selector: 'app-companies-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './companies-page.html',
  styleUrl: './companies-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompaniesPage {
  readonly ops = inject(OperationsService);
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  readonly searchTerm = signal('');
  readonly industryFilter = signal('all');
  readonly tierFilter = signal('all');
  readonly selectedAccount = signal<CompanyAccount | null>(null);
  readonly accountDetail = signal<CompanyAccountDetail | null>(null);
  readonly activeTab = signal<CompanyTab>('overview');
  readonly detailLoading = signal(false);
  readonly actionLoading = signal(false);
  readonly serialSaving = signal<string | null>(null);
  readonly assetSerialDrafts = signal<Record<string, string>>({});
  readonly detailError = signal('');
  readonly actionError = signal('');
  readonly industries = ['STEEL', 'AUTO', 'PHARMA', 'COLD_CHAIN', 'OTHER'];
  readonly tiers = ['ENTERPRISE', 'MID_MARKET', 'SME'];
  readonly demoAccountCount = computed(() => this.ops.companies.filter((company) => company.isDemo).length);
  readonly demoSiteCount = computed(() => this.ops.companies
    .filter((company) => company.isDemo)
    .reduce((total, company) => total + company.sites, 0));

  readonly filteredCompanies = computed(() => {
    const search = this.searchTerm().trim().toLocaleLowerCase();
    return this.ops.companies.filter((company) => {
      const matchesSearch = !search || [
        company.name, company.gst, company.pan, company.industry, company.accountManager,
      ].some((value) => value?.toLocaleLowerCase().includes(search));
      const matchesIndustry = this.industryFilter() === 'all'
        || company.industry === this.industryFilter();
      const matchesTier = this.tierFilter() === 'all' || company.tier === this.tierFilter();
      return matchesSearch && matchesIndustry && matchesTier;
    });
  });

  constructor() {
    const company = this.route.snapshot.queryParamMap.get('company');
    if (company) this.searchTerm.set(company);
  }

  setSearch(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  setIndustry(event: Event): void {
    this.industryFilter.set((event.target as HTMLSelectElement).value);
  }

  setTier(event: Event): void {
    this.tierFilter.set((event.target as HTMLSelectElement).value);
  }

  async openAccount(company: CompanyAccount): Promise<void> {
    this.selectedAccount.set(company);
    this.accountDetail.set(null);
    this.assetSerialDrafts.set({});
    this.activeTab.set('overview');
    this.detailLoading.set(true);
    this.detailError.set('');
    this.actionError.set('');
    try {
      const detail = await this.api.getCompanyAccountDetail(company.id);
      if (this.selectedAccount()?.id === company.id) this.accountDetail.set(detail);
    } catch (error) {
      if (this.selectedAccount()?.id === company.id) {
        this.detailError.set(this.api.errorMessage(error, 'Company account details could not be loaded.'));
      }
    } finally {
      if (this.selectedAccount()?.id === company.id) this.detailLoading.set(false);
    }
  }

  closeAccount(): void {
    this.selectedAccount.set(null);
    this.accountDetail.set(null);
    this.detailLoading.set(false);
  }

  @HostListener('document:keydown.escape')
  closeAccountOnEscape(): void {
    if (this.selectedAccount()) this.closeAccount();
  }

  async toggleCreditHold(): Promise<void> {
    const account = this.selectedAccount();
    if (!account || this.actionLoading()) return;
    const accountId = account.id;
    this.actionLoading.set(true);
    this.actionError.set('');
    try {
      const nextState = !account.creditHold;
      await this.ops.updateCompanyCreditHold(account.id, nextState);
      this.selectedAccount.update((current) => current?.id === account.id
        ? { ...current, creditHold: nextState }
        : current);
      this.accountDetail.update((detail) => detail?.account.id === account.id
        ? { ...detail, account: { ...detail.account, creditHold: nextState } }
        : detail);
    } catch (error) {
      if (this.selectedAccount()?.id === accountId) {
        this.actionError.set(this.api.errorMessage(error, 'Credit hold could not be updated.'));
      }
    } finally {
      this.actionLoading.set(false);
    }
  }

  setAssetSerial(id: string, event: Event): void {
    const serialNumber = (event.target as HTMLInputElement).value;
    this.assetSerialDrafts.update((drafts) => ({ ...drafts, [id]: serialNumber }));
  }

  async saveAssetSerial(id: string): Promise<void> {
    const serialNumber = (this.assetSerialDrafts()[id] ?? '').trim();
    if (!serialNumber || this.serialSaving()) return;
    const accountId = this.selectedAccount()?.id;
    this.serialSaving.set(id);
    this.actionError.set('');
    try {
      await this.api.updateCompanyAssetSerial(id, serialNumber);
      this.accountDetail.update((detail) => detail
        ? {
            ...detail,
            assets: detail.assets.map((asset) =>
              asset.id === id ? { ...asset, serialNumber } : asset,
            ),
          }
        : detail);
      this.assetSerialDrafts.update((drafts) => {
        const next = { ...drafts };
        delete next[id];
        return next;
      });
    } catch (error) {
      if (this.selectedAccount()?.id === accountId) {
        this.actionError.set(this.api.errorMessage(error, 'Asset serial number could not be updated.'));
      }
    } finally {
      this.serialSaving.set(null);
    }
  }

  selectTab(tab: CompanyTab): void {
    this.activeTab.set(tab);
  }

  formatCurrency(value: number): string {
    if (value >= 10_000_000) return `₹${(value / 10_000_000).toFixed(2)} Cr`;
    if (value >= 100_000) return `₹${(value / 100_000).toFixed(2)} L`;
    return `₹${Math.round(value).toLocaleString('en-IN')}`;
  }

  amcClass(amc: string): string {
    switch (amc) {
      case 'Active': return 'ok';
      case 'Expiring': return 'warn';
      default: return 'muted';
    }
  }

  bubbleX(company: CompanyAccount): number {
    const accounts = this.ops.companyPortfolio()?.charts.accountValueRisk ?? [];
    const maximum = Math.max(1, ...accounts.map((account) => account.revenue));
    return 40 + (company.revenue / maximum) * 500;
  }

  bubbleY(company: CompanyAccount): number {
    const accounts = this.ops.companyPortfolio()?.charts.accountValueRisk ?? [];
    const maximum = Math.max(1, ...accounts.map((account) => account.outstanding));
    return 150 - ((company.outstanding ?? 0) / maximum) * 120;
  }

  bubbleRadius(company: CompanyAccount): number {
    return Math.min(14, 4 + Math.sqrt(company.assets ?? 0) * 0.75);
  }

  exposureWidth(used: number, limit: number): number {
    return Math.min(100, limit > 0 ? (used / limit) * 100 : 0);
  }

  industryShare(value: number): number {
    const industries = this.ops.companyPortfolio()?.charts.industryRevenue ?? [];
    const total = industries.reduce((sum, item) => sum + item.value, 0);
    return total > 0 ? (value / total) * 100 : 0;
  }

  amcDasharray(covered: number, total: number): string {
    const circumference = Math.PI * 45;
    return `${total > 0 ? (covered / total) * circumference : 0} ${circumference}`;
  }

  assetWidth(value: number, accounts: Array<{ value: number }>): number {
    const maximum = Math.max(1, ...accounts.map((account) => account.value));
    return (value / maximum) * 100;
  }

  growthLine(metric: 'accounts' | 'sites'): string {
    const points = this.ops.companyPortfolio()?.charts.growth ?? [];
    if (points.length < 2) return '';
    const maximum = Math.max(1, ...points.map((point) => point[metric]));
    return points.map((point, index) => {
      const x = 20 + (index / (points.length - 1)) * 560;
      const y = 110 - (point[metric] / maximum) * 85;
      return `${x},${y}`;
    }).join(' ');
  }

  growthArea(metric: 'accounts' | 'sites'): string {
    const line = this.growthLine(metric);
    return line ? `${line} 580,110 20,110` : '';
  }

  growthX(index: number, length: number): number {
    return length < 2 ? 300 : 20 + (index / (length - 1)) * 560;
  }

  openAccountById(id: string): void {
    const account = this.ops.companies.find((company) => company.id === id);
    if (account) void this.openAccount(account);
  }

}
