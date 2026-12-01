import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Eye, EyeOff, KeyRound, Lock, RotateCcw, Trash2, X } from 'lucide-react';
import {
  ParticipantEntry,
  formatDateRangeFR,
  formatNumberFR,
} from '../data/hse2026Data';

const DEFAULT_ACCESS_CODE = 'HSE';
const RESET_CODE_STORAGE_KEY = 'hse_reset_auth_code_v1';

export function getStoredResetCode(): string {
  try {
    const raw = window.localStorage.getItem(RESET_CODE_STORAGE_KEY);
    if (raw && raw.trim().length > 0) {
      return raw.trim().toUpperCase();
    }
  } catch {
    // Ignore storage read error
  }
  return DEFAULT_ACCESS_CODE;
}

export function setStoredResetCode(nextCode: string): void {
  try {
    const normalized = nextCode.trim().toUpperCase();
    if (normalized) {
      window.localStorage.setItem(RESET_CODE_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage write error
  }
}

export type DeleteHistoryTarget =
  | { mode: 'single'; entry: ParticipantEntry }
  | { mode: 'reset'; count: number }
  | { mode: 'reset_planning'; count: number }
  | { mode: 'clear_planning'; count: number };

interface ConfirmDeleteHistoryModalProps {
  target: DeleteHistoryTarget | null;
  onClose: () => void;
  onConfirmDeleteSingle: (id: string) => void;
  onConfirmResetAll: () => void;
  onConfirmResetPlanning?: () => void;
  onConfirmClearPlanning?: () => void;
}

export const ConfirmDeleteHistoryModal: React.FC<ConfirmDeleteHistoryModalProps> = ({
  target,
  onClose,
  onConfirmDeleteSingle,
  onConfirmResetAll,
  onConfirmResetPlanning,
  onConfirmClearPlanning,
}) => {
  const [authCode, setAuthCode] = useState<string>('');
  const [showCode, setShowCode] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [showChangeCode, setShowChangeCode] = useState<boolean>(false);
  const [newCode, setNewCode] = useState<string>('');
  const [confirmNewCode, setConfirmNewCode] = useState<string>('');
  const [codeChangedMsg, setCodeChangedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setAuthCode('');
      setShowCode(false);
      setError(null);
      setShowChangeCode(false);
      setNewCode('');
      setConfirmNewCode('');
      setCodeChangedMsg(null);
    }
  }, [target]);

  if (!target) return null;

  const isSingle = target.mode === 'single';
  const isHistoryReset = target.mode === 'reset';
  const isPlanningReset = target.mode === 'reset_planning';
  const isPlanningClear = target.mode === 'clear_planning';

  const modalTitle = isSingle
    ? 'Supprimer une session'
    : isHistoryReset
      ? 'Tout réinitialiser (Historique)'
      : isPlanningReset
        ? 'Restaurer le planning type'
        : 'Vider le planning annuel';

  const submitLabel = isSingle
    ? 'Confirmer la suppression'
    : isPlanningClear
      ? 'Confirmer le vidage'
      : 'Confirmer la réinitialisation';

  const activeRequiredCode = getStoredResetCode();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authCode.trim().toUpperCase() !== activeRequiredCode) {
      setError(
        "Code d'autorisation invalide. Saisissez le code requis pour confirmer cette action.",
      );
      return;
    }

    if (target.mode === 'single') {
      onConfirmDeleteSingle(target.entry.id);
    } else if (target.mode === 'reset') {
      onConfirmResetAll();
    } else if (target.mode === 'reset_planning') {
      onConfirmResetPlanning?.();
    } else if (target.mode === 'clear_planning') {
      onConfirmClearPlanning?.();
    }
    onClose();
  };

  const handleUpdateCode = () => {
    if (authCode.trim().toUpperCase() !== activeRequiredCode) {
      setError("Saisissez d'abord le code actuel valide ci-dessus avant de définir un nouveau code.");
      return;
    }
    const cleaned = newCode.trim().toUpperCase();
    if (cleaned.length < 3) {
      setError('Le nouveau code doit contenir au moins 3 caractères.');
      return;
    }
    if (cleaned !== confirmNewCode.trim().toUpperCase()) {
      setError('La confirmation du nouveau code ne correspond pas.');
      return;
    }
    setStoredResetCode(cleaned);
    setAuthCode(cleaned);
    setNewCode('');
    setConfirmNewCode('');
    setShowChangeCode(false);
    setError(null);
    setCodeChangedMsg('Code de réinitialisation mis à jour avec succès.');
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-history-title"
    >
      <div className="bg-white border border-slate-200 border-t-[3px] border-t-rose-600 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-rose-50/50 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-rose-700 shrink-0" />
            <div>
              <h2
                id="confirm-delete-history-title"
                className="text-base font-semibold text-[#0B1F3A]"
              >
                {modalTitle}
              </h2>
              <p className="text-xs text-slate-500">
                Action protégée par code de sécurité
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md transition-colors"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {target.mode === 'single' ? (
            <div className="p-3.5 bg-[#F4F7FC] border border-[#D6E4F7] rounded-md text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[#003B82]">
                  {target.entry.moduleCode} ·{' '}
                  {formatDateRangeFR(target.entry.dateFormation, target.entry.dateFin)}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                    target.entry.type === 'interne'
                      ? 'border-[#BFDBFE] bg-[#EBF2FC] text-[#003B82]'
                      : 'border-[#FDE68A] bg-[#FEF3C7] text-[#8A5A00]'
                  }`}
                >
                  {target.entry.type === 'interne' ? 'INTERNE' : 'AXU'}
                </span>
              </div>
              <div className="font-medium text-[#0B1F3A]">{target.entry.intituleFormation}</div>
              <div className="text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {target.entry.lieuFormation && <span>{target.entry.lieuFormation} ·</span>}
                <span className="font-mono tabular-nums">
                  {formatNumberFR(target.entry.participants)} présent
                  {target.entry.participants > 1 ? 's' : ''}
                </span>
                <span>·</span>
                <span className="font-mono tabular-nums">
                  {formatNumberFR(target.entry.absentCount)} absent
                  {target.entry.absentCount > 1 ? 's' : ''}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {isHistoryReset && (
                  <>
                    Cette action restaurera l’historique par défaut et supprimera les éventuels
                    ajouts manuels ({formatNumberFR(target.count)} session
                    {target.count > 1 ? 's' : ''} actuellement).
                  </>
                )}
                {isPlanningReset && (
                  <>
                    Cette action restaurera le planning type par défaut et remplacera les{' '}
                    {formatNumberFR(target.count)} ligne{target.count > 1 ? 's' : ''} actuelle
                    {target.count > 1 ? 's' : ''} du calendrier.
                  </>
                )}
                {isPlanningClear && (
                  <>
                    Cette action effacera toutes les {formatNumberFR(target.count)} ligne
                    {target.count > 1 ? 's' : ''} du calendrier annuel et des trajets.
                  </>
                )}
              </p>
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Veuillez saisir le code de sécurité pour confirmer{' '}
            {isSingle
              ? 'la suppression de cette session.'
              : isPlanningClear
                ? 'le vidage du planning.'
                : 'la réinitialisation.'}
          </p>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
              {error}
            </div>
          )}

          {codeChangedMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800 flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" />
              {codeChangedMsg}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="delete-history-auth-code"
                className="block text-xs font-medium text-slate-700"
              >
                Code de réinitialisation / suppression
              </label>
              {!isSingle && (
                <button
                  type="button"
                  onClick={() => {
                    setShowChangeCode((v) => !v);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#003B82] hover:text-[#002B61]"
                >
                  <KeyRound className="w-3 h-3" />
                  {showChangeCode ? 'Annuler modification' : 'Personnaliser le code'}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="delete-history-auth-code"
                type={showCode ? 'text' : 'password'}
                value={authCode}
                autoFocus
                onChange={(e) => {
                  setAuthCode(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Saisir le code"
                autoComplete="off"
                className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md pl-3 pr-9 py-2.5 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-rose-600"
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showCode ? 'Masquer le code' : 'Afficher le code'}
              >
                {showCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {showChangeCode && !isSingle && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
              <div className="text-[11px] font-semibold text-[#0B1F3A]">
                Définir un nouveau code de réinitialisation
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="Nouveau code (min. 3 car.)"
                  autoComplete="new-password"
                  className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 placeholder:text-slate-400"
                />
                <input
                  type="password"
                  value={confirmNewCode}
                  onChange={(e) => setConfirmNewCode(e.target.value)}
                  placeholder="Confirmer le code"
                  autoComplete="new-password"
                  className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 placeholder:text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={handleUpdateCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
              >
                <KeyRound className="w-3 h-3 text-[#FFD100]" />
                Enregistrer le nouveau code
              </button>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-rose-700 text-white rounded-md hover:bg-rose-800 transition-colors"
            >
              {isSingle ? (
                <Trash2 className="w-3.5 h-3.5" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
