import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock, RotateCcw, Trash2, X } from 'lucide-react';
import {
  ParticipantEntry,
  formatDateRangeFR,
  formatNumberFR,
} from '../data/hse2026Data';

const ACCESS_CODE = 'HSE';

export type DeleteHistoryTarget =
  | { mode: 'single'; entry: ParticipantEntry }
  | { mode: 'reset'; count: number };

interface ConfirmDeleteHistoryModalProps {
  target: DeleteHistoryTarget | null;
  onClose: () => void;
  onConfirmDeleteSingle: (id: string) => void;
  onConfirmResetAll: () => void;
}

export const ConfirmDeleteHistoryModal: React.FC<ConfirmDeleteHistoryModalProps> = ({
  target,
  onClose,
  onConfirmDeleteSingle,
  onConfirmResetAll,
}) => {
  const [authCode, setAuthCode] = useState<string>('');
  const [showCode, setShowCode] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setAuthCode('');
      setShowCode(false);
      setError(null);
    }
  }, [target]);

  if (!target) return null;

  const isReset = target.mode === 'reset';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authCode.trim().toUpperCase() !== ACCESS_CODE) {
      setError(
        "Code d'autorisation invalide. Saisissez le code requis pour confirmer la suppression.",
      );
      return;
    }

    if (target.mode === 'single') {
      onConfirmDeleteSingle(target.entry.id);
    } else {
      onConfirmResetAll();
    }
    onClose();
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
                {isReset ? 'Réinitialiser l’historique' : 'Supprimer une session'}
              </h2>
              <p className="text-xs text-slate-500">
                Suppression protégée par code d’autorisation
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
                Cette action restaurera l’historique par défaut et supprimera les éventuels ajouts
                manuels ({formatNumberFR(target.count)} session{target.count > 1 ? 's' : ''} actuellement).
              </p>
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Veuillez saisir le code d’autorisation pour confirmer{' '}
            {isReset ? 'la réinitialisation de l’historique.' : 'la suppression de cette session.'}
          </p>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="delete-history-auth-code"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Code d’autorisation
            </label>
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
              {isReset ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              {isReset ? 'Confirmer la réinitialisation' : 'Confirmer la suppression'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
