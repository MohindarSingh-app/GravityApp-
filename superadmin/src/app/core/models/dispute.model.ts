export type DisputeStatus = 'open' | 'investigating' | 'escalated' | 'resolved';
export type DisputeVerdict = 'PARTNER_RELEASE' | 'CUSTOMER_REFUND' | 'FREE_REWORK' | 'SPLIT';

export interface DisputeEvidence {
  type: string;
  sourceId: string | null;
  note: string | null;
  fileName: string | null;
  at: string;
}

export interface DisputeTimelineEntry {
  type: string;
  actor: string;
  details: Record<string, unknown>;
  at: string;
}

export interface DisputeJobPhoto {
  type: string;
  fileName: string | null;
  at: string;
}

export interface DisputeJobActivity {
  fromStage: string | null;
  toStage: string | null;
  at: string;
}

export interface Dispute {
  id: string;
  job: string;
  partner: string;
  customer: string;
  company: string;
  reason: string;
  category: string;
  status: DisputeStatus;
  source: string;
  raisedBy: string;
  description: string;
  openedAt: string;
  slaDueAt: string;
  amount: number;
  invoiceRef: string | null;
  escrowStatus: string;
  payoutStatus: string | null;
  photoCount: number;
  gpsEventCount: number;
  stageEventCount: number;
  timeline: DisputeTimelineEntry[];
  evidence: DisputeEvidence[];
  jobPhotos: DisputeJobPhoto[];
  jobActivity: DisputeJobActivity[];
  resolutionVerdict: DisputeVerdict | null;
  resolutionNote: string | null;
  demo: boolean;
}

export interface DisputeChartPoint {
  label: string;
  value: number;
}

export interface DisputesDashboard {
  sourceStatus: 'connected' | 'not-connected';
  items: Dispute[];
  metrics: {
    openCases: number;
    escalatedCases: number;
    escrowHeld: number;
    averageResolutionHours: number | null;
    disputeFreeJobRate: number | null;
    demoCases: number;
  };
  charts: {
    rootCauses: DisputeChartPoint[];
    origins: DisputeChartPoint[];
    outcomes: DisputeChartPoint[];
    slaAging: DisputeChartPoint[];
    weekly: Array<{ label: string; raised: number; closed: number }>;
    partnerFrequency: DisputeChartPoint[];
  };
}
