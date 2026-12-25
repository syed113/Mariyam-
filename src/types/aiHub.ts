export type HubStage = 'approved' | 'pipeline' | 'pilot_active' | 'paused';

export type HubTradeCategory =
  | 'Barbershop'
  | 'Unisex Salon'
  | 'Bridal & Makeup Studio'
  | 'Spa & Wellness'
  | 'Other Skilled Trade';

export type WifiAvailability = 'Yes - Good Wi-Fi' | 'Mobile Data Only' | 'No';

export type HubOpportunity = 'pov_recording' | 'ai_training' | 'both';

export type ConsentLanguage = 'en' | 'hi';

export type ConsentRole = 'staff' | 'customer' | 'bystander';

export type ConsentPurpose = 'pov_data' | 'tryon_demo' | 'workshop';

export type ConsentAction = 'grant' | 'revoke';

export type BatchStatus = 'pending_qa' | 'approved' | 'paid' | 'rejected';

export type VendorInquiryType =
  | 'Physical AI POV Data Collection'
  | 'AI Salon Upskilling & Workshops'
  | 'Beauty-Tech / Software Rollout'
  | 'Wholesale & Brand Partnership';

export type VendorTargetTrade = 'Barber' | 'Salon' | 'Makeup Studio' | 'All Hubs';

export type VendorInquiryStatus =
  | 'new'
  | 'contacted'
  | 'pilot_scoped'
  | 'contract_signed'
  | 'closed';

export interface BeautyHub {
  id: string;
  hubCode: string;
  shopName: string;
  ownerName: string;
  phone: string;
  locality: string;
  city: string;
  tradeType: HubTradeCategory;
  chairCount: number;
  dailyAvgFootfall: number;
  wifiStatus: WifiAvailability;
  staffInterestedCount: number;
  cameraReady: boolean;
  preferredOpportunity: HubOpportunity;
  stage: HubStage;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/** Anonymized public directory preview (no shop names, owner names, or phones). */
export interface PublicHubPreview {
  id: string;
  hubCode: string;
  locality: string;
  tradeType: HubTradeCategory;
  chairCount: number;
  cameraReady: boolean;
  stage: HubStage;
}

export interface VendorInquiry {
  id: string;
  referenceCode: string;
  companyName: string;
  contactPerson: string;
  workEmail: string;
  phoneWhatsapp?: string;
  inquiryType: VendorInquiryType;
  targetTrade: VendorTargetTrade;
  targetVolume: string;
  expectedTimeline?: string;
  projectNotes?: string;
  status: VendorInquiryStatus;
  assignedHubIds: string[];
  quotedRateInr?: number;
  dealValueInr?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CaptureBatch {
  id: string;
  batchCode: string;
  hubId: string;
  hubCode: string;
  hubName: string;
  vendorName: string;
  taskType: string;
  recordedHours: number;
  approvedHours: number;
  faceBlurVerified: boolean;
  workerRateInr: number;
  vendorRateInr: number;
  workerPayoutInr: number;
  netMarginInr: number;
  status: BatchStatus;
  qaNotes?: string;
  capturedOn: string;
  createdAt: string;
  updatedAt: string;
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
  fullName?: string;
  hasSessionRef: boolean;
  recordedAt: string;
  /** Derived audit status: active vs revoked (computed on server without mutating prior rows). */
  effectiveStatus: 'active' | 'revoked' | 'revocation_entry';
}

export interface AiHubSummaryKpis {
  approvedHubsCount: number;
  pipelineHubsCount: number;
  pilotActiveHubsCount: number;
  pausedHubsCount: number;
  activeVendorInquiriesCount: number;
  totalRecordedHours: number;
  approvedBillableHours: number;
  totalWorkerPayoutInr: number;
  netVendorMarginInr: number;
  totalConsentGrants: number;
  totalConsentRevocations: number;
}

export interface BulkHubImportReport {
  importedCount: number;
  skippedCount: number;
  errors: Array<{ row: number; reason: string }>;
  hubs: BeautyHub[];
}

export const BHOPAL_LOCALITIES = [
  'Shahjahanabad',
  'MP Nagar',
  'New Market',
  'Arera Colony',
  'Bhanpur',
  'Kolar Road',
  'Indrapuri',
  'Other',
] as const;

export const TRADE_CATEGORIES: HubTradeCategory[] = [
  'Barbershop',
  'Unisex Salon',
  'Bridal & Makeup Studio',
  'Spa & Wellness',
  'Other Skilled Trade',
];

export const WIFI_OPTIONS: WifiAvailability[] = [
  'Yes - Good Wi-Fi',
  'Mobile Data Only',
  'No',
];

export const HUB_STAGES: HubStage[] = ['approved', 'pipeline', 'pilot_active', 'paused'];

export const VENDOR_INQUIRY_TYPES: VendorInquiryType[] = [
  'Physical AI POV Data Collection',
  'AI Salon Upskilling & Workshops',
  'Beauty-Tech / Software Rollout',
  'Wholesale & Brand Partnership',
];

export const VENDOR_TARGET_TRADES: VendorTargetTrade[] = [
  'Barber',
  'Salon',
  'Makeup Studio',
  'All Hubs',
];

export const VENDOR_INQUIRY_STATUSES: VendorInquiryStatus[] = [
  'new',
  'contacted',
  'pilot_scoped',
  'contract_signed',
  'closed',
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

export function formatVendorStatusLabel(status: VendorInquiryStatus): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'contacted':
      return 'Contacted';
    case 'pilot_scoped':
      return 'Pilot Scoped';
    case 'contract_signed':
      return 'Contract Signed';
    case 'closed':
      return 'Closed';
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

export function formatRoleLabel(role: ConsentRole): string {
  switch (role) {
    case 'staff':
      return 'Barber / Staff';
    case 'customer':
      return 'Salon Customer';
    case 'bystander':
      return 'Bystander';
  }
}

export function formatOpportunityLabel(opp: HubOpportunity): string {
  switch (opp) {
    case 'pov_recording':
      return 'Paid AI POV Video Recording';
    case 'ai_training':
      return 'AI Salon Tools & Training';
    case 'both':
      return 'Both';
  }
}

export function maskIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `+91 ••••• ••${digits.slice(-3)}`;
}
