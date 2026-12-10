import { CsvParticipantRecord } from '../data/participantsCsv2026';
import {
  buildParticipantsDirectoryExcelPayload,
  triggerExcelBlobDownload,
} from '../data/excelExport';
import { apiFetch } from './apiClient';
import {
  checkWindowsLocalBridge,
  EXCEL_REPORTS_HANDLE_KEY,
  loadDirectoryHandleFromDb,
  verifyDirectoryHandlePermission,
  writeBinaryFileToBrowserDirectoryHandle,
  writeFileViaWindowsLocalBridge,
} from './localFolderStorage';

export interface SharePointTargetSummary {
  sharepointUrl: string;
  host: string;
  sitePath: string;
  libraryName: string;
  folderPath: string;
}

export interface StorageConfigResponse {
  localCertificatesPath: string;
  localExcelReportsPath: string;
  localQrCodesPath: string;
  sharepointCertificatesTarget: SharePointTargetSummary;
  sharepointExcelReportsTarget: SharePointTargetSummary;
  sharepointQrCodesTarget: SharePointTargetSummary;
  minAverageThresholdPct: number;
  autoSaveExcelEnabled: boolean;
  organizeByFormationYear: boolean;
  updatedAt?: string;
}

export interface ExcelReportTrackingRecord {
  id: string;
  fileName: string;
  formation: string;
  year: number;
  moisLabel: string;
  participantCount: number;
  presentCount: number;
  eligibleCount: number;
  localPath: string;
  sharepointUrl?: string;
  sharepointPath?: string;
  generatedAt: string;
  generatedAtDisplay: string;
  updatedAt?: string;
  syncStatus: 'synced' | 'partial' | 'pending' | 'error';
  notes?: string;
}

export interface ArchiveExcelReportResult {
  fileName: string;
  relativePath: string;
  localSavedPath?: string;
  localMethod?: 'windows_bridge' | 'browser_handle' | 'browser_download';
  sharepointUrl?: string;
  sharepointPath?: string;
  sharepointInfo?: string;
  syncStatus: 'synced' | 'partial' | 'pending' | 'error';
  reportRecord?: ExcelReportTrackingRecord;
}

export async function fetchStorageConfigSafe(): Promise<StorageConfigResponse | null> {
  try {
    const data = await apiFetch<{ config: StorageConfigResponse }>('/api/storage-config');
    return data.config || null;
  } catch {
    return null;
  }
}

export async function archiveParticipantsExcelReport(params: {
  records: CsvParticipantRecord[];
  year: number;
  slug: string;
  formationLabel?: string;
  moisLabel?: string;
  triggerDownload?: boolean;
}): Promise<ArchiveExcelReportResult> {
  const {
    records,
    year,
    slug,
    formationLabel,
    moisLabel = 'Tous mois',
    triggerDownload = true,
  } = params;

  const config = await fetchStorageConfigSafe();
  const minThreshold = config?.minAverageThresholdPct ?? 75;
  const organizeByFormationYear = config?.organizeByFormationYear !== false;
  const autoSaveEnabled = config?.autoSaveExcelEnabled !== false;

  const distinctModules = Array.from(
    new Set(records.map((r) => (r.module || '').trim()).filter(Boolean)),
  );
  const resolvedFormation =
    formationLabel ||
    (distinctModules.length === 1 ? distinctModules[0] : 'Toutes formations');

  const payload = buildParticipantsDirectoryExcelPayload(records, year, slug, {
    formationLabel: resolvedFormation,
    organizeByFormationYear,
    minAverageThresholdPct: minThreshold,
  });

  if (triggerDownload) {
    triggerExcelBlobDownload(payload.blob, payload.fileName);
  }

  const reportId = `xls-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  let localSavedPath: string | undefined;
  let localMethod: 'windows_bridge' | 'browser_handle' | 'browser_download' = 'browser_download';

  if (autoSaveEnabled) {
    try {
      const bridge = await checkWindowsLocalBridge();
      if (bridge.active) {
        const res = await writeFileViaWindowsLocalBridge({
          subFolder: payload.subFolder,
          fileName: payload.fileName,
          fileBase64: payload.base64,
          folderType: 'excel_reports',
        });
        localSavedPath = res.savedPath;
        localMethod = 'windows_bridge';
      } else {
        const handle = await loadDirectoryHandleFromDb(EXCEL_REPORTS_HANDLE_KEY);
        if (handle) {
          const granted = await verifyDirectoryHandlePermission(handle, false);
          if (granted) {
            const rel = await writeBinaryFileToBrowserDirectoryHandle(handle, {
              subFolder: payload.subFolder,
              fileName: payload.fileName,
              buffer: payload.uint8Array,
              defaultExtension: '.xlsx',
            });
            localSavedPath = rel;
            localMethod = 'browser_handle';
          }
        }
      }
    } catch {
      // Fall back gracefully without interrupting download
    }
  }

  let sharepointUrl: string | undefined;
  let sharepointPath: string | undefined;
  let sharepointInfo: string | undefined;

  if (autoSaveEnabled) {
    try {
      const spRes = await apiFetch<{
        success?: boolean;
        webUrl?: string;
        sharepointPath?: string;
        error?: string;
      }>('/api/sharepoint/upload-excel', {
        method: 'POST',
        body: JSON.stringify({
          reportId,
          fileName: payload.fileName,
          subFolder: payload.subFolder,
          excelBase64: payload.base64,
        }),
      });
      sharepointUrl = spRes.webUrl;
      sharepointPath = spRes.sharepointPath;
    } catch (err) {
      sharepointInfo =
        err instanceof Error
          ? err.message
          : 'Envoi SharePoint en attente (connecteur Microsoft 365 non actif).';
    }
  }

  const syncStatus: 'synced' | 'partial' | 'pending' | 'error' = sharepointUrl
    ? 'synced'
    : localSavedPath
      ? 'partial'
      : 'pending';

  let reportRecord: ExcelReportTrackingRecord | undefined;
  try {
    const recRes = await apiFetch<{ report?: ExcelReportTrackingRecord }>(
      '/api/excel-reports/record',
      {
        method: 'POST',
        body: JSON.stringify({
          id: reportId,
          fileName: payload.fileName,
          formation: resolvedFormation,
          year,
          moisLabel,
          participantCount: records.length,
          presentCount: payload.presentCount,
          eligibleCount: payload.eligibleCount,
          localPath: localSavedPath || '',
          sharepointUrl,
          sharepointPath,
          syncStatus,
          notes: localSavedPath
            ? `Archivé dans ${localSavedPath}`
            : `Téléchargé dans le navigateur (cible configurée : ${config?.localExcelReportsPath || 'Dossier Excel'})`,
        }),
      },
    );
    reportRecord = recRes.report;
  } catch {
    // Non-blocking
  }

  return {
    fileName: payload.fileName,
    relativePath: payload.relativePath,
    localSavedPath,
    localMethod,
    sharepointUrl,
    sharepointPath,
    sharepointInfo,
    syncStatus,
    reportRecord,
  };
}
