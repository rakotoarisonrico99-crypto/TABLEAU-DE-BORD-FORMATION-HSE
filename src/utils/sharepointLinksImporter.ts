export interface ParsedSharePointLinkItem {
  fileName: string;
  folder: string;
  sessionId: string;
  matricule: string;
  nameSlug: string;
  sharepointUrl: string;
}

export interface CertificateEligibilityResult {
  eligible: boolean;
  reason: string;
  badgeLabel: string;
  moyenneDisplay?: string;
  pct?: number;
}

export function sanitizeFolderOrFileSegment(raw?: string, uppercase = false): string {
  const cleaned = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  const base = cleaned || 'SANS_NOM';
  return uppercase ? base.toUpperCase() : base;
}

export function normalizeSharePointFileUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  let candidate = trimmed;
  if (/\s/.test(candidate)) {
    // Encode raw spaces and non-ASCII chars cleanly without double-encoding existing %xx sequences
    candidate = candidate.replace(/ /g, '%20');
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.href;
  } catch {
    try {
      const encoded = encodeURI(trimmed);
      const parsed = new URL(encoded);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return '';
      }
      return parsed.href;
    } catch {
      return '';
    }
  }
}

export function normalizePersonComparisonKey(raw?: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseSharePointLinksMarkdownOrCsv(content: string): ParsedSharePointLinkItem[] {
  const items: ParsedSharePointLinkItem[] = [];
  if (!content || typeof content !== 'string') return items;

  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    let fileName = '';
    let folder = '';
    let urlRaw = '';

    if (line.startsWith('|')) {
      // Skip markdown header separator lines
      if (/^\|\s*[-:]+/.test(line)) continue;
      const cells = line
        .split('|')
        .map((c) => c.trim())
        .filter((c, idx, arr) => !(idx === 0 && c === '') && !(idx === arr.length - 1 && c === ''));
      if (cells.length < 2) continue;

      const col0 = cells[0].replace(/`/g, '').trim();
      if (
        !col0 ||
        /^nom du fichier$/i.test(col0) ||
        /^fichier$/i.test(col0) ||
        /^desktop\.ini$/i.test(col0)
      ) {
        continue;
      }
      fileName = col0;

      const urlCell = cells.length >= 3 ? cells[2] : cells[1];
      if (cells.length >= 3) {
        folder = cells[1].replace(/`/g, '').trim();
      }
      const mdLinkMatch = /\[[^\]]*\]\((https?:\/\/[^)]+)\)/i.exec(urlCell);
      if (mdLinkMatch) {
        urlRaw = mdLinkMatch[1];
      } else {
        const directUrlMatch = /(https?:\/\/\S+)/i.exec(urlCell.replace(/`/g, ''));
        if (directUrlMatch) urlRaw = directUrlMatch[1];
      }
    } else if (line.includes('http://') || line.includes('https://')) {
      // Support CSV or semicolon-separated rows: fileName;folder;url or session,matricule,nom,url
      const parts = line.includes(';') ? line.split(';') : line.split(',');
      const trimmedParts = parts.map((p) => p.replace(/^["']|["']$/g, '').trim());
      const urlIdx = trimmedParts.findIndex((p) => /^https?:\/\//i.test(p));
      if (urlIdx >= 0) {
        urlRaw = trimmedParts[urlIdx];
        fileName = trimmedParts[0] || '';
        folder = trimmedParts.length >= 3 && urlIdx >= 2 ? trimmedParts[1] : '';
      }
    }

    const sharepointUrl = normalizeSharePointFileUrl(urlRaw);
    if (!fileName || !sharepointUrl || /^desktop\.ini$/i.test(fileName)) {
      continue;
    }

    // Extract folder from SharePoint URL if missing (useful for 2-column markdown tables)
    if (!folder) {
      const folderInUrl = /\/QR CODE\/([^/]+)\//i.exec(decodeURIComponent(sharepointUrl));
      if (folderInUrl) {
        folder = folderInUrl[1];
      }
    }

    const sessionMatch = /^(S\d+|RAP-\d+|SAJ-\d+)/i.exec(folder);
    const sessionId = sessionMatch ? sessionMatch[1].toUpperCase() : '';

    const attMatch = /^ATTESTATION_([^_]+)_(.+)\.pdf$/i.exec(fileName);
    const matricule = attMatch ? attMatch[1].trim() : '';
    const nameSlug = attMatch
      ? normalizePersonComparisonKey(attMatch[2].replace(/_/g, ' '))
      : normalizePersonComparisonKey(fileName.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '));

    items.push({
      fileName,
      folder,
      sessionId,
      matricule,
      nameSlug,
      sharepointUrl,
    });
  }

  return items;
}

export function resolveCertificateArchiveLocation(params: {
  year: number | string;
  formation: string;
  nomPrenoms: string;
  matricule?: string;
  sessionId?: string;
  dateDebut?: string;
  organizeByFormationYear: boolean;
}): {
  subFolder: string;
  fileName: string;
  relativePath: string;
} {
  const yearStr = String(params.year || new Date().getFullYear()).trim();
  const formationUpper = sanitizeFolderOrFileSegment(params.formation || 'FORMATION_HSE', true);
  const nomUpper = sanitizeFolderOrFileSegment(params.nomPrenoms || 'PARTICIPANT', true);

  if (params.organizeByFormationYear) {
    const subFolder = `FORMATIONS/${yearStr}/${formationUpper}/CERTIFICATS`;
    const fileName = `CERTIFICAT_${nomUpper}_${formationUpper}.pdf`;
    return {
      subFolder,
      fileName,
      relativePath: `${subFolder}/${fileName}`,
    };
  }

  const sessionCode = (params.sessionId || 'SESSION').trim();
  const cleanDate = (params.dateDebut || '').replace(/\//g, '-');
  const subFolder = sanitizeFolderOrFileSegment(
    `${sessionCode}_${params.formation}_${cleanDate}`,
    false,
  );
  const mat = (params.matricule || '').trim();
  const baseName =
    mat && mat !== '—' && mat !== 'Non renseigné'
      ? `${mat}_${params.nomPrenoms}`
      : params.nomPrenoms;
  const fileName = `${sanitizeFolderOrFileSegment(baseName, false)}.pdf`;
  return {
    subFolder,
    fileName,
    relativePath: subFolder ? `${subFolder}/${fileName}` : fileName,
  };
}

export function resolveExcelArchiveLocation(params: {
  year: number | string;
  formation?: string;
  slug?: string;
  organizeByFormationYear: boolean;
}): {
  subFolder: string;
  fileName: string;
  relativePath: string;
} {
  const yearStr = String(params.year || new Date().getFullYear()).trim();
  const label = (params.formation || params.slug || 'GLOBAL').trim();
  const formationUpper = sanitizeFolderOrFileSegment(label, true);
  const fileName = `RAPPORT_PARTICIPANTS_${formationUpper}_${yearStr}.xlsx`;
  const subFolder = params.organizeByFormationYear
    ? `FORMATIONS/${yearStr}/${formationUpper}/RAPPORTS EXCEL`
    : yearStr;
  return {
    subFolder,
    fileName,
    relativePath: `${subFolder}/${fileName}`,
  };
}

export function evaluateParticipantCertificateEligibility(
  participant: {
    statutGlobal?: string;
    statut?: string;
    moyenne?: number;
    noteMax?: number;
    seuilMinimum?: number;
    resultatEvaluation?: string;
    eligibleCertificat?: boolean;
  },
  minAverageThresholdPct = 75,
): CertificateEligibilityResult {
  const statusRaw = (participant.statutGlobal || participant.statut || '').trim().toLowerCase();
  if (statusRaw === 'absent' || statusRaw === 'absente') {
    return {
      eligible: false,
      reason: 'Participant absent à la session',
      badgeLabel: 'Absent',
    };
  }

  const hasScore =
    typeof participant.moyenne === 'number' && Number.isFinite(participant.moyenne);
  const maxVal =
    typeof participant.noteMax === 'number' && participant.noteMax > 0
      ? participant.noteMax
      : undefined;
  const computedPct = hasScore
    ? maxVal
      ? Math.round((participant.moyenne! / maxVal) * 1000) / 10
      : participant.moyenne! <= 100
        ? Math.round(participant.moyenne! * 10) / 10
        : undefined
    : undefined;
  const moyenneDisplay = hasScore
    ? maxVal
      ? `${participant.moyenne}/${maxVal} (${computedPct}%)`
      : `${participant.moyenne}%`
    : undefined;

  const evalRes = (participant.resultatEvaluation || '').trim();
  const evalNorm = evalRes.toLowerCase();

  if (
    evalNorm.includes('refaire') ||
    evalNorm.includes('repasser') ||
    evalNorm.includes('non acquis') ||
    evalNorm.includes('echec') ||
    evalNorm.includes('échec')
  ) {
    return {
      eligible: false,
      reason: `Moyenne insuffisante (${evalRes}${moyenneDisplay ? ` · ${moyenneDisplay}` : ''})`,
      badgeLabel: 'Non éligible',
      moyenneDisplay,
      pct: computedPct,
    };
  }

  if (participant.eligibleCertificat === false) {
    return {
      eligible: false,
      reason: `Seuil minimal requis (${minAverageThresholdPct}%) non atteint`,
      badgeLabel: 'Non éligible',
      moyenneDisplay,
      pct: computedPct,
    };
  }

  if (hasScore) {
    if (
      typeof computedPct === 'number' &&
      minAverageThresholdPct > 0 &&
      computedPct < minAverageThresholdPct
    ) {
      return {
        eligible: false,
        reason: `Moyenne ${computedPct}% inférieure au seuil minimal (${minAverageThresholdPct}%)`,
        badgeLabel: 'Non éligible',
        moyenneDisplay,
        pct: computedPct,
      };
    }
    if (
      typeof participant.seuilMinimum === 'number' &&
      participant.moyenne! < participant.seuilMinimum
    ) {
      return {
        eligible: false,
        reason: `Note ${participant.moyenne} inférieure au seuil (${participant.seuilMinimum})`,
        badgeLabel: 'Non éligible',
        moyenneDisplay,
        pct: computedPct,
      };
    }
    return {
      eligible: true,
      reason: evalRes
        ? `${evalRes}${moyenneDisplay ? ` · ${moyenneDisplay}` : ''}`
        : `Moyenne validée (${moyenneDisplay})`,
      badgeLabel: 'Éligible',
      moyenneDisplay,
      pct: computedPct,
    };
  }

  if (evalNorm === 'acquis' || participant.eligibleCertificat === true) {
    return {
      eligible: true,
      reason: evalRes || 'Acquis',
      badgeLabel: 'Éligible',
      moyenneDisplay,
      pct: computedPct,
    };
  }

  // Attendance-only historical records without numeric evaluation grades
  return {
    eligible: true,
    reason: 'Présent validé (sans note chiffrée enregistrée)',
    badgeLabel: 'Éligible',
  };
}
