import {
  PublicBeautyHubOption,
  BeautyHub,
  ConsentLog,
  CaptureBatch,
  PilotInquiry,
  AiHubSummaryKpis,
  HubStage,
  HubTradeType,
  HubOpportunity,
  ConsentLanguage,
  ConsentRole,
  ConsentPurpose,
  BatchStatus,
  PilotProjectType,
  PilotInquiryStatus,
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

export async function fetchPublicHubOptions(): Promise<PublicBeautyHubOption[]> {
  const res = await fetch('/api/ai-hub/hubs-public');
  return parseResponse(res);
}

export async function postPilotIntake(body: {
  organizationName: string;
  contactEmail: string;
  contactPhone?: string;
  projectType: PilotProjectType;
  requiredScope: string;
  targetTrade: HubTradeType;
  notes?: string;
}): Promise<{ referenceCode: string; createdAt: string }> {
  const res = await fetch('/api/ai-hub/intake', {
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
  tradeType: HubTradeType;
  chairCount: number;
  smartphoneWifiAvailable: boolean;
  preferredOpportunity: HubOpportunity;
}): Promise<{ hubCode: string; shopName: string; stage: HubStage }> {
  const res = await fetch('/api/ai-hub/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function postConsentReceipt(body: {
  hubCode: string;
  action: 'grant' | 'revoke';
  language: ConsentLanguage;
  role: ConsentRole;
  purpose: ConsentPurpose;
  noticeVersion: string;
  explicitConsent: boolean;
  originalReceiptCode?: string;
  participantLabel?: string;
}): Promise<{
  receiptCode: string;
  action: 'grant' | 'revoke';
  recordedAt: string;
  hubCode: string;
  hubName: string;
  noticeVersion: string;
}> {
  const res = await fetch('/api/ai-hub/consent', {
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

export async function fetchAdminHubs(
  token: string,
  params?: { stage?: string; locality?: string; tradeType?: string; cameraReady?: string; search?: string }
): Promise<BeautyHub[]> {
  const qs = new URLSearchParams();
  if (params?.stage) qs.set('stage', params.stage);
  if (params?.locality) qs.set('locality', params.locality);
  if (params?.tradeType) qs.set('tradeType', params.tradeType);
  if (params?.cameraReady) qs.set('cameraReady', params.cameraReady);
  if (params?.search) qs.set('search', params.search);
  const res = await fetch(`/api/admin/ai-hub/hubs?${qs.toString()}`, {
    headers: authHeaders(token),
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
    clientOrganization: string;
    recordedHours: number;
    approvedHours: number;
    faceBlurVerified: boolean;
    workerRateInr: number;
    clientRateInr: number;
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
    clientRateInr: number;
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

export async function fetchAdminConsents(token: string): Promise<ConsentLog[]> {
  const res = await fetch('/api/admin/ai-hub/consents', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

export async function fetchAdminInquiries(token: string): Promise<PilotInquiry[]> {
  const res = await fetch('/api/admin/ai-hub/inquiries', {
    headers: authHeaders(token),
  });
  return parseResponse(res);
}

export async function patchAdminInquiryStatus(
  token: string,
  id: string,
  status: PilotInquiryStatus
): Promise<PilotInquiry> {
  const res = await fetch(`/api/admin/ai-hub/inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ status }),
  });
  return parseResponse(res);
}
