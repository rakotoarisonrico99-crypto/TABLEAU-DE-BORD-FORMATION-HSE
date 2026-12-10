import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Filter,
  Lock,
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
  formatDateTimeFR,
  formatNumberFR,
  getEntryReportStatus,
} from '../data/hse2026Data';
import { detectDuplicateSessions } from '../utils/duplicateSessions';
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
  const [onlyDuplicates, setOnlyDuplicates] = useState<boolean>(false);
  const [showDuplicateDetails, setShowDuplicateDetails] = useState<boolean>(false);

  const duplicateResult = useMemo(
    () => detectDuplicateSessions(allEntries ?? entries),
    [allEntries, entries],
  );

  const visibleEntries = useMemo(() => {
    if (!onlyDuplicates) return entries;
    return entries.filter((e) => duplicateResult.duplicateEntryIds.has(e.id));
  }, [entries, onlyDuplicates, duplicateResult.duplicateEntryIds]);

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
    if (!sortCol) return visibleEntries;
    const copy = [...visibleEntries];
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
  }, [visibleEntries, sortCol, sortDir]);

  const totalPresents = visibleEntries.reduce((acc, e) => acc + e.participants, 0);
  const totalAbsents = visibleEntries.reduce((acc, e) => acc + e.absentCount, 0);
  const globalAbsentRate = computeAbsenteismeRate(totalPresents, totalAbsents);

  const duplicateVisibleCount = entries.filter((e) =>
    duplicateResult.duplicateEntryIds.has(e.id),
  ).length;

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
    <div className="space-y-3">
      {/* Duplicate session warning banner */}
      {duplicateResult.groups.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-amber-950">
                  Avertissement doublon : {duplicateResult.groups.length} groupe
                  {duplicateResult.groups.length > 1 ? 's' : ''} de sessions strictement identiques
                  détecté{duplicateResult.groups.length > 1 ? 's' : ''} (
                  {duplicateResult.duplicateEntryIds.size} sessions concernées)
                </div>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Plusieurs enregistrements ont à la fois la même date de formation, le même intitulé,
                  la même réalisation, le même lieu, le même nombre de présents, d’absents et le même
                  taux d’absentéisme.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowDuplicateDetails((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-amber-300 bg-white text-amber-900 hover:bg-amber-100/60 transition-colors"
              >
                {showDuplicateDetails ? (
                  <>
                    <ChevronUp className="w-3 h-3" />
                    Masquer détail
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3 h-3" />
                    Voir détail
                  </>
                )}
              </button>
              {duplicateVisibleCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyDuplicates((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                    onlyDuplicates
                      ? 'border-amber-700 bg-amber-700 text-white hover:bg-amber-800'
                      : 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200/80'
                  }`}
                >
                  <Filter className="w-3 h-3" />
                  {onlyDuplicates
                    ? 'Afficher tout l’historique'
                    : `Filtrer les doublons (${duplicateVisibleCount})`}
                </button>
              )}
            </div>
          </div>

          {showDuplicateDetails && (
            <div className="mt-3 pt-2.5 border-t border-amber-200/80 grid grid-cols-1 md:grid-cols-2 gap-2">
              {duplicateResult.groups.map((grp) => (
                <div
                  key={grp.key}
                  className="px-3 py-2 rounded-md bg-white/85 border border-amber-200 flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="truncate">
                      <span className="font-mono font-semibold text-[#003B82]">
                        {grp.moduleCode}
                      </span>{' '}
                      <span className="text-slate-400">·</span>{' '}
                      <span className="font-medium text-slate-800">{grp.intituleFormation}</span>
                    </div>
                    <div className="text-slate-600 truncate mt-0.5">
                      <span className="font-mono">
                        {formatDateRangeFR(grp.dateFormation, grp.dateFin)}
                      </span>{' '}
                      <span className="text-slate-400">·</span>{' '}
                      <span className="uppercase font-semibold text-slate-700">
                        {grp.type === 'interne' ? 'INTERNE' : 'AXU'}
                      </span>{' '}
                      <span className="text-slate-400">·</span> {grp.lieuDisplay}
                    </div>
                    <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                      {formatNumberFR(grp.participants)} présent{grp.participants > 1 ? 's' : ''} ·{' '}
                      {formatNumberFR(grp.absentCount)} absent{grp.absentCount > 1 ? 's' : ''} ·{' '}
                      {formatNumberFR(grp.absenteismeRate, 1)} %
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded font-mono font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                    ×{grp.entries.length}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!hideHeaderBar && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-500">
            {visibleEntries.length} session{visibleEntries.length > 1 ? 's' : ''} affichée
            {visibleEntries.length > 1 ? 's' : ''} <span aria-hidden="true">·</span>{' '}
            {formatNumberFR(totalPresents)} présent{totalPresents > 1 ? 's' : ''}{' '}
            <span aria-hidden="true">·</span> {formatNumberFR(totalAbsents)} absent
            {totalAbsents > 1 ? 's' : ''}
            {onlyDuplicates && (
              <span className="ml-2 text-amber-800 font-medium">(filtre doublons actif)</span>
            )}
          </div>
          {onResetAll && (
            <button
              type="button"
              onClick={onResetAll}
              title="Réinitialiser l'historique (code de sécurité requis)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50/80 hover:bg-rose-100 border border-rose-200 rounded-md hover:text-rose-900 transition-colors whitespace-nowrap"
            >
              <Lock className="w-3 h-3" />
              <RotateCcw className="w-3 h-3" />
              Tout réinitialiser
            </button>
          )}
        </div>
      )}

      {visibleEntries.length === 0 && onlyDuplicates ? (
        <div className="p-6 text-center border border-dashed border-amber-200 rounded-lg bg-amber-50/30">
          <p className="text-xs font-medium text-slate-700">
            Aucun doublon dans les résultats filtrés actuels.
          </p>
          <button
            type="button"
            onClick={() => setOnlyDuplicates(false)}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
          >
            Afficher toutes les sessions
          </button>
        </div>
      ) : (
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
                <th
                  className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap"
                  title="Champ automatique non modifiable"
                >
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-400" />
                    Responsable intégration
                  </span>
                </th>
                <th
                  className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap"
                  title="Horodatage automatique non modifiable"
                >
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-400" />
                    Date &amp; heure insertion
                  </span>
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
                const dupGroup = duplicateResult.groupByEntryId[item.id];

                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedEntry(item)}
                    title="Cliquer pour afficher la liste des participants de ce module"
                    className={`group cursor-pointer transition-colors ${
                      dupGroup
                        ? 'bg-rose-50/45 hover:bg-rose-50/85'
                        : 'hover:bg-[#F4F7FC]'
                    }`}
                  >
                    <td className="py-3 px-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap align-middle">
                      {formatDateRangeFR(item.dateFormation, item.dateFin)}
                    </td>
                    <td className="py-3 px-3.5 align-middle">
                      <div className="font-medium text-[#0B1F3A] group-hover:text-[#003B82] leading-snug flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        <span>
                          <span className="font-mono font-semibold text-[#003B82] mr-1">
                            {item.moduleCode}
                          </span>
                          <span className="text-slate-400 mr-1">·</span>
                          <span className="group-hover:underline underline-offset-2">
                            {item.intituleFormation}
                          </span>
                        </span>
                        {dupGroup && (
                          <span
                            title={`Session strictement identique enregistrée ${dupGroup.entries.length} fois (${dupGroup.moduleCode} · ${formatDateRangeFR(dupGroup.dateFormation, dupGroup.dateFin)} · ${dupGroup.lieuDisplay} · ${dupGroup.participants} présent(s), ${dupGroup.absentCount} absent(s), ${formatNumberFR(dupGroup.absenteismeRate, 1)} %)`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap bg-rose-50 border-rose-300 text-rose-800"
                          >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            Doublon identique (×{dupGroup.entries.length})
                          </span>
                        )}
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
                      {item.lieuFormation ? (
                        item.lieuFormation
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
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
                      className="py-3 px-3.5 text-slate-700 align-middle whitespace-nowrap text-[11px]"
                      title="Responsable authentifié (verrouillé)"
                    >
                      {item.responsableIntegration || 'RAKOTOARISON Rico'}
                    </td>
                    <td
                      className="py-3 px-3.5 font-mono tabular-nums text-slate-600 align-middle whitespace-nowrap text-[11px]"
                      title="Date et heure exacte d'insertion (verrouillé)"
                    >
                      {item.insertedAt || formatDateTimeFR(item.createdAt)}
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
                        title="Supprimer cette session (code de sécurité requis)"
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
                  Total ({visibleEntries.length} session{visibleEntries.length > 1 ? 's' : ''})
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
                <td className="py-3 px-3.5" colSpan={3} />
                <td className="py-3 px-3.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <HistoryEntryParticipantsModal
        entry={selectedEntry}
        year={year}
        allEntries={allEntries ?? entries}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
};
