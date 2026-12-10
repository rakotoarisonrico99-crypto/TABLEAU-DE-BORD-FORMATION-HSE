import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FolderOpen,
  Link2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';

export interface SharePointSyncRecord {
  certId: string;
  nomPrenoms: string;
  matricule: string;
  sessionId: string;
  formation: string;
  fileName: string;
  sharepointPath: string;
  webUrl?: string;
  syncedAt: string;
  syncedAtDisplay: string;
  method: 'microsoft_graph' | 'power_automate';
  status: 'synced' | 'error';
  error?: string;
}

export interface SharePointStatusResponse {
  target: {
    sharepointUrl: string;
    host: string;
    sitePath: string;
    libraryName: string;
    folderPath: string;
  };
  autoSyncEnabled: boolean;
  groupBySessionFolder: boolean;
  oauthConfigured: boolean;
  webhookConfigured: boolean;
  graphConnected: boolean;
  connected: boolean;
  connectionMode: 'microsoft_graph' | 'power_automate' | 'unconfigured';
  accountEmail: string | null;
  accountName: string | null;
  connectedAt: string | null;
  redirectUri: string;
  syncRecords: Record<string, SharePointSyncRecord>;
}

interface SharePointSyncPanelProps {
  status: SharePointStatusResponse | null;
  totalParticipantsCount: number;
  selectedCount: number;
  isSyncing: boolean;
  syncProgress: { current: number; total: number } | null;
  syncNotice: { type: 'success' | 'error' | 'info'; message: string } | null;
  onRefreshStatus: () => Promise<void>;
  onSyncAllRegistered: () => void;
  onSyncSelected: () => void;
}

export const SharePointSyncPanel: React.FC<SharePointSyncPanelProps> = ({
  status,
  totalParticipantsCount,
  selectedCount,
  isSyncing,
  syncProgress,
  syncNotice,
  onRefreshStatus,
  onSyncAllRegistered,
  onSyncSelected,
}) => {
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (status?.target?.sharepointUrl && !editingUrl) {
      setUrlDraft(status.target.sharepointUrl);
    }
  }, [status?.target?.sharepointUrl, editingUrl]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost') &&
        origin !== window.location.origin
      ) {
        return;
      }
      if (event.data?.type === 'SHAREPOINT_OAUTH_SUCCESS') {
        setOauthNotice(
          `Compte Microsoft 365 connecté : ${event.data.accountEmail || event.data.accountName || 'OK'}`,
        );
        void onRefreshStatus();
      } else if (event.data?.type === 'SHAREPOINT_OAUTH_ERROR') {
        setOauthNotice(`Échec connexion Microsoft 365 : ${event.data.error || 'Refusé'}`);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onRefreshStatus]);

  const handleToggleSetting = async (
    patch: Partial<{ autoSyncEnabled: boolean; groupBySessionFolder: boolean }>,
  ) => {
    setSavingConfig(true);
    try {
      await apiFetch('/api/sharepoint/config', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await onRefreshStatus();
    } catch (err) {
      setOauthNotice(err instanceof Error ? err.message : 'Erreur configuration SharePoint.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveTargetUrl = async () => {
    if (!urlDraft.trim()) return;
    setSavingConfig(true);
    setOauthNotice(null);
    try {
      await apiFetch('/api/sharepoint/config', {
        method: 'PUT',
        body: JSON.stringify({ sharepointUrl: urlDraft.trim() }),
      });
      setEditingUrl(false);
      await onRefreshStatus();
    } catch (err) {
      setOauthNotice(err instanceof Error ? err.message : 'URL SharePoint invalide.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleConnectMicrosoft = async () => {
    setOauthNotice(null);
    try {
      const res = await apiFetch<{ url: string }>('/api/sharepoint/oauth/url');
      const popup = window.open(res.url, 'sharepoint_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setOauthNotice(
          'Fenêtre bloquée par le navigateur. Autorisez les popups pour connecter Microsoft 365.',
        );
      }
    } catch (err) {
      setOauthNotice(
        err instanceof Error ? err.message : 'Impossible d’ouvrir la connexion Microsoft 365.',
      );
    }
  };

  const handleDisconnectMicrosoft = async () => {
    setSavingConfig(true);
    try {
      await apiFetch('/api/sharepoint/oauth/disconnect', { method: 'POST' });
      setOauthNotice('Compte Microsoft 365 déconnecté.');
      await onRefreshStatus();
    } finally {
      setSavingConfig(false);
    }
  };

  const syncedCountTotal = status
    ? Object.values(status.syncRecords || {}).filter((r) => r.status === 'synced').length
    : 0;

  return (
    <div className="bg-white rounded-xl border border-[#BFDBFE] p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <CloudUpload className="w-4 h-4 text-[#00367C]" />
            <h2 className="text-xs font-bold text-[#00367C]">
              Archivage automatique SharePoint · HSSES-TELMA
            </h2>
            {status?.connected ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                {status.connectionMode === 'microsoft_graph'
                  ? `Connecté (${status.accountEmail || 'Microsoft 365'})`
                  : 'Connecteur Power Automate actif'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                <AlertCircle className="w-3 h-3" />
                {status?.oauthConfigured
                  ? 'Connexion Microsoft 365 requise'
                  : 'Connecteur serveur à activer'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 mt-1 break-all">
            Dossier cible :{' '}
            <span className="font-mono text-[#00367C] font-semibold">
              {status?.target.host || 'axiangroup.sharepoint.com'}
              {status?.target.sitePath || '/sites/HSSES-TELMA'}/
              {status?.target.folderPath ||
                '05-Resources and competencies/5.2-Competencies/5.2.4-Enregistrement/CERTIFICAT'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {status?.target?.sharepointUrl && (
            <a
              href={status.target.sharepointUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[#BFDBFE] bg-[#F4F7FC] text-[#00367C] hover:bg-[#EBF2FC]"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Ouvrir SharePoint</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => setEditingUrl((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <Link2 className="w-3 h-3" />
            <span>{editingUrl ? 'Fermer' : 'Lien cible'}</span>
          </button>
          {status?.oauthConfigured && !status.graphConnected && (
            <button
              type="button"
              onClick={() => void handleConnectMicrosoft()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-md bg-[#00367C] text-white hover:bg-[#00285E] cursor-pointer"
            >
              <span>Connecter Microsoft 365</span>
            </button>
          )}
          {status?.graphConnected && (
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleDisconnectMicrosoft()}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 text-slate-600 hover:text-rose-700 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Déconnecter</span>
            </button>
          )}
        </div>
      </div>

      {editingUrl && (
        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
          <label className="block text-[11px] font-medium text-slate-700">
            Lien complet du dossier SharePoint cible
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              className="flex-1 text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
              placeholder="https://axiangroup.sharepoint.com/sites/..."
            />
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveTargetUrl()}
              className="px-3 py-1.5 text-xs font-semibold bg-[#00367C] text-white rounded-md hover:bg-[#00285E] cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </div>
      )}

      {!status?.connected && (
        <div className="p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-amber-900 space-y-1">
          <p className="font-semibold">
            Autorisation requise pour écrire directement dans axiangroup.sharepoint.com :
          </p>
          <p className="leading-relaxed">
            Configurez soit une application Microsoft Entra ID (variables{' '}
            <code className="font-mono">SHAREPOINT_CLIENT_ID</code> &amp;{' '}
            <code className="font-mono">SHAREPOINT_CLIENT_SECRET</code> avec redirection{' '}
            <code className="font-mono break-all">{status?.redirectUri || '/api/sharepoint/oauth/callback'}</code>
            ), soit un flux Power Automate (<code className="font-mono">SHAREPOINT_WEBHOOK_URL</code>) qui dépose automatiquement chaque PDF dans ce dossier.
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
          <span>Enregistrer automatiquement sur SharePoint à chaque génération</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            disabled={savingConfig}
            checked={Boolean(status?.groupBySessionFolder ?? true)}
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
            <strong>{syncedCountTotal}</strong> certificat(s) synchronisé(s) sur SharePoint
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onSyncSelected}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#BFDBFE] bg-[#F4F7FC] text-[#00367C] hover:bg-[#EBF2FC] disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Synchroniser sélection ({selectedCount})</span>
            </button>
          )}
          <button
            type="button"
            disabled={isSyncing || totalParticipantsCount === 0}
            onClick={onSyncAllRegistered}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 text-white shadow-xs cursor-pointer"
          >
            {isSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 text-[#FFD100] animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5 text-[#FFD100]" />
            )}
            <span>
              {syncProgress
                ? `Envoi SharePoint ${syncProgress.current}/${syncProgress.total}...`
                : `Enregistrer tous les certificats (${totalParticipantsCount})`}
            </span>
          </button>
        </div>
      </div>

      {(oauthNotice || syncNotice) && (
        <div
          className={`p-2.5 rounded-lg border text-[11px] font-medium ${
            syncNotice?.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : syncNotice?.type === 'info'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {syncNotice?.message || oauthNotice}
        </div>
      )}
    </div>
  );
};
