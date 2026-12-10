import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { CertificateVerifyCard } from './CertificateVerifyCard';
import { apiFetch } from '../utils/apiClient';

export interface VerifiedCertificateData {
  certId: string;
  nomPrenoms: string;
  matricule: string;
  formation: string;
  dateFormation: string;
  dateDelivrance: string;
  dateExpiration: string;
  reference: string;
  referenceDocumentaire: string;
  statutValidite: string;
  isExpired: boolean;
  isRevoked?: boolean;
  revokedAt?: string;
  revokedReason?: string;
  organisme: string;
  lieu: string;
  sharepointCertUrl?: string;
  qrCardSharepointUrl?: string;
}

interface VerifyPageClientProps {
  certId: string;
  onClose?: () => void;
}

export const VerifyPageClient: React.FC<VerifyPageClientProps> = ({
  certId,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notFoundState, setNotFoundState] = useState<string | null>(null);
  const [verifiedData, setVerifiedData] = useState<VerifiedCertificateData | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setErrorMsg('Veuillez saisir le mot de passe de vérification.');
      return;
    }
    setErrorMsg(null);
    setNotFoundState(null);
    setIsVerifying(true);
    try {
      const res = await apiFetch<{ verified: boolean; certificate: VerifiedCertificateData }>(
        '/api/certificates/verify',
        {
          method: 'POST',
          body: JSON.stringify({ certId, password }),
        },
      );
      if (res.verified && res.certificate) {
        setVerifiedData(res.certificate);
      } else {
        setErrorMsg('Accès refusé.');
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Mot de passe incorrect ou certificat introuvable.';
      if (
        message.toLowerCase().includes('introuvable') ||
        message.toLowerCase().includes('absente') ||
        message.toLowerCase().includes('404')
      ) {
        setNotFoundState(message);
      } else {
        setErrorMsg(message);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  if (notFoundState) {
    return (
      <CertificateVerifyCard
        nomPrenoms=""
        formation=""
        dateDelivrance=""
        dateExpiration=""
        numeroCertificat={certId}
        isNotFound
        notFoundMessage={notFoundState}
        onClose={onClose}
      />
    );
  }

  if (verifiedData) {
    return (
      <CertificateVerifyCard
        nomPrenoms={verifiedData.nomPrenoms}
        matricule={verifiedData.matricule}
        formation={verifiedData.formation}
        dateFormation={verifiedData.dateFormation}
        dateDelivrance={verifiedData.dateDelivrance}
        dateExpiration={verifiedData.dateExpiration}
        numeroCertificat={verifiedData.reference || verifiedData.certId}
        organisme={verifiedData.organisme || 'YAS'}
        sharepointUrl={verifiedData.sharepointCertUrl || verifiedData.qrCardSharepointUrl}
        isRevoked={Boolean(verifiedData.isRevoked)}
        revokedAt={verifiedData.revokedAt}
        revokedReason={verifiedData.revokedReason}
        onClose={onClose}
      />
    );
  }

  return (
    <div
      className="relative bg-white w-full max-w-[420px] rounded-2xl overflow-hidden shadow-2xl border border-[#D9E6F7]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="absolute top-3 left-3 w-11 h-11 border-t-[3.5px] border-l-[3.5px] border-[#FFD100] pointer-events-none" />
      <div className="absolute bottom-3 right-3 w-11 h-11 border-b-[3.5px] border-r-[3.5px] border-[#FFD100] pointer-events-none" />

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la vérification QR"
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

        {certId && (
          <div className="mt-3 text-[#00367C] font-mono text-[11px] font-bold inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5E99D1]" />
            <span>Réf. : {certId}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mt-4 bg-[#F4F7FC] border border-[#D9E6F7] rounded-xl p-4 text-left space-y-3"
        >
          <div>
            <label
              htmlFor="qr-verify-pwd"
              className="block text-xs font-bold text-[#00367C] mb-1"
            >
              Mot de passe de vérification
            </label>
            <p className="text-[11px] text-[#4A6B94] mb-2">
              Saisissez le mot de passe d’accès pour déverrouiller les informations protégées de ce certificat.
            </p>
            <div className="relative">
              <input
                id="qr-verify-pwd"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Saisissez le mot de passe..."
                autoFocus
                className="w-full px-3 py-2 pr-9 text-sm bg-white border border-slate-300 rounded-lg text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#00367C]/25 focus:border-[#00367C]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isVerifying}
            className="w-full py-2.5 px-4 bg-[#00367C] hover:bg-[#00285E] disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#FFD100]" />
            <span>
              {isVerifying ? 'Vérification en cours...' : 'Vérifier et afficher l’attestation'}
            </span>
          </button>
        </form>

        <div className="mt-4 text-[11px] text-[#4A6B94] leading-snug">
          <strong className="text-[#00367C]">Direction QHSSES · Yas Madagascar</strong>
          <br />
          Référence documentaire : QHSSES-FRM-021
        </div>
      </div>
    </div>
  );
};
