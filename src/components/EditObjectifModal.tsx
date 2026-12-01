import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Lock, RotateCcw, Unlock, X } from 'lucide-react';
import { MODULES_DATA, ModuleCode, ModuleRecord, formatNumberFR } from '../data/hse2026Data';

const ACCESS_CODE = 'HSE';

interface EditObjectifModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialModuleCode: ModuleCode;
  currentYear: number;
  modules: ModuleRecord[];
  objectifOverrides: Partial<Record<ModuleCode, number>>;
  onSaveObjectif: (moduleCode: ModuleCode, newObjectif: number, newYear: number) => void;
  onResetObjectifs: () => void;
}

export const EditObjectifModal: React.FC<EditObjectifModalProps> = ({
  isOpen,
  onClose,
  initialModuleCode,
  currentYear,
  modules,
  objectifOverrides,
  onSaveObjectif,
  onResetObjectifs,
}) => {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [moduleCode, setModuleCode] = useState<ModuleCode>(initialModuleCode);
  const [year, setYear] = useState<string>(String(currentYear));
  const [objectifVal, setObjectifVal] = useState<string>('');
  const [authCode, setAuthCode] = useState<string>('');
  const [showCode, setShowCode] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsUnlocked(false);
      setModuleCode(initialModuleCode);
      setYear(String(currentYear));
      const targetMod = modules.find((m) => m.code === initialModuleCode) ?? modules[0];
      setObjectifVal(String(targetMod.objectif));
      setAuthCode('');
      setShowCode(false);
      setError(null);
    }
  }, [isOpen, initialModuleCode, currentYear, modules]);

  if (!isOpen) return null;

  const activeModule = modules.find((m) => m.code === moduleCode) ?? modules[0];
  const baseModule = MODULES_DATA.find((m) => m.code === moduleCode) ?? activeModule;
  const parsedObj = Number.parseInt(objectifVal, 10);
  const validObj = Number.isFinite(parsedObj) && parsedObj > 0 ? parsedObj : activeModule.objectif;
  const parsedYear = Number.parseInt(year, 10);
  const projectedPct = (activeModule.totalRealise / validObj) * 100;
  const projectedDiff = validObj - activeModule.totalRealise;
  const hasOverrides = Object.keys(objectifOverrides).length > 0;

  const handleModuleChange = (nextCode: ModuleCode) => {
    setModuleCode(nextCode);
    const mod = modules.find((m) => m.code === nextCode);
    if (mod) {
      setObjectifVal(String(mod.objectif));
    }
    setError(null);
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authCode.trim().toUpperCase() !== ACCESS_CODE) {
      setError("Code d'autorisation invalide. Saisissez le code requis pour déverrouiller la modification.");
      return;
    }
    setError(null);
    setIsUnlocked(true);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) return;

    if (!Number.isFinite(parsedObj) || parsedObj <= 0) {
      setError("L'objectif annuel doit être un nombre entier strictement positif.");
      return;
    }
    if (!Number.isFinite(parsedYear) || parsedYear < 2020 || parsedYear > 2050) {
      setError("Veuillez saisir une année valide (entre 2020 et 2050).");
      return;
    }

    onSaveObjectif(moduleCode, parsedObj, parsedYear);
    onClose();
  };

  const handleResetAll = () => {
    if (!isUnlocked) return;
    onResetObjectifs();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-objectif-title"
    >
      <div className="bg-white border border-slate-200 border-t-[3px] border-t-[#FFD100] rounded-lg w-full max-w-lg shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-[#F4F7FC]/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {isUnlocked ? (
              <Unlock className="w-4 h-4 text-[#003B82] shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-[#003B82] shrink-0" />
            )}
            <div>
              <h2 id="edit-objectif-title" className="text-base font-semibold text-[#0B1F3A]">
                Modifier l’objectif annuel
              </h2>
              <p className="text-xs text-slate-500">
                {isUnlocked
                  ? 'Accès autorisé · Modifiez l’objectif annuel ou l’année du programme'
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

        {/* Step 1: Code gate before showing any modification fields */}
        {!isUnlocked ? (
          <form onSubmit={handleUnlockSubmit} className="p-6 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Veuillez saisir le code d’autorisation avant de pouvoir modifier l’objectif annuel ou l’année du programme.
            </p>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="obj-auth-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                Code d’autorisation
              </label>
              <div className="relative">
                <input
                  id="obj-auth-code"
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
              <label htmlFor="obj-module" className="block text-xs font-medium text-slate-700 mb-1.5">
                Module de formation
              </label>
              <select
                id="obj-module"
                value={moduleCode}
                onChange={(e) => handleModuleChange(e.target.value as ModuleCode)}
                className="w-full text-xs bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.module} (actuel : {m.objectif})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="obj-year" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Année du programme
                </label>
                <input
                  id="obj-year"
                  type="number"
                  min={2020}
                  max={2050}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
              </div>

              <div>
                <label htmlFor="obj-value" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Objectif annuel (pers.)
                </label>
                <input
                  id="obj-value"
                  type="number"
                  min={1}
                  step={1}
                  value={objectifVal}
                  onChange={(e) => setObjectifVal(e.target.value)}
                  className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
              </div>
            </div>

            {/* Preview */}
            <div className="p-3.5 bg-[#F4F7FC] border border-[#D6E4F7] rounded-md text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Référence source ({activeModule.code}) :</span>
                <span className="font-mono tabular-nums text-slate-700">{baseModule.objectif} pers.</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Nouveau taux d’atteinte ({parsedYear || currentYear}) :</span>
                <span className="font-mono tabular-nums font-semibold text-[#003B82]">
                  {formatNumberFR(projectedPct, 1)} % ({activeModule.totalRealise} / {validObj})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">
                  {projectedDiff >= 0 ? 'Reste à former :' : 'Surplus :'}
                </span>
                <span className="font-mono tabular-nums text-slate-800">
                  {projectedDiff >= 0 ? `${projectedDiff} pers.` : `+${Math.abs(projectedDiff)} pers.`}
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
                  Réinitialiser objectifs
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

