import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderCheck,
  FolderOpen,
  HardDriveDownload,
  Link2,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import {
  CERT_HANDLE_KEY,
  FileSystemDirectoryHandleWithPerms,
  isRunningInsideIframe,
  pickLocalDirectoryHandle,
  saveDirectoryHandleToDb,
  supportsDirectoryPicker,
  verifyDirectoryHandlePermission,
} from '../utils/localFolderStorage';

export interface LocalFolderSyncRecord {
  certId: string;
  nomPrenoms: string;
  matricule: string;
  sessionId: string;
  formation: string;
  fileName: string;
  localRelativePath: string;
  savedAt: string;
  savedAtDisplay: string;
  method: 'fs_access_api' | 'local_windows_bridge';
  status: 'synced' | 'error';
  error?: string;
}

export interface LocalFolderStatusResponse {
  targetPath: string;
  autoSyncEnabled: boolean;
  groupBySessionFolder: boolean;
  syncRecords: Record<string, LocalFolderSyncRecord>;
}

interface LocalFolderSyncPanelProps {
  title?: string;
  defaultTargetPath?: string;
  apiBasePath?: string;
  handleStorageKey?: string;
  unitLabel?: string;
  autoSyncLabel?: string;
  syncAllButtonLabel?: string;
  defaultGroupBySessionFolder?: boolean;
  status: LocalFolderStatusResponse | null;
  dirHandle: FileSystemDirectoryHandleWithPerms | null;
  dirPermissionGranted: boolean;
  bridgeActive: boolean;
  bridgeTargetPath?: string;
  totalParticipantsCount: number;
  selectedCount: number;
  isSyncing: boolean;
  syncProgress: { current: number; total: number } | null;
  syncNotice: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDirectoryHandleChanged: (
    handle: FileSystemDirectoryHandleWithPerms | null,
    granted: boolean,
  ) => void;
  onRefreshBridge: () => Promise<boolean>;
  onRefreshStatus: () => Promise<void>;
  onSyncAllLocal: () => void;
  onSyncSelectedLocal: () => void;
}

export const LocalFolderSyncPanel: React.FC<LocalFolderSyncPanelProps> = ({
  title = 'Enregistrement automatique sur dossier local Windows / OneDrive',
  defaultTargetPath = 'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - CERTIFICAT',
  apiBasePath = '/api/local-folder',
  handleStorageKey = CERT_HANDLE_KEY,
  unitLabel = 'certificat(s)',
  autoSyncLabel = 'Enregistrer automatiquement dans le dossier local à chaque génération',
  syncAllButtonLabel,
  defaultGroupBySessionFolder = true,
  status,
  dirHandle,
  dirPermissionGranted,
  bridgeActive,
  bridgeTargetPath,
  totalParticipantsCount,
  selectedCount,
  isSyncing,
  syncProgress,
  syncNotice,
  onDirectoryHandleChanged,
  onRefreshBridge,
  onRefreshStatus,
  onSyncAllLocal,
  onSyncSelectedLocal,
}) => {
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [iframeBlockedPicker, setIframeBlockedPicker] = useState(false);
  const [downloadingScript, setDownloadingScript] = useState(false);

  const configuredPath = status?.targetPath || defaultTargetPath;
  const insideIframe = isRunningInsideIframe();
  const hasConnectedDestination = bridgeActive || (Boolean(dirHandle) && dirPermissionGranted);

  useEffect(() => {
    if (status?.targetPath && !editingPath) {
      setPathDraft(status.targetPath);
    }
  }, [status?.targetPath, editingPath]);

  const handleToggleSetting = async (
    patch: Partial<{ autoSyncEnabled: boolean; groupBySessionFolder: boolean }>,
  ) => {
    setSavingConfig(true);
    setLocalError(null);
    try {
      await apiFetch(`${apiBasePath}/config`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await onRefreshStatus();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erreur configuration dossier local.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveTargetPath = async () => {
    if (!pathDraft.trim()) return;
    setSavingConfig(true);
    setLocalError(null);
    try {
      await apiFetch(`${apiBasePath}/config`, {
        method: 'PUT',
        body: JSON.stringify({ targetPath: pathDraft.trim() }),
      });
      setEditingPath(false);
      await onRefreshStatus();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Chemin invalide.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(configuredPath);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleAuthorizeBrowserFolder = async () => {
    setLocalError(null);
    setIframeBlockedPicker(false);
    try {
      if (dirHandle && !dirPermissionGranted) {
        const granted = await verifyDirectoryHandlePermission(dirHandle, true);
        onDirectoryHandleChanged(dirHandle, granted);
        if (granted) return;
      }
      const handle = await pickLocalDirectoryHandle(handleStorageKey);
      const granted = await verifyDirectoryHandlePermission(handle, true);
      onDirectoryHandleChanged(handle, granted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.toLowerCase().includes('sub frame') ||
        msg.toLowerCase().includes('iframe') ||
        msg.toLowerCase().includes('security') ||
        insideIframe
      ) {
        setIframeBlockedPicker(true);
        setLocalError(
          'Dans cet aperçu intégré, le navigateur bloque le sélecteur de dossier. Ouvrez l’application en plein écran ou utilisez le connecteur Windows local ci-dessous.',
        );
      } else if (!msg.toLowerCase().includes('abort')) {
        setLocalError(msg);
      }
    }
  };

  const handleResetFolderHandle = async () => {
    await saveDirectoryHandleToDb(null, handleStorageKey);
    onDirectoryHandleChanged(null, false);
  };

  const handleDownloadWindowsBridge = async () => {
    setDownloadingScript(true);
    setLocalError(null);
    try {
      const resp = await fetch(`${apiBasePath}/bridge-script`, {
        method: 'GET',
        credentials: 'include',
        headers: (() => {
          const h: Record<string, string> = {};
          try {
            const tok = window.sessionStorage.getItem('hse_yas_session_fallback_token');
            if (tok) h.Authorization = `Bearer ${tok}`;
          } catch {
            // ignore
          }
          return h;
        })(),
      });
      if (!resp.ok) {
        throw new Error(`Erreur téléchargement script (HTTP ${resp.status})`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'YAS_Sync_Local.cmd';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Erreur téléchargement connecteur local.');
    } finally {
      setDownloadingScript(false);
    }
  };

  const syncedCountTotal = status
    ? Object.values(status.syncRecords || {}).filter((r) => r.status === 'synced').length
    : 0;

  return (
    <div className="bg-white rounded-xl border border-[#BFDBFE] p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <HardDriveDownload className="w-4 h-4 text-[#00367C]" />
            <h2 className="text-xs font-bold text-[#00367C]">{title}</h2>
            {bridgeActive ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                Pont local Windows actif
              </span>
            ) : dirHandle && dirPermissionGranted ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                <FolderCheck className="w-3 h-3" />
                Dossier autorisé ({dirHandle.name})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                <AlertCircle className="w-3 h-3" />
                {dirHandle
                  ? 'Permission dossier à réactiver'
                  : 'Dossier local à autoriser'}
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
            <span>Dossier cible :</span>
            <code className="font-mono text-[#00367C] font-semibold break-all">
              {bridgeActive && bridgeTargetPath ? bridgeTargetPath : configuredPath}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyPath()}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border border-slate-200 bg-slate-50 text-[#00367C] hover:bg-slate-100 cursor-pointer"
              title="Copier le chemin Windows exact"
            >
              {copiedPath ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5" />}
              <span>{copiedPath ? 'Copié' : 'Copier'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEditingPath((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <Link2 className="w-3 h-3" />
            <span>{editingPath ? 'Fermer' : 'Modifier chemin'}</span>
          </button>

          {supportsDirectoryPicker() && (
            <button
              type="button"
              onClick={() => void handleAuthorizeBrowserFolder()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-md bg-[#00367C] text-white hover:bg-[#00285E] cursor-pointer"
            >
              <FolderOpen className="w-3 h-3 text-[#FFD100]" />
              <span>
                {dirHandle && !dirPermissionGranted
                  ? `Réactiver (${dirHandle.name})`
                  : dirHandle
                    ? 'Changer dossier'
                    : 'Autoriser dossier local'}
              </span>
            </button>
          )}

          {dirHandle && (
            <button
              type="button"
              onClick={() => void handleResetFolderHandle()}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 text-slate-500 hover:text-rose-700 cursor-pointer"
            >
              <span>Dissocier</span>
            </button>
          )}
        </div>
      </div>

      {editingPath && (
        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
          <label className="block text-[11px] font-medium text-slate-700">
            Chemin complet du dossier local Windows / OneDrive
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={pathDraft}
              onChange={(e) => setPathDraft(e.target.value)}
              className="flex-1 text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              placeholder={defaultTargetPath}
            />
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveTargetPath()}
              className="px-3 py-1.5 text-xs font-semibold bg-[#00367C] text-white rounded-md hover:bg-[#00285E] cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </div>
      )}

      {!hasConnectedDestination && (
        <div className="p-2.5 rounded-lg bg-[#F4F7FC] border border-[#D9E6F7] text-[11px] text-slate-700 space-y-2">
          <div className="font-semibold text-[#00367C]">
            Choisissez l’un des deux modes pour enregistrer directement dans votre dossier Windows :
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingScript}
              onClick={() => void handleDownloadWindowsBridge()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-md bg-[#FFD100] hover:bg-[#e6bd00] text-[#00367C] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {downloadingScript
                  ? 'Téléchargement...'
                  : 'Télécharger le connecteur Windows (YAS_Sync_Local.cmd)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void onRefreshBridge()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C] hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Détecter pont local</span>
            </button>
            {(insideIframe || iframeBlockedPicker) && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-white border border-[#BFDBFE] text-[#00367C] hover:bg-blue-50"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Ouvrir en plein écran (Chrome/Edge)</span>
              </a>
            )}
          </div>
          <p className="text-[10.5px] text-slate-600 leading-relaxed">
            Double-cliquez sur <code className="font-mono text-[#00367C]">YAS_Sync_Local.cmd</code> sur votre PC pour déposer automatiquement les PDF dans <code className="font-mono text-[#00367C]">{configuredPath}</code> (sans aucune demande de confirmation par fichier). Vous pouvez aussi ouvrir l’application en plein écran pour sélectionner le dossier directement dans Chrome/Edge.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-700">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            disabled={savingConfig}
            checked={Boolean(status?.autoSyncEnabled ?? true)}
            onChange={(e) => void handleToggleSetting({ autoSyncEnabled: e.target.checked })}
            className="rounded border-slate-300 text-[#00367C]"
          />
          <span>{autoSyncLabel}</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            disabled={savingConfig}
            checked={Boolean(status?.groupBySessionFolder ?? defaultGroupBySessionFolder)}
            onChange={(e) => void handleToggleSetting({ groupBySessionFolder: e.target.checked })}
            className="rounded border-slate-300 text-[#00367C]"
          />
          <span>Classer par sous-dossier de session</span>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <FolderOpen className="w-3.5 h-3.5 text-[#00367C]" />
          <span>
            <strong>{syncedCountTotal}</strong> {unitLabel} enregistré(s) dans le dossier local
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onSyncSelectedLocal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#BFDBFE] bg-[#F4F7FC] text-[#00367C] hover:bg-[#EBF2FC] disabled:opacity-50 cursor-pointer"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              <span>Enregistrer sélection ({selectedCount})</span>
            </button>
          )}
          <button
            type="button"
            disabled={isSyncing || totalParticipantsCount === 0}
            onClick={onSyncAllLocal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 text-white shadow-xs cursor-pointer"
          >
            {isSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 text-[#FFD100] animate-spin" />
            ) : (
              <HardDriveDownload className="w-3.5 h-3.5 text-[#FFD100]" />
            )}
            <span>
              {syncProgress
                ? `Enregistrement local ${syncProgress.current}/${syncProgress.total}...`
                : syncAllButtonLabel ||
                  `Enregistrer tous dans le dossier local (${totalParticipantsCount})`}
            </span>
          </button>
        </div>
      </div>

      {syncProgress && syncProgress.total > 0 && (
        <div className="p-2.5 rounded-lg bg-[#F4F7FC] border border-[#BFDBFE] space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#00367C]">
            <span>Enregistrement des PDF dans le dossier local en cours...</span>
            <span className="font-mono">
              {syncProgress.current} / {syncProgress.total}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#00367C] transition-all duration-150"
              style={{
                width: `${Math.min(100, Math.round((syncProgress.current / syncProgress.total) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {(localError || syncNotice) && (
        <div
          className={`p-2.5 rounded-lg border text-[11px] font-medium ${
            localError || syncNotice?.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : syncNotice?.type === 'info'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {localError || syncNotice?.message}
        </div>
      )}
    </div>
  );
};
