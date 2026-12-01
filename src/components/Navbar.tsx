import {
  Download,
  Upload,
  FileText,
  CheckCircle2,
  RotateCcw,
  Loader2,
  Lock,
  Award,
} from 'lucide-react';

interface NavbarProps {
  activeView: 'editor' | 'preview' | 'syllabus' | 'evaluation';
  setActiveView: (view: 'editor' | 'preview' | 'syllabus' | 'evaluation') => void;
  onPrint: () => void;
  onDownloadPdf?: () => void;
  isDownloadingPdf?: boolean;
  onExportJson: () => void;
  onImportJson: () => void;
  onReset: () => void;
  onLockApp?: () => void;
  courseTitle: string;
  embedded?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  setActiveView,
  onPrint,
  onDownloadPdf,
  isDownloadingPdf = false,
  onExportJson,
  onImportJson,
  onReset,
  onLockApp,
  courseTitle,
  embedded = false,
}) => {
  return (
    <header
      className={`no-print sticky ${
        embedded ? 'top-14 z-20' : 'top-0 z-40'
      } bg-white border-b border-slate-200`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-[#1e3a5f] text-white flex items-center justify-center font-bold text-sm tracking-wide">
              RF
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
                Rapport de Formation
              </span>
              <span className="text-xs text-slate-500 truncate max-w-[220px]">
                {courseTitle || 'Nouvelle session'} · R. Rakotoarison
              </span>
            </div>
          </div>

          {/* Zone 2: Navigation Links (single-line whitespace-nowrap) */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setActiveView('editor')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'editor'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Éditeur du rapport
            </button>
            <button
              onClick={() => setActiveView('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeView === 'preview'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              Aperçu officiel & PDF
            </button>
            <button
              onClick={() => setActiveView('syllabus')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeView === 'syllabus'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Syllabus catalogue
            </button>
            <button
              onClick={() => setActiveView('evaluation')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeView === 'evaluation'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-amber-600" />
              Évaluation des Acquis
            </button>
          </nav>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1 border-r border-slate-200 pr-2">
              <button
                onClick={onExportJson}
                title="Exporter le projet en fichier JSON"
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg text-xs flex items-center gap-1"
              >
                <Download className="w-4 h-4" />
                <span className="hidden lg:inline text-xs">Sauvegarder</span>
              </button>
              <button
                onClick={onImportJson}
                title="Ouvrir un rapport sauvegardé (.json)"
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg text-xs flex items-center gap-1"
              >
                <Upload className="w-4 h-4" />
                <span className="hidden lg:inline text-xs">Ouvrir</span>
              </button>
              <button
                onClick={onReset}
                title="Réinitialiser avec le rapport modèle Travail en Hauteur"
                className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              {onLockApp && (
                <button
                  type="button"
                  onClick={onLockApp}
                  title="Verrouiller l'accès (Code d'accès HSE)"
                  className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg text-xs"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onDownloadPdf || onPrint}
              disabled={isDownloadingPdf}
              title="Télécharger directement le rapport en fichier PDF modifiable (texte sélectionnable)"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1e3a5f] hover:bg-[#162c46] disabled:opacity-70 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs cursor-pointer"
            >
              {isDownloadingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {isDownloadingPdf ? 'Génération PDF...' : 'Télécharger PDF modifiable'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
