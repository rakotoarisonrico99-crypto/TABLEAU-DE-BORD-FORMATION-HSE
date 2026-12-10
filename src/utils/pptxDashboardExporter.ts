import PptxGenJS from 'pptxgenjs';
import {
  ComputedDashboardData,
  ParticipantEntry,
  PlannedSession,
  appendDownloadTimestampToFilename,
  formatDateFR,
  formatNumberFR,
  getSessionEntryKind,
} from '../data/hse2026Data';
import { RegionalCollaborator, RegionalPlannedSession } from './regionalPlannerEngine';

export interface DashboardPptxExportOptions {
  year: number;
  dashboardData: ComputedDashboardData;
  entries: ParticipantEntry[];
  plannedSessions: PlannedSession[];
  regionalCollaborators?: RegionalCollaborator[];
  regionalSessions?: RegionalPlannedSession[];
  operatorName: string;
}

const YAS_NAVY = '00367C';
const YAS_DARK = '0B1F3A';
const YAS_YELLOW = 'FFD100';
const YAS_BLUE = '5E99D1';
const YAS_BG = 'F4F7FB';
const WHITE = 'FFFFFF';
const SLATE_TEXT = '334155';
const BORDER_HEX = 'CBD5E1';

async function loadLogoBase64(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function addSlideHeader(
  slide: PptxGenJS.Slide,
  title: string,
  subtitle: string,
  logoData: string | null,
  pageNum: number,
  year: number,
): void {
  slide.background = { color: YAS_BG };

  // Top yellow accent bar + white header strip
  slide.addShape('rect', {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.08,
    fill: { color: YAS_YELLOW },
  });
  slide.addShape('rect', {
    x: 0,
    y: 0.08,
    w: 13.333,
    h: 0.92,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 0.75 },
  });

  if (logoData) {
    slide.addImage({
      data: logoData,
      x: 0.45,
      y: 0.2,
      w: 0.85,
      h: 0.65,
      sizing: { type: 'contain', w: 0.85, h: 0.65 },
    });
  }

  slide.addText(title, {
    x: logoData ? 1.45 : 0.5,
    y: 0.18,
    w: 9.5,
    h: 0.38,
    fontFace: 'Calibri',
    fontSize: 18,
    bold: true,
    color: YAS_NAVY,
  });
  slide.addText(subtitle, {
    x: logoData ? 1.45 : 0.5,
    y: 0.56,
    w: 9.5,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 10.5,
    color: SLATE_TEXT,
  });

  slide.addText(`YAS Madagascar · HSE ${year}`, {
    x: 10.4,
    y: 0.35,
    w: 2.5,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 10,
    bold: true,
    color: YAS_NAVY,
    align: 'right',
  });

  // Footer
  slide.addText(
    `Direction QHSSES · Tableau de bord formations HSE ${year} · Page ${pageNum}`,
    {
      x: 0.5,
      y: 7.12,
      w: 12.333,
      h: 0.25,
      fontFace: 'Calibri',
      fontSize: 9,
      color: '64748B',
      align: 'right',
    },
  );
}

export async function exportDashboardToPptx(
  opts: DashboardPptxExportOptions,
): Promise<string> {
  const {
    year,
    dashboardData,
    entries,
    plannedSessions,
    regionalCollaborators = [],
    regionalSessions = [],
    operatorName,
  } = opts;

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = operatorName || 'Direction QHSSES · YAS Madagascar';
  pptx.company = 'YAS Madagascar';
  pptx.subject = `Tableau de bord de gestion des formations HSE ${year}`;
  pptx.title = `Tableau de bord HSE ${year} - YAS Madagascar`;

  const logoData = await loadLogoBase64('/assets/aistudio/image_e9907d29.png');
  const todayStr = formatDateFR(new Date().toISOString().slice(0, 10));

  const globals = dashboardData.globals;
  const remainingTarget = Math.max(0, globals.objectifTotal - globals.totalRealiseComplete);
  const trainingPlans = plannedSessions.filter((s) => getSessionEntryKind(s) === 'formation');
  const todayIso = new Date().toISOString().slice(0, 10);
  const overdueSessions = trainingPlans.filter(
    (s) => s.statut !== 'realisee' && s.dateFin < todayIso,
  );
  const completedPlans = trainingPlans.filter((s) => s.statut === 'realisee');

  // =========================================================
  // SLIDE 1: COVER SLIDE
  // =========================================================
  const slide1 = pptx.addSlide();
  slide1.background = { color: YAS_NAVY };

  slide1.addShape('rect', {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.22,
    fill: { color: YAS_YELLOW },
  });
  slide1.addShape('rect', {
    x: 0,
    y: 7.28,
    w: 13.333,
    h: 0.22,
    fill: { color: YAS_YELLOW },
  });

  if (logoData) {
    slide1.addShape('roundRect', {
      x: 0.9,
      y: 1.0,
      w: 2.2,
      h: 1.3,
      fill: { color: WHITE },
      rectRadius: 0.12,
    });
    slide1.addImage({
      data: logoData,
      x: 1.08,
      y: 1.12,
      w: 1.84,
      h: 1.06,
      sizing: { type: 'contain', w: 1.84, h: 1.06 },
    });
  }

  slide1.addText('DIRECTION QHSSES · YAS MADAGASCAR', {
    x: 0.9,
    y: 2.7,
    w: 11.5,
    h: 0.38,
    fontFace: 'Calibri',
    fontSize: 13,
    bold: true,
    color: YAS_YELLOW,
    charSpacing: 2,
  });

  slide1.addText('Tableau de bord de gestion des formations HSE', {
    x: 0.9,
    y: 3.15,
    w: 11.5,
    h: 1.1,
    fontFace: 'Calibri',
    fontSize: 34,
    bold: true,
    color: WHITE,
  });

  slide1.addText(
    `Bilan annuel ${year} · Suivi des réalisations internes & partenaires AXU, couverture régionale et synthèse managériale`,
    {
      x: 0.9,
      y: 4.35,
      w: 10.8,
      h: 0.65,
      fontFace: 'Calibri',
      fontSize: 15,
      color: 'DCE7F9',
    },
  );

  // Quick KPI banner on cover
  const coverKpis = [
    { label: 'Objectif annuel', val: `${formatNumberFR(globals.objectifTotal)} pers.` },
    {
      label: 'Total formés',
      val: `${formatNumberFR(globals.totalRealiseComplete)} (${formatNumberFR(globals.tauxGlobalCompletePct, 1)}%)`,
    },
    { label: 'Reliquat à former', val: `${formatNumberFR(remainingTarget)} pers.` },
    { label: 'Sessions enregistrées', val: `${formatNumberFR(entries.length)} sessions` },
  ];
  coverKpis.forEach((k, idx) => {
    const bx = 0.9 + idx * 2.95;
    slide1.addShape('roundRect', {
      x: bx,
      y: 5.35,
      w: 2.75,
      h: 1.05,
      fill: { color: YAS_DARK },
      line: { color: YAS_BLUE, pt: 1 },
      rectRadius: 0.08,
    });
    slide1.addText(k.label, {
      x: bx + 0.18,
      y: 5.48,
      w: 2.4,
      h: 0.25,
      fontFace: 'Calibri',
      fontSize: 10.5,
      color: '93C5FD',
    });
    slide1.addText(k.val, {
      x: bx + 0.18,
      y: 5.78,
      w: 2.4,
      h: 0.45,
      fontFace: 'Calibri',
      fontSize: 17,
      bold: true,
      color: YAS_YELLOW,
    });
  });

  slide1.addText(`Édité le ${todayStr} · Par ${operatorName}`, {
    x: 0.9,
    y: 6.72,
    w: 11.5,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 10.5,
    color: 'BFDBFE',
  });

  // =========================================================
  // SLIDE 2: INDICATEURS CLES (KPI) & ETAT DES SESSIONS
  // =========================================================
  const slide2 = pptx.addSlide();
  addSlideHeader(
    slide2,
    `Indicateurs clés de performance HSE (${year})`,
    'Synthèse des effectifs à former, réalisés, restants et avancement des sessions programmées',
    logoData,
    2,
    year,
  );

  const kpiCards = [
    {
      title: 'Effectif à former (Objectif)',
      value: `${formatNumberFR(globals.objectifTotal)}`,
      sub: `${dashboardData.modules.length} modules actifs`,
      accent: YAS_NAVY,
    },
    {
      title: 'Collaborateurs formés',
      value: `${formatNumberFR(globals.totalRealiseComplete)}`,
      sub: `${formatNumberFR(globals.realiseInterneTotal)} internes + ${formatNumberFR(globals.realiseAxuTotal)} AXU`,
      accent: '15803D',
    },
    {
      title: 'Restants à former',
      value: `${formatNumberFR(remainingTarget)}`,
      sub: `Reliquat annuel net`,
      accent: 'B45309',
    },
    {
      title: 'Taux de réalisation global',
      value: `${formatNumberFR(globals.tauxGlobalCompletePct, 1)} %`,
      sub: `Interne ${formatNumberFR(globals.tauxInternePct, 1)}% · AXU ${formatNumberFR(globals.tauxAxuPct, 1)}%`,
      accent: YAS_NAVY,
    },
  ];

  kpiCards.forEach((c, idx) => {
    const cx = 0.5 + idx * 3.12;
    slide2.addShape('roundRect', {
      x: cx,
      y: 1.25,
      w: 2.95,
      h: 1.55,
      fill: { color: WHITE },
      line: { color: BORDER_HEX, pt: 1 },
      rectRadius: 0.08,
    });
    slide2.addShape('rect', {
      x: cx,
      y: 1.25,
      w: 2.95,
      h: 0.07,
      fill: { color: c.accent },
    });
    slide2.addText(c.title, {
      x: cx + 0.16,
      y: 1.42,
      w: 2.63,
      h: 0.3,
      fontFace: 'Calibri',
      fontSize: 11,
      bold: true,
      color: '475569',
    });
    slide2.addText(c.value, {
      x: cx + 0.16,
      y: 1.78,
      w: 2.63,
      h: 0.5,
      fontFace: 'Calibri',
      fontSize: 24,
      bold: true,
      color: c.accent,
    });
    slide2.addText(c.sub, {
      x: cx + 0.16,
      y: 2.35,
      w: 2.63,
      h: 0.3,
      fontFace: 'Calibri',
      fontSize: 10,
      color: '64748B',
    });
  });

  // Bar Chart of Realisations vs Objectif on Slide 2
  const chartLabels = dashboardData.modules.slice(0, 10).map((m) => m.code);
  const chartData = [
    {
      name: 'Réalisé Interne',
      labels: chartLabels,
      values: dashboardData.modules.slice(0, 10).map((m) => m.realiseInterne),
    },
    {
      name: 'Réalisé AXU',
      labels: chartLabels,
      values: dashboardData.modules.slice(0, 10).map((m) => m.realiseAxu),
    },
    {
      name: 'Objectif Annuel',
      labels: chartLabels,
      values: dashboardData.modules.slice(0, 10).map((m) => m.objectif),
    },
  ];
  slide2.addShape('roundRect', {
    x: 0.5,
    y: 3.0,
    w: 7.75,
    h: 3.9,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 1 },
    rectRadius: 0.08,
  });
  slide2.addText('Comparatif Réalisé vs Objectif par module', {
    x: 0.7,
    y: 3.12,
    w: 7.3,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 12.5,
    bold: true,
    color: YAS_DARK,
  });
  slide2.addChart(pptx.ChartType.bar, chartData, {
    x: 0.65,
    y: 3.45,
    w: 7.45,
    h: 3.3,
    barDir: 'col',
    barGrouping: 'clustered',
    chartColors: [YAS_NAVY, YAS_YELLOW, '94A3B8'],
    showLegend: true,
    legendPos: 'b',
    catAxisLabelFontSize: 9,
    valAxisLabelFontSize: 9,
    showValue: false,
  });

  // Right card: Sessions status summary
  slide2.addShape('roundRect', {
    x: 8.45,
    y: 3.0,
    w: 4.38,
    h: 3.9,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 1 },
    rectRadius: 0.08,
  });
  slide2.addText('État des sessions & volume horaire', {
    x: 8.65,
    y: 3.12,
    w: 4.0,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 12.5,
    bold: true,
    color: YAS_DARK,
  });

  const sessionRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Indicateur', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE } },
      { text: 'Valeur', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
    ],
    [{ text: 'Sessions réalisées (historique)' }, { text: formatNumberFR(entries.length), options: { align: 'right', bold: true } }],
    [{ text: 'Sessions programmées (calendrier)' }, { text: formatNumberFR(trainingPlans.length), options: { align: 'right', bold: true } }],
    [{ text: 'Sessions planifiées clôturées' }, { text: formatNumberFR(completedPlans.length), options: { align: 'right' } }],
    [{ text: 'Sessions en retard / à reprogrammer' }, { text: formatNumberFR(overdueSessions.length), options: { align: 'right', color: overdueSessions.length > 0 ? 'B91C1C' : '15803D', bold: true } }],
    [{ text: 'Heures dispensées (mensuel)' }, { text: `${formatNumberFR(globals.totalHeuresMensuelles, 1)} h`, options: { align: 'right', bold: true } }],
    [{ text: 'Heures prévues au programme' }, { text: `${formatNumberFR(globals.dureeTotalePrevueH)} h`, options: { align: 'right' } }],
  ];
  slide2.addTable(sessionRows, {
    x: 8.65,
    y: 3.55,
    w: 4.0,
    fontFace: 'Calibri',
    fontSize: 10.5,
    border: { type: 'solid', pt: 0.5, color: 'E2E8F0' },
    rowH: 0.42,
    valign: 'middle',
  });

  // =========================================================
  // SLIDE 3: DETAIL PAR TYPE DE FORMATION
  // =========================================================
  const slide3 = pptx.addSlide();
  addSlideHeader(
    slide3,
    `Répartition détaillée par type de formation (${year})`,
    'Suivi module par module : objectif annuel, réalisation interne, partenaire AXU et taux d’atteinte',
    logoData,
    3,
    year,
  );

  const moduleTableRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Code', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE } },
      { text: 'Module de formation', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE } },
      { text: 'Objectif', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
      { text: 'Interne', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
      { text: 'AXU', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
      { text: 'Total réalisé', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
      { text: 'Restant', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
      { text: 'Taux global', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
    ],
  ];

  dashboardData.modules.forEach((m, idx) => {
    const bg = idx % 2 === 0 ? WHITE : 'F8FAFC';
    const rem = Math.max(0, m.objectif - m.totalRealise);
    const rateColor =
      m.tauxAtteinteGlobalPct >= 100
        ? '15803D'
        : m.tauxAtteinteGlobalPct >= 50
          ? YAS_NAVY
          : m.tauxAtteinteGlobalPct >= 25
            ? 'B45309'
            : 'B91C1C';
    moduleTableRows.push([
      { text: m.code, options: { bold: true, fill: { color: bg }, color: YAS_NAVY } },
      { text: m.module, options: { fill: { color: bg }, color: YAS_DARK } },
      { text: formatNumberFR(m.objectif), options: { fill: { color: bg }, align: 'right' } },
      { text: formatNumberFR(m.realiseInterne), options: { fill: { color: bg }, align: 'right' } },
      { text: formatNumberFR(m.realiseAxu), options: { fill: { color: bg }, align: 'right' } },
      { text: formatNumberFR(m.totalRealise), options: { bold: true, fill: { color: bg }, align: 'right' } },
      { text: formatNumberFR(rem), options: { fill: { color: bg }, align: 'right' } },
      {
        text: `${formatNumberFR(m.tauxAtteinteGlobalPct, 1)} %`,
        options: { bold: true, fill: { color: bg }, align: 'right', color: rateColor },
      },
    ]);
  });

  moduleTableRows.push([
    { text: 'TOTAL', options: { bold: true, fill: { color: 'E2E8F0' }, color: YAS_DARK } },
    { text: 'Ensemble du programme HSE', options: { bold: true, fill: { color: 'E2E8F0' }, color: YAS_DARK } },
    { text: formatNumberFR(globals.objectifTotal), options: { bold: true, fill: { color: 'E2E8F0' }, align: 'right' } },
    { text: formatNumberFR(globals.realiseInterneTotal), options: { bold: true, fill: { color: 'E2E8F0' }, align: 'right' } },
    { text: formatNumberFR(globals.realiseAxuTotal), options: { bold: true, fill: { color: 'E2E8F0' }, align: 'right' } },
    { text: formatNumberFR(globals.totalRealiseComplete), options: { bold: true, fill: { color: 'E2E8F0' }, align: 'right', color: YAS_NAVY } },
    { text: formatNumberFR(remainingTarget), options: { bold: true, fill: { color: 'E2E8F0' }, align: 'right' } },
    { text: `${formatNumberFR(globals.tauxGlobalCompletePct, 1)} %`, options: { bold: true, fill: { color: 'E2E8F0' }, align: 'right', color: YAS_NAVY } },
  ]);

  slide3.addTable(moduleTableRows, {
    x: 0.5,
    y: 1.25,
    w: 12.333,
    colW: [1.0, 4.3, 1.15, 1.15, 1.15, 1.25, 1.15, 1.183],
    fontFace: 'Calibri',
    fontSize: 10,
    border: { type: 'solid', pt: 0.5, color: BORDER_HEX },
    rowH: 0.42,
    valign: 'middle',
  });

  // =========================================================
  // SLIDE 4: DYNAMIQUE MENSUELLE & COUVERTURE REGIONALE
  // =========================================================
  const slide4 = pptx.addSlide();
  addSlideHeader(
    slide4,
    `Dynamique mensuelle & couverture régionale (${year})`,
    'Évolution mensuelle des réalisations internes et synthèse de la planification régionale Madagascar',
    logoData,
    4,
    year,
  );

  // Monthly chart
  slide4.addShape('roundRect', {
    x: 0.5,
    y: 1.25,
    w: 7.4,
    h: 5.55,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 1 },
    rectRadius: 0.08,
  });
  slide4.addText('Réalisations internes & heures par mois', {
    x: 0.7,
    y: 1.4,
    w: 7.0,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 13,
    bold: true,
    color: YAS_DARK,
  });

  const monthlyChartData = [
    {
      name: 'Personnes formées (interne)',
      labels: dashboardData.monthly.map((m) => m.moisCourt),
      values: dashboardData.monthly.map((m) => m.realisationsInternes ?? 0),
    },
    {
      name: 'Volume horaire (h)',
      labels: dashboardData.monthly.map((m) => m.moisCourt),
      values: dashboardData.monthly.map((m) => m.dureeHeures ?? 0),
    },
  ];
  slide4.addChart(pptx.ChartType.bar, monthlyChartData, {
    x: 0.65,
    y: 1.8,
    w: 7.1,
    h: 4.8,
    barDir: 'col',
    barGrouping: 'clustered',
    chartColors: [YAS_NAVY, YAS_BLUE],
    showLegend: true,
    legendPos: 'b',
    catAxisLabelFontSize: 9,
    valAxisLabelFontSize: 9,
  });

  // Right card: Regional Coverage Breakdown
  slide4.addShape('roundRect', {
    x: 8.1,
    y: 1.25,
    w: 4.73,
    h: 5.55,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 1 },
    rectRadius: 0.08,
  });
  slide4.addText('Couverture régionale & déplacements', {
    x: 8.3,
    y: 1.4,
    w: 4.3,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 13,
    bold: true,
    color: YAS_DARK,
  });

  const coveredLocs = new Set([
    ...regionalCollaborators.map((c) => c.locality),
    ...regionalSessions.filter((s) => s.kind === 'formation').map((s) => s.locality),
  ]);
  const regTrainings = regionalSessions.filter((s) => s.kind === 'formation');
  const regTravels = regionalSessions.filter((s) => s.kind === 'trajet');
  const totalRegKm = regTravels.reduce((acc, s) => acc + (s.distanceKm || 0), 0);
  const totalRegHours = regTravels.reduce((acc, s) => acc + (s.travelHours || s.dureeHeures || 0), 0);

  const regionalRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Périmètre régional', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE } },
      { text: 'Suivi', options: { bold: true, fill: { color: YAS_NAVY }, color: WHITE, align: 'right' } },
    ],
    [{ text: 'Localités couvertes (sur 47)' }, { text: `${coveredLocs.size} / 47`, options: { align: 'right', bold: true, color: YAS_NAVY } }],
    [{ text: 'Collaborateurs recensés' }, { text: formatNumberFR(regionalCollaborators.length), options: { align: 'right', bold: true } }],
    [{ text: 'Vagues continuité Points de vente' }, { text: formatNumberFR(regTrainings.length), options: { align: 'right' } }],
    [{ text: 'Trajets routiers planifiés' }, { text: formatNumberFR(regTravels.length), options: { align: 'right' } }],
    [{ text: 'Distance totale estimée' }, { text: `${formatNumberFR(totalRegKm)} km`, options: { align: 'right', bold: true } }],
    [{ text: 'Temps de trajet cumulé' }, { text: `${formatNumberFR(totalRegHours, 1)} h`, options: { align: 'right' } }],
  ];
  slide4.addTable(regionalRows, {
    x: 8.3,
    y: 1.85,
    w: 4.33,
    fontFace: 'Calibri',
    fontSize: 10.5,
    border: { type: 'solid', pt: 0.5, color: 'E2E8F0' },
    rowH: 0.45,
    valign: 'middle',
  });

  const locPreviewList = Array.from(coveredLocs).slice(0, 12).join(', ') || 'Planification à lancer';
  slide4.addText(`Localités actives : ${locPreviewList}${coveredLocs.size > 12 ? '...' : ''}`, {
    x: 8.3,
    y: 5.25,
    w: 4.33,
    h: 1.3,
    fontFace: 'Calibri',
    fontSize: 10,
    color: SLATE_TEXT,
    valign: 'top',
  });

  // =========================================================
  // SLIDE 5: SYNTHESE EXECUTIVE & PRIORITES D'ACTION
  // =========================================================
  const slide5 = pptx.addSlide();
  addSlideHeader(
    slide5,
    `Synthèse managériale & recommandations (${year})`,
    'Points forts, priorités critiques et plan de rattrapage pour l’atteinte des objectifs annuels',
    logoData,
    5,
    year,
  );

  const topModules = [...dashboardData.modules]
    .sort((a, b) => b.tauxAtteinteGlobalPct - a.tauxAtteinteGlobalPct)
    .slice(0, 3);
  const laggingModules = [...dashboardData.modules]
    .filter((m) => m.objectif > 0 && m.tauxAtteinteGlobalPct < 50)
    .sort((a, b) => a.tauxAtteinteGlobalPct - b.tauxAtteinteGlobalPct)
    .slice(0, 4);

  slide5.addShape('roundRect', {
    x: 0.5,
    y: 1.25,
    w: 6.0,
    h: 5.55,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 1 },
    rectRadius: 0.08,
  });
  slide5.addShape('rect', {
    x: 0.5,
    y: 1.25,
    w: 6.0,
    h: 0.08,
    fill: { color: '15803D' },
  });
  slide5.addText('Points forts & avancement acquis', {
    x: 0.72,
    y: 1.45,
    w: 5.5,
    h: 0.35,
    fontFace: 'Calibri',
    fontSize: 14,
    bold: true,
    color: '15803D',
  });
  const strengthsText = [
    `• Taux global d’atteinte : ${formatNumberFR(globals.tauxGlobalCompletePct, 1)} % (${formatNumberFR(globals.totalRealiseComplete)} / ${formatNumberFR(globals.objectifTotal)} personnes).`,
    ...topModules.map(
      (m) =>
        `• ${m.code} (${m.module}) : ${formatNumberFR(m.tauxAtteinteGlobalPct, 1)} % (${formatNumberFR(m.totalRealise)}/${formatNumberFR(m.objectif)}).`,
    ),
    `• Partenariat AXU : ${formatNumberFR(globals.realiseAxuTotal)} personnes formées en appui opérationnel.`,
    `• Volume total réalisé : ${formatNumberFR(globals.totalHeuresMensuelles, 1)} heures de formation enregistrées.`,
  ].join('\n\n');
  slide5.addText(strengthsText, {
    x: 0.72,
    y: 1.95,
    w: 5.55,
    h: 4.6,
    fontFace: 'Calibri',
    fontSize: 11.5,
    color: YAS_DARK,
    valign: 'top',
  });

  slide5.addShape('roundRect', {
    x: 6.833,
    y: 1.25,
    w: 6.0,
    h: 5.55,
    fill: { color: WHITE },
    line: { color: BORDER_HEX, pt: 1 },
    rectRadius: 0.08,
  });
  slide5.addShape('rect', {
    x: 6.833,
    y: 1.25,
    w: 6.0,
    h: 0.08,
    fill: { color: YAS_YELLOW },
  });
  slide5.addText('Priorités & modules sous 50 % à renforcer', {
    x: 7.05,
    y: 1.45,
    w: 5.5,
    h: 0.35,
    fontFace: 'Calibri',
    fontSize: 14,
    bold: true,
    color: YAS_NAVY,
  });
  const actionText = [
    `• Reliquat global restant à déployer : ${formatNumberFR(remainingTarget)} personnes.`,
    ...(laggingModules.length > 0
      ? laggingModules.map(
          (m) =>
            `• ${m.code} (${m.module}) : ${formatNumberFR(m.tauxAtteinteGlobalPct, 1)} % — reste ${formatNumberFR(Math.max(0, m.objectif - m.totalRealise))} pers.`,
        )
      : ['• Tous les modules actifs dépassent le seuil de 50 % d’atteinte.']),
    `• Maintenir le découpage par vagues pour préserver la continuité de service des Points de vente.`,
    `• Suivre le calendrier des tournées régionales et actualiser les statuts après chaque mission.`,
  ].join('\n\n');
  slide5.addText(actionText, {
    x: 7.05,
    y: 1.95,
    w: 5.55,
    h: 4.6,
    fontFace: 'Calibri',
    fontSize: 11.5,
    color: YAS_DARK,
    valign: 'top',
  });

  const fileName = appendDownloadTimestampToFilename(
    `YAS_HSE_Tableau_de_bord_${year}.pptx`,
  );
  await pptx.writeFile({ fileName });
  return fileName;
}
