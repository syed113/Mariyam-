import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { Product } from '../types';

// Read-only Google Drive scope approved for browsing authorised supplier docs & approved image assets
export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
GOOGLE_DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  thumbnailLink?: string;
  parents?: string[];
  description?: string;
}

export interface DriveListResult {
  files: DriveFileItem[];
  nextPageToken?: string;
}

export type DriveMimeFilter = 'all' | 'folders' | 'images' | 'docs';

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session has expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export const initDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleDriveSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Drive access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => cachedAccessToken;

export const driveLogout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function listDriveFiles(options: {
  token: string;
  query?: string;
  folderId?: string | null;
  mimeFilter?: DriveMimeFilter;
  pageToken?: string;
  pageSize?: number;
}): Promise<DriveListResult> {
  const { token, query = '', folderId, mimeFilter = 'all', pageToken, pageSize = 40 } = options;

  const clauses: string[] = ['trashed = false'];
  if (folderId) {
    clauses.push(`'${escapeDriveQuery(folderId)}' in parents`);
  }
  const trimmedQuery = query.trim();
  if (trimmedQuery) {
    clauses.push(`name contains '${escapeDriveQuery(trimmedQuery)}'`);
  }

  if (mimeFilter === 'folders') {
    clauses.push(`mimeType = 'application/vnd.google-apps.folder'`);
  } else if (mimeFilter === 'images') {
    clauses.push(`mimeType contains 'image/'`);
  } else if (mimeFilter === 'docs') {
    clauses.push(
      `(mimeType = 'application/pdf' or mimeType = 'text/csv' or mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'text/plain')`
    );
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(pageSize),
    orderBy: 'folder,modifiedTime desc',
    fields:
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,parents,description)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive request failed (${res.status}). ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as { files?: DriveFileItem[]; nextPageToken?: string };
  return {
    files: Array.isArray(data.files) ? data.files : [],
    nextPageToken: data.nextPageToken,
  };
}

export async function downloadDriveFileBlob(
  token: string,
  file: Pick<DriveFileItem, 'id' | 'mimeType'>
): Promise<Blob> {
  let url: string;
  if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/csv')}`;
  } else if (file.mimeType === 'application/vnd.google-apps.document') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/plain')}`;
  } else {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    throw new Error(`Failed to read Google Drive file (${res.status}).`);
  }

  return res.blob();
}

export function isDriveImage(mimeType: string): boolean {
  return mimeType.startsWith('image/');
}

export function isDriveFolder(mimeType: string): boolean {
  return mimeType === 'application/vnd.google-apps.folder';
}

export function suggestSkuForDriveFile(
  fileName: string,
  catalog: Product[]
): { sku: string | null; confidence: 'exact' | 'suggested' | 'none'; reason: string } {
  const upper = fileName.toUpperCase();
  const explicitMatch = upper.match(/IND[-_\s]?COS[-_\s]?(\d{3})/);
  if (explicitMatch) {
    const sku = `IND-COS-${explicitMatch[1]}`;
    if (catalog.some((p) => p.sku.toUpperCase() === sku)) {
      return { sku, confidence: 'exact', reason: 'Filename contains exact SKU code' };
    }
  }

  const normalized = fileName
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const stop = new Set([
    'image', 'img', 'photo', 'final', 'approved', 'supplier', 'copy', 'product',
    'jpg', 'jpeg', 'png', 'webp', 'pdf', 'csv', 'sheet', 'pack', 'with', 'and',
    'the', 'for', 'matte', 'face', 'skin', 'spf', 'ml', 'gm',
  ]);

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 3 && !stop.has(t));
  if (tokens.length === 0) {
    return { sku: null, confidence: 'none', reason: 'Needs manual SKU match' };
  }

  let bestSku: string | null = null;
  let bestScore = 0;

  for (const item of catalog) {
    const hayBrand = item.brand.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    const hayName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    let score = 0;
    for (const token of tokens) {
      if (hayBrand.includes(token)) score += 6;
      else if (hayName.includes(token)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSku = item.sku;
    }
  }

  if (bestSku && bestScore >= 6) {
    return { sku: bestSku, confidence: 'suggested', reason: 'Matched by brand/product name' };
  }

  return { sku: null, confidence: 'none', reason: 'Needs manual SKU match' };
}

export function formatDriveBytes(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
