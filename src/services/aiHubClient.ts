import {
  PublicHubPreview,
  BeautyHub,
  VendorInquiry,
  CaptureBatch,
  ConsentLog,
  AiHubSummaryKpis,
  BulkHubImportReport,
  HubStage,
  HubTradeCategory,
  WifiAvailability,
  HubOpportunity,
  ConsentLanguage,
  ConsentRole,
  ConsentPurpose,
  BatchStatus,
  VendorInquiryType,
  VendorTargetTrade,
  VendorInquiryStatus,
} from '../types/aiHub';

async function parseResponse<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof payload?.error === 'string' ? payload.error : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return payload as T;
}

export async function fetchPublicNetworkStats(): Promise<{
  approvedHubs: number;
  pipelineHubs: number;
  city: string;
  noticeVersion: string;
}> {
  const res = await fetch('/api/ai-hub/stats');
  return parseResponse(res);
}

export async function fetchPublicHubPreviews(): Promise<PublicHubPreview[]> {
  const res = await fetch('/api/ai-hub/hubs-public');
  return parseResponse(res);
}

export async function postVendorInquiry(body: {
  companyName: string;
  contactPerson: string;
  workEmail: string;
  phoneWhatsapp?: string;
  inquiryType: VendorInquiryType;
  targetTrade: VendorTargetTrade;
  targetVolume: string;
  expectedTimeline?: string;
  projectNotes?: string;
}): Promise<{ referenceCode: string; createdAt: string }> {
  const res = await fetch('/api/ai-hub/vendor-inquiry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function postJoinNetwork(body: {
  shopName: string;
  ownerName: string;
  phone: string;
  locality: string;
  tradeType: HubTradeCategory;
  chairCount: number;
  dailyAvgFootfall: number;
  wifiStatus: WifiAvailability;
  staffInterestedCount: number;
  preferredOpportunity: HubOpportunity;
}): Promise<{ hubCode: string; locality: string; stage: HubStage }> {
  const res = await fetch('/api/ai-hub/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function postConsentGrant(body: {
  hubCode: string;
  language: ConsentLanguage;
  role: ConsentRole;
  purpose: ConsentPurpose;
  noticeVersion: string;
  explicitConsent: boolean;
  fullName?: string;
  sessionRef?: string;
}): Promise<{
  receiptCode: string;
  action: 'grant';
  recordedAt: string;
  hubCode: string;
  locality: string;
  noticeVersion: string;
}> {
  const res = await fetch('/api/ai-hub/consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function postConsentRevoke(body: {
  originalReceiptCode?: string;
  sessionRef?: string;
  hubCode?: string;
  language: ConsentLanguage;
}): Promise<{
  receiptCode: string;
  originalReceiptCode?: string;
  action: 'revoke';
  recordedAt: string;
  hubCode: string;
  noticeVersion: string;
}> {
  const res = await fetch('/api/ai-hub/consent/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

// ==========================================
// Admin API helpers (Bearer token kept in React memory only)
// ==========================================

function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchHubAuthStatus(): Promise<{
  envConfigured: boolean;
  needsSetup: boolean;
  configured: boolean;
}> {
  const res = await fetch('/api/admin/ai-hub/auth-status');
  return parseResponse(res);
}

export async function setupHubAdminKey(passcode: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/ai-hub/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseResponse(res);
}

export async function loginHubAdmin(passcode: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/ai-hub/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseResponse(res);
}

export async function fetchAdminOverview(token: string): Promise<AiHubSummaryKpis> {
  const res = await fetch('/api/admin/ai-hub/overview', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

export async function fetchAdminHubs(token: string): Promise<BeautyHub[]> {
  const res = await fetch('/api/admin/ai-hub/hubs', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

export async function createAdminHub(
  token: string,
  body: {
    shopName: string;
    ownerName: string;
    phone: string;
    locality: string;
    tradeType: HubTradeCategory;
    chairCount: number;
    dailyAvgFootfall: number;
    wifiStatus: WifiAvailability;
    staffInterestedCount: number;
    cameraReady: boolean;
    preferredOpportunity: HubOpportunity;
    stage: HubStage;
    notes?: string;
  }
): Promise<BeautyHub> {
  const res = await fetch('/api/admin/ai-hub/hubs', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function bulkImportHubs(
  token: string,
  rows: Array<Record<string, unknown>>
): Promise<BulkHubImportReport> {
  const res = await fetch('/api/admin/ai-hub/hubs/bulk-import', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ rows }),
  });
  return parseResponse(res);
}

export async function patchAdminHub(
  token: string,
  id: string,
  updates: { stage?: HubStage; cameraReady?: boolean; notes?: string }
): Promise<BeautyHub> {
  const res = await fetch(`/api/admin/ai-hub/hubs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(updates),
  });
  return parseResponse(res);
}

export async function fetchAdminBatches(token: string): Promise<CaptureBatch[]> {
  const res = await fetch('/api/admin/ai-hub/batches', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

export async function createAdminBatch(
  token: string,
  body: {
    hubId: string;
    vendorName: string;
    taskType: string;
    recordedHours: number;
    approvedHours: number;
    faceBlurVerified: boolean;
    workerRateInr: number;
    vendorRateInr: number;
    status: BatchStatus;
    qaNotes?: string;
    capturedOn: string;
  }
): Promise<CaptureBatch> {
  const res = await fetch('/api/admin/ai-hub/batches', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function patchAdminBatch(
  token: string,
  id: string,
  updates: Partial<{
    recordedHours: number;
    approvedHours: number;
    faceBlurVerified: boolean;
    workerRateInr: number;
    vendorRateInr: number;
    status: BatchStatus;
    qaNotes: string;
  }>
): Promise<CaptureBatch> {
  const res = await fetch(`/api/admin/ai-hub/batches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(updates),
  });
  return parseResponse(res);
}

export async function fetchAdminInquiries(token: string): Promise<VendorInquiry[]> {
  const res = await fetch('/api/admin/ai-hub/inquiries', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

export async function patchAdminInquiry(
  token: string,
  id: string,
  updates: Partial<{
    status: VendorInquiryStatus;
    assignedHubIds: string[];
    quotedRateInr: number | null;
    dealValueInr: number | null;
  }>
): Promise<VendorInquiry> {
  const res = await fetch(`/api/admin/ai-hub/inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(updates),
  });
  return parseResponse(res);
}

export async function fetchAdminConsents(token: string): Promise<ConsentLog[]> {
  const res = await fetch('/api/admin/ai-hub/consents', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}
