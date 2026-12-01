import React from 'react';
import { PracticalModule, TrainingReport } from '../types/report';
import { calculateEvaluationStats, buildAttendanceSummary } from '../utils/calculations';
import { CRITERIA_DEFINITIONS } from '../utils/excelParser';
import {
  getParticipantAttendanceCounts,
  getParticipantAttendanceValue,
  normalizePresenceLabel,
  resolveEffectiveAttendanceColumns,
} from '../utils/dateHelper';
import { getCourseEvaluationRule } from '../utils/evaluationHelper';
import { resolveSatisfactionRowDisplayName } from '../utils/satisfactionSync';
import {
  parseObjectiveItems,
  resolveSessionTitles,
  resolveTheoreticalModules,
  buildConclusionFromReport,
} from '../utils/syllabusHelper';
import { SatisfactionChart } from './SatisfactionChart';
import { EvaluationScaleCard } from './EvaluationScaleCard';

interface ReportPreviewProps {
  report: TrainingReport;
  onChangeReport?: (updated: TrainingReport) => void;
}

function formatProgrammePoint(text: string): string {
  const trimmed = (text || '').trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function formatSessionTitle(title: string | undefined, fallback: string): string {
  const cleaned = (title || '')
    .trim()
    .replace(/^\d+(?:\.\d+)*\.?\s*[-–:]?\s*/, '');
  return cleaned || fallback;
}

export const ReportPreview: React.FC<ReportPreviewProps> = ({
  report,
  onChangeReport,
}) => {
  const activeEvalRule = getCourseEvaluationRule(report.intitule, report.noteMax);
  const evalStats = calculateEvaluationStats(
    report.evaluations,
    activeEvalRule.passThreshold,
    activeEvalRule.noteMax,
    report.intitule
  );

  const attendanceSummary =
    report.remarqueAssiduite ||
    buildAttendanceSummary(report.participants, report.datesAssiduiteList);

  const attendanceColumns = resolveEffectiveAttendanceColumns(report);
  const { presentCount, absentCount } = getParticipantAttendanceCounts(
    report.participants,
    attendanceColumns,
    report.datesAssiduiteList
  );

  // Common Logo component for top-right of every report page
  const ReportPageLogo = ({
    className = 'w-[84px] h-[76px]',
    imgClassName = 'w-48 h-[136px]',
  }: {
    className?: string;
    imgClassName?: string;
  }) => (
    <div
      className={`overflow-hidden flex items-center justify-center shrink-0 select-none ${className}`}
    >
      <img
        src="/assets/aistudio/Image1_25ce6691.png"
        alt="Logo Yas"
        className={`${imgClassName} max-w-none shrink-0 pointer-events-none`}
      />
    </div>
  );

  // Common Header component for pages 2 to 5
  const PageHeader = () => (
    <div className="flex items-center justify-between gap-4 border-b border-[#0e7490] pb-2 mb-5">
      <span className="text-[11px] font-bold text-[#1e3a5f] uppercase tracking-wide">
        RAPPORT DE FORMATION
      </span>
      <div className="flex items-center gap-3">
        <span className="text-[11px] font-bold text-[#1e3a5f] uppercase tracking-wide text-right">
          {report.intitule} | {report.dates}
        </span>
        <ReportPageLogo className="w-16 h-14" imgClassName="w-36 h-[102px]" />
      </div>
    </div>
  );

  // Common Footer component
  const PageFooter = ({ pageNumber }: { pageNumber: number }) => (
    <div className="mt-auto pt-4 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500 font-medium">
      <span>{report.lieu}</span>
      <span>Page {pageNumber}</span>
    </div>
  );

  return (
    <div className="report-print-container w-full max-w-[850px] mx-auto space-y-8 print:space-y-0 print:m-0 print:p-0">
      {/* ================= PAGE 1 ================= */}
      <section className="pdf-page bg-white p-8 md:p-12 shadow-md print:shadow-none border border-slate-200 print:border-none min-h-[1120px] flex flex-col text-slate-800 text-[13px] leading-relaxed relative">
        <div className="flex-1">
          {/* Top Title Banner */}
          <div className="relative pt-4 pb-5 text-center">
            <div className="pdf-page-logo-wrap flex justify-end mb-2 sm:mb-0 sm:absolute sm:top-0 sm:right-0">
              <ReportPageLogo className="w-[84px] h-[76px]" imgClassName="w-48 h-[136px]" />
            </div>
            <h1 className="pdf-page-title text-2xl md:text-3xl font-extrabold text-[#1e3a5f] tracking-tight uppercase sm:px-24">
              RAPPORT DE FORMATION
            </h1>
            <p className="pdf-page-subtitle text-sm md:text-base font-semibold text-slate-600 tracking-wider uppercase mt-2 sm:px-24">
              {report.intitule}
            </p>
            <div className="w-full h-[3px] bg-[#0e7490] mt-4 mb-6" />
          </div>

          {/* Cartouche Table */}
          <div className="border border-slate-300 rounded-xs overflow-hidden mb-10 text-[12.5px]">
            <table className="w-full border-collapse">
              <tbody>
                <tr className="border-b border-slate-200">
                  <td className="w-1/3 py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Intitulé
                  </td>
                  <td className="py-2 px-4 font-semibold text-slate-900">{report.intitule}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Formateur
                  </td>
                  <td className="py-2 px-4 font-bold text-[#1e3a5f]">{report.formateur}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Dates
                  </td>
                  <td className="py-2 px-4 text-slate-800">{report.dates}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Durée
                  </td>
                  <td className="py-2 px-4 text-slate-800">{report.duree}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Lieu
                  </td>
                  <td className="py-2 px-4 text-slate-800">{report.lieu}</td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Nombre de participants présents
                  </td>
                  <td className="py-2 px-4 font-semibold text-slate-900 tabular-nums">
                    {presentCount}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 bg-slate-50 font-medium text-slate-600 border-r border-slate-200">
                    Nombre de participants absents
                  </td>
                  <td className="py-2 px-4 font-semibold text-slate-900 tabular-nums">
                    {absentCount}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 1. OBJECTIFS DE LA FORMATION */}
          <div className="mb-8">
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
              1. OBJECTIFS DE LA FORMATION
            </h2>
            {(() => {
              const objectiveItems = parseObjectiveItems(report.objectifs);
              if (objectiveItems.length > 1) {
                return (
                  <div className="space-y-1.5 text-slate-700">
                    <p className="text-slate-700">
                      À l'issue de la formation, les participants sont en mesure de :
                    </p>
                    <ul className="space-y-1 pl-1">
                      {objectiveItems.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 leading-normal"
                        >
                          <span className="text-[#0e7490] font-bold select-none">
                            •
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              }
              return (
                <p className="text-justify text-slate-700 leading-normal">
                  {report.objectifs}
                </p>
              );
            })()}
          </div>

          {/* 2. PARTICIPANTS ET ASSIDUITÉ */}
          <div>
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
              2. PARTICIPANTS ET ASSIDUITÉ
            </h2>

            <div className="border border-slate-300 overflow-hidden mb-3 text-[12px]">
              <table className="w-full border-collapse">
                <thead className="bg-[#1e3a5f] text-white">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600 w-24">
                      Matricule
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600">
                      Nom et prénoms
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600">
                      Fonction
                    </th>
                    {attendanceColumns.map((d, colIdx) => (
                      <th
                        key={d || colIdx}
                        className="py-2.5 px-3 text-center font-semibold border-r border-slate-600 min-w-[105px] whitespace-nowrap text-[11.5px]"
                      >
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {report.participants.map((p, idx) => (
                    <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                      <td className="py-2 px-3 font-mono text-slate-700 border-r border-slate-200">
                        {p.matricule || '-'}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200">
                        {p.nom || `Participant ${idx + 1}`}
                      </td>
                      <td className="py-2 px-3 text-slate-600 border-r border-slate-200">
                        {p.fonction}
                      </td>
                      {attendanceColumns.map((d) => {
                        const status = normalizePresenceLabel(
                          getParticipantAttendanceValue(
                            p.assiduite,
                            d,
                            report.datesAssiduiteList
                          )
                        );
                        return (
                          <td
                            key={d}
                            className={`py-2 px-3 text-center font-medium border-r border-slate-200 ${
                              status === 'Absent' || status === 'Absente'
                                ? 'text-rose-700 font-semibold'
                                : 'text-slate-800'
                            }`}
                          >
                            {status}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-slate-600 italic mt-2">{attendanceSummary}</p>

            {/* Photo / Scan de la fiche de présence signée */}
            {report.attendancePhotoUrl && (
              <div className="mt-4 border border-slate-300 rounded-xs bg-slate-50/70 p-3 break-inside-avoid">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#1e3a5f] uppercase tracking-wide mb-2">
                  <span>Fiche de présence originale signée</span>
                  <span className="text-[10px] font-normal text-slate-500">
                    Pièce justificative d'émargement
                  </span>
                </div>
                <div className="bg-white border border-slate-200 p-2 flex items-center justify-center">
                  {report.attendancePhotoUrl.startsWith('data:application/pdf') ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Conversion du document PDF en image en cours...
                    </div>
                  ) : (
                    <img
                      src={report.attendancePhotoUrl}
                      alt="Fiche de présence originale signée"
                      className="w-full max-h-[460px] object-contain mx-auto"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <PageFooter pageNumber={1} />
      </section>

      {/* ================= PAGE 2 ================= */}
      <section className="pdf-page bg-white p-8 md:p-12 shadow-md print:shadow-none border border-slate-200 print:border-none min-h-[1120px] flex flex-col text-slate-800 text-[12.5px] leading-relaxed relative">
        <PageHeader />

        <div className="flex-1 space-y-5">
          <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490]">
            3. PROGRAMME DE LA FORMATION
          </h2>

          <p className="text-justify text-slate-700">{report.programmeIntro}</p>

          {/* Structured 2-Column PROGRAMMES Card matching image specification */}
          {(() => {
            const theoModules = resolveTheoreticalModules(report);
            const visiblePracticalModules = (report.sessionPratiqueModules || []).filter(
              (mod) =>
                (mod.points || []).some((pt) => pt.trim().length > 0) ||
                (mod.titre.trim().length > 0 &&
                  !/non indiqué dans le syllabus|aucune partie pratique/i.test(mod.titre))
            );
            const { theoriqueTitle, pratiqueTitle } = resolveSessionTitles(report);

            return (
              <div className="border border-[#002060] rounded-xs overflow-hidden bg-white text-[11.5px] leading-relaxed">
                {/* Top Dark Navy Header Banner */}
                <div className="bg-[#002060] text-white text-center py-2.5 px-4 font-extrabold text-base uppercase tracking-wider">
                  PROGRAMMES
                </div>

                {/* 2-Column Grid */}
                <div className="grid grid-cols-2 divide-x border-t border-[#002060] divide-[#002060]">
                  {/* Left Column: PARTIE THÉORIQUE */}
                  <div className="p-4 space-y-3 bg-white">
                    <div className="text-center font-bold text-[#002060] uppercase underline text-[12px] tracking-wide mb-3">
                      {theoriqueTitle}
                    </div>

                    {theoModules.length > 0 ? (
                      <ol className="space-y-2.5">
                        {theoModules.map((mod: PracticalModule, idx: number) => (
                          <li key={idx} className="space-y-0.5">
                            <div className="font-bold text-[#002060] text-[11.5px] leading-snug flex items-start gap-1">
                              <span className="shrink-0">{idx + 1}.</span>
                              <span>{formatProgrammePoint(mod.titre)}</span>
                            </div>
                            {mod.points.length > 0 && (
                              <ul className="pl-4 space-y-0.5 text-slate-700">
                                {mod.points.map((pt: string, pIdx: number) => (
                                  <li key={pIdx} className="flex items-start gap-1.5 leading-snug">
                                    <span className="text-[#002060] font-bold select-none text-[9px] mt-1">•</span>
                                    <span>{formatProgrammePoint(pt)}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="py-6 text-center text-slate-400 italic text-[11px]">
                        Aucun point théorique renseigné.
                      </div>
                    )}
                  </div>

                  {/* Right Column: PARTIE PRATIQUE */}
                  <div className="p-4 space-y-3 bg-white">
                    <div className="text-center font-bold text-[#002060] uppercase underline text-[12px] tracking-wide mb-3">
                      {pratiqueTitle}
                    </div>

                    {visiblePracticalModules.length > 0 ? (
                      <ol className="space-y-2.5">
                        {visiblePracticalModules.map((mod: PracticalModule, idx: number) => (
                          <li key={idx} className="space-y-0.5">
                            <div className="font-bold text-[#002060] text-[11.5px] leading-snug flex items-start gap-1">
                              <span className="shrink-0">{idx + 1}.</span>
                              <span>{formatProgrammePoint(mod.titre)}</span>
                            </div>
                            {mod.points.length > 0 && (
                              <ul className="pl-4 space-y-0.5 text-slate-700">
                                {mod.points.map((pt: string, pIdx: number) => (
                                  <li key={pIdx} className="flex items-start gap-1.5 leading-snug">
                                    <span className="text-[#002060] font-bold select-none text-[9px] mt-1">•</span>
                                    <span>{formatProgrammePoint(pt)}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="py-8 text-center text-slate-400 italic text-[11px]">
                        Aucune session pratique pour ce module.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        <PageFooter pageNumber={2} />
      </section>

      {/* ================= PAGE 3 ================= */}
      <section className="pdf-page bg-white p-8 md:p-12 shadow-md print:shadow-none border border-slate-200 print:border-none min-h-[1120px] flex flex-col text-slate-800 text-[12.5px] leading-relaxed relative">
        <PageHeader />

        <div className="flex-1 space-y-6">
          {/* 4. MÉTHODES ET OUTILS PÉDAGOGIQUES */}
          <div>
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
              4. MÉTHODES ET OUTILS PÉDAGOGIQUES
            </h2>
            <p className="text-slate-700 mb-2">
              Les méthodes pédagogiques utilisées au cours de la session comprennent :
            </p>
            <ul className="space-y-1 pl-1 text-slate-700">
              {report.methodesPedagogiques.map((m, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-slate-400 select-none">•</span>
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* 5. ÉVALUATION DES ACQUIS */}
          <div className="space-y-3.5 pt-2">
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490]">
              5. ÉVALUATION DES ACQUIS
            </h2>

            <p className="text-justify text-slate-700">
              L'évaluation des acquis techniques a permis de vérifier les connaissances et les
              compétences des participants à l'issue de la formation.
            </p>

            {/* Barème automatique de la formation */}
            <EvaluationScaleCard
              courseTitle={report.intitule}
              rule={activeEvalRule}
              compact
            />

            {/* Individual Evaluation Table */}
            <div className="border border-slate-300 overflow-hidden text-[12px]">
              <table className="w-full border-collapse">
                <thead className="bg-[#1e3a5f] text-white">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600">
                      Participant
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600 w-28">
                      Évaluation initiale
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600 w-28">
                      Évaluation finale
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600 w-36">
                      Résultat
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold">Observation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {report.evaluations.map((ev, i) => (
                    <tr key={i} className={i % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 border-r border-slate-200">
                        {ev.nom || `Participant ${i + 1}`}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono text-slate-700 border-r border-slate-200">
                        {ev.scoreInitial}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono font-bold text-slate-900 border-r border-slate-200">
                        {ev.scoreFinal}
                      </td>
                      <td className="py-2.5 px-3 text-left font-semibold border-r border-slate-200 whitespace-nowrap">
                        <span
                          className={
                            ev.resultat === 'Acquis'
                              ? 'text-emerald-700'
                              : ev.resultat === 'Repasser le test'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }
                        >
                          {ev.resultat}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 text-xs">{ev.observation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary Statistics Table */}
            <div className="border border-blue-200 bg-blue-50/40 rounded-xs overflow-hidden mt-4 text-[12px]">
              <table className="w-full border-collapse">
                <thead className="bg-[#1e3a5f]/10 text-slate-800 border-b border-blue-200">
                  <tr>
                    <th className="py-2.5 px-3 text-center font-semibold border-r border-blue-200 w-1/3">
                      Participants évalués
                    </th>
                    <th className="py-2.5 px-3 text-center font-semibold border-r border-blue-200 w-1/3">
                      Participants ayant atteint le seuil
                    </th>
                    <th className="py-2.5 px-3 text-center font-semibold w-1/3">
                      Taux de réussite
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white text-center font-bold font-mono text-slate-900">
                    <td className="py-3 px-3 border-r border-blue-100">
                      {evalStats.participantsEvalues}
                    </td>
                    <td className="py-3 px-3 border-r border-blue-100">
                      {evalStats.participantsReussite}
                    </td>
                    <td className="py-3 px-3 text-emerald-700">
                      {evalStats.tauxReussite} %
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {report.remarqueEvaluation &&
              !report.remarqueEvaluation.toLowerCase().includes('moyenne') && (
                <p className="text-xs text-slate-500 italic mt-1">
                  {report.remarqueEvaluation}
                </p>
              )}
          </div>
        </div>

        <PageFooter pageNumber={3} />
      </section>

      {/* ================= PAGE 4 ================= */}
      <section className="pdf-page bg-white p-8 md:p-12 shadow-md print:shadow-none border border-slate-200 print:border-none min-h-[1120px] flex flex-col text-slate-800 text-[12px] leading-relaxed relative">
        <PageHeader />

        <div className="flex-1 space-y-6">
          {/* 6. RÉSULTATS DE L'ENQUÊTE DE SATISFACTION */}
          <div>
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
              6. RÉSULTATS DE L'ENQUÊTE DE SATISFACTION
            </h2>

            <p className="text-slate-600 mb-1">{report.echelleSatisfaction}</p>
            <p className="text-slate-700 mb-3">
              Le taux de satisfaction global enregistré pour cette session est de{' '}
              <strong className="text-slate-900 font-bold">{report.tauxSatisfactionGlobal} %</strong>. Les notes et pourcentages ci-dessous reprennent les sept critères A à G renseignés pour chaque participant.
            </p>

            {/* Satisfaction Table */}
            <div className="border border-slate-300 overflow-hidden mb-3">
              <table className="w-full border-collapse">
                <thead className="bg-[#1e3a5f] text-white">
                  <tr>
                    <th className="py-2 px-3 text-left font-semibold border-r border-slate-600">
                      Participant
                    </th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">A</th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">B</th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">C</th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">D</th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">E</th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">F</th>
                    <th className="py-2 px-1.5 text-left font-semibold border-r border-slate-600 w-11">G</th>
                    <th className="py-2 px-3 text-left font-semibold w-24">
                      Taux (%)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {report.satisfactionRows.map((s, idx) => {
                    const participantPct = Math.round(((s.moyenne || 0) / 4) * 100);
                    return (
                      <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                        <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200">
                          {resolveSatisfactionRowDisplayName(
                            s,
                            idx,
                            report.participants
                          )}
                        </td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.a}</td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.b}</td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.c}</td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.d}</td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.e}</td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.f}</td>
                        <td className="py-2 px-1.5 text-left font-mono border-r border-slate-200">{s.g}</td>
                        <td className="py-2 px-3 text-left font-mono font-bold text-[#1e3a5f] tabular-nums">
                          {participantPct} %
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Criteria Legend */}
            <p className="text-[11px] text-slate-600 mb-3 leading-tight">
              <strong>Lecture des critères : </strong>
              {['a', 'b', 'c', 'd', 'e', 'f', 'g']
                .map((k, idx) => `${k.toUpperCase()}. ${CRITERIA_DEFINITIONS[idx]?.label || ''}`)
                .filter(Boolean)
                .join(' ; ')}
              .
            </p>

            {/* Profil d'évaluation par critère (Notes / 4) */}
            <div className="my-3.5 break-inside-avoid">
              <SatisfactionChart
                rows={report.satisfactionRows}
                tauxGlobal={report.tauxSatisfactionGlobal}
                compact
              />
            </div>

            {/* Qualitative Feedback */}
            <div className="space-y-3 text-[12px]">
              <div className="break-inside-avoid">
                <strong className="text-slate-900 block mb-1">Principaux points forts exprimés :</strong>
                {(() => {
                  const text = report.pointsFortsExprimes;
                  if (!text) return <span className="text-slate-400 italic">Aucun point fort enregistré.</span>;
                  const rawLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
                  const items: string[] = [];
                  for (const line of rawLines) {
                    if (line.includes('•') && line.indexOf('•') !== line.lastIndexOf('•')) {
                      const parts = line.split('•').map((p) => p.trim()).filter(Boolean);
                      items.push(...parts);
                    } else if (line.includes('•')) {
                      const parts = line.split('•').map((p) => p.trim()).filter(Boolean);
                      items.push(...parts);
                    } else {
                      items.push(line);
                    }
                  }
                  if (items.length === 0) return <span>{text}</span>;
                  return (
                    <ul className="space-y-1 pl-1">
                      {items.map((line, idx) => {
                        const cleaned = line.replace(/^[-•*]\s*/, '').trim();
                        if (!cleaned) return null;
                        return (
                          <li key={idx} className="flex items-start gap-2 text-slate-700 text-left leading-relaxed">
                            <span className="text-[#1e3a5f] font-bold select-none">•</span>
                            <span className="flex-1">{cleaned}</span>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
              </div>

              <div className="break-inside-avoid">
                <strong className="text-slate-900 block mb-1">Suggestions recueillies :</strong>
                {(() => {
                  const text = report.suggestionsRecueillies;
                  if (!text) return <span className="text-slate-400 italic">Aucune suggestion enregistrée.</span>;
                  const rawLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
                  const items: string[] = [];
                  for (const line of rawLines) {
                    if (line.includes('•') && line.indexOf('•') !== line.lastIndexOf('•')) {
                      const parts = line.split('•').map((p) => p.trim()).filter(Boolean);
                      items.push(...parts);
                    } else if (line.includes('•')) {
                      const parts = line.split('•').map((p) => p.trim()).filter(Boolean);
                      items.push(...parts);
                    } else {
                      items.push(line);
                    }
                  }
                  if (items.length === 0) return <span>{text}</span>;
                  return (
                    <ul className="space-y-1 pl-1">
                      {items.map((line, idx) => {
                        const cleaned = line.replace(/^[-•*]\s*/, '').trim();
                        if (!cleaned) return null;
                        return (
                          <li key={idx} className="flex items-start gap-2 text-slate-700 text-left leading-relaxed">
                            <span className="text-[#1e3a5f] font-bold select-none">•</span>
                            <span className="flex-1">{cleaned}</span>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* 7. RECOMMANDATIONS ET PLAN D'ACTIONS POST-FORMATION */}
          <div className="pt-2 break-inside-avoid">
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
              7. RECOMMANDATIONS ET PLAN D'ACTIONS POST-FORMATION
            </h2>

            <div className="border border-slate-300 overflow-hidden mb-3">
              <table className="w-full border-collapse">
                <thead className="bg-[#1e3a5f] text-white">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600 w-32">
                      Catégorie
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600 w-40">
                      Situation constatée
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-600">
                      Action recommandée
                    </th>
                    <th className="py-2.5 px-3 text-left font-semibold w-40">
                      Pilotage des actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {report.planActions.map((row, idx) => (
                    <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                      <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200 align-top">
                        {row.categorie}
                      </td>
                      <td className="py-2 px-3 text-slate-700 border-r border-slate-200 align-top text-left">
                        {row.situationConstatee}
                      </td>
                      <td className="py-2 px-3 text-slate-700 border-r border-slate-200 align-top text-left">
                        {row.actionsRecommandees}
                      </td>
                      <td className="py-2 px-3 text-slate-600 align-top whitespace-pre-line text-[11px]">
                        {row.pilotageActions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        </div>

        <PageFooter pageNumber={4} />
      </section>

      {/* ================= PAGE 5 ================= */}
      <section className="pdf-page bg-white p-8 md:p-12 shadow-md print:shadow-none border border-slate-200 print:border-none min-h-[1120px] flex flex-col text-slate-800 text-[12.5px] leading-relaxed relative">
        <PageHeader />

        <div className="flex-1 space-y-6">
          {/* 8. CONCLUSION GÉNÉRALE */}
          <div className="break-inside-avoid">
            <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
              8. CONCLUSION GÉNÉRALE
            </h2>

            <div className="space-y-3 text-justify text-slate-700">
              {buildConclusionFromReport(report).split('\n\n').map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </div>

          {/* 9. PHOTOS ILLUSTRATIVES DE LA FORMATION THÉORIQUE ET PRATIQUE */}
          {report.photos && report.photos.length > 0 && (
            <div className="pt-2">
              <h2 className="text-base font-bold text-[#1e3a5f] uppercase tracking-tight pb-1 border-b-2 border-[#0e7490] mb-3">
                9. PHOTOS ILLUSTRATIVES DE LA FORMATION THÉORIQUE ET PRATIQUE
              </h2>

              {/* Photos Grid - Real Natural Scale */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {report.photos.map((photo, idx) => (
                  <div
                    key={photo.id || idx}
                    className="p-2 bg-slate-50/80 border border-slate-200 rounded-xs flex flex-col items-center justify-between gap-2 break-inside-avoid"
                  >
                    <div className="w-full bg-white border border-slate-200 rounded-xs p-1.5 flex items-center justify-center overflow-hidden">
                      <img
                        src={photo.url}
                        alt={`Photo ${idx + 1}`}
                        className="max-w-full max-h-[380px] w-auto h-auto object-contain rounded-xs"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        <PageFooter pageNumber={5} />
      </section>
    </div>
  );
};
