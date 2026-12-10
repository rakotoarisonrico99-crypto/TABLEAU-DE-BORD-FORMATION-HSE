import { jsPDF } from 'jspdf';

export interface VerificationCardPdfInput {
  nomPrenoms: string;
  matricule?: string;
  formation: string;
  dateFormation?: string;
  dateDelivrance: string;
  dateExpiration: string;
  reference: string;
  organisme?: string;
  logoDataUri?: string | null;
}

function toWinAnsiSafe(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[\u00A0\u202F\u2009\u2007]/g, ' ')
    .trim();
}

export function buildVerificationCardPdfFilename(matricule?: string, nomPrenoms?: string): string {
  const cleanSeg = (val?: string, fallback = 'COLLABORATEUR') => {
    const cleaned = (val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase();
    return cleaned || fallback;
  };
  const matSeg = cleanSeg(matricule && matricule !== 'Non renseigné' ? matricule : '', 'SANS_MATRICULE');
  const nameSeg = cleanSeg(nomPrenoms, 'PARTICIPANT');
  return `ATTESTATION_${matSeg}_${nameSeg}.pdf`;
}

function getPngDimensionsFromDataUri(dataUri: string): { width: number; height: number } {
  try {
    const b64 = dataUri.includes('base64,') ? dataUri.split('base64,')[1] : dataUri;
    const bin =
      typeof atob === 'function'
        ? atob(b64.slice(0, 48))
        : Buffer.from(b64.slice(0, 48), 'base64').toString('binary');
    if (bin.length >= 24 && bin.charCodeAt(0) === 0x89 && bin.charCodeAt(1) === 0x50) {
      const w =
        ((bin.charCodeAt(16) & 0xff) << 24) |
        ((bin.charCodeAt(17) & 0xff) << 16) |
        ((bin.charCodeAt(18) & 0xff) << 8) |
        (bin.charCodeAt(19) & 0xff);
      const h =
        ((bin.charCodeAt(20) & 0xff) << 24) |
        ((bin.charCodeAt(21) & 0xff) << 16) |
        ((bin.charCodeAt(22) & 0xff) << 8) |
        (bin.charCodeAt(23) & 0xff);
      if (w > 0 && h > 0) return { width: w, height: h };
    }
  } catch {
    // fallback below
  }
  return { width: 138, height: 125 };
}

/**
 * Generates a crisp vector PDF strictly reproducing the YAS official verification card
 * WITHOUT the green dot, green badge, or "ATTESTATION VALIDE" text (§5).
 * Spacing is harmonized so no blank gap remains where the status badge stood.
 */
export function buildVerificationCardPdf(input: VerificationCardPdfInput): jsPDF {
  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;

  doc.setProperties({
    title: toWinAnsiSafe(`Attestation de Formation YAS - ${input.nomPrenoms}`),
    subject: toWinAnsiSafe(`Attestation officielle ${input.formation} (${input.reference})`),
    author: 'Direction QHSSES · Yas Madagascar',
    creator: 'YAS Madagascar - Vérification Officielle',
  });

  // Clean white printable page
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Card dimensions centered cleanly on A4
  const cardW = 148;
  const cardH = 210;
  const cardX = (pageW - cardW) / 2; // 31mm
  const cardY = (pageH - cardH) / 2; // 43.5mm
  const centerX = pageW / 2;

  // Outer card white fill + soft light-blue border (#D9E6F7)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(217, 230, 247);
  doc.setLineWidth(0.5);
  doc.roundedRect(cardX, cardY, cardW, cardH, 4, 4, 'FD');

  // Yellow L-corner accents (#FFD100) matching reference
  doc.setDrawColor(255, 209, 0);
  doc.setLineWidth(1.5);
  // Top-left L
  const inset = 5;
  const arm = 16;
  doc.line(cardX + inset, cardY + inset, cardX + inset + arm, cardY + inset);
  doc.line(cardX + inset, cardY + inset, cardX + inset, cardY + inset + arm);
  // Bottom-right L
  doc.line(cardX + cardW - inset - arm, cardY + cardH - inset, cardX + cardW - inset, cardY + cardH - inset);
  doc.line(cardX + cardW - inset, cardY + cardH - inset - arm, cardX + cardW - inset, cardY + cardH - inset);

  // Official YAS Logo
  let curY = cardY + 13;
  if (input.logoDataUri) {
    const dims = getPngDimensionsFromDataUri(input.logoDataUri);
    const logoW = 24;
    const logoH = logoW * (dims.height / dims.width);
    doc.addImage(input.logoDataUri, 'PNG', centerX - logoW / 2, curY, logoW, logoH);
    curY += logoH + 8;
  } else {
    curY += 24;
  }

  // Title: ATTESTATION DE FORMATION
  doc.setTextColor(0, 54, 124); // #00367C
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(17.5);
  doc.text('ATTESTATION DE FORMATION', centerX, curY, { align: 'center' });

  // Subtitle: Vérification officielle · Yas Madagascar
  curY += 6.5;
  doc.setTextColor(94, 153, 209); // #5E99D1
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(toWinAnsiSafe('Vérification officielle · Yas Madagascar'), centerX, curY, {
    align: 'center',
  });

  // Note: NO status pill, NO green dot, NO "ATTESTATION VALIDE" text (§5).
  // Harmonized gap straight into the light-blue details box:
  const boxX = cardX + 12;
  const boxW = cardW - 24; // 124mm
  const boxY = curY + 8.5;
  const colMidX = boxX + boxW / 2 + 2;

  const drawLabel = (text: string, x: number, y: number) => {
    doc.setTextColor(94, 153, 209);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(toWinAnsiSafe(text.toUpperCase()), x, y);
  };

  const drawDivider = (y: number) => {
    doc.setDrawColor(226, 236, 248); // #E2ECF8
    doc.setLineWidth(0.3);
    doc.line(boxX + 6, y, boxX + boxW - 6, y);
  };

  // Pre-compute wrapping for long name & formation so height stays exact
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  const nameLines = doc.splitTextToSize(toWinAnsiSafe(input.nomPrenoms || 'Participant'), boxW - 14) as string[];

  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(11.5);
  const formationLines = doc.splitTextToSize(
    toWinAnsiSafe((input.formation || 'FORMATION HSE').toUpperCase()),
    boxW - 14,
  ) as string[];

  const hasDateFormation = Boolean(input.dateFormation && input.dateFormation.trim() && input.dateFormation !== '-');
  const row1H = 11 + nameLines.length * 5.2;
  const row2H = 16.5;
  const row3H = 11 + formationLines.length * 5.2;
  const row4H = hasDateFormation ? 16.5 : 0;
  const row5H = 17.5;
  const row6H = 17.5;
  const totalBoxH = 6 + row1H + row2H + row3H + row4H + row5H + row6H + 4;

  // Inner box (#F4F7FC fill, #D9E6F7 border)
  doc.setFillColor(244, 247, 252);
  doc.setDrawColor(217, 230, 247);
  doc.setLineWidth(0.45);
  doc.roundedRect(boxX, boxY, boxW, totalBoxH, 3.2, 3.2, 'FD');

  const padX = boxX + 6.5;
  let ry = boxY + 9;

  // Row 1: NOM & PRÉNOMS DU PARTICIPANT
  drawLabel('NOM & PRÉNOMS DU PARTICIPANT', padX, ry);
  doc.setTextColor(0, 54, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  nameLines.forEach((line, idx) => {
    doc.text(line, padX, ry + 5.6 + idx * 5.2);
  });
  ry += row1H;
  drawDivider(ry - 2.5);

  // Row 2: MATRICULE
  ry += 3.5;
  drawLabel('MATRICULE', padX, ry);
  doc.setTextColor(0, 54, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(toWinAnsiSafe(input.matricule || 'Non renseigné'), padX, ry + 5.6);
  ry += row2H - 3.5;
  drawDivider(ry - 2.5);

  // Row 3: INTITULÉ DE LA FORMATION
  ry += 3.5;
  drawLabel('INTITULÉ DE LA FORMATION', padX, ry);
  doc.setTextColor(94, 153, 209);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(11.5);
  formationLines.forEach((line, idx) => {
    doc.text(line, padX, ry + 5.6 + idx * 5.2);
  });
  ry += row3H - 3.5;
  drawDivider(ry - 2.5);

  // Row 4: DATE DE FORMATION
  if (hasDateFormation) {
    ry += 3.5;
    drawLabel('DATE DE FORMATION', padX, ry);
    doc.setTextColor(0, 54, 124);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text(toWinAnsiSafe(input.dateFormation), padX, ry + 5.6);
    ry += row4H - 3.5;
    drawDivider(ry - 2.5);
  }

  // Row 5: DATE DE DÉLIVRANCE | DATE D'EXPIRATION
  ry += 3.5;
  drawLabel('DATE DE DÉLIVRANCE', padX, ry);
  drawLabel("DATE D'EXPIRATION", colMidX, ry);
  doc.setTextColor(0, 54, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(toWinAnsiSafe(input.dateDelivrance || '-'), padX, ry + 5.6);
  doc.text(toWinAnsiSafe(input.dateExpiration || '-'), colMidX, ry + 5.6);
  ry += row5H - 3.5;
  drawDivider(ry - 2.5);

  // Row 6: RÉFÉRENCE DU CERTIFICAT | ORGANISME ÉMETTEUR
  ry += 3.5;
  drawLabel('RÉFÉRENCE DU CERTIFICAT', padX, ry);
  drawLabel('ORGANISME ÉMETTEUR', colMidX, ry);
  doc.setTextColor(0, 54, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(toWinAnsiSafe(input.reference || 'QHSSES-FRM-021'), padX, ry + 5.6);
  doc.setFontSize(11.5);
  doc.text(toWinAnsiSafe(input.organisme || 'YAS'), colMidX, ry + 5.6);

  // Footer inside card, neatly spaced below box
  const footerY = Math.min(cardY + cardH - 15, boxY + totalBoxH + 11.5);
  doc.setTextColor(0, 54, 124);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(toWinAnsiSafe('Direction QHSSES · Yas Madagascar'), centerX, footerY, {
    align: 'center',
  });

  doc.setTextColor(74, 107, 148); // #4A6B94
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(toWinAnsiSafe('Référence documentaire : QHSSES-FRM-021'), centerX, footerY + 5, {
    align: 'center',
  });

  return doc;
}

export async function loadYasLogoDataUriBrowser(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const resp = await fetch('/assets/aistudio/image_e9907d29.png');
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Logo read failed'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
