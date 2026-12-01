import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Plus } from 'lucide-react';
import {
  ModuleCode,
  ModuleRecord,
  ParticipantEntry,
  ReportStatus,
  computeAbsenteismeRate,
  formatNumberFR,
} from '../data/hse2026Data';
import { downloadHistoryExcel } from '../data/excelExport';
import {
  DEFAULT_HISTORY_FILTERS,
  HistoryFilterBar,
  HistoryFiltersState,
  filterHistoryEntries,
  hasActiveHistoryFilters,
} from './HistoryFilterBar';
import { HistoryTable } from './HistoryTable';

interface HistoryViewProps {
  year: number;
  entries: ParticipantEntry[];
  modules: ModuleRecord[];
  onRemoveEntry: (id: string) => void;
  onUpdateEntryStatus: (id: string, status: ReportStatus) => void;
  onResetAll: () => void;
  onOpenAddModal: (code?: ModuleCode) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  year,
  entries,
  modules,
  onRemoveEntry,
  onUpdateEntryStatus,
  onResetAll,
  onOpenAddModal,
}) => {
  const [filters, setFilters] = useState<HistoryFiltersState>(DEFAULT_HISTORY_FILTERS);

  const filteredEntries = useMemo(
    () => filterHistoryEntries(entries, filters),
    [entries, filters],
  );

  const isFiltered = hasActiveHistoryFilters(filters);
  const totalPresents = filteredEntries.reduce((acc, e) => acc + e.participants, 0);
  const totalAbsents = filteredEntries.reduce((acc, e) => acc + e.absentCount, 0);
  const totalInscrits = totalPresents + totalAbsents;
  const globalAbsentRate = computeAbsenteismeRate(totalPresents, totalAbsents);

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs text-slate-500">Sessions ajoutées ({year})</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumberFR(filteredEntries.length)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {formatNumberFR(totalInscrits)} convoqués au total
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Participants présents</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#003B82] mt-1">
            {formatNumberFR(totalPresents)}{' '}
            <span className="text-xs font-normal text-slate-500">pers.</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Comptabilisés dans les réalisations</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Participants absents</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B47B00] mt-1">
            {formatNumberFR(totalAbsents)}{' '}
            <span className="text-xs font-normal text-slate-500">pers.</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Non comptés dans les acquis</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Taux d’absentéisme</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumberFR(globalAbsentRate, 1)} %
          </div>
          <div className="text-xs text-slate-500 mt-1">Absents ÷ (Présents + Absents)</div>
        </div>
      </div>

      {/* Table section */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Historique des ajouts de formation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Recherche multi-critères, tri par colonne et suivi des présences/absences
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadHistoryExcel(filteredEntries, year)}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Télécharger Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenAddModal(filters.moduleCode === 'ALL' ? undefined : filters.moduleCode)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              Nouvel ajout
            </button>
          </div>
        </div>

        <HistoryFilterBar
          entries={entries}
          filteredCount={filteredEntries.length}
          modules={modules}
          filters={filters}
          onChange={setFilters}
        />

        <HistoryTable
          entries={filteredEntries}
          allEntries={entries}
          year={year}
          onRemoveEntry={onRemoveEntry}
          onUpdateEntryStatus={onUpdateEntryStatus}
          onResetAll={entries.length > 0 ? onResetAll : undefined}
          onOpenAddModal={() =>
            onOpenAddModal(filters.moduleCode === 'ALL' ? undefined : filters.moduleCode)
          }
          isFiltered={isFiltered}
          onResetFilters={() => setFilters(DEFAULT_HISTORY_FILTERS)}
        />
      </section>
    </div>
  );
};
