import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderCheck,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  MONTHLY_DATA,
  ParticipantEntry,
  formatNumberFR,
} from '../data/hse2026Data';
import { CsvParticipantRecord } from '../data/participantsCsv2026';
import { buildCombinedParticipants } from '../data/participantsDirectory';
import {
  ArchiveExcelReportResult,
  archiveParticipantsExcelReport,
} from '../utils/excelAutoArchive';
import { evaluateParticipantCertificateEligibility } from '../utils/sharepointLinksImporter';

interface ParticipantsDirectoryPanelProps {
  year: number;
  entries?: ParticipantEntry[];
  initialMoisNum?: number | 'ALL';
  resetKey?: string | number | boolean;
  maxTableHeightClass?: string;
}

export const ParticipantsDirectoryPanel: React.FC<ParticipantsDirectoryPanelProps> = ({
  year,
  entries = [],
  initialMoisNum = 'ALL',
  resetKey,
  maxTableHeightClass = 'max-h-[420px]',
}) => {
  const [selectedMoisNum, setSelectedMoisNum] = useState<number | 'ALL'>(initialMoisNum);
  const [selectedModule, setSelectedModule] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Présent' | 'Absent'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isArchivingExcel, setIsArchivingExcel] = useState(false);
  const [excelArchiveStatus, setExcelArchiveStatus] = useState<ArchiveExcelReportResult | null>(
    null,
  );

  useEffect(() => {
    setSelectedMoisNum(initialMoisNum);
    setSelectedModule('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
  }, [initialMoisNum, resetKey]);

  const yearRecords = useMemo<CsvParticipantRecord[]>(
    () => buildCombinedParticipants(year, entries),
    [year, entries],
  );

  const monthRecords = useMemo(() => {
    if (selectedMoisNum === 'ALL') return yearRecords;
    return yearRecords.filter((r) => r.moisNum === selectedMoisNum);
  }, [yearRecords, selectedMoisNum]);

  const availableModules = useMemo(() => {
    return Array.from(new Set(monthRecords.map((r) => r.module))).sort((a, b) =>
      a.localeCompare(b, 'fr'),
    );
  }, [monthRecords]);

  useEffect(() => {
    if (selectedModule !== 'ALL' && !availableModules.includes(selectedModule)) {
      setSelectedModule('ALL');
    }
  }, [availableModules, selectedModule]);

  const moduleAndQueryRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthRecords.filter((r) => {
      if (selectedModule !== 'ALL' && r.module !== selectedModule) return false;
      if (!q) return true;
      return (
        r.nomPrenoms.toLowerCase().includes(q) ||
        r.nomDansLeRapport.toLowerCase().includes(q) ||
        r.matricule.toLowerCase().includes(q) ||
        r.fonction.toLowerCase().includes(q) ||
        r.module.toLowerCase().includes(q) ||
        r.lieu.toLowerCase().includes(q) ||
        r.idSession.toLowerCase().includes(q)
      );
    });
  }, [monthRecords, selectedModule, searchQuery]);

  const statusCounts = useMemo(() => {
    let presents = 0;
    let absents = 0;
    moduleAndQueryRecords.forEach((r) => {
      if (r.statutGlobal === 'Présent') presents += 1;
      else if (r.statutGlobal === 'Absent') absents += 1;
    });
    return {
      all: moduleAndQueryRecords.length,
      presents,
      absents,
    };
  }, [moduleAndQueryRecords]);

  const filteredRecords = useMemo(() => {
    if (statusFilter === 'ALL') return moduleAndQueryRecords;
    return moduleAndQueryRecords.filter((r) => r.statutGlobal === statusFilter);
  }, [moduleAndQueryRecords, statusFilter]);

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

  const selectedMonthLabel =
    selectedMoisNum === 'ALL'
      ? 'tous_mois'
      : (MONTHLY_DATA.find((m) => m.moisNum === selectedMoisNum)?.mois ?? `mois_${selectedMoisNum}`)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');

  const selectedMonthDisplay =
    selectedMoisNum === 'ALL'
      ? 'Tous les mois'
      : (MONTHLY_DATA.find((m) => m.moisNum === selectedMoisNum)?.mois ?? `Mois ${selectedMoisNum}`);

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

  const handleExportExcel = async () => {
    if (filteredRecords.length === 0 || isArchivingExcel) return;
    setIsArchivingExcel(true);
    try {
      const result = await archiveParticipantsExcelReport({
        records: filteredRecords,
        year,
        slug: selectedMonthLabel,
        formationLabel: selectedModule !== 'ALL' ? selectedModule : undefined,
        moisLabel: selectedMonthDisplay,
        triggerDownload: true,
      });
      setExcelArchiveStatus(result);
    } finally {
      setIsArchivingExcel(false);
    }
  };

  return (
    <div className="flex flex-col min-h-0">
      {/* Summary KPI Strip */}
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

      {/* Filters */}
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

        <select
          value={selectedMoisNum}
          onChange={(e) =>
            setSelectedMoisNum(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
          }
          aria-label="Filtrer par mois"
          className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus-visible:outline-2 focus-visible:outline-[#003B82]"
        >
          <option value="ALL">Tous les mois</option>
          {MONTHLY_DATA.map((m) => (
            <option key={m.moisNum} value={m.moisNum}>
              {m.mois}
            </option>
          ))}
        </select>

        <select
          value={selectedModule}
          onChange={(e) => setSelectedModule(e.target.value)}
          aria-label="Filtrer par module"
          className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 max-w-[220px] focus-visible:outline-2 focus-visible:outline-[#003B82]"
        >
          <option value="ALL">Tous les modules ({availableModules.length})</option>
          {availableModules.map((mod) => (
            <option key={mod} value={mod}>
              {mod}
            </option>
          ))}
        </select>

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
            {excelArchiveStatus.localSavedPath ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-200 text-[11px] font-medium text-emerald-800">
                <FolderCheck className="w-3 h-3" />
                Local : {excelArchiveStatus.localSavedPath}
              </span>
            ) : (
              <span className="text-[11px] text-slate-600">
                (Téléchargé localement ; activez le pont local ou sélectionnez le dossier Excel dans Certificats → Paramètres pour archivage auto direct)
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
      <div className={`overflow-auto ${maxTableHeightClass}`}>
        {filteredRecords.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            {year !== 2026 && yearRecords.length === 0
              ? `Aucune donnée nominative disponible pour l’année ${year} (le fichier CSV couvre février à octobre 2026 ; les ajouts nominatifs saisis apparaîtront ici).`
              : 'Aucun participant ne correspond aux critères sélectionnés pour cette période.'}
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold w-10">#</th>
                <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Session</th>
                <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Date</th>
                <th className="py-2.5 px-3 text-left font-semibold">Module & Lieu</th>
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
                        title={
                          r.idSession.startsWith('RAP-')
                            ? 'Enregistré automatiquement depuis Rapport de formation'
                            : r.idSession.startsWith('SAJ-')
                              ? 'Ajout manuel'
                              : 'Session programme HSE'
                        }
                        className={`inline-flex items-center px-2 py-0.5 rounded font-mono font-semibold text-[11px] ${
                          r.idSession.startsWith('RAP-')
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : r.idSession.startsWith('SAJ-')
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
                    <td className="py-2.5 px-3 min-w-[180px]">
                      <div className="font-medium text-slate-900">{r.module}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{r.lieu || '—'}</div>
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

      {/* Summary footer line */}
      <div className="px-5 py-2 border-t border-slate-200 bg-slate-50 text-xs text-slate-500 shrink-0">
        {formatNumberFR(filteredRecords.length)} ligne{filteredRecords.length > 1 ? 's' : ''} affichée
        {filteredRecords.length > 1 ? 's' : ''}
      </div>
    </div>
  );
};
