import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Plus,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ParticipantEntry,
  REPORT_STATUS_META,
  REPORT_STATUS_ORDER,
  ReportStatus,
  computeAbsenteismeRate,
  formatDateFR,
  formatDateRangeFR,
  formatNumberFR,
  getEntryReportStatus,
} from '../data/hse2026Data';

import { HistoryEntryParticipantsModal } from './HistoryEntryParticipantsModal';

type SortColumn = 'date' | 'module' | 'type' | 'lieu' | 'presents' | 'absents' | 'rate' | 'status';
type SortDirection = 'asc' | 'desc';

interface HistoryTableProps {
  entries: ParticipantEntry[];
  allEntries?: ParticipantEntry[];
  year?: number;
  onRemoveEntry: (id: string) => void;
  onUpdateEntryStatus?: (id: string, status: ReportStatus) => void;
  onResetAll?: () => void;
  onOpenAddModal?: () => void;
  compact?: boolean;
  hideHeaderBar?: boolean;
  isFiltered?: boolean;
  onResetFilters?: () => void;
}

export const HistoryTable: React.FC<HistoryTableProps> = ({
  entries,
  allEntries,
  year = 2026,
  onRemoveEntry,
  onUpdateEntryStatus,
  onResetAll,
  onOpenAddModal,
  compact = false,
  hideHeaderBar = false,
  isFiltered = false,
  onResetFilters,
}) => {
  const [sortCol, setSortCol] = useState<SortColumn | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [selectedEntry, setSelectedEntry] = useState<ParticipantEntry | null>(null);

  const handleSortClick = (col: SortColumn) => {
    if (sortCol !== col) {
      setSortCol(col);
      setSortDir(
        col === 'module' || col === 'type' || col === 'lieu' || col === 'status' ? 'asc' : 'desc',
      );
    } else if (sortDir === 'desc') {
      setSortDir('asc');
    } else {
      setSortCol(null);
    }
  };

  const sortedEntries = useMemo(() => {
    if (!sortCol) return entries;
    const copy = [...entries];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'date') {
        cmp = a.dateFormation.localeCompare(b.dateFormation);
      } else if (sortCol === 'module') {
        cmp = `${a.moduleCode} ${a.intituleFormation}`.localeCompare(
          `${b.moduleCode} ${b.intituleFormation}`,
          'fr',
        );
      } else if (sortCol === 'type') {
        cmp = (a.type === 'interne' ? 'INTERNE' : 'AXU').localeCompare(
          b.type === 'interne' ? 'INTERNE' : 'AXU',
          'fr',
        );
      } else if (sortCol === 'lieu') {
        cmp = (a.lieuFormation ?? '').localeCompare(b.lieuFormation ?? '', 'fr');
      } else if (sortCol === 'presents') {
        cmp = a.participants - b.participants;
      } else if (sortCol === 'absents') {
        cmp = a.absentCount - b.absentCount;
      } else if (sortCol === 'rate') {
        cmp =
          computeAbsenteismeRate(a.participants, a.absentCount) -
          computeAbsenteismeRate(b.participants, b.absentCount);
      } else if (sortCol === 'status') {
        cmp =
          REPORT_STATUS_ORDER.indexOf(getEntryReportStatus(a)) -
          REPORT_STATUS_ORDER.indexOf(getEntryReportStatus(b));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [entries, sortCol, sortDir]);

  const totalPresents = entries.reduce((acc, e) => acc + e.participants, 0);
  const totalAbsents = entries.reduce((acc, e) => acc + e.absentCount, 0);
  const globalAbsentRate = computeAbsenteismeRate(totalPresents, totalAbsents);

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#003B82] shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#003B82] shrink-0" />
    );
  };

  if (entries.length === 0) {
    return (
      <div className="p-8 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
        <p className="text-xs font-medium text-slate-700">
          {isFiltered
            ? 'Aucune session ne correspond à votre recherche.'
            : 'Aucun ajout de participants enregistré pour le moment.'}
        </p>
        <p className="text-xs text-slate-500 mt-1">
          {isFiltered
            ? 'Essayez un autre mot-clé ou réinitialisez les filtres actifs.'
            : 'Chaque session ajoutée apparaîtra ici avec sa date, son intitulé, son lieu, les présents, les absents, le taux d’absentéisme et son statut.'}
        </p>
        {isFiltered && onResetFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#FFD100]" />
            Réinitialiser les filtres
          </button>
        ) : (
          onOpenAddModal && (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              Ajouter une session
            </button>
          )
        )}
      </div>
    );
  }

  return (
    <div>
      {!hideHeaderBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="text-xs text-slate-500">
            {entries.length} session{entries.length > 1 ? 's' : ''} affichée{entries.length > 1 ? 's' : ''}{' '}
            <span aria-hidden="true">·</span> {formatNumberFR(totalPresents)} présent
            {totalPresents > 1 ? 's' : ''} <span aria-hidden="true">·</span> {formatNumberFR(totalAbsents)}{' '}
            absent{totalAbsents > 1 ? 's' : ''}
          </div>
          {onResetAll && (
            <button
              type="button"
              onClick={onResetAll}
              title="Réinitialiser l'historique (code HSE requis)"
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-900 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Tout réinitialiser
            </button>
          )}
        </div>
      )}

      <div
        className={`overflow-x-auto border border-slate-200 rounded-lg ${compact ? 'max-h-96 overflow-y-auto' : ''}`}
      >
        <table className="w-full text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-[#F4F7FC]">
            <tr className="border-b border-slate-200 text-slate-600 bg-[#F4F7FC]">
              <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('date')}
                  className="inline-flex items-center gap-1 hover:text-[#003B82] transition-colors"
                >
                  Date de formation
                  {renderSortIcon('date')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-left font-semibold">
                <button
                  type="button"
                  onClick={() => handleSortClick('module')}
                  className="inline-flex items-center gap-1 hover:text-[#003B82] transition-colors"
                >
                  Intitulé de la formation
                  {renderSortIcon('module')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('type')}
                  className="inline-flex items-center gap-1 hover:text-[#003B82] transition-colors"
                >
                  Réalisé par
                  {renderSortIcon('type')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('lieu')}
                  className="inline-flex items-center gap-1 hover:text-[#003B82] transition-colors"
                >
                  Lieu de formation
                  {renderSortIcon('lieu')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('presents')}
                  className="inline-flex items-center justify-end gap-1 ml-auto hover:text-[#003B82] transition-colors"
                >
                  Présents
                  {renderSortIcon('presents')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('absents')}
                  className="inline-flex items-center justify-end gap-1 ml-auto hover:text-[#003B82] transition-colors"
                >
                  Absents
                  {renderSortIcon('absents')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('rate')}
                  className="inline-flex items-center justify-end gap-1 ml-auto hover:text-[#003B82] transition-colors"
                >
                  Taux d’absentéisme
                  {renderSortIcon('rate')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSortClick('status')}
                  className="inline-flex items-center gap-1 hover:text-[#003B82] transition-colors"
                >
                  Status
                  {renderSortIcon('status')}
                </button>
              </th>
              <th className="py-2.5 px-3.5 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {sortedEntries.map((item) => {
              const rate = computeAbsenteismeRate(item.participants, item.absentCount);
              const rateColor =
                rate >= 25
                  ? 'text-rose-600'
                  : rate > 0
                    ? 'text-amber-600'
                    : 'text-emerald-600';
              const currentStatus = getEntryReportStatus(item);
              const statusMeta = REPORT_STATUS_META[currentStatus];

              return (
                <tr
                  key={item.id}
                  onClick={() => setSelectedEntry(item)}
                  title="Cliquer pour afficher la liste des participants de ce module"
                  className="group cursor-pointer hover:bg-[#F4F7FC] transition-colors"
                >
                  <td className="py-3 px-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap align-middle">
                    {formatDateRangeFR(item.dateFormation, item.dateFin)}
                  </td>
                  <td className="py-3 px-3.5 align-middle">
                    <div className="font-medium text-[#0B1F3A] group-hover:text-[#003B82] leading-snug flex flex-wrap items-center gap-x-1.5">
                      <span>
                        <span className="font-mono font-semibold text-[#003B82] mr-1">
                          {item.moduleCode}
                        </span>
                        <span className="text-slate-400 mr-1">·</span>
                        <span className="group-hover:underline underline-offset-2">
                          {item.intituleFormation}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#003B82] opacity-75 group-hover:opacity-100 transition-opacity">
                        <Users className="w-3 h-3" />
                        Participants
                      </span>
                    </div>
                    {(item.dureeTexte || item.dureeHeures > 0 || item.note) && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {item.dureeTexte
                          ? item.dureeTexte
                          : item.dureeHeures > 0
                            ? `${item.dureeHeures} h`
                            : ''}
                        {item.note
                          ? `${item.dureeTexte || item.dureeHeures > 0 ? ' · ' : ''}${item.note}`
                          : ''}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3.5 align-middle whitespace-nowrap">
                    {item.type === 'interne' ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#BFDBFE] bg-[#EBF2FC] text-[#003B82] text-[11px] font-semibold tracking-wide">
                        INTERNE
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#FDE68A] bg-[#FEF3C7] text-[#8A5A00] text-[11px] font-semibold tracking-wide">
                        AXU
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3.5 text-slate-600 align-middle">
                    {item.lieuFormation ? item.lieuFormation : <span className="text-slate-400">—</span>}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-[#003B82] align-middle">
                    {formatNumberFR(item.participants)}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 align-middle">
                    {formatNumberFR(item.absentCount)}
                  </td>
                  <td
                    className={`py-3 px-3.5 text-right font-mono tabular-nums font-semibold align-middle ${rateColor}`}
                  >
                    {formatNumberFR(rate, 1)} %
                  </td>
                  <td
                    className="py-3 px-3.5 align-middle whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="relative inline-block">
                      <select
                        value={currentStatus}
                        onChange={(e) =>
                          onUpdateEntryStatus?.(item.id, e.target.value as ReportStatus)
                        }
                        disabled={!onUpdateEntryStatus}
                        aria-label={`Statut du rapport pour ${item.moduleCode} du ${formatDateFR(item.dateFormation)}`}
                        className={`appearance-none text-[11px] font-semibold border rounded-md pl-2.5 pr-6 py-1 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#003B82] disabled:cursor-default ${statusMeta.selectClass}`}
                      >
                        {REPORT_STATUS_ORDER.map((statusKey) => (
                          <option
                            key={statusKey}
                            value={statusKey}
                            className="bg-white text-slate-900 font-medium"
                          >
                            {REPORT_STATUS_META[statusKey].label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3 h-3 pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 opacity-70" />
                    </div>
                  </td>
                  <td
                    className="py-3 px-3.5 text-right align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                      aria-label={`Supprimer la session du ${formatDateFR(item.dateFormation)}`}
                      title="Supprimer cette session (code HSE requis)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-[#F4F7FC] font-semibold text-[#0B1F3A]">
              <td className="py-3 px-3.5" colSpan={4}>
                Total ({entries.length} session{entries.length > 1 ? 's' : ''})
              </td>
              <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#003B82]">
                {formatNumberFR(totalPresents)}
              </td>
              <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#0B1F3A]">
                {formatNumberFR(totalAbsents)}
              </td>
              <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[#0B1F3A]">
                {formatNumberFR(globalAbsentRate, 1)} %
              </td>
              <td className="py-3 px-3.5" />
              <td className="py-3 px-3.5" />
            </tr>
          </tfoot>
        </table>
      </div>

      <HistoryEntryParticipantsModal
        entry={selectedEntry}
        year={year}
        allEntries={allEntries ?? entries}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
};


