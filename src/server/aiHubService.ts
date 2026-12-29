import crypto from 'crypto';
import {
  BeautyHub,
  PublicHubPreview,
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
  BHOPAL_LOCALITIES,
  TRADE_CATEGORIES,
  WIFI_OPTIONS,
  HUB_STAGES,
  VENDOR_INQUIRY_TYPES,
  VENDOR_TARGET_TRADES,
  VENDOR_INQUIRY_STATUSES,
  CONSENT_NOTICE_VERSION,
} from '../types/aiHub.js';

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

function hashSessionRef(rawRef: string): string {
  return crypto.createHash('sha256').update(rawRef.trim().toLowerCase(), 'utf8').digest('hex');
}

function pad(n: number, size: number): string {
  return String(n).padStart(size, '0');
}

function normalizeHubCode(input: string): string {
  const cleaned = input.trim().toUpperCase();
  const match = /^BPL-(\d+)$/.exec(cleaned);
  if (match) {
    const num = parseInt(match[1], 10);
    if (Number.isFinite(num) && num > 0) {
      return `BPL-${pad(num, 3)}`;
    }
  }
  return cleaned;
}

// =====================================================================
// Seed Data: 20 Approved Hubs + 100 Pipeline Hubs across Bhopal
// All phone numbers use synthetic demo range (+91 90000 XXXXX).
// =====================================================================
const SEED_LOCALITIES = [
  'Shahjahanabad',
  'MP Nagar',
  'New Market',
  'Arera Colony',
  'Bhanpur',
  'Kolar Road',
  'Indrapuri',
];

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
  'Classic', 'Royal', 'Fine', 'Sharp', 'Elite',
  'Modern', 'Urban', 'Signature', 'Prime', 'Crown',
];

const PIPELINE_SUFFIXES: Record<HubTradeCategory, string[]> = {
  Barbershop: ['Barber Shop', 'Grooming Zone', 'Hair & Beard', 'Cuts & Shave'],
  'Unisex Salon': ['Family Salon', 'Hair Studio', 'Salon & Care', 'Style Lounge'],
  'Bridal & Makeup Studio': ['Makeup Studio', 'Bridal Atelier', 'Beauty Bar', 'Glam Studio'],
  'Spa & Wellness': ['Wellness Spa', 'Skin & Spa', 'Calm Retreat', 'Care Studio'],
  'Other Skilled Trade': ['Grooming Hub', 'Care Studio', 'Craft Room', 'Style Desk'],
};

const OWNER_FIRST = [
  'Faisal', 'Imran', 'Arif', 'Sameer', 'Danish', 'Nadeem', 'Rohan', 'Amit',
  'Vikram', 'Deepak', 'Ankit', 'Suresh', 'Farhan', 'Zeeshan', 'Bilal', 'Neha',
  'Pooja', 'Shruti', 'Sana', 'Kavita', 'Ayesha', 'Meenakshi', 'Priya', 'Aditi',
];

const OWNER_LAST = [
  'Khan', 'Ansari', 'Qureshi', 'Shaikh', 'Verma', 'Sharma', 'Patel', 'Tiwari',
  'Gupta', 'Dubey', 'Malviya', 'Jain', 'Rathore', 'Siddiqui',
];

function buildSeedHubs(): BeautyHub[] {
  const hubs: BeautyHub[] = [];
  const baseMs = new Date('2026-09-10T09:00:00Z').getTime();

  for (let i = 0; i < 20; i++) {
    const tradeType: HubTradeCategory =
      i < 11 ? 'Barbershop' : i < 15 ? 'Unisex Salon' : i < 18 ? 'Bridal & Makeup Studio' : 'Spa & Wellness';
    const locality = SEED_LOCALITIES[i % SEED_LOCALITIES.length];
    const owner = `${OWNER_FIRST[i % OWNER_FIRST.length]} ${OWNER_LAST[i % OWNER_LAST.length]}`;
    const createdAt = new Date(baseMs + i * 43200000).toISOString();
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
      dailyAvgFootfall: 25 + (i % 5) * 10,
      wifiStatus: i % 5 === 4 ? 'Mobile Data Only' : 'Yes - Good Wi-Fi',
      staffInterestedCount: 2 + (i % 4),
      cameraReady: i < 17,
      preferredOpportunity: i % 3 === 0 ? 'both' : i % 3 === 1 ? 'pov_recording' : 'ai_training',
      stage: 'approved',
      notes: 'Field check complete. Steady daylight and power backup verified.',
      createdAt,
      updatedAt: createdAt,
    });
  }

  for (let i = 0; i < 100; i++) {
    const num = i + 21;
    const tradeType: HubTradeCategory =
      i % 10 < 5 ? 'Barbershop' : i % 10 < 8 ? 'Unisex Salon' : i % 10 === 8 ? 'Bridal & Makeup Studio' : 'Spa & Wellness';
    const locality = SEED_LOCALITIES[(i * 3 + 1) % SEED_LOCALITIES.length];
    const prefix = PIPELINE_PREFIXES[i % PIPELINE_PREFIXES.length];
    const suffixList = PIPELINE_SUFFIXES[tradeType];
    const suffix = suffixList[Math.floor(i / 10) % suffixList.length];
    const owner = `${OWNER_FIRST[(i * 5 + 3) % OWNER_FIRST.length]} ${OWNER_LAST[(i * 3 + 1) % OWNER_LAST.length]}`;
    const createdAt = new Date(baseMs + (20 + i) * 21600000).toISOString();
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
      dailyAvgFootfall: 15 + (i % 4) * 8,
      wifiStatus: i % 7 === 0 ? 'No' : i % 3 === 0 ? 'Mobile Data Only' : 'Yes - Good Wi-Fi',
      staffInterestedCount: 1 + (i % 4),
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

function computeBatchFinancials(approvedHours: number, workerRateInr: number, vendorRateInr: number) {
  const safeApproved = Math.max(0, round2(approvedHours));
  const safeWorker = Math.max(0, round2(workerRateInr));
  const safeVendor = Math.max(0, round2(vendorRateInr));
  return {
    workerPayoutInr: round2(safeApproved * safeWorker),
    netMarginInr: round2(safeApproved * (safeVendor - safeWorker)),
  };
}

function buildSeedBatches(): CaptureBatch[] {
  const seeds: Array<{
    code: string;
    hubIdx: number;
    vendor: string;
    task: string;
    recorded: number;
    approved: number;
    blur: boolean;
    workerRate: number;
    vendorRate: number;
    status: BatchStatus;
    notes: string;
    capturedOn: string;
  }> = [
    {
      code: 'BATCH-2026-001',
      hubIdx: 0,
      vendor: 'Example Robotics Data A',
      task: 'Clipper Fade & Taper POV',
      recorded: 18.5,
      approved: 16.0,
      blur: true,
      workerRate: 250,
      vendorRate: 400,
      status: 'paid',
      notes: 'Clean 4K 60fps framing. Bystander faces verified blurred.',
      capturedOn: '2026-10-02',
    },
    {
      code: 'BATCH-2026-002',
      hubIdx: 3,
      vendor: 'Example Robotics Data A',
      task: 'Scissor-over-Comb & Beard Styling',
      recorded: 14.0,
      approved: 12.5,
      blur: true,
      workerRate: 250,
      vendorRate: 400,
      status: 'approved',
      notes: 'Tool handover and comb angle sequences passed QA.',
      capturedOn: '2026-10-05',
    },
    {
      code: 'BATCH-2026-003',
      hubIdx: 8,
      vendor: 'Example Vision Lab B',
      task: 'Straight-Razor Shave Prep POV',
      recorded: 10.5,
      approved: 0,
      blur: false,
      workerRate: 250,
      vendorRate: 400,
      status: 'pending_qa',
      notes: 'Pending bystander face-blurring verification.',
      capturedOn: '2026-10-08',
    },
    {
      code: 'BATCH-2026-004',
      hubIdx: 16,
      vendor: 'Example Beauty Tech Partner',
      task: 'Bridal Brush Control & Shade Match',
      recorded: 6.0,
      approved: 4.5,
      blur: true,
      workerRate: 250,
      vendorRate: 400,
      status: 'approved',
      notes: 'Good daylight lighting. Cleared for delivery.',
      capturedOn: '2026-10-10',
    },
  ];

  return seeds.map((s, idx) => {
    const hub = beautyHubs[s.hubIdx];
    const fin = computeBatchFinancials(s.approved, s.workerRate, s.vendorRate);
    return {
      id: `batch-seed-${idx + 1}`,
      batchCode: s.code,
      hubId: hub.id,
      hubCode: hub.hubCode,
      hubName: hub.shopName,
      vendorName: s.vendor,
      taskType: s.task,
      recordedHours: s.recorded,
      approvedHours: s.approved,
      faceBlurVerified: s.blur,
      workerRateInr: s.workerRate,
      vendorRateInr: s.vendorRate,
      workerPayoutInr: fin.workerPayoutInr,
      netMarginInr: fin.netMarginInr,
      status: s.status,
      qaNotes: s.notes,
      capturedOn: s.capturedOn,
      createdAt: `${s.capturedOn}T11:30:00Z`,
      updatedAt: `${s.capturedOn}T16:00:00Z`,
    };
  });
}

const captureBatches: CaptureBatch[] = buildSeedBatches();

interface InternalConsentRecord {
  id: string;
  receiptCode: string;
  hubId: string;
  hubCode: string;
  hubName: string;
  action: 'grant' | 'revoke';
  originalReceiptCode?: string;
  language: ConsentLanguage;
  role: ConsentRole;
  purpose: ConsentPurpose;
  noticeVersion: string;
  explicitConsent: boolean;
  fullName?: string;
  sessionRefHash?: string;
  recordedAt: string;
}

const consentRecords: InternalConsentRecord[] = [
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
    fullName: 'Chair 1 Lead Barber',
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
    role: 'bystander',
    purpose: 'pov_data',
    noticeVersion: CONSENT_NOTICE_VERSION,
    explicitConsent: true,
    recordedAt: '2026-10-08T07:05:00Z',
  },
];

const vendorInquiries: VendorInquiry[] = [
  {
    id: 'vinq-seed-1',
    referenceCode: 'VND-2026-001',
    companyName: 'Example Robotics Data A',
    contactPerson: 'Arjun Mehta',
    workEmail: 'data-ops@example.org',
    phoneWhatsapp: '+91 90000 30001',
    inquiryType: 'Physical AI POV Data Collection',
    targetTrade: 'Barber',
    targetVolume: '120 recorded hours across 10 barber chairs',
    expectedTimeline: '30 days',
    projectNotes: '4K 60fps head-mounted POV footage of fades, scissor work, and straight-razor prep with verified face blurring.',
    status: 'pilot_scoped',
    assignedHubIds: [beautyHubs[0].id, beautyHubs[3].id],
    quotedRateInr: 400,
    dealValueInr: 48000,
    createdAt: '2026-10-01T10:15:00Z',
    updatedAt: '2026-10-04T15:00:00Z',
  },
  {
    id: 'vinq-seed-2',
    referenceCode: 'VND-2026-002',
    companyName: 'Example Salon Software Co',
    contactPerson: 'Ritika Sen',
    workEmail: 'partners@example.org',
    phoneWhatsapp: '+91 90000 30002',
    inquiryType: 'Beauty-Tech / Software Rollout',
    targetTrade: 'Salon',
    targetVolume: '20 salons for WhatsApp booking and virtual try-on pilot',
    expectedTimeline: '6 weeks',
    projectNotes: 'Looking for bilingual Hindi and English onboarding sessions plus weekly feedback logs.',
    status: 'contacted',
    assignedHubIds: [beautyHubs[11].id],
    quotedRateInr: 3500,
    dealValueInr: 70000,
    createdAt: '2026-10-09T11:20:00Z',
    updatedAt: '2026-10-10T09:00:00Z',
  },
];

// =====================================================================
// PUBLIC API OPERATIONS (Strict zero-PII, anonymized outputs)
// =====================================================================

export function getPublicNetworkStats() {
  const approvedHubs = beautyHubs.filter((h) => h.stage === 'approved' || h.stage === 'pilot_active').length;
  const pipelineHubs = beautyHubs.filter((h) => h.stage === 'pipeline').length;
  return {
    approvedHubs,
    pipelineHubs,
    city: 'Bhopal, Madhya Pradesh',
    noticeVersion: CONSENT_NOTICE_VERSION,
  };
}

/**
 * Returns strictly anonymized hub cards (hub code, locality, trade, chair count,
 * camera-ready state). Shop names, owner names, phones, and internal rates are omitted.
 */
export function getPublicHubPreviews(): PublicHubPreview[] {
  return beautyHubs
    .filter((h) => h.stage === 'approved' || h.stage === 'pilot_active')
    .map((h) => ({
      id: h.id,
      hubCode: h.hubCode,
      locality: h.locality,
      tradeType: h.tradeType,
      chairCount: h.chairCount,
      cameraReady: h.cameraReady,
      stage: h.stage,
    }));
}

export function submitVendorInquiry(
  raw: Record<string, unknown>
): { ok: true; data: { referenceCode: string; createdAt: string } } | { ok: false; error: string } {
  const companyName = cleanText(raw.companyName || raw.organizationName, 160);
  const contactPerson = cleanText(raw.contactPerson, 120) || 'Project Lead';
  const workEmail = cleanText(raw.workEmail || raw.contactEmail, 160);
  const phoneWhatsapp = cleanText(raw.phoneWhatsapp || raw.contactPhone, 24);
  const rawType = cleanText(raw.inquiryType || raw.projectType, 64);
  const inquiryType = (VENDOR_INQUIRY_TYPES.includes(rawType as VendorInquiryType)
    ? rawType
    : rawType === 'POV Data Collection'
    ? 'Physical AI POV Data Collection'
    : rawType === 'AI Upskilling'
    ? 'AI Salon Upskilling & Workshops'
    : rawType === 'B2B Salon Rollout'
    ? 'Beauty-Tech / Software Rollout'
    : '') as VendorInquiryType;
  const rawTrade = cleanText(raw.targetTrade, 32);
  const targetTrade = (VENDOR_TARGET_TRADES.includes(rawTrade as VendorTargetTrade)
    ? rawTrade
    : rawTrade === 'Spa'
    ? 'All Hubs'
    : '') as VendorTargetTrade;
  const targetVolume = cleanText(raw.targetVolume || raw.requiredScope, 120);
  const expectedTimeline = cleanText(raw.expectedTimeline, 80);
  const projectNotes = cleanText(raw.projectNotes || raw.notes, 1200);

  if (companyName.length < 2) return { ok: false, error: 'Company or vendor name is required.' };
  if (contactPerson.length < 2) return { ok: false, error: 'Contact person name is required.' };
  if (!isValidEmail(workEmail)) return { ok: false, error: 'Enter a valid work email address.' };
  if (phoneWhatsapp && !isValidPhone(phoneWhatsapp)) return { ok: false, error: 'Enter a valid phone or WhatsApp number.' };
  if (!inquiryType) return { ok: false, error: 'Select a valid inquiry type.' };
  if (!targetTrade) return { ok: false, error: 'Select a valid target trade.' };
  if (targetVolume.length < 2) return { ok: false, error: 'Specify target hours or shop count.' };

  const now = new Date().toISOString();
  const entry: VendorInquiry = {
    id: `vinq-${crypto.randomUUID()}`,
    referenceCode: `VND-2026-${pad(vendorInquiries.length + 1, 3)}`,
    companyName,
    contactPerson,
    workEmail,
    phoneWhatsapp: phoneWhatsapp || undefined,
    inquiryType,
    targetTrade,
    targetVolume,
    expectedTimeline: expectedTimeline || undefined,
    projectNotes: projectNotes || undefined,
    status: 'new',
    assignedHubIds: [],
    createdAt: now,
    updatedAt: now,
  };

  vendorInquiries.unshift(entry);
  return { ok: true, data: { referenceCode: entry.referenceCode, createdAt: entry.createdAt } };
}

export function registerPipelineHub(
  raw: Record<string, unknown>
): { ok: true; data: { hubCode: string; locality: string; stage: HubStage } } | { ok: false; error: string } {
  const shopName = cleanText(raw.shopName, 160);
  const ownerName = cleanText(raw.ownerName, 120);
  const phone = cleanText(raw.phone, 24);
  const locality = cleanText(raw.locality, 100);
  const tradeType = cleanText(raw.tradeType, 48) as HubTradeCategory;
  const chairCount = Number(raw.chairCount);
  const dailyAvgFootfall = raw.dailyAvgFootfall === undefined || raw.dailyAvgFootfall === '' ? 15 : Number(raw.dailyAvgFootfall);
  const wifiStatus = (cleanText(raw.wifiStatus, 32) || 'Yes - Good Wi-Fi') as WifiAvailability;
  const staffInterestedCount = raw.staffInterestedCount === undefined || raw.staffInterestedCount === '' ? 1 : Number(raw.staffInterestedCount);
  const preferredOpportunity = cleanText(raw.preferredOpportunity, 32) as HubOpportunity;

  if (shopName.length < 2) return { ok: false, error: 'Shop or business name is required.' };
  if (ownerName.length < 2) return { ok: false, error: 'Owner or lead barber name is required.' };
  if (!isValidPhone(phone)) return { ok: false, error: 'Enter a valid 10-digit mobile or WhatsApp number.' };
  if (locality.length < 2) return { ok: false, error: 'Select a Bhopal locality.' };
  if (!TRADE_CATEGORIES.includes(tradeType)) return { ok: false, error: 'Select a valid trade category.' };
  if (!Number.isInteger(chairCount) || chairCount < 1 || chairCount > 200) {
    return { ok: false, error: 'Chairs must be a whole number between 1 and 200.' };
  }
  if (!Number.isFinite(dailyAvgFootfall) || dailyAvgFootfall < 0 || dailyAvgFootfall > 2000) {
    return { ok: false, error: 'Daily average footfall must be between 0 and 2000.' };
  }
  if (!WIFI_OPTIONS.includes(wifiStatus)) {
    return { ok: false, error: 'Select a valid smartphone and Wi-Fi status.' };
  }
  if (!Number.isInteger(staffInterestedCount) || staffInterestedCount < 1 || staffInterestedCount > 200) {
    return { ok: false, error: 'Interested staff count must be a whole number between 1 and 200.' };
  }
  if (!['pov_recording', 'ai_training', 'both'].includes(preferredOpportunity)) {
    return { ok: false, error: 'Select a valid interest track.' };
  }

  const now = new Date().toISOString();
  const hubCode = `BPL-${pad(beautyHubs.length + 1, 3)}`;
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
    dailyAvgFootfall: Math.round(dailyAvgFootfall),
    wifiStatus,
    staffInterestedCount,
    cameraReady: false,
    preferredOpportunity,
    stage: 'pipeline',
    notes: 'Self-registered via /ai-hub/join.',
    createdAt: now,
    updatedAt: now,
  };

  beautyHubs.unshift(newHub);
  return { ok: true, data: { hubCode: newHub.hubCode, locality: newHub.locality, stage: newHub.stage } };
}

export function appendConsentGrant(
  raw: Record<string, unknown>
):
  | {
      ok: true;
      data: {
        receiptCode: string;
        action: 'grant';
        recordedAt: string;
        hubCode: string;
        locality: string;
        noticeVersion: string;
      };
    }
  | { ok: false; error: string } {
  const hubCode = normalizeHubCode(cleanText(raw.hubCode, 32));
  const language = cleanText(raw.language, 4) as ConsentLanguage;
  const role = cleanText(raw.role, 24) as ConsentRole;
  const purpose = cleanText(raw.purpose, 24) as ConsentPurpose;
  const noticeVersion = CONSENT_NOTICE_VERSION;
  const explicitConsent = raw.explicitConsent === true;
  const fullName = cleanText(raw.fullName, 120);
  const sessionRefRaw = cleanText(raw.sessionRef, 120);

  if (!['en', 'hi'].includes(language)) return { ok: false, error: 'Language must be en or hi.' };
  if (!['staff', 'customer', 'bystander'].includes(role)) return { ok: false, error: 'Select a valid participant role.' };
  if (!['pov_data', 'tryon_demo', 'workshop'].includes(purpose)) return { ok: false, error: 'Select a valid purpose.' };
  if (!explicitConsent) return { ok: false, error: 'You must check the explicit consent box before submitting.' };

  const matchedHub = beautyHubs.find((h) => h.hubCode.toUpperCase() === hubCode);
  if (!matchedHub) return { ok: false, error: 'Hub Code not found. Please verify the shop QR code.' };

  const receiptCode = `DPDP-${new Date().getFullYear()}-${pad(1001 + consentRecords.length, 4)}`;
  const recordedAt = new Date().toISOString();

  const record: InternalConsentRecord = {
    id: `cns-${crypto.randomUUID()}`,
    receiptCode,
    hubId: matchedHub.id,
    hubCode: matchedHub.hubCode,
    hubName: matchedHub.shopName,
    action: 'grant',
    language,
    role,
    purpose,
    noticeVersion,
    explicitConsent: true,
    fullName: fullName || undefined,
    sessionRefHash: sessionRefRaw ? hashSessionRef(sessionRefRaw) : undefined,
    recordedAt,
  };

  consentRecords.unshift(record);
  return {
    ok: true,
    data: {
      receiptCode: record.receiptCode,
      action: 'grant',
      recordedAt: record.recordedAt,
      hubCode: record.hubCode,
      locality: matchedHub.locality,
      noticeVersion: record.noticeVersion,
    },
  };
}

export function appendConsentRevocation(
  raw: Record<string, unknown>
):
  | {
      ok: true;
      data: {
        receiptCode: string;
        originalReceiptCode?: string;
        action: 'revoke';
        recordedAt: string;
        hubCode: string;
        noticeVersion: string;
      };
    }
  | { ok: false; error: string } {
  const originalReceiptCode = cleanText(raw.originalReceiptCode, 40).toUpperCase();
  const sessionRefRaw = cleanText(raw.sessionRef, 120);
  const hubCodeInput = normalizeHubCode(cleanText(raw.hubCode, 32));
  const language = (cleanText(raw.language, 4) === 'hi' ? 'hi' : 'en') as ConsentLanguage;

  if (!originalReceiptCode && !sessionRefRaw) {
    return {
      ok: false,
      error: 'Enter either a previous Receipt ID or your phone/session reference to revoke consent.',
    };
  }

  let matchedGrant: InternalConsentRecord | undefined;
  if (originalReceiptCode) {
    matchedGrant = consentRecords.find((c) => c.action === 'grant' && c.receiptCode === originalReceiptCode);
    if (!matchedGrant) {
      return { ok: false, error: 'Receipt ID was not found in our consent log.' };
    }
  } else if (sessionRefRaw) {
    const targetHash = hashSessionRef(sessionRefRaw);
    matchedGrant = consentRecords.find((c) => c.action === 'grant' && c.sessionRefHash === targetHash);
  }

  const matchedHub =
    (matchedGrant && beautyHubs.find((h) => h.id === matchedGrant?.hubId)) ||
    (hubCodeInput ? beautyHubs.find((h) => h.hubCode === hubCodeInput) : undefined);

  if (!matchedHub) {
    return { ok: false, error: 'No matching consent grant or Hub Code found for this revocation request.' };
  }

  const receiptCode = `DPDP-${new Date().getFullYear()}-${pad(1001 + consentRecords.length, 4)}`;
  const recordedAt = new Date().toISOString();

  const revokeEntry: InternalConsentRecord = {
    id: `cns-${crypto.randomUUID()}`,
    receiptCode,
    hubId: matchedHub.id,
    hubCode: matchedHub.hubCode,
    hubName: matchedHub.shopName,
    action: 'revoke',
    originalReceiptCode: matchedGrant?.receiptCode || originalReceiptCode || undefined,
    language,
    role: matchedGrant?.role || 'customer',
    purpose: matchedGrant?.purpose || 'pov_data',
    noticeVersion: CONSENT_NOTICE_VERSION,
    explicitConsent: false,
    sessionRefHash: sessionRefRaw ? hashSessionRef(sessionRefRaw) : undefined,
    recordedAt,
  };

  consentRecords.unshift(revokeEntry);
  return {
    ok: true,
    data: {
      receiptCode: revokeEntry.receiptCode,
      originalReceiptCode: revokeEntry.originalReceiptCode,
      action: 'revoke',
      recordedAt: revokeEntry.recordedAt,
      hubCode: revokeEntry.hubCode,
      noticeVersion: revokeEntry.noticeVersion,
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
  const activeVendorInquiriesCount = vendorInquiries.filter((i) => i.status !== 'closed').length;

  let totalRecordedHours = 0;
  let approvedBillableHours = 0;
  let totalWorkerPayoutInr = 0;
  let netVendorMarginInr = 0;

  for (const b of captureBatches) {
    totalRecordedHours += b.recordedHours;
    if (b.status === 'approved' || b.status === 'paid') {
      approvedBillableHours += b.approvedHours;
      totalWorkerPayoutInr += b.workerPayoutInr;
      netVendorMarginInr += b.netMarginInr;
    }
  }

  return {
    approvedHubsCount,
    pipelineHubsCount,
    pilotActiveHubsCount,
    pausedHubsCount,
    activeVendorInquiriesCount,
    totalRecordedHours: round2(totalRecordedHours),
    approvedBillableHours: round2(approvedBillableHours),
    totalWorkerPayoutInr: round2(totalWorkerPayoutInr),
    netVendorMarginInr: round2(netVendorMarginInr),
    totalConsentGrants: consentRecords.filter((c) => c.action === 'grant').length,
    totalConsentRevocations: consentRecords.filter((c) => c.action === 'revoke').length,
  };
}

export function getAdminHubs(filters?: {
  stage?: string;
  locality?: string;
  tradeType?: string;
  cameraReady?: string;
  search?: string;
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

export function createAdminHub(
  raw: Record<string, unknown>
): { ok: true; data: BeautyHub } | { ok: false; status: number; error: string } {
  const shopName = cleanText(raw.shopName, 160);
  const ownerName = cleanText(raw.ownerName, 120);
  const phone = cleanText(raw.phone, 24);
  const locality = cleanText(raw.locality, 100);
  const tradeType = cleanText(raw.tradeType, 48) as HubTradeCategory;
  const chairCount = Number(raw.chairCount);
  const dailyAvgFootfall = raw.dailyAvgFootfall === undefined || raw.dailyAvgFootfall === '' ? 20 : Number(raw.dailyAvgFootfall);
  const wifiStatus = (cleanText(raw.wifiStatus, 32) || 'Yes - Good Wi-Fi') as WifiAvailability;
  const staffInterestedCount = raw.staffInterestedCount === undefined || raw.staffInterestedCount === '' ? 2 : Number(raw.staffInterestedCount);
  const stage = (cleanText(raw.stage, 24) || 'pipeline') as HubStage;
  const cameraReady = raw.cameraReady === true;
  const preferredOpportunity = (cleanText(raw.preferredOpportunity, 32) || 'both') as HubOpportunity;
  const notes = cleanText(raw.notes, 600);

  if (shopName.length < 2) return { ok: false, status: 400, error: 'Shop name is required.' };
  if (ownerName.length < 2) return { ok: false, status: 400, error: 'Owner name is required.' };
  if (!isValidPhone(phone)) return { ok: false, status: 400, error: 'Valid phone number is required.' };
  if (!BHOPAL_LOCALITIES.includes(locality as (typeof BHOPAL_LOCALITIES)[number]) && locality.length < 2) {
    return { ok: false, status: 400, error: 'Locality is required.' };
  }
  if (!TRADE_CATEGORIES.includes(tradeType)) return { ok: false, status: 400, error: 'Invalid trade category.' };
  if (!Number.isInteger(chairCount) || chairCount < 1 || chairCount > 200) {
    return { ok: false, status: 400, error: 'Chair count must be between 1 and 200.' };
  }
  if (!Number.isFinite(dailyAvgFootfall) || dailyAvgFootfall < 0 || dailyAvgFootfall > 2000) {
    return { ok: false, status: 400, error: 'Daily average footfall must be between 0 and 2000.' };
  }
  if (!Number.isInteger(staffInterestedCount) || staffInterestedCount < 1 || staffInterestedCount > 200) {
    return { ok: false, status: 400, error: 'Interested staff count must be between 1 and 200.' };
  }
  if (!HUB_STAGES.includes(stage)) return { ok: false, status: 400, error: 'Invalid hub stage.' };
  if (!WIFI_OPTIONS.includes(wifiStatus)) return { ok: false, status: 400, error: 'Invalid Wi-Fi status.' };

  const now = new Date().toISOString();
  const hub: BeautyHub = {
    id: `hub-${crypto.randomUUID()}`,
    hubCode: `BPL-${pad(beautyHubs.length + 1, 3)}`,
    shopName,
    ownerName,
    phone,
    locality,
    city: 'Bhopal',
    tradeType,
    chairCount,
    dailyAvgFootfall: Math.max(0, Math.round(dailyAvgFootfall)),
    wifiStatus,
    staffInterestedCount: Math.max(1, Math.round(staffInterestedCount)),
    cameraReady,
    preferredOpportunity: ['pov_recording', 'ai_training', 'both'].includes(preferredOpportunity)
      ? preferredOpportunity
      : 'both',
    stage,
    notes: notes || undefined,
    createdAt: now,
    updatedAt: now,
  };

  beautyHubs.unshift(hub);
  return { ok: true, data: hub };
}

export function bulkImportAdminHubs(rows: unknown): BulkHubImportReport {
  if (!Array.isArray(rows)) {
    return { importedCount: 0, skippedCount: 0, errors: [{ row: 0, reason: 'Expected an array of hub rows.' }], hubs: [] };
  }
  const maxRows = Math.min(rows.length, 200);
  const errors: Array<{ row: number; reason: string }> = [];
  const created: BeautyHub[] = [];

  for (let i = 0; i < maxRows; i++) {
    const item = rows[i];
    if (!item || typeof item !== 'object') {
      errors.push({ row: i + 1, reason: 'Row is not a valid object.' });
      continue;
    }
    const res = createAdminHub(item as Record<string, unknown>);
    if (!res.ok) {
      errors.push({ row: i + 1, reason: res.error });
    } else {
      created.push(res.data);
    }
  }

  return {
    importedCount: created.length,
    skippedCount: errors.length,
    errors,
    hubs: created,
  };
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

export function createAdminBatch(
  raw: Record<string, unknown>
): { ok: true; data: CaptureBatch } | { ok: false; status: number; error: string } {
  const hubId = cleanText(raw.hubId, 80);
  const hub = beautyHubs.find((h) => h.id === hubId || h.hubCode === hubId);
  if (!hub) return { ok: false, status: 404, error: 'Selected hub was not found.' };

  const vendorName = cleanText(raw.vendorName || raw.clientOrganization, 160);
  if (vendorName.length < 2) return { ok: false, status: 400, error: 'Vendor name is required.' };

  const taskType = cleanText(raw.taskType, 120) || 'POV Task Capture';
  const recordedHours = Number(raw.recordedHours);
  const approvedHours = raw.approvedHours === undefined || raw.approvedHours === '' ? 0 : Number(raw.approvedHours);
  const workerRateInr = raw.workerRateInr === undefined || raw.workerRateInr === '' ? 250 : Number(raw.workerRateInr);
  const vendorRateInr = raw.vendorRateInr === undefined || raw.vendorRateInr === '' ? 400 : Number(raw.vendorRateInr);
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
  if (!Number.isFinite(workerRateInr) || workerRateInr < 0 || !Number.isFinite(vendorRateInr) || vendorRateInr < 0) {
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

  const fin = computeBatchFinancials(approvedHours, workerRateInr, vendorRateInr);
  const now = new Date().toISOString();
  const batch: CaptureBatch = {
    id: `batch-${crypto.randomUUID()}`,
    batchCode: `BATCH-2026-${pad(captureBatches.length + 1, 3)}`,
    hubId: hub.id,
    hubCode: hub.hubCode,
    hubName: hub.shopName,
    vendorName,
    taskType,
    recordedHours: round2(recordedHours),
    approvedHours: round2(approvedHours),
    faceBlurVerified,
    workerRateInr: round2(workerRateInr),
    vendorRateInr: round2(vendorRateInr),
    workerPayoutInr: fin.workerPayoutInr,
    netMarginInr: fin.netMarginInr,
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
  const vendorRateInr = raw.vendorRateInr !== undefined ? Number(raw.vendorRateInr) : current.vendorRateInr;
  const faceBlurVerified = raw.faceBlurVerified !== undefined ? raw.faceBlurVerified === true : current.faceBlurVerified;
  const status = raw.status !== undefined ? (cleanText(raw.status, 24) as BatchStatus) : current.status;
  const qaNotes = raw.qaNotes !== undefined ? cleanText(raw.qaNotes, 600) : current.qaNotes;

  if (!Number.isFinite(recordedHours) || recordedHours < 0) {
    return { ok: false, status: 400, error: 'Recorded hours must be a non-negative number.' };
  }
  if (!Number.isFinite(approvedHours) || approvedHours < 0 || approvedHours > recordedHours) {
    return { ok: false, status: 400, error: 'Approved hours cannot exceed recorded hours.' };
  }
  if (!Number.isFinite(workerRateInr) || workerRateInr < 0 || !Number.isFinite(vendorRateInr) || vendorRateInr < 0) {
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

  const fin = computeBatchFinancials(approvedHours, workerRateInr, vendorRateInr);
  const updated: CaptureBatch = {
    ...current,
    recordedHours: round2(recordedHours),
    approvedHours: round2(approvedHours),
    faceBlurVerified,
    workerRateInr: round2(workerRateInr),
    vendorRateInr: round2(vendorRateInr),
    workerPayoutInr: fin.workerPayoutInr,
    netMarginInr: fin.netMarginInr,
    status,
    qaNotes,
    updatedAt: new Date().toISOString(),
  };

  captureBatches[idx] = updated;
  return { ok: true, data: updated };
}

export function getAdminVendorInquiries(): VendorInquiry[] {
  return vendorInquiries;
}

export function updateAdminVendorInquiry(
  id: string,
  raw: Record<string, unknown>
): { ok: true; data: VendorInquiry } | { ok: false; status: number; error: string } {
  const idx = vendorInquiries.findIndex((i) => i.id === id);
  if (idx === -1) return { ok: false, status: 404, error: 'Inquiry not found.' };

  const current = vendorInquiries[idx];
  const status = raw.status !== undefined ? (cleanText(raw.status, 24) as VendorInquiryStatus) : current.status;
  if (!VENDOR_INQUIRY_STATUSES.includes(status)) {
    return { ok: false, status: 400, error: 'Invalid deal pipeline status.' };
  }

  let assignedHubIds = current.assignedHubIds;
  if (Array.isArray(raw.assignedHubIds)) {
    const validIds = new Set(beautyHubs.map((h) => h.id));
    assignedHubIds = raw.assignedHubIds
      .filter((x): x is string => typeof x === 'string' && validIds.has(x));
  }

  let quotedRateInr = current.quotedRateInr;
  if (raw.quotedRateInr !== undefined) {
    if (raw.quotedRateInr === null || raw.quotedRateInr === '') {
      quotedRateInr = undefined;
    } else {
      const n = Number(raw.quotedRateInr);
      if (!Number.isFinite(n) || n < 0) {
        return { ok: false, status: 400, error: 'Quoted rate must be a non-negative number.' };
      }
      quotedRateInr = round2(n);
    }
  }

  let dealValueInr = current.dealValueInr;
  if (raw.dealValueInr !== undefined) {
    if (raw.dealValueInr === null || raw.dealValueInr === '') {
      dealValueInr = undefined;
    } else {
      const n = Number(raw.dealValueInr);
      if (!Number.isFinite(n) || n < 0) {
        return { ok: false, status: 400, error: 'Deal value must be a non-negative number.' };
      }
      dealValueInr = round2(n);
    }
  }

  const updated: VendorInquiry = {
    ...current,
    status,
    assignedHubIds,
    quotedRateInr,
    dealValueInr,
    updatedAt: new Date().toISOString(),
  };

  vendorInquiries[idx] = updated;
  return { ok: true, data: updated };
}

export function getAdminConsentLogs(): ConsentLog[] {
  const revokedReceiptCodes = new Set(
    consentRecords
      .filter((r) => r.action === 'revoke' && r.originalReceiptCode)
      .map((r) => r.originalReceiptCode as string)
  );

  return consentRecords.map((r) => ({
    id: r.id,
    receiptCode: r.receiptCode,
    hubId: r.hubId,
    hubCode: r.hubCode,
    hubName: r.hubName,
    action: r.action,
    originalReceiptCode: r.originalReceiptCode,
    language: r.language,
    role: r.role,
    purpose: r.purpose,
    noticeVersion: r.noticeVersion,
    explicitConsent: r.explicitConsent,
    fullName: r.fullName,
    hasSessionRef: Boolean(r.sessionRefHash),
    recordedAt: r.recordedAt,
    effectiveStatus:
      r.action === 'revoke'
        ? 'revocation_entry'
        : revokedReceiptCodes.has(r.receiptCode)
        ? 'revoked'
        : 'active',
  }));
}
