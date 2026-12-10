import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FolderCheck,
  FolderOpen,
  HardDrive,
  Link2,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import { StorageConfigResponse } from '../utils/excelAutoArchive';
import {
  CERT_HANDLE_KEY,
  EXCEL_REPORTS_HANDLE_KEY,
  QR_CARD_HANDLE_KEY,
  checkWindowsLocalBridge,
  isRunningInsideIframe,
  loadDirectoryHandleFromDb,
  pickLocalDirectoryHandle,
  supportsDirectoryPicker,
  verifyDirectoryHandlePermission,
} from '../utils/localFolderStorage';
import { ServerRegisteredCertificate } from './CertificateRegistryPanel';

interface SharePointCheckItem {
  label: string;
  path: string;
  accessible: boolean;
  detail: string;
}

interface StorageConfigSettingsPanelProps {
  config: StorageConfigResponse | null;
  sharepointConnected: boolean;
  onConfigSaved: (next: StorageConfigResponse) => void;
  onRegistryUpdated: (
    certificates: ServerRegisteredCertificate[],
    byId: Record<string, ServerRegisteredCertificate>,
  ) => void;
}

export const StorageConfigSettingsPanel: React.FC<StorageConfigSettingsPanelProps> = ({
  config,
  sharepointConnected,
  onConfigSaved,
  onRegistryUpdated,
}) => {
  const [localCertificatesPath, setLocalCertificatesPath] = useState(
    config?.localCertificatesPath ||
      'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - CERTIFICAT',
  );
  const [sharepointCertificatesUrl, setSharepointCertificatesUrl] = useState(
    config?.sharepointCertificatesTarget?.sharepointUrl || '',
  );
  const [localExcelReportsPath, setLocalExcelReportsPath] = useState(
    config?.localExcelReportsPath ||
      'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - RAPPORTS EXCEL',
  );
  const [sharepointExcelReportsUrl, setSharepointExcelReportsUrl] = useState(
    config?.sharepointExcelReportsTarget?.sharepointUrl || '',
  );
  const [localQrCodesPath, setLocalQrCodesPath] = useState(
    config?.localQrCodesPath ||
      'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - QR CODE',
  );
  const [sharepointQrCodesUrl, setSharepointQrCodesUrl] = useState(
    config?.sharepointQrCodesTarget?.sharepointUrl || '',
  );
  const [minAverageThresholdPct, setMinAverageThresholdPct] = useState<number>(
    config?.minAverageThresholdPct ?? 75,
  );
  const [autoSaveExcelEnabled, setAutoSaveExcelEnabled] = useState<boolean>(
    config?.autoSaveExcelEnabled ?? true,
  );
  const [organizeByFormationYear, setOrganizeByFormationYear] = useState<boolean>(
    config?.organizeByFormationYear ?? true,
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isTestingSp, setIsTestingSp] = useState(false);
  const [isCheckingFolders, setIsCheckingFolders] = useState(false);
  const [isImportingMd, setIsImportingMd] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [spTestResult, setSpTestResult] = useState<{
    connected: boolean;
    mode: string;
    message: string;
    checks: SharePointCheckItem[];
  } | null>(null);
  const [folderCheckReport, setFolderCheckReport] = useState<{
    bridgeActive: boolean;
    bridgePaths?: { targetPath?: string; excelTargetPath?: string; qrCodeTargetPath?: string };
    browserHandles: { certs: boolean; excel: boolean; qr: boolean };
  } | null>(null);

  useEffect(() => {
    if (!config) return;
    setLocalCertificatesPath(config.localCertificatesPath);
    setSharepointCertificatesUrl(config.sharepointCertificatesTarget?.sharepointUrl || '');
    setLocalExcelReportsPath(config.localExcelReportsPath);
    setSharepointExcelReportsUrl(config.sharepointExcelReportsTarget?.sharepointUrl || '');
    setLocalQrCodesPath(config.localQrCodesPath);
    setSharepointQrCodesUrl(config.sharepointQrCodesTarget?.sharepointUrl || '');
    setMinAverageThresholdPct(config.minAverageThresholdPct ?? 75);
    setAutoSaveExcelEnabled(config.autoSaveExcelEnabled ?? true);
    setOrganizeByFormationYear(config.organizeByFormationYear ?? true);
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ success: boolean; config: StorageConfigResponse }>(
        '/api/storage-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            localCertificatesPath,
            sharepointCertificatesUrl,
            localExcelReportsPath,
            sharepointExcelReportsUrl,
            localQrCodesPath,
            sharepointQrCodesUrl,
            minAverageThresholdPct: Number(minAverageThresholdPct),
            autoSaveExcelEnabled,
            organizeByFormationYear,
          }),
        },
      );
      if (res.config) {
        onConfigSaved(res.config);
      }
      setNotice({
        type: 'success',
        message: 'Configuration des dossiers locaux, SharePoint et du seuil de moyenne enregistrée.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la sauvegarde de la configuration.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestSharePoint = async () => {
    setIsTestingSp(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        connected: boolean;
        mode: string;
        message: string;
        checks: SharePointCheckItem[];
      }>('/api/storage-config/test-sharepoint', { method: 'POST' });
      setSpTestResult(res);
    } catch (err) {
      setNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossible de tester la connexion SharePoint.',
      });
    } finally {
      setIsTestingSp(false);
    }
  };

  const handleCheckFoldersAccessibility = async () => {
    setIsCheckingFolders(true);
    setNotice(null);
    try {
      const bridge = await checkWindowsLocalBridge();
      const [hCert, hExcel, hQr] = await Promise.all([
        loadDirectoryHandleFromDb(CERT_HANDLE_KEY),
        loadDirectoryHandleFromDb(EXCEL_REPORTS_HANDLE_KEY),
        loadDirectoryHandleFromDb(QR_CARD_HANDLE_KEY),
      ]);
      const [pCert, pExcel, pQr] = await Promise.all([
        hCert ? verifyDirectoryHandlePermission(hCert, false) : Promise.resolve(false),
        hExcel ? verifyDirectoryHandlePermission(hExcel, false) : Promise.resolve(false),
        hQr ? verifyDirectoryHandlePermission(hQr, false) : Promise.resolve(false),
      ]);
      setFolderCheckReport({
        bridgeActive: bridge.active,
        bridgePaths: {
          targetPath: bridge.targetPath,
          excelTargetPath: bridge.excelTargetPath,
          qrCodeTargetPath: bridge.qrCodeTargetPath,
        },
        browserHandles: { certs: pCert, excel: pExcel, qr: pQr },
      });
      await handleTestSharePoint();
    } finally {
      setIsCheckingFolders(false);
    }
  };

  const handlePickBrowserFolder = async (
    handleKey: string,
    label: string,
  ) => {
    if (!supportsDirectoryPicker()) {
      setNotice({
        type: 'info',
        message:
          'Sélection directe non supportée sur ce navigateur : utilisez le script local Windows YAS_Sync_Local.cmd ci-dessous.',
      });
      return;
    }
    if (isRunningInsideIframe()) {
      setNotice({
        type: 'info',
        message:
          'En aperçu iframe, la sélection Chrome/Edge est bloquée : ouvrez l’application dans un nouvel onglet ou utilisez YAS_Sync_Local.cmd.',
      });
      return;
    }
    try {
      const handle = await pickLocalDirectoryHandle(handleKey);
      const granted = await verifyDirectoryHandlePermission(handle, true);
      setNotice({
        type: granted ? 'success' : 'info',
        message: granted
          ? `Dossier navigateur autorisé pour : ${label}`
          : `Permission en attente pour : ${label}`,
      });
      void handleCheckFoldersAccessibility();
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossible d’autoriser ce dossier dans le navigateur.',
      });
    }
  };

  const handleReimportDefaultSharePointLinks = async () => {
    setIsImportingMd(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        matchedCount: number;
        totalParsed: number;
        createdCount: number;
        updatedCount: number;
        certificates: ServerRegisteredCertificate[];
        certificatesById: Record<string, ServerRegisteredCertificate>;
      }>('/api/certificates/import-sharepoint-links', {
        method: 'POST',
        body: JSON.stringify({ overwriteManualUrl: false }),
      });
      onRegistryUpdated(res.certificates || [], res.certificatesById || {});
      setNotice({
        type: 'success',
        message: `${res.matchedCount}/${res.totalParsed} liens SharePoint associés aux participants respectifs (${res.createdCount} créé(s), ${res.updatedCount} mis à jour).`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’import des liens SharePoint.',
      });
    } finally {
      setIsImportingMd(false);
    }
  };

  const handleUploadCustomLinksFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const content = String(evt.target?.result || '');
      if (!content.trim()) return;
      setIsImportingMd(true);
      setNotice(null);
      try {
        const res = await apiFetch<{
          matchedCount: number;
          totalParsed: number;
          createdCount: number;
          updatedCount: number;
          certificates: ServerRegisteredCertificate[];
          certificatesById: Record<string, ServerRegisteredCertificate>;
        }>('/api/certificates/import-sharepoint-links', {
          method: 'POST',
          body: JSON.stringify({ markdownText: content, overwriteManualUrl: false }),
        });
        onRegistryUpdated(res.certificates || [], res.certificatesById || {});
        setNotice({
          type: 'success',
          message: `Fichier ${file.name} importé : ${res.matchedCount}/${res.totalParsed} liens associés sans perte des URLs manuelles existantes.`,
        });
      } catch (err) {
        setNotice({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Impossible d’importer le fichier de liens SharePoint.',
        });
      } finally {
        setIsImportingMd(false);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#00367C] flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#00367C]" />
              <span>CONFIGURATION DES DOSSIERS LOCAUX ET SHAREPOINT</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Paramétrez les emplacements d’archivage automatique (OneDrive/Windows et SharePoint) ainsi que le seuil de moyenne requis pour la délivrance des certificats.
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border ${
              sharepointConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>
              {sharepointConnected
                ? 'Connecteur SharePoint actif'
                : 'SharePoint en mode configuration locale'}
            </span>
          </span>
        </div>

        {notice && (
          <div
            className={`p-3 rounded-lg border text-xs font-medium flex items-start gap-2 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : notice.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-sky-50 border-sky-200 text-[#00367C]'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{notice.message}</span>
          </div>
        )}

        {/* 5 required paths + SharePoint QR folder */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-bold text-[#00367C] flex items-center gap-1.5">
              <HardDrive className="w-4 h-4" />
              <span>Dossiers locaux (Windows / OneDrive)</span>
            </div>

            <div>
              <label
                htmlFor="cfg-local-certs"
                className="block font-semibold text-slate-700 mb-1"
              >
                Dossier local des certificats
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="cfg-local-certs"
                  type="text"
                  value={localCertificatesPath}
                  onChange={(e) => setLocalCertificatesPath(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handlePickBrowserFolder(CERT_HANDLE_KEY, 'Certificats PDF')
                  }
                  title="Autoriser directement ce dossier dans Chrome/Edge"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#00367C] font-semibold cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="cfg-local-excel"
                className="block font-semibold text-slate-700 mb-1"
              >
                Dossier local des rapports Excel
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="cfg-local-excel"
                  type="text"
                  value={localExcelReportsPath}
                  onChange={(e) => setLocalExcelReportsPath(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handlePickBrowserFolder(
                      EXCEL_REPORTS_HANDLE_KEY,
                      'Rapports Excel (.xlsx)',
                    )
                  }
                  title="Autoriser directement ce dossier dans Chrome/Edge"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#00367C] font-semibold cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="cfg-local-qr"
                className="block font-semibold text-slate-700 mb-1"
              >
                Dossier local des QR codes
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="cfg-local-qr"
                  type="text"
                  value={localQrCodesPath}
                  onChange={(e) => setLocalQrCodesPath(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handlePickBrowserFolder(QR_CARD_HANDLE_KEY, 'Fiches QR Code')
                  }
                  title="Autoriser directement ce dossier dans Chrome/Edge"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#00367C] font-semibold cursor-pointer shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-bold text-[#00367C] flex items-center gap-1.5">
              <Cloud className="w-4 h-4" />
              <span>Dossiers SharePoint (axiangroup.sharepoint.com)</span>
            </div>

            <div>
              <label
                htmlFor="cfg-sp-certs"
                className="block font-semibold text-slate-700 mb-1"
              >
                Dossier SharePoint des certificats
              </label>
              <input
                id="cfg-sp-certs"
                type="url"
                value={sharepointCertificatesUrl}
                onChange={(e) => setSharepointCertificatesUrl(e.target.value)}
                placeholder="https://axiangroup.sharepoint.com/..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-sp-excel"
                className="block font-semibold text-slate-700 mb-1"
              >
                Dossier SharePoint des rapports Excel
              </label>
              <input
                id="cfg-sp-excel"
                type="url"
                value={sharepointExcelReportsUrl}
                onChange={(e) => setSharepointExcelReportsUrl(e.target.value)}
                placeholder="https://axiangroup.sharepoint.com/..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-sp-qr"
                className="block font-semibold text-slate-700 mb-1"
              >
                Dossier SharePoint des QR codes
              </label>
              <input
                id="cfg-sp-qr"
                type="url"
                value={sharepointQrCodesUrl}
                onChange={(e) => setSharepointQrCodesUrl(e.target.value)}
                placeholder="https://axiangroup.sharepoint.com/..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono text-[11px] text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Business Rules & Threshold */}
        <div className="p-4 rounded-xl bg-[#F4F7FC] border border-[#D9E6F7] grid grid-cols-1 md:grid-cols-3 gap-4 items-center text-xs">
          <div>
            <label
              htmlFor="cfg-min-avg"
              className="block font-bold text-[#00367C] mb-1"
            >
              Moyenne minimale requise (%)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="cfg-min-avg"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={minAverageThresholdPct}
                onChange={(e) => setMinAverageThresholdPct(Number(e.target.value))}
                className="w-24 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono font-bold text-[#00367C]"
              />
              <span className="text-[11px] text-slate-600">
                Seuil de génération PDF (défaut : 75 %)
              </span>
            </div>
          </div>

          <label className="flex items-start gap-2 cursor-pointer text-slate-800">
            <input
              type="checkbox"
              checked={autoSaveExcelEnabled}
              onChange={(e) => setAutoSaveExcelEnabled(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#00367C]"
            />
            <span>
              <strong className="block text-[#00367C]">Archivage auto Excel (.xlsx)</strong>
              <span className="text-[11px] text-slate-600">
                Enregistrer automatiquement les exports « Consulter les participants » en local et SharePoint
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2 cursor-pointer text-slate-800">
            <input
              type="checkbox"
              checked={organizeByFormationYear}
              onChange={(e) => setOrganizeByFormationYear(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#00367C]"
            />
            <span>
              <strong className="block text-[#00367C]">Arborescence FORMATIONS / ANNÉE</strong>
              <span className="text-[11px] text-slate-600">
                Ex. FORMATIONS / 2026 / TRAVAIL_EN_HAUTEUR / CERTIFICATS &amp; RAPPORTS EXCEL
              </span>
            </span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/local-folder/bridge-script"
              download="YAS_Sync_Local.cmd"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#00367C] hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5 text-[#00367C]" />
              <span>Télécharger YAS_Sync_Local.cmd (Certificats, Excel &amp; QR)</span>
            </a>

            <button
              type="button"
              disabled={isTestingSp}
              onClick={() => void handleTestSharePoint()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#BFDBFE] bg-[#EBF2FC] text-[#00367C] hover:bg-[#DCE7F9] disabled:opacity-50 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {isTestingSp ? 'Test en cours...' : 'Tester la connexion SharePoint'}
              </span>
            </button>

            <button
              type="button"
              disabled={isCheckingFolders}
              onClick={() => void handleCheckFoldersAccessibility()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <FolderCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                {isCheckingFolders
                  ? 'Vérification...'
                  : 'Vérifier l’accessibilité des dossiers'}
              </span>
            </button>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 text-white shadow-xs cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#FFD100]" />
            <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
          </button>
        </div>
      </form>

      {/* Diagnostic Check Results */}
      {(spTestResult || folderCheckReport) && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
          <h3 className="font-bold text-[#00367C] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            <span>État d’accessibilité des dossiers locaux et SharePoint</span>
          </h3>

          {folderCheckReport && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <div className="font-bold text-slate-800">Pont local Windows</div>
                <div className="mt-1 text-[11px] text-slate-600">
                  {folderCheckReport.bridgeActive
                    ? 'Actif sur http://127.0.0.1:43120 (écriture directe OneDrive active)'
                    : 'Hors ligne — lancez YAS_Sync_Local.cmd pour écrire directement sur D:\\'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <div className="font-bold text-slate-800">Permissions navigateur</div>
                <div className="mt-1 text-[11px] text-slate-600 space-y-0.5">
                  <div>Certificats : {folderCheckReport.browserHandles.certs ? 'Autorisé ✓' : 'Non sélectionné'}</div>
                  <div>Rapports Excel : {folderCheckReport.browserHandles.excel ? 'Autorisé ✓' : 'Non sélectionné'}</div>
                  <div>Fiches QR : {folderCheckReport.browserHandles.qr ? 'Autorisé ✓' : 'Non sélectionné'}</div>
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                <div className="font-bold text-slate-800">Cibles détectées sur le pont</div>
                <div className="mt-1 text-[11px] font-mono text-slate-600 break-all">
                  {folderCheckReport.bridgePaths?.excelTargetPath || 'En attente de connexion'}
                </div>
              </div>
            </div>
          )}

          {spTestResult && (
            <div className="space-y-2 pt-1">
              <div className="font-semibold text-slate-800">{spTestResult.message}</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {spTestResult.checks.map((c) => (
                  <div
                    key={c.label}
                    className={`p-3 rounded-lg border ${
                      c.accessible
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="font-bold flex items-center justify-between gap-2">
                      <span>{c.label}</span>
                      <span>{c.accessible ? 'Accessible ✓' : 'En attente'}</span>
                    </div>
                    <div className="text-[10px] font-mono break-all mt-1 opacity-80">
                      {c.path}
                    </div>
                    <div className="text-[11px] mt-1">{c.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SharePoint QR Links Association Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-sm font-bold text-[#00367C] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#00367C]" />
            <span>Association des liens SharePoint QR Code aux participants</span>
          </h3>
          <p className="text-xs text-slate-600">
            Ré-associez automatiquement les 568 liens SharePoint du fichier officiel ou importez un nouveau fichier <code className="font-mono">.md</code> / <code className="font-mono">.csv</code> sans écraser les URLs saisies manuellement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isImportingMd}
            onClick={() => void handleReimportDefaultSharePointLinks()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FFD100] hover:bg-[#e6bd00] text-[#00367C] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isImportingMd ? 'animate-spin' : ''}`} />
            <span>
              {isImportingMd ? 'Association en cours...' : 'Associer les 568 liens (.md)'}
            </span>
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#00367C] hover:bg-slate-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Importer .md / .csv</span>
            <input
              type="file"
              accept=".md,.txt,.csv"
              onChange={handleUploadCustomLinksFile}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
