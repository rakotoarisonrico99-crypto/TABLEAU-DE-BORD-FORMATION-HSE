import React, { useEffect, useState } from 'react';
import { Layers, Plus, Trash2, X } from 'lucide-react';
import { ModuleCode, ModuleRecord, formatNumberFR } from '../data/hse2026Data';

export interface NewModulePayload {
  code: string;
  module: string;
  objectif: number;
  dureeJours: 1 | 2;
  heuresParSession: number;
  nbSessions: number | null;
  note?: string;
}

interface AddModuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  year: number;
  existingModules: ModuleRecord[];
  customModules: ModuleRecord[];
  onAddModule: (payload: NewModulePayload) => void;
  onRemoveCustomModule: (code: ModuleCode) => void;
}

export const AddModuleModal: React.FC<AddModuleModalProps> = ({
  isOpen,
  onClose,
  year,
  existingModules,
  customModules,
  onAddModule,
  onRemoveCustomModule,
}) => {
  const [code, setCode] = useState('');
  const [intitule, setIntitule] = useState('');
  const [objectif, setObjectif] = useState('30');
  const [dureeJours, setDureeJours] = useState<1 | 2>(1);
  const [heuresParSession, setHeuresParSession] = useState('4');
  const [nbSessions, setNbSessions] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCode('');
      setIntitule('');
      setObjectif('30');
      setDureeJours(1);
      setHeuresParSession('4');
      setNbSessions('');
      setNote('');
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
  const parsedObj = Number.parseInt(objectif, 10);
  const validObj = Number.isFinite(parsedObj) && parsedObj > 0 ? parsedObj : 0;
  const parsedHours = Number.parseFloat(heuresParSession.replace(',', '.'));
  const validHours = Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours : 0;
  const parsedSessions = nbSessions.trim() ? Number.parseInt(nbSessions, 10) : null;

  const currentTotalObj = existingModules.reduce((acc, m) => acc + m.objectif, 0);

  const handleDurationDaysChange = (days: 1 | 2) => {
    setDureeJours(days);
    if (days === 2 && (heuresParSession === '4' || heuresParSession === '2' || heuresParSession === '8')) {
      setHeuresParSession('16');
    } else if (days === 1 && heuresParSession === '16') {
      setHeuresParSession('8');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanCode || !/^[A-Z0-9_-]{2,12}$/.test(cleanCode)) {
      setError(
        'Le code du module doit contenir entre 2 et 12 caractères alphanumériques (ex. SST, ATEX, H0B0).',
      );
      return;
    }
    if (existingModules.some((m) => m.code.toUpperCase() === cleanCode)) {
      setError(`Le code « ${cleanCode} » existe déjà dans la liste des modules.`);
      return;
    }
    if (!intitule.trim()) {
      setError('Veuillez saisir l’intitulé complet du module de formation.');
      return;
    }
    if (!Number.isFinite(parsedObj) || parsedObj <= 0) {
      setError('L’objectif annuel doit être un nombre entier supérieur à 0.');
      return;
    }
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      setError('La durée par session (en heures) doit être supérieure à 0.');
      return;
    }
    if (parsedSessions !== null && (!Number.isFinite(parsedSessions) || parsedSessions < 0)) {
      setError('Le nombre de sessions prévues doit être positif.');
      return;
    }

    onAddModule({
      code: cleanCode,
      module: intitule.trim(),
      objectif: parsedObj,
      dureeJours,
      heuresParSession: parsedHours,
      nbSessions: parsedSessions,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-module-title"
    >
      <div className="bg-white border border-slate-200 border-t-[3px] border-t-[#FFD100] rounded-xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-[#EBF2FC] text-[#003B82] mt-0.5">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 id="add-module-title" className="text-base font-bold text-[#0B1F3A]">
                Ajouter un module de formation
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Le nouveau module sera intégré au programme {year}, aux graphiques et à la saisie de participants
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md transition-colors"
            aria-label="Fermer la fenêtre"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-mod-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                Code module
              </label>
              <input
                id="new-mod-code"
                type="text"
                maxLength={12}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  setError(null);
                }}
                placeholder="Ex. SST, H0B0"
                className="w-full text-xs font-mono uppercase bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                autoFocus
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="new-mod-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Intitulé de la formation
              </label>
              <input
                id="new-mod-title"
                type="text"
                value={intitule}
                onChange={(e) => {
                  setIntitule(e.target.value);
                  setError(null);
                }}
                placeholder="Ex. Sauveteur Secouriste du Travail"
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-mod-obj" className="block text-xs font-medium text-slate-700 mb-1.5">
                Objectif annuel (pers.)
              </label>
              <input
                id="new-mod-obj"
                type="number"
                min={1}
                step={1}
                value={objectif}
                onChange={(e) => {
                  setObjectif(e.target.value);
                  setError(null);
                }}
                className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Format par session
              </span>
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleDurationDaysChange(1)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    dureeJours === 1
                      ? 'bg-white text-[#003B82] shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  1 jour
                </button>
                <button
                  type="button"
                  onClick={() => handleDurationDaysChange(2)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    dureeJours === 2
                      ? 'bg-white text-[#003B82] shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  2 jours
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="new-mod-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
                Heures / session
              </label>
              <input
                id="new-mod-hours"
                type="number"
                min={0.5}
                step={0.5}
                value={heuresParSession}
                onChange={(e) => {
                  setHeuresParSession(e.target.value);
                  setError(null);
                }}
                className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-mod-sessions" className="block text-xs font-medium text-slate-700 mb-1.5">
                Sessions prévues (opt.)
              </label>
              <input
                id="new-mod-sessions"
                type="number"
                min={0}
                step={1}
                value={nbSessions}
                onChange={(e) => setNbSessions(e.target.value)}
                placeholder="Ex. 4"
                className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="new-mod-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                Note / description (optionnel)
              </label>
              <input
                id="new-mod-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex. Formation sécurité électrique / recyclage annuel"
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>
          </div>

          {/* Preview */}
          <div className="p-3.5 bg-[#F4F7FC] border border-[#D6E4F7] rounded-lg text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-700 font-medium">
                Aperçu :{' '}
                <strong className="font-mono text-[#003B82]">{cleanCode || 'CODE'}</strong> —{' '}
                {intitule.trim() || 'Intitulé du module'}
              </span>
              <span className="font-mono text-slate-600 shrink-0">
                {dureeJours} j · {validHours > 0 ? `${validHours} h` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>Nouvel objectif programme ({year}) :</span>
              <span className="font-mono tabular-nums text-[#0B1F3A] font-semibold">
                {formatNumberFR(currentTotalObj)} → {formatNumberFR(currentTotalObj + validObj)} pers.
              </span>
            </div>
          </div>

          {customModules.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-[11px] font-semibold text-slate-600">
                Modules ajoutés manuellement ({customModules.length})
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {customModules.map((cm) => (
                  <div
                    key={cm.code}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs"
                  >
                    <span className="truncate text-slate-800">
                      <strong className="font-mono text-[#003B82] mr-1.5">{cm.code}</strong>
                      {cm.module}{' '}
                      <span className="text-slate-500">
                        (obj. {cm.objectif} · {cm.dureeJours === 2 ? '2 j' : '1 j'})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveCustomModule(cm.code)}
                      className="p-1 text-slate-400 hover:text-rose-700 transition-colors shrink-0"
                      title={`Supprimer le module ${cm.code}`}
                      aria-label={`Supprimer le module ${cm.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              Ajouter le module
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
