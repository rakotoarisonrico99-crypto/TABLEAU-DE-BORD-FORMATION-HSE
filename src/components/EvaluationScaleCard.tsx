import React from 'react';
import { CourseEvaluationRule, formatFrenchNumber } from '../utils/evaluationHelper';

interface EvaluationScaleCardProps {
  courseTitle: string;
  rule: CourseEvaluationRule;
  compact?: boolean;
}

export const EvaluationScaleCard: React.FC<EvaluationScaleCardProps> = ({
  courseTitle,
  rule,
  compact = false,
}) => {
  return (
    <div
      className={
        compact
          ? 'p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 break-inside-avoid'
          : 'p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#1e3a5f]">
          Barème automatique — {courseTitle} (Note max : {rule.noteMax} points)
        </span>
        <span className="text-[11px] text-slate-500">
          Seuil de réussite : <strong>{rule.seuilReussiteLabel}</strong> · 50 % ={' '}
          <strong>
            {formatFrenchNumber(rule.retestMin)}/{rule.noteMax}
          </strong>
        </span>
      </div>
      <div
        className={
          compact
            ? 'pdf-eval-grid grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2 text-[11.5px]'
            : 'pdf-eval-grid grid grid-cols-1 md:grid-cols-2 gap-2 text-xs'
        }
      >
        <div
          className={
            compact
              ? 'px-3 py-2 rounded-md bg-emerald-50/90 border border-emerald-200 text-emerald-900 space-y-1'
              : 'px-3 py-2 rounded-lg bg-emerald-50/90 border border-emerald-200 text-emerald-900 space-y-1'
          }
        >
          <div className="font-bold">Acquis (&gt; 75 % → Certificat délivré)</div>
          <ul className="text-[11px] text-emerald-800 space-y-0.5 list-disc pl-4 leading-snug">
            <li>
              <strong>Évaluation initiale &gt; 75 %</strong> : résultat <strong>Acquis</strong> et
              recopie automatique de la note initiale dans l'Évaluation finale.
            </li>
            <li>
              <strong>Évaluation initiale entre 50 % et 75 %</strong> et{' '}
              <strong>Évaluation finale &gt; 75 %</strong> : résultat <strong>Acquis</strong>.
            </li>
          </ul>
        </div>
        <div
          className={
            compact
              ? 'px-3 py-2 rounded-md bg-rose-50/90 border border-rose-200 text-rose-900 space-y-1'
              : 'px-3 py-2 rounded-lg bg-rose-50/90 border border-rose-200 text-rose-900 space-y-1'
          }
        >
          <div className="font-bold">Refaire la formation</div>
          <ul className="text-[11px] text-rose-800 space-y-0.5 list-disc pl-4 leading-snug">
            <li>
              <strong>Évaluation initiale &lt; 50 %</strong> (&lt;{' '}
              {formatFrenchNumber(rule.retestMin)} pts) : résultat{' '}
              <strong>Refaire la formation</strong>.
            </li>
            <li>
              <strong>Évaluation initiale et Évaluation finale entre 50 % et 75 %</strong> (ou
              finale &lt; 50 %) : résultat <strong>Refaire la formation</strong>.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
