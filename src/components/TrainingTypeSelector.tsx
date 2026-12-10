import React, { useEffect, useState } from 'react';
import {
  allSyllabusCourses,
  applySyllabusToReport,
  getAllSyllabusCourses,
  subscribeSyllabiChange,
} from '../utils/syllabusHelper';
import { getCourseEvaluationRule, normalizeForComparison } from '../utils/evaluationHelper';
import { SyllabusItem, TrainingReport } from '../types/report';
import {
  BookOpen,
  Check,
  Clock,
  Sparkles,
  Award,
  Download,
  FolderArchive,
  Loader2,
} from 'lucide-react';
import {
  downloadAllSyllabiZip,
  downloadSingleSyllabusPdf,
} from '../utils/syllabusPdfExporter';

interface TrainingTypeSelectorProps {
  currentReport: TrainingReport;
  onSelectCourse: (updatedReport: TrainingReport) => void;
  onDownloadPdfForCourse?: (updatedReport: TrainingReport) => void;
  onClose?: () => void;
}

export const TrainingTypeSelector: React.FC<TrainingTypeSelectorProps> = ({
  currentReport,
  onSelectCourse,
  onDownloadPdfForCourse,
  onClose,
}) => {
  const [courses, setCourses] = useState<SyllabusItem[]>(() => getAllSyllabusCourses());
  const [selectedCourseName, setSelectedCourseName] = useState<string>(currentReport.intitule);
  const [confirmModalCourse, setConfirmModalCourse] = useState<SyllabusItem | null>(null);
  const [isDownloadingSyllabusPdf, setIsDownloadingSyllabusPdf] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);

  useEffect(() => {
    return subscribeSyllabiChange((next) => setCourses(next));
  }, []);

  const handleDownloadSyllabusPdf = async (course: SyllabusItem) => {
    setIsDownloadingSyllabusPdf(true);
    try {
      await downloadSingleSyllabusPdf(course);
    } catch (err) {
      console.error('Erreur téléchargement syllabus PDF:', err);
    } finally {
      setIsDownloadingSyllabusPdf(false);
    }
  };

  const handleDownloadAllZip = async () => {
    setIsDownloadingZip(true);
    try {
      await downloadAllSyllabiZip(courses.length > 0 ? courses : allSyllabusCourses);
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const handleApply = (course: SyllabusItem) => {
    const updated = applySyllabusToReport(course, currentReport);
    setSelectedCourseName(course.Formation);
    onSelectCourse(updated);
    setConfirmModalCourse(null);
    if (onClose) onClose();
  };

  const handleDownloadPdf = (course: SyllabusItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = applySyllabusToReport(course, currentReport);
    setSelectedCourseName(course.Formation);
    if (onDownloadPdfForCourse) {
      onDownloadPdfForCourse(updated);
    } else {
      onSelectCourse(updated);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#1e3a5f]" />
            Types de formation & Syllabi pré-enregistrés
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Cliquez sur un type de formation pour afficher et injecter automatiquement son syllabus
            officiel. Tous les champs restent modifiables à tout moment.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isDownloadingZip}
            onClick={() => void handleDownloadAllZip()}
            title="Télécharger tous les syllabus officiels regroupés dans une archive ZIP"
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1e3a5f] hover:bg-[#162c46] disabled:opacity-60 rounded-xl transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
          >
            {isDownloadingZip ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#FFD100]" />
            ) : (
              <FolderArchive className="w-4 h-4 text-[#FFD100]" />
            )}
            <span>Télécharger l'ensemble des syllabus (.zip)</span>
          </button>
        </div>
      </div>

      {/* Grid of courses */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {courses.map((course, idx) => {
          const activeTitleNorm = normalizeForComparison(selectedCourseName);
          const courseNorm = normalizeForComparison(course.Formation);
          const isSelected =
            activeTitleNorm === courseNorm ||
            (activeTitleNorm === 'travail en hauteur' &&
              courseNorm.startsWith('travail en hauteur')) ||
            (activeTitleNorm.includes('grief') && courseNorm.includes('grief'));
          const parsedMax = course['Note max'] ? parseInt(course['Note max'], 10) : undefined;
          const evalRule = getCourseEvaluationRule(course.Formation, parsedMax);

          return (
            <div
              key={course.Formation}
              onClick={() => setConfirmModalCourse(course)}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between text-left ${
                isSelected
                  ? 'border-[#1e3a5f] bg-slate-50/80 shadow-xs ring-1 ring-[#1e3a5f]'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-[#1e3a5f]/10 text-[#1e3a5f] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {course.Formation}
                    </h3>
                  </div>
                  {isSelected && (
                    <span className="p-1 rounded-full bg-[#1e3a5f] text-white shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 line-clamp-3 mb-3">
                  {course.Objectifs}
                </p>

                <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-700 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-semibold text-[#1e3a5f]">
                    <Award className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>Note max : {evalRule.noteMax} pts</span>
                  </span>
                  <span className="font-mono font-semibold text-emerald-700">
                    Acquis : {evalRule.seuilReussiteLabel}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex items-center gap-1 font-mono truncate">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{course.Durée}</span>
                  </span>
                  {course['Effectif maximal'] && (
                    <span className="text-[10.5px] font-mono text-slate-400 shrink-0">
                      · {course['Effectif maximal']} pers.
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDownloadPdf(course, e)}
                  title="Télécharger directement le rapport PDF modifiable de ce module"
                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1e3a5f] hover:bg-[#162c46] rounded-lg transition-colors inline-flex items-center gap-1 shadow-2xs cursor-pointer shrink-0"
                >
                  <Download className="w-3 h-3" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirmation Modal to prevent accidental text loss */}
      {confirmModalCourse && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-blue-50 text-blue-700 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Appliquer le syllabus : « {confirmModalCourse.Formation} » ?
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Les objectifs, la durée standard et les programmes théorique & pratique seront
                  automatiquement mis à jour avec le syllabus officiel.
                </p>
              </div>
            </div>

            {(() => {
              const parsedModalMax = confirmModalCourse['Note max']
                ? parseInt(confirmModalCourse['Note max'], 10)
                : undefined;
              const modalRule = getCourseEvaluationRule(
                confirmModalCourse.Formation,
                parsedModalMax
              );
              return (
                <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <div>
                      <span className="font-semibold text-slate-700">Durée : </span>
                      <span className="text-slate-600">{confirmModalCourse.Durée}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Effectif maximum : </span>
                      <span className="text-slate-600">
                        {confirmModalCourse['Effectif maximal']} participants
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Recyclage : </span>
                      <span className="text-slate-600">{confirmModalCourse.Recyclage}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Validité : </span>
                      <span className="text-slate-600">
                        {confirmModalCourse["Validité de l'attestation"] || '2 ans'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Collaborateurs cibles : </span>
                    <span className="text-slate-600 line-clamp-2">
                      {confirmModalCourse['Public cible']}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Prérequis : </span>
                    <span className="text-slate-600 line-clamp-2">
                      {confirmModalCourse.Prérequis}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Objectifs : </span>
                    <span className="text-slate-600 line-clamp-3">
                      {confirmModalCourse.Objectifs}
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-slate-200/80 space-y-1">
                    <div className="font-semibold text-[#1e3a5f]">
                      Barème d'évaluation (Note max : {modalRule.noteMax} points) :
                    </div>
                    <div className="text-emerald-700 font-medium">
                      • Acquis : {modalRule.passConditionText}
                    </div>
                    <div className="text-rose-700 font-medium">
                      • Refaire la formation : {modalRule.failConditionText}
                    </div>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Formateur : </span>
                    <span className="text-[#1e3a5f] font-bold">RAKOTOARISON Rico</span>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isDownloadingSyllabusPdf}
                onClick={() => handleDownloadSyllabusPdf(confirmModalCourse)}
                title="Télécharger la fiche syllabus officielle de ce module en fichier PDF"
                className="w-full sm:w-auto px-3.5 py-2 text-xs font-semibold text-[#1e3a5f] bg-sky-50 hover:bg-sky-100 disabled:opacity-60 border border-sky-200 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDownloadingSyllabusPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {isDownloadingSyllabusPdf
                    ? 'Génération PDF...'
                    : 'Télécharger Fiche Syllabus (PDF)'}
                </span>
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmModalCourse(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => handleApply(confirmModalCourse)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1e3a5f] hover:bg-[#162c46] rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Charger ce syllabus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
