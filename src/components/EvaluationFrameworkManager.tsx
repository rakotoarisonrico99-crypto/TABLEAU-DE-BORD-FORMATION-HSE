import React, { useState, useEffect } from 'react';
import { EvaluationFramework, EvaluationQuestion } from '../types/evaluation';
import { defaultEvaluationFrameworks } from '../data/evaluationFrameworksData';
import { downloadEvaluationPdf } from '../utils/evaluationPdfGenerator';
import { FileText, Download, Plus, Trash2, CheckCircle2, RotateCcw, Award } from 'lucide-react';

export const EvaluationFrameworkManager: React.FC = () => {
  const [frameworks, setFrameworks] = useState<Record<string, EvaluationFramework>>(() => {
    const saved = localStorage.getItem('yas_evaluation_frameworks_v1');
    if (saved) {
      try {
        return { ...defaultEvaluationFrameworks, ...JSON.parse(saved) };
      } catch {
        return defaultEvaluationFrameworks;
      }
    }
    return defaultEvaluationFrameworks;
  });

  const trainingKeys = Object.keys(frameworks);
  const [selectedTraining, setSelectedTraining] = useState<string>(trainingKeys[0] || '');
  const [currentFramework, setCurrentFramework] = useState<EvaluationFramework>(
    frameworks[trainingKeys[0]] || defaultEvaluationFrameworks[trainingKeys[0]]
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (frameworks[selectedTraining]) {
      setCurrentFramework(frameworks[selectedTraining]);
    }
  }, [selectedTraining, frameworks]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleSave = () => {
    const updated = {
      ...frameworks,
      [selectedTraining]: currentFramework,
    };
    setFrameworks(updated);
    try {
      localStorage.setItem('yas_evaluation_frameworks_v1', JSON.stringify(updated));
      showToast('Trame d\'évaluation enregistrée avec succès.');
    } catch {
      showToast('Erreur lors de la sauvegarde locale.');
    }
  };

  const handleReset = () => {
    if (window.confirm('Voulez-vous réinitialiser cette trame avec les questions d\'origine ?')) {
      const original = defaultEvaluationFrameworks[selectedTraining];
      if (original) {
        setCurrentFramework(JSON.parse(JSON.stringify(original)));
        showToast('Trame réinitialisée.');
      }
    }
  };

  const handleAddQuestion = () => {
    const newQ: EvaluationQuestion = {
      id: 'q-' + Date.now(),
      number: currentFramework.questions.length + 1,
      questionText: 'Nouvelle question d\'évaluation...',
      points: 5,
      type: 'open',
    };
    setCurrentFramework({
      ...currentFramework,
      questions: [...currentFramework.questions, newQ],
    });
  };

  const handleUpdateQuestion = (index: number, updatedQ: EvaluationQuestion) => {
    const qs = [...currentFramework.questions];
    qs[index] = updatedQ;
    setCurrentFramework({
      ...currentFramework,
      questions: qs,
    });
  };

  const handleDeleteQuestion = (index: number) => {
    const qs = currentFramework.questions.filter((_, idx) => idx !== index);
    // Re-number
    const renumbered = qs.map((q, idx) => ({ ...q, number: idx + 1 }));
    setCurrentFramework({
      ...currentFramework,
      questions: renumbered,
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1e3a5f] text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#1e3a5f] to-[#2c5282] rounded-2xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-blue-200 font-bold mb-1">
            <Award className="w-4 h-4 text-emerald-400" />
            <span>Option 2 · Gestion & Personnalisation</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Évaluation des Acquis (Trame des Questions)
          </h1>
          <p className="text-xs text-slate-200 mt-1 max-w-2xl">
            Mettez à jour les questionnaires d'évaluation des acquis pour chaque module de formation et téléchargez les questionnaires au format PDF officiel.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => downloadEvaluationPdf(currentFramework)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Télécharger l'évaluation PDF
          </button>
        </div>
      </div>

      {/* Selector & Actions Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
            Sélectionner le module de formation :
          </label>
          <select
            value={selectedTraining}
            onChange={(e) => setSelectedTraining(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
          >
            {trainingKeys.map((key) => (
              <option key={key} value={key}>
                {key} ({frameworks[key]?.questions.length || 0} questions · Max {frameworks[key]?.maxScore} pts)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 pt-5 lg:pt-0">
          <button
            onClick={handleReset}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5"
            title="Réinitialiser avec le modèle d'origine"
          >
            <RotateCcw className="w-4 h-4" />
            Réinitialiser
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2.5 bg-[#1e3a5f] hover:bg-[#162c46] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Enregistrer les modifications
          </button>
        </div>
      </div>

      {/* Global Metadata Editor for Current Framework */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-600" />
          Paramètres généraux de l'évaluation
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Note maximale (points)</label>
            <input
              type="number"
              value={currentFramework.maxScore}
              onChange={(e) =>
                setCurrentFramework({ ...currentFramework, maxScore: Number(e.target.value) })
              }
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Seuil de réussite (points)</label>
            <input
              type="number"
              step="0.5"
              value={currentFramework.passingScore}
              onChange={(e) =>
                setCurrentFramework({ ...currentFramework, passingScore: Number(e.target.value) })
              }
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Durée (minutes)</label>
            <input
              type="number"
              value={currentFramework.durationMinutes || 30}
              onChange={(e) =>
                setCurrentFramework({ ...currentFramework, durationMinutes: Number(e.target.value) })
              }
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Consignes générales pour le participant</label>
          <textarea
            rows={2}
            value={currentFramework.instructions}
            onChange={(e) =>
              setCurrentFramework({ ...currentFramework, instructions: e.target.value })
            }
            className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 text-xs text-slate-800 focus:ring-2 focus:ring-[#1e3a5f]"
          />
        </div>
      </div>

      {/* Questions List */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
            Questions de la trame ({currentFramework.questions.length} questions)
          </h2>
          <button
            onClick={handleAddQuestion}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#1e3a5f] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Ajouter une question
          </button>
        </div>

        <div className="space-y-4">
          {currentFramework.questions.map((q, idx) => (
            <div
              key={q.id || idx}
              className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 relative group"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-[#1e3a5f] text-white flex items-center justify-center font-bold text-xs">
                    {idx + 1}
                  </span>
                  <select
                    value={q.type}
                    onChange={(e) =>
                      handleUpdateQuestion(idx, {
                        ...q,
                        type: e.target.value as 'qcm' | 'open' | 'true_false' | 'practical',
                      })
                    }
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700"
                  >
                    <option value="open">Question ouverte</option>
                    <option value="qcm">QCM (Choix multiples)</option>
                    <option value="true_false">Vrai / Faux</option>
                  </select>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">Points :</span>
                    <input
                      type="number"
                      value={q.points}
                      onChange={(e) =>
                        handleUpdateQuestion(idx, { ...q, points: Number(e.target.value) })
                      }
                      className="w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-center text-slate-800"
                    />
                  </div>
                  <button
                    onClick={() => handleDeleteQuestion(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    title="Supprimer la question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Énoncé de la question
                </label>
                <textarea
                  rows={2}
                  value={q.questionText}
                  onChange={(e) =>
                    handleUpdateQuestion(idx, { ...q, questionText: e.target.value })
                  }
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-[#1e3a5f]"
                />
              </div>

              {q.type === 'qcm' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Options de réponse (séparées par des virgules ou liste)
                  </label>
                  <input
                    type="text"
                    value={q.options ? q.options.join(', ') : ''}
                    onChange={(e) =>
                      handleUpdateQuestion(idx, {
                        ...q,
                        options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      })
                    }
                    placeholder="Option 1, Option 2, Option 3"
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                  Réponse attendue / Critère de correction
                </label>
                <input
                  type="text"
                  value={q.expectedAnswer || ''}
                  onChange={(e) =>
                    handleUpdateQuestion(idx, { ...q, expectedAnswer: e.target.value })
                  }
                  placeholder="Élément de correction attendu..."
                  className="w-full bg-emerald-50/50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-emerald-900"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
