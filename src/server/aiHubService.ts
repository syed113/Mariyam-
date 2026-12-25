import crypto from 'crypto';
import {
  BeautyHub,
  PublicBeautyHubOption,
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
  BHOPAL_LOCALITIES,
  TRADE_TYPES,
  HUB_STAGES,
  PROJECT_TYPES,
  CONSENT_NOTICE_VERSION,
} from '../types/aiHub';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

// =====================================================================
// Seed Data: 20 Approved Hubs + 100 Pipeline Hubs across Bhopal
// All phone numbers use synthetic demo range (+91 90000 XXXXX).
// =====================================================================
const APPROVED_SHOP_NAMES = [
  'Royal Blade Grooming Lounge',
  'Nawab Heritage Barber Studio',
  'Bhopal Crown Men Salon',
  'Arera Precision Cuts',
  'New Market Classic Barbers',
  'Kolar Edge Grooming House',
  'Peer Gate Style & Shave',
  'Lake City Hair & Beard Co',
  'Shahjahanabad Fade Works',
  'MP Nagar Urban Barber',
  'Habibganj Executive Salon',
  'TT Nagar Mirror & Comb',
  'Kohefiza Atelier Cuts',
  'Indrapuri Studio Grooming',
  'Lalghati Modern Barbering',
  'Aaina Bridal & Hair Studio',
  'Zoya Makeup Lounge',
  'Rivaaz Salon & Spa',
  'Saffron Touch Beauty Hub',
  'Velvet Line Makeup Studio',
];

const PIPELINE_PREFIXES = [
  'Classic',
  'Royal',
  'Fine',
  'Sharp',
  'Elite',
  'Modern',
  'Urban',
  'Signature',
  'Prime',
  'Crown',
];

const PIPELINE_SUFFIXES: Record<HubTradeType, string[]> = {
  Barber: ['Barber Shop', 'Grooming Zone', 'Hair & Beard', 'Cuts & Shave'],
  Salon: ['Family Salon', 'Hair Studio', 'Salon & Care', 'Style Lounge'],
  'Makeup Studio': ['Makeup Studio', 'Bridal Atelier', 'Beauty Bar', 'Glam Studio'],
  Spa: ['Wellness Spa', 'Skin & Spa', 'Calm Retreat', 'Care Studio'],
};

const OWNER_FIRST_NAMES = [
  'Faisal', 'Imran', 'Arif', 'Sameer', 'Danish', 'Nadeem', 'Rohan', 'Amit',
  'Vikram', 'Deepak', 'Ankit', 'Suresh', 'Farhan', 'Zeeshan', 'Bilal', 'Neha',
  'Pooja', 'Shruti', 'Sana', 'Kavita', 'Ayesha', 'Meenakshi', 'Priya', 'Aditi',
];

const OWNER_LAST_NAMES = [
  'Khan', 'Ansari', 'Qureshi', 'Shaikh', 'Verma', 'Sharma', 'Patel', 'Tiwari',
  'Gupta', 'Dubey', 'Malviya', 'Jain', 'Rathore', 'Siddiqui',
];

function pad(n: number, size: number): string {
  return String(n).padStart(size, '0');
}

function buildSeedHubs(): BeautyHub[] {
  const hubs: BeautyHub[] = [];
  const baseMs = new Date('2026-09-10T09:00:00Z').getTime();

  // 20 Approved Hubs Ready for Pilot
  for (let i = 0; i < 20; i++) {
    const tradeType: HubTradeType = i < 12 ? 'Barber' : i < 16 ? 'Salon' : i < 18 ? 'Makeup Studio' : 'Spa';
    const locality = BHOPAL_LOCALITIES[i % BHOPAL_LOCALITIES.length];
    const owner = `${OWNER_FIRST_NAMES[i % OWNER_FIRST_NAMES.length]} ${OWNER_LAST_NAMES[i % OWNER_LAST_NAMES.length]}`;
    const createdAt = new Date(baseMs + i * 86400000 * 0.5).toISOString();
    hubs.push({
      id: `hub-app-${pad(i + 1, 3)}`,
      hubCode: `BPL-${pad(i + 1, 3)}`,
      shopName: APPROVED_SHOP_NAMES[i],
      ownerName: owner,
      phone: `+91 90000 1${pad(i + 1, 4)}`,
      locality,
      city: 'Bhopal',
      tradeType,
      chairCount: 3 + (i % 6),
      smartphoneWifiAvailable: true,
      cameraReady: i < 17,
      preferredOpportunity: i % 3 === 0 ? 'both' : i % 3 === 1 ? 'pov_recording' : 'ai_training',
      stage: 'approved',
      notes: 'Field check complete. Good daylight and steady power backup.',
      createdAt,
      updatedAt: createdAt,
    });
  }

  // 100 Pipeline Hubs in Active Outreach
  for (let i = 0; i < 100; i++) {
    const num = i + 21;
    const tradeType: HubTradeType =
      i % 10 < 5 ? 'Barber' : i % 10 < 8 ? 'Salon' : i % 10 === 8 ? 'Makeup Studio' : 'Spa';
    const locality = BHOPAL_LOCALITIES[(i * 3 + 2) % BHOPAL_LOCALITIES.length];
    const prefix = PIPELINE_PREFIXES[i % PIPELINE_PREFIXES.length];
    const suffixList = PIPELINE_SUFFIXES[tradeType];
    const suffix = suffixList[Math.floor(i / 10) % suffixList.length];
    const owner = `${OWNER_FIRST_NAMES[(i * 5 + 3) % OWNER_FIRST_NAMES.length]} ${OWNER_LAST_NAMES[(i * 3 + 1) % OWNER_LAST_NAMES.length]}`;
    const createdAt = new Date(baseMs + (20 + i) * 3600000 * 6).toISOString();

    hubs.push({
      id: `hub-pip-${pad(num, 3)}`,
      hubCode: `BPL-${pad(num, 3)}`,
      shopName: `${prefix} ${locality.split(' ')[0]} ${suffix} ${pad((i % 9) + 1, 2)}`,
      ownerName: owner,
      phone: `+91 90000 2${pad(i + 1, 4)}`,
      locality,
      city: 'Bhopal',
      tradeType,
      chairCount: 2 + (i % 5),
      smartphoneWifiAvailable: i % 7 !== 0,
      cameraReady: false,
      preferredOpportunity: i % 2 === 0 ? 'both' : i % 4 === 1 ? 'pov_recording' : 'ai_training',
      stage: 'pipeline',
      notes: 'Seeded outreach record awaiting site check.',
      createdAt,
      updatedAt: createdAt,
    });
  }

  return hubs;
}

const beautyHubs: BeautyHub[] = buildSeedHubs();

function computeBatchFinancials(approvedHours: number, workerRateInr: number, clientRateInr: number) {
  const safeApproved = Math.max(0, round2(approvedHours));
  const safeWorker = Math.max(0, round2(workerRateInr));
  const safeClient = Math.max(0, round2(clientRateInr));
  return {
    workerPayoutInr: round2(safeApproved * safeWorker),
    grossMarginInr: round2(safeApproved * (safeClient - safeWorker)),
  };
}

function buildSeedBatches(): CaptureBatch[] {
  const seeds: Array<{
    code: string;
    hubIdx: number;
    client: string;
    recorded: number;
    approved: number;
    blur: boolean;
    workerRate: number;
    clientRate: number;
    status: BatchStatus;
    notes: string;
    capturedOn: string;
  }> = [
    {
      code: 'BATCH-2026-001',
      hubIdx: 0,
      client: 'Sample Robotics Pilot A',
      recorded: 18.5,
      approved: 16.0,
      blur: true,
      workerRate: 250,
      clientRate: 400,
      status: 'paid',
      notes: 'Clear head-mount framing. Bystander faces verified blurred.',
      capturedOn: '2026-10-02',
    },
    {
      code: 'BATCH-2026-002',
      hubIdx: 3,
      client: 'Sample Robotics Pilot A',
      recorded: 14.0,
      approved: 12.5,
      blur: true,
      workerRate: 250,
      clientRate: 400,
      status: 'approved',
      notes: 'Fade and scissor-over-comb sequences accepted.',
      capturedOn: '2026-10-05',
    },
    {
      code: 'BATCH-2026-003',
      hubIdx: 8,
      client: 'Sample Vision Lab B',
      recorded: 10.5,
      approved: 0,
      blur: false,
      workerRate: 250,
      clientRate: 400,
      status: 'pending_qa',
      notes: 'Waiting for automated face-blurring verification pass.',
      capturedOn: '2026-10-08',
    },
    {
      code: 'BATCH-2026-004',
      hubIdx: 16,
      client: 'Sample Beauty Tech Pilot',
      recorded: 6.0,
      approved: 4.5,
      blur: true,
      workerRate: 250,
      clientRate: 400,
      status: 'approved',
      notes: 'Bridal brush control and shade blending footage cleared.',
      capturedOn: '2026-10-10',
    },
  ];

  return seeds.map((s, idx) => {
    const hub = beautyHubs[s.hubIdx];
    const fin = computeBatchFinancials(s.approved, s.workerRate, s.clientRate);
    return {
      id: `batch-seed-${idx + 1}`,
      batchCode: s.code,
      hubId: hub.id,
      hubCode: hub.hubCode,
      hubName: hub.shopName,
      clientOrganization: s.client,
      tradeType: hub.tradeType,
      recordedHours: s.recorded,
      approvedHours: s.approved,
      faceBlurVerified: s.blur,
      workerRateInr: s.workerRate,
      clientRateInr: s.clientRate,
      workerPayoutInr: fin.workerPayoutInr,
      grossMarginInr: fin.grossMarginInr,
      status: s.status,
      qaNotes: s.notes,
      capturedOn: s.capturedOn,
      createdAt: `${s.capturedOn}T11:30:00Z`,
      updatedAt: `${s.capturedOn}T16:00:00Z`,
    };
  });
}

const captureBatches: CaptureBatch[] = buildSeedBatches();

// Immutable append-only consent receipts
const consentLogs: ConsentLog[] = [
  {
    id: 'cns-seed-1',
    receiptCode: 'DPDP-2026-1001',
    hubId: beautyHubs[0].id,
    hubCode: beautyHubs[0].hubCode,
    hubName: beautyHubs[0].shopName,
    action: 'grant',
    language: 'hi',
    role: 'staff',
    purpose: 'pov_data',
    noticeVersion: CONSENT_NOTICE_VERSION,
    explicitConsent: true,
    participantLabel: 'Chair 1 Lead Stylist',
    recordedAt: '2026-10-02T06:15:00Z',
  },
  {
    id: 'cns-seed-2',
    receiptCode: 'DPDP-2026-1002',
    hubId: beautyHubs[3].id,
    hubCode: beautyHubs[3].hubCode,
    hubName: beautyHubs[3].shopName,
    action: 'grant',
    language: 'en',
    role: 'customer',
    purpose: 'tryon_demo',
    noticeVersion: CONSENT_NOTICE_VERSION,
    explicitConsent: true,
    participantLabel: 'Walk-in Demo Guest',
    recordedAt: '2026-10-05T09:42:00Z',
  },
  {
    id: 'cns-seed-3',
    receiptCode: 'DPDP-2026-1003',
    hubId: beautyHubs[8].id,
    hubCode: beautyHubs[8].hubCode,
    hubName: beautyHubs[8].shopName,
    action: 'grant',
    language: 'hi',
    role: 'staff',
    purpose: 'pov_data',
    noticeVersion: CONSENT_NOTICE_VERSION,
    explicitConsent: true,
    participantLabel: 'Chair 2 Barber',
    recordedAt: '2026-10-08T07:05:00Z',
  },
];

const pilotInquiries: PilotInquiry[] = [
  {
    id: 'inq-seed-1',
    referenceCode: 'PILOT-2026-01',
    organizationName: 'Example Robotics Data Team',
    contactEmail: 'ops-demo@example.org',
    contactPhone: '+91 90000 30001',
    projectType: 'POV Data Collection',
    requiredScope: '100 recorded hours across 10 barber chairs',
    targetTrade: 'Barber',
    notes: 'Interested in scissor-over-comb, fade clipping, and beard trim workflows with face blurring.',
    status: 'reviewing',
    createdAt: '2026-10-09T10:15:00Z',
  },
  {
    id: 'inq-seed-2',
    referenceCode: 'PILOT-2026-02',
    organizationName: 'Example Salon Tech Partner',
    contactEmail: 'pilots@example.org',
    contactPhone: '+91 90000 30002',
    projectType: 'AI Upskilling',
    requiredScope: '20 shops for WhatsApp booking and shade try-on workshop',
    targetTrade: 'Salon',
    notes: 'Requesting bilingual Hindi/English facilitator guide and sample intake plan.',
    status: 'new',
    createdAt: '2026-10-11T14:20:00Z',
  },
];

// =====================================================================
// PUBLIC API OPERATIONS (Zero PII leaked)
// =====================================================================

export function getPublicHubOptions(): PublicBeautyHubOption[] {
  return beautyHubs
    .filter((h) => h.stage === 'approved' || h.stage === 'pilot_active')
    .map((h) => ({
      id: h.id,
      hubCode: h.hubCode,
      shopName: h.shopName,
      locality: h.locality,
      tradeType: h.tradeType,
      stage: h.stage,
    }));
}

export function getPublicNetworkStats() {
  const approvedCount = beautyHubs.filter((h) => h.stage === 'approved' || h.stage === 'pilot_active').length;
  const pipelineCount = beautyHubs.filter((h) => h.stage === 'pipeline').length;
  return {
    approvedHubs: approvedCount,
    pipelineHubs: pipelineCount,
    city: 'Bhopal, Madhya Pradesh',
    noticeVersion: CONSENT_NOTICE_VERSION,
  };
}

export function submitPilotInquiry(raw: Record<string, unknown>): { ok: true; data: { referenceCode: string; createdAt: string } } | { ok: false; error: string } {
  const organizationName = cleanText(raw.organizationName, 160);
  const contactEmail = cleanText(raw.contactEmail, 160);
  const contactPhone = cleanText(raw.contactPhone, 24);
  const projectType = cleanText(raw.projectType, 48) as PilotProjectType;
  const requiredScope = cleanText(raw.requiredScope, 120);
  const targetTrade = cleanText(raw.targetTrade, 32) as HubTradeType;
  const notes = cleanText(raw.notes, 1000);

  if (organizationName.length < 2) return { ok: false, error: 'Organization name is required.' };
  if (!isValidEmail(contactEmail)) return { ok: false, error: 'Enter a valid contact email address.' };
  if (contactPhone && !isValidPhone(contactPhone)) return { ok: false, error: 'Enter a valid phone number.' };
  if (!PROJECT_TYPES.includes(projectType)) return { ok: false, error: 'Select a valid project type.' };
  if (requiredScope.length < 2) return { ok: false, error: 'Provide required hours or shop count.' };
  if (!TRADE_TYPES.includes(targetTrade)) return { ok: false, error: 'Select a valid target trade.' };

  const code = `PILOT-2026-${pad(pilotInquiries.length + 1, 2)}`;
  const entry: PilotInquiry = {
    id: `inq-${crypto.randomUUID()}`,
    referenceCode: code,
    organizationName,
    contactEmail,
    contactPhone: contactPhone || undefined,
    projectType,
    requiredScope,
    targetTrade,
    notes: notes || undefined,
    status: 'new',
    createdAt: new Date().toISOString(),
  };

  pilotInquiries.unshift(entry);
  return { ok: true, data: { referenceCode: entry.referenceCode, createdAt: entry.createdAt } };
}

export function registerPipelineHub(raw: Record<string, unknown>): { ok: true; data: { hubCode: string; shopName: string; stage: HubStage } } | { ok: false; error: string } {
  const shopName = cleanText(raw.shopName, 160);
  const ownerName = cleanText(raw.ownerName, 120);
  const phone = cleanText(raw.phone, 20);
  const locality = cleanText(raw.locality, 100);
  const tradeType = cleanText(raw.tradeType, 32) as HubTradeType;
  const chairCount = Number(raw.chairCount);
  const smartphoneWifiAvailable = Boolean(raw.smartphoneWifiAvailable);
  const preferredOpportunity = cleanText(raw.preferredOpportunity, 48) as HubOpportunity;

  if (shopName.length < 2) return { ok: false, error: 'Shop name is required.' };
  if (ownerName.length < 2) return { ok: false, error: 'Owner or lead name is required.' };
  if (!isValidPhone(phone)) return { ok: false, error: 'Enter a valid 10-digit phone number.' };
  if (locality.length < 2) return { ok: false, error: 'Select or enter a Bhopal locality.' };
  if (!TRADE_TYPES.includes(tradeType)) return { ok: false, error: 'Select a valid trade type.' };
  if (!Number.isInteger(chairCount) || chairCount < 1 || chairCount > 200) {
    return { ok: false, error: 'Chair count must be a whole number between 1 and 200.' };
  }
  if (!['pov_recording', 'ai_training', 'both'].includes(preferredOpportunity)) {
    return { ok: false, error: 'Select a valid opportunity preference.' };
  }

  const nextNum = beautyHubs.length + 1;
  const hubCode = `BPL-${pad(nextNum, 3)}`;
  const now = new Date().toISOString();

  const newHub: BeautyHub = {
    id: `hub-${crypto.randomUUID()}`,
    hubCode,
    shopName,
    ownerName,
    phone,
    locality,
    city: 'Bhopal',
    tradeType,
    chairCount,
    smartphoneWifiAvailable,
    cameraReady: false,
    preferredOpportunity,
    stage: 'pipeline',
    notes: 'Self-registered via /ai-hub/join.',
    createdAt: now,
    updatedAt: now,
  };

  beautyHubs.unshift(newHub);
  return { ok: true, data: { hubCode: newHub.hubCode, shopName: newHub.shopName, stage: newHub.stage } };
}

export function appendConsentReceipt(raw: Record<string, unknown>): { ok: true; data: { receiptCode: string; action: 'grant' | 'revoke'; recordedAt: string; hubCode: string; hubName: string; noticeVersion: string } } | { ok: false; error: string } {
  const hubCode = cleanText(raw.hubCode, 32).toUpperCase();
  const action = cleanText(raw.action, 16) === 'revoke' ? 'revoke' : 'grant';
  const language = cleanText(raw.language, 4) as ConsentLanguage;
  const role = cleanText(raw.role, 24) as ConsentRole;
  const purpose = cleanText(raw.purpose, 24) as ConsentPurpose;
  const noticeVersion = cleanText(raw.noticeVersion, 32) || CONSENT_NOTICE_VERSION;
  const explicitConsent = raw.explicitConsent === true;
  const originalReceiptCode = cleanText(raw.originalReceiptCode, 40);
  const participantLabel = cleanText(raw.participantLabel, 120);

  if (!['en', 'hi'].includes(language)) return { ok: false, error: 'Language must be en or hi.' };
  if (!['staff', 'customer'].includes(role)) return { ok: false, error: 'Select a valid participant role.' };
  if (!['pov_data', 'tryon_demo', 'workshop'].includes(purpose)) return { ok: false, error: 'Select a valid purpose.' };

  const matchedHub = beautyHubs.find((h) => h.hubCode.toUpperCase() === hubCode);
  if (!matchedHub) {
    return { ok: false, error: 'Selected Hub ID was not found. Please scan a valid shop QR code.' };
  }

  if (action === 'grant' && !explicitConsent) {
    return { ok: false, error: 'Explicit consent checkbox must be checked before recording.' };
  }

  if (action === 'revoke' && originalReceiptCode) {
    const exists = consentLogs.some((c) => c.receiptCode === originalReceiptCode && c.action === 'grant');
    if (!exists) {
      return { ok: false, error: 'Original receipt code not found.' };
    }
  }

  const receiptCode = `DPDP-2026-${pad(1001 + consentLogs.length, 4)}`;
  const recordedAt = new Date().toISOString();

  const receipt: ConsentLog = {
    id: `cns-${crypto.randomUUID()}`,
    receiptCode,
    hubId: matchedHub.id,
    hubCode: matchedHub.hubCode,
    hubName: matchedHub.shopName,
    action,
    originalReceiptCode: action === 'revoke' && originalReceiptCode ? originalReceiptCode : undefined,
    language,
    role,
    purpose,
    noticeVersion,
    explicitConsent: action === 'grant',
    participantLabel: participantLabel || undefined,
    recordedAt,
  };

  // Append-only: never overwrite or mutate prior entries
  consentLogs.unshift(receipt);
  return {
    ok: true,
    data: {
      receiptCode: receipt.receiptCode,
      action: receipt.action,
      recordedAt: receipt.recordedAt,
      hubCode: receipt.hubCode,
      hubName: receipt.hubName,
      noticeVersion: receipt.noticeVersion,
    },
  };
}

// =====================================================================
// ADMIN OPERATIONS (Protected by requireHubAdmin middleware)
// =====================================================================

export function getAdminOverview(): AiHubSummaryKpis {
  const approvedHubsCount = beautyHubs.filter((h) => h.stage === 'approved').length;
  const pipelineHubsCount = beautyHubs.filter((h) => h.stage === 'pipeline').length;
  const pilotActiveHubsCount = beautyHubs.filter((h) => h.stage === 'pilot_active').length;
  const pausedHubsCount = beautyHubs.filter((h) => h.stage === 'paused').length;

  let totalRecordedHours = 0;
  let approvedBillableHours = 0;
  let totalWorkerPayoutInr = 0;
  let netVendorMarginInr = 0;

  for (const b of captureBatches) {
    totalRecordedHours += b.recordedHours;
    if (b.status === 'approved' || b.status === 'paid') {
      approvedBillableHours += b.approvedHours;
      totalWorkerPayoutInr += b.workerPayoutInr;
      netVendorMarginInr += b.grossMarginInr;
    }
  }

  return {
    approvedHubsCount,
    pipelineHubsCount,
    pilotActiveHubsCount,
    pausedHubsCount,
    totalRecordedHours: round2(totalRecordedHours),
    approvedBillableHours: round2(approvedBillableHours),
    totalWorkerPayoutInr: round2(totalWorkerPayoutInr),
    netVendorMarginInr: round2(netVendorMarginInr),
    totalConsentGrants: consentLogs.filter((c) => c.action === 'grant').length,
    totalConsentRevocations: consentLogs.filter((c) => c.action === 'revoke').length,
    openPilotInquiries: pilotInquiries.filter((i) => i.status !== 'closed').length,
  };
}

export function getAdminHubs(filters?: {
  stage?: string;
  locality?: string;
  tradeType?: string;
  search?: string;
  cameraReady?: string;
}): BeautyHub[] {
  return beautyHubs.filter((h) => {
    if (filters?.stage && filters.stage !== 'all' && h.stage !== filters.stage) return false;
    if (filters?.locality && filters.locality !== 'all' && h.locality !== filters.locality) return false;
    if (filters?.tradeType && filters.tradeType !== 'all' && h.tradeType !== filters.tradeType) return false;
    if (filters?.cameraReady === 'yes' && !h.cameraReady) return false;
    if (filters?.cameraReady === 'no' && h.cameraReady) return false;
    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      if (
        !h.shopName.toLowerCase().includes(q) &&
        !h.ownerName.toLowerCase().includes(q) &&
        !h.hubCode.toLowerCase().includes(q) &&
        !h.locality.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });
}

export function updateAdminHub(
  id: string,
  raw: Record<string, unknown>
): { ok: true; data: BeautyHub } | { ok: false; status: number; error: string } {
  const idx = beautyHubs.findIndex((h) => h.id === id);
  if (idx === -1) return { ok: false, status: 404, error: 'Hub not found.' };

  const current = beautyHubs[idx];
  const nextStage = raw.stage !== undefined ? (cleanText(raw.stage, 24) as HubStage) : current.stage;
  if (!HUB_STAGES.includes(nextStage)) {
    return { ok: false, status: 400, error: 'Invalid stage value.' };
  }

  const nextCameraReady = raw.cameraReady !== undefined ? Boolean(raw.cameraReady) : current.cameraReady;
  const nextNotes = raw.notes !== undefined ? cleanText(raw.notes, 600) : current.notes;

  const updated: BeautyHub = {
    ...current,
    stage: nextStage,
    cameraReady: nextCameraReady,
    notes: nextNotes,
    updatedAt: new Date().toISOString(),
  };

  beautyHubs[idx] = updated;
  return { ok: true, data: updated };
}

export function getAdminBatches(): CaptureBatch[] {
  return captureBatches;
}

export function createAdminBatch(raw: Record<string, unknown>): { ok: true; data: CaptureBatch } | { ok: false; status: number; error: string } {
  const hubId = cleanText(raw.hubId, 80);
  const hub = beautyHubs.find((h) => h.id === hubId || h.hubCode === hubId);
  if (!hub) return { ok: false, status: 404, error: 'Selected hub was not found.' };

  const clientOrganization = cleanText(raw.clientOrganization, 160);
  if (clientOrganization.length < 2) {
    return { ok: false, status: 400, error: 'Client organization name is required.' };
  }

  const recordedHours = Number(raw.recordedHours);
  const approvedHours = raw.approvedHours === undefined || raw.approvedHours === '' ? 0 : Number(raw.approvedHours);
  const workerRateInr = raw.workerRateInr === undefined || raw.workerRateInr === '' ? 250 : Number(raw.workerRateInr);
  const clientRateInr = raw.clientRateInr === undefined || raw.clientRateInr === '' ? 400 : Number(raw.clientRateInr);
  const faceBlurVerified = raw.faceBlurVerified === true;
  const status = (cleanText(raw.status, 24) || 'pending_qa') as BatchStatus;
  const qaNotes = cleanText(raw.qaNotes, 600);
  const capturedOn = cleanText(raw.capturedOn, 20) || new Date().toISOString().slice(0, 10);

  if (!Number.isFinite(recordedHours) || recordedHours < 0) {
    return { ok: false, status: 400, error: 'Recorded hours must be a non-negative number.' };
  }
  if (!Number.isFinite(approvedHours) || approvedHours < 0 || approvedHours > recordedHours) {
    return { ok: false, status: 400, error: 'Approved hours must be between 0 and recorded hours.' };
  }
  if (!Number.isFinite(workerRateInr) || workerRateInr < 0 || !Number.isFinite(clientRateInr) || clientRateInr < 0) {
    return { ok: false, status: 400, error: 'Rates must be non-negative numbers.' };
  }
  if (!['pending_qa', 'approved', 'paid', 'rejected'].includes(status)) {
    return { ok: false, status: 400, error: 'Invalid batch status.' };
  }
  if ((status === 'approved' || status === 'paid') && !faceBlurVerified) {
    return {
      ok: false,
      status: 422,
      error: 'Face-blurring verification is required before approving or marking a batch paid.',
    };
  }

  const fin = computeBatchFinancials(approvedHours, workerRateInr, clientRateInr);
  const now = new Date().toISOString();
  const batch: CaptureBatch = {
    id: `batch-${crypto.randomUUID()}`,
    batchCode: `BATCH-2026-${pad(captureBatches.length + 1, 3)}`,
    hubId: hub.id,
    hubCode: hub.hubCode,
    hubName: hub.shopName,
    clientOrganization,
    tradeType: hub.tradeType,
    recordedHours: round2(recordedHours),
    approvedHours: round2(approvedHours),
    faceBlurVerified,
    workerRateInr: round2(workerRateInr),
    clientRateInr: round2(clientRateInr),
    workerPayoutInr: fin.workerPayoutInr,
    grossMarginInr: fin.grossMarginInr,
    status,
    qaNotes: qaNotes || undefined,
    capturedOn,
    createdAt: now,
    updatedAt: now,
  };

  captureBatches.unshift(batch);
  return { ok: true, data: batch };
}

export function updateAdminBatch(
  id: string,
  raw: Record<string, unknown>
): { ok: true; data: CaptureBatch } | { ok: false; status: number; error: string } {
  const idx = captureBatches.findIndex((b) => b.id === id);
  if (idx === -1) return { ok: false, status: 404, error: 'Batch not found.' };

  const current = captureBatches[idx];
  const recordedHours = raw.recordedHours !== undefined ? Number(raw.recordedHours) : current.recordedHours;
  const approvedHours = raw.approvedHours !== undefined ? Number(raw.approvedHours) : current.approvedHours;
  const workerRateInr = raw.workerRateInr !== undefined ? Number(raw.workerRateInr) : current.workerRateInr;
  const clientRateInr = raw.clientRateInr !== undefined ? Number(raw.clientRateInr) : current.clientRateInr;
  const faceBlurVerified = raw.faceBlurVerified !== undefined ? raw.faceBlurVerified === true : current.faceBlurVerified;
  const status = raw.status !== undefined ? (cleanText(raw.status, 24) as BatchStatus) : current.status;
  const qaNotes = raw.qaNotes !== undefined ? cleanText(raw.qaNotes, 600) : current.qaNotes;

  if (!Number.isFinite(recordedHours) || recordedHours < 0) {
    return { ok: false, status: 400, error: 'Recorded hours must be a non-negative number.' };
  }
  if (!Number.isFinite(approvedHours) || approvedHours < 0 || approvedHours > recordedHours) {
    return { ok: false, status: 400, error: 'Approved hours cannot exceed recorded hours.' };
  }
  if (!Number.isFinite(workerRateInr) || workerRateInr < 0 || !Number.isFinite(clientRateInr) || clientRateInr < 0) {
    return { ok: false, status: 400, error: 'Rates must be non-negative numbers.' };
  }
  if (!['pending_qa', 'approved', 'paid', 'rejected'].includes(status)) {
    return { ok: false, status: 400, error: 'Invalid batch status.' };
  }
  if ((status === 'approved' || status === 'paid') && !faceBlurVerified) {
    return {
      ok: false,
      status: 422,
      error: 'Cannot set status to approved or paid until face blur verification is confirmed.',
    };
  }

  const fin = computeBatchFinancials(approvedHours, workerRateInr, clientRateInr);
  const updated: CaptureBatch = {
    ...current,
    recordedHours: round2(recordedHours),
    approvedHours: round2(approvedHours),
    faceBlurVerified,
    workerRateInr: round2(workerRateInr),
    clientRateInr: round2(clientRateInr),
    workerPayoutInr: fin.workerPayoutInr,
    grossMarginInr: fin.grossMarginInr,
    status,
    qaNotes,
    updatedAt: new Date().toISOString(),
  };

  captureBatches[idx] = updated;
  return { ok: true, data: updated };
}

export function getAdminConsentLogs(): ConsentLog[] {
  return consentLogs;
}

export function getAdminPilotInquiries(): PilotInquiry[] {
  return pilotInquiries;
}

export function updateAdminInquiryStatus(
  id: string,
  statusRaw: unknown
): { ok: true; data: PilotInquiry } | { ok: false; status: number; error: string } {
  const idx = pilotInquiries.findIndex((i) => i.id === id);
  if (idx === -1) return { ok: false, status: 404, error: 'Inquiry not found.' };
  const status = cleanText(statusRaw, 24) as PilotInquiryStatus;
  if (!['new', 'reviewing', 'scheduled', 'closed'].includes(status)) {
    return { ok: false, status: 400, error: 'Invalid inquiry status.' };
  }
  pilotInquiries[idx] = { ...pilotInquiries[idx], status };
  return { ok: true, data: pilotInquiries[idx] };
}
