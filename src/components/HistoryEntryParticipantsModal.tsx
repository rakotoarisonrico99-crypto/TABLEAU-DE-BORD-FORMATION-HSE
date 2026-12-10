import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderCheck,
  Info,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  ParticipantEntry,
  computeAbsenteismeRate,
  formatDateRangeFR,
  formatNumberFR,
} from '../data/hse2026Data';
import { CsvParticipantRecord } from '../data/participantsCsv2026';
import { getParticipantsForEntry, getParticipantsForModule } from '../data/participantsDirectory';
import {
  ArchiveExcelReportResult,
  archiveParticipantsExcelReport,
} from '../utils/excelAutoArchive';
import { evaluateParticipantCertificateEligibility } from '../utils/sharepointLinksImporter';

interface HistoryEntryParticipantsModalProps {
  entry: ParticipantEntry | null;
  year: number;
  allEntries: ParticipantEntry[];
  initialScope?: 'session' | 'module';
  onClose: () => void;
}

export const HistoryEntryParticipantsModal: React.FC<HistoryEntryParticipantsModalProps> = ({
  entry,
  year,
  allEntries,
  initialScope,
  onClose,
}) => {
  const sessionRecords = useMemo<CsvParticipantRecord[]>(
    () => (entry ? getParticipantsForEntry(entry, year) : []),
    [entry, year],
  );

  const moduleRecords = useMemo<CsvParticipantRecord[]>(
    () =>
      entry
        ? getParticipantsForModule(entry.moduleCode, entry.intituleFormation, year, allEntries)
        : [],
    [entry, year, allEntries],
  );

  const [scope, setScope] = useState<'session' | 'module'>('session');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Présent' | 'Absent'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isArchivingExcel, setIsArchivingExcel] = useState(false);
  const [excelArchiveStatus, setExcelArchiveStatus] = useState<ArchiveExcelReportResult | null>(
    null,
  );

  useEffect(() => {
    if (!entry) return;
    if (initialScope) {
      setScope(initialScope);
    } else {
      setScope(sessionRecords.length > 0 || moduleRecords.length === 0 ? 'session' : 'module');
    }
    setStatusFilter('ALL');
    setSearchQuery('');
    setExcelArchiveStatus(null);
  }, [entry, initialScope, sessionRecords.length, moduleRecords.length]);

  useEffect(() => {
    if (!entry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, onClose]);

  const activeRecords = scope === 'session' ? sessionRecords : moduleRecords;

  const searchedRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeRecords;
    return activeRecords.filter(
      (r) =>
        r.nomPrenoms.toLowerCase().includes(q) ||
        r.nomDansLeRapport.toLowerCase().includes(q) ||
        r.matricule.toLowerCase().includes(q) ||
        r.fonction.toLowerCase().includes(q) ||
        r.lieu.toLowerCase().includes(q) ||
        r.idSession.toLowerCase().includes(q),
    );
  }, [activeRecords, searchQuery]);

  const statusCounts = useMemo(() => {
    let presents = 0;
    let absents = 0;
    searchedRecords.forEach((r) => {
      if (r.statutGlobal === 'Présent') presents += 1;
      else if (r.statutGlobal === 'Absent') absents += 1;
    });
    return {
      all: searchedRecords.length,
      presents,
      absents,
    };
  }, [searchedRecords]);

  const filteredRecords = useMemo(() => {
    if (statusFilter === 'ALL') return searchedRecords;
    return searchedRecords.filter((r) => r.statutGlobal === statusFilter);
  }, [searchedRecords, statusFilter]);

  const summaryStats = useMemo(() => {
    const sessionIds = new Set(filteredRecords.map((r) => r.idSession));
    const uniquePeople = new Set(
      filteredRecords
        .filter((r) => r.statutGlobal === 'Présent')
        .map((r) => (r.matricule && r.matricule !== '—' ? r.matricule : r.nomPrenoms)),
    );
    const presents = filteredRecords.filter((r) => r.statutGlobal === 'Présent').length;
    const absents = filteredRecords.filter((r) => r.statutGlobal === 'Absent').length;
    return {
      sessions: sessionIds.size,
      presents,
      absents,
      uniqueTrained: uniquePeople.size,
    };
  }, [filteredRecords]);

  const hasAnyEvaluationData = useMemo(
    () =>
      filteredRecords.some(
        (r) =>
          typeof r.moyenne === 'number' ||
          r.noteInitiale !== undefined ||
          r.noteFinale !== undefined ||
          Boolean(r.resultatEvaluation),
      ),
    [filteredRecords],
  );

  if (!entry) return null;

  const entryAbsentRate = computeAbsenteismeRate(entry.participants, entry.absentCount);

  const handleExportExcel = async () => {
    if (filteredRecords.length === 0 || isArchivingExcel) return;
    setIsArchivingExcel(true);
    try {
      const slug = `${entry.moduleCode.toLowerCase()}_${scope === 'session' ? 'session' : 'module'}`;
      const result = await archiveParticipantsExcelReport({
        records: filteredRecords,
        year,
        slug,
        formationLabel: entry.intituleFormation,
        moisLabel: `${year}-${String(entry.moisNum).padStart(2, '0')}`,
        triggerDownload: true,
      });
      setExcelArchiveStatus(result);
    } finally {
      setIsArchivingExcel(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-[1px] p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-entry-participants-title"
    >
      <div
        className="bg-white border border-slate-200 border-t-[3px] border-t-[#FFD100] rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-[#F4F7FC] flex flex-wrap items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#003B82] text-white shrink-0">
                <Users className="w-4 h-4 text-[#FFD100]" />
              </span>
              <h2
                id="history-entry-participants-title"
                className="text-base sm:text-lg font-bold text-[#0B1F3A]"
              >
                <span className="font-mono text-[#003B82] mr-1.5">{entry.moduleCode}</span>·{' '}
                {entry.intituleFormation}
              </h2>
              {entry.type === 'interne' ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#BFDBFE] bg-[#EBF2FC] text-[#003B82] text-[11px] font-semibold tracking-wide">
                  INTERNE
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#FDE68A] bg-[#FEF3C7] text-[#8A5A00] text-[11px] font-semibold tracking-wide">
                  AXU
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Session du{' '}
              <strong className="font-mono text-slate-800">
                {formatDateRangeFR(entry.dateFormation, entry.dateFin)}
              </strong>
              {entry.lieuFormation ? ` · ${entry.lieuFormation}` : ''}
              {' · '}
              <span className="text-[#003B82] font-semibold">
                {formatNumberFR(entry.participants)} présent{entry.participants > 1 ? 's' : ''}
              </span>
              {', '}
              <span>
                {formatNumberFR(entry.absentCount)} absent{entry.absentCount > 1 ? 's' : ''}
              </span>
              {` (${formatNumberFR(entryAbsentRate, 1)} % d’absentéisme)`}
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

        {/* Scope Switcher */}
        <div className="px-5 pt-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScope('session')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-[2px] rounded-t-md transition-colors whitespace-nowrap ${
                scope === 'session'
                  ? 'border-[#003B82] text-[#003B82] bg-[#F4F7FC]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Cette session ({sessionRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('module')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-[2px] rounded-t-md transition-colors whitespace-nowrap ${
                scope === 'module'
                  ? 'border-[#003B82] text-[#003B82] bg-[#F4F7FC]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Tous les participants du module {entry.moduleCode} ({moduleRecords.length})
            </button>
          </div>
        </div>

        {/* Info Banner when session has no nominative list yet */}
        {sessionRecords.length === 0 && moduleRecords.length > 0 && scope === 'module' && (
          <div className="px-5 py-2.5 bg-sky-50 border-b border-sky-200 text-xs text-sky-900 flex items-start gap-2 shrink-0">
            <Info className="w-4 h-4 text-[#003B82] shrink-0 mt-0.5" />
            <span>
              Les noms individuels n’ont pas été renseignés pour la session du{' '}
              <strong>{formatDateRangeFR(entry.dateFormation, entry.dateFin)}</strong> ({entry.participants}{' '}
              présent{entry.participants > 1 ? 's' : ''}, {entry.absentCount} absent
              {entry.absentCount > 1 ? 's' : ''}). Voici l’ensemble des participants enregistrés
              ayant assisté au module <strong>{entry.moduleCode}</strong>.
            </span>
          </div>
        )}

        {/* KPI Strip */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] text-slate-500">Sessions affichées</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#0B1F3A]">
              {formatNumberFR(summaryStats.sessions)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-[#EBF2FC]/60 border border-[#BFDBFE]">
            <div className="text-[11px] text-[#003B82] flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" />
              Participations présentes
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-[#003B82]">
              {formatNumberFR(summaryStats.presents)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200">
            <div className="text-[11px] text-amber-800 flex items-center gap-1">
              <UserX className="w-3.5 h-3.5" />
              Absents
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-amber-700">
              {formatNumberFR(summaryStats.absents)}
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="text-[11px] text-emerald-800">Personnes distinctes formées</div>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-700">
              {formatNumberFR(summaryStats.uniqueTrained)}
            </div>
          </div>
        </div>

        {/* Filters & Export */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher nom, matricule, poste, lieu ou session..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            />
          </div>

          <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-md">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === 'ALL'
                  ? 'bg-[#003B82] text-white shadow-xs'
                  : 'text-slate-700 hover:text-[#003B82]'
              }`}
            >
              Tous ({statusCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Présent')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === 'Présent'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-emerald-700'
              }`}
            >
              Présents ({statusCounts.presents})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Absent')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === 'Absent'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-rose-700'
              }`}
            >
              Absents ({statusCounts.absents})
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={filteredRecords.length === 0 || isArchivingExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isArchivingExcel ? 'Archivage Excel...' : 'Exporter Excel (.xlsx)'}
          </button>
        </div>

        {excelArchiveStatus && (
          <div className="px-5 py-2 border-b border-emerald-200 bg-emerald-50/75 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Rapport <strong className="font-mono">{excelArchiveStatus.fileName}</strong>{' '}
                enregistré dans le suivi.
              </span>
              {excelArchiveStatus.localSavedPath && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-200 text-[11px] font-medium text-emerald-800">
                  <FolderCheck className="w-3 h-3" />
                  Local : {excelArchiveStatus.localSavedPath}
                </span>
              )}
              {excelArchiveStatus.sharepointUrl && (
                <a
                  href={excelArchiveStatus.sharepointUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-sky-200 text-[11px] font-semibold text-[#003B82] hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  Ouvrir sur SharePoint
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setExcelArchiveStatus(null)}
              className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Masquer
            </button>
          </div>
        )}

        {/* Table Body */}
        <div className="overflow-auto flex-1 min-h-[220px]">
          {filteredRecords.length === 0 ? (
            <div className="py-12 px-6 text-center text-sm text-slate-500 space-y-3">
              <p>
                {scope === 'session'
                  ? `Aucune liste nominative enregistrée pour cette session (${formatNumberFR(
                      entry.participants,
                    )} présent${entry.participants > 1 ? 's' : ''}, ${formatNumberFR(
                      entry.absentCount,
                    )} absent${entry.absentCount > 1 ? 's' : ''}).`
                  : `Aucun participant nominatif trouvé pour le module ${entry.moduleCode}.`}
              </p>
              {scope === 'session' && moduleRecords.length > 0 && (
                <button
                  type="button"
                  onClick={() => setScope('module')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
                >
                  <Users className="w-3.5 h-3.5 text-[#FFD100]" />
                  Voir tous les participants du module {entry.moduleCode} ({moduleRecords.length})
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 text-left font-semibold w-10">#</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Session</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Lieu</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Matricule</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Nom & Prénoms</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Poste / Fonction</th>
                  <th className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">Présence</th>
                  {hasAnyEvaluationData && (
                    <th className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">
                      Moyenne / Éval.
                    </th>
                  )}
                  <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredRecords.map((r, idx) => {
                  const isPresent = r.statutGlobal === 'Présent';
                  const dateDisplay =
                    r.dateFin && r.dateFin !== r.dateDebut
                      ? `${r.dateDebut} → ${r.dateFin}`
                      : r.dateDebut;
                  const presenceDetail = r.presenceJour2
                    ? `J1: ${r.presenceJour1 || '—'} · J2: ${r.presenceJour2}`
                    : r.presenceJour1 || '—';

                  return (
                    <tr
                      key={`${r.idSession}-${r.matricule}-${idx}`}
                      className="hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded font-mono font-semibold text-[11px] ${
                            r.idSession.startsWith('SAJ-') || r.idSession === 'Session'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-[#EBF2FC] text-[#003B82]'
                          }`}
                        >
                          {r.idSession}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {dateDisplay}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 min-w-[160px]">
                        {r.lieu || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {r.matricule || '—'}
                      </td>
                      <td className="py-2.5 px-3 min-w-[180px]">
                        <div className="font-semibold text-[#0B1F3A]">{r.nomPrenoms}</div>
                        {r.nomDansLeRapport &&
                          r.nomDansLeRapport !== '—' &&
                          r.nomDansLeRapport.toLowerCase() !== r.nomPrenoms.toLowerCase() && (
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Rapport : {r.nomDansLeRapport}
                            </div>
                          )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 min-w-[150px]">
                        {r.fonction || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center text-[11px] text-slate-600 whitespace-nowrap">
                        {presenceDetail}
                      </td>
                      {hasAnyEvaluationData && (
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {typeof r.moyenne === 'number' || r.resultatEvaluation ? (
                            (() => {
                              const elig = evaluateParticipantCertificateEligibility(r, 75);
                              return (
                                <span
                                  title={elig.reason}
                                  className={`inline-flex items-center px-2 py-0.5 rounded font-semibold text-[11px] border ${
                                    elig.eligible
                                      ? 'bg-sky-50 border-sky-200 text-[#003B82]'
                                      : 'bg-amber-50 border-amber-200 text-amber-800'
                                  }`}
                                >
                                  {elig.moyenneDisplay || r.resultatEvaluation}
                                </span>
                              );
                            })()
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {isPresent ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
                            Présent
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[11px]">
                            Absent
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>
            {formatNumberFR(filteredRecords.length)} ligne{filteredRecords.length > 1 ? 's' : ''}{' '}
            affichée{filteredRecords.length > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-md border border-slate-300 bg-white text-xs text-slate-700 hover:bg-slate-100 font-medium transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
