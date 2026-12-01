import React, { useEffect } from 'react';
import { Users, X } from 'lucide-react';
import { MONTHLY_DATA, ParticipantEntry } from '../data/hse2026Data';
import { ParticipantsDirectoryPanel } from './ParticipantsDirectoryPanel';

interface MonthlyParticipantsModalProps {
  isOpen: boolean;
  year: number;
  entries?: ParticipantEntry[];
  initialMoisNum: number | 'ALL';
  onClose: () => void;
}

export const MonthlyParticipantsModal: React.FC<MonthlyParticipantsModalProps> = ({
  isOpen,
  year,
  entries = [],
  initialMoisNum,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedMonthLabel =
    initialMoisNum === 'ALL'
      ? 'Tous les mois'
      : MONTHLY_DATA.find((m) => m.moisNum === initialMoisNum)?.mois ?? `Mois ${initialMoisNum}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="monthly-participants-modal-title"
    >
      <div
        className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-[#F4F7FC] flex flex-wrap items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#003B82] text-white">
                <Users className="w-4 h-4 text-[#FFD100]" />
              </span>
              <h2
                id="monthly-participants-modal-title"
                className="text-base sm:text-lg font-bold text-[#0B1F3A]"
              >
                Liste des participants — {selectedMonthLabel} {year}
              </h2>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Données nominatives issues du suivi CSV et des ajouts enregistrés (matricule, nom et prénoms, poste, module, lieu et présence)
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la liste des participants"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shared Directory Panel */}
        <ParticipantsDirectoryPanel
          year={year}
          entries={entries}
          initialMoisNum={initialMoisNum}
          resetKey={`${isOpen}-${initialMoisNum}`}
          maxTableHeightClass="flex-1 min-h-[280px] max-h-[60vh]"
        />

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-slate-200 bg-white flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-md border border-slate-300 bg-white text-xs text-slate-700 hover:bg-slate-100 font-medium transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
