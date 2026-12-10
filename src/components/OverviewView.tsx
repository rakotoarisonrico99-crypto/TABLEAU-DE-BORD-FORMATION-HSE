import React, { useMemo, useState } from 'react';
import { ArrowDownUp, ArrowRight, ChevronRight, Download, FileSpreadsheet, Lock, Plus, Presentation, Search, Users } from 'lucide-react';
import {
  ComputedGlobals,
  ModuleCode,
  ModuleRecord,
  MonthlyRecord,
  ParticipantEntry,
  QuarterRecord,
  ReportStatus,
  computeAbsenteismeRate,
  formatNumberFR,
  getModuleStatus,
} from '../data/hse2026Data';
import { downloadHistoryExcel } from '../data/excelExport';
import {
  MonthlyDetailRow,
  MonthlyDetailTotals,
  downloadMonthlyTablePng,
} from '../data/monthlyImageExport';
import {
  AttainmentRateChart,
  ModuleComparisonChart,
  ModuleDonutBreakdownChart,
  MonthlyComboChart,
  QuarterlyCumulativeComboChart,
} from './Charts';
import { HistoryTable } from './HistoryTable';
import {
  DEFAULT_HISTORY_FILTERS,
  HistoryFilterBar,
  HistoryFiltersState,
  filterHistoryEntries,
  hasActiveHistoryFilters,
} from './HistoryFilterBar';
import { MonthlyParticipantsModal } from './MonthlyParticipantsModal';
import { ActionPlanSection } from './ActionPlanSection';
import { ActionPlanItem } from '../data/actionPlan';

type SortField = 'default' | 'taux' | 'total' | 'objectif' | 'interne';

interface OverviewViewProps {
  year: number;
  modules: ModuleRecord[];
  quarters: QuarterRecord[];
  monthly: MonthlyRecord[];
  globals: ComputedGlobals;
  entries: ParticipantEntry[];
  addedEntriesCount: number;
  onOpenModule: (code: ModuleCode) => void;
  onOpenAllModulesGrid: () => void;
  onOpenAddModal: (moduleCode?: ModuleCode) => void;
  onOpenAddModule?: () => void;
  onOpenEditObjectif: (moduleCode?: ModuleCode) => void;
  onOpenEditAxu?: (moduleCode?: ModuleCode) => void;
  onRemoveEntry: (id: string) => void;
  onUpdateEntryStatus: (id: string, status: ReportStatus) => void;
  onResetAllEntries: () => void;
  actionPlanItems: ActionPlanItem[];
  onAddActionItem: (item: Omit<ActionPlanItem, 'id' | 'createdAt'>) => void;
  onUpdateActionItem: (
    id: string,
    patch: Partial<Omit<ActionPlanItem, 'id' | 'createdAt'>>,
  ) => void;
  onDeleteActionItem: (id: string) => void;
  onExportPptx?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  year,
  modules,
  quarters,
  monthly,
  globals,
  entries,
  addedEntriesCount,
  onOpenModule,
  onOpenAllModulesGrid,
  onOpenAddModal,
  onOpenAddModule,
  onOpenEditObjectif,
  onOpenEditAxu,
  onRemoveEntry,
  onUpdateEntryStatus,
  onResetAllEntries,
  actionPlanItems,
  onAddActionItem,
  onUpdateActionItem,
  onDeleteActionItem,
  onExportPptx,
}) => {
  const [perimeter, setPerimeter] = useState<'recalculated' | 'source'>('recalculated');
  const [sortField, setSortField] = useState<SortField>('default');
  const [tableQuery, setTableQuery] = useState('');
  const [historyFilters, setHistoryFilters] =
    useState<HistoryFiltersState>(DEFAULT_HISTORY_FILTERS);
  const [participantsModalMonth, setParticipantsModalMonth] = useState<number | 'ALL' | null>(null);

  const filteredHistoryEntries = useMemo(
    () => filterHistoryEntries(entries, historyFilters),
    [entries, historyFilters],
  );
  const isHistoryFiltered = hasActiveHistoryFilters(historyFilters);

  const sortedModules = useMemo(() => {
    const base = [...modules];
    if (sortField === 'taux') {
      base.sort((a, b) => b.tauxAtteinteGlobalPct - a.tauxAtteinteGlobalPct);
    } else if (sortField === 'total') {
      base.sort((a, b) => b.totalRealise - a.totalRealise);
    } else if (sortField === 'objectif') {
      base.sort((a, b) => b.objectif - a.objectif);
    } else if (sortField === 'interne') {
      base.sort((a, b) => b.realiseInterne - a.realiseInterne);
    }
    return base;
  }, [modules, sortField]);

  const tableRows = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    if (!q) return sortedModules;
    return sortedModules.filter(
      (m) => m.code.toLowerCase().includes(q) || m.module.toLowerCase().includes(q),
    );
  }, [sortedModules, tableQuery]);

  const totalRealiseDisplay =
    perimeter === 'recalculated' ? globals.totalRealiseComplete : globals.totalRealiseSourceScope;
  const tauxGlobalDisplay =
    perimeter === 'recalculated' ? globals.tauxGlobalCompletePct : globals.tauxGlobalSourcePct;

  const modulesAbove70 = modules.filter((m) => m.tauxAtteinteGlobalPct >= 70).length;

  const monthlyDetail = useMemo<{
    rows: MonthlyDetailRow[];
    totals: MonthlyDetailTotals;
  }>(() => {
    const internalByMonth = new Map<number, ParticipantEntry[]>();
    entries.forEach((e) => {
      if (e.type !== 'interne') return;
      const list = internalByMonth.get(e.moisNum);
      if (list) list.push(e);
      else internalByMonth.set(e.moisNum, [e]);
    });

    let totalSessions = 0;
    let totalRealiseInterne = 0;
    let totalAbsents = 0;

    const rows: MonthlyDetailRow[] = monthly.map((m) => {
      const monthEntries = internalByMonth.get(m.moisNum) ?? [];
      const isPopulated = m.realisationsInternes !== null;
      const sessionsCount = isPopulated ? monthEntries.length : null;
      const absentCount = isPopulated
        ? monthEntries.reduce((acc, e) => acc + e.absentCount, 0)
        : null;
      const absenteeismRate =
        isPopulated && m.realisationsInternes !== null && absentCount !== null
          ? computeAbsenteismeRate(m.realisationsInternes, absentCount)
          : null;
      const partPct =
        m.realisationsInternes !== null && globals.objectifTotal > 0
          ? (m.realisationsInternes / globals.objectifTotal) * 100
          : null;

      if (sessionsCount !== null) totalSessions += sessionsCount;
      if (m.realisationsInternes !== null) totalRealiseInterne += m.realisationsInternes;
      if (absentCount !== null) totalAbsents += absentCount;

      return {
        moisNum: m.moisNum,
        mois: m.mois,
        sessionsCount,
        realisationsInternes: m.realisationsInternes,
        absentCount,
        absenteeismRate,
        dureeHeures: m.dureeHeures,
        partPct,
      };
    });

    const totals: MonthlyDetailTotals = {
      sessionsCount: totalSessions,
      realisationsInternes: totalRealiseInterne,
      absentCount: totalAbsents,
      absenteeismRate: computeAbsenteismeRate(totalRealiseInterne, totalAbsents),
      dureeHeures: globals.totalHeuresMensuelles,
      partPct:
        globals.objectifTotal > 0 ? (totalRealiseInterne / globals.objectifTotal) * 100 : 0,
    };

    return { rows, totals };
  }, [entries, monthly, globals.objectifTotal, globals.totalHeuresMensuelles]);

  return (
    <div className="space-y-6">
      {/* Perimeter selector + Global KPI strip */}
      <section className="bg-white border border-slate-200 border-t-2 border-t-[#003B82] rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#F4F7FC]">
          <div className="text-xs text-slate-600">
            Programme annuel HSE {year} <span aria-hidden="true">·</span> {modules.length} modules actifs
            {addedEntriesCount > 0 && (
              <>
                {' '}
                <span aria-hidden="true">·</span>{' '}
                <button
                  type="button"
                  onClick={() => onOpenAddModal()}
                  className="font-semibold text-[#003B82] hover:text-[#002B61] underline underline-offset-2"
                >
                  {addedEntriesCount} session{addedEntriesCount > 1 ? 's' : ''} en historique
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onExportPptx && (
              <button
                type="button"
                onClick={onExportPptx}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#003B82] bg-white text-[#003B82] hover:bg-[#EBF2FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Presentation className="w-3.5 h-3.5 text-[#B47B00]" />
                Exporter le tableau de bord en PowerPoint
              </button>
            )}
            <div className="inline-flex items-center p-0.5 bg-[#E3ECF8] rounded-md">
              <button
                type="button"
                onClick={() => setPerimeter('recalculated')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  perimeter === 'recalculated'
                    ? 'bg-[#003B82] text-white shadow-xs'
                    : 'text-slate-700 hover:text-[#003B82]'
                }`}
              >
                Périmètre complet ({formatNumberFR(globals.totalRealiseComplete)})
              </button>
              <button
                type="button"
                onClick={() => setPerimeter('source')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  perimeter === 'source'
                    ? 'bg-[#003B82] text-white shadow-xs'
                    : 'text-slate-700 hover:text-[#003B82]'
                }`}
              >
                Périmètre source ({formatNumberFR(globals.totalRealiseSourceScope)})
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-500">Objectif annuel {year}</div>
              <button
                type="button"
                onClick={() => onOpenEditObjectif()}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#003B82] hover:text-[#002B61] bg-[#EBF2FC] hover:bg-[#DCE7F9] rounded transition-colors whitespace-nowrap shrink-0"
                title="Modifier l'objectif annuel (code HSE requis)"
              >
                <Lock className="w-3 h-3" />
                Modifier
              </button>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
              {formatNumberFR(globals.objectifTotal)}{' '}
              <span className="text-xs font-normal text-slate-500">pers.</span>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Somme des {modules.length} modules ({year})
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-slate-500">Total réalisé & atteinte</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
              {formatNumberFR(totalRealiseDisplay)}{' '}
              <span className="text-sm font-semibold text-[#003B82]">
                ({formatNumberFR(tauxGlobalDisplay, 1)} %)
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {perimeter === 'recalculated'
                ? 'Inclut IGE et EXSH'
                : 'Hors IGE et EXSH (périmètre source)'}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-slate-500">Réalisations internes</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#003B82] mt-1">
              {formatNumberFR(globals.realiseInterneTotal)}{' '}
              <span className="text-sm font-semibold">
                ({formatNumberFR(globals.tauxInternePct, 1)} %)
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 flex items-center justify-between gap-2">
              <span>
                AXU :{' '}
                <span className="font-medium text-[#B47B00]">
                  {formatNumberFR(globals.realiseAxuTotal)} pers.
                </span>{' '}
                ({formatNumberFR(globals.tauxAxuPct, 1)} %)
              </span>
              {onOpenEditAxu && (
                <button
                  type="button"
                  onClick={() => onOpenEditAxu()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#8A5A00] hover:text-[#6B4500] bg-[#FEF3C7]/70 hover:bg-[#FDE68A]/80 rounded transition-colors whitespace-nowrap shrink-0"
                  title="Modifier la réalisation AXU (code HSE requis)"
                >
                  <Lock className="w-3 h-3" />
                  Modifier AXU
                </button>
              )}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-slate-500">Volume horaire</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
              {formatNumberFR(
                globals.totalHeuresMensuelles,
                Number.isInteger(globals.totalHeuresMensuelles) ? 0 : 1,
              )}{' '}
              <span className="text-xs font-normal text-slate-500">h réalisées</span>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {formatNumberFR(globals.dureeTotalePrevueH)} h prévues ({globals.totalSessionsPrevues} sessions)
            </div>
          </div>
        </div>
      </section>

      {/* First-View Charts: Rythme trimestriel interne (Q1-Q4) & Total réalisé sur l'objectif */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <QuarterlyCumulativeComboChart
            quarters={quarters}
            entries={entries}
            year={year}
            onSelectModule={onOpenModule}
            title="Rythme trimestriel interne (Q1 – Q4)"
            subtitle={`Réalisations internes et durée trimestrielle (${formatNumberFR(globals.realiseInterneTotal)} pers.)`}
            downloadFilename="rythme_trimestriel_programme.png"
          />
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <ModuleDonutBreakdownChart
            objectif={globals.objectifTotal}
            realiseInterne={globals.realiseInterneTotal}
            realiseAxu={globals.realiseAxuTotal}
            scopeLabel="global"
            downloadFilename={`repartition_globale_hse_${year}.png`}
          />
        </section>
      </div>

      {/* Global Monthly Rhythm Chart + Monthly Detail Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <MonthlyComboChart
          data={monthly}
          height={270}
          title="Dynamique mensuelle des réalisations internes et heures"
          subtitle={`Cumul mensuel actuel : ${formatNumberFR(globals.totalPersonnesMensuelles)} personnes formées et ${formatNumberFR(globals.totalHeuresMensuelles, Number.isInteger(globals.totalHeuresMensuelles) ? 0 : 1)} heures dispensées`}
          downloadFilename={`dynamique_mensuelle_globale_${year}.png`}
        />

        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Suivi mensuel détaillé ({year})
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-600 mt-0.5">
                Sessions, réalisations internes, absents, taux d’absentéisme, volume horaire et part de l’objectif · Cliquez sur une ligne pour voir la liste des participants
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadMonthlyTablePng(
                  year,
                  monthlyDetail.rows,
                  monthlyDetail.totals,
                  globals.objectifTotal,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Télécharger en image
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F4F7FC] text-slate-700 border-b border-slate-200">
                    <th className="py-3.5 px-4 text-left font-semibold whitespace-nowrap">Période</th>
                    <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Sessions</th>
                    <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Réalisé interne</th>
                    <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Absents</th>
                    <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Taux d’absentéisme</th>
                    <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Durée (h)</th>
                    <th className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">Part de l’objectif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {monthlyDetail.rows.map((m) => {
                    const hrs = m.dureeHeures;
                    const rateColor =
                      m.absenteeismRate === null
                        ? 'text-slate-400'
                        : m.absenteeismRate >= 25
                          ? 'text-rose-600'
                          : m.absenteeismRate > 0
                            ? 'text-amber-600'
                            : 'text-emerald-600';
                    return (
                      <tr
                        key={m.moisNum}
                        onClick={() => setParticipantsModalMonth(m.moisNum)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setParticipantsModalMonth(m.moisNum);
                          }
                        }}
                        tabIndex={0}
                        title={`Voir la liste des participants de ${m.mois} ${year}`}
                        className="group cursor-pointer odd:bg-white even:bg-slate-50/45 hover:bg-[#EBF2FC]/70 focus-visible:outline-2 focus-visible:outline-[#003B82] transition-colors"
                      >
                        <td className="py-3 px-4 text-left font-sans font-semibold text-slate-800 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2 group-hover:text-[#003B82] transition-colors">
                            <span>{m.mois}</span>
                            {m.sessionsCount !== null && m.sessionsCount > 0 && (
                              <Users className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#003B82] transition-colors" />
                            )}
                            <ChevronRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 text-[#003B82] transition-all" />
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-[#0B1F3A] font-semibold whitespace-nowrap">
                          {m.sessionsCount !== null ? formatNumberFR(m.sessionsCount) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right text-[#003B82] font-bold whitespace-nowrap">
                          {m.realisationsInternes !== null
                            ? formatNumberFR(m.realisationsInternes)
                            : '—'}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${
                            m.absentCount === null
                              ? 'text-slate-400'
                              : m.absentCount > 0
                                ? 'text-slate-900'
                                : 'text-slate-500'
                          }`}
                        >
                          {m.absentCount !== null ? formatNumberFR(m.absentCount) : '—'}
                        </td>
                        <td className={`py-3 px-4 text-right font-semibold whitespace-nowrap ${rateColor}`}>
                          {m.absenteeismRate !== null
                            ? `${formatNumberFR(m.absenteeismRate, 1)} %`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right text-[#B47B00] font-semibold whitespace-nowrap">
                          {hrs !== null
                            ? `${formatNumberFR(hrs, Number.isInteger(hrs) ? 0 : 1)} h`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700 font-medium whitespace-nowrap">
                          {m.partPct !== null ? `${formatNumberFR(m.partPct, 1)} %` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr
                    onClick={() => setParticipantsModalMonth('ALL')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setParticipantsModalMonth('ALL');
                      }
                    }}
                    tabIndex={0}
                    title={`Voir toute la liste des participants (${year})`}
                    className="group cursor-pointer bg-[#F4F7FC] hover:bg-[#E4ECF9] border-t-2 border-slate-300 font-mono tabular-nums font-bold text-sm transition-colors"
                  >
                    <td className="py-3.5 px-4 text-left font-sans text-[#0B1F3A] whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 group-hover:text-[#003B82] transition-colors">
                        <span>Total {year}</span>
                        <Users className="w-3.5 h-3.5 text-[#003B82]" />
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#0B1F3A] whitespace-nowrap">
                      {formatNumberFR(monthlyDetail.totals.sessionsCount)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#003B82] whitespace-nowrap">
                      {formatNumberFR(monthlyDetail.totals.realisationsInternes)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-900 whitespace-nowrap">
                      {formatNumberFR(monthlyDetail.totals.absentCount)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right whitespace-nowrap ${
                        monthlyDetail.totals.absenteeismRate >= 25
                          ? 'text-rose-600'
                          : monthlyDetail.totals.absenteeismRate > 0
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      }`}
                    >
                      {formatNumberFR(monthlyDetail.totals.absenteeismRate, 1)} %
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#B47B00] whitespace-nowrap">
                      {formatNumberFR(
                        monthlyDetail.totals.dureeHeures,
                        Number.isInteger(monthlyDetail.totals.dureeHeures) ? 0 : 1,
                      )}{' '}
                      h
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#0B1F3A] whitespace-nowrap">
                      {formatNumberFR(monthlyDetail.totals.partPct, 1)} %
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Module Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Réalisations par module vs objectif annuel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Empilement Interne + AXU comparé à la cible annuelle
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="overview-sort" className="text-xs text-slate-500 whitespace-nowrap">
                Trier par :
              </label>
              <select
                id="overview-sort"
                value={sortField}
                onChange={(e) => setSortField(e.target.value as SortField)}
                className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                <option value="default">Ordre du programme</option>
                <option value="taux">Taux d’atteinte (%)</option>
                <option value="total">Volume total réalisé</option>
                <option value="interne">Réalisation interne</option>
                <option value="objectif">Objectif annuel</option>
              </select>
            </div>
          </div>

          <ModuleComparisonChart modules={sortedModules} onSelectModule={onOpenModule} />
        </section>

        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Taux d’atteinte global par module
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              {modulesAbove70} module{modulesAbove70 > 1 ? 's' : ''} au-dessus de 70 % d’atteinte
            </p>
            <AttainmentRateChart modules={modules} onSelectModule={onOpenModule} />
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Chaque module dispose de son tableau de bord dédié
            </span>
            <button
              type="button"
              onClick={onOpenAllModulesGrid}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#003B82] hover:text-[#002B61] transition-colors whitespace-nowrap shrink-0"
            >
              Grille des {modules.length} modules
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* High-density Module Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Tableau détaillé des {modules.length} modules de formation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cliquez sur une ligne pour consulter le module ou utilisez le bouton d’ajout direct
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={tableQuery}
                onChange={(e) => setTableQuery(e.target.value)}
                placeholder="Filtrer code ou intitulé..."
                aria-label="Filtrer les modules dans le tableau"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82] w-56"
              />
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
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3 text-left font-medium">Code</th>
                <th className="py-2.5 px-3 text-left font-medium">Module de formation</th>
                <th className="py-2.5 px-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => setSortField(sortField === 'objectif' ? 'default' : 'objectif')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    Objectif <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => setSortField(sortField === 'interne' ? 'default' : 'interne')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    Interne <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-medium">AXU</th>
                <th className="py-2.5 px-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => setSortField(sortField === 'total' ? 'default' : 'total')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    Total <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => setSortField(sortField === 'taux' ? 'default' : 'taux')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap"
                  >
                    Taux global <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-left font-medium">Statut</th>
                <th className="py-2.5 px-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tableRows.map((m) => {
                const status = getModuleStatus(m.tauxAtteinteGlobalPct);
                return (
                  <tr
                    key={m.code}
                    onClick={() => onOpenModule(m.code)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                      {m.code}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 font-medium">{m.module}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {m.objectif}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#003B82] font-medium">
                      {m.realiseInterne}{' '}
                      <span className="text-slate-400 font-normal">
                        ({formatNumberFR(m.tauxInternePct, 1)}%)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B47B00] font-medium">
                      {m.realiseAxu}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {m.totalRealise}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${status.textClass}`}>
                      {formatNumberFR(m.tauxAtteinteGlobalPct, 1)} %
                    </td>
                    <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${status.textClass}`}>
                      {status.label}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenAddModal(m.code);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#003B82] hover:bg-[#EBF2FC] rounded transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        Participants
                      </button>
                    </td>
                  </tr>
                );
              })}
              {tableRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    Aucun module ne correspond à « {tableQuery} ».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recommandations & Plan d'action HSE (Pilote & Échéance) */}
      <ActionPlanSection
        year={year}
        items={actionPlanItems}
        modules={modules}
        onAddItem={onAddActionItem}
        onUpdateItem={onUpdateActionItem}
        onDeleteItem={onDeleteActionItem}
      />

      {/* Historique des ajouts table */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Historique des ajouts de participants
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Date de formation, intitulé, participants présents, absents et taux d’absentéisme
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadHistoryExcel(filteredHistoryEntries, year)}
              disabled={filteredHistoryEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Télécharger Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => onOpenAddModal()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              Ajouter participants
            </button>
          </div>
        </div>

        <HistoryFilterBar
          entries={entries}
          filteredCount={filteredHistoryEntries.length}
          modules={modules}
          filters={historyFilters}
          onChange={setHistoryFilters}
          compact
        />

        <HistoryTable
          entries={filteredHistoryEntries}
          allEntries={entries}
          year={year}
          onRemoveEntry={onRemoveEntry}
          onUpdateEntryStatus={onUpdateEntryStatus}
          onResetAll={entries.length > 0 ? onResetAllEntries : undefined}
          onOpenAddModal={() => onOpenAddModal()}
          compact
          isFiltered={isHistoryFiltered}
          onResetFilters={() => setHistoryFilters(DEFAULT_HISTORY_FILTERS)}
        />
      </section>

      <MonthlyParticipantsModal
        isOpen={participantsModalMonth !== null}
        year={year}
        entries={entries}
        initialMoisNum={participantsModalMonth ?? 'ALL'}
        onClose={() => setParticipantsModalMonth(null)}
      />
    </div>
  );
};
