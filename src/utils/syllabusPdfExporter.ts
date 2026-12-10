import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import { SyllabusItem } from '../types/report';
import { getCourseEvaluationRule } from './evaluationHelper';

function sanitizePdfText(str?: string): string {
  if (!str) return '';
  return str
    .replace(/’/g, "'")
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/…/g, '...')
    .replace(/“|”/g, '"')
    .replace(/[\u00A0\u202F\u2009\u2007]/g, ' ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .trim();
}

export function buildProfessionalSyllabusFilename(
  course: SyllabusItem,
  index?: number,
): string {
  const cleanTitle = (course.Formation || 'Syllabus')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 65);
  const prefix =
    typeof index === 'number' ? `${String(index + 1).padStart(2, '0')}_` : '';
  return `${prefix}Syllabus_YAS_${cleanTitle || 'Formation'}.pdf`;
}

/**
 * Loads logo image as Base64 for jsPDF with strict timeout & error handling
 */
function loadLogoBase64(): Promise<string> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve('');
    const timer = setTimeout(() => resolve(''), 600);

    const img = new Image();
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 100;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
          return;
        }
      } catch (e) {
        console.warn('Cannot convert logo to canvas:', e);
      }
      resolve('');
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve('');
    };
    img.src = '/assets/aistudio/Image1_25ce6691.png';
  });
}

function parseObjectiveBulletPoints(rawObj: string): string[] {
  const cleaned = (rawObj || '')
    .replace(/^À l'issue de (cette|la) formation, le collaborateur sera capable de\s*:\s*/i, '')
    .trim();
  return cleaned
    .split(';')
    .map((s) => s.trim().replace(/^[-•*]\s*/, '').replace(/\.+$/, ''))
    .filter(Boolean);
}

/**
 * Builds the official syllabus jsPDF document (preserving exact original layout)
 */
export async function buildSyllabusPdfDoc(course: SyllabusItem): Promise<jsPDF> {
  const logoBase64 = await loadLogoBase64();
  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  const marginL = 15;
  const marginR = 15;
  const A4_WIDTH_MM = 210;
  const contentW = A4_WIDTH_MM - marginL - marginR;

  const parsedMax = course['Note max'] ? parseInt(course['Note max'], 10) : undefined;
  const evalRule = getCourseEvaluationRule(course.Formation, parsedMax);

  // ================= PAGE 1 =================
  let y = 16;

  // Top Red Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(194, 39, 45); // #c2272d
  doc.text('YAS — SYLLABUS OFFICIEL DE FORMATION', marginL, y);

  // Top Right Logo
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', A4_WIDTH_MM - marginR - 26, 8, 26, 18);
    } catch (e) {
      console.warn('Error rendering logo in PDF:', e);
    }
  }

  y += 9;

  // Main Course Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(30, 58, 95); // #1e3a5f
  const titleText = sanitizePdfText(course.Formation);
  const titleLines = doc.splitTextToSize(titleText, contentW - 30) as string[];
  doc.text(titleLines, marginL, y);

  y += titleLines.length * 6 + 3;

  // Summary Table (4 Columns format)
  autoTable(doc, {
    startY: y,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 38, fillColor: [241, 245, 249], fontStyle: 'bold' },
      1: { cellWidth: 52 },
      2: { cellWidth: 38, fillColor: [241, 245, 249], fontStyle: 'bold' },
      3: { cellWidth: 52 },
    },
    body: [
      [
        'Formateur',
        sanitizePdfText(course.Formateur || 'RAKOTOARISON Rico'),
        'Durée standard',
        sanitizePdfText(course.Durée),
      ],
      [
        'Effectif maximal',
        `${course['Effectif maximal'] || '20'} participants`,
        'Prérequis',
        sanitizePdfText(course.Prérequis),
      ],
      [
        'Périodicité de recyclage',
        sanitizePdfText(course.Recyclage),
        "Validité de l'attestation",
        sanitizePdfText(course["Validité de l'attestation"] || '2 ans'),
      ],
      [
        {
          content: 'Collaborateurs cibles',
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
        },
        {
          content: sanitizePdfText(course['Public cible']),
          colSpan: 3,
        },
      ],
    ],
  });

  const lastY1 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 45;
  y = lastY1 + 6;

  const checkPageOverflow = (needHeight: number) => {
    if (y + needHeight > 270) {
      doc.addPage();
      y = 18;
    }
  };

  // Section 1: Objectifs de la formation
  checkPageOverflow(15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 95);
  doc.text('Objectifs de la formation', marginL, y);
  y += 1.5;
  doc.setDrawColor(194, 39, 45);
  doc.setLineWidth(0.6);
  doc.line(marginL, y, marginL + contentW, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text("À l'issue de la formation, le collaborateur sera capable de :", marginL, y);
  y += 4.5;

  const objBullets = parseObjectiveBulletPoints(course.Objectifs);
  objBullets.forEach((bullet) => {
    const lines = doc.splitTextToSize(`• ${sanitizePdfText(bullet)}`, contentW - 4) as string[];
    checkPageOverflow(lines.length * 3.8);
    doc.text(lines, marginL + 2, y);
    y += lines.length * 3.8;
  });

  y += 4;

  // Section 2: Programme théorique
  checkPageOverflow(15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 95);
  doc.text('Programme théorique', marginL, y);
  y += 1.5;
  doc.setDrawColor(194, 39, 45);
  doc.setLineWidth(0.6);
  doc.line(marginL, y, marginL + contentW, y);
  y += 5;

  const theoModules = course.sessionTheoriqueModules || [];
  if (theoModules.length > 0) {
    theoModules.forEach((mod, idx) => {
      checkPageOverflow(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${idx + 1}. ${sanitizePdfText(mod.titre)}`, marginL, y);
      y += 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      (mod.points || []).forEach((pt) => {
        const pLines = doc.splitTextToSize(`• ${sanitizePdfText(pt)}`, contentW - 6) as string[];
        checkPageOverflow(pLines.length * 3.6);
        doc.text(pLines, marginL + 3, y);
        y += pLines.length * 3.6;
      });
      y += 1.5;
    });
  } else if (course['Programme théorique']) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    const rawLines = doc.splitTextToSize(sanitizePdfText(course['Programme théorique']), contentW) as string[];
    checkPageOverflow(rawLines.length * 3.8);
    doc.text(rawLines, marginL, y);
    y += rawLines.length * 3.8;
  }

  y += 3;

  // Section 3: Programme pratique
  checkPageOverflow(15);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 95);
  doc.text('Programme pratique', marginL, y);
  y += 1.5;
  doc.setDrawColor(194, 39, 45);
  doc.setLineWidth(0.6);
  doc.line(marginL, y, marginL + contentW, y);
  y += 5;

  const pratModules = course.sessionPratiqueModules || [];
  if (pratModules.length > 0) {
    pratModules.forEach((mod) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      const mainLines = doc.splitTextToSize(`• ${sanitizePdfText(mod.titre)}`, contentW - 4) as string[];
      checkPageOverflow(mainLines.length * 3.8);
      doc.text(mainLines, marginL + 2, y);
      y += mainLines.length * 3.8;

      (mod.points || []).forEach((pt) => {
        const subLines = doc.splitTextToSize(`- ${sanitizePdfText(pt)}`, contentW - 8) as string[];
        checkPageOverflow(subLines.length * 3.5);
        doc.text(subLines, marginL + 6, y);
        y += subLines.length * 3.5;
      });
    });
  } else if (course['Programme pratique']) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    const rawPrat = doc.splitTextToSize(sanitizePdfText(course['Programme pratique']), contentW) as string[];
    checkPageOverflow(rawPrat.length * 3.8);
    doc.text(rawPrat, marginL, y);
  }

  // ================= BARÈME D'ÉVALUATION (PAGE 2) =================
  doc.addPage();
  y = 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 95);
  doc.text("Barème d'évaluation", marginL, y);
  y += 1.5;
  doc.setDrawColor(194, 39, 45);
  doc.setLineWidth(0.6);
  doc.line(marginL, y, marginL + contentW, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Note maximale : ${evalRule.noteMax} points.`, marginL, y);
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginL, right: marginR },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3.5,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [30, 58, 95],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold' },
      1: { cellWidth: contentW - 52 },
    },
    head: [['Résultat', "Conditions d'obtention et conséquences"]],
    body: [
      [
        {
          content: 'Acquis\n(certificat / attestation)',
          styles: { fillColor: [248, 250, 252] },
        },
        sanitizePdfText(evalRule.passConditionText),
      ],
      [
        {
          content: 'Formation à refaire',
          styles: { fillColor: [254, 226, 226] },
        },
        sanitizePdfText(evalRule.failConditionText),
      ],
    ],
  });

  // Add footers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`YAS · Syllabus officiel « ${sanitizePdfText(course.Formation)} »`, marginL, 287);
    doc.text(`Page ${pageNum}`, A4_WIDTH_MM - marginR - 10, 287);
  }

  return doc;
}

/**
 * Generates and downloads a single syllabus PDF
 */
export async function downloadSingleSyllabusPdf(course: SyllabusItem): Promise<void> {
  try {
    const doc = await buildSyllabusPdfDoc(course);
    const cleanFileName = buildProfessionalSyllabusFilename(course);
    doc.save(cleanFileName);
  } catch (err) {
    console.error('Erreur lors de la création du PDF syllabus:', err);
  }
}

/**
 * Downloads all syllabi in a single ZIP archive preserving each document layout
 */
export async function downloadAllSyllabiZip(
  courses: SyllabusItem[],
  onProgress?: (current: number, total: number) => void,
): Promise<void> {
  if (!courses || courses.length === 0) return;
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (let i = 0; i < courses.length; i += 1) {
    const course = courses[i];
    const doc = await buildSyllabusPdfDoc(course);
    let fileName = buildProfessionalSyllabusFilename(course, i);
    let dup = 2;
    while (usedNames.has(fileName)) {
      fileName = buildProfessionalSyllabusFilename(course, i).replace('.pdf', `_${dup}.pdf`);
      dup += 1;
    }
    usedNames.add(fileName);
    zip.file(fileName, doc.output('arraybuffer'));
    onProgress?.(i + 1, courses.length);
    await new Promise((r) => setTimeout(r, 0));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const dateTag = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Syllabus_Officiels_YAS_HSE_${dateTag}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Downloads full catalog of all syllabi individually
 */
export async function downloadSyllabusCataloguePdf(courses: SyllabusItem[]): Promise<void> {
  for (const course of courses) {
    await downloadSingleSyllabusPdf(course);
  }
}
