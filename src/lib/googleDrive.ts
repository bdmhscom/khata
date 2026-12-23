import {
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { auth } from './firebase';
import { DriveBackupFile, KhataBackup } from '../types/khata';

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const BACKUP_FOLDER_NAME = 'Khata Backups';

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// In-memory cache ONLY (never persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export const initDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthSignedOut?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthSignedOut?.();
    }
  });
};

export const signInWithGoogleForDrive = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Drive access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const signOutDrive = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export const getDriveAccessToken = (): string | null => cachedAccessToken;

async function driveFetch(url: string, options: RequestInit, token: string): Promise<Response> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError('Your Google Drive session expired. Please sign in again.');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive request failed (${res.status}): ${errText || res.statusText}`);
  }
  return res;
}

async function getOrCreateBackupFolder(token: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    { method: 'GET' },
    token
  );
  const data = (await searchRes.json()) as { files?: { id: string; name: string }[] };
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
    token
  );
  const folder = (await createRes.json()) as { id: string };
  return folder.id;
}

export async function listDriveBackups(token: string): Promise<DriveBackupFile[]> {
  const q = encodeURIComponent(`mimeType = 'application/json' and trashed = false`);
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,size,modifiedTime,createdTime,description)&orderBy=modifiedTime desc&pageSize=50`,
    { method: 'GET' },
    token
  );
  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return (data.files || []).filter(
    (f) => f.name.toLowerCase().includes('khata') || f.description?.includes('khata-offline-backup')
  );
}

export async function uploadDriveBackup(
  token: string,
  backup: KhataBackup,
  customFileName?: string,
  overwriteFileId?: string
): Promise<DriveBackupFile> {
  const content = JSON.stringify(backup);
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const fileName = customFileName || `Khata-backup-${stamp}.json`;

  if (overwriteFileId) {
    const res = await driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${overwriteFileId}?uploadType=media&fields=id,name,size,modifiedTime,createdTime,description`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: content,
      },
      token
    );
    return (await res.json()) as DriveBackupFile;
  }

  const folderId = await getOrCreateBackupFolder(token);
  const metadata = {
    name: fileName,
    mimeType: 'application/json',
    parents: [folderId],
    description: `khata-offline-backup format ${backup.format} (${backup.records.length} records)`,
  };

  const boundary = 'khata_drive_boundary_' + Date.now();
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,modifiedTime,createdTime,description',
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
    token
  );
  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup(token: string, fileId: string): Promise<KhataBackup> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    { method: 'GET' },
    token
  );
  return (await res.json()) as KhataBackup;
}

export async function deleteDriveBackup(token: string, fileId: string): Promise<void> {
  await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, { method: 'DELETE' }, token);
}
