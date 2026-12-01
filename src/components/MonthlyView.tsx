import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  ComputedGlobals,
  ModuleCode,
  ModuleRecord,
  MonthlyRecord,
  ParticipantEntry,
  formatNumberFR,
  getMonthlyForModule,
} from '../data/hse2026Data';
import { MonthlyComboChart, MonthlyRhythmChart } from './Charts';

interface MonthlyViewProps {
  year: number;
  monthly: MonthlyRecord[];
  modules: ModuleRecord[];
  entries: ParticipantEntry[];
  globals: ComputedGlobals;
  onOpenAddForMonth: (moisNum: number, moduleCode?: ModuleCode) => void;
}

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  year,
  monthly,
  modules,
  entries,
  globals,
  onOpenAddForMonth,
}) => {
  const [scope, setScope] = useState<'GLOBAL' | ModuleCode>('GLOBAL');
  const [chartStyle, setChartStyle] = useState<'rhythm' | 'combo'>('rhythm');

  const selectedModule = useMemo(
    () => (scope === 'GLOBAL' ? null : modules.find((m) => m.code === scope) ?? null),
    [scope, modules],
  );

  const activeMonthly = useMemo(() => {
    if (!selectedModule) return monthly;
    return getMonthlyForModule(selectedModule.code, entries, monthly);
  }, [selectedModule, entries, monthly]);

  let cumulPeople = 0;
  let cumulHours = 0;

  const enriched = activeMonthly.map((m) => {
    if (m.realisationsInternes !== null) cumulPeople += m.realisationsInternes;
    if (m.dureeHeures !== null) cumulHours = Math.round((cumulHours + m.dureeHeures) * 10) / 10;
    return {
      ...m,
      cumulPeople: m.realisationsInternes !== null ? cumulPeople : null,
      cumulHours: m.dureeHeures !== null ? cumulHours : null,
    };
  });

  const populatedMonthsCount = activeMonthly.filter((m) => m.realisationsInternes !== null).length;
  const totalPeopleScope = activeMonthly.reduce(
    (acc, m) => acc + (m.realisationsInternes ?? 0),
    0,
  );
  const totalHoursScope =
    Math.round(activeMonthly.reduce((acc, m) => acc + (m.dureeHeures ?? 0), 0) * 10) / 10;
  const plannedHoursScope = selectedModule
    ? selectedModule.dureeTotaleH ?? 0
    : globals.dureeTotalePrevueH;

  const peakPeople = activeMonthly.reduce<MonthlyRecord | null>(
    (best, cur) =>
      cur.realisationsInternes !== null &&
      (best === null || cur.realisationsInternes > (best.realisationsInternes ?? -1))
        ? cur
        : best,
    null,
  );

  const peakHours = activeMonthly.reduce<MonthlyRecord | null>(
    (best, cur) =>
      cur.dureeHeures !== null && (best === null || cur.dureeHeures > (best.dureeHeures ?? -1))
        ? cur
        : best,
    null,
  );

  const unallocatedPeople = selectedModule
    ? Math.max(0, selectedModule.realiseInterne - totalPeopleScope)
    : 0;

  return (
    <div className="space-y-6">
      {/* Scope & Chart Mode Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="monthly-scope-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Périmètre d’analyse :
          </label>
          <select
            id="monthly-scope-select"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'GLOBAL' | ModuleCode)}
            className="text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 focus-visible:outline-2 focus-visible:outline-[#003B82]"
          >
            <option value="GLOBAL">
              Vue globale — Tous les modules ({formatNumberFR(globals.totalPersonnesMensuelles)} pers.)
            </option>
            {modules.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code} — {m.module} ({formatNumberFR(m.realiseInterne)} pers.)
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setChartStyle('rhythm')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              chartStyle === 'rhythm'
                ? 'bg-[#003B82] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rythme empilé
          </button>
          <button
            type="button"
            onClick={() => setChartStyle('combo')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              chartStyle === 'combo'
                ? 'bg-[#003B82] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Courbe combinée
          </button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs text-slate-500">
            {selectedModule ? `Cumul interne (${selectedModule.code})` : 'Cumul interne mensuel'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumberFR(totalPeopleScope)}{' '}
            <span className="text-xs font-normal text-slate-500">pers.</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {populatedMonthsCount} mois renseignés sur 12
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Heures réalisées cumulées</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B47B00] mt-1">
            {formatNumberFR(totalHoursScope, Number.isInteger(totalHoursScope) ? 0 : 1)}{' '}
            <span className="text-xs font-normal text-slate-500">h</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {plannedHoursScope > 0
              ? `Pour ${formatNumberFR(plannedHoursScope)} h prévues au plan`
              : 'Volume horaire mensuel consolidé'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Pic mensuel (personnes)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#003B82] mt-1">
            {peakPeople?.realisationsInternes ?? 0}{' '}
            <span className="text-xs font-normal text-slate-500">
              {(peakPeople?.realisationsInternes ?? 0) > 0 ? `en ${peakPeople?.mois}` : ''}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Meilleur volume mensuel interne</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500">Pic mensuel (heures)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {peakHours?.dureeHeures != null
              ? formatNumberFR(peakHours.dureeHeures, Number.isInteger(peakHours.dureeHeures) ? 0 : 1)
              : 0}{' '}
            h{' '}
            <span className="text-xs font-normal text-slate-500">
              {(peakHours?.dureeHeures ?? 0) > 0 ? `en ${peakHours?.mois}` : ''}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Plus forte charge horaire mensuelle</div>
        </div>
      </div>

      {/* Main Monthly Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        {chartStyle === 'rhythm' ? (
          <MonthlyRhythmChart
            data={activeMonthly}
            title={
              selectedModule
                ? `Rythme mensuel interne (Jan – Déc) — ${selectedModule.code}`
                : 'Rythme mensuel interne (Jan – Déc)'
            }
            subtitle={`Réalisations internes et durée mensuelle (${formatNumberFR(totalPeopleScope)} pers. · ${formatNumberFR(totalHoursScope, Number.isInteger(totalHoursScope) ? 0 : 1)} h)`}
            downloadFilename={
              selectedModule
                ? `rythme_mensuel_${selectedModule.code}_${year}.png`
                : `rythme_mensuel_global_${year}.png`
            }
            extraNote={
              unallocatedPeople > 0
                ? `+ ${formatNumberFR(unallocatedPeople)} pers. sans mois précisé`
                : undefined
            }
          />
        ) : (
          <MonthlyComboChart
            data={activeMonthly}
            height={300}
            title={
              selectedModule
                ? `Cadence mensuelle ${year} — ${selectedModule.code} : personnes vs heures`
                : `Cadence mensuelle ${year} : personnes formées vs volume horaire`
            }
            subtitle={
              selectedModule
                ? `${selectedModule.module} — ${formatNumberFR(totalPeopleScope)} pers. et ${formatNumberFR(totalHoursScope, Number.isInteger(totalHoursScope) ? 0 : 1)} h`
                : 'En début d’année (Fév–Mar), des sessions courtes (2 h à 4 h) forment beaucoup de personnes ; en Q3 (Juil–Août), des formations techniques longues (16 h) génèrent un pic horaire.'
            }
            downloadFilename={
              selectedModule
                ? `cadence_mensuelle_${selectedModule.code}_${year}.png`
                : `cadence_mensuelle_${year}.png`
            }
          />
        )}
      </section>

      {/* Monthly Table */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Détail mensuel et cumul annuel {year}
          {selectedModule ? ` — ${selectedModule.code} (${selectedModule.module})` : ''}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-3 text-left font-medium">Mois</th>
                <th className="py-2.5 px-3 text-right font-medium">Réalisations internes</th>
                <th className="py-2.5 px-3 text-right font-medium">Cumul personnes</th>
                <th className="py-2.5 px-3 text-right font-medium">Durée (h)</th>
                <th className="py-2.5 px-3 text-right font-medium">Cumul heures</th>
                <th className="py-2.5 px-3 text-right font-medium">Ratio h / pers.</th>
                <th className="py-2.5 px-3 text-left font-medium">Remarque</th>
                <th className="py-2.5 px-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enriched.map((row) => {
                const ratio =
                  row.realisationsInternes && row.realisationsInternes > 0 && row.dureeHeures !== null
                    ? row.dureeHeures / row.realisationsInternes
                    : null;

                return (
                  <tr key={row.moisNum} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      <span className="font-mono text-slate-400 mr-2">
                        {String(row.moisNum).padStart(2, '0')}
                      </span>
                      {row.mois}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.realisationsInternes !== null ? row.realisationsInternes : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.cumulPeople !== null ? row.cumulPeople : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {row.dureeHeures !== null
                        ? `${formatNumberFR(row.dureeHeures, Number.isInteger(row.dureeHeures) ? 0 : 1)} h`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.cumulHours !== null
                        ? `${formatNumberFR(row.cumulHours, Number.isInteger(row.cumulHours) ? 0 : 1)} h`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {ratio !== null ? `${formatNumberFR(ratio, 2)} h/pers.` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {row.remarque ? row.remarque : row.realisationsInternes === 0 ? 'Aucune session' : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenAddForMonth(row.moisNum, selectedModule?.code)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#003B82] hover:bg-[#EBF2FC] rounded transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        Ajouter
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
