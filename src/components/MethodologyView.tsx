import React from 'react';
import { ACRONYMS, ATTENTION_POINTS, GLOBAL_INDICATORS, formatNumberFR } from '../data/hse2026Data';

export const MethodologyView: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Reconciliation & Attention Points */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-[#0B1F3A]">
          Points d’attention et réconciliation des données (LISEZ_MOI)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">
          Traçabilité entre le classeur source REALISATION_2026.xlsx et les valeurs consolidées du tableau de bord
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ATTENTION_POINTS.map((pt, idx) => (
            <div key={pt.titre} className="p-4 bg-[#F4F7FC] border border-[#D6E4F7] rounded-md">
              <div className="text-xs font-mono font-semibold text-[#003B82] mb-1">
                {String(idx + 1).padStart(2, '0')}. Point de contrôle
              </div>
              <h3 className="text-sm font-semibold text-[#0B1F3A]">{pt.titre}</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{pt.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Global Indicators + Acronyms side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-base font-semibold text-[#0B1F3A] mb-4">
            Indicateurs globaux & définitions
          </h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-medium">Indicateur</th>
                <th className="py-2 text-right font-medium">Valeur</th>
                <th className="py-2 pl-4 text-left font-medium">Définition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {GLOBAL_INDICATORS.map((ind) => (
                <tr key={ind.indicateur}>
                  <td className="py-2.5 font-medium text-[#0B1F3A]">{ind.label}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#003B82] whitespace-nowrap">
                    {formatNumberFR(ind.valeur, ind.unite === '%' ? 1 : 0)} {ind.unite}
                  </td>
                  <td className="py-2.5 pl-4 text-slate-600">{ind.definition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h2 className="text-base font-semibold text-[#0B1F3A] mb-4">
            Nomenclature des sigles HSE
          </h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-medium w-20">Code</th>
                <th className="py-2 text-left font-medium">Intitulé complet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ACRONYMS.map((a) => (
                <tr key={a.code}>
                  <td className="py-2 font-mono font-semibold text-[#003B82]">{a.code}</td>
                  <td className="py-2 text-slate-700">{a.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
};
