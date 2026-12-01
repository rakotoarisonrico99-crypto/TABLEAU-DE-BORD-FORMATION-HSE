import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Lock, RotateCcw, Unlock, X } from 'lucide-react';
import {
  MODULES_DATA,
  ModuleCode,
  ModuleRecord,
  ParticipantEntry,
  formatNumberFR,
} from '../data/hse2026Data';

const ACCESS_CODE = 'HSE';

interface EditAxuModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialModuleCode: ModuleCode;
  modules: ModuleRecord[];
  entries: ParticipantEntry[];
  axuOverrides: Partial<Record<ModuleCode, number>>;
  onSaveAxu: (moduleCode: ModuleCode, newAxu: number) => void;
  onResetAxu: () => void;
}

export const EditAxuModal: React.FC<EditAxuModalProps> = ({
  isOpen,
  onClose,
  initialModuleCode,
  modules,
  entries,
  axuOverrides,
  onSaveAxu,
  onResetAxu,
}) => {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [moduleCode, setModuleCode] = useState<ModuleCode>(initialModuleCode);
  const [axuVal, setAxuVal] = useState<string>('');
  const [authCode, setAuthCode] = useState<string>('');
  const [showCode, setShowCode] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsUnlocked(false);
      setModuleCode(initialModuleCode);
      const targetMod = modules.find((m) => m.code === initialModuleCode) ?? modules[0];
      setAxuVal(String(targetMod.realiseAxu));
      setAuthCode('');
      setShowCode(false);
      setError(null);
    }
  }, [isOpen, initialModuleCode, modules]);

  if (!isOpen) return null;

  const activeModule = modules.find((m) => m.code === moduleCode) ?? modules[0];
  const baseModule = MODULES_DATA.find((m) => m.code === moduleCode);
  const computedAxuFromSessions =
    (baseModule?.realiseAxu ?? 0) +
    entries
      .filter((e) => e.moduleCode === moduleCode && e.type === 'axu')
      .reduce((acc, e) => acc + e.participants, 0);

  const parsedAxu = Number.parseInt(axuVal, 10);
  const validAxu =
    Number.isFinite(parsedAxu) && parsedAxu >= 0 ? parsedAxu : activeModule.realiseAxu;

  const projectedAxuPct =
    activeModule.objectif > 0 ? (validAxu / activeModule.objectif) * 100 : 0;
  const projectedTotal = activeModule.realiseInterne + validAxu;
  const projectedGlobalPct =
    activeModule.objectif > 0 ? (projectedTotal / activeModule.objectif) * 100 : 0;
  const projectedDiff = activeModule.objectif - projectedTotal;
  const hasOverrides = Object.keys(axuOverrides).length > 0;

  const handleModuleChange = (nextCode: ModuleCode) => {
    setModuleCode(nextCode);
    const mod = modules.find((m) => m.code === nextCode);
    if (mod) {
      setAxuVal(String(mod.realiseAxu));
    }
    setError(null);
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authCode.trim().toUpperCase() !== ACCESS_CODE) {
      setError(
        "Code d'autorisation invalide. Saisissez le code requis pour déverrouiller la modification.",
      );
      return;
    }
    setError(null);
    setIsUnlocked(true);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) return;

    if (!Number.isFinite(parsedAxu) || parsedAxu < 0) {
      setError('La réalisation AXU doit être un nombre entier positif ou nul.');
      return;
    }

    onSaveAxu(moduleCode, parsedAxu);
    onClose();
  };

  const handleResetAll = () => {
    if (!isUnlocked) return;
    onResetAxu();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-axu-title"
    >
      <div className="bg-white border border-slate-200 border-t-[3px] border-t-[#FFD100] rounded-lg w-full max-w-lg shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-[#F4F7FC]/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {isUnlocked ? (
              <Unlock className="w-4 h-4 text-[#B47B00] shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-[#003B82] shrink-0" />
            )}
            <div>
              <h2 id="edit-axu-title" className="text-base font-semibold text-[#0B1F3A]">
                Modifier la réalisation AXU
              </h2>
              <p className="text-xs text-slate-500">
                {isUnlocked
                  ? 'Accès autorisé · Ajustez le nombre de participants formés via AXU'
                  : 'Modification protégée par code d’autorisation'}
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

        {/* Step 1: Code gate */}
        {!isUnlocked ? (
          <form onSubmit={handleUnlockSubmit} className="p-6 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Veuillez saisir le code d’autorisation avant de pouvoir modifier la réalisation AXU d’un module.
            </p>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="axu-auth-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                Code d’autorisation
              </label>
              <div className="relative">
                <input
                  id="axu-auth-code"
                  type={showCode ? 'text' : 'password'}
                  value={authCode}
                  autoFocus
                  onChange={(e) => {
                    setAuthCode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Saisir le code"
                  autoComplete="off"
                  className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md pl-3 pr-9 py-2.5 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
              >
                <Unlock className="w-3.5 h-3.5 text-[#FFD100]" />
                Déverrouiller
              </button>
            </div>
          </form>
        ) : (
          /* Step 2: Unlocked edit form */
          <form onSubmit={handleSaveSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="axu-module" className="block text-xs font-medium text-slate-700 mb-1.5">
                Module de formation
              </label>
              <select
                id="axu-module"
                value={moduleCode}
                onChange={(e) => handleModuleChange(e.target.value as ModuleCode)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.module} (actuel AXU : {m.realiseAxu})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="axu-value" className="block text-xs font-medium text-slate-700">
                  Réalisation AXU (pers.)
                </label>
                {validAxu !== computedAxuFromSessions && (
                  <button
                    type="button"
                    onClick={() => setAxuVal(String(computedAxuFromSessions))}
                    className="text-[11px] font-medium text-[#003B82] hover:underline"
                  >
                    Reprendre le calcul sessions ({computedAxuFromSessions})
                  </button>
                )}
              </div>
              <input
                id="axu-value"
                type="number"
                min={0}
                step={1}
                value={axuVal}
                onChange={(e) => setAxuVal(e.target.value)}
                className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>

            {/* Preview */}
            <div className="p-3.5 bg-[#F4F7FC] border border-[#D6E4F7] rounded-md text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Calculé depuis les sessions AXU ({activeModule.code}) :</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {formatNumberFR(computedAxuFromSessions)} pers.
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Nouveau taux AXU :</span>
                <span className="font-mono tabular-nums font-semibold text-[#B47B00]">
                  {formatNumberFR(projectedAxuPct, 1)} % ({formatNumberFR(validAxu)} / {formatNumberFR(activeModule.objectif)})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Nouveau total réalisé (Interne + AXU) :</span>
                <span className="font-mono tabular-nums font-semibold text-[#003B82]">
                  {formatNumberFR(projectedTotal)} pers. ({formatNumberFR(projectedGlobalPct, 1)} %)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">
                  {projectedDiff >= 0 ? 'Reste à former :' : 'Surplus :'}
                </span>
                <span className="font-mono tabular-nums text-slate-800">
                  {projectedDiff >= 0
                    ? `${formatNumberFR(projectedDiff)} pers.`
                    : `+${formatNumberFR(Math.abs(projectedDiff))} pers.`}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {hasOverrides ? (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 hover:text-rose-900"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Réinitialiser AXU
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
                >
                  <Check className="w-3.5 h-3.5 text-[#FFD100]" />
                  Valider
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
