const DB_NAME = 'yas_hse_local_folder_db_v1';
const STORE_NAME = 'handles';
export const CERT_HANDLE_KEY = 'certificats_target_dir';
export const QR_CARD_HANDLE_KEY = 'qr_code_cards_target_dir';
export const EXCEL_REPORTS_HANDLE_KEY = 'excel_reports_target_dir';
export const LOCAL_BRIDGE_URL = 'http://127.0.0.1:43120';

export interface FileSystemDirectoryHandleWithPerms extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'));
  });
}

export async function saveDirectoryHandleToDb(
  handle: FileSystemDirectoryHandleWithPerms | null,
  handleKey: string = CERT_HANDLE_KEY,
): Promise<void> {
  const db = await openHandleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = handle ? store.put(handle, handleKey) : store.delete(handleKey);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Erreur sauvegarde handle'));
  });
}

export async function loadDirectoryHandleFromDb(
  handleKey: string = CERT_HANDLE_KEY,
): Promise<FileSystemDirectoryHandleWithPerms | null> {
  try {
    const db = await openHandleDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(handleKey);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandleWithPerms) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function isRunningInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export async function pickLocalDirectoryHandle(
  handleKey: string = CERT_HANDLE_KEY,
): Promise<FileSystemDirectoryHandleWithPerms> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: {
        id?: string;
        mode?: 'read' | 'readwrite';
        startIn?: string;
      }) => Promise<FileSystemDirectoryHandleWithPerms>;
    }
  ).showDirectoryPicker;

  if (!picker) {
    throw new Error(
      'Votre navigateur ne supporte pas la sélection directe de dossier (utilisez Chrome/Edge ou le pont local Windows).',
    );
  }

  const pickerId =
    handleKey === QR_CARD_HANDLE_KEY
      ? 'yas_hse_qr_cards_dir'
      : handleKey === EXCEL_REPORTS_HANDLE_KEY
        ? 'yas_hse_excel_reports_dir'
        : 'yas_hse_certificats_dir';

  const handle = await picker({
    id: pickerId,
    mode: 'readwrite',
    startIn: 'documents',
  });
  await saveDirectoryHandleToDb(handle, handleKey);
  return handle;
}

export async function verifyDirectoryHandlePermission(
  handle: FileSystemDirectoryHandleWithPerms,
  requestIfNeeded = false,
): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const status = await handle.queryPermission({ mode: 'readwrite' });
      if (status === 'granted') return true;
      if (requestIfNeeded && handle.requestPermission) {
        const reqStatus = await handle.requestPermission({ mode: 'readwrite' });
        return reqStatus === 'granted';
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function sanitizeLocalSegment(raw: string): string {
  return raw
    .replace(/\.\./g, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .replace(/[.\s]+$/g, '');
}

export async function writeBinaryFileToBrowserDirectoryHandle(
  rootHandle: FileSystemDirectoryHandleWithPerms,
  params: {
    subFolder?: string;
    fileName: string;
    buffer: ArrayBuffer | Uint8Array;
    defaultExtension?: string;
  },
): Promise<string> {
  const fallbackExt = params.defaultExtension || '.pdf';
  const cleanFileBase = sanitizeLocalSegment(params.fileName || `Document${fallbackExt}`);
  const hasExt = /\.[a-z0-9]{2,5}$/i.test(cleanFileBase);
  const finalFileName = hasExt ? cleanFileBase : `${cleanFileBase}${fallbackExt}`;

  let targetDir: FileSystemDirectoryHandle = rootHandle;
  const subSegments = (params.subFolder || '')
    .split(/[/\\]+/)
    .map((s) => sanitizeLocalSegment(s))
    .filter((s) => Boolean(s) && s !== '.' && s !== '..');

  for (const seg of subSegments) {
    targetDir = await targetDir.getDirectoryHandle(seg, { create: true });
  }

  const fileHandle = await targetDir.getFileHandle(finalFileName, { create: true });
  const writable = await fileHandle.createWritable();
  const writeBytes =
    params.buffer instanceof Uint8Array
      ? params.buffer.slice().buffer
      : params.buffer;
  await writable.write(writeBytes);
  await writable.close();

  return subSegments.length > 0 ? `${subSegments.join('/')}/${finalFileName}` : finalFileName;
}

export async function writePdfToBrowserDirectoryHandle(
  rootHandle: FileSystemDirectoryHandleWithPerms,
  params: {
    subFolder?: string;
    fileName: string;
    pdfBuffer: ArrayBuffer;
  },
): Promise<string> {
  return writeBinaryFileToBrowserDirectoryHandle(rootHandle, {
    subFolder: params.subFolder,
    fileName: params.fileName,
    buffer: params.pdfBuffer,
    defaultExtension: '.pdf',
  });
}

export async function checkWindowsLocalBridge(): Promise<{
  active: boolean;
  targetPath?: string;
  qrCodeTargetPath?: string;
  excelTargetPath?: string;
}> {
  if (typeof window === 'undefined') return { active: false };
  try {
    const resp = await fetch(`${LOCAL_BRIDGE_URL}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(1500),
    });
    if (!resp.ok) return { active: false };
    const json = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      targetPath?: string;
      qrCodeTargetPath?: string;
      excelTargetPath?: string;
    };
    return {
      active: Boolean(json.ok),
      targetPath: json.targetPath,
      qrCodeTargetPath: json.qrCodeTargetPath,
      excelTargetPath: json.excelTargetPath,
    };
  } catch {
    return { active: false };
  }
}

export async function writeFileViaWindowsLocalBridge(params: {
  subFolder?: string;
  fileName: string;
  fileBase64: string;
  folderType?: 'certificates' | 'qr_code' | 'excel_reports';
}): Promise<{ savedPath: string }> {
  const endpoint =
    params.folderType === 'qr_code'
      ? `${LOCAL_BRIDGE_URL}/save-qr-card`
      : params.folderType === 'excel_reports'
        ? `${LOCAL_BRIDGE_URL}/save-excel`
        : `${LOCAL_BRIDGE_URL}/save-certificate`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subFolder: params.subFolder || '',
      fileName: params.fileName,
      fileBase64: params.fileBase64,
      pdfBase64: params.fileBase64,
      folderType: params.folderType || 'certificates',
    }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    success?: boolean;
    savedPath?: string;
    error?: string;
  };
  if (!resp.ok || !json.success) {
    throw new Error(json.error || `Erreur pont local HTTP ${resp.status}`);
  }
  return { savedPath: json.savedPath || params.fileName };
}

export async function writePdfViaWindowsLocalBridge(params: {
  subFolder?: string;
  fileName: string;
  pdfBase64: string;
  folderType?: 'certificates' | 'qr_code';
}): Promise<{ savedPath: string }> {
  return writeFileViaWindowsLocalBridge({
    subFolder: params.subFolder,
    fileName: params.fileName,
    fileBase64: params.pdfBase64,
    folderType: params.folderType || 'certificates',
  });
}
