import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';
import { CertificateDesignConfig, generateCertificateQrDataUrl, sanitizeFileNameSegment } from '../utils/certificatePdfExporter';
import { ExcelReportTrackingRecord } from '../utils/excelAutoArchive';
import {
  QrZoomModal,
  ServerRegisteredCertificate,
  triggerPngDownload,
} from './CertificateRegistryPanel';

interface CorrespondenceAuditResult {
  total: number;
  verifiedOk: number;
  mismatchedCount: number;
  duplicateCount: number;
  issues: Array<{ certId: string; nomPrenoms: string; matricule: string; issue: string }>;
}

interface CertificatesAndReportsTrackingPanelProps {
  certificates: ServerRegisteredCertificate[];
  excelReports: ExcelReportTrackingRecord[];
  design: CertificateDesignConfig;
  onRefreshAll: () => Promise<void>;
  onRegistryUpdated: (
    certificates: ServerRegisteredCertificate[],
    byId: Record<string, ServerRegisteredCertificate>,
  ) => void;
  onOpenVerifyModal: (certId: string) => void;
}

const SYNC_STATUS_LABELS: Record<
  string,
  { label: string; badgeClass: string }
> = {
  synced: {
    label: 'Synchronisé',
    badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  },
  partial: {
    label: 'Partiel',
    badgeClass: 'bg-sky-50 border-sky-200 text-[#00367C]',
  },
  pending: {
    label: 'En attente',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  error: {
    label: 'Erreur',
    badgeClass: 'bg-rose-50 border-rose-200 text-rose-800',
  },
};

export const CertificatesAndReportsTrackingPanel: React.FC<
  CertificatesAndReportsTrackingPanelProps
> = ({
  certificates,
  excelReports,
  design,
  onRefreshAll,
  onRegistryUpdated,
  onOpenVerifyModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionFilter, setSessionFilter] = useState('ALL');
  const [formationFilter, setFormationFilter] = useState('ALL');
  const [syncFilter, setSyncFilter] = useState<'ALL' | 'synced' | 'partial' | 'pending' | 'error'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrModalCert, setQrModalCert] = useState<ServerRegisteredCertificate | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<CorrespondenceAuditResult | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Excel report inline edit state
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editReportLocalPath, setEditReportLocalPath] = useState('');
  const [editReportSharepointUrl, setEditReportSharepointUrl] = useState('');
  const [editReportNotes, setEditReportNotes] = useState('');
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

  const uniqueSessions = useMemo(
    () =>
      Array.from(new Set(certificates.map((c) => c.sessionId || '').filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, 'fr'),
      ),
    [certificates],
  );

  const uniqueFormations = useMemo(
    () =>
      Array.from(new Set(certificates.map((c) => c.formation).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'fr'),
      ),
    [certificates],
  );

  const filteredCerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return certificates.filter((c) => {
      if (sessionFilter !== 'ALL' && (c.sessionId || '') !== sessionFilter) return false;
      if (formationFilter !== 'ALL' && c.formation !== formationFilter) return false;
      const syncKey = c.syncStatus || 'pending';
      if (syncFilter !== 'ALL' && syncKey !== syncFilter) return false;
      if (!q) return true;
      return (
        c.nomPrenoms.toLowerCase().includes(q) ||
        c.matricule.toLowerCase().includes(q) ||
        c.formation.toLowerCase().includes(q) ||
        (c.sessionId || '').toLowerCase().includes(q) ||
        c.certId.toLowerCase().includes(q) ||
        (c.qrCardFileName || '').toLowerCase().includes(q)
      );
    });
  }, [certificates, searchQuery, sessionFilter, formationFilter, syncFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCerts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleCerts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredCerts.slice(start, start + pageSize);
  }, [filteredCerts, safePage]);

  const stats = useMemo(() => {
    let withSp = 0;
    let verified = 0;
    let synced = 0;
    certificates.forEach((c) => {
      if (c.qrCardSharepointUrl || c.sharepointCertUrl) withSp += 1;
      if (c.correspondenceVerified) verified += 1;
      if (c.syncStatus === 'synced') synced += 1;
    });
    return { total: certificates.length, withSp, verified, synced };
  }, [certificates]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleVerifyCorrespondence = async () => {
    setIsAuditing(true);
    setActionNotice(null);
    try {
      const res = await apiFetch<CorrespondenceAuditResult & { success: boolean }>(
        '/api/certificates/verify-correspondence',
        { method: 'POST' },
      );
      setAuditResult(res);
      await onRefreshAll();
      setActionNotice({
        type:
          res.mismatchedCount === 0 && res.duplicateCount === 0 ? 'success' : 'info',
        message: `Contrôle terminé : ${res.verifiedOk}/${res.total} certificat(s) conforme(s), ${res.mismatchedCount} incohérence(s), ${res.duplicateCount} doublon(s).`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erreur lors du contrôle de correspondance.',
      });
    } finally {
      setIsAuditing(false);
    }
  };

  const handleImportDefaultLinks = async () => {
    setIsImporting(true);
    setActionNotice(null);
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
      setActionNotice({
        type: 'success',
        message: `Association terminée : ${res.matchedCount}/${res.totalParsed} liens SharePoint associés individuellement.`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erreur lors de l’import des liens SharePoint.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleUploadLinksFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = String(evt.target?.result || '');
      if (!text.trim()) return;
      setIsImporting(true);
      setActionNotice(null);
      try {
        const res = await apiFetch<{
          matchedCount: number;
          totalParsed: number;
          certificates: ServerRegisteredCertificate[];
          certificatesById: Record<string, ServerRegisteredCertificate>;
        }>('/api/certificates/import-sharepoint-links', {
          method: 'POST',
          body: JSON.stringify({ markdownText: text, overwriteManualUrl: false }),
        });
        onRegistryUpdated(res.certificates || [], res.certificatesById || {});
        setActionNotice({
          type: 'success',
          message: `${file.name} importé : ${res.matchedCount}/${res.totalParsed} lien(s) associé(s).`,
        });
      } catch (err) {
        setActionNotice({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Impossible d’importer le fichier sélectionné.',
        });
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleExportTrackingExcel = () => {
    if (filteredCerts.length === 0) return;
    const rows = filteredCerts.map((c) => {
      const spLink = c.sharepointCertUrl || c.qrCardSharepointUrl || '';
      const localPath = c.localCertPath || c.qrCardLocalPath || '';
      const syncMeta = SYNC_STATUS_LABELS[c.syncStatus || 'pending'] || SYNC_STATUS_LABELS.pending;
      return {
        Session: c.sessionId || '—',
        'Nom & Prénom': c.nomPrenoms,
        Matricule: c.matricule,
        Formation: c.formation,
        'Date délivrance': c.dateDelivrance,
        Moyenne:
          typeof c.moyenne === 'number'
            ? c.moyenneMax
              ? `${c.moyenne}/${c.moyenneMax}`
              : `${c.moyenne}%`
            : c.resultatEvaluation || '—',
        'Statut certificat': c.certStatus || (c.revoked ? 'Révoqué' : 'Validé'),
        'Chemin local': localPath || '—',
        'Lien SharePoint': spLink || '—',
        'URL QR Code': c.verificationUrl || c.qrCardSharepointUrl || '—',
        'Fichier QR SharePoint': c.qrCardFileName || '—',
        'Statut synchronisation': syncMeta.label,
        'Correspondance vérifiée': c.correspondenceVerified ? 'Oui' : 'À vérifier',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Suivi Certificats & Liens');
    XLSX.writeFile(wb, `Suivi_Certificats_Liens_YAS_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleQuickDownloadQr = async (cert: ServerRegisteredCertificate) => {
    const payload = (cert.verificationUrl || cert.qrCardSharepointUrl || '').trim();
    if (!payload) return;
    const qrDataUrl = await generateCertificateQrDataUrl(payload, design);
    if (!qrDataUrl) return;
    const fname = `QR_${sanitizeFileNameSegment(`${cert.matricule}_${cert.nomPrenoms}`)}.png`;
    triggerPngDownload(qrDataUrl, fname);
  };

  const startEditReport = (rep: ExcelReportTrackingRecord) => {
    setEditingReportId(rep.id);
    setEditReportLocalPath(rep.localPath || '');
    setEditReportSharepointUrl(rep.sharepointUrl || '');
    setEditReportNotes(rep.notes || '');
  };

  const handleSaveReportEdit = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await apiFetch(`/api/excel-reports/${encodeURIComponent(reportId)}`, {
        method: 'PUT',
        body: JSON.stringify({
          localPath: editReportLocalPath,
          sharepointUrl: editReportSharepointUrl,
          notes: editReportNotes,
        }),
      });
      setEditingReportId(null);
      await onRefreshAll();
    } catch (err) {
      setActionNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossible de modifier ce rapport Excel.',
      });
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await apiFetch(`/api/excel-reports/${encodeURIComponent(reportId)}`, {
        method: 'DELETE',
      });
      await onRefreshAll();
    } finally {
      setBusyReportId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            Certificats &amp; fiches suivis
          </div>
          <div className="text-xl font-extrabold font-mono text-[#00367C] mt-1">
            {stats.total}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            Liens SharePoint associés
          </div>
          <div className="text-xl font-extrabold font-mono text-emerald-700 mt-1">
            {stats.withSp}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            Correspondances vérifiées
          </div>
          <div className="text-xl font-extrabold font-mono text-[#00367C] mt-1">
            {stats.verified}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            Rapports Excel générés
          </div>
          <div className="text-xl font-extrabold font-mono text-[#00367C] mt-1">
            {excelReports.length}
          </div>
        </div>
      </div>

      {actionNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : actionNotice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-sky-50 border-sky-200 text-[#00367C]'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="p-1 hover:bg-black/5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Section 1: Tableau de suivi des certificats et des liens */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3 bg-[#F4F7FC]/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#00367C] flex items-center gap-2">
                <Link2 className="w-4 h-4" />
                <span>Tableau de suivi des certificats et des liens ({filteredCerts.length})</span>
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Suivi individuel de chaque participant : moyenne, statut certificat, chemin local, lien SharePoint associé et QR code.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => void handleImportDefaultLinks()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#FFD100] hover:bg-[#e6bd00] text-[#00367C] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isImporting ? 'animate-spin' : ''}`} />
                <span>Associer les 568 liens (.md)</span>
              </button>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#00367C] hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Importer .md / .csv</span>
                <input
                  type="file"
                  accept=".md,.txt,.csv"
                  onChange={handleUploadLinksFile}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                disabled={isAuditing}
                onClick={() => void handleVerifyCorrespondence()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#BFDBFE] bg-white text-[#00367C] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isAuditing ? 'Contrôle...' : 'Vérifier la correspondance'}</span>
              </button>

              <button
                type="button"
                disabled={filteredCerts.length === 0}
                onClick={handleExportTrackingExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-45 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Exporter suivi (.xlsx)</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Rechercher nom, matricule, session, formation, fichier..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>

            <select
              value={sessionFilter}
              onChange={(e) => {
                setSessionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrer par session"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              <option value="ALL">Toutes sessions ({uniqueSessions.length})</option>
              {uniqueSessions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={formationFilter}
              onChange={(e) => {
                setFormationFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrer par formation"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 max-w-[220px]"
            >
              <option value="ALL">Toutes formations ({uniqueFormations.length})</option>
              {uniqueFormations.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <select
              value={syncFilter}
              onChange={(e) => {
                setSyncFilter(e.target.value as typeof syncFilter);
                setPage(1);
              }}
              aria-label="Filtrer par statut de synchronisation"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              <option value="ALL">Tous statuts sync</option>
              <option value="synced">Synchronisé</option>
              <option value="partial">Partiel</option>
              <option value="pending">En attente</option>
              <option value="error">Erreur</option>
            </select>
          </div>

          {auditResult && auditResult.issues.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-bold">
                Anomalies détectées ({auditResult.issues.length}) :
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {auditResult.issues.slice(0, 10).map((it) => (
                  <li key={it.certId}>
                    <strong>{it.nomPrenoms}</strong> ({it.matricule}) : {it.issue}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          {visibleCerts.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Aucun certificat ne correspond à vos filtres.
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left font-semibold">Nom &amp; Prénom</th>
                  <th className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">Matricule</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Formation</th>
                  <th className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">Moyenne</th>
                  <th className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">Statut certificat</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Chemin local</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Lien SharePoint</th>
                  <th className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">QR Code associé</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Synchronisation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleCerts.map((cert) => {
                  const spUrl = (cert.sharepointCertUrl || cert.qrCardSharepointUrl || '').trim();
                  const qrPayload = (cert.verificationUrl || cert.qrCardSharepointUrl || '').trim();
                  const localPath = (cert.localCertPath || cert.qrCardLocalPath || '').trim();
                  const syncMeta =
                    SYNC_STATUS_LABELS[cert.syncStatus || 'pending'] || SYNC_STATUS_LABELS.pending;
                  const moyenneDisplay =
                    typeof cert.moyenne === 'number'
                      ? cert.moyenneMax
                        ? `${cert.moyenne}/${cert.moyenneMax}`
                        : `${cert.moyenne}%`
                      : cert.resultatEvaluation || 'Validé';

                  return (
                    <tr key={cert.certId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 min-w-[180px]">
                        <div className="font-bold text-[#00367C]">{cert.nomPrenoms}</div>
                        <div className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5 mt-0.5">
                          {cert.sessionId && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EBF2FC] text-[#00367C] font-semibold">
                              {cert.sessionId}
                            </span>
                          )}
                          <span>{cert.certId}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-slate-700 whitespace-nowrap">
                        {cert.matricule}
                      </td>
                      <td className="py-2.5 px-2 min-w-[170px]">
                        <div className="font-medium text-slate-800">{cert.formation}</div>
                        <div className="text-[10px] text-slate-500">
                          Délivré : {cert.dateDelivrance}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded font-semibold text-[11px] border ${
                            cert.eligible === false
                              ? 'bg-rose-50 border-rose-200 text-rose-800'
                              : 'bg-sky-50 border-sky-200 text-[#00367C]'
                          }`}
                        >
                          {moyenneDisplay}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            cert.revoked || cert.eligible === false
                              ? 'bg-rose-50 border-rose-200 text-rose-800'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}
                        >
                          {cert.revoked
                            ? 'Révoqué'
                            : cert.certStatus || 'Validé'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 max-w-[180px]">
                        {localPath ? (
                          <div
                            title={localPath}
                            className="text-[11px] font-mono text-slate-700 truncate"
                          >
                            {localPath}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Non archivé en local</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 max-w-[200px]">
                        {spUrl ? (
                          <div className="flex items-center gap-1">
                            <a
                              href={spUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={cert.qrCardFileName || spUrl}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00367C] hover:underline truncate max-w-[155px]"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {cert.qrCardFileName || 'Ouvrir SharePoint'}
                              </span>
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`sp-${cert.certId}`, spUrl)}
                              title="Copier le lien SharePoint"
                              className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                            >
                              {copiedKey === `sp-${cert.certId}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!qrPayload}
                            onClick={() => setQrModalCert(cert)}
                            title={
                              qrPayload
                                ? 'Visualiser le QR code exact'
                                : 'Aucune URL QR associée'
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-[#BFDBFE] bg-[#EBF2FC] text-[#00367C] hover:bg-[#DCE7F9] disabled:opacity-40 cursor-pointer"
                          >
                            <QrCode className="w-3 h-3" />
                            <span>QR</span>
                          </button>
                          <button
                            type="button"
                            disabled={!qrPayload}
                            onClick={() => void handleQuickDownloadQr(cert)}
                            title="Télécharger le QR code (.png)"
                            className="p-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenVerifyModal(cert.certId)}
                            title="Vérifier l’attestation"
                            className="p-1 rounded border border-[#FFD100] bg-[#FFFBEB] text-[#00367C] hover:bg-[#FEF3C7] cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${syncMeta.badgeClass}`}
                          >
                            {syncMeta.label}
                          </span>
                          {cert.correspondenceVerified && (
                            <span className="text-[10px] font-semibold text-emerald-700">
                              Correspondance ✓
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {safePage} / {totalPages} · {filteredCerts.length} ligne(s)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-45 cursor-pointer"
              >
                Précédent
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-45 cursor-pointer"
              >
                Suivant
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Suivi des Rapports Excel générés */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-[#F4F7FC]/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#00367C] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Suivi des Rapports Excel générés ({excelReports.length})</span>
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Historique complet des exports « Consulter les participants » enregistrés automatiquement en local et vers SharePoint.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          {excelReports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Aucun rapport Excel enregistré pour le moment. Utilisez « Exporter Excel (.xlsx) » dans « Consulter les participants » pour générer et archiver automatiquement un rapport.
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="py-2.5 px-3 text-left font-semibold">Nom du rapport</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Formation / Période</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Emplacement local</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Lien SharePoint</th>
                  <th className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">Participants</th>
                  <th className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">Statut</th>
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {excelReports.map((rep) => {
                  const isEditing = editingReportId === rep.id;
                  const syncMeta =
                    SYNC_STATUS_LABELS[rep.syncStatus || 'pending'] || SYNC_STATUS_LABELS.pending;
                  return (
                    <tr key={rep.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#00367C]">
                        {rep.fileName}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-slate-800">{rep.formation}</div>
                        <div className="text-[10px] text-slate-500">
                          {rep.moisLabel} · {rep.year}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 max-w-[200px]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editReportLocalPath}
                            onChange={(e) => setEditReportLocalPath(e.target.value)}
                            placeholder="Chemin local..."
                            className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 rounded"
                          />
                        ) : (
                          <div
                            title={rep.localPath || rep.notes || ''}
                            className="text-[11px] font-mono text-slate-700 truncate"
                          >
                            {rep.localPath || rep.notes || 'Téléchargé navigateur'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 max-w-[200px]">
                        {isEditing ? (
                          <input
                            type="url"
                            value={editReportSharepointUrl}
                            onChange={(e) => setEditReportSharepointUrl(e.target.value)}
                            placeholder="https://axiangroup.sharepoint.com/..."
                            className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 rounded"
                          />
                        ) : rep.sharepointUrl ? (
                          <a
                            href={rep.sharepointUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00367C] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Ouvrir SharePoint</span>
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {rep.sharepointPath || 'Non synchronisé'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center text-[11px] text-slate-600 whitespace-nowrap">
                        {rep.generatedAtDisplay}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-700 whitespace-nowrap">
                        {rep.presentCount}/{rep.participantCount} ({rep.eligibleCount} élig.)
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${syncMeta.badgeClass}`}
                        >
                          {syncMeta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyReportId === rep.id}
                              onClick={() => void handleSaveReportEdit(rep.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded bg-[#00367C] text-white cursor-pointer"
                            >
                              <Save className="w-3 h-3 text-[#FFD100]" />
                              <span>OK</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReportId(null)}
                              className="px-2 py-1 text-[11px] rounded border border-slate-300 text-slate-600 cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditReport(rep)}
                              title="Modifier les chemins/liens du rapport"
                              className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={busyReportId === rep.id}
                              onClick={() => void handleDeleteReport(rep.id)}
                              title="Retirer de l’historique de suivi"
                              className="p-1.5 rounded border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {qrModalCert && (qrModalCert.verificationUrl || qrModalCert.qrCardSharepointUrl) && (
        <QrZoomModal
          title={`QR Code · ${qrModalCert.nomPrenoms}`}
          subtitle={`${qrModalCert.formation} · Réf. ${qrModalCert.reference || qrModalCert.certId}`}
          url={(qrModalCert.verificationUrl || qrModalCert.qrCardSharepointUrl)!}
          matricule={qrModalCert.matricule}
          nomPrenoms={qrModalCert.nomPrenoms}
          design={design}
          onClose={() => setQrModalCert(null)}
        />
      )}
    </div>
  );
};
