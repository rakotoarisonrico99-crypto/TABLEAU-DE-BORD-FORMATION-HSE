import React, { useMemo, useState } from 'react';
import {
  ComputedGlobals,
  ModuleCode,
  ModuleRecord,
  ParticipantEntry,
  QUARTER_LEGEND,
  QuarterKey,
  QuarterRecord,
  formatNumberFR,
} from '../data/hse2026Data';
import { QuarterlyCumulativeComboChart } from './Charts';

interface QuarterlyViewProps {
  year: number;
  modules: ModuleRecord[];
  quarters: QuarterRecord[];
  entries?: ParticipantEntry[];
  globals: ComputedGlobals;
  onSelectModule: (code: ModuleCode) => void;
}

export const QuarterlyView: React.FC<QuarterlyViewProps> = ({
  year,
  modules,
  quarters,
  entries,
  globals,
  onSelectModule,
}) => {
  const [quarterFilter, setQuarterFilter] = useState<'ALL' | QuarterKey>('ALL');

  const matrixRows = useMemo(() => {
    return modules.map((mod) => {
      const getVal = (q: QuarterKey) =>
        quarters.find((r) => r.code === mod.code && r.trimestre === q) ?? null;

      return {
        module: mod,
        Q1: getVal('Q1'),
        Q2: getVal('Q2'),
        Q3: getVal('Q3'),
        Q4: getVal('Q4'),
        NP: getVal('Non précisé'),
      };
    });
  }, [modules, quarters]);

  const quarterSummaries = useMemo(() => {
    const sumQ = (qKey: QuarterKey) =>
      quarters
        .filter((r) => r.trimestre === qKey && r.code !== 'H0B0')
        .reduce((acc, r) => acc + r.realiseInterne, 0);

    const activeCount = (qKey: QuarterKey) =>
      quarters.filter((r) => r.trimestre === qKey && r.code !== 'H0B0' && r.realiseInterne > 0).length;

    const totalInt = globals.realiseInterneTotal || 1;

    return [
      {
        label: 'Q1 (Jan–Mar)',
        count: sumQ('Q1'),
        pct: `${formatNumberFR((sumQ('Q1') / totalInt) * 100, 1)} % du réalisé interne`,
        note: `${activeCount('Q1')} modules actifs`,
      },
      {
        label: 'Q2 (Avr–Juin)',
        count: sumQ('Q2'),
        pct: `${formatNumberFR((sumQ('Q2') / totalInt) * 100, 1)} % du réalisé interne`,
        note: `${activeCount('Q2')} modules actifs`,
      },
      {
        label: 'Q3 (Juil–Sept)',
        count: sumQ('Q3'),
        pct: `${formatNumberFR((sumQ('Q3') / totalInt) * 100, 1)} % du réalisé interne`,
        note: `${activeCount('Q3')} modules actifs`,
      },
      {
        label: 'Q4 (Oct–Déc)',
        count: sumQ('Q4'),
        pct: `${formatNumberFR((sumQ('Q4') / totalInt) * 100, 1)} % (+ 1 H0B0 hors total)`,
        note: `${activeCount('Q4')} modules actifs`,
      },
      {
        label: 'Non précisé',
        count: sumQ('Non précisé'),
        pct: `${formatNumberFR((sumQ('Non précisé') / totalInt) * 100, 1)} % du réalisé interne`,
        note: 'Exercice de sauvetage en hauteur (EXSH)',
      },
    ];
  }, [quarters, globals.realiseInterneTotal]);

  const filteredRecords = useMemo(() => {
    if (quarterFilter === 'ALL') return quarters;
    return quarters.filter((q) => q.trimestre === quarterFilter);
  }, [quarters, quarterFilter]);

  const cellHeatClass = (val: number | undefined): string => {
    if (!val || val === 0) return 'bg-slate-50 text-slate-400';
    if (val >= 50) return 'bg-[#003B82] text-white font-semibold';
    if (val >= 25) return 'bg-[#D6E4F7] text-[#003B82] font-semibold';
    if (val >= 10) return 'bg-[#EBF2FC] text-[#003B82] font-medium';
    return 'bg-[#FFF8DB] text-[#8A5D00] font-medium';
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <QuarterlyCumulativeComboChart
            quarters={quarters}
            entries={entries}
            year={year}
            onSelectModule={onSelectModule}
            title="Rythme trimestriel interne (Q1 – Q4)"
            subtitle={`Total réconcilié : ${formatNumberFR(globals.realiseInterneTotal)} réalisations internes et durée trimestrielle (h)`}
            downloadFilename="rythme_trimestriel_global.png"
          />
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Synthèse trimestrielle
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Répartition de la charge interne au fil de l’année {year}
            </p>

            <div className="mt-4 divide-y divide-slate-100">
              {quarterSummaries.map((row) => (
                <div key={row.label} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{row.label}</div>
                    <div className="text-[11px] text-slate-500">{row.note}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {formatNumberFR(row.count)} pers.
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">{row.pct}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
            Note hors total : <strong className="text-slate-900">1 réalisation H0B0</strong> (Habilitation électrique) enregistrée en Q4, exclue des totaux et objectifs.
          </div>
        </section>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Matrice Module × Trimestre (réalisations internes)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cliquez sur un module pour ouvrir sa fiche analytique détaillée
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono">
            Total interne réconcilié : {formatNumberFR(globals.realiseInterneTotal)} pers.
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F4F7FC] text-slate-600">
                <th className="py-2.5 px-3 text-left font-medium">Module</th>
                <th className="py-2.5 px-3 text-right font-medium">Obj. annuel</th>
                <th className="py-2.5 px-3 text-center font-medium">Q1</th>
                <th className="py-2.5 px-3 text-center font-medium">Q2</th>
                <th className="py-2.5 px-3 text-center font-medium">Q3</th>
                <th className="py-2.5 px-3 text-center font-medium">Q4</th>
                <th className="py-2.5 px-3 text-center font-medium">N.P.</th>
                <th className="py-2.5 px-3 text-right font-medium">Total interne</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrixRows.map(({ module, Q1, Q2, Q3, Q4, NP }) => (
                <tr
                  key={module.code}
                  onClick={() => onSelectModule(module.code)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-3">
                    <span className="font-mono font-semibold text-slate-900 mr-2">
                      {module.code}
                    </span>
                    <span className="text-slate-700">{module.module}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                    {module.objectif}
                  </td>
                  {[Q1, Q2, Q3, Q4, NP].map((cell, i) => (
                    <td key={i} className="py-1.5 px-2 text-center">
                      {cell ? (
                        <div
                          className={`px-2 py-1 rounded font-mono tabular-nums ${cellHeatClass(
                            cell.realiseInterne,
                          )}`}
                        >
                          {cell.realiseInterne}
                        </div>
                      ) : (
                        <span className="text-slate-300 font-mono">—</span>
                      )}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {module.realiseInterne}{' '}
                    <span className="text-slate-400 font-normal">
                      ({formatNumberFR(module.tauxInternePct, 1)} %)
                    </span>
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-medium border-t border-slate-200">
                <td className="py-2.5 px-3 text-slate-700">
                  <span className="font-mono font-semibold mr-2">H0B0</span>
                  Habilitation électrique H0B0 (hors total)
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-400">—</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-300">—</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-300">—</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-300">—</td>
                <td className="py-1.5 px-2 text-center">
                  <div className="px-2 py-1 rounded bg-amber-50 text-amber-800 font-mono tabular-nums">
                    1
                  </div>
                </td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-300">—</td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-500">Hors périmètre</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <h2 className="text-base font-semibold text-[#0B1F3A]">
            Journal trimestriel détaillé
          </h2>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-md">
            {(['ALL', 'Q1', 'Q2', 'Q3', 'Q4', 'Non précisé'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuarterFilter(q)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  quarterFilter === q
                    ? 'bg-[#003B82] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {q === 'ALL' ? 'Tous' : q}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4 px-3 py-2 bg-[#F4F7FC] border border-slate-200 rounded-md flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="font-semibold text-[#0B1F3A]">Légende :</span>
          {QUARTER_LEGEND.map((item) => (
            <span key={item.code} className="inline-flex items-center gap-1">
              <strong className="font-mono font-semibold text-[#003B82]">{item.code}</strong>
              <span>: {item.label}</span>
            </span>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3 text-left font-medium">Trimestre</th>
                <th className="py-2 px-3 text-left font-medium">Code</th>
                <th className="py-2 px-3 text-left font-medium">Module</th>
                <th className="py-2 px-3 text-right font-medium">Objectif annuel</th>
                <th className="py-2 px-3 text-right font-medium">Réalisé interne</th>
                <th className="py-2 px-3 text-right font-medium">Part objectif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.map((row) => (
                <tr
                  key={`${row.trimestre}-${row.code}`}
                  className="hover:bg-slate-50 transition-colors"
                >
                  <td className="py-2 px-3 font-mono text-slate-700">{row.trimestre}</td>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-900">{row.code}</td>
                  <td className="py-2 px-3 text-slate-700">{row.module}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatNumberFR(row.objectifAnnuel)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {row.realiseInterne}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                    {row.partObjectifAnnuelPct !== null
                      ? `${formatNumberFR(row.partObjectifAnnuelPct, 1)} %`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
