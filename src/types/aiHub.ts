export type HubStage = 'approved' | 'pipeline' | 'pilot_active' | 'paused';

export type HubTradeType = 'Barber' | 'Salon' | 'Makeup Studio' | 'Spa';

export type HubOpportunity = 'pov_recording' | 'ai_training' | 'both';

export type ConsentLanguage = 'en' | 'hi';

export type ConsentRole = 'staff' | 'customer';

export type ConsentPurpose = 'pov_data' | 'tryon_demo' | 'workshop';

export type ConsentAction = 'grant' | 'revoke';

export type BatchStatus = 'pending_qa' | 'approved' | 'paid' | 'rejected';

export type PilotProjectType = 'POV Data Collection' | 'AI Upskilling' | 'B2B Salon Rollout';

export type PilotInquiryStatus = 'new' | 'reviewing' | 'scheduled' | 'closed';

export interface BeautyHub {
  id: string;
  hubCode: string;
  shopName: string;
  ownerName: string;
  phone: string;
  locality: string;
  city: string;
  tradeType: HubTradeType;
  chairCount: number;
  smartphoneWifiAvailable: boolean;
  cameraReady: boolean;
  preferredOpportunity: HubOpportunity;
  stage: HubStage;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/** Public-safe hub listing returned to QR consent page without PII. */
export interface PublicBeautyHubOption {
  id: string;
  hubCode: string;
  shopName: string;
  locality: string;
  tradeType: HubTradeType;
  stage: HubStage;
}

export interface ConsentLog {
  id: string;
  receiptCode: string;
  hubId: string;
  hubCode: string;
  hubName: string;
  action: ConsentAction;
  originalReceiptCode?: string;
  language: ConsentLanguage;
  role: ConsentRole;
  purpose: ConsentPurpose;
  noticeVersion: string;
  explicitConsent: boolean;
  participantLabel?: string;
  recordedAt: string;
}

export interface CaptureBatch {
  id: string;
  batchCode: string;
  hubId: string;
  hubCode: string;
  hubName: string;
  clientOrganization: string;
  tradeType: HubTradeType;
  recordedHours: number;
  approvedHours: number;
  faceBlurVerified: boolean;
  workerRateInr: number;
  clientRateInr: number;
  workerPayoutInr: number;
  grossMarginInr: number;
  status: BatchStatus;
  qaNotes?: string;
  capturedOn: string;
  createdAt: string;
  updatedAt: string;
}

export interface PilotInquiry {
  id: string;
  referenceCode: string;
  organizationName: string;
  contactEmail: string;
  contactPhone?: string;
  projectType: PilotProjectType;
  requiredScope: string;
  targetTrade: HubTradeType;
  notes?: string;
  status: PilotInquiryStatus;
  createdAt: string;
}

export interface AiHubSummaryKpis {
  approvedHubsCount: number;
  pipelineHubsCount: number;
  pilotActiveHubsCount: number;
  pausedHubsCount: number;
  totalRecordedHours: number;
  approvedBillableHours: number;
  totalWorkerPayoutInr: number;
  netVendorMarginInr: number;
  totalConsentGrants: number;
  totalConsentRevocations: number;
  openPilotInquiries: number;
}

export const BHOPAL_LOCALITIES = [
  'Shahjahanabad',
  'MP Nagar',
  'New Market',
  'Arera Colony',
  'Bhanpur',
  'Kolar Road',
  'Habibganj',
  'TT Nagar',
  'Kohefiza',
  'Peer Gate',
  'Indrapuri',
  'Lalghati',
  'Bairagarh',
  'Govindpura',
  'Awadhpuri',
  'Hoshangabad Road',
] as const;

export const TRADE_TYPES: HubTradeType[] = ['Barber', 'Salon', 'Makeup Studio', 'Spa'];

export const HUB_STAGES: HubStage[] = ['approved', 'pipeline', 'pilot_active', 'paused'];

export const PROJECT_TYPES: PilotProjectType[] = [
  'POV Data Collection',
  'AI Upskilling',
  'B2B Salon Rollout',
];

export const CONSENT_NOTICE_VERSION = 'v1.0-DPDP';

export function formatHubStageLabel(stage: HubStage): string {
  switch (stage) {
    case 'approved':
      return 'Approved';
    case 'pipeline':
      return 'Pipeline';
    case 'pilot_active':
      return 'Pilot Active';
    case 'paused':
      return 'Paused';
  }
}

export function formatOpportunityLabel(opp: HubOpportunity): string {
  switch (opp) {
    case 'pov_recording':
      return 'AI POV Recording';
    case 'ai_training':
      return 'AI Salon Training';
    case 'both':
      return 'Both Tracks';
  }
}

export function formatPurposeLabel(purpose: ConsentPurpose): string {
  switch (purpose) {
    case 'pov_data':
      return 'POV Data Collection';
    case 'tryon_demo':
      return 'Virtual Try-On Demo';
    case 'workshop':
      return 'Training Workshop';
  }
}

export function maskIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  const tail = digits.slice(-3);
  return `+91 ••••• ••${tail}`;
}
