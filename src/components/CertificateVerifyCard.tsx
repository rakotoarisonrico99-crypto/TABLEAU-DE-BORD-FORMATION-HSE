import React, { useState } from 'react';
import { AlertTriangle, Download, ExternalLink, ShieldAlert, X } from 'lucide-react';
import {
  buildVerificationCardPdf,
  buildVerificationCardPdfFilename,
  loadYasLogoDataUriBrowser,
} from '../utils/verificationCardPdf';

export interface CertificateVerifyCardProps {
  nomPrenoms: string;
  matricule?: string;
  formation: string;
  dateFormation?: string;
  dateDelivrance: string;
  dateExpiration: string;
  numeroCertificat?: string;
  organisme?: string;
  sharepointUrl?: string;
  isRevoked?: boolean;
  revokedAt?: string;
  revokedReason?: string;
  isNotFound?: boolean;
  notFoundMessage?: string;
  onClose?: () => void;
}

export function isFrenchDateExpiredClient(frDate: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(frDate.trim());
  if (!m) return false;
  const expiry = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 23, 59, 59);
  return expiry.getTime() < Date.now();
}

export const CertificateVerifyCard: React.FC<CertificateVerifyCardProps> = ({
  nomPrenoms,
  matricule,
  formation,
  dateFormation,
  dateDelivrance,
  dateExpiration,
  numeroCertificat,
  organisme = 'YAS',
  sharepointUrl,
  isRevoked = false,
  revokedAt,
  revokedReason,
  isNotFound = false,
  notFoundMessage,
  onClose,
}) => {
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const isExpired = !isNotFound && !isRevoked && isFrenchDateExpiredClient(dateExpiration);
  const isValid = !isNotFound && !isRevoked && !isExpired;
  const canDownloadPdf = !isNotFound && !isRevoked;

  const handleDownloadVerificationPdf = async () => {
    if (!canDownloadPdf) return;
    setIsDownloadingPdf(true);
    setPdfError(null);
    try {
      const logoDataUri = await loadYasLogoDataUriBrowser();
      const doc = buildVerificationCardPdf({
        nomPrenoms,
        matricule,
        formation,
        dateFormation,
        dateDelivrance,
        dateExpiration,
        reference: numeroCertificat || 'QHSSES-FRM-021',
        organisme,
        logoDataUri,
      });
      const filename = buildVerificationCardPdfFilename(matricule, nomPrenoms);
      doc.save(filename);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le PDF de l’attestation.',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div
      className="relative bg-white w-full max-w-[420px] rounded-2xl overflow-hidden shadow-2xl border border-[#D9E6F7]"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Yellow L-corner accents matching the official reference model */}
      <div className="absolute top-3 left-3 w-11 h-11 border-t-[3.5px] border-l-[3.5px] border-[#FFD100] pointer-events-none" />
      <div className="absolute bottom-3 right-3 w-11 h-11 border-b-[3.5px] border-r-[3.5px] border-[#FFD100] pointer-events-none" />

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l’aperçu QR"
          className="absolute top-3 right-3 z-10 p-1.5 rounded-lg text-slate-400 hover:text-[#00367C] hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="px-6 pt-7 pb-6 text-center">
        <img
          src="/assets/aistudio/image_e9907d29.png"
          alt="Logo YAS"
          className="w-16 h-auto mx-auto mb-2.5 object-contain"
        />
        <h3 className="text-[19px] font-extrabold italic tracking-wide text-[#00367C]">
          ATTESTATION DE FORMATION
        </h3>
        <p className="text-xs font-semibold text-[#5E99D1] mt-0.5">
          Vérification officielle · Yas Madagascar
        </p>

        {isNotFound ? (
          <div className="mt-5 space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide border bg-rose-50 border-rose-200 text-rose-800">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              <span>CERTIFICAT INTROUVABLE</span>
            </div>

            <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-4 text-left space-y-2">
              <div className="flex items-start gap-2.5 text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wide">
                    Certificat introuvable ou référence incorrecte
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    {notFoundMessage ||
                      'Aucune attestation officielle YAS Madagascar ne correspond à cette référence.'}
                  </p>
                  {numeroCertificat && (
                    <p className="text-[11px] font-mono font-bold text-rose-900 pt-1">
                      Référence vérifiée : {numeroCertificat}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div
              className={`my-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide border ${
                isValid
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isValid ? 'bg-emerald-600' : 'bg-red-700'
                }`}
              />
              <span>
                {isRevoked
                  ? 'ATTESTATION RÉVOQUÉE'
                  : isExpired
                    ? 'ATTESTATION EXPIRÉE'
                    : 'ATTESTATION VALIDE'}
              </span>
            </div>

            {isRevoked && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-left flex items-start gap-2 text-xs text-rose-900">
                <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Certificat révoqué par l’administration</div>
                  {revokedReason && <div className="text-[11px] text-rose-800">{revokedReason}</div>}
                  {revokedAt && (
                    <div className="text-[10px] text-rose-700 mt-0.5">Date : {revokedAt}</div>
                  )}
                </div>
              </div>
            )}

            <div className="bg-[#F4F7FC] border border-[#D9E6F7] rounded-xl px-4 py-3 text-left divide-y divide-[#E2ECF8]">
              <div className="pb-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                  Nom &amp; Prénoms du participant
                </div>
                <div className="text-[14px] font-bold text-[#00367C] mt-0.5 break-words">
                  {nomPrenoms}
                </div>
              </div>
              <div className="py-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                  Matricule
                </div>
                <div className="text-[14px] font-bold text-[#00367C] mt-0.5 font-mono">
                  {matricule || 'Non renseigné'}
                </div>
              </div>
              <div className="py-2">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                  Intitulé de la formation
                </div>
                <div className="text-[14px] font-bold italic uppercase text-[#5E99D1] mt-0.5 break-words">
                  {formation}
                </div>
              </div>
              {dateFormation && dateFormation !== '-' && (
                <div className="py-2">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                    Date de formation
                  </div>
                  <div className="text-[14px] font-bold text-[#00367C] mt-0.5">
                    {dateFormation}
                  </div>
                </div>
              )}
              <div className="py-2 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                    Date de délivrance
                  </div>
                  <div className="text-[14px] font-bold text-[#00367C] mt-0.5">
                    {dateDelivrance}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                    Date d’expiration
                  </div>
                  <div className="text-[14px] font-bold text-[#00367C] mt-0.5">
                    {dateExpiration}
                  </div>
                </div>
              </div>
              <div className="pt-2 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                    Référence du certificat
                  </div>
                  <div className="text-[12px] font-bold text-[#00367C] mt-0.5 font-mono break-all">
                    {numeroCertificat || 'QHSSES-FRM-021'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#5E99D1]">
                    Organisme émetteur
                  </div>
                  <div className="text-[14px] font-bold text-[#00367C] mt-0.5">
                    {organisme}
                  </div>
                </div>
              </div>
            </div>

            {canDownloadPdf && (
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  disabled={isDownloadingPdf}
                  onClick={() => void handleDownloadVerificationPdf()}
                  className="w-full py-2.5 px-4 bg-[#00367C] hover:bg-[#00285E] disabled:opacity-60 text-white text-xs font-extrabold tracking-wide rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#FFD100]" />
                  <span>
                    {isDownloadingPdf ? 'GÉNÉRATION DU PDF...' : 'TÉLÉCHARGER EN PDF'}
                  </span>
                </button>
                {sharepointUrl && (
                  <a
                    href={sharepointUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 px-4 bg-[#F4F7FC] hover:bg-[#E6EEF9] border border-[#BFD3EE] text-[#00367C] text-xs font-bold tracking-wide rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#00367C]" />
                    <span>OUVRIR SUR SHAREPOINT</span>
                  </a>
                )}
                {pdfError && (
                  <p className="text-[11px] text-rose-700 font-semibold mt-1.5">{pdfError}</p>
                )}
              </div>
            )}
          </>
        )}

        <div className="mt-4 text-[11px] text-[#4A6B94] leading-snug">
          <strong className="text-[#00367C]">Direction QHSSES · Yas Madagascar</strong>
          <br />
          Référence documentaire : QHSSES-FRM-021
        </div>
      </div>
    </div>
  );
};
