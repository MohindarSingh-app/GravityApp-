export interface CompanyAccount {
  id: string;
  name: string;
  gst: string;
  pan?: string;
  industry?: string;
  tier?: string;
  sites: number;
  legalEntities?: number;
  users: number;
  assets?: number;
  activeAmcs?: number;
  amc: string;
  amcExpiresAt?: string | null;
  totalJobs: number;
  revenue: number;
  creditLimit?: number;
  outstanding?: number;
  overdueInvoices?: number;
  paymentTermsDays?: number;
  accountManager?: string;
  creditHold?: boolean;
  isDemo?: boolean;
  lastActivityAt?: string | null;
}

export interface CompanyPortfolioMetrics {
  accounts: number;
  legalEntities: number;
  sites: number;
  activeAmcAccounts: number;
  uncoveredAccounts: number;
  ltvRevenue: number;
  creditHoldAccounts: number;
  overdueExposure: number;
}

export interface CompanyPortfolioCharts {
  accountValueRisk: Array<{
    id: string;
    label: string;
    revenue: number;
    outstanding: number;
    assets: number;
    creditHold: boolean;
  }>;
  amcCoverage: { covered: number; uncovered: number };
  industryRevenue: Array<{ label: string; value: number }>;
  creditExposure: Array<{
    id: string;
    label: string;
    limit: number;
    used: number;
    creditHold: boolean;
  }>;
  topAssets: Array<{ id: string; label: string; value: number }>;
  growth: Array<{ label: string; accounts: number; sites: number }>;
}

export interface CompanyPortfolio {
  items: CompanyAccount[];
  metrics: CompanyPortfolioMetrics;
  charts: CompanyPortfolioCharts;
  sourceStatus: 'connected' | 'not-connected';
}

export interface CompanyAccountDetail {
  account: CompanyAccount & {
    createdAt: string | null;
  };
  entities: Array<{
    id: string;
    name: string;
    legalName: string;
    gst: string;
    industry: string;
    city: string;
    state: string;
    status: string;
  }>;
  sites: Array<{
    id: string;
    companyId: string;
    company: string;
    name: string;
    address: string;
    city: string;
    state: string;
    status: string;
    contactName: string;
    contactPhone: string;
    contactEmail: string;
  }>;
  assets: Array<{
    id: string;
    assetNumber: string;
    serialNumber: string;
    type: string;
    manufacturer: string;
    model: string;
    location: string;
    warrantyExpiresAt: string | null;
    site: string;
    activeAmcId: string | null;
  }>;
  amcs: Array<{
    id: string;
    number: string;
    type: string;
    coverage: string;
    startDate: string;
    endDate: string;
    status: string;
    company: string;
    site: string;
  }>;
  invoices: Array<{
    id: string;
    number: string;
    type: 'customer';
    party: string;
    amount: number;
    status: string;
    due: string;
    description: string;
    paidAmount: number;
    issued: string;
    company: string;
    site: string;
  }>;
  jobs: Array<{
    id: string;
    reference: string;
    title: string;
    status: string;
    stage: string;
    createdAt: string | null;
    company: string;
  }>;
  disputes: Array<{
    id: string;
    status: string;
    createdAt: string | null;
    jobReference: string;
    company: string;
  }>;
  sourceStatus: 'connected';
}
