import React from 'react';
import { SatisfactionParticipant } from '../types/report';
import { CRITERIA_DEFINITIONS } from '../utils/excelParser';

interface SatisfactionChartProps {
  rows: SatisfactionParticipant[];
  tauxGlobal: number;
  compact?: boolean;
}

export const SatisfactionChart: React.FC<SatisfactionChartProps> = ({
  rows,
  tauxGlobal,
  compact = false,
}) => {
  if (!rows || rows.length === 0) return null;

  const count = rows.length;
  const criteriaKeys: Array<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'> = [
    'a',
    'b',
    'c',
    'd',
    'e',
    'f',
    'g',
  ];

  const averages = criteriaKeys.map((k, idx) => {
    const sum = rows.reduce((acc, r) => acc + (r[k] || 0), 0);
    const avg = Math.round((sum / count) * 100) / 100;
    const percentage = Math.round((avg / 4) * 100);
    return {
      key: k.toUpperCase(),
      title: CRITERIA_DEFINITIONS[idx]?.label || `Critère ${k.toUpperCase()}`,
      avg,
      percentage,
    };
  });

  return (
    <div
      className={
        compact
          ? 'bg-slate-50/70 border border-slate-300 rounded-xs p-3.5 space-y-2.5'
          : 'bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-4'
      }
    >
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div>
          <h4
            className={
              compact
                ? 'text-[11px] font-bold text-[#1e3a5f] uppercase tracking-wide'
                : 'text-xs font-bold text-slate-900 uppercase tracking-wide'
            }
          >
            Profil d'évaluation par critère (Notes / 4)
          </h4>
          <p className="text-[10.5px] text-slate-500">
            Moyenne calculée sur l'ensemble des {count} participant{count > 1 ? 's' : ''}
          </p>
        </div>
        <div className="text-right">
          <span className="text-[10.5px] text-slate-500 block">Taux global calculé</span>
          <span
            className={
              compact
                ? 'text-sm font-bold font-mono text-[#1e3a5f]'
                : 'text-base font-bold font-mono text-[#1e3a5f]'
            }
          >
            {tauxGlobal} %
          </span>
        </div>
      </div>

      <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
        {averages.map((item) => (
          <div key={item.key} className="space-y-0.5">
            <div
              className={
                compact
                  ? 'flex items-center justify-between text-[11px]'
                  : 'flex items-center justify-between text-xs'
              }
            >
              <span className="font-semibold text-slate-800">
                <span className="font-mono text-[#1e3a5f] font-bold mr-1.5">{item.key}.</span>
                {item.title}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono font-bold text-slate-900">
                  {item.avg.toFixed(2)} / 4
                </span>
                <span className="text-[10.5px] font-mono text-slate-500">
                  ({item.percentage}%)
                </span>
              </div>
            </div>
            <div
              className={
                compact
                  ? 'w-full h-1.5 bg-slate-200 rounded-full overflow-hidden flex'
                  : 'w-full h-2 bg-slate-200/80 rounded-full overflow-hidden flex'
              }
            >
              <div
                className="h-full bg-[#1e3a5f] rounded-full transition-all duration-300"
                style={{ width: `${item.percentage}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
