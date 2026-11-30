export type PartnerSkillTier = 'L1_DELIVERY' | 'L2_PANEL_WIREMAN' | 'L3_VFD_PLC';
export type PartnerVerificationDecision =
  | 'approved'
  | 'needs_information'
  | 'rejected'
  | 'reverification_required';

export interface VerificationDocument {
  id: string;
  type: string;
  category: string;
  status: 'verified' | 'pending' | 'rejected' | 'expired' | string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  rejectionReason: string | null;
  documentNumberMasked: string | null;
  documentNumberUnmasked: string | null;
  ocrStatus: string | null;
  expiryDate: string | null;
  createdAt: string | null;
  canPreview: boolean;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  name: string;
  contactName: string;
  type: string;
  status: string;
  appliedAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  city: string;
  serviceAreas: string;
  qualification: string;
  experience: string;
  skillTier: PartnerSkillTier | null;
  trustScore: number | null;
  faceMatchPct: number | null;
  pennyDropVerified: boolean;
  reverificationRequired: boolean;
  rejectionReason: string | null;
  rejectionReasonCode: string | null;
  documents: VerificationDocument[];
}

export interface VerificationMetricSet {
  pendingKyc: number;
  urgentOver24Hours: number;
  verifiedActiveFleet: number;
  averageApprovalSlaHours: number | null;
  expiringDocuments: number;
  complianceRate: number | null;
}

export interface VerificationChartDatum {
  label: string;
  value: number;
}

export interface VerificationDashboard {
  items: VerificationRequest[];
  expertiseReviews: ExpertiseReview[];
  sourceStatus: 'connected' | 'not-connected';
  metrics: VerificationMetricSet;
  charts: {
    funnel: VerificationChartDatum[];
    documentHealth: Array<{
      label: string;
      verified: number;
      pending: number;
      rejected: number;
      expired: number;
    }>;
    skillTiers: VerificationChartDatum[];
    cityCoverage: VerificationChartDatum[];
    weekly: Array<{ label: string; approved: number; reuploads: number }>;
    rejectionReasons: VerificationChartDatum[];
  };
}

export interface ExpertiseReview {
  id: string;
  name: string;
  partnerRole: string;
  qualification: string;
  experience: string;
  submittedAt: string | null;
  expertise: string[];
}

export type ExpertiseReviewDecision = 'approved' | 'rejected';

export interface VerificationReviewInput {
  decision: PartnerVerificationDecision;
  reason?: string;
  reasonCode?: string;
  skillTier?: PartnerSkillTier | null;
  city?: string;
  trustScore?: number | null;
  faceMatchPct?: number | null;
  pennyDropVerified?: boolean;
  documentIds?: string[];
}
