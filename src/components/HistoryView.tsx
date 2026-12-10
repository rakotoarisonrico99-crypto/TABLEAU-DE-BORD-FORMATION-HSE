import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, FileSpreadsheet, History, Plus } from 'lucide-react';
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

export interface HistoryAuditEventItem {
  id: string;
  timestamp: string;
  timestampDisplay: string;
  user: string;
  scope: string;
  action: string;
  details: string;
}

interface HistoryViewProps {
  year: number;
  entries: ParticipantEntry[];
  modules: ModuleRecord[];
  auditEvents?: HistoryAuditEventItem[];
  onRemoveEntry: (id: string) => void;
  onUpdateEntryStatus: (id: string, status: ReportStatus) => void;
  onResetAll: () => void;
  onOpenAddModal: (code?: ModuleCode) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  year,
  entries,
  modules,
  auditEvents = [],
  onRemoveEntry,
  onUpdateEntryStatus,
  onResetAll,
  onOpenAddModal,
}) => {
  const [filters, setFilters] = useState<HistoryFiltersState>(DEFAULT_HISTORY_FILTERS);
  const [showAuditJournal, setShowAuditJournal] = useState(false);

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
              Recherche multi-critères, traçabilité opérateur et horodatage non modifiables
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

      {/* Audit Journal collapsible panel */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAuditJournal((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 bg-[#F4F7FC] hover:bg-[#EBF2FC] transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-[#003B82]" />
            <div>
              <div className="text-sm font-semibold text-[#0B1F3A]">
                Journal d’audit &amp; traçabilité serveur ({auditEvents.length})
              </div>
              <div className="text-xs text-slate-500">
                Historique horodaté des insertions, mises à jour et opérations d’administration
              </div>
            </div>
          </div>
          {showAuditJournal ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showAuditJournal && (
          <div className="p-6 border-t border-slate-200">
            {auditEvents.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aucun événement enregistré dans le journal pour cette session.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">
                        Date &amp; heure
                      </th>
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">
                        Responsable
                      </th>
                      <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">
                        Domaine
                      </th>
                      <th className="py-2 px-3 text-left font-semibold">Action</th>
                      <th className="py-2 px-3 text-left font-semibold">Détails</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-slate-600">
                          {ev.timestampDisplay}
                        </td>
                        <td className="py-2 px-3 font-medium text-[#003B82] whitespace-nowrap">
                          {ev.user}
                        </td>
                        <td className="py-2 px-3 uppercase text-[10px] font-semibold text-slate-600 whitespace-nowrap">
                          {ev.scope}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-800">{ev.action}</td>
                        <td className="py-2 px-3 text-slate-600">{ev.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

