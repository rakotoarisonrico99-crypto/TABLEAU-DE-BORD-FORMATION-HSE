import React, { useState, useRef, useEffect } from 'react';
import { defaultReport } from '../data/defaultReport';
import {
  TrainingReport,
  ActionPlanRow,
  SatisfactionParticipant,
  ParticipantAttendance,
} from '../types/report';
import { Navbar } from './Navbar';
import { AccessCodeModal } from './AccessCodeModal';
import { ReportEditor } from './ReportEditor';
import { ReportPreview } from './ReportPreview';
import { TrainingTypeSelector } from './TrainingTypeSelector';
import { EvaluationFrameworkManager } from './EvaluationFrameworkManager';
import { SatisfactionExcelImporterModal } from './SatisfactionExcelImporterModal';
import { convertPdfDataUrlToImageDataUrl } from '../utils/pdfToImage';
import {
  buildReportFileBaseName,
  buildSessionAttendanceSummary,
  normalizeLoadedReport,
  resolveEffectiveAttendanceColumns,
} from '../utils/dateHelper';
import { reconcileImportedSatisfactionWithAttendance } from '../utils/satisfactionSync';
import { syncParticipantsData } from '../utils/calculations';
import { normalizeForComparison } from '../utils/evaluationHelper';
import { ExtractedParticipantInfo } from '../utils/excelParser';
import { downloadEditablePdfReport } from '../utils/pdfGenerator';
import {
  createFreshReportAfterPdfDownload,
  getOrCreateReportSyncId,
  rotateReportSyncId,
} from '../utils/reportToDashboardSync';
import { Printer, Download, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react';

interface TrainingReportAppProps {
  autoSyncEnabled?: boolean;
  onSyncReportToDashboard?: (
    report: TrainingReport,
    sessionSyncId: string,
    options?: { markReportDone?: boolean; force?: boolean },
  ) => { synced: boolean; message: string } | void;
}

export const TrainingReportApp: React.FC<TrainingReportAppProps> = ({
  autoSyncEnabled = true,
  onSyncReportToDashboard,
}) => {
  const [sessionSyncId, setSessionSyncId] = useState<string>(() => getOrCreateReportSyncId());
  const [report, setReport] = useState<TrainingReport>(() => {
    const saved = localStorage.getItem('training_report_draft');
    if (saved) {
      try {
        return normalizeLoadedReport({ ...defaultReport, ...JSON.parse(saved) });
      } catch {
        return normalizeLoadedReport(defaultReport);
      }
    }
    return normalizeLoadedReport(defaultReport);
  });

  const [activeView, setActiveView] = useState<'editor' | 'preview' | 'syllabus' | 'evaluation'>('editor');
  const [isExcelImporterOpen, setIsExcelImporterOpen] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfRenderReport, setPdfRenderReport] = useState<TrainingReport | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isAccessGranted, setIsAccessGranted] = useState<boolean>(() => {
    try {
      localStorage.removeItem('hse_access_authorized');
    } catch {
      // Ignore storage errors
    }
    return sessionStorage.getItem('hse_access_authorized') === 'true';
  });

  const handleLockApp = () => {
    sessionStorage.removeItem('hse_access_authorized');
    try {
      localStorage.removeItem('hse_access_authorized');
    } catch {
      // Ignore
    }
    setIsAccessGranted(false);
  };

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const pdfRenderHostRef = useRef<HTMLDivElement>(null);

  // Auto-save draft in localStorage safely (prevent QuotaExceededError crashes on large images)
  useEffect(() => {
    try {
      localStorage.setItem('training_report_draft', JSON.stringify(report));
    } catch (err) {
      console.warn('Quota localStorage atteint, sauvegarde allégée du brouillon:', err);
      try {
        const lightweightDraft = {
          ...report,
          attendancePhotoUrl:
            report.attendancePhotoUrl && report.attendancePhotoUrl.length < 1_500_000
              ? report.attendancePhotoUrl
              : '',
        };
        localStorage.setItem('training_report_draft', JSON.stringify(lightweightDraft));
      } catch {
        // Ignore if storage is completely full
      }
    }
  }, [report]);

  const onSyncRef = useRef(onSyncReportToDashboard);
  onSyncRef.current = onSyncReportToDashboard;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Automatically convert any cached or imported data:application/pdf attendance sheet into a JPEG image
  useEffect(() => {
    let cancelled = false;
    if (
      report.attendancePhotoUrl &&
      report.attendancePhotoUrl.startsWith('data:application/pdf')
    ) {
      convertPdfDataUrlToImageDataUrl(report.attendancePhotoUrl)
        .then((imageUrl) => {
          if (!cancelled && imageUrl) {
            setReport((prev) =>
              prev.attendancePhotoUrl &&
              prev.attendancePhotoUrl.startsWith('data:application/pdf')
                ? { ...prev, attendancePhotoUrl: imageUrl }
                : prev
            );
          }
        })
        .catch((err) => {
          console.warn('Conversion automatique du PDF de présence impossible:', err);
          if (!cancelled) {
            setReport((prev) =>
              prev.attendancePhotoUrl &&
              prev.attendancePhotoUrl.startsWith('data:application/pdf')
                ? { ...prev, attendancePhotoUrl: '' }
                : prev
            );
            showToast('Veuillez réinsérer votre fiche de présence (image ou PDF).');
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [report.attendancePhotoUrl]);

  // Trigger Print dialog
  const handlePrint = () => {
    setActiveView('preview');
    const previousTitle = document.title;
    document.title = buildReportFileBaseName(report);
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    setTimeout(() => {
      window.print();
      setTimeout(restoreTitle, 1000);
    }, 300);
  };

  // Direct download of vector, text-selectable ("PDF modifiable") A4 PDF matching Aperçu officiel & PDF
  const handleDownloadPdf = async (targetReport: TrainingReport = report) => {
    if (isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    setPdfRenderReport(targetReport);
    try {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });

      const host = pdfRenderHostRef.current;
      if (host) {
        const imgs = Array.from(host.querySelectorAll('img'));
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                const done = () => {
                  if (typeof img.decode === 'function') {
                    img.decode().catch(() => {}).finally(resolve);
                  } else {
                    resolve();
                  }
                };
                if (img.complete) {
                  done();
                } else {
                  img.addEventListener('load', done, { once: true });
                  img.addEventListener('error', () => resolve(), { once: true });
                  setTimeout(resolve, 4000);
                }
              })
          )
        );
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      }

      const result = await downloadEditablePdfReport(targetReport, host);

      const syncResult = onSyncRef.current
        ? onSyncRef.current(targetReport, sessionSyncId, {
            markReportDone: true,
            force: true,
          })
        : undefined;

      setSessionSyncId(rotateReportSyncId());
      setReport(createFreshReportAfterPdfDownload());
      setActiveView('editor');

      if (syncResult && typeof syncResult === 'object' && syncResult.synced) {
        showToast(
          `PDF téléchargé : ${result.fileName} · Participants enregistrés et rapport réinitialisé.`
        );
      } else {
        showToast(
          `PDF téléchargé : ${result.fileName} (${result.pageCount} pages) · Rapport réinitialisé.`
        );
      }
    } catch (err) {
      console.error('Erreur lors de la génération du PDF:', err);
      showToast('Erreur lors de la génération du fichier PDF.');
    } finally {
      setPdfRenderReport(null);
      setIsDownloadingPdf(false);
    }
  };

  // Reset to original Travail en Hauteur preset
  const handleReset = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmReset = () => {
    setSessionSyncId(rotateReportSyncId());
    setReport(normalizeLoadedReport(defaultReport));
    setIsResetConfirmOpen(false);
    showToast('Nouveau rapport prêt (modèle Travail en Hauteur).');
  };

  // Export JSON
  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(report, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${buildReportFileBaseName(report)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Projet sauvegardé en fichier JSON.');
  };

  // Import JSON
  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const imported = JSON.parse(evt.target?.result as string);
        if (imported.intitule && imported.participants) {
          setReport(normalizeLoadedReport({ ...defaultReport, ...imported }));
          showToast('Rapport importé avec succès.');
        } else {
          showToast('Fichier JSON invalide pour ce format de rapport.');
        }
      } catch {
        showToast('Erreur lors de la lecture du fichier JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // When satisfaction is imported from Excel
  const handleApplyExcelSatisfaction = (
    rows: SatisfactionParticipant[],
    tauxGlobal: number,
    pointsForts: string,
    suggestions: string,
    newRecommandations?: ActionPlanRow[],
    newConclusion?: string,
    extractedAttendanceParticipants?: ExtractedParticipantInfo[]
  ) => {
    const hasUsefulAttendanceInfo = Boolean(
      extractedAttendanceParticipants &&
        extractedAttendanceParticipants.length > 0 &&
        extractedAttendanceParticipants.some(
          (p) =>
            p.matricule.trim() ||
            p.fonction.trim() ||
            (p.nom.trim() && !/^Participant \d+$/i.test(p.nom.trim()))
        )
    );

    if (hasUsefulAttendanceInfo && extractedAttendanceParticipants) {
      const effectiveCols = resolveEffectiveAttendanceColumns(report);
      const defaultAssiduite: Record<string, string> = {};
      effectiveCols.forEach((d) => {
        defaultAssiduite[d] = 'Présent';
      });

      const usedExisting = new Set<number>();
      const nextParticipants: ParticipantAttendance[] = extractedAttendanceParticipants.map(
        (ext) => {
          const extMat = ext.matricule.trim();
          const extNomNorm = normalizeForComparison(ext.nom);

          let matchIdx = -1;
          if (extMat) {
            matchIdx = report.participants.findIndex(
              (p, idx) =>
                !usedExisting.has(idx) &&
                p.matricule.trim().toLowerCase() === extMat.toLowerCase()
            );
          }
          if (matchIdx === -1 && extNomNorm && !/^participant \d+$/i.test(ext.nom.trim())) {
            matchIdx = report.participants.findIndex(
              (p, idx) =>
                !usedExisting.has(idx) &&
                normalizeForComparison(p.nom) === extNomNorm
            );
          }

          const matched = matchIdx !== -1 ? report.participants[matchIdx] : undefined;
          if (matchIdx !== -1) usedExisting.add(matchIdx);

          const resolvedNom =
            ext.nom.trim() && !/^Participant \d+$/i.test(ext.nom.trim())
              ? ext.nom.trim()
              : matched?.nom || ext.nom.trim();

          return {
            matricule: extMat || matched?.matricule || '',
            nom: resolvedNom,
            fonction: ext.fonction.trim() || matched?.fonction || '',
            assiduite: matched?.assiduite || { ...defaultAssiduite },
          };
        }
      );

      const { syncedEvaluations, syncedSatisfaction } = syncParticipantsData(
        nextParticipants,
        report.evaluations,
        rows,
        report.intitule,
        report.noteMax,
        undefined,
        effectiveCols,
        report.datesAssiduiteList
      );

      setReport({
        ...report,
        participants: nextParticipants,
        nombreParticipants: nextParticipants.length,
        evaluations: syncedEvaluations,
        satisfactionRows: syncedSatisfaction,
        tauxSatisfactionGlobal: tauxGlobal,
        pointsFortsExprimes: pointsForts || report.pointsFortsExprimes,
        suggestionsRecueillies: suggestions || report.suggestionsRecueillies,
        planActions:
          newRecommandations && newRecommandations.length > 0
            ? newRecommandations
            : report.planActions,
        conclusionGenerale: newConclusion || report.conclusionGenerale,
        remarqueAssiduite: buildSessionAttendanceSummary(nextParticipants, effectiveCols),
      });

      showToast(
        `Données importées et copiées dans la fiche de présence (${nextParticipants.length} participants, taux : ${tauxGlobal}%).`
      );
      return;
    }

    const { rows: reconciledRows } = reconcileImportedSatisfactionWithAttendance(
      rows,
      report.participants
    );
    setReport({
      ...report,
      satisfactionRows: reconciledRows,
      tauxSatisfactionGlobal: tauxGlobal,
      pointsFortsExprimes: pointsForts || report.pointsFortsExprimes,
      suggestionsRecueillies: suggestions || report.suggestionsRecueillies,
      planActions: newRecommandations && newRecommandations.length > 0 ? newRecommandations : report.planActions,
      conclusionGenerale: newConclusion || report.conclusionGenerale,
    });

    showToast(`Données de satisfaction importées (${reconciledRows.length} participants, taux : ${tauxGlobal}%).`);
  };

  if (!isAccessGranted) {
    return <AccessCodeModal embedded onAccessGranted={() => setIsAccessGranted(true)} />;
  }

  return (
    <div className="min-h-[calc(100vh-5.5rem)] bg-slate-100 flex flex-col font-sans relative rounded-xl border border-slate-200 overflow-x-clip print:border-0 print:bg-white print:min-h-0">
      <Navbar
        embedded
        activeView={activeView}
        setActiveView={setActiveView}
        onPrint={handlePrint}
        onDownloadPdf={() => void handleDownloadPdf(report)}
        isDownloadingPdf={isDownloadingPdf}
        onExportJson={handleExportJson}
        onImportJson={() => jsonInputRef.current?.click()}
        onReset={handleReset}
        onLockApp={handleLockApp}
        courseTitle={report.intitule}
      />

      {/* Hidden file input for JSON import */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      {/* Reset confirmation modal */}
      {isResetConfirmOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Réinitialiser le rapport de formation
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Voulez-vous réinitialiser le rapport avec le modèle initial Travail en Hauteur ? Les modifications non exportées du brouillon actuel seront remplacées.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmReset}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors"
              >
                Réinitialiser
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print fixed bottom-6 right-6 z-50 bg-[#1e3a5f] text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 w-full mx-auto p-4 sm:p-6 print:p-0 print:m-0 print:max-w-none">
        {/* VIEW 1: MASTER EDITOR */}
        {activeView === 'editor' && (
          <div className="space-y-6">
            <ReportEditor
              report={report}
              onChangeReport={setReport}
              onOpenExcelImporter={() => setIsExcelImporterOpen(true)}
              onOpenSyllabusSelector={() => setActiveView('syllabus')}
              onOpenPreview={() => setActiveView('preview')}
            />
          </div>
        )}

        {/* VIEW 2: AUTHENTIC REPORT PREVIEW & PRINT */}
        {activeView === 'preview' && (
          <div className="space-y-6">
            {/* Quick floating toolbar in preview mode */}
            <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveView('editor')}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour à l'éditeur
                </button>
                <span className="text-xs text-slate-500">
                  Aperçu conforme au document officiel (5 pages A4)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  title="Ouvrir la boîte d'impression du navigateur"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Imprimer
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(report)}
                  disabled={isDownloadingPdf}
                  title="Télécharger directement un fichier PDF modifiable (texte sélectionnable)"
                  className="px-4 py-2 text-xs font-bold text-white bg-[#1e3a5f] hover:bg-[#162c46] disabled:opacity-70 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {isDownloadingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {isDownloadingPdf ? 'Génération PDF...' : 'Télécharger PDF modifiable'}
                </button>
              </div>
            </div>

            {/* The 5-page report rendering */}
            <ReportPreview report={report} onChangeReport={setReport} />
          </div>
        )}

        {/* VIEW 3: SYLLABUS CATALOGUE */}
        {activeView === 'syllabus' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setActiveView('editor')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour au rapport
              </button>
            </div>

            <TrainingTypeSelector
              currentReport={report}
              onSelectCourse={(updated) => {
                setReport(updated);
                setActiveView('editor');
                showToast(`Syllabus « ${updated.intitule} » appliqué avec succès.`);
              }}
              onDownloadPdfForCourse={(updated) => {
                setReport(updated);
                setActiveView('preview');
                void handleDownloadPdf(updated);
              }}
            />
          </div>
        )}

        {/* VIEW 4: EVALUATION DES ACQUIS */}
        {activeView === 'evaluation' && (
          <div className="space-y-6">
            <EvaluationFrameworkManager />
          </div>
        )}
      </main>

      {/* Excel Satisfaction Survey Importer Modal */}
      <SatisfactionExcelImporterModal
        isOpen={isExcelImporterOpen}
        onClose={() => setIsExcelImporterOpen(false)}
        onApplySatisfaction={handleApplyExcelSatisfaction}
        courseTitle={report.intitule}
        attendanceParticipants={report.participants}
      />

      {/* Hidden offscreen A4 sheet renderer for 1:1 editable PDF export */}
      {pdfRenderReport && (
        <div
          ref={pdfRenderHostRef}
          aria-hidden="true"
          className="pdf-export-sheet fixed -left-[12000px] top-0 w-[850px] bg-white pointer-events-none select-none"
        >
          <ReportPreview report={pdfRenderReport} />
        </div>
      )}
    </div>
  );
};
