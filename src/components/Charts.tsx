import React, { useRef, useState } from 'react';
import { Download, Users, X } from 'lucide-react';
import {
  ModuleCode,
  ModuleRecord,
  MonthlyRecord,
  ParticipantEntry,
  QUARTER_LEGEND,
  QuarterKey,
  QuarterRecord,
  REPORT_STATUS_META,
  formatDateFR,
  formatDateRangeFR,
  formatNumberFR,
  getEntryReportStatus,
  getQuarterForMonth,
} from '../data/hse2026Data';
import { HistoryEntryParticipantsModal } from './HistoryEntryParticipantsModal';

interface ModuleComparisonChartProps {
  modules: ModuleRecord[];
  selectedCode?: ModuleCode | null;
  onSelectModule?: (code: ModuleCode) => void;
}

export const ModuleComparisonChart: React.FC<ModuleComparisonChartProps> = ({
  modules,
  selectedCode,
  onSelectModule,
}) => {
  const [hoveredCode, setHoveredCode] = useState<ModuleCode | null>(null);
  const rawMax = Math.max(...modules.map((m) => Math.max(m.objectif, m.totalRealise)), 320);
  const maxVal = Math.ceil(rawMax / 80) * 80;
  const chartTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxVal * r));

  const hovered = modules.find((m) => m.code === hoveredCode) || null;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#003B82] inline-block" />
            Réalisation interne
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#F5B800] inline-block" />
            Réalisation AXU
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-0.5 h-3.5 bg-[#0B1F3A] inline-block" />
            Objectif annuel
          </span>
        </div>
        <span className="font-mono text-slate-500">Unité : personnes formées</span>
      </div>

      {/* Interactive Tooltip Banner (fixed geometry, no layout jump) */}
      <div className="mb-3 px-3 py-2 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs min-h-[36px]">
        {hovered ? (
          <>
            <span className="font-medium text-slate-900">
              <span className="font-mono text-slate-500 mr-2">{hovered.code}</span>
              {hovered.module}
            </span>
            <span className="font-mono tabular-nums text-slate-700">
              Interne {hovered.realiseInterne} + AXU {hovered.realiseAxu} ={' '}
              <strong className="text-slate-900">{hovered.totalRealise}</strong> / {hovered.objectif}{' '}
              ({formatNumberFR(hovered.tauxAtteinteGlobalPct, 1)} %)
            </span>
          </>
        ) : (
          <span className="text-slate-500">
            Survolez une barre pour voir le détail · Cliquez sur un module pour ouvrir son tableau de bord dédié
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {modules.map((m) => {
          const internePctWidth = (m.realiseInterne / maxVal) * 100;
          const axuPctWidth = (m.realiseAxu / maxVal) * 100;
          const targetPos = (m.objectif / maxVal) * 100;
          const isSelected = selectedCode === m.code;
          const isHovered = hoveredCode === m.code;

          return (
            <button
              key={m.code}
              type="button"
              onClick={() => onSelectModule?.(m.code)}
              onMouseEnter={() => setHoveredCode(m.code)}
              onMouseLeave={() => setHoveredCode(null)}
              className={`w-full text-left group grid grid-cols-[150px_1fr_92px] sm:grid-cols-[200px_1fr_110px] items-center gap-3 px-2 py-1.5 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#003B82] ${
                isSelected
                  ? 'bg-[#EBF2FC]'
                  : isHovered
                    ? 'bg-slate-50'
                    : 'bg-transparent'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900 shrink-0">
                    {m.code}
                  </span>
                  <span className="text-xs text-slate-600 truncate group-hover:text-slate-900">
                    {m.module}
                  </span>
                </div>
              </div>

              <div className="relative h-6 bg-slate-100 rounded-xs overflow-visible flex items-center">
                {/* Grid guide lines */}
                {chartTicks.map((tick) => (
                  <span
                    key={tick}
                    style={{ left: `${(tick / maxVal) * 100}%` }}
                    className="absolute top-0 bottom-0 w-px bg-slate-200/80 pointer-events-none"
                  />
                ))}

                {/* Stacked bars */}
                <div className="relative z-10 flex h-4 w-full items-center">
                  <div
                    style={{ width: `${internePctWidth}%` }}
                    className="h-full bg-[#003B82] transition-opacity duration-150 first:rounded-l-xs"
                  />
                  <div
                    style={{ width: `${axuPctWidth}%` }}
                    className="h-full bg-[#F5B800] transition-opacity duration-150 rounded-r-xs"
                  />
                </div>

                {/* Target vertical marker */}
                <div
                  style={{ left: `${targetPos}%` }}
                  title={`Objectif : ${m.objectif}`}
                  className="absolute top-0 bottom-0 z-20 w-0.5 bg-[#0B1F3A]"
                />
              </div>

              <div className="text-right font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                <span className="font-semibold">{m.totalRealise}</span>
                <span className="text-slate-400"> / {m.objectif}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* X-axis scale */}
      <div className="grid grid-cols-[150px_1fr_92px] sm:grid-cols-[200px_1fr_110px] gap-3 px-2 mt-2">
        <div />
        <div className="relative h-4 text-[11px] font-mono tabular-nums text-slate-400">
          {chartTicks.map((tick) => (
            <span
              key={tick}
              style={{ left: `${(tick / maxVal) * 100}%` }}
              className="absolute -translate-x-1/2"
            >
              {tick}
            </span>
          ))}
        </div>
        <div />
      </div>
    </div>
  );
};

interface AttainmentRateChartProps {
  modules: ModuleRecord[];
  onSelectModule?: (code: ModuleCode) => void;
}

export const AttainmentRateChart: React.FC<AttainmentRateChartProps> = ({
  modules,
  onSelectModule,
}) => {
  const sorted = [...modules].sort((a, b) => b.tauxAtteinteGlobalPct - a.tauxAtteinteGlobalPct);
  const maxRate = Math.max(...modules.map((m) => m.tauxAtteinteGlobalPct), 150);
  const maxPct = Math.ceil(maxRate / 50) * 50;
  const rateTicks = [0, 50, 100, 150];
  if (maxPct > 150) {
    for (let t = 200; t <= maxPct; t += 50) {
      rateTicks.push(t);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-4 text-xs text-slate-600">
        <span>Classement par taux d’atteinte global</span>
        <span className="font-mono text-slate-500">Seuil 100 % indiqué</span>
      </div>
      <div className="space-y-2.5">
        {sorted.map((m) => {
          const widthPct = Math.min((m.tauxAtteinteGlobalPct / maxPct) * 100, 100);
          const targetLine = (100 / maxPct) * 100;
          const barColor =
            m.tauxAtteinteGlobalPct >= 100
              ? 'bg-emerald-600'
              : m.tauxAtteinteGlobalPct >= 50
                ? 'bg-[#003B82]'
                : m.tauxAtteinteGlobalPct >= 25
                  ? 'bg-[#F5B800]'
                  : 'bg-rose-600';

          return (
            <button
              key={m.code}
              type="button"
              onClick={() => onSelectModule?.(m.code)}
              className="w-full text-left grid grid-cols-[54px_1fr_64px] items-center gap-3 py-1 px-1.5 rounded hover:bg-slate-50 transition-colors focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <span className="font-mono text-xs font-semibold text-slate-800">{m.code}</span>
              <div className="relative h-5 bg-slate-100 rounded-xs flex items-center">
                <div
                  style={{ left: `${targetLine}%` }}
                  className="absolute top-0 bottom-0 w-px border-l border-dashed border-slate-500 z-20"
                />
                <div
                  style={{ width: `${widthPct}%` }}
                  className={`h-3 rounded-xs ${barColor} z-10`}
                />
              </div>
              <span className="text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                {formatNumberFR(m.tauxAtteinteGlobalPct, 1)} %
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-[54px_1fr_64px] gap-3 px-1.5 mt-2">
        <div />
        <div className="relative h-4 text-[11px] font-mono tabular-nums text-slate-400">
          {rateTicks.map((v) => (
            <span
              key={v}
              style={{ left: `${(v / maxPct) * 100}%` }}
              className="absolute -translate-x-1/2"
            >
              {v}%
            </span>
          ))}
        </div>
        <div />
      </div>
    </div>
  );
};

interface MonthlyComboChartProps {
  data: MonthlyRecord[];
  height?: number;
  title?: string;
  subtitle?: string;
  downloadFilename?: string;
}

export const MonthlyComboChart: React.FC<MonthlyComboChartProps> = ({
  data,
  height = 270,
  title,
  subtitle,
  downloadFilename = 'cadence_mensuelle_hse.png',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 760;
  const padLeft = 44;
  const padRight = 52;
  const padTop = 32;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxDataPeople = Math.max(
    ...data.map((d) => d.realisationsInternes ?? 0),
    115,
  );
  const maxPeople = Math.ceil(maxDataPeople / 30) * 30;
  const maxDataHours = Math.max(...data.map((d) => d.dureeHeures ?? 0), 200);
  const maxHours = Math.ceil(maxDataHours / 50) * 50;
  const peopleTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxPeople * r));
  const hourTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxHours * r));

  const slotW = innerW / data.length;
  const barW = Math.min(28, slotW * 0.52);

  const points: { x: number; y: number; record: MonthlyRecord }[] = [];
  data.forEach((d, idx) => {
    if (d.dureeHeures !== null) {
      const x = padLeft + idx * slotW + slotW / 2;
      const y = padTop + innerH - (d.dureeHeures / maxHours) * innerH;
      points.push({ x, y, record: d });
    }
  });

  const collidesWithCurve = (cx: number, halfW: number, baselineY: number): boolean => {
    const topY = baselineY - 8.5;
    const bottomY = baselineY + 1;
    const boxLeft = cx - halfW;
    const boxRight = cx + halfW;

    for (const pt of points) {
      const dx = Math.max(boxLeft - pt.x, 0, pt.x - boxRight);
      const dy = Math.max(topY - pt.y, 0, pt.y - bottomY);
      if (dx * dx + dy * dy < 9.5 * 9.5) {
        return true;
      }
    }

    const segLeft = boxLeft - 5;
    const segRight = boxRight + 5;
    for (let i = 0; i < points.length - 1; i += 1) {
      const p1 = points[i];
      const p2 = points[i + 1];
      if (p2.x < segLeft || p1.x > segRight) continue;
      const span = p2.x - p1.x;
      if (span <= 0) continue;
      const tStart = Math.max(0, Math.min(1, (segLeft - p1.x) / span));
      const tEnd = Math.max(0, Math.min(1, (segRight - p1.x) / span));
      const yStart = p1.y + (p2.y - p1.y) * tStart;
      const yEnd = p1.y + (p2.y - p1.y) * tEnd;
      const segMinY = Math.min(yStart, yEnd) - 5.5;
      const segMaxY = Math.max(yStart, yEnd) + 5.5;
      if (segMaxY >= topY && segMinY <= bottomY) {
        return true;
      }
    }

    return false;
  };

  const resolveBarLabelPosition = (
    cx: number,
    barTopY: number,
    barH: number,
    value: number,
  ): { baselineY: number; insideBar: boolean } => {
    const textStr = String(value);
    const halfW = Math.max(textStr.length * 3.2 + 3, 7);
    const barBottomY = padTop + innerH;

    // 1. Default position just above the bar top
    const defaultY = barTopY - 6;
    if (defaultY >= 12 && !collidesWithCurve(cx, halfW, defaultY)) {
      return { baselineY: defaultY, insideBar: false };
    }

    // 2. If the curve passes right above the bar, place the label inside the dark-blue bar
    if (barH >= 19) {
      const preferredInsideY =
        barH < 24 ? barTopY + barH / 2 + 3.5 : barTopY + 14;
      for (
        let candY = preferredInsideY;
        candY <= barBottomY - 3;
        candY += 5
      ) {
        if (candY - 8.5 >= barTopY + 3 && !collidesWithCurve(cx, halfW, candY)) {
          return { baselineY: candY, insideBar: true };
        }
      }
    }

    // 3. Otherwise lift above the curve obstruction with clean breathing room
    for (let candY = barTopY - 10; candY >= 10; candY -= 4) {
      if (!collidesWithCurve(cx, halfW, candY)) {
        return { baselineY: candY, insideBar: false };
      }
    }

    return { baselineY: Math.max(10, defaultY), insideBar: false };
  };

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;
  const peakPeople = data.reduce<MonthlyRecord | null>(
    (best, cur) =>
      cur.realisationsInternes !== null &&
      (best === null || cur.realisationsInternes > (best.realisationsInternes ?? -1))
        ? cur
        : best,
    null,
  );
  const peakHours = data.reduce<MonthlyRecord | null>(
    (best, cur) =>
      cur.dureeHeures !== null && (best === null || cur.dureeHeures > (best.dureeHeures ?? -1))
        ? cur
        : best,
    null,
  );

  const downloadButton = (
    <button
      type="button"
      onClick={() => downloadSvgAsPng(svgRef.current, downloadFilename)}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
    >
      <Download className="w-3.5 h-3.5" />
      Télécharger
    </button>
  );

  return (
    <div>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F3A]">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {downloadButton}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 mb-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#003B82] inline-block" />
            Réalisations internes (pers.)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-0.5 bg-[#D99B00] inline-block" />
            Durée cumulée du mois (heures)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-slate-200 border border-dashed border-slate-400 inline-block" />
            Mois non renseigné
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {hovered ? (
            <span className="font-mono text-sm sm:text-[15px] font-semibold text-[#003B82] tabular-nums">
              {hovered.mois} :{' '}
              {hovered.realisationsInternes !== null
                ? `${formatNumberFR(hovered.realisationsInternes)} pers. · ${formatNumberFR(
                    hovered.dureeHeures ?? 0,
                    Number.isInteger(hovered.dureeHeures ?? 0) ? 0 : 1,
                  )} h`
                : 'Non renseigné'}
            </span>
          ) : peakPeople && peakPeople.realisationsInternes && peakPeople.realisationsInternes > 0 ? (
            <span className="font-mono text-sm sm:text-[15px] font-semibold text-[#003B82] tabular-nums">
              Pic volume : {peakPeople.mois} ({formatNumberFR(peakPeople.realisationsInternes)}) · Pic heures :{' '}
              {peakHours && peakHours.dureeHeures !== null
                ? `${peakHours.mois} (${formatNumberFR(
                    peakHours.dureeHeures,
                    Number.isInteger(peakHours.dureeHeures) ? 0 : 1,
                  )} h)`
                : '—'}
            </span>
          ) : (
            <span className="font-mono text-sm text-slate-400">Aucune réalisation mensuelle enregistrée</span>
          )}
          {!title && downloadButton}
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label={title ?? 'Graphique mensuel des réalisations internes et des heures de formation'}
      >
        {/* Horizontal gridlines */}
        {peopleTicks.map((val) => {
          const y = padTop + innerH - (val / maxPeople) * innerH;
          return (
            <g key={val}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontFamily="JetBrains Mono, monospace"
                fontSize="10"
                fill="#94A3B8"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* Right axis ticks (Hours) */}
        {hourTicks.map((hr) => {
          const y = padTop + innerH - (hr / maxHours) * innerH;
          return (
            <text
              key={hr}
              x={width - padRight + 8}
              y={y + 4}
              textAnchor="start"
              fontFamily="JetBrains Mono, monospace"
              fontSize="10"
              fill="#B47B00"
            >
              {hr}h
            </text>
          );
        })}

        {/* Bars */}
        {data.map((d, idx) => {
          const cx = padLeft + idx * slotW + slotW / 2;
          const x = cx - barW / 2;
          const isHovered = hoveredIdx === idx;

          if (d.realisationsInternes === null) {
            return (
              <g
                key={d.moisNum}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <rect
                  x={x}
                  y={padTop + innerH - 36}
                  width={barW}
                  height={36}
                  fill="#F1F5F9"
                  stroke="#94A3B8"
                  strokeDasharray="3 3"
                  rx="2"
                />
                <text
                  x={cx}
                  y={padTop + innerH - 14}
                  textAnchor="middle"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9"
                  fill="#94A3B8"
                >
                  N/D
                </text>
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  fontFamily="DM Sans, sans-serif"
                  fontSize="11"
                  fill="#64748B"
                >
                  {d.moisCourt}
                </text>
              </g>
            );
          }

          const barH = (d.realisationsInternes / maxPeople) * innerH;
          const y = padTop + innerH - barH;

          return (
            <g
              key={d.moisNum}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {isHovered && (
                <rect
                  x={padLeft + idx * slotW + 2}
                  y={padTop}
                  width={slotW - 4}
                  height={innerH}
                  fill="#F8FAFC"
                  rx="4"
                />
              )}
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(barH, d.realisationsInternes > 0 ? 2 : 0)}
                fill={isHovered ? '#0A4DA1' : '#003B82'}
                rx="2"
              />
              <text
                x={cx}
                y={height - 12}
                textAnchor="middle"
                fontFamily="DM Sans, sans-serif"
                fontSize="11"
                fontWeight={isHovered ? '600' : '400'}
                fill={isHovered ? '#0F172A' : '#475569'}
              >
                {d.moisCourt}
              </text>
            </g>
          );
        })}

        {/* Hours Line */}
        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#D99B00"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polylineStr}
          />
        )}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={hoveredIdx === p.record.moisNum - 1 ? 5 : 3.5}
            fill="#FFD100"
            stroke="#B47B00"
            strokeWidth="1.8"
          />
        ))}

        {/* Bar Value Labels (collision-free with curve & markers) */}
        {data.map((d, idx) => {
          if (d.realisationsInternes === null || d.realisationsInternes <= 0) {
            return null;
          }
          const cx = padLeft + idx * slotW + slotW / 2;
          const barH = (d.realisationsInternes / maxPeople) * innerH;
          const y = padTop + innerH - barH;
          const { baselineY, insideBar } = resolveBarLabelPosition(
            cx,
            y,
            barH,
            d.realisationsInternes,
          );

          return (
            <text
              key={`val-${d.moisNum}`}
              x={cx}
              y={baselineY}
              textAnchor="middle"
              fontFamily="JetBrains Mono, monospace"
              fontSize="10"
              fontWeight={insideBar ? '700' : '600'}
              fill={insideBar ? '#FFFFFF' : '#003B82'}
              stroke={insideBar ? undefined : '#FFFFFF'}
              strokeWidth={insideBar ? undefined : '3'}
              paintOrder={insideBar ? undefined : 'stroke'}
              pointerEvents="none"
            >
              {d.realisationsInternes}
            </text>
          );
        })}
      </svg>
    </div>
  );
};

interface ModuleQuarterlyBarChartProps {
  quarters: QuarterRecord[];
  objectif: number;
  compact?: boolean;
}

export const ModuleQuarterlyBarChart: React.FC<ModuleQuarterlyBarChartProps> = ({
  quarters,
  objectif,
  compact = false,
}) => {
  const slots: { label: string; value: number; pct: number }[] = [
    { label: 'Q1', value: 0, pct: 0 },
    { label: 'Q2', value: 0, pct: 0 },
    { label: 'Q3', value: 0, pct: 0 },
    { label: 'Q4', value: 0, pct: 0 },
  ];

  const nonPrecise = quarters.find((q) => q.trimestre === 'Non précisé');
  if (nonPrecise) {
    slots.push({
      label: 'N.P.',
      value: nonPrecise.realiseInterne,
      pct: nonPrecise.partObjectifAnnuelPct ?? 0,
    });
  }

  quarters.forEach((q) => {
    const slot = slots.find((s) => s.label === q.trimestre);
    if (slot) {
      slot.value += q.realiseInterne;
      slot.pct = q.partObjectifAnnuelPct ?? 0;
    }
  });

  const maxVal = Math.max(...slots.map((s) => s.value), 10);
  const svgH = compact ? 76 : 165;
  const svgW = compact ? 180 : 380;
  const padTop = compact ? 16 : 24;
  const padBottom = compact ? 20 : 28;
  const padX = compact ? 10 : 24;
  const innerH = svgH - padTop - padBottom;
  const slotW = (svgW - padX * 2) / slots.length;
  const barW = compact ? 20 : 40;

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label="Réalisations internes par trimestre"
    >
      <line
        x1={padX}
        y1={padTop + innerH}
        x2={svgW - padX}
        y2={padTop + innerH}
        stroke="#E2E8F0"
        strokeWidth="1"
      />
      {slots.map((s, idx) => {
        const cx = padX + idx * slotW + slotW / 2;
        const h = (s.value / maxVal) * innerH;
        const y = padTop + innerH - h;
        const isZero = s.value === 0;
        const pctOfTarget = objectif > 0 ? (s.value / objectif) * 100 : 0;

        return (
          <g key={s.label}>
            <rect
              x={cx - barW / 2}
              y={isZero ? padTop + innerH - 2 : y}
              width={barW}
              height={isZero ? 2 : Math.max(h, 3)}
              fill={isZero ? '#E2E8F0' : '#003B82'}
              rx="2"
            />
            <text
              x={cx}
              y={(isZero ? padTop + innerH - 6 : y - 5)}
              textAnchor="middle"
              className={`font-mono ${compact ? 'text-[9px]' : 'text-[11px]'} ${
                isZero ? 'fill-slate-400' : 'fill-slate-800 font-semibold'
              }`}
            >
              {s.value}
              {!compact && s.value > 0 ? ` (${formatNumberFR(pctOfTarget, 1)}%)` : ''}
            </text>
            <text
              x={cx}
              y={svgH - 5}
              textAnchor="middle"
              className={`font-mono ${compact ? 'text-[9px]' : 'text-[11px]'} fill-slate-500`}
            >
              {s.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

interface QuarterlyTotalsChartProps {
  quartersData: QuarterRecord[];
}

export const QuarterlyTotalsChart: React.FC<QuarterlyTotalsChartProps> = ({ quartersData }) => {
  const keys: ('Q1' | 'Q2' | 'Q3' | 'Q4' | 'Non précisé')[] = [
    'Q1',
    'Q2',
    'Q3',
    'Q4',
    'Non précisé',
  ];

  const summaries = keys.map((k) => {
    const items = quartersData.filter((q) => q.trimestre === k && q.code !== 'H0B0');
    const h0b0 = quartersData.find((q) => q.trimestre === k && q.code === 'H0B0');
    const total = items.reduce((acc, q) => acc + q.realiseInterne, 0);
    const activeModules = items.filter((q) => q.realiseInterne > 0).length;
    return {
      key: k,
      total,
      activeModules,
      h0b0Count: h0b0 ? h0b0.realiseInterne : 0,
    };
  });

  const rawMaxTotal = Math.max(...summaries.map((s) => s.total), 200);
  const maxTotal = Math.ceil(rawMaxTotal / 50) * 50;
  const quarterTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxTotal * r));
  const w = 520;
  const h = 210;
  const padL = 40;
  const padR = 20;
  const padT = 24;
  const padB = 36;
  const innerH = h - padT - padB;
  const slotW = (w - padL - padR) / summaries.length;
  const barW = 48;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto select-none">
      {quarterTicks.map((tick) => {
        const y = padT + innerH - (tick / maxTotal) * innerH;
        return (
          <g key={tick}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
              {tick}
            </text>
          </g>
        );
      })}
      {summaries.map((s, idx) => {
        const cx = padL + idx * slotW + slotW / 2;
        const barH = (s.total / maxTotal) * innerH;
        const y = padT + innerH - barH;
        return (
          <g key={s.key}>
            <rect
              x={cx - barW / 2}
              y={y}
              width={barW}
              height={Math.max(barH, 3)}
              fill={s.key === 'Non précisé' ? '#64748B' : '#003B82'}
              rx="3"
            />
            <text
              x={cx}
              y={y - 6}
              textAnchor="middle"
              className="fill-slate-900 text-xs font-mono font-semibold"
            >
              {s.total}
            </text>
            <text x={cx} y={h - 14} textAnchor="middle" className="fill-slate-700 text-xs font-medium">
              {s.key}
            </text>
            <text x={cx} y={h - 2} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
              {s.activeModules} mod.
            </text>
          </g>
        );
      })}
    </svg>
  );
};

function downloadSvgAsPng(svgEl: SVGSVGElement | null, filename: string): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const viewBox = svgEl.getAttribute('viewBox')?.split(' ').map(Number);
  const w = viewBox && viewBox.length === 4 ? viewBox[2] : svgEl.clientWidth || 600;
  const h = viewBox && viewBox.length === 4 ? viewBox[3] : svgEl.clientHeight || 320;
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function roundedTopBarPath(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.min(radius, width / 2, height);
  return [
    `M ${x},${y + height}`,
    `L ${x},${y + r}`,
    `Q ${x},${y} ${x + r},${y}`,
    `L ${x + width - r},${y}`,
    `Q ${x + width},${y} ${x + width},${y + r}`,
    `L ${x + width},${y + height}`,
    'Z',
  ].join(' ');
}

interface QuarterlyCumulativeComboChartProps {
  quarters: QuarterRecord[];
  entries?: ParticipantEntry[];
  year?: number;
  title?: string;
  subtitle?: string;
  downloadFilename?: string;
  onSelectModule?: (code: ModuleCode) => void;
}

const QUARTER_PERIOD_LABELS: Record<QuarterKey, string> = {
  Q1: 'Janvier – Mars (Quaterly 1)',
  Q2: 'Avril – Juin (Quaterly 2)',
  Q3: 'Juillet – Septembre (Quaterly 3)',
  Q4: 'Octobre – Décembre (Quaterly 4)',
  'Non précisé': 'Sans mois précisé',
};

export const QuarterlyCumulativeComboChart: React.FC<QuarterlyCumulativeComboChartProps> = ({
  quarters,
  entries,
  year,
  title = 'Rythme trimestriel interne (Q1 – Q4)',
  subtitle,
  downloadFilename = 'rythme_trimestriel.png',
  onSelectModule,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedQuarter, setSelectedQuarter] = useState<QuarterKey | null>(null);
  const [detailTab, setDetailTab] = useState<'modules' | 'sessions'>('modules');
  const [showZeroModules, setShowZeroModules] = useState(false);
  const [selectedSessionEntry, setSelectedSessionEntry] = useState<ParticipantEntry | null>(null);
  const [participantScope, setParticipantScope] = useState<'session' | 'module'>('session');

  const resolvedYear =
    year ??
    (entries && entries.length > 0
      ? Number.parseInt(entries[0].dateFormation.slice(0, 4), 10) || 2026
      : 2026);

  const baseKeys: ('Q1' | 'Q2' | 'Q3' | 'Q4')[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const npRecords = quarters.filter((q) => q.trimestre === 'Non précisé' && q.code !== 'H0B0');
  const npSum = npRecords.reduce((acc, q) => acc + q.realiseInterne, 0);
  const npHours = npRecords.reduce((acc, q) => acc + (q.dureeHeures ?? 0), 0);

  const keys: ('Q1' | 'Q2' | 'Q3' | 'Q4' | 'Non précisé')[] =
    npSum > 0 || npHours > 0 ? [...baseKeys, 'Non précisé'] : baseKeys;

  const slots = keys.map((k) => {
    const matching = quarters.filter((q) => q.trimestre === k && q.code !== 'H0B0');
    const value = matching.reduce((acc, q) => acc + q.realiseInterne, 0);
    const hours =
      Math.round(matching.reduce((acc, q) => acc + (q.dureeHeures ?? 0), 0) * 10) / 10;
    return {
      key: k,
      label: k === 'Non précisé' ? 'N.P.' : k,
      value,
      hours,
    };
  });

  const totalPeople = slots.reduce((acc, s) => acc + s.value, 0);
  const totalHours = Math.round(slots.reduce((acc, s) => acc + s.hours, 0) * 10) / 10;

  const maxPeople = Math.max(...slots.map((s) => s.value), 1);
  const maxHours = Math.max(...slots.map((s) => s.hours), 1);

  const w = 540;
  const h = 336;
  const padL = 12;
  const padR = 12;
  const innerW = w - padL - padR;
  const slotW = innerW / slots.length;
  const barW = Math.min(58, slotW * 0.46);

  const peopleTitleY = 18;
  const peopleBarAreaH = 90;
  const peopleBaselineY = 142;

  const hoursTitleY = 176;
  const hoursBarAreaH = 90;
  const hoursBaselineY = 300;

  const xAxisLabelY = 324;

  const hovered = hoveredIdx !== null ? slots[hoveredIdx] : null;
  const defaultSubtitle = `Réalisations internes et durée trimestrielle (${formatNumberFR(totalPeople)} pers. · ${formatNumberFR(totalHours, Number.isInteger(totalHours) ? 0 : 1)} h)`;

  const openQuarterDetail = (quarterKey: QuarterKey) => {
    setSelectedQuarter(quarterKey);
    setDetailTab('modules');
    setShowZeroModules(false);
  };

  // Build selected quarter modal breakdown
  const scopeModuleCodes = new Set(quarters.map((q) => q.code));
  const selectedSlot = selectedQuarter ? slots.find((s) => s.key === selectedQuarter) ?? null : null;
  const quarterModuleRowsAll = selectedQuarter
    ? quarters
        .filter((q) => q.trimestre === selectedQuarter)
        .sort((a, b) => {
          if (a.code === 'H0B0') return 1;
          if (b.code === 'H0B0') return -1;
          if (b.realiseInterne !== a.realiseInterne) return b.realiseInterne - a.realiseInterne;
          return (b.dureeHeures ?? 0) - (a.dureeHeures ?? 0);
        })
    : [];
  const realizedQuarterModules = quarterModuleRowsAll.filter(
    (q) => q.realiseInterne > 0 || (q.dureeHeures ?? 0) > 0,
  );
  const displayedQuarterModules =
    showZeroModules || realizedQuarterModules.length === 0
      ? quarterModuleRowsAll
      : realizedQuarterModules;

  const quarterSessions =
    selectedQuarter && entries
      ? entries
          .filter((e) => {
            if (e.type !== 'interne') return false;
            if (!scopeModuleCodes.has(e.moduleCode)) return false;
            return getQuarterForMonth(e.moisNum) === selectedQuarter;
          })
          .sort((a, b) => a.dateFormation.localeCompare(b.dateFormation))
      : [];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {hovered ? (
              <span className="font-mono tabular-nums text-slate-700">
                <strong className="font-sans text-[#0B1F3A]">{hovered.label}</strong>
                {' : '}
                <strong className="text-[#003B82]">{formatNumberFR(hovered.value)} pers.</strong>
                {' · '}
                <strong className="text-[#926300]">
                  {formatNumberFR(hovered.hours, Number.isInteger(hovered.hours) ? 0 : 1)} h
                </strong>
                {' · '}
                <span className="font-sans text-slate-500">Cliquer pour le détail</span>
              </span>
            ) : (
              (subtitle ?? defaultSubtitle)
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadSvgAsPng(svgRef.current, downloadFilename)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Télécharger
        </button>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto select-none overflow-visible"
        role="img"
        aria-label={title}
      >
        {/* Subtle column hover / selected backdrop */}
        {slots.map((s, idx) => {
          const colX = padL + idx * slotW + 6;
          const isHovered = hoveredIdx === idx;
          const isSelected = selectedQuarter === s.key;
          return isHovered || isSelected ? (
            <rect
              key={`bg-${s.key}`}
              x={colX}
              y={26}
              width={slotW - 12}
              height={xAxisLabelY - 18}
              rx={8}
              fill={isSelected ? '#EBF2FC' : '#F8FAFC'}
            />
          ) : null;
        })}

        {/* Section 1: Personnes formées */}
        <text
          x={padL}
          y={peopleTitleY}
          fontFamily="DM Sans, sans-serif"
          fontSize="13.5"
          fontWeight="600"
          fill="#1E293B"
        >
          Personnes formées
        </text>
        <line
          x1={padL}
          y1={peopleBaselineY}
          x2={w - padR}
          y2={peopleBaselineY}
          stroke="#CBD5E1"
          strokeWidth="1.1"
        />

        {/* Section 2: Heures de formation */}
        <text
          x={padL}
          y={hoursTitleY}
          fontFamily="DM Sans, sans-serif"
          fontSize="13.5"
          fontWeight="600"
          fill="#1E293B"
        >
          Heures de formation
        </text>
        <line
          x1={padL}
          y1={hoursBaselineY}
          x2={w - padR}
          y2={hoursBaselineY}
          stroke="#CBD5E1"
          strokeWidth="1.1"
        />

        {/* Quarter Columns (People bar + Hours bar + Quarter label) */}
        {slots.map((s, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const barX = cx - barW / 2;
          const isHovered = hoveredIdx === idx;
          const isSelected = selectedQuarter === s.key;

          const peopleIsZero = s.value === 0;
          const peopleBarH = peopleIsZero
            ? 0
            : Math.max((s.value / maxPeople) * peopleBarAreaH, 5);
          const peopleBarY = peopleBaselineY - peopleBarH;

          const hoursIsZero = s.hours === 0;
          const hoursBarH = hoursIsZero
            ? 0
            : Math.max((s.hours / maxHours) * hoursBarAreaH, 5);
          const hoursBarY = hoursBaselineY - hoursBarH;
          const formattedHours = `${formatNumberFR(
            s.hours,
            Number.isInteger(s.hours) ? 0 : 1,
          )} h`;

          return (
            <g
              key={s.key}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => openQuarterDetail(s.key)}
              role="button"
              tabIndex={0}
              aria-label={`Afficher le détail du trimestre ${s.label}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openQuarterDetail(s.key);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              {/* Invisible hit area covering the full column */}
              <rect
                x={padL + idx * slotW}
                y={0}
                width={slotW}
                height={h}
                fill="transparent"
              />

              {/* People Bar */}
              {!peopleIsZero && (
                <path
                  d={roundedTopBarPath(barX, peopleBarY, barW, peopleBarH, 5)}
                  fill={isHovered || isSelected ? '#0A4DA1' : '#003B82'}
                />
              )}
              <text
                x={cx}
                y={peopleIsZero ? peopleBaselineY - 9 : peopleBarY - 8}
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
                fontSize="12.5"
                fontWeight="700"
                fill={peopleIsZero ? '#64748B' : '#003B82'}
              >
                {formatNumberFR(s.value)}
              </text>

              {/* Hours Bar */}
              {!hoursIsZero && (
                <path
                  d={roundedTopBarPath(barX, hoursBarY, barW, hoursBarH, 5)}
                  fill={isHovered || isSelected ? '#E0A400' : '#F5B700'}
                />
              )}
              <text
                x={cx}
                y={hoursIsZero ? hoursBaselineY - 9 : hoursBarY - 8}
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
                fontSize="12.5"
                fontWeight="700"
                fill={hoursIsZero ? '#64748B' : '#855D00'}
              >
                {formattedHours}
              </text>

              {/* Quarter Label */}
              <text
                x={cx}
                y={xAxisLabelY}
                textAnchor="middle"
                fontFamily="DM Sans, sans-serif"
                fontSize="13"
                fontWeight={isHovered || isSelected ? '700' : '500'}
                fill={isHovered || isSelected ? '#003B82' : '#334155'}
              >
                {s.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {QUARTER_LEGEND.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => openQuarterDetail(item.code)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#EBF2FC] hover:text-[#003B82] transition-colors cursor-pointer"
              title={`Voir le détail de ${item.code}`}
            >
              <strong className="font-mono font-semibold text-[#003B82]">{item.code}</strong>
              <span>: {item.label}</span>
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[#003B82] font-medium">
          Cliquez sur Q1–Q4 pour voir le détail
        </span>
      </div>

      {/* Quarter Detail Modal */}
      {selectedQuarter && selectedSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quarter-detail-modal-title"
          onClick={() => setSelectedQuarter(null)}
        >
          <div
            className="bg-white border border-slate-200 border-t-[3px] border-t-[#003B82] rounded-xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-slate-200 bg-[#F4F7FC]/70 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 id="quarter-detail-modal-title" className="text-base font-bold text-[#0B1F3A]">
                  Détail de la réalisation trimestrielle — {selectedSlot.label}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {QUARTER_PERIOD_LABELS[selectedQuarter]}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-md">
                  {slots.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => openQuarterDetail(s.key)}
                      className={`px-2.5 py-1 text-xs font-mono font-semibold rounded transition-colors ${
                        selectedQuarter === s.key
                          ? 'bg-[#003B82] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedQuarter(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md transition-colors"
                  aria-label="Fermer le détail trimestriel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Quarter KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200">
                  <div className="text-[11px] text-slate-500">Participants formés</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#003B82] mt-0.5">
                    {formatNumberFR(selectedSlot.value)}{' '}
                    <span className="text-xs font-normal text-slate-500">pers.</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#FEF5D6]/60 border border-amber-200">
                  <div className="text-[11px] text-[#8A6200]">Heures de formation</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#8A6200] mt-0.5">
                    {formatNumberFR(
                      selectedSlot.hours,
                      Number.isInteger(selectedSlot.hours) ? 0 : 1,
                    )}{' '}
                    <span className="text-xs font-normal">h</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Modules actifs</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                    {realizedQuarterModules.filter((m) => m.code !== 'H0B0').length}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Part du réalisé interne</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                    {totalPeople > 0
                      ? `${formatNumberFR((selectedSlot.value / totalPeople) * 100, 1)} %`
                      : '0,0 %'}
                  </div>
                </div>
              </div>

              {/* Tabs (Modules vs Sessions) + Filter Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {entries ? (
                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setDetailTab('modules')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        detailTab === 'modules'
                          ? 'bg-[#003B82] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Par module de formation ({realizedQuarterModules.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('sessions')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        detailTab === 'sessions'
                          ? 'bg-[#003B82] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Sessions enregistrées ({quarterSessions.length})
                    </button>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-[#0B1F3A]">
                    Détail par module de formation
                  </div>
                )}

                {detailTab === 'modules' &&
                  quarterModuleRowsAll.length > realizedQuarterModules.length &&
                  realizedQuarterModules.length > 0 && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showZeroModules}
                        onChange={(e) => setShowZeroModules(e.target.checked)}
                        className="rounded border-slate-300 text-[#003B82] focus:ring-[#003B82]"
                      />
                      Afficher aussi les modules à 0
                    </label>
                  )}
              </div>

              {/* Tab 1: Modules Breakdown Table */}
              {detailTab === 'modules' && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-[#F4F7FC] text-slate-600">
                          <th className="py-2.5 px-3.5 text-left font-semibold">Code</th>
                          <th className="py-2.5 px-3.5 text-left font-semibold">
                            Module de formation
                          </th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">Participants</th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">Durée (h)</th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">
                            Objectif annuel
                          </th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">
                            Part de l’objectif
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayedQuarterModules.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-500">
                              Aucune réalisation interne enregistrée pour {selectedSlot.label}.
                            </td>
                          </tr>
                        ) : (
                          displayedQuarterModules.map((row) => {
                            const isClickable = Boolean(onSelectModule && row.code !== 'H0B0');
                            const rowHours = row.dureeHeures ?? 0;
                            const openModuleParticipants = (e?: React.MouseEvent) => {
                              e?.stopPropagation();
                              const matchingSession = quarterSessions.find(
                                (s) => s.moduleCode === row.code,
                              );
                              const fallbackEntry: ParticipantEntry = matchingSession ?? {
                                id: `quarter-mod-${row.trimestre}-${row.code}`,
                                moduleCode: row.code as ModuleCode,
                                moisNum:
                                  row.trimestre === 'Q1'
                                    ? 1
                                    : row.trimestre === 'Q2'
                                      ? 4
                                      : row.trimestre === 'Q3'
                                        ? 7
                                        : 10,
                                dateFormation: `${resolvedYear}-${
                                  row.trimestre === 'Q1'
                                    ? '01'
                                    : row.trimestre === 'Q2'
                                      ? '04'
                                      : row.trimestre === 'Q3'
                                        ? '07'
                                        : '10'
                                }-01`,
                                intituleFormation: row.module,
                                type: 'interne',
                                participants: row.realiseInterne,
                                absentCount: 0,
                                dureeHeures: rowHours,
                                createdAt: '',
                              };
                              setParticipantScope('module');
                              setSelectedSessionEntry(fallbackEntry);
                            };

                            return (
                              <tr
                                key={`${row.trimestre}-${row.code}`}
                                onClick={() => {
                                  if (isClickable && onSelectModule) {
                                    setSelectedQuarter(null);
                                    onSelectModule(row.code as ModuleCode);
                                  } else if (entries && row.code !== 'H0B0') {
                                    openModuleParticipants();
                                  }
                                }}
                                className={`group transition-colors ${
                                  isClickable || (entries && row.code !== 'H0B0')
                                    ? 'hover:bg-[#EBF2FC]/60 cursor-pointer'
                                    : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="py-2.5 px-3.5 font-mono font-semibold text-[#003B82] whitespace-nowrap">
                                  {row.code}
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-800 font-medium">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span>{row.module}</span>
                                    {row.code === 'H0B0' && (
                                      <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                        Hors total
                                      </span>
                                    )}
                                    {entries && row.code !== 'H0B0' && (
                                      <button
                                        type="button"
                                        onClick={openModuleParticipants}
                                        title={`Afficher la liste des participants du module ${row.code}`}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#BFDBFE] bg-[#EBF2FC]/80 hover:bg-[#003B82] text-[#003B82] hover:text-white text-[11px] font-medium transition-colors"
                                      >
                                        <Users className="w-3 h-3" />
                                        Participants
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatNumberFR(row.realiseInterne)}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#8A6200] font-medium">
                                  {formatNumberFR(
                                    rowHours,
                                    Number.isInteger(rowHours) ? 0 : 1,
                                  )}{' '}
                                  h
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-500">
                                  {row.objectifAnnuel !== null
                                    ? formatNumberFR(row.objectifAnnuel)
                                    : '—'}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-600">
                                  {row.partObjectifAnnuelPct !== null
                                    ? `${formatNumberFR(row.partObjectifAnnuelPct, 1)} %`
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {displayedQuarterModules.length > 0 && (
                        <tfoot>
                          <tr className="border-t-2 border-slate-200 bg-[#F4F7FC] font-semibold text-[#0B1F3A]">
                            <td colSpan={2} className="py-2.5 px-3.5">
                              Total {selectedSlot.label} (hors H0B0)
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#003B82]">
                              {formatNumberFR(selectedSlot.value)} pers.
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#8A6200]">
                              {formatNumberFR(
                                selectedSlot.hours,
                                Number.isInteger(selectedSlot.hours) ? 0 : 1,
                              )}{' '}
                              h
                            </td>
                            <td colSpan={2} className="py-2.5 px-3.5 text-right text-[11px] font-normal text-slate-500">
                              {onSelectModule
                                ? 'Cliquez sur une ligne pour ouvrir la fiche ou sur Participants pour voir la liste'
                                : entries
                                  ? 'Cliquez sur un module pour afficher la liste des participants'
                                  : ''}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 2: Detailed Sessions Table */}
              {detailTab === 'sessions' && entries && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-[#F4F7FC] text-slate-600">
                          <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">
                            Date
                          </th>
                          <th className="py-2.5 px-3.5 text-left font-semibold">
                            Module de formation
                          </th>
                          <th className="py-2.5 px-3.5 text-left font-semibold">
                            Lieu de formation
                          </th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">Présents</th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">Absents</th>
                          <th className="py-2.5 px-3.5 text-right font-semibold">Durée (h)</th>
                          <th className="py-2.5 px-3.5 text-left font-semibold">Statut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {quarterSessions.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-500">
                              Aucune session interne détaillée enregistrée pour {selectedSlot.label}.
                            </td>
                          </tr>
                        ) : (
                          quarterSessions.map((sess) => {
                            const statusMeta =
                              REPORT_STATUS_META[getEntryReportStatus(sess)];
                            const openSessionParticipants = () => {
                              setParticipantScope('session');
                              setSelectedSessionEntry(sess);
                            };
                            return (
                              <tr
                                key={sess.id}
                                onClick={openSessionParticipants}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    openSessionParticipants();
                                  }
                                }}
                                tabIndex={0}
                                title="Cliquer pour afficher la liste des participants"
                                className="group cursor-pointer hover:bg-[#EBF2FC]/60 focus-visible:outline-2 focus-visible:outline-[#003B82] transition-colors"
                              >
                                <td className="py-2.5 px-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                  {formatDateRangeFR(sess.dateFormation, sess.dateFin)}
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span>
                                      <span className="font-mono font-semibold text-[#003B82] mr-1.5">
                                        {sess.moduleCode}
                                      </span>
                                      <span className="text-slate-800 group-hover:text-[#003B82] group-hover:underline underline-offset-2 font-medium">
                                        {sess.intituleFormation}
                                      </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#003B82] opacity-75 group-hover:opacity-100 transition-opacity">
                                      <Users className="w-3 h-3" />
                                      Participants
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600">
                                  {sess.lieuFormation || '—'}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatNumberFR(sess.participants)}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-500">
                                  {formatNumberFR(sess.absentCount ?? 0)}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#8A6200] font-medium">
                                  {sess.dureeHeures > 0
                                    ? `${formatNumberFR(
                                        sess.dureeHeures,
                                        Number.isInteger(sess.dureeHeures) ? 0 : 1,
                                      )} h`
                                    : sess.dureeTexte || '—'}
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[10px] font-medium rounded border ${statusMeta.selectClass}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {quarterSessions.length > 0 && (
                        <tfoot>
                          <tr className="border-t border-slate-200 bg-[#F4F7FC] text-[11px] text-slate-600">
                            <td colSpan={7} className="py-2 px-3.5 text-right">
                              Cliquez sur un module ou une ligne pour afficher la liste des participants
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedQuarter(null)}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {entries && (
        <HistoryEntryParticipantsModal
          entry={selectedSessionEntry}
          year={resolvedYear}
          allEntries={entries}
          initialScope={participantScope}
          onClose={() => setSelectedSessionEntry(null)}
        />
      )}
    </div>
  );
};

interface MonthlyRhythmChartProps {
  data: MonthlyRecord[];
  title?: string;
  subtitle?: string;
  downloadFilename?: string;
  extraNote?: string;
}

export const MonthlyRhythmChart: React.FC<MonthlyRhythmChartProps> = ({
  data,
  title = 'Rythme mensuel interne (Jan – Déc)',
  subtitle,
  downloadFilename = 'rythme_mensuel_interne.png',
  extraNote,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalPeople = data.reduce((acc, d) => acc + (d.realisationsInternes ?? 0), 0);
  const totalHours =
    Math.round(data.reduce((acc, d) => acc + (d.dureeHeures ?? 0), 0) * 10) / 10;
  const activeMonthsCount = data.filter(
    (d) => (d.realisationsInternes ?? 0) > 0 || (d.dureeHeures ?? 0) > 0,
  ).length;

  const maxPeople = Math.max(...data.map((d) => d.realisationsInternes ?? 0), 1);
  const maxHours = Math.max(...data.map((d) => d.dureeHeures ?? 0), 1);

  const peakPeople = data.reduce<MonthlyRecord | null>(
    (best, cur) =>
      cur.realisationsInternes !== null &&
      cur.realisationsInternes > 0 &&
      (best === null || cur.realisationsInternes > (best.realisationsInternes ?? -1))
        ? cur
        : best,
    null,
  );
  const peakHours = data.reduce<MonthlyRecord | null>(
    (best, cur) =>
      cur.dureeHeures !== null &&
      cur.dureeHeures > 0 &&
      (best === null || cur.dureeHeures > (best.dureeHeures ?? -1))
        ? cur
        : best,
    null,
  );

  const w = 680;
  const h = 342;
  const padL = 12;
  const padR = 12;
  const innerW = w - padL - padR;
  const slotW = innerW / data.length;
  const barW = Math.min(32, slotW * 0.56);

  const peopleTitleY = 18;
  const peopleBarAreaH = 90;
  const peopleBaselineY = 144;

  const hoursTitleY = 180;
  const hoursBarAreaH = 90;
  const hoursBaselineY = 306;

  const xAxisLabelY = 330;

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;
  const defaultSubtitle = `Réalisations internes et durée mensuelle (${formatNumberFR(totalPeople)} pers. · ${formatNumberFR(totalHours, Number.isInteger(totalHours) ? 0 : 1)} h)`;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {hovered ? (
              <span className="font-mono tabular-nums text-slate-700">
                <strong className="font-sans text-[#0B1F3A]">{hovered.mois}</strong>
                {' : '}
                {hovered.realisationsInternes !== null ? (
                  <>
                    <strong className="text-[#003B82]">
                      {formatNumberFR(hovered.realisationsInternes)} pers.
                    </strong>
                    {' · '}
                    <strong className="text-[#926300]">
                      {formatNumberFR(
                        hovered.dureeHeures ?? 0,
                        Number.isInteger(hovered.dureeHeures ?? 0) ? 0 : 1,
                      )}{' '}
                      h
                    </strong>
                  </>
                ) : (
                  <span className="text-slate-500">Non renseigné</span>
                )}
              </span>
            ) : (
              (subtitle ?? defaultSubtitle)
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadSvgAsPng(svgRef.current, downloadFilename)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Télécharger
        </button>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto select-none overflow-visible"
        role="img"
        aria-label={title}
      >
        {/* Subtle column hover backdrop */}
        {data.map((d, idx) => {
          const colX = padL + idx * slotW + 3;
          return hoveredIdx === idx ? (
            <rect
              key={`bg-m-${d.moisNum}`}
              x={colX}
              y={26}
              width={slotW - 6}
              height={xAxisLabelY - 18}
              rx={7}
              fill="#F8FAFC"
            />
          ) : null;
        })}

        {/* Section 1: Personnes formées */}
        <text
          x={padL}
          y={peopleTitleY}
          fontFamily="DM Sans, sans-serif"
          fontSize="13.5"
          fontWeight="600"
          fill="#1E293B"
        >
          Personnes formées
        </text>
        <line
          x1={padL}
          y1={peopleBaselineY}
          x2={w - padR}
          y2={peopleBaselineY}
          stroke="#CBD5E1"
          strokeWidth="1.1"
        />

        {/* Section 2: Heures de formation */}
        <text
          x={padL}
          y={hoursTitleY}
          fontFamily="DM Sans, sans-serif"
          fontSize="13.5"
          fontWeight="600"
          fill="#1E293B"
        >
          Heures de formation
        </text>
        <line
          x1={padL}
          y1={hoursBaselineY}
          x2={w - padR}
          y2={hoursBaselineY}
          stroke="#CBD5E1"
          strokeWidth="1.1"
        />

        {/* Monthly Columns */}
        {data.map((d, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const barX = cx - barW / 2;
          const isHovered = hoveredIdx === idx;
          const isUnpopulated = d.realisationsInternes === null;

          const peopleVal = d.realisationsInternes ?? 0;
          const peopleIsZero = peopleVal === 0;
          const peopleBarH = peopleIsZero
            ? 0
            : Math.max((peopleVal / maxPeople) * peopleBarAreaH, 5);
          const peopleBarY = peopleBaselineY - peopleBarH;

          const hoursVal = d.dureeHeures ?? 0;
          const hoursIsZero = hoursVal === 0;
          const hoursBarH = hoursIsZero
            ? 0
            : Math.max((hoursVal / maxHours) * hoursBarAreaH, 5);
          const hoursBarY = hoursBaselineY - hoursBarH;
          const hoursStr = formatNumberFR(hoursVal, Number.isInteger(hoursVal) ? 0 : 1);
          const formattedHours = isUnpopulated ? '—' : `${hoursStr} h`;

          return (
            <g
              key={d.moisNum}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {/* Full column hit target */}
              <rect
                x={padL + idx * slotW}
                y={0}
                width={slotW}
                height={h}
                fill="transparent"
              />

              {/* People Bar */}
              {!peopleIsZero && (
                <path
                  d={roundedTopBarPath(barX, peopleBarY, barW, peopleBarH, 4.5)}
                  fill={isHovered ? '#0A4DA1' : '#003B82'}
                />
              )}
              <text
                x={cx}
                y={peopleIsZero ? peopleBaselineY - 9 : peopleBarY - 8}
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
                fontSize={peopleIsZero ? '11' : '11.5'}
                fontWeight={peopleIsZero ? '600' : '700'}
                fill={isUnpopulated ? '#94A3B8' : peopleIsZero ? '#64748B' : '#003B82'}
              >
                {isUnpopulated ? '—' : formatNumberFR(peopleVal)}
              </text>

              {/* Hours Bar */}
              {!hoursIsZero && (
                <path
                  d={roundedTopBarPath(barX, hoursBarY, barW, hoursBarH, 4.5)}
                  fill={isHovered ? '#E0A400' : '#F5B700'}
                />
              )}
              <text
                x={cx}
                y={hoursIsZero ? hoursBaselineY - 9 : hoursBarY - 8}
                textAnchor="middle"
                fontFamily="JetBrains Mono, monospace"
                fontSize={hoursIsZero ? '10.5' : hoursStr.length >= 4 ? '9.5' : '11'}
                fontWeight={hoursIsZero ? '600' : '700'}
                fill={isUnpopulated ? '#94A3B8' : hoursIsZero ? '#64748B' : '#855D00'}
              >
                {formattedHours}
              </text>

              {/* Month Label */}
              <text
                x={cx}
                y={xAxisLabelY}
                textAnchor="middle"
                fontFamily="DM Sans, sans-serif"
                fontSize="12"
                fontWeight={isHovered ? '700' : '500'}
                fill={isUnpopulated ? '#94A3B8' : isHovered ? '#0B1F3A' : '#334155'}
              >
                {d.moisCourt}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            <strong className="text-[#0B1F3A]">{activeMonthsCount}</strong> mois actifs sur 12
          </span>
          {peakPeople && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Pic personnes :{' '}
                <strong className="font-mono text-[#003B82]">
                  {peakPeople.mois} ({formatNumberFR(peakPeople.realisationsInternes)})
                </strong>
              </span>
            </>
          )}
          {peakHours && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Pic heures :{' '}
                <strong className="font-mono text-[#855D00]">
                  {peakHours.mois} (
                  {formatNumberFR(
                    peakHours.dureeHeures,
                    Number.isInteger(peakHours.dureeHeures ?? 0) ? 0 : 1,
                  )}{' '}
                  h)
                </strong>
              </span>
            </>
          )}
        </div>
        {extraNote && <span className="text-slate-500">{extraNote}</span>}
      </div>
    </div>
  );
};

interface ModuleDonutBreakdownChartProps {
  objectif: number;
  realiseInterne: number;
  realiseAxu: number;
  title?: string;
  subtitle?: string;
  scopeLabel?: string;
  downloadFilename?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const ModuleDonutBreakdownChart: React.FC<ModuleDonutBreakdownChartProps> = ({
  objectif,
  realiseInterne,
  realiseAxu,
  title = "Total réalisé sur l'objectif",
  subtitle = "Interne et AXU sont regroupés pour montrer d'un coup ce qui est déjà fait.",
  scopeLabel = 'global',
  downloadFilename = 'repartition_module.png',
}) => {
  const totalRealise = realiseInterne + realiseAxu;
  const tauxAtteinte = objectif > 0 ? (totalRealise / objectif) * 100 : 0;
  const reste = Math.max(0, objectif - totalRealise);
  const surplus = Math.max(0, totalRealise - objectif);

  const denom = Math.max(objectif, totalRealise, 1);
  const interneBarPct = (realiseInterne / denom) * 100;
  const axuBarPct = (realiseAxu / denom) * 100;
  const combinedBarPct = Math.min(100, interneBarPct + axuBarPct);

  const internePctObj = objectif > 0 ? (realiseInterne / objectif) * 100 : 0;
  const axuPctObj = objectif > 0 ? (realiseAxu / objectif) * 100 : 0;
  const restePctObj = objectif > 0 ? (reste / objectif) * 100 : 0;
  const surplusPctObj = objectif > 0 ? (surplus / objectif) * 100 : 0;

  const targetLine = `de l'objectif ${scopeLabel} (${formatNumberFR(objectif)} personnes)`;
  const thirdCardTitle = surplus > 0 ? 'Surplus' : 'Reste';
  const thirdCardValue =
    surplus > 0 ? `+${formatNumberFR(surplus)}` : formatNumberFR(reste);
  const thirdCardPct =
    surplus > 0
      ? `+${formatNumberFR(surplusPctObj, 1)} %`
      : `${formatNumberFR(restePctObj, 1)} %`;

  const handleDownloadPng = () => {
    const svgW = 540;
    const svgH = 380;
    const padX = 28;
    const barW = svgW - padX * 2;
    const barY = 178;
    const barH = 34;
    const intW = (interneBarPct / 100) * barW;
    const axuW = (axuBarPct / 100) * barW;
    const bracketW = (combinedBarPct / 100) * barW;
    const gap = 3;

    const thirdBg = surplus > 0 ? '#ECFDF5' : '#F4F6FA';
    const thirdColor = surplus > 0 ? '#15803D' : '#0B1F3A';
    const thirdSubColor = surplus > 0 ? '#15803D' : '#475569';

    const cardW = (barW - 24) / 3;
    const cardY = 264;
    const cardH = 86;

    const svgMarkup = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
        <rect width="${svgW}" height="${svgH}" fill="#FFFFFF" />
        <text x="${padX}" y="38" font-family="DM Sans, sans-serif" font-size="18" font-weight="700" fill="#0B1F3A">${escapeXml(title)}</text>
        <text x="${padX}" y="60" font-family="DM Sans, sans-serif" font-size="12" fill="#64748B">${escapeXml(subtitle)}</text>

        <text x="${padX}" y="114" font-family="JetBrains Mono, monospace" font-size="36" font-weight="700" fill="#003B82">${escapeXml(formatNumberFR(tauxAtteinte, 1))} %</text>
        <text x="${padX}" y="138" font-family="DM Sans, sans-serif" font-size="13" fill="#64748B">${escapeXml(targetLine)}</text>

        ${
          bracketW > 2
            ? `<path d="M ${padX + 1} ${barY - 6} L ${padX + 1} ${barY - 14} L ${padX + Math.max(4, bracketW - 1)} ${barY - 14} L ${padX + Math.max(4, bracketW - 1)} ${barY - 6}" fill="none" stroke="#003B82" stroke-width="2" />`
            : ''
        }

        <clipPath id="progress-bar-clip">
          <rect x="${padX}" y="${barY}" width="${barW}" height="${barH}" rx="8" ry="8" />
        </clipPath>
        <g clip-path="url(#progress-bar-clip)">
          <rect x="${padX}" y="${barY}" width="${barW}" height="${barH}" fill="#E6EBF2" />
          ${
            intW > 0
              ? `<rect x="${padX}" y="${barY}" width="${Math.max(0, intW - (axuW > 0 || reste > 0 ? gap / 2 : 0))}" height="${barH}" fill="#003375" />`
              : ''
          }
          ${
            axuW > 0
              ? `<rect x="${padX + intW + (intW > 0 ? gap / 2 : 0)}" y="${barY}" width="${Math.max(0, axuW - (intW > 0 ? gap / 2 : 0) - (reste > 0 ? gap / 2 : 0))}" height="${barH}" fill="#F5B800" />`
              : ''
          }
        </g>

        <text x="${padX}" y="${barY + barH + 24}" font-family="JetBrains Mono, monospace" font-size="13" font-weight="600" fill="#003B82">${escapeXml(formatNumberFR(totalRealise))} réalisés${surplus > 0 ? ` (+${escapeXml(formatNumberFR(surplus))})` : ''}</text>

        <rect x="${padX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="10" fill="#F4F6FA" />
        <text x="${padX + 14}" y="${cardY + 24}" font-family="DM Sans, sans-serif" font-size="12" fill="#475569">Interne</text>
        <text x="${padX + 14}" y="${cardY + 52}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" fill="#003B82">${escapeXml(formatNumberFR(realiseInterne))}</text>
        <text x="${padX + 14}" y="${cardY + 72}" font-family="JetBrains Mono, monospace" font-size="12" fill="#475569">${escapeXml(formatNumberFR(internePctObj, 1))} %</text>

        <rect x="${padX + cardW + 12}" y="${cardY}" width="${cardW}" height="${cardH}" rx="10" fill="#FEF5D6" />
        <text x="${padX + cardW + 26}" y="${cardY + 24}" font-family="DM Sans, sans-serif" font-size="12" fill="#8A6200">AXU</text>
        <text x="${padX + cardW + 26}" y="${cardY + 52}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" fill="#8A6200">${escapeXml(formatNumberFR(realiseAxu))}</text>
        <text x="${padX + cardW + 26}" y="${cardY + 72}" font-family="JetBrains Mono, monospace" font-size="12" fill="#8A6200">${escapeXml(formatNumberFR(axuPctObj, 1))} %</text>

        <rect x="${padX + (cardW + 12) * 2}" y="${cardY}" width="${cardW}" height="${cardH}" rx="10" fill="${thirdBg}" />
        <text x="${padX + (cardW + 12) * 2 + 14}" y="${cardY + 24}" font-family="DM Sans, sans-serif" font-size="12" fill="${thirdSubColor}">${escapeXml(thirdCardTitle)}</text>
        <text x="${padX + (cardW + 12) * 2 + 14}" y="${cardY + 52}" font-family="JetBrains Mono, monospace" font-size="22" font-weight="700" fill="${thirdColor}">${escapeXml(thirdCardValue)}</text>
        <text x="${padX + (cardW + 12) * 2 + 14}" y="${cardY + 72}" font-family="JetBrains Mono, monospace" font-size="12" fill="${thirdSubColor}">${escapeXml(thirdCardPct)}</text>
      </svg>
    `;

    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup.trim(), 'image/svg+xml');
    const svgEl = doc.documentElement as unknown as SVGSVGElement;
    downloadSvgAsPng(svgEl, downloadFilename);
  };

  return (
    <div className="flex flex-col h-full justify-between">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-[#0B1F3A]">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Télécharger
        </button>
      </div>

      {/* Main Percentage & Stacked Horizontal Progress */}
      <div className="my-auto space-y-5">
        <div>
          <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#003B82] tracking-tight leading-none">
            {formatNumberFR(tauxAtteinte, 1)} %
          </div>
          <div className="text-xs text-slate-500 mt-1.5">{targetLine}</div>
        </div>

        <div>
          {/* Top Navy Bracket */}
          <div className="h-2.5 relative mb-1.5" aria-hidden="true">
            {combinedBarPct > 0 && (
              <div
                style={{ width: `${combinedBarPct}%` }}
                className="h-2 border-t-2 border-l-2 border-r-2 border-[#003B82]"
              />
            )}
          </div>

          {/* Stacked Progress Bar */}
          <div
            className="w-full h-8 bg-[#E6EBF2] rounded-lg overflow-hidden flex"
            role="img"
            aria-label={`${title} : ${formatNumberFR(tauxAtteinte, 1)} % (${formatNumberFR(realiseInterne)} interne, ${formatNumberFR(realiseAxu)} AXU)`}
          >
            {interneBarPct > 0 && (
              <div
                style={{ width: `${interneBarPct}%` }}
                title={`Interne : ${formatNumberFR(realiseInterne)} pers. (${formatNumberFR(internePctObj, 1)} %)`}
                className={`h-full bg-[#003375] transition-all duration-300 ${
                  axuBarPct > 0 || reste > 0 ? 'border-r-2 border-white' : ''
                }`}
              />
            )}
            {axuBarPct > 0 && (
              <div
                style={{ width: `${axuBarPct}%` }}
                title={`AXU : ${formatNumberFR(realiseAxu)} pers. (${formatNumberFR(axuPctObj, 1)} %)`}
                className={`h-full bg-[#F5B800] transition-all duration-300 ${
                  reste > 0 ? 'border-r-2 border-white' : ''
                }`}
              />
            )}
          </div>

          {/* Realized Readout */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="font-semibold text-[#003B82]">
              {formatNumberFR(totalRealise)} réalisés
            </span>
            {surplus > 0 && (
              <span className="font-medium text-emerald-700">
                Objectif dépassé (+{formatNumberFR(surplus)})
              </span>
            )}
          </div>
        </div>

        {/* 3 Bottom Breakdown Cards */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
          <div className="bg-[#F4F6FA] rounded-xl px-3 sm:px-4 py-3">
            <div className="text-xs text-slate-600">Interne</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#003B82] mt-0.5">
              {formatNumberFR(realiseInterne)}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
              {formatNumberFR(internePctObj, 1)} %
            </div>
          </div>

          <div className="bg-[#FEF5D6] rounded-xl px-3 sm:px-4 py-3">
            <div className="text-xs text-[#8A6200]">AXU</div>
            <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#8A6200] mt-0.5">
              {formatNumberFR(realiseAxu)}
            </div>
            <div className="text-xs font-mono tabular-nums text-[#8A6200] mt-0.5">
              {formatNumberFR(axuPctObj, 1)} %
            </div>
          </div>

          {surplus > 0 ? (
            <div className="bg-emerald-50 rounded-xl px-3 sm:px-4 py-3">
              <div className="text-xs text-emerald-700">Surplus</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                +{formatNumberFR(surplus)}
              </div>
              <div className="text-xs font-mono tabular-nums text-emerald-700 mt-0.5">
                +{formatNumberFR(surplusPctObj, 1)} %
              </div>
            </div>
          ) : (
            <div className="bg-[#F4F6FA] rounded-xl px-3 sm:px-4 py-3">
              <div className="text-xs text-slate-600">Reste</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                {formatNumberFR(reste)}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                {formatNumberFR(restePctObj, 1)} %
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


