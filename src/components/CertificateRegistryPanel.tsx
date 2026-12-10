import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CertificateDesignConfig,
  generateCertificateQrDataUrl,
  sanitizeFileNameSegment,
  validateManualVerificationUrl,
} from '../utils/certificatePdfExporter';
import {
  buildVerificationCardPdf,
  buildVerificationCardPdfFilename,
  loadYasLogoDataUriBrowser,
} from '../utils/verificationCardPdf';
import { isFrenchDateExpiredClient } from './CertificateVerifyCard';
import { apiFetch } from '../utils/apiClient';

export interface ServerRegisteredCertificate {
  certId: string;
  fingerprint: string;
  nomPrenoms: string;
  matricule: string;
  fonction?: string;
  sessionId?: string;
  formation: string;
  dateFormation: string;
  dateDelivrance: string;
  dateExpiration: string;
  reference: string;
  referenceDocumentaire: string;
  organisme: string;
  lieu: string;
  verificationUrl?: string;
  moyenne?: number;
  moyenneMax?: number;
  minAverageRequired?: number;
  resultatEvaluation?: string;
  eligible?: boolean;
  certStatus?: string;
  localCertPath?: string;
  sharepointCertUrl?: string;
  qrCardFileName?: string;
  qrCardFolder?: string;
  qrCardLocalPath?: string;
  qrCardSharepointUrl?: string;
  syncStatus?: string;
  correspondenceVerified?: boolean;
  revoked?: boolean;
  revokedAt?: string;
  revokedReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

interface QrZoomModalProps {
  title: string;
  subtitle: string;
  url: string;
  matricule?: string;
  nomPrenoms: string;
  design: CertificateDesignConfig;
  onClose: () => void;
}

export const QrZoomModal: React.FC<QrZoomModalProps> = ({
  title,
  subtitle,
  url,
  matricule,
  nomPrenoms,
  design,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [regenMsg, setRegenMsg] = useState<string | null>(null);

  const renderQr = async () => {
    const img = await generateCertificateQrDataUrl(url, design);
    if (img) setQrDataUrl(img);
  };

  useEffect(() => {
    void renderQr();
  }, [url, design.navyHex, design.yellowHex]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleRegenerate = async () => {
    await renderQr();
    setRegenMsg('QR code régénéré à partir de l’URL exacte.');
    setTimeout(() => setRegenMsg(null), 2500);
  };

  const qrFilename = `QR_${sanitizeFileNameSegment(
    matricule && matricule !== 'Non renseigné' ? `${matricule}_${nomPrenoms}` : nomPrenoms,
  )}.png`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#00367C]/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-[#D9E6F7] shadow-2xl max-w-md w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#F4F7FC] border-b border-[#D9E6F7] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#00367C] flex items-center gap-2">
              <QrCode className="w-4 h-4" />
              <span>{title}</span>
            </h3>
            <p className="text-[11px] text-slate-600">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le QR code"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#00367C] hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-center">
          {qrDataUrl ? (
            <div className="inline-block p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
              <img
                src={qrDataUrl}
                alt={`QR Code de ${nomPrenoms}`}
                className="w-56 h-56 object-contain mx-auto"
              />
            </div>
          ) : (
            <div className="py-12 text-xs text-slate-500">Génération du QR code...</div>
          )}

          <div className="text-left bg-[#F4F7FC] border border-[#D9E6F7] rounded-xl p-3 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#5E99D1]">
              URL exacte encodée dans le QR code
            </div>
            <div className="text-xs font-mono text-[#00367C] break-all select-all">{url}</div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C] hover:bg-slate-50 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copié' : 'Copier l’URL'}</span>
              </button>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C] hover:bg-slate-50"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Ouvrir le lien</span>
              </a>
            </div>
          </div>

          {regenMsg && (
            <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1.5 px-3">
              {regenMsg}
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleRegenerate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#00367C] hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Régénérer</span>
            </button>
            {qrDataUrl && (
              <button
                type="button"
                onClick={() => triggerPngDownload(qrDataUrl, qrFilename)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#FFD100]" />
                <span>Télécharger QR (.png)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ManualCertificateModalProps {
  initialCert: ServerRegisteredCertificate | null;
  defaultFormation: string;
  defaultLieu: string;
  onClose: () => void;
  onSaved: (cert: ServerRegisteredCertificate) => void;
}

export const ManualCertificateModal: React.FC<ManualCertificateModalProps> = ({
  initialCert,
  defaultFormation,
  defaultLieu,
  onClose,
  onSaved,
}) => {
  const isEditing = Boolean(initialCert);
  const [nomPrenoms, setNomPrenoms] = useState(initialCert?.nomPrenoms || '');
  const [matricule, setMatricule] = useState(initialCert?.matricule || '');
  const [fonction, setFonction] = useState(initialCert?.fonction || '');
  const [sessionId, setSessionId] = useState(initialCert?.sessionId || '');
  const [formation, setFormation] = useState(initialCert?.formation || defaultFormation);
  const [dateFormation, setDateFormation] = useState(
    initialCert?.dateFormation || '16/10/2026',
  );
  const [dateDelivrance, setDateDelivrance] = useState(
    initialCert?.dateDelivrance || '16/10/2026',
  );
  const [dateExpiration, setDateExpiration] = useState(
    initialCert?.dateExpiration || '16/10/2028',
  );
  const [reference, setReference] = useState(initialCert?.reference || '');
  const [lieu, setLieu] = useState(initialCert?.lieu || defaultLieu || 'Yas Madagascar');
  const [verificationUrl, setVerificationUrl] = useState(initialCert?.verificationUrl || '');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!nomPrenoms.trim()) {
      setErrorMsg('Le nom et prénoms du collaborateur sont obligatoires.');
      return;
    }
    if (!formation.trim()) {
      setErrorMsg('L’intitulé de la formation est obligatoire.');
      return;
    }
    const urlCheck = validateManualVerificationUrl(verificationUrl);
    if (!urlCheck.valid) {
      setErrorMsg(urlCheck.error || 'Lien URL de vérification invalide.');
      return;
    }

    setIsSaving(true);
    try {
      if (isEditing && initialCert) {
        const res = await apiFetch<{
          success: boolean;
          certificate: ServerRegisteredCertificate;
        }>(`/api/certificates/${encodeURIComponent(initialCert.certId)}`, {
          method: 'PUT',
          body: JSON.stringify({
            nomPrenoms: nomPrenoms.trim(),
            matricule: matricule.trim() || 'Non renseigné',
            fonction: fonction.trim() || undefined,
            sessionId: sessionId.trim() || undefined,
            formation: formation.trim(),
            dateFormation: dateFormation.trim() || dateDelivrance.trim(),
            dateDelivrance: dateDelivrance.trim(),
            dateExpiration: dateExpiration.trim(),
            reference: reference.trim() || initialCert.certId,
            lieu: lieu.trim() || 'Yas Madagascar',
            verificationUrl: urlCheck.trimmed,
          }),
        });
        onSaved(res.certificate);
      } else {
        const res = await apiFetch<{
          success: boolean;
          certificates: ServerRegisteredCertificate[];
        }>('/api/certificates/register', {
          method: 'POST',
          body: JSON.stringify({
            certificates: [
              {
                nomPrenoms: nomPrenoms.trim(),
                matricule: matricule.trim() || 'Non renseigné',
                fonction: fonction.trim() || undefined,
                sessionId: sessionId.trim() || undefined,
                formation: formation.trim(),
                dateFormation: dateFormation.trim() || dateDelivrance.trim(),
                dateDelivrance: dateDelivrance.trim(),
                dateExpiration: dateExpiration.trim(),
                reference: reference.trim(),
                lieu: lieu.trim() || 'Yas Madagascar',
                verificationUrl: urlCheck.trimmed,
              },
            ],
          }),
        });
        if (res.certificates?.[0]) {
          onSaved(res.certificates[0]);
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du certificat.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#F4F7FC] border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#00367C]">
              {isEditing ? 'Modifier le certificat enregistré' : 'Créer un nouveau certificat'}
            </h3>
            <p className="text-[11px] text-slate-600">
              L’URL saisie manuellement est conservée telle quelle pour la génération du QR code.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nom &amp; Prénoms *
              </label>
              <input
                type="text"
                required
                value={nomPrenoms}
                onChange={(e) => setNomPrenoms(e.target.value)}
                placeholder="Ex. ANDRIAMANANTENA Orlando"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Matricule</label>
              <input
                type="text"
                value={matricule}
                onChange={(e) => setMatricule(e.target.value)}
                placeholder="Ex. 225084"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Fonction</label>
              <input
                type="text"
                value={fonction}
                onChange={(e) => setFonction(e.target.value)}
                placeholder="Ex. Technicien O&M"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Code session</label>
              <input
                type="text"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                placeholder="Ex. S001"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Intitulé de la formation *
              </label>
              <input
                type="text"
                required
                value={formation}
                onChange={(e) => setFormation(e.target.value)}
                placeholder="Ex. TRAVAIL EN HAUTEUR"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lieu</label>
              <input
                type="text"
                value={lieu}
                onChange={(e) => setLieu(e.target.value)}
                placeholder="Yas Madagascar"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date de formation</label>
              <input
                type="text"
                value={dateFormation}
                onChange={(e) => setDateFormation(e.target.value)}
                placeholder="16/10/2026"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date de délivrance *</label>
              <input
                type="text"
                required
                value={dateDelivrance}
                onChange={(e) => setDateDelivrance(e.target.value)}
                placeholder="16/10/2026"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date d’expiration *</label>
              <input
                type="text"
                required
                value={dateExpiration}
                onChange={(e) => setDateExpiration(e.target.value)}
                placeholder="16/10/2028"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Référence</label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optionnel"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900 font-mono"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F4F7FC] border border-[#BFDBFE] space-y-2">
            <label className="block text-xs font-extrabold text-[#00367C] uppercase tracking-wide">
              LIEN URL DE VÉRIFICATION DU CERTIFICAT *
            </label>
            <input
              type="url"
              required
              value={verificationUrl}
              onChange={(e) => setVerificationUrl(e.target.value)}
              placeholder="Collez ou saisissez manuellement l’adresse https://..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!verificationUrl.trim()}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(verificationUrl.trim());
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C] disabled:opacity-45 cursor-pointer"
              >
                {copiedUrl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUrl ? 'Copié' : 'Copier le lien'}</span>
              </button>
              {validateManualVerificationUrl(verificationUrl).valid && (
                <a
                  href={verificationUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C]"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Ouvrir le lien</span>
                </a>
              )}
            </div>
            <p className="text-[11px] text-slate-600">
              L’application conserve exactement cette adresse URL telle que saisie et l’encode sans modification dans le QR code.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#FFD100]" />
              <span>{isSaving ? 'Enregistrement...' : 'Enregistrer le certificat'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CertificateRegistryPanelProps {
  certificates: ServerRegisteredCertificate[];
  design: CertificateDesignConfig;
  defaultFormation: string;
  defaultLieu: string;
  onRefresh: () => Promise<void>;
  onOpenVerifyModal: (certId: string) => void;
}

export const CertificateRegistryPanel: React.FC<CertificateRegistryPanelProps> = ({
  certificates,
  design,
  defaultFormation,
  defaultLieu,
  onRefresh,
  onOpenVerifyModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'with_url' | 'missing_url' | 'revoked'>('all');
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [rowStatus, setRowStatus] = useState<
    Record<string, { type: 'success' | 'error' | 'info'; message: string }>
  >({});
  const [busyCertId, setBusyCertId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrModalCert, setQrModalCert] = useState<ServerRegisteredCertificate | null>(null);
  const [editModalCert, setEditModalCert] = useState<ServerRegisteredCertificate | null | 'new'>(null);

  useEffect(() => {
    setUrlDrafts((prev) => {
      const next = { ...prev };
      certificates.forEach((c) => {
        if (next[c.certId] === undefined) {
          next[c.certId] = c.verificationUrl || '';
        }
      });
      return next;
    });
  }, [certificates]);

  const filteredCertificates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return certificates.filter((c) => {
      if (statusFilter === 'with_url' && !c.verificationUrl) return false;
      if (statusFilter === 'missing_url' && Boolean(c.verificationUrl)) return false;
      if (statusFilter === 'revoked' && !c.revoked) return false;
      if (!q) return true;
      return (
        c.nomPrenoms.toLowerCase().includes(q) ||
        c.matricule.toLowerCase().includes(q) ||
        c.certId.toLowerCase().includes(q) ||
        (c.reference || '').toLowerCase().includes(q) ||
        c.formation.toLowerCase().includes(q)
      );
    });
  }, [certificates, searchQuery, statusFilter]);

  const handleSaveRowUrl = async (cert: ServerRegisteredCertificate) => {
    const draft = (urlDrafts[cert.certId] ?? cert.verificationUrl ?? '').trim();
    const check = validateManualVerificationUrl(draft);
    if (!check.valid) {
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: { type: 'error', message: check.error || 'URL invalide.' },
      }));
      return;
    }
    setBusyCertId(cert.certId);
    try {
      await apiFetch(`/api/certificates/${encodeURIComponent(cert.certId)}`, {
        method: 'PUT',
        body: JSON.stringify({ verificationUrl: check.trimmed }),
      });
      await onRefresh();
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: {
          type: 'success',
          message: 'Lien URL enregistré et QR code synchronisé.',
        },
      }));
    } catch (err) {
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: {
          type: 'error',
          message: err instanceof Error ? err.message : 'Erreur sauvegarde.',
        },
      }));
    } finally {
      setBusyCertId(null);
    }
  };

  const handleCheckRowUrl = async (cert: ServerRegisteredCertificate) => {
    const targetUrl = (urlDrafts[cert.certId] ?? cert.verificationUrl ?? '').trim();
    const check = validateManualVerificationUrl(targetUrl);
    if (!check.valid) {
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: { type: 'error', message: check.error || 'URL invalide.' },
      }));
      return;
    }
    setBusyCertId(cert.certId);
    try {
      const res = await apiFetch<{ reachable: boolean; message: string }>(
        '/api/certificates/check-url',
        {
          method: 'POST',
          body: JSON.stringify({ url: check.trimmed }),
        },
      );
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: {
          type: res.reachable ? 'success' : 'info',
          message: res.message,
        },
      }));
    } catch (err) {
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: {
          type: 'error',
          message: err instanceof Error ? err.message : 'Erreur test URL.',
        },
      }));
    } finally {
      setBusyCertId(null);
    }
  };

  const handleToggleRevoke = async (cert: ServerRegisteredCertificate) => {
    const nextRevoked = !cert.revoked;
    setBusyCertId(cert.certId);
    try {
      await apiFetch(`/api/certificates/${encodeURIComponent(cert.certId)}/revoke`, {
        method: 'POST',
        body: JSON.stringify({
          revoked: nextRevoked,
          reason: nextRevoked ? 'Révoqué depuis le registre administrateur' : undefined,
        }),
      });
      await onRefresh();
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: {
          type: nextRevoked ? 'info' : 'success',
          message: nextRevoked ? 'Certificat révoqué.' : 'Certificat réactivé.',
        },
      }));
    } catch (err) {
      setRowStatus((prev) => ({
        ...prev,
        [cert.certId]: {
          type: 'error',
          message: err instanceof Error ? err.message : 'Erreur changement de statut.',
        },
      }));
    } finally {
      setBusyCertId(null);
    }
  };

  const handleDownloadVerificationCardPdf = async (cert: ServerRegisteredCertificate) => {
    if (cert.revoked) return;
    setBusyCertId(cert.certId);
    try {
      const logoDataUri = await loadYasLogoDataUriBrowser();
      const doc = buildVerificationCardPdf({
        nomPrenoms: cert.nomPrenoms,
        matricule: cert.matricule,
        formation: cert.formation,
        dateFormation: cert.dateFormation,
        dateDelivrance: cert.dateDelivrance,
        dateExpiration: cert.dateExpiration,
        reference: cert.reference || cert.certId,
        organisme: cert.organisme || 'YAS',
        logoDataUri,
      });
      doc.save(buildVerificationCardPdfFilename(cert.matricule, cert.nomPrenoms));
    } finally {
      setBusyCertId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#00367C] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Registre &amp; Administration des Certificats ({certificates.length})</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Gérez individuellement le lien URL manuel, le QR code synchronisé, le téléchargement PDF et la révocation de chaque certificat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => setEditModalCert('new')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              <span>Nouveau certificat</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par nom, matricule, référence ou formation..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
            {(
              [
                ['all', 'Tous'],
                ['with_url', 'Avec URL'],
                ['missing_url', 'Sans URL'],
                ['revoked', 'Révoqués'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  statusFilter === key
                    ? 'bg-white text-[#00367C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[#F4F7FC] border border-[#D9E6F7] text-[11px] text-slate-600 leading-relaxed">
          <strong className="text-[#00367C]">Rappel sécurité &amp; hébergement :</strong> Les dossiers SharePoint internes restent privés et ne sont jamais exposés par le QR code. Pour qu’un téléphone ouvre automatiquement la fiche officielle YAS au scan, l’URL saisie manuellement doit pointer vers une page hébergée accessible (par exemple <code className="font-mono text-[#00367C]">https://votre-domaine/verify?c=RÉFÉRENCE</code>).
        </div>
      </div>

      {filteredCertificates.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          Aucun certificat ne correspond à ce filtre. Créez un nouveau certificat ou sélectionnez un participant dans l’éditeur.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCertificates.map((cert) => {
            const isExpired = !cert.revoked && isFrenchDateExpiredClient(cert.dateExpiration);
            const currentDraft = urlDrafts[cert.certId] ?? cert.verificationUrl ?? '';
            const savedUrl = (cert.verificationUrl || '').trim();
            const isBusy = busyCertId === cert.certId;
            const feedback = rowStatus[cert.certId];

            return (
              <div
                key={cert.certId}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#00367C]">{cert.nomPrenoms}</span>
                      <span className="text-xs font-mono text-slate-600">
                        Matricule : {cert.matricule}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          cert.revoked
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : isExpired
                              ? 'bg-red-50 border-red-200 text-red-800'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            cert.revoked || isExpired ? 'bg-red-600' : 'bg-emerald-600'
                          }`}
                        />
                        {cert.revoked
                          ? 'ATTESTATION RÉVOQUÉE'
                          : isExpired
                            ? 'ATTESTATION EXPIRÉE'
                            : 'ATTESTATION VALIDE'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-[#5E99D1]">{cert.formation}</span>
                      <span>·</span>
                      <span>Délivré : {cert.dateDelivrance}</span>
                      <span>·</span>
                      <span>Expire : {cert.dateExpiration}</span>
                      <span>·</span>
                      <span className="font-mono text-[11px] text-[#00367C]">
                        Réf. : {cert.reference || cert.certId}
                      </span>
                      {(cert.qrCardSharepointUrl || cert.sharepointCertUrl) && (
                        <>
                          <span>·</span>
                          <a
                            href={cert.qrCardSharepointUrl || cert.sharepointCertUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>SharePoint associé</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!savedUrl}
                      onClick={() => setQrModalCert(cert)}
                      title={
                        savedUrl
                          ? 'Visualiser, télécharger ou régénérer le QR code'
                          : 'Saisissez et enregistrez le lien URL avant de générer le QR code'
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#BFDBFE] bg-[#EBF2FC] text-[#00367C] hover:bg-[#DCE7F9] disabled:opacity-45 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR Code</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenVerifyModal(cert.certId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#FFD100] bg-[#FFFBEB] text-[#00367C] hover:bg-[#FEF3C7] cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Vérifier</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(cert.revoked) || isBusy}
                      onClick={() => void handleDownloadVerificationCardPdf(cert)}
                      title="Télécharger la fiche officielle de vérification au format PDF vectoriel"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-[#00367C] hover:bg-[#00285E] disabled:opacity-45 text-white cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#FFD100]" />
                      <span>PDF Fiche</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditModalCert(cert)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleRevoke(cert)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                        cert.revoked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                      }`}
                    >
                      {cert.revoked ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Réactiver</span>
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5" />
                          <span>Révoquer</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Inline Manual URL row editor (§1, §2, §6) */}
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5E99D1]">
                    LIEN URL DE VÉRIFICATION DU CERTIFICAT *
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="url"
                      value={currentDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUrlDrafts((prev) => ({ ...prev, [cert.certId]: val }));
                      }}
                      placeholder="Saisissez manuellement l’URL exacte (https://...)"
                      className="flex-1 min-w-[260px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveRowUrl(cert)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 text-white cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#FFD100]" />
                      <span>Enregistrer</span>
                    </button>
                    <button
                      type="button"
                      disabled={!currentDraft.trim()}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(currentDraft.trim());
                          setCopiedId(cert.certId);
                          setTimeout(() => setCopiedId(null), 1800);
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#00367C] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                    >
                      {copiedId === cert.certId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === cert.certId ? 'Copié' : 'Copier'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!currentDraft.trim() || isBusy}
                      onClick={() => void handleCheckRowUrl(cert)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Tester</span>
                    </button>
                    {validateManualVerificationUrl(currentDraft).valid && (
                      <a
                        href={currentDraft.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#00367C] hover:bg-slate-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Ouvrir</span>
                      </a>
                    )}
                  </div>
                  {!savedUrl && !feedback && (
                    <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Veuillez saisir et enregistrer le « LIEN URL DE VÉRIFICATION DU CERTIFICAT » avant de générer le QR code.
                      </span>
                    </p>
                  )}
                  {feedback && (
                    <p
                      className={`text-[11px] font-semibold flex items-center gap-1 ${
                        feedback.type === 'success'
                          ? 'text-emerald-700'
                          : feedback.type === 'error'
                            ? 'text-rose-700'
                            : 'text-amber-800'
                      }`}
                    >
                      {feedback.type === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{feedback.message}</span>
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qrModalCert && qrModalCert.verificationUrl && (
        <QrZoomModal
          title={`QR Code · ${qrModalCert.nomPrenoms}`}
          subtitle={`${qrModalCert.formation} · Réf. ${qrModalCert.reference || qrModalCert.certId}`}
          url={qrModalCert.verificationUrl}
          matricule={qrModalCert.matricule}
          nomPrenoms={qrModalCert.nomPrenoms}
          design={design}
          onClose={() => setQrModalCert(null)}
        />
      )}

      {editModalCert && (
        <ManualCertificateModal
          initialCert={editModalCert === 'new' ? null : editModalCert}
          defaultFormation={defaultFormation}
          defaultLieu={defaultLieu}
          onClose={() => setEditModalCert(null)}
          onSaved={() => {
            setEditModalCert(null);
            void onRefresh();
          }}
        />
      )}
    </div>
  );
};
