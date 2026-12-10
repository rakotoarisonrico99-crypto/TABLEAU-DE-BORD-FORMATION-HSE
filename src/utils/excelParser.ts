import * as XLSX from 'xlsx';
import { ParticipantAttendance, SatisfactionParticipant } from '../types/report';
import { expandFonctionAbbreviation } from './fonctionFormatter';

export type AttendanceStatus = 'Present' | 'Absent' | 'Retard' | 'Excusé';

export interface ColumnMapping {
  nomColumn?: string;
  matriculeColumn?: string;
  criterionColumns?: Record<string, string>;
  pointsFortsColumn?: string;
  suggestionsColumn?: string;
  nom?: string;
  pointsForts?: string;
  suggestions?: string;
  [key: string]: any;
}

export interface ExtractedParticipantInfo {
  matricule: string;
  nom: string;
  fonction: string;
}

export interface ParsedExcelSatisfaction {
  rows: SatisfactionParticipant[];
  extractedParticipants?: ExtractedParticipantInfo[];
  totalForms: number;
  tauxGlobal: number;
  pointsFortsList: string[];
  suggestionsList: string[];
  averagePerCriterion: Record<string, number>;
  columnMapping: ColumnMapping;
  availableColumns: string[];
  sampleColumnValues?: Record<string, string>;
  unmappedColumns: string[];
}

export interface AttendanceColumnMapping {
  matriculeIndex?: number;
  nomIndex?: number;
  prenomIndex?: number;
  fullNameIndex?: number;
  companyIndex?: number;
  fonctionIndex?: number;
  scoreColumnIndex?: number;
  trainingDateColumnIndex?: number;
  attendanceDateIndices?: number[];
  matricule?: string;
  nom?: string;
  prenom?: string;
  fonction?: string;
  [key: string]: any;
}

export interface ParsedExcelAttendance {
  participants: ParticipantAttendance[];
  unmappedColumns: string[];
  parsedScores?: Record<string, string>;
  availableColumns: string[];
  columnMapping: AttendanceColumnMapping;
  datesAssiduiteList: string[];
}

export const CRITERIA_DEFINITIONS: { id: string; label: string; category: string }[] = [
  { id: 'objectifs_clairs', label: 'Les objectifs de la formation étaient clairement définis', category: 'Contenu' },
  { id: 'programme_respecte', label: 'Le programme annoncé a été respecté', category: 'Contenu' },
  { id: 'rythme_adapte', label: 'Le rythme de la formation était adapté', category: 'Pedagogie' },
  { id: 'equilibre_theorie_pratique', label: 'L\'équilibre entre théorie et pratique était satisfaisant', category: 'Pedagogie' },
  { id: 'reponses_questions', label: 'Le formateur a répondu de manière claire aux questions', category: 'Formateur' },
  { id: 'maitrise_sujet', label: 'Le formateur maitrisait parfaitement le sujet', category: 'Formateur' },
  { id: 'supports_qualite', label: 'Les supports pédagogiques étaient de qualité', category: 'Moyens' },
  { id: 'locaux_equipements', label: 'Les locaux et équipements étaient adaptés', category: 'Moyens' },
  { id: 'utilite_professionnelle', label: 'La formation sera utile dans mon activité professionnelle', category: 'Global' },
  { id: 'recommandation', label: 'Je recommanderais cette formation', category: 'Global' },
];

function normalizeString(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function cleanHeaderForMatch(str: string): string {
  return normalizeString(str)
    .replace(/[()[\]{}'’"]/g, '')
    .replace(/[°º]/g, 'o ')
    .replace(/&/g, ' ')
    .replace(/[_/\\|.,;:-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isExplicitMatriculeHeader(cleaned: string): boolean {
  if (!cleaned) return false;
  if (/\bmatricule\b/.test(cleaned)) return true;
  if (/\b(mat|mle)\b/.test(cleaned)) return true;
  if (
    /\b(employee\s*id|staff\s*id|worker\s*id|user\s*id|id\s*employe|id\s*salarie|id\s*agent|id\s*participant|id\s*stagiaire|code\s*agent|code\s*employe|code\s*salarie|code\s*personnel|code\s*participant|num\s*employe|numero\s*employe|numero\s*agent|badge|no\s*badge|numero\s*badge)\b/.test(
      cleaned
    )
  ) {
    return true;
  }
  if (/^(id|code|no\s*id|num\s*id|numero\s*id)$/.test(cleaned)) return true;
  return false;
}

function isPrimaryFonctionHeader(cleaned: string): boolean {
  if (!cleaned) return false;
  return (
    /\bfonctions?\b/.test(cleaned) ||
    /\bpostes?\b/.test(cleaned) ||
    /\bmetiers?\b/.test(cleaned) ||
    /\bemplois?\b/.test(cleaned) ||
    /\bqualifications?\b/.test(cleaned) ||
    /\bprofessions?\b/.test(cleaned) ||
    /\boccupations?\b/.test(cleaned) ||
    /\bjob(\s+title)?\b/.test(cleaned) ||
    /\btitre(\s+du\s+poste|\s+de\s+poste)?\b/.test(cleaned) ||
    /\b(role|position)\b/.test(cleaned)
  );
}

function isSecondaryFonctionHeader(cleaned: string): boolean {
  if (!cleaned) return false;
  return /\b(service|departement|direction|unite|equipe|affectation|profil|categorie|grade)\b/.test(
    cleaned
  );
}

function isFullNameHeader(cleaned: string): boolean {
  if (!cleaned) return false;
  if (/\bnoms?\b/.test(cleaned) && /\bprenoms?\b/.test(cleaned)) return true;
  if (/\b(nom complet|full\s*name|fullname|identite)\b/.test(cleaned)) return true;
  if (
    /\b(participants?|stagiaires?|apprenants?|beneficiaires?|collaborateurs?|candidats?|agents?|employes?|salaries?|membres?)\b/.test(
      cleaned
    ) &&
    !/\b(matricule|id|code|nombre|nb|total|taux|note|score|signature|emargement|fonction|poste)\b/.test(
      cleaned
    )
  ) {
    return true;
  }
  return false;
}

function isLastNameHeader(cleaned: string): boolean {
  return /^(noms?|nom de famille|last\s*name|lastname|surname)$/.test(cleaned);
}

function isFirstNameHeader(cleaned: string): boolean {
  return /^(prenoms?|first\s*name|firstname|given\s*name)$/.test(cleaned);
}

function columnValuesLookLikeMatricules(dataRows: any[][], colIdx: number): boolean {
  const samples = dataRows
    .map((r) => (Array.isArray(r) ? r[colIdx] : undefined))
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .slice(0, 12)
    .map((v) => String(v).trim());

  if (samples.length === 0) return false;

  // Check if values are just a sequential row counter 1, 2, 3...
  const isSequentialCounter = samples.every((val, idx) => val === String(idx + 1));
  if (isSequentialCounter) return false;

  return samples.some(
    (val) =>
      /[a-zA-Z]/.test(val) ||
      /^0\d+/.test(val) ||
      /^\d{3,}$/.test(val) ||
      /[-_/]/.test(val)
  );
}

interface DetectedParticipantColumns {
  matriculeIndex: number;
  nomIndex: number;
  prenomIndex: number;
  fullNameIndex: number;
  fonctionIndex: number;
  companyIndex: number;
}

function detectParticipantColumns(
  headers: string[],
  dataRows: any[][]
): DetectedParticipantColumns {
  let matriculeIndex = -1;
  let fallbackNumeroIndex = -1;
  let nomIndex = -1;
  let prenomIndex = -1;
  let fullNameIndex = -1;
  let primaryFonctionIndex = -1;
  let secondaryFonctionIndex = -1;
  let companyIndex = -1;

  headers.forEach((h, idx) => {
    if (!h) return;
    const cleaned = cleanHeaderForMatch(h);
    if (!cleaned) return;

    if (matriculeIndex === -1 && isExplicitMatriculeHeader(cleaned)) {
      matriculeIndex = idx;
      return;
    }

    if (fallbackNumeroIndex === -1 && /^(no|num|numero)$/.test(cleaned)) {
      fallbackNumeroIndex = idx;
    }

    if (primaryFonctionIndex === -1 && isPrimaryFonctionHeader(cleaned)) {
      primaryFonctionIndex = idx;
      return;
    }

    if (fullNameIndex === -1 && isFullNameHeader(cleaned)) {
      fullNameIndex = idx;
      return;
    }

    if (nomIndex === -1 && isLastNameHeader(cleaned)) {
      nomIndex = idx;
      return;
    }

    if (prenomIndex === -1 && isFirstNameHeader(cleaned)) {
      prenomIndex = idx;
      return;
    }

    if (secondaryFonctionIndex === -1 && isSecondaryFonctionHeader(cleaned)) {
      secondaryFonctionIndex = idx;
      return;
    }

    if (
      companyIndex === -1 &&
      /\b(societe|entreprise|company|organisme|etablissement)\b/.test(cleaned)
    ) {
      companyIndex = idx;
    }
  });

  if (
    matriculeIndex === -1 &&
    fallbackNumeroIndex !== -1 &&
    columnValuesLookLikeMatricules(dataRows, fallbackNumeroIndex)
  ) {
    matriculeIndex = fallbackNumeroIndex;
  }

  const fonctionIndex =
    primaryFonctionIndex !== -1 ? primaryFonctionIndex : secondaryFonctionIndex;

  return {
    matriculeIndex,
    nomIndex,
    prenomIndex,
    fullNameIndex,
    fonctionIndex,
    companyIndex,
  };
}

function extractRowParticipantIdentity(
  row: any[],
  cols: Pick<
    DetectedParticipantColumns,
    'matriculeIndex' | 'nomIndex' | 'prenomIndex' | 'fullNameIndex' | 'fonctionIndex' | 'companyIndex'
  >
): ExtractedParticipantInfo {
  const matricule =
    cols.matriculeIndex >= 0 &&
    row[cols.matriculeIndex] !== undefined &&
    row[cols.matriculeIndex] !== null
      ? String(row[cols.matriculeIndex]).trim()
      : '';

  let nom = '';
  if (cols.fullNameIndex >= 0 && row[cols.fullNameIndex] !== undefined && row[cols.fullNameIndex] !== null) {
    nom = String(row[cols.fullNameIndex]).replace(/\s+/g, ' ').trim();
  } else {
    const rawNom =
      cols.nomIndex >= 0 && row[cols.nomIndex] !== undefined && row[cols.nomIndex] !== null
        ? String(row[cols.nomIndex]).trim()
        : '';
    const rawPrenom =
      cols.prenomIndex >= 0 && row[cols.prenomIndex] !== undefined && row[cols.prenomIndex] !== null
        ? String(row[cols.prenomIndex]).trim()
        : '';

    if (rawNom && rawPrenom) {
      nom =
        cols.prenomIndex < cols.nomIndex
          ? `${rawPrenom} ${rawNom}`.replace(/\s+/g, ' ').trim()
          : `${rawNom} ${rawPrenom}`.replace(/\s+/g, ' ').trim();
    } else {
      nom = (rawNom || rawPrenom).replace(/\s+/g, ' ').trim();
    }
  }

  const rawFonction =
    cols.fonctionIndex >= 0 &&
    row[cols.fonctionIndex] !== undefined &&
    row[cols.fonctionIndex] !== null
      ? String(row[cols.fonctionIndex]).trim()
      : '';
  const rawCompany =
    cols.companyIndex >= 0 &&
    row[cols.companyIndex] !== undefined &&
    row[cols.companyIndex] !== null
      ? String(row[cols.companyIndex]).trim()
      : '';

  return {
    matricule,
    nom,
    fonction: expandFonctionAbbreviation(rawFonction || rawCompany || ''),
  };
}

function findHeaderRowIndex(matrix: any[][]): number {
  let bestRowIdx = -1;
  let bestKeywordScore = 0;

  const limit = Math.min(25, matrix.length);
  for (let r = 0; r < limit; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;

    let keywordScore = 0;
    let nonEmptyTextCells = 0;

    for (const cell of row) {
      if (typeof cell !== 'string') continue;
      const trimmed = cell.trim();
      if (!trimmed) continue;
      nonEmptyTextCells++;

      const cleaned = cleanHeaderForMatch(trimmed);
      if (
        isExplicitMatriculeHeader(cleaned) ||
        isPrimaryFonctionHeader(cleaned) ||
        isSecondaryFonctionHeader(cleaned) ||
        isFullNameHeader(cleaned) ||
        isLastNameHeader(cleaned) ||
        isFirstNameHeader(cleaned) ||
        /\b(emargement|presence|satisfaction|critere|points forts|suggestions)\b/.test(
          cleaned
        )
      ) {
        keywordScore += 3;
      }
    }

    const totalScore = keywordScore + Math.min(nonEmptyTextCells, 6) * 0.2;
    if (keywordScore >= 3 && totalScore > bestKeywordScore) {
      bestKeywordScore = totalScore;
      bestRowIdx = r;
    }
  }

  if (bestRowIdx !== -1) {
    return bestRowIdx;
  }

  for (let r = 0; r < Math.min(15, matrix.length); r++) {
    const row = matrix[r];
    if (
      Array.isArray(row) &&
      row.filter((cell) => cell && typeof cell === 'string' && cell.trim().length > 0).length >= 2
    ) {
      return r;
    }
  }
  return 0;
}

function parseRatingValue(val: any): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    if (val >= 1 && val <= 4) return Math.round(val);
    if (val > 4 && val <= 10) return Math.round((val / 10) * 4);
    if (val > 10 && val <= 20) return Math.round((val / 20) * 4);
    if (val > 20 && val <= 100) return Math.round((val / 100) * 4);
    return null;
  }
  const str = String(val).trim().toLowerCase();
  if (str.includes('très satisfait') || str.includes('tres satisfait') || str === '4' || str.includes('excellent') || str.includes('tout a fait')) return 4;
  if (str.includes('satisfait') || str === '3' || str.includes('bon') || str.includes('plutot d\'accord')) return 3;
  if (str.includes('peu satisfait') || str.includes('moyen') || str === '2' || str.includes('pas vraiment')) return 2;
  if (str.includes('pas satisfait') || str.includes('mauvais') || str === '1' || str.includes('pas du tout')) return 1;

  const num = parseFloat(str);
  if (!isNaN(num) && num >= 1 && num <= 4) return Math.round(num);
  return null;
}

function parseExcelDate(val: any): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'number') {
    const dateObj = XLSX.SSF.parse_date_code(val);
    if (dateObj) {
      const year = dateObj.y;
      const month = String(dateObj.m).padStart(2, '0');
      const day = String(dateObj.d).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  }
  const str = String(val).trim();
  if (!str) return undefined;

  const frMatch = str.match(/^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})$/);
  if (frMatch) {
    const day = frMatch[1].padStart(2, '0');
    const month = frMatch[2].padStart(2, '0');
    const year = frMatch[3];
    return `${year}-${month}-${day}`;
  }
  const isoMatch = str.match(/^(\d{4})[\/\.-](\d{1,2})[\/\.-](\d{1,2})/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return str;
}

export function parseExcelSatisfaction(
  fileBuffer: ArrayBuffer,
  filterDateOrMapping?: string | ColumnMapping,
  filterDate?: string
): ParsedExcelSatisfaction {
  const targetDateIso =
    typeof filterDateOrMapping === 'string'
      ? parseExcelDate(filterDateOrMapping)
      : filterDate
      ? parseExcelDate(filterDate)
      : undefined;
  const overrideMapping =
    filterDateOrMapping && typeof filterDateOrMapping === 'object'
      ? filterDateOrMapping
      : undefined;

  const workbook = XLSX.read(fileBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

  if (!matrix || matrix.length === 0) {
    return {
      rows: [],
      extractedParticipants: [],
      totalForms: 0,
      tauxGlobal: 85,
      pointsFortsList: [],
      suggestionsList: [],
      averagePerCriterion: {},
      columnMapping: {},
      availableColumns: [],
      unmappedColumns: [],
    };
  }

  const headerRowIndex = findHeaderRowIndex(matrix);
  const headers = (matrix[headerRowIndex] || []).map((c) => String(c || '').trim());
  const sampleDataRows = matrix.slice(headerRowIndex + 1, headerRowIndex + 15);
  const participantCols = detectParticipantColumns(headers, sampleDataRows);

  if (overrideMapping && 'nom' in overrideMapping) {
    if (overrideMapping.nom) {
      participantCols.fullNameIndex = headers.indexOf(overrideMapping.nom);
      participantCols.nomIndex = -1;
      participantCols.prenomIndex = -1;
    } else {
      participantCols.fullNameIndex = -1;
      participantCols.nomIndex = -1;
      participantCols.prenomIndex = -1;
    }
  }

  let dateColIdx = -1;
  let pfColIdx = -1;
  let sugColIdx = -1;
  const autoCritIndices: number[] = [];

  const reservedIndices = new Set<number>(
    [
      participantCols.matriculeIndex,
      participantCols.nomIndex,
      participantCols.prenomIndex,
      participantCols.fullNameIndex,
      participantCols.fonctionIndex,
      participantCols.companyIndex,
    ].filter((idx) => idx >= 0)
  );

  headers.forEach((h, idx) => {
    if (!h || reservedIndices.has(idx)) return;
    const norm = normalizeString(h);
    const cleaned = cleanHeaderForMatch(h);
    if (
      (norm.includes('date') || norm.includes('session')) &&
      !cleaned.includes('naissance') &&
      !cleaned.includes('embauche')
    ) {
      if (dateColIdx === -1) dateColIdx = idx;
    } else if (norm.includes('fort') || norm.includes('positif') || norm.includes('apprecie')) {
      if (pfColIdx === -1) pfColIdx = idx;
    } else if (norm.includes('suggestion') || norm.includes('amelior') || norm.includes('remarque')) {
      if (sugColIdx === -1) sugColIdx = idx;
    } else {
      autoCritIndices.push(idx);
    }
  });

  if (overrideMapping) {
    if ('pointsForts' in overrideMapping) {
      pfColIdx = overrideMapping.pointsForts ? headers.indexOf(overrideMapping.pointsForts) : -1;
    }
    if ('suggestions' in overrideMapping) {
      sugColIdx = overrideMapping.suggestions ? headers.indexOf(overrideMapping.suggestions) : -1;
    }
  }

  const critKeys: Array<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'> = [
    'a',
    'b',
    'c',
    'd',
    'e',
    'f',
    'g',
  ];
  const resolvedCritColIndices: number[] = critKeys.map((k, idx) => {
    if (overrideMapping && k in overrideMapping) {
      const colName = overrideMapping[k];
      return colName ? headers.indexOf(colName) : -1;
    }
    return autoCritIndices[idx] ?? -1;
  });

  const rows: SatisfactionParticipant[] = [];
  const extractedParticipants: ExtractedParticipantInfo[] = [];
  const pointsFortsList: string[] = [];
  const suggestionsList: string[] = [];

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (
      !row ||
      !Array.isArray(row) ||
      row.every((cell) => cell === undefined || cell === null || cell === '')
    ) {
      continue;
    }

    if (dateColIdx >= 0 && targetDateIso) {
      const rowDateIso = parseExcelDate(row[dateColIdx]);
      if (
        rowDateIso &&
        targetDateIso !== rowDateIso &&
        !rowDateIso.includes(targetDateIso) &&
        !targetDateIso.includes(rowDateIso)
      ) {
        continue;
      }
    }

    const identity = extractRowParticipantIdentity(row, participantCols);
    const hasCustomNameMapping = Boolean(overrideMapping && 'nom' in overrideMapping && !overrideMapping.nom);
    const displayNom =
      !hasCustomNameMapping && identity.nom
        ? identity.nom
        : `Participant ${rows.length + 1}`;

    const pfVal = pfColIdx >= 0 && row[pfColIdx] ? String(row[pfColIdx]).trim() : '';
    const sugVal = sugColIdx >= 0 && row[sugColIdx] ? String(row[sugColIdx]).trim() : '';

    if (pfVal) pointsFortsList.push(pfVal);
    if (sugVal) suggestionsList.push(sugVal);

    const parsedRatings = resolvedCritColIndices.map((colIdx) =>
      colIdx >= 0 ? parseRatingValue(row[colIdx]) : null
    );

    const a = parsedRatings[0] ?? 4;
    const b = parsedRatings[1] ?? 4;
    const c = parsedRatings[2] ?? 3;
    const d = parsedRatings[3] ?? 4;
    const e = parsedRatings[4] ?? 4;
    const f = parsedRatings[5] ?? 3;
    const g = parsedRatings[6] ?? 4;

    const rowSum = a + b + c + d + e + f + g;
    const moyenne = Math.round((rowSum / 7) * 100) / 100;

    rows.push({
      participantId: identity.matricule || `p-sat-${r}`,
      nom: displayNom,
      a,
      b,
      c,
      d,
      e,
      f,
      g,
      moyenne,
      pointsForts: pfVal,
      suggestions: sugVal,
    });

    extractedParticipants.push({
      matricule: identity.matricule,
      nom: identity.nom || displayNom,
      fonction: identity.fonction,
    });
  }

  const overallAvg =
    rows.length > 0 ? rows.reduce((sum, r) => sum + r.moyenne, 0) / rows.length : 3.5;
  const tauxGlobal = Math.round((overallAvg / 4) * 100);

  const averagePerCriterion: Record<string, number> = {
    a: rows.length ? Math.round((rows.reduce((s, r) => s + r.a, 0) / rows.length) * 100) / 100 : 3.8,
    b: rows.length ? Math.round((rows.reduce((s, r) => s + r.b, 0) / rows.length) * 100) / 100 : 3.7,
    c: rows.length ? Math.round((rows.reduce((s, r) => s + r.c, 0) / rows.length) * 100) / 100 : 3.6,
    d: rows.length ? Math.round((rows.reduce((s, r) => s + r.d, 0) / rows.length) * 100) / 100 : 3.8,
    e: rows.length ? Math.round((rows.reduce((s, r) => s + r.e, 0) / rows.length) * 100) / 100 : 3.9,
    f: rows.length ? Math.round((rows.reduce((s, r) => s + r.f, 0) / rows.length) * 100) / 100 : 3.5,
    g: rows.length ? Math.round((rows.reduce((s, r) => s + r.g, 0) / rows.length) * 100) / 100 : 3.7,
  };

  const sampleColumnValues: Record<string, string> = {};
  headers.forEach((h, idx) => {
    if (h && matrix[headerRowIndex + 1] && matrix[headerRowIndex + 1][idx] !== undefined) {
      sampleColumnValues[h] = String(matrix[headerRowIndex + 1][idx]);
    }
  });

  const resolvedNomHeader =
    participantCols.fullNameIndex >= 0
      ? headers[participantCols.fullNameIndex] || ''
      : participantCols.nomIndex >= 0
      ? headers[participantCols.nomIndex] || ''
      : '';

  const columnMappingOut: ColumnMapping = {
    nomColumn: resolvedNomHeader,
    matriculeColumn:
      participantCols.matriculeIndex >= 0 ? headers[participantCols.matriculeIndex] || '' : '',
    pointsFortsColumn: pfColIdx >= 0 ? headers[pfColIdx] || '' : '',
    suggestionsColumn: sugColIdx >= 0 ? headers[sugColIdx] || '' : '',
    nom: resolvedNomHeader,
    pointsForts: pfColIdx >= 0 ? headers[pfColIdx] || '' : '',
    suggestions: sugColIdx >= 0 ? headers[sugColIdx] || '' : '',
  };

  critKeys.forEach((k, idx) => {
    const colIdx = resolvedCritColIndices[idx];
    columnMappingOut[k] = colIdx >= 0 ? headers[colIdx] || '' : '';
  });

  return {
    rows,
    extractedParticipants,
    totalForms: rows.length,
    tauxGlobal,
    pointsFortsList,
    suggestionsList,
    averagePerCriterion,
    columnMapping: columnMappingOut,
    availableColumns: headers,
    sampleColumnValues,
    unmappedColumns: [],
  };
}

function detectAttendanceColumnMapping(
  headers: string[],
  dataRows: any[][],
  overrideMapping?: AttendanceColumnMapping
): AttendanceColumnMapping {
  const cols = detectParticipantColumns(headers, dataRows);

  if (overrideMapping) {
    if ('matricule' in overrideMapping) {
      cols.matriculeIndex = overrideMapping.matricule
        ? headers.indexOf(overrideMapping.matricule)
        : -1;
    }
    if ('prenom' in overrideMapping || 'nom' in overrideMapping) {
      const nextNom =
        'nom' in overrideMapping
          ? overrideMapping.nom || ''
          : cols.fullNameIndex >= 0
          ? headers[cols.fullNameIndex] || ''
          : cols.nomIndex >= 0
          ? headers[cols.nomIndex] || ''
          : '';
      const nextPrenom =
        'prenom' in overrideMapping
          ? overrideMapping.prenom || ''
          : cols.prenomIndex >= 0
          ? headers[cols.prenomIndex] || ''
          : '';

      if (nextPrenom) {
        cols.prenomIndex = headers.indexOf(nextPrenom);
        cols.nomIndex = nextNom ? headers.indexOf(nextNom) : -1;
        cols.fullNameIndex = -1;
      } else {
        cols.prenomIndex = -1;
        cols.nomIndex = -1;
        cols.fullNameIndex = nextNom ? headers.indexOf(nextNom) : -1;
      }
    }
    if ('fonction' in overrideMapping) {
      cols.fonctionIndex = overrideMapping.fonction
        ? headers.indexOf(overrideMapping.fonction)
        : -1;
    }
  }

  const reservedIndices = new Set<number>(
    [
      cols.matriculeIndex,
      cols.nomIndex,
      cols.prenomIndex,
      cols.fullNameIndex,
      cols.fonctionIndex,
      cols.companyIndex,
    ].filter((idx) => idx >= 0)
  );

  let scoreColumnIndex = -1;
  let trainingDateColumnIndex = -1;
  const attendanceDateIndices: number[] = [];

  headers.forEach((h, idx) => {
    if (!h || reservedIndices.has(idx)) return;
    const norm = normalizeString(h);
    const cleaned = cleanHeaderForMatch(h);

    if (
      norm.includes('note') ||
      norm.includes('score') ||
      norm.includes('points') ||
      norm.includes('total') ||
      norm.includes('resultat') ||
      norm.includes('evaluation')
    ) {
      if (scoreColumnIndex === -1) scoreColumnIndex = idx;
    } else if (
      norm.includes('date formation') ||
      norm.includes('date de la formation') ||
      norm.includes('session date') ||
      (norm.includes('date') &&
        !norm.includes('jour') &&
        !norm.includes('presence') &&
        !cleaned.includes('naissance') &&
        !cleaned.includes('embauche') &&
        !cleaned.includes('entree'))
    ) {
      if (trainingDateColumnIndex === -1) trainingDateColumnIndex = idx;
    } else if (
      norm.includes('jour') ||
      norm.includes('presence') ||
      norm.includes('emargement') ||
      (norm.includes('date') &&
        !cleaned.includes('naissance') &&
        !cleaned.includes('embauche') &&
        !cleaned.includes('entree')) ||
      /^\d{1,2}[\/\.-]\d{1,2}/.test(h.trim())
    ) {
      attendanceDateIndices.push(idx);
    }
  });

  const resolvedNomHeader =
    cols.fullNameIndex >= 0
      ? headers[cols.fullNameIndex] || ''
      : cols.nomIndex >= 0
      ? headers[cols.nomIndex] || ''
      : '';

  return {
    matriculeIndex: cols.matriculeIndex,
    nomIndex: cols.nomIndex,
    prenomIndex: cols.prenomIndex,
    fullNameIndex: cols.fullNameIndex,
    companyIndex: cols.companyIndex,
    fonctionIndex: cols.fonctionIndex,
    scoreColumnIndex,
    trainingDateColumnIndex,
    attendanceDateIndices,
    matricule: cols.matriculeIndex >= 0 ? headers[cols.matriculeIndex] || '' : '',
    nom: resolvedNomHeader,
    prenom: cols.prenomIndex >= 0 ? headers[cols.prenomIndex] || '' : '',
    fonction: cols.fonctionIndex >= 0 ? headers[cols.fonctionIndex] || '' : '',
  };
}

function normalizeAttendanceStatus(val: any): string {
  if (val === true || val === 1) return 'Present';
  if (val === false || val === 0) return 'Absent';
  if (val === null || val === undefined) return 'Present';
  const str = String(val).trim().toLowerCase();
  if (
    str === 'present' ||
    str === 'présent' ||
    str === 'present(e)' ||
    str === 'présent(e)' ||
    str === 'p' ||
    str === 'oui' ||
    str === 'v' ||
    str === 'x' ||
    str === 'ok'
  ) {
    return 'Present';
  }
  if (
    str === 'absent' ||
    str === 'absente' ||
    str === 'absent(e)' ||
    str === 'abs' ||
    str === 'abs.' ||
    str === 'a' ||
    str === 'non' ||
    str === 'n' ||
    str.startsWith('absent')
  ) {
    return 'Absent';
  }
  if (str === 'retard' || str === 'r') {
    return 'Retard';
  }
  if (str === 'excuse' || str === 'excusé' || str === 'ex') {
    return 'Excusé';
  }
  return 'Present';
}

function parseAttendanceSheetMatrix(
  matrix: any[][],
  attendanceDates: string[],
  targetDateIso?: string,
  overrideMapping?: AttendanceColumnMapping
): ParsedExcelAttendance {
  if (!matrix || matrix.length === 0) {
    return {
      participants: [],
      unmappedColumns: [],
      availableColumns: [],
      columnMapping: {},
      datesAssiduiteList: attendanceDates,
    };
  }

  const headerRowIdx = findHeaderRowIndex(matrix);
  const headers = (matrix[headerRowIdx] || []).map((c) => String(c || '').trim());
  const sampleDataRows = matrix.slice(headerRowIdx + 1, headerRowIdx + 15);
  const mapping = detectAttendanceColumnMapping(headers, sampleDataRows, overrideMapping);

  const participants: ParticipantAttendance[] = [];
  const parsedScores: Record<string, string> = {};
  const unmapped: string[] = [];

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (
      !row ||
      !Array.isArray(row) ||
      row.every((cell) => cell === undefined || cell === null || cell === '')
    ) {
      continue;
    }

    if (
      mapping.trainingDateColumnIndex !== undefined &&
      mapping.trainingDateColumnIndex >= 0 &&
      targetDateIso
    ) {
      const rowDateRaw = row[mapping.trainingDateColumnIndex];
      const rowDateIso = parseExcelDate(rowDateRaw);
      if (
        rowDateIso &&
        targetDateIso !== rowDateIso &&
        !rowDateIso.includes(targetDateIso) &&
        !targetDateIso.includes(rowDateIso)
      ) {
        continue;
      }
    }

    const identity = extractRowParticipantIdentity(row, {
      matriculeIndex: mapping.matriculeIndex ?? -1,
      nomIndex: mapping.nomIndex ?? -1,
      prenomIndex: mapping.prenomIndex ?? -1,
      fullNameIndex: mapping.fullNameIndex ?? -1,
      fonctionIndex: mapping.fonctionIndex ?? -1,
      companyIndex: mapping.companyIndex ?? -1,
    });

    if (!identity.nom.trim()) continue;

    const attendanceRecord: Record<string, string> = {};
    attendanceDates.forEach((dateStr, dIdx) => {
      const colIdx = mapping.attendanceDateIndices
        ? mapping.attendanceDateIndices[dIdx]
        : undefined;
      if (colIdx !== undefined && row[colIdx] !== undefined) {
        attendanceRecord[dateStr] = normalizeAttendanceStatus(row[colIdx]);
      } else {
        attendanceRecord[dateStr] = 'Present';
      }
    });

    const fullNormName = normalizeString(identity.nom);
    if (
      mapping.scoreColumnIndex !== undefined &&
      mapping.scoreColumnIndex >= 0 &&
      row[mapping.scoreColumnIndex] !== undefined &&
      row[mapping.scoreColumnIndex] !== null
    ) {
      const scoreVal = String(row[mapping.scoreColumnIndex]).trim();
      if (scoreVal) {
        parsedScores[fullNormName] = scoreVal;
        if (identity.matricule) {
          parsedScores[identity.matricule] = scoreVal;
        }
      }
    }

    participants.push({
      matricule: identity.matricule,
      nom: identity.nom,
      fonction: identity.fonction,
      assiduite: attendanceRecord,
    });
  }

  return {
    participants,
    unmappedColumns: unmapped,
    parsedScores,
    availableColumns: headers,
    columnMapping: mapping,
    datesAssiduiteList: attendanceDates,
  };
}

export function parseExcelAttendance(
  fileBuffer: ArrayBuffer,
  attendanceDates: string[],
  filterDateOrMapping?: string | AttendanceColumnMapping,
  filterDate?: string
): ParsedExcelAttendance {
  const targetDateIso =
    typeof filterDateOrMapping === 'string'
      ? parseExcelDate(filterDateOrMapping)
      : filterDate
      ? parseExcelDate(filterDate)
      : undefined;
  const overrideMapping =
    filterDateOrMapping && typeof filterDateOrMapping === 'object'
      ? filterDateOrMapping
      : undefined;

  const workbook = XLSX.read(fileBuffer, { type: 'array' });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return {
      participants: [],
      unmappedColumns: [],
      availableColumns: [],
      columnMapping: {},
      datesAssiduiteList: attendanceDates,
    };
  }

  let bestResult: ParsedExcelAttendance | null = null;
  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    const parsed = parseAttendanceSheetMatrix(
      matrix,
      attendanceDates,
      targetDateIso,
      overrideMapping
    );
    if (!bestResult) {
      bestResult = parsed;
    }
    if (parsed.participants.length > 0) {
      return parsed;
    }
  }

  return (
    bestResult || {
      participants: [],
      unmappedColumns: [],
      availableColumns: [],
      columnMapping: {},
      datesAssiduiteList: attendanceDates,
    }
  );
}

export function downloadAttendanceExcelTemplate(datesList?: string[]): void {
  const dates = datesList && datesList.length > 0 ? datesList : ['Jour 1', 'Jour 2'];
  const buildRow = (matricule: string, nom: string, fonction: string) => {
    const row: Record<string, string> = {
      Matricule: matricule,
      'Nom et prénoms': nom,
      Fonction: fonction,
    };
    dates.forEach((d) => {
      row[d] = 'Present';
    });
    return row;
  };

  const sampleData = [
    buildRow('990045', 'Mika RASOLOFOJAONA', 'Technicien O&M'),
    buildRow('218017', 'Todiarimanjaka RAKOTONJANAHARY', 'Tec O&M RAN'),
    buildRow('AF00023', 'Lova RANDRIAMBOLOLONA', 'Support Implementation Specialist'),
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Fiche de Présence');
  XLSX.writeFile(workbook, 'Modele_Fiche_Presence_Evaluation.xlsx');
}
