import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BarChart3, LayoutGrid, Lock, Plus, Search } from 'lucide-react';
import {
  ComputedGlobals,
  ModuleCode,
  ModuleRecord,
  ParticipantEntry,
  PerformanceStatus,
  QuarterRecord,
  formatNumberFR,
  getModuleStatus,
  getQuartersForModule,
} from '../data/hse2026Data';
import {
  ModuleDonutBreakdownChart,
  ModuleQuarterlyBarChart,
  QuarterlyCumulativeComboChart,
} from './Charts';

interface ModuleDashboardViewProps {
  year: number;
  modules: ModuleRecord[];
  quarters: QuarterRecord[];
  entries?: ParticipantEntry[];
  globals: ComputedGlobals;
  selectedCode: ModuleCode;
  onSelectCode: (code: ModuleCode) => void;
  subMode: 'detail' | 'grid';
  onChangeSubMode: (mode: 'detail' | 'grid') => void;
  onOpenAddModal: (code: ModuleCode) => void;
  onOpenAddModule?: () => void;
  onOpenEditObjectif: (code: ModuleCode) => void;
  onOpenEditAxu?: (code: ModuleCode) => void;
}

export const ModuleDashboardView: React.FC<ModuleDashboardViewProps> = ({
  year,
  modules,
  quarters,
  entries,
  globals,
  selectedCode,
  onSelectCode,
  subMode,
  onChangeSubMode,
  onOpenAddModal,
  onOpenAddModule,
  onOpenEditObjectif,
  onOpenEditAxu,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PerformanceStatus>('all');

  const filteredModules = useMemo(() => {
    return modules.filter((m) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q || m.code.toLowerCase().includes(q) || m.module.toLowerCase().includes(q);
      const status = getModuleStatus(m.tauxAtteinteGlobalPct).key;
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [modules, searchQuery, statusFilter]);

  const activeModule: ModuleRecord =
    modules.find((m) => m.code === selectedCode) ?? modules[0];
  const activeQuarters = getQuartersForModule(activeModule.code, quarters);
  const activeStatus = getModuleStatus(activeModule.tauxAtteinteGlobalPct);

  const restant = Math.max(0, activeModule.objectif - activeModule.totalRealise);
  const surplus = Math.max(0, activeModule.totalRealise - activeModule.objectif);
  const barScaleMax = Math.max(activeModule.objectif, activeModule.totalRealise);

  const progGlobalPct = globals.tauxGlobalCompletePct;
  const progInternePct = globals.tauxInternePct;
  const progAxuPct = globals.tauxAxuPct;

  return (
    <div className="space-y-6">
      {/* Workspace sub-toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => onChangeSubMode('grid')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                subMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grille des {modules.length} modules
            </button>
            <button
              type="button"
              onClick={() => onChangeSubMode('detail')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                subMode === 'detail'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Fiche détaillée
            </button>
          </div>

          {subMode === 'detail' && (
            <div className="flex items-center gap-2">
              <label htmlFor="module-select" className="text-xs text-slate-500 whitespace-nowrap">
                Module actif :
              </label>
              <select
                id="module-select"
                value={activeModule.code}
                onChange={(e) => onSelectCode(e.target.value as ModuleCode)}
                className="text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.module} ({formatNumberFR(m.tauxAtteinteGlobalPct, 1)} %)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {subMode === 'grid' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un module..."
                aria-label="Rechercher un module"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82] w-48"
              />
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-md overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: `Tous (${modules.length})` },
                  { id: 'exceeded', label: '≥100 %' },
                  { id: 'on_track', label: '50–99 %' },
                  { id: 'moderate', label: '25–49 %' },
                  { id: 'critical', label: '<25 %' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {onOpenAddModule && (
              <button
                type="button"
                onClick={onOpenAddModule}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                Ajouter un module
              </button>
            )}
          </div>
        )}
      </div>

      {/* GRID VIEW: Individual mini-dashboard for EVERY module */}
      {subMode === 'grid' && (
        <>
          {filteredModules.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                Aucun module ne correspond aux filtres appliqués.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Réinitialisez la recherche ou le seuil de réalisation pour afficher les {modules.length} modules.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors"
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredModules.map((mod) => {
                const status = getModuleStatus(mod.tauxAtteinteGlobalPct);
                const qRecords = getQuartersForModule(mod.code, quarters);
                const maxBar = Math.max(mod.objectif, mod.totalRealise);
                const intW = (mod.realiseInterne / maxBar) * 100;
                const axuW = (mod.realiseAxu / maxBar) * 100;

                return (
                  <article
                    key={mod.code}
                    className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
                        <span className="font-mono font-semibold text-slate-700">{mod.code}</span>
                        <span className={`font-medium ${status.textClass}`}>{status.label}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 leading-snug min-h-[44px]">
                        {mod.module}
                      </h3>

                      <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2">
                        <div>
                          <div className="text-[11px] text-slate-500">Réalisé / Obj.</div>
                          <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                            {mod.totalRealise}{' '}
                            <span className="text-slate-400 font-normal">/ {mod.objectif}</span>
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Taux global</div>
                          <div className={`font-mono text-sm font-semibold tabular-nums ${status.textClass}`}>
                            {formatNumberFR(mod.tauxAtteinteGlobalPct, 1)} %
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Durée prévue</div>
                          <div className="font-mono text-sm font-medium tabular-nums text-slate-800">
                            {mod.dureeTotaleH !== null ? `${mod.dureeTotaleH} h` : '—'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums mb-1">
                          <span>Int. {mod.realiseInterne} ({formatNumberFR(mod.tauxInternePct, 1)}%)</span>
                          <span>AXU {mod.realiseAxu} ({formatNumberFR(mod.tauxAxuPct, 1)}%)</span>
                        </div>
                        <div className="h-2.5 w-full bg-slate-100 rounded-xs overflow-hidden flex">
                          <div style={{ width: `${intW}%` }} className="bg-[#003B82] h-full" />
                          <div style={{ width: `${axuW}%` }} className="bg-[#F5B800] h-full" />
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <div className="text-[11px] text-slate-500 mb-1">
                          Réalisations internes trimestrielles
                        </div>
                        <ModuleQuarterlyBarChart
                          quarters={qRecords}
                          objectif={mod.objectif}
                          compact
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenAddModal(mod.code)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-[#003B82] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Ajouter participants
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCode(mod.code);
                          onChangeSubMode('detail');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003B82] hover:text-[#002B61] transition-colors whitespace-nowrap shrink-0"
                      >
                        Détail module
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* DETAIL VIEW: Full analytical dashboard for selected module */}
      {subMode === 'detail' && (
        <div className="space-y-6">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {modules.map((m) => (
              <button
                key={m.code}
                type="button"
                onClick={() => onSelectCode(m.code)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  m.code === activeModule.code
                    ? 'bg-[#003B82] text-white border-[#003B82]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#003B82]/40 hover:bg-[#EBF2FC]/50'
                }`}
              >
                {m.code} · {formatNumberFR(m.tauxAtteinteGlobalPct, 1)}%
              </button>
            ))}
          </div>

          <section className="bg-white border border-slate-200 border-t-2 border-t-[#003B82] rounded-lg p-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#003B82]">{activeModule.code}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${activeStatus.textClass}`}>{activeStatus.label}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeModule.nbSessions !== null
                      ? `${activeModule.nbSessions} sessions × ${activeModule.heuresParSession} h (${activeModule.dureeTotaleH} h prévues)`
                      : 'Sessions non planifiées'}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] mt-1">
                  {activeModule.module}
                </h2>
                {activeModule.note && (
                  <p className="text-xs text-slate-600 mt-1.5 max-w-3xl">{activeModule.note}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAddModal(activeModule.code)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                  Ajouter participants
                </button>
                {(() => {
                  const idx = modules.findIndex((m) => m.code === activeModule.code);
                  const prevMod = modules[(idx - 1 + modules.length) % modules.length];
                  const nextMod = modules[(idx + 1) % modules.length];
                  return (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectCode(prevMod.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        {prevMod.code}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectCode(nextMod.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        {nextMod.code}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 pt-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-500">Objectif annuel {year}</div>
                  <button
                    type="button"
                    onClick={() => onOpenEditObjectif(activeModule.code)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#003B82] hover:text-[#002B61] bg-[#EBF2FC] hover:bg-[#DCE7F9] rounded transition-colors whitespace-nowrap shrink-0"
                    title="Modifier l'objectif annuel (code HSE requis)"
                  >
                    <Lock className="w-3 h-3" />
                    Modifier
                  </button>
                </div>
                <div className="text-xl font-semibold font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                  {formatNumberFR(activeModule.objectif)} <span className="text-xs font-normal text-slate-500">pers.</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total réalisé</div>
                <div className="text-xl font-semibold font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                  {formatNumberFR(activeModule.totalRealise)} <span className="text-xs font-normal text-slate-500">pers.</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Réalisation interne</div>
                <div className="text-xl font-semibold font-mono tabular-nums text-[#003B82] mt-0.5">
                  {formatNumberFR(activeModule.realiseInterne)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({formatNumberFR(activeModule.tauxInternePct, 1)} %)
                  </span>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-500">Réalisation AXU</div>
                  {onOpenEditAxu && (
                    <button
                      type="button"
                      onClick={() => onOpenEditAxu(activeModule.code)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#8A5A00] hover:text-[#6B4500] bg-[#FEF3C7]/70 hover:bg-[#FDE68A]/80 rounded transition-colors whitespace-nowrap shrink-0"
                      title="Modifier la réalisation AXU (code HSE requis)"
                    >
                      <Lock className="w-3 h-3" />
                      Modifier
                    </button>
                  )}
                </div>
                <div className="text-xl font-semibold font-mono tabular-nums text-[#B47B00] mt-0.5">
                  {formatNumberFR(activeModule.realiseAxu)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({formatNumberFR(activeModule.tauxAxuPct, 1)} %)
                  </span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">
                  {surplus > 0 ? 'Surplus sur objectif' : 'Reste à former'}
                </div>
                <div
                  className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${
                    surplus > 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {surplus > 0 ? `+${formatNumberFR(surplus)}` : formatNumberFR(restant)}{' '}
                  <span className="text-xs font-normal text-slate-500">pers.</span>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Graph 1: Rythme trimestriel interne (Q1-Q4) + Durée trimestrielle */}
            <section className="bg-white border border-slate-200 rounded-lg p-6">
              <QuarterlyCumulativeComboChart
                quarters={activeQuarters}
                entries={entries}
                year={year}
                title="Rythme trimestriel interne (Q1 – Q4)"
                subtitle={`Réalisations internes et durée trimestrielle (${activeModule.realiseInterne} pers.)`}
                downloadFilename={`rythme_trimestriel_${activeModule.code}.png`}
              />

              <div className="mt-4 pt-4 border-t border-slate-100 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-200">
                      <th className="py-2 text-left font-medium">Période</th>
                      <th className="py-2 text-right font-medium">Réalisé interne</th>
                      <th className="py-2 text-right font-medium">Durée (h)</th>
                      <th className="py-2 text-right font-medium">Part de l’objectif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {activeQuarters.map((q) => {
                      const hrs = q.dureeHeures ?? 0;
                      return (
                        <tr key={`${q.code}-${q.trimestre}`} className="hover:bg-slate-50">
                          <td className="py-2 text-left font-sans font-medium text-slate-800">
                            {q.trimestre}
                          </td>
                          <td className="py-2 text-right text-slate-900 font-semibold">
                            {q.realiseInterne}
                          </td>
                          <td className="py-2 text-right text-[#B47B00] font-medium">
                            {formatNumberFR(hrs, Number.isInteger(hrs) ? 0 : 1)} h
                          </td>
                          <td className="py-2 text-right text-slate-600">
                            {q.partObjectifAnnuelPct !== null
                              ? `${formatNumberFR(q.partObjectifAnnuelPct, 1)} %`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Graph 2: Total réalisé sur l'objectif + Benchmark */}
            <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-6">
              <ModuleDonutBreakdownChart
                objectif={activeModule.objectif}
                realiseInterne={activeModule.realiseInterne}
                realiseAxu={activeModule.realiseAxu}
                scopeLabel={`du module ${activeModule.code}`}
                downloadFilename={`repartition_${activeModule.code}.png`}
              />

              <div className="pt-5 border-t border-slate-100 space-y-4">
                <div className="text-xs font-medium text-slate-800">
                  Comparatif taux module vs moyenne du programme
                </div>

                  {[
                    {
                      label: 'Taux global',
                      modVal: activeModule.tauxAtteinteGlobalPct,
                      avgVal: progGlobalPct,
                      color: 'bg-[#0B1F3A]',
                    },
                    {
                      label: 'Taux interne',
                      modVal: activeModule.tauxInternePct,
                      avgVal: progInternePct,
                      color: 'bg-[#003B82]',
                    },
                    {
                      label: 'Taux AXU',
                      modVal: activeModule.tauxAxuPct,
                      avgVal: progAxuPct,
                      color: 'bg-[#F5B800]',
                    },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600">{row.label}</span>
                        <span className="font-mono tabular-nums text-slate-800">
                          <strong>{formatNumberFR(row.modVal, 1)} %</strong>
                          <span className="text-slate-400">
                            {' '}
                            (moy. {formatNumberFR(row.avgVal, 1)} %)
                          </span>
                        </span>
                      </div>
                      <div className="relative h-2.5 bg-slate-100 rounded-xs">
                        <div
                          style={{ width: `${Math.min((row.modVal / 155) * 100, 100)}%` }}
                          className={`h-full rounded-xs ${row.color}`}
                        />
                        <div
                          style={{ left: `${Math.min((row.avgVal / 155) * 100, 100)}%` }}
                          className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-amber-600"
                          title={`Moyenne programme : ${row.avgVal} %`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

              <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-4">
                <div>
                  <div className="text-[11px] text-slate-500">Heures / session</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 mt-0.5">
                    {activeModule.heuresParSession !== null ? `${activeModule.heuresParSession} h` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Sessions prévues</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 mt-0.5">
                    {activeModule.nbSessions !== null ? activeModule.nbSessions : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Durée totale prévue</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 mt-0.5">
                    {activeModule.dureeTotaleH !== null ? `${activeModule.dureeTotaleH} h` : '—'}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
