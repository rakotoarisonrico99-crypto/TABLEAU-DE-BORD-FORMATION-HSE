import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Loader2,
  X,
  Settings2,
  Eye,
} from 'lucide-react';
import {
  parseExcelSatisfaction,
  ParsedExcelSatisfaction,
  CRITERIA_DEFINITIONS,
  ColumnMapping,
  ExtractedParticipantInfo,
} from '../utils/excelParser';
import { synthesizeSatisfactionFeedback } from '../utils/satisfactionSynthesis';
import { reconcileImportedSatisfactionWithAttendance } from '../utils/satisfactionSync';
import { apiFetch } from '../utils/apiClient';
import {
  ActionPlanRow,
  ParticipantAttendance,
  SatisfactionParticipant,
} from '../types/report';

interface SatisfactionExcelImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplySatisfaction: (
    rows: SatisfactionParticipant[],
    tauxGlobal: number,
    pointsForts: string,
    suggestions: string,
    newRecommandations?: ActionPlanRow[],
    newConclusion?: string,
    extractedAttendanceParticipants?: ExtractedParticipantInfo[]
  ) => void;
  courseTitle: string;
  attendanceParticipants?: ParticipantAttendance[];
}

export const SatisfactionExcelImporterModal: React.FC<SatisfactionExcelImporterModalProps> = ({
  isOpen,
  onClose,
  onApplySatisfaction,
  courseTitle,
  attendanceParticipants = [],
}) => {
  const [parsedData, setParsedData] = useState<ParsedExcelSatisfaction | null>(null);
  const [currentBuffer, setCurrentBuffer] = useState<ArrayBuffer | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [analyzingAI, setAnalyzingAI] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [showColumnSettings, setShowColumnSettings] = useState(true);
  const [matchedAttendanceCount, setMatchedAttendanceCount] = useState<number>(0);
  const [copyAttendanceFromExcel, setCopyAttendanceFromExcel] = useState<boolean>(true);

  // AI analysis results
  const [aiPointsForts, setAiPointsForts] = useState<string>('');
  const [aiSuggestions, setAiSuggestions] = useState<string>('');
  const [aiRecommendations, setAiRecommendations] = useState<ActionPlanRow[]>([]);
  const [aiConclusion, setAiConclusion] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const userEditedPointsRef = useRef<boolean>(false);
  const userEditedSuggestionsRef = useRef<boolean>(false);

  if (!isOpen) return null;

  const runSmartSynthesis = async (
    dataResult: ParsedExcelSatisfaction,
    forceOverwrite = false
  ) => {
    const instant = synthesizeSatisfactionFeedback({
      rows: dataResult.rows,
      tauxGlobal: dataResult.tauxGlobal,
      pointsFortsList: dataResult.pointsFortsList,
      suggestionsList: dataResult.suggestionsList,
      courseTitle,
    });

    if (forceOverwrite || !userEditedPointsRef.current) {
      setAiPointsForts(instant.pointsForts);
    }
    if (forceOverwrite || !userEditedSuggestionsRef.current) {
      setAiSuggestions(instant.suggestions);
    }
    setAiRecommendations(instant.recommandations);
    setAiConclusion(instant.conclusion);

    setAnalyzingAI(true);
    try {
      const json = await apiFetch<{
        success?: boolean;
        data?: {
          pointsForts?: string;
          suggestions?: string;
          recommandations?: ActionPlanRow[];
          conclusion?: string;
        };
      }>('/api/analyze-satisfaction', {
        method: 'POST',
        body: JSON.stringify({
          satisfactionRows: dataResult.rows,
          courseTitle: courseTitle || 'Formation professionnelle',
          tauxGlobal: dataResult.tauxGlobal,
          averagePerCriterion: dataResult.averagePerCriterion,
          pointsFortsList: dataResult.pointsFortsList,
          suggestionsList: dataResult.suggestionsList,
        }),
      });

      if (json.success && json.data) {
        const data = json.data;
        if (data.pointsForts && (forceOverwrite || !userEditedPointsRef.current)) {
          setAiPointsForts(data.pointsForts);
        }
        if (data.suggestions && (forceOverwrite || !userEditedSuggestionsRef.current)) {
          setAiSuggestions(data.suggestions);
        }
        if (data.recommandations && Array.isArray(data.recommandations)) {
          setAiRecommendations(data.recommandations);
        }
        if (data.conclusion) {
          setAiConclusion(data.conclusion);
        }
      }
    } catch (err) {
      console.warn('Synthèse locale utilisée suite à indisponibilité réseau/IA:', err);
    } finally {
      setAnalyzingAI(false);
    }
  };

  const enrichResultWithAttendanceNames = (
    result: ParsedExcelSatisfaction
  ): ParsedExcelSatisfaction => {
    const { rows: reconciledRows, matchedFromAttendanceCount } =
      reconcileImportedSatisfactionWithAttendance(
        result.rows,
        attendanceParticipants
      );
    setMatchedAttendanceCount(matchedFromAttendanceCount);
    return {
      ...result,
      rows: reconciledRows,
    };
  };

  const handleProcessBuffer = (buffer: ArrayBuffer, name: string) => {
    try {
      setError(null);
      setCurrentBuffer(buffer);
      userEditedPointsRef.current = false;
      userEditedSuggestionsRef.current = false;
      const rawResult = parseExcelSatisfaction(buffer);
      if (!rawResult.rows || rawResult.rows.length === 0) {
        throw new Error('Aucune donnée de participant valide trouvée dans ce classeur Excel.');
      }
      const result = enrichResultWithAttendanceNames(rawResult);
      setParsedData(result);
      setFileName(name);
      void runSmartSynthesis(result, true);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Impossible de lire ce fichier Excel.');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoadingFile(true);
    const reader = new FileReader();
    reader.onload = (evt) => {
      if (evt.target?.result) {
        handleProcessBuffer(evt.target.result as ArrayBuffer, file.name);
      }
    };
    reader.onerror = () => {
      setError('Erreur lors de la lecture du fichier.');
      setLoadingFile(false);
    };
    reader.readAsArrayBuffer(file);
  };

  // Re-parse when the user manually customizes column mapping
  const handleMappingChange = (key: keyof ColumnMapping, selectedCol: string) => {
    if (!currentBuffer || !parsedData) return;
    const newMapping: ColumnMapping = {
      ...parsedData.columnMapping,
      [key]: selectedCol,
    };
    try {
      const updated = enrichResultWithAttendanceNames(
        parseExcelSatisfaction(currentBuffer, newMapping)
      );
      setParsedData(updated);
      void runSmartSynthesis(updated, true);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleRunAIAnalysis = async () => {
    if (!parsedData) return;
    userEditedPointsRef.current = false;
    userEditedSuggestionsRef.current = false;
    setError(null);
    await runSmartSynthesis(parsedData, true);
  };

  const handleConfirm = () => {
    if (!parsedData) return;
    onApplySatisfaction(
      parsedData.rows,
      parsedData.tauxGlobal,
      aiPointsForts,
      aiSuggestions,
      aiRecommendations.length > 0 ? aiRecommendations : undefined,
      aiConclusion ? aiConclusion : undefined,
      copyAttendanceFromExcel ? parsedData.extractedParticipants : undefined
    );
    onClose();
  };

  const criteriaKeys: Array<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'> = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full p-6 space-y-6 my-8 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Import & Analyse de l'Enquête de Satisfaction (Excel)
              </h3>
              <p className="text-xs text-slate-500">
                Copie automatique des notes des critères A à G et calculs de satisfaction à partir de votre fichier Excel.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto space-y-5 pr-1 flex-1">
          {/* Upload Area */}
          {!parsedData ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-emerald-300 hover:border-emerald-600 rounded-2xl p-8 text-center cursor-pointer transition-colors bg-emerald-50/20 hover:bg-emerald-50/40"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Glissez-déposez ou cliquez pour insérer votre fichier Excel de satisfaction
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Formats supportés : .xlsx, .xls, .csv (toutes colonnes et échelles reconnues)
              </p>

              <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="/modele_enquete_satisfaction.xlsx"
                  download="modele_enquete_satisfaction.xlsx"
                  onClick={(e) => e.stopPropagation()}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors flex items-center gap-1.5 border border-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger le modèle type Excel
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File Info Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span className="font-semibold text-slate-800">{fileName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">{parsedData.rows.length} participants détectés</span>
                  {matchedAttendanceCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                      Noms associés depuis la fiche de présence ({matchedAttendanceCount})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowColumnSettings(!showColumnSettings)}
                    className="text-xs font-semibold text-[#1e3a5f] hover:underline flex items-center gap-1"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    {showColumnSettings ? 'Masquer la correspondance des colonnes' : 'Vérifier la correspondance des colonnes'}
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    onClick={() => {
                      setParsedData(null);
                      setCurrentBuffer(null);
                      setFileName(null);
                    }}
                    className="text-rose-600 hover:underline font-semibold"
                  >
                    Changer de fichier
                  </button>
                </div>
              </div>

              {/* Column Mapping Selector (if user wants to customize or verify exact columns) */}
              {showColumnSettings && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      Correspondance des colonnes détectées dans votre Excel
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Modifiez si une note est associée à la mauvaise colonne
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Colonne Nom :</label>
                      <select
                        value={parsedData.columnMapping.nom}
                        onChange={(e) => handleMappingChange('nom', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                      >
                        <option value="">-- Depuis la fiche de présence / Auto --</option>
                        {parsedData.availableColumns.map((col) => {
                          const sample = parsedData.sampleColumnValues?.[col];
                          return (
                            <option key={col} value={col}>
                              {col} {sample ? `(Ex: "${sample}")` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {criteriaKeys.map((k) => (
                      <div key={k}>
                        <label className="block text-slate-600 font-semibold mb-1 truncate" title={CRITERIA_DEFINITIONS[criteriaKeys.indexOf(k)]?.label || ''}>
                          Critère {k.toUpperCase()} ({k === 'a' ? 'Global' : k === 'b' ? 'Objectifs' : k === 'c' ? 'Contenu' : k === 'd' ? 'Pédagogie' : k === 'e' ? 'Technique' : k === 'f' ? 'Supports' : 'Utilité'}) :
                        </label>
                        <select
                          value={parsedData.columnMapping[k] || ''}
                          onChange={(e) => handleMappingChange(k, e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                        >
                          <option value="">-- Non défini (défaut 3) --</option>
                          {parsedData.availableColumns.map((col) => {
                            const sample = parsedData.sampleColumnValues?.[col];
                            return (
                              <option key={col} value={col}>
                                {col} {sample ? `(Ex: "${sample}")` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ))}

                    <div>
                      <label className="block text-slate-600 font-semibold mb-1 truncate">
                        Colonne Points forts :
                      </label>
                      <select
                        value={parsedData.columnMapping.pointsForts || ''}
                        onChange={(e) => handleMappingChange('pointsForts', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                      >
                        <option value="">-- Synthèse auto depuis notes --</option>
                        {parsedData.availableColumns.map((col) => {
                          const sample = parsedData.sampleColumnValues?.[col];
                          return (
                            <option key={col} value={col}>
                              {col} {sample ? `(Ex: "${sample}")` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 font-semibold mb-1 truncate">
                        Colonne Suggestions :
                      </label>
                      <select
                        value={parsedData.columnMapping.suggestions || ''}
                        onChange={(e) => handleMappingChange('suggestions', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                      >
                        <option value="">-- Synthèse auto depuis notes --</option>
                        {parsedData.availableColumns.map((col) => {
                          const sample = parsedData.sampleColumnValues?.[col];
                          return (
                            <option key={col} value={col}>
                              {col} {sample ? `(Ex: "${sample}")` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* KPI Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                    Taux Global Calculé
                  </div>
                  <div className="text-xl font-bold font-mono text-[#1e3a5f] mt-1 tabular-nums">
                    {parsedData.tauxGlobal} %
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                    Satisfaction Globale (A)
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-800 mt-1 tabular-nums">
                    {parsedData.averagePerCriterion.a.toFixed(2).replace('.', ',')} / 4{' '}
                    <span className="text-xs font-semibold text-[#1e3a5f]">
                      ({Math.round((parsedData.averagePerCriterion.a / 4) * 100)} %)
                    </span>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                    Clarté Formateur (D)
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-800 mt-1 tabular-nums">
                    {parsedData.averagePerCriterion.d.toFixed(2).replace('.', ',')} / 4{' '}
                    <span className="text-xs font-semibold text-[#1e3a5f]">
                      ({Math.round((parsedData.averagePerCriterion.d / 4) * 100)} %)
                    </span>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                    Utilité au Travail (G)
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
                    {parsedData.averagePerCriterion.g.toFixed(2).replace('.', ',')} / 4{' '}
                    <span className="text-xs font-semibold text-emerald-700">
                      ({Math.round((parsedData.averagePerCriterion.g / 4) * 100)} %)
                    </span>
                  </div>
                </div>
              </div>

              {/* Table of Criteria A to G */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#1e3a5f] text-white">
                    <tr>
                      <th className="py-2.5 px-3">Participant</th>
                      <th className="py-2.5 px-2 text-center" title="A. Satisfaction globale">A</th>
                      <th className="py-2.5 px-2 text-center" title="B. Atteinte des objectifs">B</th>
                      <th className="py-2.5 px-2 text-center" title="C. Adéquation du contenu">C</th>
                      <th className="py-2.5 px-2 text-center" title="D. Clarté du formateur">D</th>
                      <th className="py-2.5 px-2 text-center" title="E. Compétences du formateur">E</th>
                      <th className="py-2.5 px-2 text-center" title="F. Qualité des supports">F</th>
                      <th className="py-2.5 px-2 text-center" title="G. Utilité travail">G</th>
                      <th className="py-2.5 px-3 text-right font-bold">Taux (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {parsedData.rows.map((row, idx) => {
                      const pct = Math.round(((row.moyenne || 0) / 4) * 100);
                      return (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-semibold text-slate-900">{row.nom}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.a}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.b}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.c}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.d}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.e}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.f}</td>
                          <td className="py-2 px-2 text-center font-mono font-semibold">{row.g}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#1e3a5f] tabular-nums">
                            {pct} %
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* AI Analysis Bar */}
              <div className="bg-blue-50/60 p-4 rounded-xl border border-blue-200/60 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#1e3a5f]" />
                    <span className="text-xs font-bold text-slate-900">
                      Analyse sémantique IA (Points forts & Suggestions)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunAIAnalysis}
                    disabled={analyzingAI}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-[#1e3a5f] hover:bg-[#162c46] disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    {analyzingAI ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Génération de la synthèse...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Générer la synthèse des points forts & suggestions
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Principaux points forts exprimés :
                    </label>
                    <textarea
                      value={aiPointsForts}
                      onChange={(e) => {
                        userEditedPointsRef.current = true;
                        setAiPointsForts(e.target.value);
                      }}
                      rows={4}
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs leading-relaxed focus:ring-1 focus:ring-[#1e3a5f]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Suggestions recueillies :
                    </label>
                    <textarea
                      value={aiSuggestions}
                      onChange={(e) => {
                        userEditedSuggestionsRef.current = true;
                        setAiSuggestions(e.target.value);
                      }}
                      rows={4}
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs leading-relaxed focus:ring-1 focus:ring-[#1e3a5f]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Fermer
          </button>

          {parsedData && (
            <div className="flex flex-wrap items-center gap-3">
              {parsedData.extractedParticipants &&
                parsedData.extractedParticipants.length > 0 && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={copyAttendanceFromExcel}
                      onChange={(e) => setCopyAttendanceFromExcel(e.target.checked)}
                      className="rounded border-slate-300 text-[#1e3a5f] focus:ring-[#1e3a5f]"
                    />
                    <span>
                      Copier Matricule, Nom et Fonction dans la fiche de présence
                    </span>
                  </label>
                )}

              <button
                type="button"
                onClick={handleConfirm}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                Copier les données dans le rapport ({parsedData.rows.length} participants)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
