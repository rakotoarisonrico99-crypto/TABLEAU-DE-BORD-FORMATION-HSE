import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileSpreadsheet,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ACTION_PLAN_STATUS_META,
  ACTION_PLAN_STATUS_ORDER,
  ActionPlanItem,
  ActionPlanStatus,
} from '../data/actionPlan';
import {
  ModuleCode,
  ModuleRecord,
  downloadWorkbookExcel,
  formatDateFR,
  formatNumberFR,
} from '../data/hse2026Data';

interface ActionPlanSectionProps {
  year: number;
  items: ActionPlanItem[];
  modules: ModuleRecord[];
  onAddItem: (item: Omit<ActionPlanItem, 'id' | 'createdAt'>) => void;
  onUpdateItem: (id: string, patch: Partial<Omit<ActionPlanItem, 'id' | 'createdAt'>>) => void;
  onDeleteItem: (id: string) => void;
}

function getDeadlineBadge(
  echeance: string,
  statut: ActionPlanStatus,
): { label: string; className: string } | null {
  if (!echeance || statut === 'termine') return null;
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate(),
  ).padStart(2, '0')}`;

  if (echeance < todayIso) {
    return {
      label: 'Échéance dépassée',
      className: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }

  const diffMs =
    new Date(`${echeance}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime();
  const diffDays = Math.ceil(diffMs / 86_400_000);
  if (diffDays <= 7) {
    return {
      label: diffDays === 0 ? "Aujourd'hui" : `J-${diffDays}`,
      className: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return null;
}

export const ActionPlanSection: React.FC<ActionPlanSectionProps> = ({
  year,
  items,
  modules,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}) => {
  const [statusFilter, setStatusFilter] = useState<ActionPlanStatus | 'ALL'>('ALL');

  const [moduleCode, setModuleCode] = useState<ModuleCode | 'GLOBAL'>(
    modules[0]?.code ?? 'GLOBAL',
  );
  const [recommandation, setRecommandation] = useState('');
  const [planAction, setPlanAction] = useState('');
  const [pilote, setPilote] = useState('');
  const [echeance, setEcheance] = useState('');
  const [statut, setStatut] = useState<ActionPlanStatus>('a_faire');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const base = statusFilter === 'ALL' ? items : items.filter((i) => i.statut === statusFilter);
    return [...base].sort((a, b) => {
      if (!a.echeance && !b.echeance) return 0;
      if (!a.echeance) return 1;
      if (!b.echeance) return -1;
      return a.echeance.localeCompare(b.echeance);
    });
  }, [items, statusFilter]);

  const counts = useMemo(() => {
    let aFaire = 0;
    let enCours = 0;
    let termine = 0;
    let bloqueOrLate = 0;
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate(),
    ).padStart(2, '0')}`;

    for (const item of items) {
      if (item.statut === 'a_faire') aFaire += 1;
      else if (item.statut === 'en_cours') enCours += 1;
      else if (item.statut === 'termine') termine += 1;
      if (
        item.statut === 'bloque' ||
        (item.statut !== 'termine' && item.echeance && item.echeance < todayIso)
      ) {
        bloqueOrLate += 1;
      }
    }
    return { total: items.length, aFaire, enCours, termine, bloqueOrLate };
  }, [items]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recommandation.trim()) {
      setFormError('Veuillez saisir la recommandation.');
      return;
    }
    if (!planAction.trim()) {
      setFormError('Veuillez saisir le plan d’action.');
      return;
    }
    if (!pilote.trim()) {
      setFormError('Veuillez saisir le nom du pilote.');
      return;
    }
    if (!echeance) {
      setFormError('Veuillez choisir une date d’échéance dans le calendrier.');
      return;
    }

    onAddItem({
      moduleCode,
      recommandation: recommandation.trim(),
      planAction: planAction.trim(),
      pilote: pilote.trim(),
      echeance,
      statut,
    });

    setRecommandation('');
    setPlanAction('');
    setPilote('');
    setEcheance('');
    setStatut('a_faire');
    setFormError(null);
  };

  const handleExportExcel = () => {
    downloadWorkbookExcel(`hse_${year}_plan_action_recommandations.xlsx`, [
      {
        name: "Plan d'action HSE",
        headers: [
          'Module',
          'Recommandation',
          "Plan d'action",
          'Pilote',
          'Échéance',
          'Statut',
        ],
        rows: filteredItems.map((item) => [
          item.moduleCode,
          item.recommandation,
          item.planAction,
          item.pilote,
          item.echeance ? formatDateFR(item.echeance) : '',
          ACTION_PLAN_STATUS_META[item.statut].label,
        ]),
      },
    ]);
  };

  return (
    <section className="bg-white border border-slate-200 border-t-2 border-t-[#FFD100] rounded-lg p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#003B82]" />
            <h2 className="text-base font-semibold text-slate-900">
              Recommandation, Plan d’action, Pilote & Échéance ({year})
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Saisie manuelle des recommandations, plans d’action, pilotes et échéances · Modifications enregistrées automatiquement
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Télécharger Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Always-available Manual Entry Form */}
      <form
        onSubmit={handleFormSubmit}
        className="p-4 rounded-lg border border-[#BFDBFE] bg-[#F8FAFF] space-y-3"
      >
        <div className="text-xs font-semibold text-[#0B1F3A]">
          Nouvelle recommandation & plan d’action (saisie manuelle)
        </div>

        {formError && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label htmlFor="ap-module" className="block text-[11px] font-medium text-slate-700 mb-1">
              Module
            </label>
            <select
              id="ap-module"
              value={moduleCode}
              onChange={(e) => setModuleCode(e.target.value as ModuleCode | 'GLOBAL')}
              className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <option value="GLOBAL">GLOBAL — Programme HSE</option>
              {modules.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code} — {m.module}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ap-pilote" className="block text-[11px] font-medium text-slate-700 mb-1">
              Pilote
            </label>
            <input
              id="ap-pilote"
              type="text"
              value={pilote}
              onChange={(e) => {
                setPilote(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Taper le nom du pilote..."
              className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            />
          </div>

          <div>
            <label htmlFor="ap-echeance" className="block text-[11px] font-medium text-slate-700 mb-1">
              Échéance
            </label>
            <input
              id="ap-echeance"
              type="date"
              value={echeance}
              onChange={(e) => {
                setEcheance(e.target.value);
                if (formError) setFormError(null);
              }}
              className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            />
          </div>

          <div>
            <label htmlFor="ap-statut" className="block text-[11px] font-medium text-slate-700 mb-1">
              Statut
            </label>
            <select
              id="ap-statut"
              value={statut}
              onChange={(e) => setStatut(e.target.value as ActionPlanStatus)}
              className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              {ACTION_PLAN_STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {ACTION_PLAN_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ap-reco" className="block text-[11px] font-medium text-slate-700 mb-1">
              Recommandation
            </label>
            <textarea
              id="ap-reco"
              rows={2}
              value={recommandation}
              onChange={(e) => {
                setRecommandation(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Saisir la recommandation manuellement..."
              className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            />
          </div>

          <div>
            <label htmlFor="ap-plan" className="block text-[11px] font-medium text-slate-700 mb-1">
              Plan d’action
            </label>
            <textarea
              id="ap-plan"
              rows={2}
              value={planAction}
              onChange={(e) => {
                setPlanAction(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Saisir le plan d’action manuellement..."
              className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
            Ajouter au plan d’action
          </button>
        </div>
      </form>

      {/* Summary & Status Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/80 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-slate-600">
            Total : <strong className="font-mono text-[#0B1F3A]">{formatNumberFR(counts.total)}</strong>
          </span>
          <span className="text-amber-800">
            À faire : <strong className="font-mono">{formatNumberFR(counts.aFaire)}</strong>
          </span>
          <span className="text-sky-700">
            En cours : <strong className="font-mono">{formatNumberFR(counts.enCours)}</strong>
          </span>
          <span className="text-emerald-700 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Terminées : <strong className="font-mono">{formatNumberFR(counts.termine)}</strong>
          </span>
          {counts.bloqueOrLate > 0 && (
            <span className="text-rose-700 inline-flex items-center gap-1 font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              Retard / bloqué : <strong className="font-mono">{formatNumberFR(counts.bloqueOrLate)}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="action-plan-filter" className="text-slate-500 whitespace-nowrap">
            Statut :
          </label>
          <select
            id="action-plan-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ActionPlanStatus | 'ALL')}
            className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1 text-slate-800 focus-visible:outline-2 focus-visible:outline-[#003B82]"
          >
            <option value="ALL">Tous ({counts.total})</option>
            {ACTION_PLAN_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {ACTION_PLAN_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inline-Editable Action Plan Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse">
          <thead className="bg-[#F4F7FC] border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Module</th>
              <th className="py-2.5 px-3 text-left font-semibold">Recommandation</th>
              <th className="py-2.5 px-3 text-left font-semibold">Plan d’action</th>
              <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Pilote</th>
              <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Échéance</th>
              <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Statut</th>
              <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredItems.map((item) => {
              const statusMeta = ACTION_PLAN_STATUS_META[item.statut];
              const deadlineBadge = getDeadlineBadge(item.echeance, item.statut);

              return (
                <tr key={item.id} className="hover:bg-[#F4F7FC]/40 transition-colors align-top">
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <select
                      value={item.moduleCode}
                      onChange={(e) =>
                        onUpdateItem(item.id, {
                          moduleCode: e.target.value as ModuleCode | 'GLOBAL',
                        })
                      }
                      aria-label="Module"
                      className="text-xs font-mono font-semibold bg-[#EBF2FC] text-[#003B82] border border-[#BFDBFE] rounded-md px-2 py-1.5 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                    >
                      <option value="GLOBAL">GLOBAL</option>
                      {modules.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.code}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 min-w-[200px]">
                    <textarea
                      rows={2}
                      value={item.recommandation}
                      onChange={(e) =>
                        onUpdateItem(item.id, { recommandation: e.target.value })
                      }
                      aria-label="Recommandation"
                      placeholder="Saisir la recommandation..."
                      className="w-full text-xs text-[#0B1F3A] bg-white border border-slate-200 hover:border-slate-300 focus:border-[#003B82] rounded-md px-2.5 py-1.5 leading-snug focus-visible:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 min-w-[220px]">
                    <textarea
                      rows={2}
                      value={item.planAction}
                      onChange={(e) => onUpdateItem(item.id, { planAction: e.target.value })}
                      aria-label="Plan d'action"
                      placeholder="Saisir le plan d'action..."
                      className="w-full text-xs text-slate-700 bg-white border border-slate-200 hover:border-slate-300 focus:border-[#003B82] rounded-md px-2.5 py-1.5 leading-snug focus-visible:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 min-w-[160px]">
                    <input
                      type="text"
                      value={item.pilote}
                      onChange={(e) => onUpdateItem(item.id, { pilote: e.target.value })}
                      aria-label="Pilote"
                      placeholder="Taper le pilote..."
                      className="w-full text-xs text-slate-900 bg-white border border-slate-200 hover:border-slate-300 focus:border-[#003B82] rounded-md px-2.5 py-1.5 focus-visible:outline-none"
                    />
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <input
                      type="date"
                      value={item.echeance}
                      onChange={(e) => onUpdateItem(item.id, { echeance: e.target.value })}
                      aria-label="Échéance"
                      className="text-xs font-mono text-slate-800 bg-white border border-slate-200 hover:border-slate-300 focus:border-[#003B82] rounded-md px-2 py-1.5 focus-visible:outline-none"
                    />
                    {deadlineBadge && (
                      <div className="mt-1">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${deadlineBadge.className}`}
                        >
                          {deadlineBadge.label}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="relative inline-block">
                      <select
                        value={item.statut}
                        onChange={(e) =>
                          onUpdateItem(item.id, { statut: e.target.value as ActionPlanStatus })
                        }
                        aria-label={`Statut pour ${item.moduleCode}`}
                        className={`appearance-none text-[11px] font-semibold border rounded-md pl-2.5 pr-6 py-1.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#003B82] ${statusMeta.selectClass}`}
                      >
                        {ACTION_PLAN_STATUS_ORDER.map((st) => (
                          <option key={st} value={st} className="bg-white text-slate-900 font-medium">
                            {ACTION_PLAN_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3 h-3 pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 opacity-70" />
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-700 transition-colors"
                      title="Supprimer cette ligne"
                      aria-label="Supprimer cette ligne"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {filteredItems.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  {items.length === 0
                    ? 'Aucune recommandation enregistrée. Utilisez le formulaire ci-dessus pour insérer manuellement votre recommandation, plan d’action, pilote et échéance.'
                    : 'Aucune ligne ne correspond au statut sélectionné.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
