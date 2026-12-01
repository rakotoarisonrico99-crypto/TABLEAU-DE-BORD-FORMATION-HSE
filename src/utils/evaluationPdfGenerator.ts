import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { EvaluationFramework } from '../types/evaluation';

export function downloadEvaluationPdf(framework: EvaluationFramework) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;

  // Helper to draw running header & footer on all pages
  const drawHeadersAndFooters = () => {
    const pageCount = doc.internal.pages.length - 1;
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      
      // Top header rule & small subtitle
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 58, 95);
      doc.text('ASCEND SOLUTIONS · FORMATION HSE', margin, 8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 130, 150);
      const headerTitle = `ÉVALUATION – ${framework.trainingTitle.toUpperCase()}`;
      doc.text(headerTitle, pageWidth - margin, 8, { align: 'right' });

      doc.setDrawColor(200, 210, 225);
      doc.setLineWidth(0.3);
      doc.line(margin, 10, pageWidth - margin, 10);

      // Bottom footer
      doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120, 130, 150);
      doc.text(`HSE-EVAL-${framework.trainingTitle.substring(0, 4).toUpperCase()}-01 · Version 1.0`, margin, pageHeight - 8);
      doc.text(`Page ${i} / ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
    }
  };

  let y = 16;

  // 1. Main Title Banner
  doc.setFillColor(150, 20, 20); // Dark red theme matching reference
  doc.rect(margin, y, contentWidth, 14, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`ÉVALUATION – ${framework.trainingTitle.toUpperCase()}`, margin + 6, y + 9);

  y += 16;

  // Subtitle info line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 50, 70);
  const qCount = framework.questions.length;
  doc.text(
    `Durée indicative : ${framework.durationMinutes || 30} min · ${qCount} questions · Total : ${framework.maxScore} points · Une seule réponse par question, sauf mention contraire.`,
    margin,
    y
  );

  y += 5;

  // Success Criteria Table (autoTable)
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [],
    body: [
      ['Réussi', `note supérieure à 75 % (plus de ${Math.round(framework.maxScore * 0.75)} points sur ${framework.maxScore}) → certificat délivré`],
      ['À repasser', `note entre 50 % et 75 % (entre ${Math.round(framework.maxScore * 0.5)} et ${Math.round(framework.maxScore * 0.75)} points)`],
      ['À refaire', `note inférieure à 50 % (moins de ${Math.round(framework.maxScore * 0.5)} points) → refaire la formation`],
    ],
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold', textColor: [30, 58, 95], fillColor: [240, 244, 248] },
      1: { cellWidth: contentWidth - 26, textColor: [50, 60, 80] },
    },
    styles: { fontSize: 8, cellPadding: 1.5, lineColor: [210, 220, 235], lineWidth: 0.2 },
  });

  // @ts-ignore
  y = doc.lastAutoTable.finalY + 5;

  // Participant Information Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(150, 20, 20);
  doc.text('INFORMATIONS DU PARTICIPANT', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    body: [
      ['Nom et prénoms :', '', 'Fonction :', ''],
      ['Contact :', '', 'Date de la formation :', ''],
      ['Intitulé de la formation :', framework.trainingTitle, 'Signature :', ''],
    ],
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold', fillColor: [245, 247, 250] },
      1: { cellWidth: 60 },
      2: { cellWidth: 38, fontStyle: 'bold', fillColor: [245, 247, 250] },
      3: { cellWidth: contentWidth - 136 },
    },
    styles: { fontSize: 8, cellPadding: 2, lineColor: [200, 210, 225], lineWidth: 0.2 },
  });

  // @ts-ignore
  y = doc.lastAutoTable.finalY + 6;

  // Questionnaire Section Banner
  doc.setFillColor(150, 20, 20);
  doc.rect(margin, y, contentWidth, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('QUESTIONNAIRE', margin + 4, y + 5.5);

  y += 11;

  // Questions loop
  framework.questions.forEach((q, idx) => {
    // Check if we need space
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 16;
    }

    // Question header line (Question text + points)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 40, 60);

    const qTitleText = `${idx + 1}.  ${q.questionText}`;
    const splitQTitle = doc.splitTextToSize(qTitleText, contentWidth - 25);
    doc.text(splitQTitle, margin, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(150, 20, 20);
    doc.text(`${q.points} pt${q.points > 1 ? 's' : ''}`, pageWidth - margin, y, { align: 'right' });

    y += splitQTitle.length * 4.5 + 2;

    // Options or open answer lines
    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, oIdx) => {
        if (y > pageHeight - 15) {
          doc.addPage();
          y = 16;
        }
        const optLetter = String.fromCharCode(65 + oIdx); // A, B, C...
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(50, 60, 80);

        const optText = `☐  ${optLetter}.  ${opt}`;
        const splitOpt = doc.splitTextToSize(optText, contentWidth - 6);
        doc.text(splitOpt, margin + 4, y);
        y += splitOpt.length * 4 + 1.5;
      });
    } else {
      if (y > pageHeight - 25) {
        doc.addPage();
        y = 16;
      }
      doc.setDrawColor(210, 220, 230);
      doc.line(margin + 4, y + 5, pageWidth - margin - 4, y + 5);
      doc.line(margin + 4, y + 12, pageWidth - margin - 4, y + 12);
      y += 16;
    }

    y += 3;
  });

  // --- FEUILLE DE RÉPONSES (Answer Sheet Page) ---
  doc.addPage();
  y = 16;

  doc.setFillColor(150, 20, 20);
  doc.rect(margin, y, contentWidth, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('FEUILLE DE RÉPONSES', margin + 6, y + 8);

  y += 15;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(60, 70, 90);
  doc.text(
    "Option facultative pour les sessions sur papier : reporter ici la lettre choisie (A, B, C…) pour chaque question.",
    margin,
    y
  );

  y += 5;

  // Build answer grid rows (3 columns of question rows)
  const answerRows: any[] = [];
  const qLen = framework.questions.length;
  for (let i = 0; i < qLen; i += 3) {
    answerRows.push([
      `${i + 1}`, '', '',
      i + 1 < qLen ? `${i + 2}` : '', i + 1 < qLen ? '' : '', i + 1 < qLen ? '' : '',
      i + 2 < qLen ? `${i + 3}` : '', i + 2 < qLen ? '' : '', i + 2 < qLen ? '' : '',
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['N°', 'Réponse', 'Pts', 'N°', 'Réponse', 'Pts', 'N°', 'Réponse', 'Pts']],
    body: answerRows,
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold', fillColor: [245, 247, 250] },
      1: { cellWidth: 35 },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 12, halign: 'center', fontStyle: 'bold', fillColor: [245, 247, 250] },
      4: { cellWidth: 35 },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 12, halign: 'center', fontStyle: 'bold', fillColor: [245, 247, 250] },
      7: { cellWidth: 35 },
      8: { cellWidth: contentWidth - 192, halign: 'center' },
    },
    headStyles: { fillColor: [30, 58, 95], textColor: [255, 255, 255], fontSize: 8, halign: 'center' },
    styles: { fontSize: 8, cellPadding: 2, lineColor: [200, 210, 225], lineWidth: 0.2 },
  });

  // @ts-ignore
  y = doc.lastAutoTable.finalY + 6;

  // Result Section (Réservé au formateur)
  if (y > pageHeight - 45) {
    doc.addPage();
    y = 16;
  }

  doc.setFillColor(30, 58, 95);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('RÉSULTAT (réservé au formateur)', margin + 4, y + 5);

  y += 7;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    body: [
      ['Note obtenue :', `…… / ${framework.maxScore}`, 'Pourcentage :', '…… %'],
      ['Décision :', '☐ Réussi   ☐ À repasser   ☐ À refaire', 'Date :', '__ / __ / 2026'],
      ['Nom du formateur :', '', 'Signature :', ''],
    ],
    columnStyles: {
      0: { cellWidth: 35, fontStyle: 'bold', fillColor: [245, 247, 250] },
      1: { cellWidth: 65 },
      2: { cellWidth: 32, fontStyle: 'bold', fillColor: [245, 247, 250] },
      3: { cellWidth: contentWidth - 132 },
    },
    styles: { fontSize: 8, cellPadding: 2.5, lineColor: [200, 210, 225], lineWidth: 0.2 },
  });

  // Draw headers and footers across all generated pages
  drawHeadersAndFooters();

  const safeTitle = framework.trainingTitle.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Evaluation_${safeTitle}.pdf`);
}
