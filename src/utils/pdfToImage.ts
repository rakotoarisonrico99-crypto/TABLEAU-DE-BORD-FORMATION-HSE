import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Renders raw PDF bytes onto a high-resolution white-backed canvas
 * and returns a standard JPEG Data URL (100% compatible with <img> and PDF print).
 */
export async function renderPdfBytesToImageDataUrl(bytes: Uint8Array): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;

  const numPages = Math.min(pdf.numPages, 3);
  const pageCanvases: HTMLCanvasElement[] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = Math.min(1650, Math.max(1000, baseViewport.width * 2));
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = Math.round(viewport.width);
    pageCanvas.height = Math.round(viewport.height);

    const ctx = pageCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Impossible d’initialiser le rendu graphique pour le fichier PDF.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas: pageCanvas,
    }).promise;

    pageCanvases.push(pageCanvas);
  }

  if (pageCanvases.length === 1) {
    return pageCanvases[0].toDataURL('image/jpeg', 0.9);
  }

  // Stitch multiple pages vertically with a subtle divider
  const maxWidth = Math.max(...pageCanvases.map((c) => c.width));
  const gap = 16;
  const totalHeight =
    pageCanvases.reduce((acc, c) => acc + c.height, 0) + gap * (pageCanvases.length - 1);

  const combinedCanvas = document.createElement('canvas');
  combinedCanvas.width = maxWidth;
  combinedCanvas.height = totalHeight;
  const combinedCtx = combinedCanvas.getContext('2d');
  if (!combinedCtx) {
    return pageCanvases[0].toDataURL('image/jpeg', 0.9);
  }

  combinedCtx.fillStyle = '#f1f5f9';
  combinedCtx.fillRect(0, 0, maxWidth, totalHeight);

  let yOffset = 0;
  pageCanvases.forEach((c) => {
    const xOffset = Math.round((maxWidth - c.width) / 2);
    combinedCtx.drawImage(c, xOffset, yOffset);
    yOffset += c.height + gap;
  });

  return combinedCanvas.toDataURL('image/jpeg', 0.88);
}

/**
 * Converts an uploaded PDF File into a displayable JPEG Data URL
 */
export async function convertPdfFileToImageDataUrl(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return renderPdfBytesToImageDataUrl(new Uint8Array(buffer));
}

/**
 * Converts an existing data:application/pdf;base64,... URL into a JPEG Data URL
 */
export async function convertPdfDataUrlToImageDataUrl(dataUrl: string): Promise<string> {
  const base64Part = dataUrl.split(',')[1];
  if (!base64Part) {
    throw new Error('Contenu PDF invalide.');
  }
  const binaryString = atob(base64Part);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return renderPdfBytesToImageDataUrl(bytes);
}
