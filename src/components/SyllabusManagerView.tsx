import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FolderArchive,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PracticalModule, SyllabusItem } from '../types/report';
import {
  SyllabusVersionRecord,
  getAllSyllabusCourses,
  setRuntimeSyllabi,
  subscribeSyllabiChange,
} from '../utils/syllabusHelper';
import {
  downloadAllSyllabiZip,
  downloadSingleSyllabusPdf,
} from '../utils/syllabusPdfExporter';
import { getCourseEvaluationRule } from '../utils/evaluationHelper';
import { apiFetch } from '../utils/apiClient';

interface SyllabusManagerViewProps {
  onApplyToReport?: (course: SyllabusItem) => void;
}

function cloneSyllabus(item: SyllabusItem): SyllabusItem {
  return {
    ...item,
    sessionTheoriqueModules: Array.isArray(item.sessionTheoriqueModules)
      ? item.sessionTheoriqueModules.map((m) => ({
          titre: m.titre,
          points: [...(m.points || [])],
        }))
      : [],
    sessionPratiqueModules: Array.isArray(item.sessionPratiqueModules)
      ? item.sessionPratiqueModules.map((m) => ({
          titre: m.titre,
          points: [...(m.points || [])],
        }))
      : [],
  };
}

export const SyllabusManagerView: React.FC<SyllabusManagerViewProps> = ({
  onApplyToReport,
}) => {
  const [courses, setCourses] = useState<SyllabusItem[]>(() => getAllSyllabusCourses());
  const [versionsMap, setVersionsMap] = useState<Record<string, SyllabusVersionRecord[]>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTitle, setSelectedTitle] = useState<string>(
    () => getAllSyllabusCourses()[0]?.Formation || '',
  );
  const [isLoadingServer, setIsLoadingServer] = useState(false);

  // Edit / New Version state
  const [editingDraft, setEditingDraft] = useState<SyllabusItem | null>(null);
  const [editingOriginalTitle, setEditingOriginalTitle] = useState<string>('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [changeNote, setChangeNote] = useState<string>('Mise à jour pédagogique / version');
  const [isConfirmSaveOpen, setIsConfirmSaveOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Download & Feedback state
  const [downloadingSingle, setDownloadingSingle] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const [showVersionsDrawer, setShowVersionsDrawer] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  useEffect(() => {
    const unsub = subscribeSyllabiChange((next) => setCourses(next));
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoadingServer(true);
    apiFetch<{
      syllabi: SyllabusItem[];
      versions: Record<string, SyllabusVersionRecord[]>;
    }>('/api/syllabi')
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.syllabi) && res.syllabi.length > 0) {
          setRuntimeSyllabi(res.syllabi);
          setCourses(res.syllabi);
          if (!selectedTitle) {
            setSelectedTitle(res.syllabi[0].Formation);
          }
        }
        if (res.versions && typeof res.versions === 'object') {
          setVersionsMap(res.versions);
        }
      })
      .catch((err) => {
        console.warn('Chargement syllabi serveur:', err);
      })
      .finally(() => {
        if (active) setIsLoadingServer(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.Formation.toLowerCase().includes(q) ||
        (c.Objectifs || '').toLowerCase().includes(q) ||
        (c['Public cible'] || '').toLowerCase().includes(q),
    );
  }, [courses, searchQuery]);

  const activeCourse = useMemo(() => {
    return (
      courses.find((c) => c.Formation === selectedTitle) ||
      filteredCourses[0] ||
      courses[0]
    );
  }, [courses, filteredCourses, selectedTitle]);

  const activeVersions = useMemo(() => {
    if (!activeCourse) return [];
    return versionsMap[activeCourse.Formation] || [];
  }, [activeCourse, versionsMap]);

  const handleStartEdit = (course: SyllabusItem) => {
    setIsCreatingNew(false);
    setEditingOriginalTitle(course.Formation);
    setEditingDraft(cloneSyllabus(course));
    setChangeNote('Mise à jour du contenu et de la version');
    setIsConfirmSaveOpen(false);
  };

  const handleStartNewSyllabus = () => {
    setIsCreatingNew(true);
    setEditingOriginalTitle('');
    setEditingDraft({
      Formation: '',
      'Public cible': 'Ensemble des collaborateurs concernés',
      Prérequis: 'Aucun prérequis spécifique',
      Objectifs: '',
      'Effectif maximal': '20',
      Durée: '7 heures (1 jour)',
      Recyclage: 'Tous les 2 ans',
      "Validité de l'attestation": '2 ans',
      Formateur: 'RAKOTOARISON Rico',
      'Note max': '30',
      'Seuil de réussite': '22,5/30',
      'Évaluation / attestation': 'Évaluation théorique et pratique',
      'Programme théorique': '',
      'Programme pratique': '',
      sessionTheoriqueModules: [
        { titre: 'Chapitre 1 : Cadre réglementaire et prévention', points: ['Rôles et responsabilités HSE'] },
      ],
      sessionPratiqueModules: [],
      'Méthodes pédagogiques':
        'Projection de présentations PowerPoint; Études de cas et échanges; Quiz de validation',
    });
    setChangeNote('Création d’un nouveau syllabus');
    setIsConfirmSaveOpen(false);
  };

  const handleDownloadZipAll = async () => {
    if (courses.length === 0 || zipProgress) return;
    setZipProgress({ current: 0, total: courses.length });
    try {
      await downloadAllSyllabiZip(courses, (current, total) => {
        setZipProgress({ current, total });
      });
      showToast(`Archive ZIP téléchargée (${courses.length} syllabus officiels).`);
    } catch (err) {
      console.error('Erreur téléchargement ZIP syllabus:', err);
      showToast('Erreur lors de la création de l’archive ZIP.');
    } finally {
      setZipProgress(null);
    }
  };

  const handleDownloadOne = async (course: SyllabusItem) => {
    setDownloadingSingle(course.Formation);
    try {
      await downloadSingleSyllabusPdf(course);
      showToast(`Syllabus téléchargé : ${course.Formation}`);
    } finally {
      setDownloadingSingle(null);
    }
  };

  const updateModuleList = (
    kind: 'theorique' | 'pratique',
    updater: (prev: PracticalModule[]) => PracticalModule[],
  ) => {
    if (!editingDraft) return;
    if (kind === 'theorique') {
      const next = updater(editingDraft.sessionTheoriqueModules || []);
      const joined = next
        .map((m, i) => `${i + 1}. ${m.titre}${m.points.length ? ` (${m.points.join(', ')})` : ''}`)
        .join('; ');
      setEditingDraft({
        ...editingDraft,
        sessionTheoriqueModules: next,
        'Programme théorique': joined || editingDraft['Programme théorique'],
      });
    } else {
      const next = updater(editingDraft.sessionPratiqueModules || []);
      const joined = next
        .map((m) => `${m.titre}${m.points.length ? ` (${m.points.join(', ')})` : ''}`)
        .join('; ');
      setEditingDraft({
        ...editingDraft,
        sessionPratiqueModules: next,
        'Programme pratique': next.length > 0 ? joined : 'Aucune partie pratique séparée',
      });
    }
  };

  const performConfirmedSave = async () => {
    if (!editingDraft || !editingDraft.Formation.trim()) return;
    setIsSaving(true);
    try {
      const targetKey = isCreatingNew
        ? editingDraft.Formation.trim()
        : editingOriginalTitle || editingDraft.Formation.trim();

      const res = await apiFetch<{
        success: boolean;
        syllabi: SyllabusItem[];
        versions: Record<string, SyllabusVersionRecord[]>;
      }>(`/api/syllabi/${encodeURIComponent(targetKey)}`, {
        method: 'PUT',
        body: JSON.stringify({
          syllabus: {
            ...editingDraft,
            Formation: editingDraft.Formation.trim(),
          },
          changeNote: changeNote.trim() || 'Mise à jour du syllabus',
        }),
      });

      if (Array.isArray(res.syllabi)) {
        setRuntimeSyllabi(res.syllabi);
        setCourses(res.syllabi);
      }
      if (res.versions) {
        setVersionsMap(res.versions);
      }
      setSelectedTitle(editingDraft.Formation.trim());
      setIsConfirmSaveOpen(false);
      setEditingDraft(null);
      showToast(
        isCreatingNew
          ? 'Nouveau syllabus enregistré avec succès.'
          : 'Syllabus mis à jour et version précédente archivée.',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreVersion = async (version: SyllabusVersionRecord) => {
    if (!activeCourse) return;
    setIsSaving(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        syllabi: SyllabusItem[];
        versions: Record<string, SyllabusVersionRecord[]>;
      }>('/api/syllabi/restore', {
        method: 'POST',
        body: JSON.stringify({
          formationKey: activeCourse.Formation,
          versionId: version.versionId,
        }),
      });
      if (Array.isArray(res.syllabi)) {
        setRuntimeSyllabi(res.syllabi);
        setCourses(res.syllabi);
      }
      if (res.versions) {
        setVersionsMap(res.versions);
      }
      setSelectedTitle(version.snapshot.Formation || activeCourse.Formation);
      setShowVersionsDrawer(false);
      showToast('Version antérieure restaurée sans perte de données.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossible de restaurer cette version.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#00367C] text-white px-4 py-2.5 rounded-xl shadow-lg border border-[#FFD100]/40 flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-[#FFD100] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#EBF2FC] text-[#00367C] text-[11px] font-semibold mb-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Référentiel pédagogique YAS · {courses.length} syllabus officiels</span>
          </div>
          <h1 className="text-lg font-bold text-[#0B1F3A]">
            Gestion & Téléchargement des Syllabus
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Consultez, mettez à jour les chapitres, objectifs et durées avec archivage automatique des versions précédentes, et exportez en PDF individuel ou en archive ZIP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleStartNewSyllabus}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#BFDBFE] bg-[#EBF2FC] text-[#00367C] hover:bg-[#DCE7F9] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouveau syllabus</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadZipAll}
            disabled={courses.length === 0 || Boolean(zipProgress)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] disabled:opacity-60 text-white shadow-xs transition-colors cursor-pointer"
          >
            {zipProgress ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#FFD100]" />
            ) : (
              <FolderArchive className="w-4 h-4 text-[#FFD100]" />
            )}
            <span>
              {zipProgress
                ? `Préparation ZIP (${zipProgress.current}/${zipProgress.total})...`
                : "Télécharger l'ensemble des syllabus (.zip)"}
            </span>
          </button>
        </div>
      </div>

      {/* Main Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="p-3 border-b border-slate-200 bg-[#F4F7FC]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un syllabus..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#00367C]"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {isLoadingServer && courses.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Chargement des syllabus...
              </div>
            )}
            {filteredCourses.map((course, idx) => {
              const isSelected = activeCourse?.Formation === course.Formation;
              const vCount = (versionsMap[course.Formation] || []).length;
              return (
                <div
                  key={course.Formation}
                  onClick={() => setSelectedTitle(course.Formation)}
                  className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#EBF2FC] border-l-4 border-l-[#00367C]'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00367C]/10 text-[#00367C]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-bold text-[#0B1F3A] truncate">
                        {course.Formation}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {course.Durée}
                      </span>
                      <span>· {course['Effectif maximal'] || '20'} pers.</span>
                      {vCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                          {vCount} version{vCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDownloadOne(course);
                    }}
                    title="Télécharger ce syllabus en PDF"
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-[#00367C] hover:bg-blue-50 shrink-0 cursor-pointer"
                  >
                    {downloadingSingle === course.Formation ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5 shadow-xs">
          {!activeCourse ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Sélectionnez un syllabus à gauche pour consulter ou modifier son contenu.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    Syllabus Officiel YAS
                  </div>
                  <h2 className="text-lg font-bold text-[#00367C] mt-0.5">
                    {activeCourse.Formation}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Formateur : <strong className="text-slate-700">{activeCourse.Formateur || 'RAKOTOARISON Rico'}</strong> · Recyclage :{' '}
                    <strong className="text-slate-700">{activeCourse.Recyclage}</strong> · Validité :{' '}
                    <strong className="text-slate-700">{activeCourse["Validité de l'attestation"] || '2 ans'}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeVersions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowVersionsDrawer((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Versions ({activeVersions.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleStartEdit(activeCourse)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#BFDBFE] bg-[#EBF2FC] text-[#00367C] hover:bg-[#DCE7F9] transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Modifier / Nouvelle version</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownloadOne(activeCourse)}
                    disabled={downloadingSingle === activeCourse.Formation}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#FFD100] hover:bg-[#e6bd00] text-[#00367C] transition-colors cursor-pointer"
                  >
                    {downloadingSingle === activeCourse.Formation ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Télécharger PDF</span>
                  </button>

                  {onApplyToReport && (
                    <button
                      type="button"
                      onClick={() => onApplyToReport(activeCourse)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Charger dans le rapport</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Version history drawer */}
              {showVersionsDrawer && activeVersions.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5" />
                      <span>Historique des versions archivées (restauration non destructive)</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowVersionsDrawer(false)}
                      className="text-xs text-amber-800 hover:underline cursor-pointer"
                    >
                      Fermer
                    </button>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {activeVersions.map((ver) => (
                      <div
                        key={ver.versionId}
                        className="p-2.5 rounded-lg bg-white border border-amber-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">
                            {ver.changeNote}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Archivée le {new Date(ver.savedAt).toLocaleString('fr-FR')} par {ver.savedBy} · Durée : {ver.snapshot.Durée}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleRestoreVersion(ver)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-100 hover:bg-amber-200 text-amber-950 shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restaurer</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Metadata Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] font-semibold text-slate-500 uppercase">Durée</div>
                  <div className="font-bold text-[#00367C] mt-0.5">{activeCourse.Durée}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] font-semibold text-slate-500 uppercase">Effectif max</div>
                  <div className="font-bold text-[#00367C] mt-0.5">
                    {activeCourse['Effectif maximal'] || '20'} participants
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] font-semibold text-slate-500 uppercase">Barème</div>
                  {(() => {
                    const rule = getCourseEvaluationRule(
                      activeCourse.Formation,
                      activeCourse['Note max'] ? parseInt(activeCourse['Note max'], 10) : undefined,
                    );
                    return (
                      <div className="font-bold text-emerald-700 mt-0.5">
                        {rule.seuilReussiteLabel} / {rule.noteMax}
                      </div>
                    );
                  })()}
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10.5px] font-semibold text-slate-500 uppercase">Public cible</div>
                  <div className="font-semibold text-slate-800 mt-0.5 line-clamp-2">
                    {activeCourse['Public cible']}
                  </div>
                </div>
              </div>

              {/* Objectives */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#00367C] border-b border-slate-200 pb-1">
                  Objectifs pédagogiques
                </h3>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {activeCourse.Objectifs}
                </p>
              </div>

              {/* Chapters & Modules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#00367C] border-b border-slate-200 pb-1">
                    Programme théorique ({(activeCourse.sessionTheoriqueModules || []).length} chapitres)
                  </h3>
                  {(activeCourse.sessionTheoriqueModules || []).length > 0 ? (
                    <div className="space-y-2">
                      {activeCourse.sessionTheoriqueModules!.map((mod, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                          <div className="font-bold text-slate-900">
                            {idx + 1}. {mod.titre}
                          </div>
                          {mod.points && mod.points.length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600 list-disc list-inside">
                              {mod.points.map((pt, pIdx) => (
                                <li key={pIdx}>{pt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">{activeCourse['Programme théorique']}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#00367C] border-b border-slate-200 pb-1">
                    Programme pratique ({(activeCourse.sessionPratiqueModules || []).length} modules)
                  </h3>
                  {(activeCourse.sessionPratiqueModules || []).length > 0 ? (
                    <div className="space-y-2">
                      {activeCourse.sessionPratiqueModules!.map((mod, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                          <div className="font-bold text-slate-900">{mod.titre}</div>
                          {mod.points && mod.points.length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600 list-disc list-inside">
                              {mod.points.map((pt, pIdx) => (
                                <li key={pIdx}>{pt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      {activeCourse['Programme pratique'] || 'Pas de partie pratique séparée.'}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Edit / New Version Modal */}
      {editingDraft && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-[#F4F7FC] border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#00367C]">
                  {isCreatingNew
                    ? 'Créer un nouveau syllabus officiel'
                    : `Mettre à jour / Remplacer : ${editingOriginalTitle}`}
                </h2>
                <p className="text-[11px] text-slate-500">
                  La version précédente est automatiquement archivée et récupérable à tout moment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Intitulé de la formation *
                  </label>
                  <input
                    type="text"
                    value={editingDraft.Formation}
                    onChange={(e) => setEditingDraft({ ...editingDraft, Formation: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Note de version / Motif de mise à jour
                  </label>
                  <input
                    type="text"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Ex. Remplacement v2.0 · Mise à jour durée et chapitres"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Durée standard</label>
                  <input
                    type="text"
                    value={editingDraft.Durée}
                    onChange={(e) => setEditingDraft({ ...editingDraft, Durée: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Effectif maximal</label>
                  <input
                    type="text"
                    value={editingDraft['Effectif maximal']}
                    onChange={(e) =>
                      setEditingDraft({ ...editingDraft, 'Effectif maximal': e.target.value })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Validité attestation</label>
                  <input
                    type="text"
                    value={editingDraft["Validité de l'attestation"] || ''}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        "Validité de l'attestation": e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Recyclage</label>
                  <input
                    type="text"
                    value={editingDraft.Recyclage}
                    onChange={(e) => setEditingDraft({ ...editingDraft, Recyclage: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Public cible</label>
                  <input
                    type="text"
                    value={editingDraft['Public cible']}
                    onChange={(e) =>
                      setEditingDraft({ ...editingDraft, 'Public cible': e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Prérequis</label>
                  <input
                    type="text"
                    value={editingDraft.Prérequis}
                    onChange={(e) => setEditingDraft({ ...editingDraft, Prérequis: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Objectifs pédagogiques (séparez chaque objectif par un point-virgule ;)
                </label>
                <textarea
                  rows={3}
                  value={editingDraft.Objectifs}
                  onChange={(e) => setEditingDraft({ ...editingDraft, Objectifs: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              {/* Chapters Editor: Theory */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#00367C]">
                    Chapitres & Modules Théoriques
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateModuleList('theorique', (prev) => [
                        ...prev,
                        { titre: `Chapitre ${prev.length + 1}`, points: ['Sous-thème principal'] },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#00367C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Ajouter chapitre
                  </button>
                </div>

                {(editingDraft.sessionTheoriqueModules || []).map((mod, mIdx) => (
                  <div key={mIdx} className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={mod.titre}
                        onChange={(e) =>
                          updateModuleList('theorique', (prev) =>
                            prev.map((it, idx) => (idx === mIdx ? { ...it, titre: e.target.value } : it)),
                          )
                        }
                        placeholder="Titre du chapitre"
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-semibold text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateModuleList('theorique', (prev) => prev.filter((_, idx) => idx !== mIdx))
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        title="Supprimer ce chapitre"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={(mod.points || []).join('\n')}
                      onChange={(e) =>
                        updateModuleList('theorique', (prev) =>
                          prev.map((it, idx) =>
                            idx === mIdx
                              ? {
                                  ...it,
                                  points: e.target.value
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                }
                              : it,
                          ),
                        )
                      }
                      placeholder="Un sous-point par ligne..."
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-[11px] text-slate-700"
                    />
                  </div>
                ))}
              </div>

              {/* Practical Modules */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#00367C]">
                    Modules Pratiques
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateModuleList('pratique', (prev) => [
                        ...prev,
                        { titre: `Exercice pratique ${prev.length + 1}`, points: [] },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#00367C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Ajouter module pratique
                  </button>
                </div>

                {(editingDraft.sessionPratiqueModules || []).map((mod, mIdx) => (
                  <div key={mIdx} className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={mod.titre}
                        onChange={(e) =>
                          updateModuleList('pratique', (prev) =>
                            prev.map((it, idx) => (idx === mIdx ? { ...it, titre: e.target.value } : it)),
                          )
                        }
                        placeholder="Titre du module pratique"
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded font-semibold text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateModuleList('pratique', (prev) => prev.filter((_, idx) => idx !== mIdx))
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        title="Supprimer ce module pratique"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={(mod.points || []).join('\n')}
                      onChange={(e) =>
                        updateModuleList('pratique', (prev) =>
                          prev.map((it, idx) =>
                            idx === mIdx
                              ? {
                                  ...it,
                                  points: e.target.value
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                }
                              : it,
                          ),
                        )
                      }
                      placeholder="Un exercice ou étape par ligne (optionnel)..."
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-[11px] text-slate-700"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!editingDraft.Formation.trim()}
                onClick={() => setIsConfirmSaveOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#FFD100]" />
                <span>Enregistrer la mise à jour</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal before saving syllabus update (§2.1) */}
      {isConfirmSaveOpen && editingDraft && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-800 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Confirmer la mise à jour du syllabus ?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Le syllabus <strong>« {editingDraft.Formation} »</strong> va être mis à jour avec la note :{' '}
                  <em>{changeNote || 'Mise à jour du syllabus'}</em>. L’ancienne version sera conservée dans l’historique des versions pour éviter toute perte de données.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsConfirmSaveOpen(false)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Revenir à l’édition
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void performConfirmedSave()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-[#00367C] hover:bg-[#00285E] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {isSaving ? 'Enregistrement...' : 'Confirmer et enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
