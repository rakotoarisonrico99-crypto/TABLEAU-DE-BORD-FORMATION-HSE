import { appendDownloadTimestampToFilename, formatNumberFR } from './hse2026Data';

export interface MonthlyDetailRow {
  moisNum: number;
  mois: string;
  sessionsCount: number | null;
  realisationsInternes: number | null;
  absentCount: number | null;
  absenteeismRate: number | null;
  dureeHeures: number | null;
  partPct: number | null;
}

export interface MonthlyDetailTotals {
  sessionsCount: number;
  realisationsInternes: number;
  absentCount: number;
  absenteeismRate: number;
  dureeHeures: number;
  partPct: number;
}

function getRateColorHex(rate: number): string {
  if (rate >= 25) return '#E11D48';
  if (rate > 0) return '#D97706';
  return '#059669';
}

export function downloadMonthlyTablePng(
  year: number,
  rows: MonthlyDetailRow[],
  totals: MonthlyDetailTotals,
  objectifTotal: number,
): void {
  const width = 1040;
  const padX = 32;
  const padTop = 28;
  const padBottom = 24;
  const headerHeight = 68;
  const tableHeaderHeight = 40;
  const rowHeight = 36;
  const totalRowHeight = 42;
  const footerHeight = 28;

  const height =
    padTop +
    headerHeight +
    tableHeaderHeight +
    rows.length * rowHeight +
    totalRowHeight +
    footerHeight +
    padBottom;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // White background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Top brand accent strip
  ctx.fillStyle = '#003B82';
  ctx.fillRect(0, 0, width, 4);

  const contentW = width - padX * 2;
  const startY = padTop;

  // Title & subtitle
  ctx.fillStyle = '#0B1F3A';
  ctx.font = '700 18px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`Suivi mensuel — Vue globale HSE ${year}`, padX, startY);

  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Sessions internes, présents, absents, taux d’absentéisme, volume horaire et part de l’objectif (${formatNumberFR(objectifTotal)} pers.)`,
    padX,
    startY + 26,
  );

  // Right-side summary badge
  const summaryText = `${formatNumberFR(totals.sessionsCount)} sessions · ${formatNumberFR(totals.realisationsInternes)} présents · ${formatNumberFR(totals.absentCount)} absents (${formatNumberFR(totals.absenteeismRate, 1)} %)`;
  ctx.font = '600 11px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  const badgePaddingX = 12;
  const badgeTextW = ctx.measureText(summaryText).width;
  const badgeW = badgeTextW + badgePaddingX * 2;
  const badgeH = 26;
  const badgeX = width - padX - badgeW;
  const badgeY = startY + 4;

  ctx.fillStyle = '#EBF2FC';
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
  ctx.fill();

  ctx.strokeStyle = '#BFDBFE';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#003B82';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(summaryText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);

  // Column definitions
  interface ColSpec {
    label: string;
    width: number;
    align: 'left' | 'right';
  }

  const cols: ColSpec[] = [
    { label: 'Période', width: 156, align: 'left' },
    { label: 'Sessions', width: 105, align: 'right' },
    { label: 'Réalisé interne', width: 145, align: 'right' },
    { label: 'Absents', width: 110, align: 'right' },
    { label: 'Taux d’absentéisme', width: 170, align: 'right' },
    { label: 'Durée (h)', width: 130, align: 'right' },
    { label: 'Part de l’objectif', width: 160, align: 'right' },
  ];

  // Table header
  let curY = startY + headerHeight;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(padX, curY, contentW, tableHeaderHeight);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, curY);
  ctx.lineTo(padX + contentW, curY);
  ctx.moveTo(padX, curY + tableHeaderHeight);
  ctx.lineTo(padX + contentW, curY + tableHeaderHeight);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';

  let colX = padX;
  cols.forEach((col) => {
    const innerPad = 12;
    ctx.textAlign = col.align;
    const textX = col.align === 'left' ? colX + innerPad : colX + col.width - innerPad;
    ctx.fillText(col.label, textX, curY + tableHeaderHeight / 2);
    colX += col.width;
  });

  curY += tableHeaderHeight;

  // Data rows
  rows.forEach((row, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#FAFCFF';
      ctx.fillRect(padX, curY, contentW, rowHeight);
    }

    const midY = curY + rowHeight / 2;
    const innerPad = 12;
    let x = padX;

    // 1. Période
    ctx.textAlign = 'left';
    ctx.font = '500 12px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#1E293B';
    ctx.fillText(row.mois, x + innerPad, midY);
    x += cols[0].width;

    // 2. Sessions
    ctx.textAlign = 'right';
    ctx.font = '600 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = row.sessionsCount !== null ? '#0B1F3A' : '#94A3B8';
    ctx.fillText(
      row.sessionsCount !== null ? formatNumberFR(row.sessionsCount) : '—',
      x + cols[1].width - innerPad,
      midY,
    );
    x += cols[1].width;

    // 3. Réalisé interne
    ctx.fillStyle = row.realisationsInternes !== null ? '#003B82' : '#94A3B8';
    ctx.fillText(
      row.realisationsInternes !== null ? formatNumberFR(row.realisationsInternes) : '—',
      x + cols[2].width - innerPad,
      midY,
    );
    x += cols[2].width;

    // 4. Absents
    ctx.font = '500 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle =
      row.absentCount === null
        ? '#94A3B8'
        : row.absentCount > 0
          ? '#0F172A'
          : '#64748B';
    ctx.fillText(
      row.absentCount !== null ? formatNumberFR(row.absentCount) : '—',
      x + cols[3].width - innerPad,
      midY,
    );
    x += cols[3].width;

    // 5. Taux d'absentéisme
    ctx.font = '600 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle =
      row.absenteeismRate !== null ? getRateColorHex(row.absenteeismRate) : '#94A3B8';
    ctx.fillText(
      row.absenteeismRate !== null ? `${formatNumberFR(row.absenteeismRate, 1)} %` : '—',
      x + cols[4].width - innerPad,
      midY,
    );
    x += cols[4].width;

    // 6. Durée (h)
    ctx.font = '500 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = row.dureeHeures !== null ? '#B47B00' : '#94A3B8';
    ctx.fillText(
      row.dureeHeures !== null
        ? `${formatNumberFR(row.dureeHeures, Number.isInteger(row.dureeHeures) ? 0 : 1)} h`
        : '—',
      x + cols[5].width - innerPad,
      midY,
    );
    x += cols[5].width;

    // 7. Part de l'objectif
    ctx.font = '400 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = row.partPct !== null ? '#475569' : '#94A3B8';
    ctx.fillText(
      row.partPct !== null ? `${formatNumberFR(row.partPct, 1)} %` : '—',
      x + cols[6].width - innerPad,
      midY,
    );

    // Bottom hairline
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, curY + rowHeight);
    ctx.lineTo(padX + contentW, curY + rowHeight);
    ctx.stroke();

    curY += rowHeight;
  });

  // Total row
  ctx.fillStyle = '#F4F7FC';
  ctx.fillRect(padX, curY, contentW, totalRowHeight);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, curY);
  ctx.lineTo(padX + contentW, curY);
  ctx.stroke();

  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(padX, curY + totalRowHeight);
  ctx.lineTo(padX + contentW, curY + totalRowHeight);
  ctx.stroke();

  const totalMidY = curY + totalRowHeight / 2;
  const innerPad = 12;
  let tx = padX;

  ctx.textAlign = 'left';
  ctx.font = '700 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(`Total ${year}`, tx + innerPad, totalMidY);
  tx += cols[0].width;

  ctx.textAlign = 'right';
  ctx.font = '700 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(formatNumberFR(totals.sessionsCount), tx + cols[1].width - innerPad, totalMidY);
  tx += cols[1].width;

  ctx.fillStyle = '#003B82';
  ctx.fillText(formatNumberFR(totals.realisationsInternes), tx + cols[2].width - innerPad, totalMidY);
  tx += cols[2].width;

  ctx.fillStyle = '#0F172A';
  ctx.fillText(formatNumberFR(totals.absentCount), tx + cols[3].width - innerPad, totalMidY);
  tx += cols[3].width;

  ctx.fillStyle = getRateColorHex(totals.absenteeismRate);
  ctx.fillText(
    `${formatNumberFR(totals.absenteeismRate, 1)} %`,
    tx + cols[4].width - innerPad,
    totalMidY,
  );
  tx += cols[4].width;

  ctx.fillStyle = '#B47B00';
  ctx.fillText(
    `${formatNumberFR(totals.dureeHeures, Number.isInteger(totals.dureeHeures) ? 0 : 1)} h`,
    tx + cols[5].width - innerPad,
    totalMidY,
  );
  tx += cols[5].width;

  ctx.fillStyle = '#0B1F3A';
  ctx.fillText(
    `${formatNumberFR(totals.partPct, 1)} %`,
    tx + cols[6].width - innerPad,
    totalMidY,
  );

  curY += totalRowHeight;

  // Footer note
  const nowStr = new Date().toLocaleDateString('fr-FR');
  ctx.textAlign = 'left';
  ctx.font = '400 10px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(
    `Programme annuel HSE ${year} · Calcul du taux d’absentéisme : absents ÷ (présents + absents) · Exporté le ${nowStr}`,
    padX,
    curY + 16,
  );

  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = appendDownloadTimestampToFilename(`suivi_mensuel_global_${year}.png`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
