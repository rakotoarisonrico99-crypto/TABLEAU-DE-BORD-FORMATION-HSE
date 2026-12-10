import * as XLSX from 'xlsx';
import { INITIAL_SESSION_ENTRIES } from './csvSessions2026';
import type { CsvParticipantRecord } from './participantsCsv2026';
import {
  ParticipantEntry,
  REPORT_STATUS_META,
  appendDownloadTimestampToFilename,
  formatDateFR,
  formatDateTimeFR,
  formatNumberFR,
  getEntryReportStatus,
  getQuarterForMonth,
} from './hse2026Data';
import {
  evaluateParticipantCertificateEligibility,
  resolveExcelArchiveLocation,
} from '../utils/sharepointLinksImporter';

const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

type CellAlign = 'left' | 'center';

interface StyledSheetSpec {
  name: string;
  headers: string[];
  rows: (string | number)[][];
  colWidths: number[];
  colAligns: CellAlign[];
  absentsColIndex?: number;
  percentColIndex?: number;
  statusColIndex?: number;
  hasTotalRow?: boolean;
  wrapColIndex?: number;
}

const initialEntriesById = new Map<string, ParticipantEntry>(
  INITIAL_SESSION_ENTRIES.map((e) => [e.id, e]),
);

function enrichEntry(entry: ParticipantEntry): ParticipantEntry {
  const base = initialEntriesById.get(entry.id);
  if (!base) return entry;
  return {
    ...entry,
    dateFin: entry.dateFin ?? base.dateFin,
    dureeTexte: entry.dureeTexte ?? base.dureeTexte,
    moduleExcel: entry.moduleExcel ?? base.moduleExcel,
    remarqueExcel: entry.remarqueExcel ?? base.remarqueExcel,
  };
}

function getCleanModuleName(entry: ParticipantEntry): string {
  if (entry.moduleExcel) return entry.moduleExcel;
  return entry.intituleFormation.replace(/\s*\([A-Z0-9]+\)\s*$/, '').trim();
}

function formatExcelMonth(entry: ParticipantEntry, fallbackYear: number): string {
  const monthName = MONTH_NAMES[entry.moisNum - 1] ?? '';
  const year = /^\d{4}/.test(entry.dateFormation)
    ? entry.dateFormation.slice(0, 4)
    : String(fallbackYear);
  return monthName ? `${monthName} ${year}` : year;
}

function formatExcelDateRange(dateDebut: string, dateFin?: string): string {
  if (!dateFin || dateFin === dateDebut) {
    return formatDateFR(dateDebut);
  }
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateDebut);
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateFin);
  if (!m1 || !m2) {
    return `${formatDateFR(dateDebut)} - ${formatDateFR(dateFin)}`;
  }
  const [, y1, mo1, d1] = m1;
  const [, y2, mo2, d2] = m2;
  if (y1 === y2 && mo1 === mo2) {
    return `${d1}-${d2}/${mo1}/${y1}`;
  }
  if (y1 === y2) {
    return `${d1}/${mo1}-${d2}/${mo2}/${y1}`;
  }
  return `${d1}/${mo1}/${y1}-${d2}/${mo2}/${y2}`;
}

function formatExcelDuration(entry: ParticipantEntry): string {
  if (entry.dureeTexte) return entry.dureeTexte;
  if (entry.dureeHeures > 0) {
    const val = formatNumberFR(entry.dureeHeures, Number.isInteger(entry.dureeHeures) ? 0 : 1);
    return `${val} h`;
  }
  return '';
}

function getExcelRemark(entry: ParticipantEntry): string {
  if (entry.remarqueExcel !== undefined) return entry.remarqueExcel;
  return entry.note ?? '';
}

function extractAbsentIndividuals(entry: ParticipantEntry): string[] {
  const raw = getExcelRemark(entry);
  if (!raw) return ['Non renseigné'];
  const match = /Absent(?:e)?(?:s)?(?:\s*\([^)]*\)|\s+les\s+\d+\s+jours)?\s*:\s*([^.;]+)/i.exec(raw);
  if (!match) return ['Non renseigné'];
  const cleaned = match[1]
    .replace(/\s*\(voir feuille[^)]*\)/gi, '')
    .trim();
  if (!cleaned) return ['Non renseigné'];
  const parts = cleaned
    .split(/\s*,\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : ['Non renseigné'];
}

function buildStylesXml(): string {
  // Style IDs (cellXfs indices):
  // 0: Default
  // 1: Header (#0B4A5A fill, white bold, center/middle/wrap)
  // 2: Zebra Even (#F2F6FA) left wrap
  // 3: Zebra Even (#F2F6FA) center
  // 4: Zebra Even (#F2F6FA) red bold center (Absents > 0)
  // 5: Zebra Even (#F2F6FA) percent 0% center
  // 6: Zebra Odd (#FFFFFF) left wrap
  // 7: Zebra Odd (#FFFFFF) center
  // 8: Zebra Odd (#FFFFFF) red bold center (Absents > 0)
  // 9: Zebra Odd (#FFFFFF) percent 0% center
  // 10: Total (#E6EEF7) bold left
  // 11: Total (#E6EEF7) bold center
  // 12: Total (#E6EEF7) red bold center
  // 13: Total (#E6EEF7) bold percent 0% center
  // 14: Status Déjà fait / Présent (#ECFDF5 fill, #15803D bold text)
  // 15: Status En cours (#F0F9FF fill, #0369A1 bold text)
  // 16: Status En attente (#FFFBEB fill, #B45309 bold text)
  // 17: Status Clôturé (#EEF2FF fill, #4338CA bold text)
  // 18: Status Absent (#FEF2F2 fill, #B91C1C bold text)
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="8">' +
    '<font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFB91C1C"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF0B1F3A"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF15803D"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF0369A1"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFB45309"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF4338CA"/><name val="Calibri"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="11">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0B4A5A"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F6FA"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE6EEF7"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF0F9FF"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border>' +
    '<left style="thin"><color rgb="FFD9E2EC"/></left>' +
    '<right style="thin"><color rgb="FFD9E2EC"/></right>' +
    '<top style="thin"><color rgb="FFD9E2EC"/></top>' +
    '<bottom style="thin"><color rgb="FFD9E2EC"/></bottom>' +
    '<diagonal/>' +
    '</border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="19">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="9" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="9" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="9" fontId="3" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="6" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="7" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '<dxfs count="0"/>' +
    '<tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleMedium4"/>' +
    '</styleSheet>'
  );
}

function getColLetter(colIdx: number): string {
  let n = colIdx + 1;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
}

function computeStyleIndex(
  spec: StyledSheetSpec,
  rowIdx1Based: number,
  colIdx: number,
  rawVal: string | number | undefined,
): number {
  if (rowIdx1Based === 1) return 1;

  const totalRow1Based = spec.hasTotalRow ? spec.rows.length + 1 : -1;
  const isTotal = spec.hasTotalRow && rowIdx1Based === totalRow1Based;
  const isAbsentHighlight =
    spec.absentsColIndex === colIdx && typeof rawVal === 'number' && rawVal > 0;
  const isPercent = spec.percentColIndex === colIdx;
  const align = spec.colAligns[colIdx] ?? 'left';

  if (isTotal) {
    if (isAbsentHighlight) return 12;
    if (isPercent) return 13;
    return align === 'center' ? 11 : 10;
  }

  if (spec.statusColIndex === colIdx && typeof rawVal === 'string') {
    if (rawVal === 'Déjà fait' || rawVal === 'Présent') return 14;
    if (rawVal === 'En cours') return 15;
    if (rawVal === 'En attente') return 16;
    if (rawVal === 'Clôturé') return 17;
    if (rawVal === 'Absent') return 18;
  }

  // Row 2 (dataIdx 0) -> light blue-grey #F2F6FA; Row 3 (dataIdx 1) -> white #FFFFFF
  const isZebraBlue = (rowIdx1Based - 2) % 2 === 0;
  if (isZebraBlue) {
    if (isAbsentHighlight) return 4;
    if (isPercent) return 5;
    return align === 'center' ? 3 : 2;
  }
  if (isAbsentHighlight) return 8;
  if (isPercent) return 9;
  return align === 'center' ? 7 : 6;
}

function estimateRowHeight(spec: StyledSheetSpec, rowIdx1Based: number): number {
  if (rowIdx1Based === 1) return 30;
  const rowVals = spec.rows[rowIdx1Based - 2];
  if (!rowVals) return 20;
  let maxLines = 1;
  rowVals.forEach((val, colIdx) => {
    const str = String(val ?? '');
    if (!str) return;
    const width = Math.max(10, spec.colWidths[colIdx] - 2);
    const lines = Math.ceil(str.length / width);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.min(Math.max(20, maxLines * 15 + 5), 62);
}

function styleWorksheetXml(xml: string, spec: StyledSheetSpec): string {
  // 1. Freeze header row
  const frozenView =
    '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>';
  let nextXml = xml.replace(/<sheetView workbookViewId="0"\/>/, frozenView);

  // 2. Style every row and ensure all columns exist with proper style IDs and row height
  nextXml = nextXml.replace(
    /<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g,
    (_full, rowStr: string, inner: string) => {
      const rowNum = Number(rowStr);
      const ht = estimateRowHeight(spec, rowNum);

      // Parse existing <c r="A1" ...>...</c> or self-closing <c r="A1" .../>
      const cellMap = new Map<string, string>();
      const cellRegex = /<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let m: RegExpExecArray | null;
      while ((m = cellRegex.exec(inner)) !== null) {
        const ref = m[1];
        const attrs = m[2].replace(/\s+s="\d+"/, '');
        const body = m[3];
        cellMap.set(ref, body !== undefined ? `<c r="${ref}"${attrs} s="__STYLE__">${body}</c>` : `<c r="${ref}"${attrs} s="__STYLE__"/>`);
      }

      const rowData = rowNum === 1 ? spec.headers : (spec.rows[rowNum - 2] ?? []);
      const rebuiltCells: string[] = [];
      for (let colIdx = 0; colIdx < spec.headers.length; colIdx++) {
        const ref = `${getColLetter(colIdx)}${rowNum}`;
        const styleId = computeStyleIndex(spec, rowNum, colIdx, rowData[colIdx]);
        const existing = cellMap.get(ref);
        if (existing) {
          rebuiltCells.push(existing.replace('s="__STYLE__"', `s="${styleId}"`));
        } else {
          rebuiltCells.push(`<c r="${ref}" s="${styleId}"/>`);
        }
      }

      return `<row r="${rowNum}" ht="${ht}" customHeight="1">${rebuiltCells.join('')}</row>`;
    },
  );

  return nextXml;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function triggerExcelBlobDownload(blob: Blob, downloadFileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = downloadFileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildStyledWorkbookResult(
  filename: string,
  specs: StyledSheetSpec[],
  activeTabIndex = 0,
  preserveExactFilename = false,
): {
  blob: Blob;
  uint8Array: Uint8Array;
  base64: string;
  downloadFileName: string;
} {
  const wb = XLSX.utils.book_new();

  specs.forEach((spec) => {
    const aoa = [spec.headers, ...spec.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = spec.colWidths.map((wch) => ({ wch }));
    const filterLastRow = spec.hasTotalRow ? Math.max(1, spec.rows.length) : spec.rows.length + 1;
    const lastCol = getColLetter(spec.headers.length - 1);
    ws['!autofilter'] = { ref: `A1:${lastCol}${filterLastRow}` };

    const safeName = spec.name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ');
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });

  const baseRaw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  const baseBytes = baseRaw instanceof Uint8Array ? baseRaw : new Uint8Array(baseRaw);
  const cfb = XLSX.CFB.read(baseBytes, { type: 'array' });
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  // Replace xl/styles.xml
  const stylesEntry = XLSX.CFB.find(cfb, 'Root Entry/xl/styles.xml');
  if (stylesEntry) {
    const stylesBytes = encoder.encode(buildStylesXml());
    stylesEntry.content = stylesBytes;
    stylesEntry.size = stylesBytes.length;
  }

  // Set active tab in xl/workbook.xml
  const wbEntry = XLSX.CFB.find(cfb, 'Root Entry/xl/workbook.xml');
  if (wbEntry) {
    const wbXml = decoder.decode(new Uint8Array(wbEntry.content as Uint8Array));
    const updatedWbXml = wbXml.includes('<bookViews>')
      ? wbXml.replace(/activeTab="\d+"/, `activeTab="${activeTabIndex}"`)
      : wbXml.replace(
          '<sheets>',
          `<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="14000" activeTab="${activeTabIndex}"/></bookViews><sheets>`,
        );
    const wbBytes = encoder.encode(updatedWbXml);
    wbEntry.content = wbBytes;
    wbEntry.size = wbBytes.length;
  }

  // Style each worksheet
  specs.forEach((spec, idx) => {
    const sheetEntry = XLSX.CFB.find(cfb, `Root Entry/xl/worksheets/sheet${idx + 1}.xml`);
    if (sheetEntry) {
      const sheetXml = decoder.decode(new Uint8Array(sheetEntry.content as Uint8Array));
      const styledXml = styleWorksheetXml(sheetXml, spec);
      const sheetBytes = encoder.encode(styledXml);
      sheetEntry.content = sheetBytes;
      sheetEntry.size = sheetBytes.length;
    }
  });

  const outRaw = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }) as ArrayBuffer | Uint8Array;
  const outBytes = outRaw instanceof Uint8Array ? outRaw : new Uint8Array(outRaw);
  const blob = new Blob([outBytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const downloadFileName = preserveExactFilename
    ? filename
    : appendDownloadTimestampToFilename(filename);

  return {
    blob,
    uint8Array: outBytes,
    base64: uint8ArrayToBase64(outBytes),
    downloadFileName,
  };
}

function downloadStyledWorkbook(
  filename: string,
  specs: StyledSheetSpec[],
  activeTabIndex = 0,
): void {
  const result = buildStyledWorkbookResult(filename, specs, activeTabIndex, false);
  triggerExcelBlobDownload(result.blob, result.downloadFileName);
}

export function downloadHistoryExcel(rawEntries: ParticipantEntry[], year: number): void {
  const enriched = rawEntries.map(enrichEntry);

  // Sort chronologically ascending (Février 2026 -> Octobre 2026) like the reference Excel template
  const sorted = [...enriched].sort((a, b) => {
    const cmpDate = a.dateFormation.localeCompare(b.dateFormation);
    if (cmpDate !== 0) return cmpDate;
    return a.id.localeCompare(b.id);
  });

  // 1. Sheet: Synthèse globale (by module)
  const moduleAgg = new Map<
    string,
    { sessions: number; heures: number; inscrits: number; presents: number; absents: number }
  >();
  sorted.forEach((e) => {
    const label = getCleanModuleName(e);
    const cur = moduleAgg.get(label) ?? {
      sessions: 0,
      heures: 0,
      inscrits: 0,
      presents: 0,
      absents: 0,
    };
    cur.sessions += 1;
    cur.heures = Math.round((cur.heures + e.dureeHeures) * 10) / 10;
    cur.presents += e.participants;
    cur.absents += e.absentCount;
    cur.inscrits += e.participants + e.absentCount;
    moduleAgg.set(label, cur);
  });

  const globalRows: (string | number)[][] = Array.from(moduleAgg.entries())
    .sort((a, b) => b[1].presents - a[1].presents)
    .map(([modName, stats]) => [
      modName,
      stats.sessions,
      stats.heures,
      stats.inscrits,
      stats.presents,
      stats.absents,
      stats.inscrits > 0 ? stats.presents / stats.inscrits : 1,
    ]);

  const totalSessions = sorted.length;
  const totalHeures = Math.round(sorted.reduce((acc, e) => acc + e.dureeHeures, 0) * 10) / 10;
  const totalPresents = sorted.reduce((acc, e) => acc + e.participants, 0);
  const totalAbsents = sorted.reduce((acc, e) => acc + e.absentCount, 0);
  const totalInscrits = totalPresents + totalAbsents;

  if (globalRows.length > 0) {
    globalRows.push([
      'Total général',
      totalSessions,
      totalHeures,
      totalInscrits,
      totalPresents,
      totalAbsents,
      totalInscrits > 0 ? totalPresents / totalInscrits : 1,
    ]);
  }

  const syntheseGlobaleSpec: StyledSheetSpec = {
    name: 'Synthèse globale',
    headers: [
      'Module de formation',
      'Sessions',
      'Volume horaire (h)',
      'Nombre de participants',
      'Présents',
      'Absents',
      'Taux de présence',
    ],
    rows: globalRows,
    colWidths: [38, 12, 20, 22, 12, 12, 18],
    colAligns: ['left', 'center', 'center', 'center', 'center', 'center', 'center'],
    absentsColIndex: 5,
    percentColIndex: 6,
    hasTotalRow: globalRows.length > 0,
  };

  // 2. Sheet: Synthèse par mois
  const monthAgg = new Map<
    number,
    { sessions: number; heures: number; inscrits: number; presents: number; absents: number }
  >();
  sorted.forEach((e) => {
    const cur = monthAgg.get(e.moisNum) ?? {
      sessions: 0,
      heures: 0,
      inscrits: 0,
      presents: 0,
      absents: 0,
    };
    cur.sessions += 1;
    cur.heures = Math.round((cur.heures + e.dureeHeures) * 10) / 10;
    cur.presents += e.participants;
    cur.absents += e.absentCount;
    cur.inscrits += e.participants + e.absentCount;
    monthAgg.set(e.moisNum, cur);
  });

  const monthRows: (string | number)[][] = Array.from(monthAgg.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([mNum, stats]) => [
      `${MONTH_NAMES[mNum - 1] ?? `Mois ${mNum}`} ${year}`,
      getQuarterForMonth(mNum),
      stats.sessions,
      stats.heures,
      stats.inscrits,
      stats.presents,
      stats.absents,
      stats.inscrits > 0 ? stats.presents / stats.inscrits : 1,
    ]);

  if (monthRows.length > 0) {
    monthRows.push([
      `Total ${year}`,
      '',
      totalSessions,
      totalHeures,
      totalInscrits,
      totalPresents,
      totalAbsents,
      totalInscrits > 0 ? totalPresents / totalInscrits : 1,
    ]);
  }

  const syntheseMoisSpec: StyledSheetSpec = {
    name: 'Synthèse par mois',
    headers: [
      'Mois',
      'Trimestre',
      'Sessions',
      'Volume horaire (h)',
      'Nombre de participants',
      'Présents',
      'Absents',
      'Taux de présence',
    ],
    rows: monthRows,
    colWidths: [18, 12, 12, 20, 22, 12, 12, 18],
    colAligns: ['left', 'center', 'center', 'center', 'center', 'center', 'center', 'center'],
    absentsColIndex: 6,
    percentColIndex: 7,
    hasTotalRow: monthRows.length > 0,
  };

  // 3. Sheet: Détail consolidé (exact model from reference image + Réalisé par + Status)
  const detailRows: (string | number)[][] = sorted.map((e) => {
    const nbParticipants = e.participants + e.absentCount;
    const tauxPresence = nbParticipants > 0 ? e.participants / nbParticipants : 1;
    const statusLabel = REPORT_STATUS_META[getEntryReportStatus(e)].label;
    const realisateur = e.type === 'interne' ? 'INTERNE' : 'AXU';
    return [
      formatExcelMonth(e, year),
      getCleanModuleName(e),
      realisateur,
      formatExcelDateRange(e.dateFormation, e.dateFin),
      e.lieuFormation ?? '',
      formatExcelDuration(e),
      nbParticipants,
      e.participants,
      e.absentCount,
      tauxPresence,
      statusLabel,
      getExcelRemark(e),
      e.responsableIntegration || 'RAKOTOARISON Rico',
      e.insertedAt || formatDateTimeFR(e.createdAt),
    ];
  });

  const detailConsolideSpec: StyledSheetSpec = {
    name: 'Détail consolidé',
    headers: [
      'Mois',
      'Module de formation',
      'Réalisé par',
      'Date de formation',
      'Lieu',
      'Durée',
      'Nombre de participants',
      'Présents',
      'Absents',
      'Taux de présence',
      'Status',
      'Remarques',
      "Responsable de l'intégration",
      "Date et heure d'insertion",
    ],
    rows: detailRows,
    colWidths: [16, 34, 14, 17, 28, 16, 17, 11, 11, 15, 15, 58, 26, 20],
    colAligns: [
      'left',
      'left',
      'center',
      'center',
      'left',
      'center',
      'center',
      'center',
      'center',
      'center',
      'center',
      'left',
      'left',
      'center',
    ],
    absentsColIndex: 8,
    percentColIndex: 9,
    statusColIndex: 10,
    hasTotalRow: false,
    wrapColIndex: 11,
  };

  // 4. Sheet: Liste des absents
  const absentRows: (string | number)[][] = [];
  sorted
    .filter((e) => e.absentCount > 0)
    .forEach((e) => {
      const individuals = extractAbsentIndividuals(e);
      const nbParticipants = e.participants + e.absentCount;
      const tauxPresence = nbParticipants > 0 ? e.participants / nbParticipants : 1;
      const statusLabel = REPORT_STATUS_META[getEntryReportStatus(e)].label;
      const realisateur = e.type === 'interne' ? 'INTERNE' : 'AXU';
      individuals.forEach((person) => {
        absentRows.push([
          formatExcelMonth(e, year),
          getCleanModuleName(e),
          realisateur,
          formatExcelDateRange(e.dateFormation, e.dateFin),
          e.lieuFormation ?? '',
          person,
          e.absentCount,
          tauxPresence,
          statusLabel,
          getExcelRemark(e),
        ]);
      });
    });

  const listeAbsentsSpec: StyledSheetSpec = {
    name: 'Liste des absents',
    headers: [
      'Mois',
      'Module de formation',
      'Réalisé par',
      'Date de formation',
      'Lieu',
      'Participant absent',
      'Absents (session)',
      'Taux de présence',
      'Status',
      'Remarques',
    ],
    rows: absentRows,
    colWidths: [16, 32, 14, 17, 26, 36, 17, 15, 15, 52],
    colAligns: [
      'left',
      'left',
      'center',
      'center',
      'left',
      'left',
      'center',
      'center',
      'center',
      'left',
    ],
    absentsColIndex: 6,
    percentColIndex: 7,
    statusColIndex: 8,
    hasTotalRow: false,
  };

  downloadStyledWorkbook(
    `hse_${year}_historique_ajouts.xlsx`,
    [syntheseGlobaleSpec, syntheseMoisSpec, detailConsolideSpec, listeAbsentsSpec],
    2, // Open directly on "Détail consolidé" just like the reference image
  );
}

function formatParticipantDateRange(dateDebut: string, dateFin?: string): string {
  if (!dateFin || dateFin === dateDebut) return dateDebut;
  const m1 = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateDebut);
  const m2 = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateFin);
  if (m1 && m2) {
    if (m1[3] === m2[3] && m1[2] === m2[2]) {
      return `${m1[1]}-${m2[1]}/${m1[2]}/${m1[3]}`;
    }
    if (m1[3] === m2[3]) {
      return `${m1[1]}/${m1[2]}-${m2[1]}/${m2[2]}/${m1[3]}`;
    }
  }
  return `${dateDebut} - ${dateFin}`;
}

export interface ParticipantsExcelPayload {
  fileName: string;
  subFolder: string;
  relativePath: string;
  blob: Blob;
  uint8Array: Uint8Array;
  base64: string;
  presentCount: number;
  eligibleCount: number;
}

function buildParticipantsDirectorySpecs(
  records: CsvParticipantRecord[],
  year: number,
  minAverageThresholdPct = 75,
): {
  specs: StyledSheetSpec[];
  presentCount: number;
  eligibleCount: number;
} {
  // 1. Sheet: Synthèse par module
  const moduleAgg = new Map<
    string,
    { sessions: Set<string>; total: number; presents: number; absents: number }
  >();
  records.forEach((r) => {
    const label = r.module || 'Non précisé';
    const cur = moduleAgg.get(label) ?? {
      sessions: new Set<string>(),
      total: 0,
      presents: 0,
      absents: 0,
    };
    cur.sessions.add(r.idSession);
    cur.total += 1;
    if (r.statutGlobal === 'Présent') cur.presents += 1;
    else if (r.statutGlobal === 'Absent') cur.absents += 1;
    moduleAgg.set(label, cur);
  });

  const allSessions = new Set(records.map((r) => r.idSession));
  const totalParticipations = records.length;
  const totalPresents = records.filter((r) => r.statutGlobal === 'Présent').length;
  const totalAbsents = records.filter((r) => r.statutGlobal === 'Absent').length;
  const eligibleCount = records.filter(
    (r) => evaluateParticipantCertificateEligibility(r, minAverageThresholdPct).eligible,
  ).length;

  const moduleRows: (string | number)[][] = Array.from(moduleAgg.entries())
    .sort((a, b) => b[1].presents - a[1].presents)
    .map(([modName, stats]) => [
      modName,
      stats.sessions.size,
      stats.total,
      stats.presents,
      stats.absents,
      stats.total > 0 ? stats.presents / stats.total : 1,
    ]);

  if (moduleRows.length > 0) {
    moduleRows.push([
      'Total général',
      allSessions.size,
      totalParticipations,
      totalPresents,
      totalAbsents,
      totalParticipations > 0 ? totalPresents / totalParticipations : 1,
    ]);
  }

  const syntheseModulesSpec: StyledSheetSpec = {
    name: 'Synthèse globale',
    headers: [
      'Module de formation',
      'Sessions',
      'Nombre de participants',
      'Présents',
      'Absents',
      'Taux de présence',
    ],
    rows: moduleRows,
    colWidths: [38, 12, 22, 12, 12, 18],
    colAligns: ['left', 'center', 'center', 'center', 'center', 'center'],
    absentsColIndex: 4,
    percentColIndex: 5,
    hasTotalRow: moduleRows.length > 0,
  };

  // 2. Sheet: Synthèse par mois
  const monthAgg = new Map<
    number,
    { sessions: Set<string>; total: number; presents: number; absents: number }
  >();
  records.forEach((r) => {
    const cur = monthAgg.get(r.moisNum) ?? {
      sessions: new Set<string>(),
      total: 0,
      presents: 0,
      absents: 0,
    };
    cur.sessions.add(r.idSession);
    cur.total += 1;
    if (r.statutGlobal === 'Présent') cur.presents += 1;
    else if (r.statutGlobal === 'Absent') cur.absents += 1;
    monthAgg.set(r.moisNum, cur);
  });

  const monthRows: (string | number)[][] = Array.from(monthAgg.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([mNum, stats]) => [
      `${MONTH_NAMES[mNum - 1] ?? `Mois ${mNum}`} ${year}`,
      getQuarterForMonth(mNum),
      stats.sessions.size,
      stats.total,
      stats.presents,
      stats.absents,
      stats.total > 0 ? stats.presents / stats.total : 1,
    ]);

  if (monthRows.length > 0) {
    monthRows.push([
      `Total ${year}`,
      '',
      allSessions.size,
      totalParticipations,
      totalPresents,
      totalAbsents,
      totalParticipations > 0 ? totalPresents / totalParticipations : 1,
    ]);
  }

  const syntheseMoisSpec: StyledSheetSpec = {
    name: 'Synthèse par mois',
    headers: [
      'Mois',
      'Trimestre',
      'Sessions',
      'Nombre de participants',
      'Présents',
      'Absents',
      'Taux de présence',
    ],
    rows: monthRows,
    colWidths: [18, 12, 12, 22, 12, 12, 18],
    colAligns: ['left', 'center', 'center', 'center', 'center', 'center', 'center'],
    absentsColIndex: 5,
    percentColIndex: 6,
    hasTotalRow: monthRows.length > 0,
  };

  // 3. Sheet: Liste des participants (active tab, exact same header & zebra color palette)
  const hasAnyEvaluation = records.some(
    (r) =>
      typeof r.moyenne === 'number' ||
      r.noteInitiale !== undefined ||
      r.noteFinale !== undefined ||
      Boolean(r.resultatEvaluation),
  );

  const participantRows: (string | number)[][] = records.map((r) => {
    const monthLabel = `${MONTH_NAMES[r.moisNum - 1] ?? r.mois} ${year}`;
    const baseCols: (string | number)[] = [
      r.idSession,
      monthLabel,
      formatParticipantDateRange(r.dateDebut, r.dateFin),
      r.module,
      r.lieu || '—',
      r.matricule || '—',
      r.nomPrenoms,
      r.fonction || '—',
      r.presenceJour1 || '—',
      r.presenceJour2 || '—',
      r.statutGlobal,
    ];
    if (!hasAnyEvaluation) return baseCols;
    const elig = evaluateParticipantCertificateEligibility(r, minAverageThresholdPct);
    const moyenneText =
      typeof r.moyenne === 'number'
        ? r.noteMax
          ? `${r.moyenne}/${r.noteMax}`
          : `${r.moyenne}%`
        : '—';
    const seuilText =
      typeof r.seuilMinimum === 'number'
        ? r.noteMax
          ? `${r.seuilMinimum}/${r.noteMax}`
          : `${r.seuilMinimum}%`
        : `${minAverageThresholdPct}%`;
    return [
      ...baseCols,
      r.noteInitiale ?? '—',
      r.noteFinale ?? '—',
      moyenneText,
      seuilText,
      r.resultatEvaluation || elig.badgeLabel,
    ];
  });

  const listeParticipantsSpec: StyledSheetSpec = {
    name: 'Liste des participants',
    headers: hasAnyEvaluation
      ? [
          'Session',
          'Mois',
          'Date de formation',
          'Module de formation',
          'Lieu',
          'Matricule',
          'Nom & Prénoms',
          'Poste / Fonction',
          'Présence J1',
          'Présence J2',
          'Statut',
          'Note initiale',
          'Note finale',
          'Moyenne',
          'Seuil requis',
          'Résultat évaluation',
        ]
      : [
          'Session',
          'Mois',
          'Date de formation',
          'Module de formation',
          'Lieu',
          'Matricule',
          'Nom & Prénoms',
          'Poste / Fonction',
          'Présence J1',
          'Présence J2',
          'Statut',
        ],
    rows: participantRows,
    colWidths: hasAnyEvaluation
      ? [11, 16, 17, 32, 28, 13, 34, 32, 13, 13, 14, 14, 14, 14, 14, 22]
      : [11, 16, 17, 32, 28, 13, 34, 32, 13, 13, 14],
    colAligns: hasAnyEvaluation
      ? [
          'center',
          'left',
          'center',
          'left',
          'left',
          'center',
          'left',
          'left',
          'center',
          'center',
          'center',
          'center',
          'center',
          'center',
          'center',
          'center',
        ]
      : [
          'center',
          'left',
          'center',
          'left',
          'left',
          'center',
          'left',
          'left',
          'center',
          'center',
          'center',
        ],
    statusColIndex: 10,
    hasTotalRow: false,
  };

  // 4. Sheet: Liste des absents
  const absentParticipantRows: (string | number)[][] = records
    .filter((r) => r.statutGlobal === 'Absent')
    .map((r) => {
      const monthLabel = `${MONTH_NAMES[r.moisNum - 1] ?? r.mois} ${year}`;
      return [
        r.idSession,
        monthLabel,
        formatParticipantDateRange(r.dateDebut, r.dateFin),
        r.module,
        r.lieu || '—',
        r.matricule || '—',
        r.nomPrenoms,
        r.fonction || '—',
        r.statutGlobal,
      ];
    });

  const listeAbsentsSpec: StyledSheetSpec = {
    name: 'Liste des absents',
    headers: [
      'Session',
      'Mois',
      'Date de formation',
      'Module de formation',
      'Lieu',
      'Matricule',
      'Nom & Prénoms',
      'Poste / Fonction',
      'Statut',
    ],
    rows: absentParticipantRows,
    colWidths: [11, 16, 17, 32, 28, 13, 34, 32, 14],
    colAligns: [
      'center',
      'left',
      'center',
      'left',
      'left',
      'center',
      'left',
      'left',
      'center',
    ],
    statusColIndex: 8,
    hasTotalRow: false,
  };

  return {
    specs: [syntheseModulesSpec, syntheseMoisSpec, listeParticipantsSpec, listeAbsentsSpec],
    presentCount: totalPresents,
    eligibleCount,
  };
}

export function buildParticipantsDirectoryExcelPayload(
  records: CsvParticipantRecord[],
  year: number,
  filenameSlug = 'tous_mois',
  options?: {
    formationLabel?: string;
    organizeByFormationYear?: boolean;
    minAverageThresholdPct?: number;
  },
): ParticipantsExcelPayload {
  const distinctModules = Array.from(
    new Set(records.map((r) => (r.module || '').trim()).filter(Boolean)),
  );
  const resolvedFormation =
    options?.formationLabel ||
    (distinctModules.length === 1 ? distinctModules[0] : filenameSlug || 'GLOBAL');

  const location = resolveExcelArchiveLocation({
    year,
    formation: resolvedFormation,
    slug: filenameSlug,
    organizeByFormationYear: options?.organizeByFormationYear !== false,
  });

  const { specs, presentCount, eligibleCount } = buildParticipantsDirectorySpecs(
    records,
    year,
    options?.minAverageThresholdPct ?? 75,
  );
  const built = buildStyledWorkbookResult(location.fileName, specs, 2, true);

  return {
    fileName: location.fileName,
    subFolder: location.subFolder,
    relativePath: location.relativePath,
    blob: built.blob,
    uint8Array: built.uint8Array,
    base64: built.base64,
    presentCount,
    eligibleCount,
  };
}

export function downloadParticipantsDirectoryExcel(
  records: CsvParticipantRecord[],
  year: number,
  filenameSlug = 'tous_mois',
): void {
  const { specs } = buildParticipantsDirectorySpecs(records, year, 75);
  downloadStyledWorkbook(
    `hse_${year}_participants_${filenameSlug}.xlsx`,
    specs,
    2, // Open directly on "Liste des participants"
  );
}
